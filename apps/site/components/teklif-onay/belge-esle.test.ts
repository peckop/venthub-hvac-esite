import { describe, expect, it } from 'vitest'
import { belgeToplami } from '@/components/ds/belge/hesap'
import { teklifBelgeVerisi } from './belge-esle'
import { ORNEK } from './teklif-onay.fikstur'

/**
 * STS-92 (FARK 1): müşteri görünüm modeli → A4 belge verisi (`TeklifVeri`, sürüm 3). Belge ekrandaki sayılarla AYNI olmak zorundadır:
 * müşteri iki ayrı toplam görmez. Tutarlar bağımsız kaynaktan (fikstürün elle hesaplanmış genel toplamı) denetlenir.
 */
const etiket = (k: string) => `E:${k}`
/* Örnek teklifin üçüncü kalemi fiyatsızdır (belge çizilmez); olumlu yollar iki fiyatlı kalemle sınanır (toplamlar aynı). */
const FIYATLI = { ...ORNEK, kalemler: ORNEK.kalemler.slice(0, 2) }

describe('teklifBelgeVerisi: görünüm modeli → belge', () => {
  it('örnek teklif: numara, durum, para ve tarihler taşınır; satıcı firma adıdır, alıcı müşteri adı', () => {
    const v = teklifBelgeVerisi({ ...FIYATLI, musteri: 'Acme Ltd.' }, etiket)
    expect(v).not.toBeNull()
    expect(v?.no).toBe('TK20260002')
    expect(v?.durum).toBe('gonderildi')
    expect(v?.para).toBe('TRY')
    expect(v?.tarih).toBe('2026-12-22')
    expect(v?.gecerlilik).toBe('2027-01-05')
    expect(v?.satici.unvan).toBe('Örnek Firma')
    expect(v?.alici.unvan).toBe('Acme Ltd.')
  })

  it('belge genel toplamı ekrandaki 14.976,58 ile AYNIDIR (kuruş: 1.497.658); KDV oranı toplamlardan türetilir (%20)', () => {
    const v = teklifBelgeVerisi(FIYATLI, etiket)!
    expect(v.kalemler.map((k) => k.kdv)).toEqual([20, 20])
    expect(belgeToplami(v.kalemler).genel).toBe(1497658)
  })

  it('HATA YOLU: fiyatı bilinmeyen kalem varsa belge çizilmez (0 fiyatla yazılmaz) → null', () => {
    expect(teklifBelgeVerisi(ORNEK, etiket)).toBeNull()
  })

  it('kalem: iskonto, açıklama ve miktar taşınır', () => {
    const v = teklifBelgeVerisi(FIYATLI, etiket)!
    expect(v.kalemler[0]).toMatchObject({ ad: 'Kanal tipi fan KT-250', miktar: 2, fiyat: 3120.12, not: 'EC motorlu' })
    expect(v.kalemler[1]?.isk).toEqual([10])
  })

  it('koşullar: yalnız dolu olanlar, etiketi çağıranın verdiği metinle', () => {
    const v = teklifBelgeVerisi({ ...FIYATLI, kosullar: { odeme: '%50 peşin', teslim: '  ', garanti: '2 yıl' } }, etiket)!
    expect(v.kosullar).toEqual([
      { ad: 'E:odeme', metin: '%50 peşin' },
      { ad: 'E:garanti', metin: '2 yıl' },
    ])
  })

  it('sorumlu imza satırına, kabul tarihi kabul kaydına taşınır', () => {
    const v = teklifBelgeVerisi({ ...FIYATLI, sorumlu: 'Ayşe Yılmaz', durum: 'kabul', kabul: { ad: 'Ali', unvan: null, tarih: '2026-12-23', tuketici: false } }, etiket)!
    expect(v.imza?.ad).toBe('Ayşe Yılmaz')
    expect(v.kabul?.tarih).toBe('2026-12-23')
  })

  it('HATA YOLU: kalem yok ya da sayılar tutmuyor (belge ekrandan farklı toplam gösterecekse) → null; sahte belge çizilmez', () => {
    expect(teklifBelgeVerisi({ ...ORNEK, kalemler: [] }, etiket)).toBeNull()
    expect(teklifBelgeVerisi({ ...ORNEK, toplamlar: { araToplam: 12480.48, kdv: 2496.1, genel: 20000 } }, etiket)).toBeNull()
    expect(teklifBelgeVerisi({ ...ORNEK, toplamlar: { araToplam: Number.NaN, kdv: 0, genel: Number.NaN } }, etiket)).toBeNull()
    expect(teklifBelgeVerisi({ ...ORNEK, kalemler: [{ ...ORNEK.kalemler[0]!, miktar: Number.NaN }] }, etiket)).toBeNull()
  })

  it('süresi dolmuş teklif: belge "süresi doldu" durumunu taşır (gönderildi yazıp imza istemez); kabul edilmişte durum değişmez', () => {
    expect(teklifBelgeVerisi(FIYATLI, etiket, true)?.durum).toBe('suresi_doldu')
    expect(teklifBelgeVerisi({ ...FIYATLI, durum: 'kabul' }, etiket, true)?.durum).toBe('kabul')
    expect(teklifBelgeVerisi(FIYATLI, etiket, false)?.durum).toBe('gonderildi')
  })

  it('HATA YOLU: karışık KDV (türetilen oran yasal orana oturmuyor, ör. %10 + %20 → %16,67) → null; yanlış oran yazılmaz', () => {
    const k = (fiyat: number) => ({ ...FIYATLI.kalemler[0]!, miktar: 1, fiyat, iskontolar: [], tutar: fiyat })
    const karisik = { ...FIYATLI, kalemler: [k(100), k(200)], toplamlar: { araToplam: 300, kdv: 50, genel: 350 } }
    expect(teklifBelgeVerisi(karisik, etiket)).toBeNull()
    expect(teklifBelgeVerisi({ ...karisik, toplamlar: { araToplam: 300, kdv: 60, genel: 360 } }, etiket)).not.toBeNull()
  })

  it('toplam toleransı: kalem sayısı kadar kuruş geçer, bir fazlası geçmez (belge ekranla aynı toplamı gösterir)', () => {
    const genel = FIYATLI.toplamlar.genel
    const n = FIYATLI.kalemler.length
    expect(teklifBelgeVerisi({ ...FIYATLI, toplamlar: { ...FIYATLI.toplamlar, genel: genel + n / 100 } }, etiket)).not.toBeNull()
    expect(teklifBelgeVerisi({ ...FIYATLI, toplamlar: { ...FIYATLI.toplamlar, genel: genel + (n + 1) / 100 } }, etiket)).toBeNull()
  })

  it('tarihsiz teklif: tarih ve geçerlilik boş metin (belge "—" yazar), çökmez', () => {
    const v = teklifBelgeVerisi({ ...FIYATLI, tarih: null, gecerlilik: null }, etiket)
    expect(v?.tarih).toBe('')
    expect(v?.gecerlilik).toBe('')
  })
})
