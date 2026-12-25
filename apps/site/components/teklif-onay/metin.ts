import { SECIM_KAYDI_ANAHTARLARI } from '@/components/ds/product/SecimKaydi'

/**
 * Müşteri teklif onay ekranının sözlük anahtarları (STS-52, TSR-200).
 *
 * Bileşenler düz Türkçe sabit YAZMAZ ve tam sözlüğü (~1 MB) içe almaz (INV-YENI-SITE-SOZLUK-3): sayfa (sunucu) dili doğrular,
 * `dilden-metin.ts` ile YALNIZ bu anahtarların değerlerini alır ve `metin` prop'u olarak verir. Eksik ya da boş anahtarda ekranda
 * `⟦anahtar⟧` görünür: çeviri eksikliği sessiz kalmaz (`teklifOnayMetni`).
 *
 * İki kaynak (`i18n/sozluk/site-ek.ts` dosya başı, madde 3):
 *  - HAZIR: prototipin üretilmiş sözlüğünde AYNI metinle bulunanlar (`mo.*` 62 anahtarın kullanılanları ve tablo, toplam, koşul
 *    etiketleri). Metin yeniden yazılmaz; prototip terimi değişirse ekran onunla değişir.
 *  - EK: prototipte karşılığı olmayanlar: `teklifOnay.*` ve SecimKaydi'nın kendi üç `secim.*` anahtarı.
 */

/** Üretilmiş sözlükte hazır anahtarlar. */
export const TEKLIF_ONAY_HAZIR_ANAHTARLAR = [
  // Başlık, durum, süre
  'mo.baslik',
  'mo.gecerli',
  'mo.suresi',
  'bl.tur-teklif',
  'tk.genel',
  'tk.a-gecerlilik',
  'tk.a-tarih',
  'tk.ad-musteri',
  'bl.d-gonderildi',
  'bl.d-kabul',
  'bl.d-siparise_dondu',
  'bl.d-kayip',
  'bl.d-suresi_doldu',
  'bl.d-eski_surum',
  'bl.d-taslak',
  'bl.d-onay_bekliyor',
  // Kalemler, toplamlar
  'tk.kalemler',
  'ql.bolum-n',
  'ql.urun',
  'ql.adet',
  'ql.fiyat',
  'ql.isk',
  'ql.tutar',
  'ql.ara-toplam',
  'ql.kdv',
  // Koşullar
  'tk.kosullar',
  'ta.kt-odeme',
  'ta.kt-teslim',
  'ta.kt-garanti',
  'js.Montaj',
  'ta.kt-kur',
  'ta.kt-genel',
  // Kabul
  'mo.kabul',
  'mo.kabul-not',
  'mo.ad',
  'mo.ad-hata',
  'mo.unvan',
  'pu.istege',
  'mo.on-bilgi',
  'mo.on-bilgi-son',
  'mo.mesafeli',
  'mo.mesafeli-son',
  'mo.onay-hata',
  'mo.cayma',
  'mo.kod-not',
  'mo.kod-gonder',
  'mo.kod-yeniden',
  'mo.kod',
  'mo.kod-gitti',
  'mo.kod-yanlis',
  'mo.kod-sure',
  'mo.onayla',
  'mo.vazgec',
  'mo.kabul-oldu',
  'mo.kabul-alt',
  'mo.kopya',
  'mo.kopya-tuketici',
  // Kapalı, eski sürüm
  'mo.kapali',
  'mo.kapali-alt',
  'mo.yeni-surum',
  'mo.yeni-surum-alt',
  'mo.yeni-surum-ac',
  // Yazdır, istek, ret, imzalı
  'mo.pdf',
  'mo.istek',
  'mo.istek-alt',
  'mo.istek-yer',
  'mo.gonder',
  'mo.istek-oldu',
  'mo.istek-bos',
  'mo.ret-neden',
  'mo.ret-bos',
  'mo.reddet',
  'mo.imzali',
  'mo.imzali-not',
  'mo.dosya-sec',
  'mo.imzali-oldu',
  // İletişim
  'mo.soru',
  't.whatsapp-ile-yaz',
  'mo.wa-mesaj',
  // Ağ ve genel hata (eylem uçları bağlanınca)
  'hesap.hata.ag',
  'hesap.hata.genel',
  // Belge önizlemesi (STS-92): bölüm adı (üretilmiş sözlük) ve belge açık değilken yazı (`site-ek.ts`'te, ortak vitrin anahtarı (STS-76, A-18))
  'mo.belge',
  'odeme.henuz-acik-degil',
  // Bulunamadı
  'mo.yok',
  'mo.yok-alt',
  't.destek',
] as const

/** Yalnız yeni sitenin metinleri (`i18n/sozluk/site-ek.ts`). */
export const TEKLIF_ONAY_EK_ANAHTARLAR = [
  'teklifOnay.satis-sorumlusu',
  'teklifOnay.kalem-1',
  'teklifOnay.gonderim-kapali',
  'teklifOnay.kdv-haric-toplam',
  'teklifOnay.surum-degisti',
  'teklifOnay.kabul-beklemede',
] as const

export const TEKLIF_ONAY_ANAHTARLARI = [
  ...TEKLIF_ONAY_HAZIR_ANAHTARLAR,
  ...TEKLIF_ONAY_EK_ANAHTARLAR,
  // DS `SecimKaydi` (TSR-119) kendi anahtar listesini taşır; üçü (`secim.*`) site-ek'tedir.
  ...SECIM_KAYDI_ANAHTARLARI,
] as const

export type TeklifOnayAnahtari = (typeof TEKLIF_ONAY_ANAHTARLARI)[number]

/** Sözlük parçası: anahtar → çeviri. Sunucu doldurur, istemci yalnız okur. */
export type TeklifOnayMetni = Readonly<Record<string, string>>

/** Anahtarın çevirisi; yoksa ya da boşsa `⟦anahtar⟧`. `{ad}` biçimli yer tutucular `degerler` ile doldurulur. */
export function teklifOnayMetni(metin: TeklifOnayMetni, anahtar: string, degerler?: Readonly<Record<string, string | number>>): string {
  const ham = metin[anahtar]
  if (ham === undefined || ham.trim() === '') return `⟦${anahtar}⟧`
  if (degerler === undefined) return ham
  return ham.replace(/\{(\w+)\}/g, (parca, ad: string) => {
    const d = degerler[ad]
    return d === undefined ? parca : String(d)
  })
}
