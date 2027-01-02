import { describe, expect, it } from 'vitest'
import { belgeToplami } from '@/components/ds/belge/hesap'
import { teklifBelgeVerisi } from './belge-esle'
import { ORNEK } from './teklif-onay.fikstur'

/**
 * STS-92 (FARK 1): müşteri görünüm modeli → A4 belge verisi (`TeklifVeri`, sürüm 3). Belge ekrandaki sayılarla AYNI olmak zorundadır:
 * müşteri iki ayrı toplam görmez. Tutarlar bağımsız kaynaktan (fikstürün elle hesaplanmış genel toplamı) denetlenir.
 */
const etiket = (k: string) => `E:${k}`
/** Tam satıcı künyesi (SINAMA verisi, gerçek firma değil): belge ancak künye tamamken çizilir. */
const KUNYE = { unvan: 'Örnek Firma', adres: 'Örnek Mah. 1, İstanbul', vergiDairesi: 'Örnek VD', vkn: '0000000000', mersis: '0000000000000000' }
const esle = (g: Parameters<typeof teklifBelgeVerisi>[0], e: typeof etiket, bitti = false) => teklifBelgeVerisi(g, e, bitti, KUNYE)
/* Örnek teklifin üçüncü kalemi fiyatsızdır (belge çizilmez); olumlu yollar iki fiyatlı kalemle sınanır (toplamlar aynı). */
const FIYATLI = { ...ORNEK, kalemler: ORNEK.kalemler.slice(0, 2) }

