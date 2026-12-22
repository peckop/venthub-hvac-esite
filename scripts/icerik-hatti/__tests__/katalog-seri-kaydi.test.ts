import { describe, expect, it } from 'vitest'
import { AILELER, argumanlar, BOLUMLER, gorselleriCoz, gorselYollari, MEDYA, raporDenetle, satirlariKur, veriOku } from '../katalog-seri-kaydi.mjs'

const kimlik = Object.fromEntries(AILELER.map((k, i) => [k, `id-${i}`]))

describe('katalog-seri-kaydi (KTL-176)', () => {
  it('iki serinin prototip kaydı okunur; zorunlu bölümler dolu', () => {
    for (const kod of AILELER) {
      const k = veriOku(kod)
      for (const b of BOLUMLER) expect(Array.isArray(k[b]) && k[b].length > 0, `${kod}.${b}`).toBe(true)
    }
  })

  it('satırlar yalnız iş anahtarı (kod) ve seri_kaydi taşır', () => {
    const { satirlar } = satirlariKur(kimlik)
    expect(satirlar.map((s: { kod: string }) => s.kod)).toEqual(AILELER)
    for (const s of satirlar) expect(Object.keys(s).sort()).toEqual(['kod', 'seri_kaydi'])
  })

  it('göreli görsel yolu çevrilemezse listelenir (şimdi 4 yol: yazım bu yüzden reddedilir); çevrilince listeden düşer', () => {
    const { cozulemeyen } = satirlariKur(kimlik)
    expect(cozulemeyen).toHaveLength(4)
    const tablo = Object.fromEntries(cozulemeyen.map((c: string) => c.split(': ')[1]).map((y: string) => [y, `${MEDYA}/seri/${y.split('/').pop()}`]))
    expect(satirlariKur(kimlik, veriOku, tablo).cozulemeyen).toEqual([])
  })

  it('görsel çevirmesi yalnız yolu değiştirir', () => {
    const k = { a: [{ src: 'gorsel/x.png', baska: 'dokunma' }], dosya: 'gorsel/y.png', url: `${MEDYA}/z.png` }
    const { kayit, cozulemeyen } = gorselleriCoz(k, { 'gorsel/x.png': `${MEDYA}/x.png` })
    expect(kayit.a[0]).toEqual({ src: `${MEDYA}/x.png`, baska: 'dokunma' })
    expect(kayit.dosya).toBe('gorsel/y.png')
    expect(cozulemeyen).toEqual(['gorsel/y.png'])
    expect(gorselYollari(k)).toEqual(['gorsel/x.png', 'gorsel/y.png'])
  })

  it('canlıda olmayan aile pakete girmez; boş bölüm durdurur', () => {
    expect(() => satirlariKur({ [AILELER[0]]: 'x' })).toThrow(/canlıda olmayan aile/)
    expect(() => satirlariKur(kimlik, () => ({ ozet: [], hangisi: [1], bloklar: [1], sss: [1], kullanim: [1] }))).toThrow(/ozet/)
  })

  it('kuru koşu raporu: 2 satır, 0 hata, silme ve ekleme yok, hedef dışı kolon reddedilir', () => {
    const iyi = { ok: true, ozet: { toplam: 2, ekle: 0, guncelle: 2, degismez: 0, hata: 0, sil: 0 }, satirlar: [] }
    expect(raporDenetle(iyi, 2)).toEqual([])
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, ekle: 1 } }, 2)[0]).toMatch(/ekleniyor/)
    expect(raporDenetle({ ...iyi, ozet: { ...iyi.ozet, sil: 1 } }, 2)[0]).toMatch(/siliniyor/)
    expect(raporDenetle({ ...iyi, satirlar: [{ sira: 1, fark: { ad_tr: {} } }] }, 2)[0]).toMatch(/hedef dışı/)
    expect(raporDenetle({ ok: false, ozet: { hata: 1, toplam: 2 }, satirlar: [{ sira: 2, hatalar: ['x'] }] }, 2)[0]).toMatch(/satır 2/)
  })

  it('bilinmeyen ve değersiz bayrak durdurur', () => {
    expect(() => argumanlar(['--yaa'])).toThrow(/bilinmeyen/)
    expect(() => argumanlar(['--kiraci'])).toThrow(/değer ister/)
    expect(argumanlar(['--kiraci', 'k', '--yaz'])).toEqual({ yaz: true, kiraci: 'k' })
  })
})
