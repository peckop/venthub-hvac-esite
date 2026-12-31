// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FIRMA_VARSAYILAN } from '@/lib/panel/ayar/firma-okuma'

import { BELGE_OLAYI, belgeAdresi, belgePenceresiniAc, onizlemeBelgesi, saticiKunyesi } from './belge-onizleme'
import { bosBaslik, type EkranBasligi, type EkranKalemi } from './belge-taslagi'

const URUN = '22222222-2222-4222-8222-222222222222'
const CARI = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const SOR = 'abababab-abab-4bab-8bab-abababababab'
const BUGUN = '2026-12-31'
const B = (o: Partial<EkranBasligi> = {}): EkranBasligi => ({ ...bosBaslik(BUGUN, SOR), cariId: CARI, ...o })
const K = (o: Partial<EkranKalemi> = {}): EkranKalemi => ({ id: 'k1', urunId: URUN, kod: 'LN-60', ad: 'Lineo 60', stok: 4, miktar: '2', fiyat: '100,50', isk: '0', kdv: '20', listeTL: 100.5, ...o })
const GIRDI = { baslik: B(), kalemler: [K()], bugun: BUGUN, cariUnvan: 'Deneme Mekanik', sorumluAd: 'Ayşe', satici: { unvan: 'Venthub' } }

afterEach(() => {
  vi.restoreAllMocks()
})

describe('onizlemeBelgesi', () => {
  it('ekran durumunu taslak teklif belgesine çevirir: numarasız, tarih bugün, geçerlilik ISO, alıcı cari unvanı, kalem ana birimde, iskonto yok, imza sorumlu', () => {
    const v = onizlemeBelgesi(GIRDI)
    expect(v).toEqual({
      durum: 'taslak',
      tarih: '2026-12-31',
      gecerlilik: '2027-01-30',
      para: 'TRY',
      satici: { unvan: 'Venthub' },
      alici: { unvan: 'Deneme Mekanik' },
      kalemler: [{ ad: 'Lineo 60', miktar: 2, fiyat: 100.5, kdv: 20, isk: [], kod: 'LN-60' }],
      imza: { ad: 'Ayşe' },
    })
    expect(v !== null && 'no' in v).toBe(false)
  })

  it('belge parası ekrandaki paradır; kodu boş kalemde kod alanı yoktur; sorumlu adı boşsa imza yoktur', () => {
    const v = onizlemeBelgesi({ ...GIRDI, baslik: B({ para: 'USD' }), kalemler: [K({ kod: '' })], sorumluAd: ' ' })
    expect(v?.para).toBe('USD')
    expect(v?.kalemler[0] && 'kod' in v.kalemler[0]).toBe(false)
    expect(v !== null && 'imza' in v).toBe(false)
  })

  it('hatalı ekranda null: cari yok, kalem yok, geçersiz sayı, iskonto, geçersiz geçerlilik, boş cari unvanı', () => {
    expect(onizlemeBelgesi({ ...GIRDI, baslik: B({ cariId: '' }) })).toBeNull()
    expect(onizlemeBelgesi({ ...GIRDI, kalemler: [] })).toBeNull()
    expect(onizlemeBelgesi({ ...GIRDI, kalemler: [K({ miktar: 'x' })] })).toBeNull()
    expect(onizlemeBelgesi({ ...GIRDI, kalemler: [K({ isk: '5' })] })).toBeNull()
    expect(onizlemeBelgesi({ ...GIRDI, baslik: B({ gecerlilik: '01.01.2020' }) })).toBeNull()
    expect(onizlemeBelgesi({ ...GIRDI, cariUnvan: '  ' })).toBeNull()
  })

  it('belgeye maliyet, alış ya da iç alan sızmaz: yalnız belge alanları vardır', () => {
    const v = onizlemeBelgesi(GIRDI)
    expect(Object.keys(v ?? {}).sort()).toEqual(['alici', 'durum', 'gecerlilik', 'imza', 'kalemler', 'para', 'satici', 'tarih'])
    expect(Object.keys(v?.kalemler[0] ?? {}).sort()).toEqual(['ad', 'fiyat', 'isk', 'kdv', 'kod', 'miktar'])
  })
})

describe('saticiKunyesi', () => {
  const FIRMA = { ...FIRMA_VARSAYILAN, firmaAdi: 'Venthub', ticaretUnvani: 'Venthub Ltd.', adres: 'Adres 1', vergiDairesi: 'Kadıköy', vkn: '1234567890', tckn: '11111111111', mersisNo: '0123', ticaretSicilNo: '55', telefon: '0212', eposta: 'a@b.c' }
  it('tüzelde VKN, şahısta T.C. kimlik no basılır; unvan ticaret unvanıdır, marka firma adı', () => {
    expect(saticiKunyesi(FIRMA)).toEqual({ unvan: 'Venthub Ltd.', marka: 'Venthub', adres: 'Adres 1', vergiDairesi: 'Kadıköy', vkn: '1234567890', mersis: '0123', sicilNo: '55', tel: '0212', eposta: 'a@b.c' })
    expect(saticiKunyesi({ ...FIRMA, firmaTuru: 'sahis' }).vkn).toBe('11111111111')
  })
  it('boş alan atlanır (uydurma değer yok); ticaret unvanı yoksa firma adı unvandır; varsayılan ayar boş künye verir', () => {
    expect(saticiKunyesi({ ...FIRMA, ticaretUnvani: ' ' }).unvan).toBe('Venthub')
    expect(saticiKunyesi(FIRMA_VARSAYILAN)).toEqual({})
  })
})

describe('belgeAdresi ve belgePenceresiniAc', () => {
  it('adres gömme kipi ve yeni teklif görünümüdür; yazdır yalnız istenince; adreste veri yok', () => {
    expect(belgeAdresi('/tr/panel/belge-onizle', false)).toBe('/tr/panel/belge-onizle?tur=teklif&surum=4&gom=1')
    expect(belgeAdresi('/tr/panel/belge-onizle', true)).toBe('/tr/panel/belge-onizle?tur=teklif&surum=4&gom=1&yazdir=1')
  })
  it('kabuğun dinlediği olayı istek ayrıntısıyla gönderir', () => {
    const olay = vi.fn()
    window.addEventListener(BELGE_OLAYI, olay)
    const veri = onizlemeBelgesi(GIRDI)
    if (veri === null) throw new Error('veri')
    belgePenceresiniAc({ ad: 'Önizle', href: '/x', tur: 'teklif', veri })
    window.removeEventListener(BELGE_OLAYI, olay)
    expect(olay).toHaveBeenCalledTimes(1)
    expect((olay.mock.calls[0]?.[0] as CustomEvent).detail).toMatchObject({ ad: 'Önizle', href: '/x', tur: 'teklif' })
    expect(BELGE_OLAYI).toBe('vh-belge-onizle')
  })
})