describe('teklifBelgeVerisi: görünüm modeli → belge', () => {
  it('örnek teklif: numara, durum, para ve tarihler taşınır; satıcı firma adıdır, alıcı müşteri adı', () => {
    const v = esle({ ...FIYATLI, musteri: 'Acme Ltd.' }, etiket)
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
    const v = esle(FIYATLI, etiket)!
    expect(v.kalemler.map((k) => k.kdv)).toEqual([20, 20])
    expect(belgeToplami(v.kalemler).genel).toBe(1497658)
  })

  it('GERÇEK yol: fiyatı bilinmeyen kalem varsa belge çizilmez (imzalı belgede 0,00 bedelsiz satış gibi okunur) → null', () => {
    expect(esle(ORNEK, etiket)).toBeNull()
  })

  it('ÖRNEK yolu: fiyatı bilinmeyen kalem prototipteki gibi 0 fiyat ve 0 tutarla yazılır; genel toplam ekrandakiyle aynı (14.976,58)', () => {
    const v = teklifBelgeVerisi(ORNEK, etiket, false, KUNYE, { ornek: true })!
    expect(v.kalemler[2]).toMatchObject({ fiyat: 0, miktar: 1 })
    expect(belgeToplami(v.kalemler).genel).toBe(1497658)
  })

  it('ÖRNEK seçeneği: künye tam olmasa da belge çizilir ve unvan örnek künyedendir; seçenek olmadan aynı künye belgeyi KAPATIR (gerçek yol)', () => {
    const eksik = { unvan: 'Örnek A.Ş.', vkn: '0000000000', mersis: '0000000000000000' }
    expect(teklifBelgeVerisi(FIYATLI, etiket, false, eksik)).toBeNull()
    const v = teklifBelgeVerisi(FIYATLI, etiket, false, eksik, { ornek: true })
    expect(v).not.toBeNull()
    expect(v?.satici.unvan).toBe('Örnek A.Ş.')
    expect(teklifBelgeVerisi(FIYATLI, etiket, false, undefined, { ornek: true })?.satici.unvan).toBe('Örnek Firma')
  })

  it('ÖRNEK seçeneği sayıları gevşetmez: toplam tutmuyorsa örnekte de belge çizilmez', () => {
    expect(teklifBelgeVerisi({ ...FIYATLI, toplamlar: { ...FIYATLI.toplamlar, genel: 1 } }, etiket, false, KUNYE, { ornek: true })).toBeNull()
  })

  it('kalem: iskonto, açıklama ve miktar taşınır', () => {
    const v = esle(FIYATLI, etiket)!
    expect(v.kalemler[0]).toMatchObject({ ad: 'Kanal tipi fan KT-250', miktar: 2, fiyat: 3120.12, not: 'EC motorlu' })
    expect(v.kalemler[1]?.isk).toEqual([10])
  })

  it('koşullar: yalnız dolu olanlar, etiketi çağıranın verdiği metinle', () => {
    const v = esle({ ...FIYATLI, kosullar: { odeme: '%50 peşin', teslim: '  ', garanti: '2 yıl' } }, etiket)!
    expect(v.kosullar).toEqual([
      { ad: 'E:odeme', metin: '%50 peşin' },
      { ad: 'E:garanti', metin: '2 yıl' },
    ])
  })

  it('sorumlu imza satırına, kabul tarihi kabul kaydına taşınır', () => {
    const v = esle({ ...FIYATLI, sorumlu: 'Ayşe Yılmaz', durum: 'kabul', kabul: { ad: 'Ali', unvan: null, tarih: '2026-12-23', tuketici: false } }, etiket)!
    expect(v.imza?.ad).toBe('Ayşe Yılmaz')
    expect(v.kabul?.tarih).toBe('2026-12-23')
  })

  it('HATA YOLU: kalem yok ya da sayılar tutmuyor (belge ekrandan farklı toplam gösterecekse) → null; sahte belge çizilmez', () => {
    expect(esle({ ...ORNEK, kalemler: [] }, etiket)).toBeNull()
    expect(esle({ ...ORNEK, toplamlar: { araToplam: 12480.48, kdv: 2496.1, genel: 20000 } }, etiket)).toBeNull()
    expect(esle({ ...ORNEK, toplamlar: { araToplam: Number.NaN, kdv: 0, genel: Number.NaN } }, etiket)).toBeNull()
    expect(esle({ ...ORNEK, kalemler: [{ ...ORNEK.kalemler[0]!, miktar: Number.NaN }] }, etiket)).toBeNull()
  })

  it('süresi dolmuş teklif: belge "süresi doldu" durumunu taşır (gönderildi yazıp imza istemez); kabul edilmişte durum değişmez', () => {
    expect(esle(FIYATLI, etiket, true)?.durum).toBe('suresi_doldu')
    expect(esle({ ...FIYATLI, durum: 'kabul' }, etiket, true)?.durum).toBe('kabul')
    expect(esle(FIYATLI, etiket, false)?.durum).toBe('gonderildi')
  })

  it('HATA YOLU: karışık KDV (türetilen oran yasal orana oturmuyor, ör. %10 + %20 → %16,67) → null; yanlış oran yazılmaz', () => {
    const k = (fiyat: number) => ({ ...FIYATLI.kalemler[0]!, miktar: 1, fiyat, iskontolar: [], tutar: fiyat })
    const karisik = { ...FIYATLI, kalemler: [k(100), k(200)], toplamlar: { araToplam: 300, kdv: 50, genel: 350 } }
    expect(esle(karisik, etiket)).toBeNull()
    expect(esle({ ...karisik, toplamlar: { araToplam: 300, kdv: 60, genel: 360 } }, etiket)).not.toBeNull()
  })

  it('toplam toleransı: kalem sayısı kadar kuruş geçer, bir fazlası geçmez (belge ekranla aynı toplamı gösterir)', () => {
    const genel = FIYATLI.toplamlar.genel
    const n = FIYATLI.kalemler.length
    expect(esle({ ...FIYATLI, toplamlar: { ...FIYATLI.toplamlar, genel: genel + n / 100 } }, etiket)).not.toBeNull()
    expect(esle({ ...FIYATLI, toplamlar: { ...FIYATLI.toplamlar, genel: genel + (n + 1) / 100 } }, etiket)).toBeNull()
  })

  it('KÜNYE: satıcı künyesi verilmediyse ya da eksikse belge çizilmez (uyarı şeridi müşteriye gitmez); tamamlanınca KENDİLİĞİNDEN çizilir', () => {
    expect(teklifBelgeVerisi(FIYATLI, etiket)).toBeNull()
    expect(teklifBelgeVerisi(FIYATLI, etiket, false, { ...KUNYE, vkn: '' })).toBeNull()
    expect(teklifBelgeVerisi(FIYATLI, etiket, false, { ...KUNYE, mersis: undefined })).toBeNull()
    expect(teklifBelgeVerisi(FIYATLI, etiket, false, { ...KUNYE, mersis: undefined, sicilNo: '12345' })).not.toBeNull()
    expect(teklifBelgeVerisi(FIYATLI, etiket, false, KUNYE)?.satici).toMatchObject({ vkn: '0000000000', adres: KUNYE.adres })
  })

  it('tarihsiz teklif: tarih ve geçerlilik boş metin (belge "—" yazar), çökmez', () => {
    const v = esle({ ...FIYATLI, tarih: null, gecerlilik: null }, etiket)
    expect(v?.tarih).toBe('')
    expect(v?.gecerlilik).toBe('')
  })
})
