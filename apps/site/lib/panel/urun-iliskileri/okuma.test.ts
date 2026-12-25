import { describe, expect, it } from 'vitest'

import { iliskiSatirlariniCoz } from './okuma'
import { ILISKI_TURLERI, iliskiTuruMu } from './tipler'

/** URN-383: ilişki okumasının SAF eşlemesi. Ağ yok; ham satırlar `unknown` gelir (gerçek `from('katalog_model_iliski')` çağrısı tip gelince eklenecek). */
const model = (id: string, sku: string, adTr: string | null, adEn: string | null = null) => ({ id, sku, ad_tr: adTr, ad_en: adEn })
const iliski = (kaynak: string, hedef: string, tur: string, sira = 0) => ({ kaynak_model_id: kaynak, hedef_model_id: hedef, tur, sira })

const MODELLER = [model('m1', 'FAN-1', 'Fan bir', 'Fan one'), model('m2', 'KLAPE-2', 'Klape iki'), model('m3', 'KUMANDA-3', 'Kumanda üç', '  ')]

describe('iliskiSatirlariniCoz', () => {
  it('beş tür kapalı kümedir; bilinmeyen değer türden sayılmaz', () => {
    expect([...ILISKI_TURLERI]).toEqual(['aksesuar', 'zorunlu', 'alternatif', 'yedek', 'uyumsuz'])
    expect(iliskiTuruMu('yedek')).toBe(true)
    expect(iliskiTuruMu('Aksesuar')).toBe(false)
    expect(iliskiTuruMu(undefined)).toBe(false)
  })

  it('kayıt + model adları → satır: kod, TR/EN ad, tür, sıra; EN boş ya da yalnız boşluksa null; kimlik kaynak:hedef:tur', () => {
    const sonuc = iliskiSatirlariniCoz([iliski('m1', 'm3', 'aksesuar', 2)], MODELLER)
    expect(sonuc).toEqual([
      { id: 'm1:m3:aksesuar', kaynakKodu: 'FAN-1', kaynakAdTr: 'Fan bir', kaynakAdEn: 'Fan one', hedefKodu: 'KUMANDA-3', hedefAdTr: 'Kumanda üç', hedefAdEn: null, tur: 'aksesuar', sira: 2 },
    ])
  })

  it('IM-2: aynı çift için birden çok tür ayrı satırdır', () => {
    const sonuc = iliskiSatirlariniCoz([iliski('m1', 'm2', 'aksesuar'), iliski('m1', 'm2', 'zorunlu')], MODELLER)
    expect(sonuc?.map((s) => s.id)).toEqual(['m1:m2:aksesuar', 'm1:m2:zorunlu'])
  })

  it('IM-2: hedef ya da kaynak modeli bulunamayan kayıt listelenmez (kod uydurulmaz)', () => {
    const sonuc = iliskiSatirlariniCoz([iliski('m1', 'yok', 'aksesuar'), iliski('yok', 'm2', 'yedek'), iliski('m2', 'm1', 'alternatif')], MODELLER)
    expect(sonuc?.map((s) => s.id)).toEqual(['m2:m1:alternatif'])
  })

  it('kayıt yoksa boş dizi (null değil): "kayıt yok" ile "okunamadı" ayrıdır', () => {
    expect(iliskiSatirlariniCoz([], MODELLER)).toEqual([])
  })

  it('okunamayan girdi null: dizi olmayan, bilinmeyen tür, sayı olmayan sıra, kimliksiz kayıt, kodsuz ya da adsız model (yarım liste gösterilmez)', () => {
    expect(iliskiSatirlariniCoz(null, MODELLER)).toBeNull()
    expect(iliskiSatirlariniCoz([], undefined)).toBeNull()
    expect(iliskiSatirlariniCoz([iliski('m1', 'm2', 'bilinmeyen')], MODELLER)).toBeNull()
    expect(iliskiSatirlariniCoz([{ ...iliski('m1', 'm2', 'aksesuar'), sira: 'x' }], MODELLER)).toBeNull()
    expect(iliskiSatirlariniCoz([{ kaynak_model_id: 'm1', tur: 'aksesuar', sira: 0 }], MODELLER)).toBeNull()
    expect(iliskiSatirlariniCoz(['metin'], MODELLER)).toBeNull()
    expect(iliskiSatirlariniCoz([iliski('m1', 'm2', 'aksesuar')], [{ id: 'm1', sku: '', ad_tr: 'x' }])).toBeNull()
    expect(iliskiSatirlariniCoz([iliski('m1', 'm2', 'aksesuar')], [{ id: 'm1', sku: 'A', ad_tr: 7 }])).toBeNull()
  })

  it('model adı TR yoksa (null) ad null kalır; çağıran koda düşer (IM-3), burada ad uydurulmaz', () => {
    const sonuc = iliskiSatirlariniCoz([iliski('m1', 'm2', 'yedek')], [model('m1', 'A-1', null), model('m2', 'B-2', 'Ad')])
    expect(sonuc?.[0]).toMatchObject({ kaynakKodu: 'A-1', kaynakAdTr: null, hedefAdTr: 'Ad' })
  })

  it('girdiyi değiştirmez', () => {
    const k = [iliski('m1', 'm2', 'aksesuar')]
    const m = [...MODELLER]
    const once = JSON.stringify([k, m])
    iliskiSatirlariniCoz(k, m)
    expect(JSON.stringify([k, m])).toBe(once)
  })
})
