import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * TSR-196 (canlı ölçüm, ürün türü masaüstü): telefon dalındaki "Ürünler" bölümü masaüstünde de görünüyordu; aynı elemanda satır içi
 * `display: flex` vardı ve Tailwind `md:hidden` sınıfını eziyordu (kartlar iki kez çiziliyordu). Kaynak bekçisi: gizlenen dalın
 * display değeri sınıftan gelir, satır içi stile `display` girmez.
 */
describe('tür sayfası telefon dalı (md:hidden + satır içi display çatışması)', () => {
  const kaynak = readFileSync(join(__dirname, 'tur-govdesi.tsx'), 'utf8')

  it('telefon dalı bölümü display değerini sınıftan alır (flex md:hidden) ve satır içi stili display taşımaz', () => {
    const etiket = kaynak.match(/<section id="tur-seriler-bolum"[^>]*>/)
    expect(etiket).not.toBeNull()
    expect(etiket?.[0]).toContain('className="flex md:hidden"')
    expect(etiket?.[0]).toContain('style={BOLUM_ICI}')
  })

  it('BOLUM_ICI display içermez; display yalnız masaüstü bölümlerinin BOLUM sabitindedir', () => {
    const ici = kaynak.match(/const BOLUM_ICI: CSSProperties = \{[^}]*\}/)
    expect(ici).not.toBeNull()
    expect(ici?.[0]).not.toContain('display')
    expect(kaynak).toContain("const BOLUM: CSSProperties = { display: 'flex', ...BOLUM_ICI }")
  })
})
