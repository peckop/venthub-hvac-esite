import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { belgeMetniDilden } from './belge-dilden'
import { teklifOnayMetniDilden } from './dilden-metin'
import { ORNEK_BUGUN, ORNEK_TEKLIF } from './ornek-teklif'
import { TeklifOnaySayfasi } from './teklif-onay-sayfasi'

/**
 * STS-148 (şartname v3, TO3-8, TO3-30, TO3-31): teklif onay sayfası vitrin dilindedir; v2'nin gri kalıp paleti ve kendi CSS dosyası YOKTUR.
 * Bu dosya paletin geri dönmediğini (kapsam sızıntısı) ve örnek verinin prototipin `?ornek=1` verisi olduğunu sınar.
 */
const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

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

describe('STS-148: v2 gri palet ve CSS dosyası kalktı', () => {
  it('teklif-onay.css yok; kalip.css\'i hiçbir sayfa ya da bileşen içe almaz (ne `import` ne `@import`)', () => {
    expect(existsSync(path.join(KOK, 'components/teklif-onay/teklif-onay.css'))).toBe(false)
    const alanlar = kaynaklar(KOK).filter((d) => /(?:import\s+['"][^'"]*kalip\.css['"]|@import[^;]*kalip\.css)/.test(readFileSync(d, 'utf8')))
    expect(alanlar.map((d) => path.relative(KOK, d).replace(/\\/g, '/'))).toEqual([])
  })

  it('sayfa kalıp kökü, gri palet kökü ya da v2 sınıfı çizmez; sayfa kökü tek', () => {
    const { container } = render(
      <TeklifOnaySayfasi
        gorunum={ORNEK_TEKLIF}
        metin={teklifOnayMetniDilden('tr')}
        belgeMetin={belgeMetniDilden('tr')}
        dil="tr"
        bugun={ORNEK_BUGUN}
        satisKipiAcik={false}
        adresler={{ onBilgi: null, mesafeli: null, anasayfa: '/tr' }}
      />,
    )
    expect(container.querySelector('[data-kalip], .vh-kalip, [data-teklif-onay-zemin], [class*="to-"]')).toBeNull()
    expect(container.querySelectorAll('[data-teklif-onay]')).toHaveLength(1)
  })

  it('düzen dosyası kabuklu: SiteShell var, eski kabuksuz zemin sarmalayıcısı yok', () => {
    const duzen = readFileSync(path.join(KOK, 'app/[lang]/(teklif-onay)/layout.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(duzen).toContain('SiteShell')
    expect(duzen).not.toContain('data-teklif-onay-zemin')
  })

  it('vitrin rotalarında ve bu sayfanın kaynağında kalıp kökü ya da kalıp bileşen sınıfı yoktur', () => {
    const desen = /vh-kalip|data-kalip|pt-acilir-urun-kart|pt-ayar-kalip|pt-cekmece-ortu|pt-ctrlk-pencere|pt-sag-tik-menu|pt-telefon-kap/
    const dosyalar = [...kaynaklar(path.join(KOK, 'app/[lang]/(vitrin)')), ...kaynaklar(path.join(KOK, 'components/teklif-onay'))]
    expect(dosyalar.filter((d) => desen.test(readFileSync(d, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*(\/\/|\*).*$/gm, '')))).toEqual([])
  })
})

describe('TO3-31: örnek teklif prototipin ?ornek=1 verisi', () => {
  it('firma iletişimi telefon + e-posta + WhatsApp, koşul yok', () => {
    render(
      <TeklifOnaySayfasi
        gorunum={ORNEK_TEKLIF}
        metin={teklifOnayMetniDilden('tr')}
        belgeMetin={belgeMetniDilden('tr')}
        dil="tr"
        bugun={ORNEK_BUGUN}
        satisKipiAcik={false}
        adresler={{ onBilgi: null, mesafeli: null, anasayfa: '/tr' }}
      />,
    )
    const bolum = document.querySelector('[data-bolum="iletisim"]') as HTMLElement
    expect(Array.from(bolum.querySelectorAll('a')).map((a) => a.getAttribute('href')?.split('?')[0])).toEqual(['tel:+902120000000', 'mailto:satis@venthub.com.tr', 'https://wa.me/902120000000'])
    expect(Object.keys(ORNEK_TEKLIF.kosullar)).toHaveLength(0)
  })
})
