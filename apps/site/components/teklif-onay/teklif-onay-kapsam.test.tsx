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
 * STS-142 (TASARIM kararı, OPS düzeltmesi): teklif onay sayfası prototipteki GRİ paleti (`styles/tokens/kalip.css` `[data-kalip]`, 19 değişken) alır;
 * palet YALNIZ bu sayfanın kök öğesinden başlar. kalip.css ortak dosyadır ve değiştirilmez; kapsam üç yerden sınanır:
 * (1) dosyanın hiçbir seçicisi `:root`, `html`, `body`, `*` ya da çıplak etiket değildir; her seçici `.vh-kalip`, `[data-kalip]` ya da kalıp bileşeni sınıflarının altındadır;
 * (2) dosyayı yalnız bu sayfa içe alır; (3) sayfa `data-kalip` yalnız KÖK öğede taşır, `vh-kalip` sınıfını (sıfırlama kuralları) hiç almaz.
 */
const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const KALIP = readFileSync(path.join(KOK, 'styles/tokens/kalip.css'), 'utf8').replace(/\r\n/g, '\n')
/** Kalıp bileşenlerinin kendi sınıfları (kalip.css bunları `.vh-kalip` olmadan da yazar). */
const KALIP_BILESENLERI = ['.pt-acilir-urun-kart', '.pt-ayar-kalip', '.pt-cekmece-ortu', '.pt-ctrlk-pencere', '.pt-sag-tik-menu', '.pt-telefon-kap']

function seciciler(css: string): string[] {
  const duz = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '')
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

describe('STS-142: gri palet kapsamı (kalip.css sayfa dışına sızmaz)', () => {
  it('kalip.css: hiçbir seçici global değildir (:root, html, body, *, çıplak etiket yok)', () => {
    const tumu = seciciler(KALIP)
    expect(tumu.length).toBeGreaterThan(100)
    const kapsamsiz = tumu.filter((s) => !(s.startsWith('.vh-kalip') || s.startsWith('[data-kalip]') || KALIP_BILESENLERI.some((b) => s.startsWith(b))))
    expect(kapsamsiz).toEqual([])
  })

  it('kalip.css: palet bloğu `[data-kalip]` altındadır ve 19 değişkeni tanımlar (gövde rengi 0 0% 20%, yazı 0 0% 5%)', () => {
    const blok = /\n\[data-kalip\]\s*\{([^}]*)\}/.exec(KALIP)?.[1] ?? ''
    expect(blok.match(/--[a-z0-9-]+:/g)?.length).toBe(19)
    expect(blok).toMatch(/--text-body:\s*0 0% 20%/)
    expect(blok).toMatch(/--text-strong:\s*0 0% 5%/)
  })

  it('kalip.css\'i YALNIZ teklif onay sayfası içe alır (başka sayfa ya da bileşen almaz)', () => {
    const alanlar = kaynaklar(KOK).filter((d) => /(?:import\s+['"][^'"]*kalip\.css['"]|@import[^;]*kalip\.css)/.test(readFileSync(d, 'utf8')))
    expect(alanlar.map((d) => path.relative(KOK, d).replace(/\\/g, '/'))).toEqual(['components/teklif-onay/teklif-onay-sayfasi.tsx'])
  })

  it('vitrin rotalarında (app/[lang]/(vitrin)) kalıp kökü ya da kalıp bileşen sınıfı yoktur: gri palet orada çıkmaz', () => {
    const vitrin = path.join(KOK, 'app/[lang]/(vitrin)')
    const kullanan = kaynaklar(vitrin).filter((d) => /vh-kalip|data-kalip|pt-acilir-urun-kart|pt-ayar-kalip|pt-cekmece-ortu|pt-ctrlk-pencere|pt-sag-tik-menu|pt-telefon-kap/.test(readFileSync(d, 'utf8')))
    expect(kullanan).toEqual([])
  })

  it('sayfa: `data-kalip` YALNIZ kök öğede; `vh-kalip` sınıfı hiçbir öğede yok (sıfırlama ve düğme kuralları sayfaya girmez)', () => {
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
    const kapsamlar = Array.from(container.querySelectorAll('[data-kalip]'))
    expect(kapsamlar).toHaveLength(1)
    expect(kapsamlar[0]?.hasAttribute('data-teklif-onay')).toBe(true)
    expect(container.querySelector('.vh-kalip')).toBeNull()
  })

  it('teklif-onay.css yalnız `[data-teklif-onay]` altında yazar (sayfaya özgü kurallar da sızmaz)', () => {
    const css = readFileSync(path.join(KOK, 'components/teklif-onay/teklif-onay.css'), 'utf8').replace(/\r\n/g, '\n')
    const kapsamsiz = seciciler(css).filter((s) => !s.startsWith('[data-teklif-onay]'))
    expect(kapsamsiz).toEqual([])
  })
})
