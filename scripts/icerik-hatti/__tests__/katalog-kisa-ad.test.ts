import { describe, expect, it } from 'vitest'
import { manifestDenetle, planKur, raporDenetle, veriOku, yazimOnayi } from '../katalog-kisa-ad.mjs'

const M = { seriler: { a: { tr: 'A tr', en: 'A en' }, b: { tr: 'B tr', en: 'B en' } } }

describe('katalog-kisa-ad paketi (KTL-194)', () => {
  it('boş alana yazar, dolu aynı olanı değişmez sayar, dolu farklıyı ezmez', () => {
    const p = planKur(
      [
        { kod: 'a', kisa_ad_tr: null, kisa_ad_en: '' },
        { kod: 'b', kisa_ad_tr: 'B tr', kisa_ad_en: 'başka' },
        { kod: 'c', kisa_ad_tr: null, kisa_ad_en: null },
      ],
      M,
    )
    expect(p.satirlar).toEqual([{ kod: 'a', kisa_ad_tr: 'A tr', kisa_ad_en: 'A en' }])
    expect(p.degismez).toEqual(['b.kisa_ad_tr'])
    expect(p.cakisma).toEqual([{ kod: 'b', kolon: 'kisa_ad_en', canli: 'başka', manifest: 'B en' }])
    expect(p.manifestDisi).toEqual(['c'])
  })

  it('manifestte olup canlıda olmayan seriyi listeler ve satır üretmez', () => {
    const p = planKur([{ kod: 'a', kisa_ad_tr: null, kisa_ad_en: null }], M)
    expect(p.canlidaYok).toEqual(['b'])
    expect(p.satirlar).toHaveLength(1)
  })

  it('yalnız kod ve iki kısa ad kolonu gönderilir', () => {
    const p = planKur([{ kod: 'a', kisa_ad_tr: null, kisa_ad_en: null }], M)
    expect(Object.keys(p.satirlar[0]).sort()).toEqual(['kisa_ad_en', 'kisa_ad_tr', 'kod'])
  })

  it('manifest denetimi boş, kırpılmamış ve uzun metni reddeder', () => {
    expect(manifestDenetle({ seriler: {} })).not.toEqual([])
    expect(manifestDenetle({ seriler: { x: { tr: ' x', en: 'x' } } })).not.toEqual([])
    expect(manifestDenetle({ seriler: { x: { tr: 'x', en: '' } } })).not.toEqual([])
    expect(manifestDenetle({ seriler: { x: { tr: 'y'.repeat(41), en: 'x' } } })).not.toEqual([])
    expect(manifestDenetle(M)).toEqual([])
  })

  it('gerçek manifest geçerli, 42 seri ve çelişen seriyi içermiyor', () => {
    const m = veriOku()
    expect(manifestDenetle(m)).toEqual([])
    expect(Object.keys(m.seriler)).toHaveLength(42)
    expect(m.seriler['vortice-vort-commercial-in-line-circular']).toBeUndefined()
  })

  it('kuru koşu raporu: ekleme, silme, hedef dışı kolon ve yanlış sayı reddedilir', () => {
    const temiz = { ok: true, ozet: { toplam: 2, hata: 0 }, satirlar: [{ sira: 1, fark: { kisa_ad_tr: 1 } }] }
    expect(raporDenetle(temiz, 2)).toEqual([])
    expect(raporDenetle(temiz, 3)).not.toEqual([])
    expect(raporDenetle({ ...temiz, ozet: { toplam: 2, ekle: 1 } }, 2)).not.toEqual([])
    expect(raporDenetle({ ...temiz, ozet: { toplam: 2, sil: 1 } }, 2)).not.toEqual([])
    expect(raporDenetle({ ...temiz, satirlar: [{ sira: 1, fark: { ad_tr: 1 } }] }, 2)).not.toEqual([])
    expect(raporDenetle({ ok: false, ozet: { toplam: 0 }, satirlar: [] }, 0)).not.toEqual([])
  })

  it('yazım onayı yokken --yaz ve --geri-al atılır, kuru koşu onay istemez', () => {
    expect(() => yazimOnayi({ yaz: false }, {})).not.toThrow()
    expect(() => yazimOnayi({ yaz: true }, {})).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ 'geri-al': 'x.json' }, {})).toThrow(/YAZIM ONAYI YOK/)
  })
})
