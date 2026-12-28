// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * URN-404 kilidi: ürün kartının ölçüm ek verisi (prototip değerleri: stok 0 adet, Mamul, 8414.59 ...) yalnız `(panel-olcum)` rotasında verilir.
 * Üretim sayfası ve kart bileşenleri `lib/panel-olcum`'u içe almaz, `prototipOlcumEki` çağırmaz; gerçek sayfa "Henüz açık değil" göstermeye devam eder.
 */
const KOK = process.cwd()

function dosyalar(dizin: string): string[] {
  return readdirSync(dizin).flatMap((ad) => {
    const yol = join(dizin, ad)
    return statSync(yol).isDirectory() ? dosyalar(yol) : [yol]
  })
}
const uretim = (yol: string) => /\.(ts|tsx)$/.test(yol) && !/\.test\.(ts|tsx)$/.test(yol)

describe('ölçüm ek verisi üretimde yok', () => {
  const adaylar = [
    ...dosyalar(join(KOK, 'app/[lang]/(panel)/panel/urunler/[kod]')),
    ...dosyalar(join(KOK, 'components/panel/urunler')),
  ].filter(uretim)

  it('kaynak taraması boş değil', () => {
    expect(adaylar.length).toBeGreaterThan(8)
  })

  it('üretim sayfası ve kart bileşenleri lib/panel-olcum içe almaz', () => {
    for (const yol of adaylar) {
      const kaynak = readFileSync(yol, 'utf8')
      expect(kaynak, yol).not.toMatch(/from\s+['"][^'"]*panel-olcum[^'"]*['"]/)
      expect(kaynak, yol).not.toMatch(/import\(\s*['"][^'"]*panel-olcum[^'"]*['"]\s*\)/)
      expect(kaynak, yol).not.toContain('prototipOlcumEki')
    }
  })

  it('üretim sayfasında (panel) page.tsx olcumEk geçirmez; ölçüm sayfası geçirir', () => {
    const uretimSayfa = readFileSync(join(KOK, 'app/[lang]/(panel)/panel/urunler/[kod]/page.tsx'), 'utf8')
    expect(uretimSayfa).not.toContain('olcumEk')
    const olcumSayfa = readFileSync(join(KOK, 'app/[lang]/(panel-olcum)/panel-olcum/urunler/[kod]/page.tsx'), 'utf8')
    expect(olcumSayfa).toContain('prototipOlcumEki')
    expect(olcumSayfa).toContain('olcumEk')
  })

  it('prototipOlcumEki yalnız (panel-olcum) rotasında çağrılır', () => {
    const cagiran = dosyalar(join(KOK, 'app'))
      .filter(uretim)
      .filter((yol) => readFileSync(yol, 'utf8').includes('prototipOlcumEki'))
      .map((yol) => yol.replaceAll('\\', '/'))
    expect(cagiran.length).toBeGreaterThan(0)
    for (const yol of cagiran) expect(yol).toContain('(panel-olcum)')
  })
})
