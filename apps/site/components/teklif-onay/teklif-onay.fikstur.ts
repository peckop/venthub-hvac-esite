import { teklifOnayMetniDilden } from './dilden-metin'
import type { TeklifOnayGorunumu } from '@/lib/teklif/onay/gorunum'

/**
 * Teklif onay görünümünün test örneği (STS-52, TSR-200): şartnamenin ölçüldüğü örnek teklif (TK20260002; genel toplam
 * 14.976,58 ₺; 3 kalem; 14 gün geçerli). Sayılar ayrı hesaplanmıştır: 6.240,24 × 2 = 12.480,48; KDV %20 = 2.496,10; genel 14.976,58.
 * Üçüncü kalemin fiyatı yoktur (prototip örnek verisinde QE-B fiyatsız geldi): fiyat hücresi boş, tutar "0,00 ₺".
 */
export const BUGUN = '2026-12-22'

export const ORNEK: TeklifOnayGorunumu = {
  no: 'TK20260002',
  surum: '3',
  firma: 'Örnek Firma',
  durum: 'gonderildi',
  para: 'TRY',
  tarih: '2026-12-22',
  gecerlilik: '2027-01-05',
  musteri: null,
  tuketiciMi: false,
  kalemler: [
    { ad: 'Kanal tipi fan KT-250', aciklama: 'EC motorlu', miktar: 2, fiyat: 3120.12, iskontolar: [], tutar: 6240.24 },
    { ad: 'Hava perdesi HP-100', aciklama: null, miktar: 1, fiyat: 6933.6, iskontolar: [10], tutar: 6240.24 },
    { ad: 'Hız kontrol anahtarı HK-3', aciklama: null, miktar: 1, fiyat: null, iskontolar: [], tutar: 0 },
  ],
  toplamlar: { araToplam: 12480.48, kdv: 2496.1, genel: 14976.58 },
  kosullar: {},
  sorumlu: null,
  yeniSurum: null,
  kabul: null,
  iletisim: null,
  imzaliDosyaAdi: null,
}

/** Geçerli bir seçim bağlamı kaydı (lib/teklif/secim-baglami.ornekler.json ile aynı biçim). */
export const GECERLI_SECIM = {
  surum: 1,
  yontem: 'egri',
  debiM3h: 4200,
  basincPa: 180,
  kademe: '2',
  calismaNoktasi: { q: 4350, p: 172 },
  hat: null,
  hukum: 'yeter',
  kaydedildi: '2026-12-14T11:13:08.123Z',
} as const

export const GIRILMEDI_SECIM = {
  surum: 1,
  yontem: 'girilmedi',
  debiM3h: null,
  basincPa: null,
  kademe: null,
  calismaNoktasi: null,
  hat: null,
  hukum: null,
  kaydedildi: '2026-12-14T11:13:08.123Z',
} as const

export const METIN_TR = teklifOnayMetniDilden('tr')
export const METIN_EN = teklifOnayMetniDilden('en')
