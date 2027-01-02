import { createRequire } from 'node:module'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HTML_OZEL_KAYNAKLARI } from './html-onbellek'

/**
 * URN-277 kapısı: oturumlu / her istekte çizilen sayfa (`force-dynamic`) `app/[lang]` altına eklenirse, Next'in kendi `private, no-store`
 * başlığı genel `max-age=0, must-revalidate` kuralıyla ezilmesin diye `HTML_OZEL_KAYNAKLARI` kapsamında olmak ZORUNDADIR.
 * Dosya sisteminden bulunur: yeni sayfa eklenip kural unutulursa bu test kırmızı olur.
 */
const require = createRequire(import.meta.url)
const { match } = require('next/dist/compiled/path-to-regexp') as { match: (kaynak: string) => (yol: string) => false | { params: object } }

const KOK = join(process.cwd(), 'app', '[lang]')
// Dış (EN) ad içeride TR klasör adıyla durur (next.config rewrites); kuralın iki dilli kaynakları için karşılıklar.
const EN_ADI: Record<string, string> = { hesap: 'account', arama: 'search', teklif: 'quote' }

function dosyalar(klasor: string): string[] {
  return readdirSync(klasor, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? dosyalar(join(klasor, d.name)) : [join(klasor, d.name)]))
}

/** `app/[lang]/(vitrin)/hesap/page.tsx` → `/hesap`; grup klasörleri `(…)` yola girmez. */
function rotaYolu(dosya: string): string {
  const parcalar = relative(KOK, dosya).split(sep).slice(0, -1).filter((p) => !(p.startsWith('(') && p.endsWith(')')))
  return `/${parcalar.join('/')}`
}

/** Her istekte çizilen ya da oturum/çerez okuyan sayfa izi: `force-dynamic` ya da `next/headers` içe aktarımı (`cookies()`, `headers()`). */
const OTURUMLU_IZI = /export\s+const\s+dynamic\s*=\s*['"]force-dynamic['"]|from\s+['"]next\/headers['"]/

const eslesenKurallar = (yol: string) => HTML_OZEL_KAYNAKLARI.some((kaynak) => match(kaynak)(yol) !== false)

describe('Oturumlu sayfalar Cache-Control özel kuralının kapsamında (URN-277)', () => {
  const dinamikler = dosyalar(KOK)
    .filter((d) => /(page|layout|route)\.tsx?$/.test(d) && !d.endsWith('.test.tsx') && !d.endsWith('.test.ts'))
    .filter((d) => OTURUMLU_IZI.test(readFileSync(d, 'utf8')))

  it('force-dynamic ya da next/headers okuyan en az hesap ve panel sayfası bulunur (tarama gerçekten çalışıyor)', () => {
    const yollar = dinamikler.map(rotaYolu)
    expect(yollar.some((y) => y === '/hesap')).toBe(true)
    expect(yollar.some((y) => y.startsWith('/panel'))).toBe(true)
  })

  it.each(dinamikler.map((d) => [rotaYolu(d)]))('%s: iki dilde özel kural kapsamında', (yol) => {
    const [, ilk = '', ...kalan] = yol.split('/')
    for (const dil of ['tr', 'en']) {
      const ad = dil === 'en' ? (EN_ADI[ilk] ?? ilk) : ilk
      expect(eslesenKurallar(['', dil, ad, ...kalan].join('/')), `${dil}: ${yol}`).toBe(true)
    }
  })

  it('arama sayfası (searchParams ile her istekte çizilir) kapsamdadır', () => {
    for (const yol of ['/tr/arama', '/en/search']) expect(eslesenKurallar(yol), yol).toBe(true)
  })

  it('ödeme sonucu (searchParams ile her istekte çizilir) kapsamdadır; statik ödeme sayfası ve sepet kapsamda DEĞİLDİR (ISR, genel kural)', () => {
    for (const yol of ['/tr/odeme/sonuc', '/en/checkout/result']) expect(eslesenKurallar(yol), yol).toBe(true)
    for (const yol of ['/tr/odeme', '/en/checkout', '/tr/sepet', '/en/cart']) expect(eslesenKurallar(yol), yol).toBe(false)
  })
})
