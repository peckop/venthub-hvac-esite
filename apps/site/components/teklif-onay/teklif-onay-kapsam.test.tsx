import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { belgeMetniDilden } from './belge-dilden'
import { teklifOnayMetniDilden } from './dilden-metin'
import { ORNEK_BUGUN, ORNEK_TEKLIF } from './ornek-teklif'
import { TeklifOnaySayfasi } from './teklif-onay-sayfasi'

/**
 * STS-142 (TASARIM kararı): teklif onay sayfası prototipteki GRİ paleti (`styles/tokens/kalip.css` `[data-kalip]`, 19 değişken) alır, YALNIZ kendi kökünde.
 * `kalip.css` ortak dosyadır, değişmez ve HİÇBİR sayfa ya da bileşen tarafından içe alınmaz (içindeki `.vh-kalip` ve bileşen sınıfı kuralları sızardı).
 * Bu yüzden 19 değişken `teklif-onay.css` içinde `[data-teklif-onay]` altına KOPYALANIR. Bu dosya iki şeyi sınar: kopya kaynakla aynıdır (eşitlik),
 * ve palet sayfa dışına çıkmaz (sızıntı).
 */
const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const KALIP = readFileSync(path.join(KOK, 'styles/tokens/kalip.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
const SAYFA_CSS = readFileSync(path.join(KOK, 'components/teklif-onay/teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')

function degiskenler(blok: string): Record<string, string> {
  return Object.fromEntries(Array.from(blok.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)).map((m) => [m[1] ?? '', (m[2] ?? '').trim()]))
}

function seciciler(css: string): string[] {
  const duz = css.replace(/@(media|supports)[^{]*\{/g, '')
  const cikti: string[] = []
  for (const m of duz.matchAll(/(?:^|\})\s*([^{}]+)\{/g)) {
    for (const s of (m[1] ?? '').split(',')) if (s.trim() !== '') cikti.push(s.trim())
  }
  return cikti
}

function kaynaklar(dizin: string): string[] {
  const dosyalar: string[] = []
  for (const ad of readdirSync(dizin, { withFileTypes: true })) {
    if (ad.name === 'node_modules' || ad.name === '.next' || ad.name === 'e2e') continue
    const yol = path.join(dizin, ad.name)
    if (ad.isDirectory()) dosyalar.push(...kaynaklar(yol))
    else if (/\.(tsx?|css|mjs)$/.test(ad.name) && !/\.test\.tsx?$/.test(ad.name)) dosyalar.push(yol)
  }
  return dosyalar
}

afterEach(cleanup)

describe('STS-142: gri palet kopyası (eşitlik)', () => {
  const kaynakBlok = /\n\[data-kalip\]\s*\{([^}]*)\}/.exec(KALIP)?.[1] ?? ''
  const kopyaBlok = SAYFA_CSS.split('\n\n').map((b) => b.trim()).find((b) => b.startsWith('[data-teklif-onay],\n[data-teklif-onay-zemin] {') && b.includes('--text-strong')) ?? ''

  it('kaynak blok 19 değişkenli; kopya blok kaynakla AYNI ad ve değerleri taşır', () => {
    const kaynak = degiskenler(kaynakBlok)
    const kopya = degiskenler(kopyaBlok)
    expect(Object.keys(kaynak)).toHaveLength(19)
    expect(kopya).toEqual(kaynak)
  })

  it('kopya yalnız `[data-teklif-onay]` kökünde yazılıdır (`[data-kalip]`, `:root` ya da `.vh-kalip` yok)', () => {
    expect(kopyaBlok.startsWith('[data-teklif-onay],\n[data-teklif-onay-zemin] {')).toBe(true)
    expect(SAYFA_CSS).not.toMatch(/\[data-kalip\]|\.vh-kalip|:root|(^|\n)\s*(html|body)\b/)
  })
})

/** STS-144: kural bloğunu seçiciye göre bulur (yorumlar sıyrılmış CSS). */
function blok(secici: string): string {
  const kacis = secici.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return Array.from(SAYFA_CSS.matchAll(new RegExp(`(?:^|\\n)${kacis}\\s*\\{([^}]*)\\}`, 'g')))
    .map((m) => m[1] ?? '')
    .join('\n')
}

describe('STS-144: sayfa zemini ve çerçeve genişliği', () => {
  it('ana kök ve dış sarmalayıcı zemini `--surface-page` jetonuyla boyar (kendi rengi yazılmaz); jeton kalıp paletindeki açık griyle aynıdır', () => {
    expect(blok('[data-teklif-onay]')).toContain('background-color: hsl(var(--surface-page));')
    expect(blok('[data-teklif-onay-zemin]')).toContain('background-color: hsl(var(--surface-page));')
    expect(blok('[data-teklif-onay-zemin]')).toContain('min-height: 100vh;')
    expect(/--surface-page:\s*([^;]+);/.exec(KALIP)?.[1]).toBe('48 16% 94%')
  })

  it('çerçeve tüm genişliği kullanır: `max-width` ve otomatik yan boşluk yok, yan dolgu 12 kalır', () => {
    const cerceve = blok('[data-teklif-onay] .to-cerceve')
    expect(cerceve).toContain('width: 100%;')
    expect(cerceve).not.toMatch(/max-width|icerik-max|margin/)
    expect(cerceve).toContain('padding: var(--bosluk-8) var(--bosluk-12) var(--bosluk-14);')
  })

  it('sayfa kökü sayfada tek kez ve dış sarmalayıcı düzende çizilir', () => {
    const duzen = readFileSync(path.join(KOK, 'app/[lang]/(teklif-onay)/layout.tsx'), 'utf8')
    expect(duzen).toContain('<div data-teklif-onay-zemin="">')
  })
})

describe('STS-142: gri palet sızıntısı', () => {
  it('kalip.css\'i HİÇBİR sayfa ya da bileşen içe almaz (ne `import` ne `@import`)', () => {
    const alanlar = kaynaklar(KOK).filter((d) => /(?:import\s+['"][^'"]*kalip\.css['"]|@import[^;]*kalip\.css)/.test(readFileSync(d, 'utf8')))
    expect(alanlar.map((d) => path.relative(KOK, d).replace(/\\/g, '/'))).toEqual([])
  })

  it('teklif-onay.css yalnız `[data-teklif-onay]` altında yazar (kapsamsız seçici yok)', () => {
    const kapsamsiz = seciciler(SAYFA_CSS).filter((s) => !s.startsWith('[data-teklif-onay]') && !s.startsWith('[data-teklif-onay-zemin]'))
    expect(kapsamsiz).toEqual([])
  })

  it('sayfa kalıp kökü ya da kalıp sınıfı çizmez: `data-kalip` ve `vh-kalip` yok (panel ve DS kalıp kuralları bu sayfaya girmez)', () => {
    const { container } = render(
      <TeklifOnaySayfasi
        gorunum={ORNEK_TEKLIF}
        metin={teklifOnayMetniDilden('tr')}
        belgeMetin={belgeMetniDilden('tr')}
        dil="tr"
        bugun={ORNEK_BUGUN}
        satisKipiAcik={false}
        adresler={{ onBilgi: null, mesafeli: null }}
      />,
    )
    expect(container.querySelector('[data-kalip], .vh-kalip')).toBeNull()
    expect(container.querySelectorAll('[data-teklif-onay]')).toHaveLength(1)
  })

  it('örnek teklif prototipin ?ornek=1 verisini taşır: sorumlu kutusu yalnız e-posta, firma iletişimi telefon + e-posta + WhatsApp, koşul yok', () => {
    render(
      <TeklifOnaySayfasi
        gorunum={ORNEK_TEKLIF}
        metin={teklifOnayMetniDilden('tr')}
        belgeMetin={belgeMetniDilden('tr')}
        dil="tr"
        bugun={ORNEK_BUGUN}
        satisKipiAcik={false}
        adresler={{ onBilgi: null, mesafeli: null }}
      />,
    )
    const bolum = document.querySelector('[data-bolum="iletisim"]') as HTMLElement
    expect(Array.from(bolum.querySelectorAll('a')).map((a) => a.getAttribute('href')?.split('?')[0])).toEqual(['tel:+902120000000', 'mailto:satis@venthub.com.tr', 'https://wa.me/902120000000'])
    expect(document.body.textContent).toContain('sahip@ornek-firma.com.tr')
    expect(document.body.textContent).toContain('Satış sorumlusu')
    expect(Object.keys(ORNEK_TEKLIF.kosullar)).toHaveLength(0)
  })

  it('vitrin rotalarında (app/[lang]/(vitrin)) ve bu sayfanın kaynağında kalıp kökü ya da kalıp bileşen sınıfı yoktur', () => {
    const desen = /vh-kalip|data-kalip|pt-acilir-urun-kart|pt-ayar-kalip|pt-cekmece-ortu|pt-ctrlk-pencere|pt-sag-tik-menu|pt-telefon-kap/
    const dosyalar = [...kaynaklar(path.join(KOK, 'app/[lang]/(vitrin)')), ...kaynaklar(path.join(KOK, 'components/teklif-onay'))]
    expect(dosyalar.filter((d) => desen.test(readFileSync(d, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*(\/\/|\*).*$/gm, '')))).toEqual([])
  })
})
