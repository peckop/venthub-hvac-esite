/**
 * Müşteri teklif onay ekranının sözlük anahtarları (STS-52, TSR-200; v3: STS-148, TO3-30).
 *
 * Bileşenler düz Türkçe sabit YAZMAZ ve tam sözlüğü (~1 MB) içe almaz (INV-YENI-SITE-SOZLUK-3): sayfa (sunucu) dili doğrular,
 * `dilden-metin.ts` ile YALNIZ bu anahtarların değerlerini alır ve `metin` prop'u olarak verir. Eksik ya da boş anahtarda ekranda
 * `⟦anahtar⟧` görünür: çeviri eksikliği sessiz kalmaz (`teklifOnayMetni`).
 *
 * İki kaynak (`i18n/sozluk/site-ek.ts` dosya başı, madde 3):
 *  - HAZIR: prototipin üretilmiş sözlüğünde AYNI metinle bulunanlar (`mo.*` anahtarlarının kullanılanları). Metin yeniden yazılmaz;
 *    prototip terimi değişirse ekran onunla değişir. Üretilmiş `tr.ts` / `en.ts` mühürlüdür, elle eklenmez.
 *  - EK: prototipte karşılığı olmayanlar: `teklifOnay.*`.
 *
 * v3'te kalem tablosu, toplamlar, koşullar ve sorumlu belgenin içindedir (`belge-esle.ts`): `ql.*`, `tk.kalemler`, `tk.kosullar` ve
 * özet şeridi etiketleri artık sayfada kullanılmaz. Koşul etiketleri (`ta.kt-*`, `js.Montaj`) belge verisini beslediği için kalır.
 */

/** Üretilmiş sözlükte hazır anahtarlar. */
export const TEKLIF_ONAY_HAZIR_ANAHTARLAR = [
  // Başlık ve aşama şeridi
  'mo.baslik',
  'mo.alt',
  'tk.firma-yok',
  'tk.asama',
  // Kırıntı (kabuk şeridi): "Anasayfa › Teklifiniz"
  'tx.e_anasayfa',
  'tx.e_konumN',
  'ds.konum-gizli-seviyeler',
  'ds.bolumler',
  'ds.diger-n',
  // Durum adları (aşama şeridi ve kapalı kutu)
  'bl.d-gonderildi',
  'bl.d-kabul',
  'bl.d-siparise_dondu',
  'bl.d-kismi_siparis',
  'bl.d-is_emrine_dondu',
  'bl.d-kayip',
  'bl.d-iptal',
  'bl.d-suresi_doldu',
  'bl.d-eski_surum',
  'bl.d-taslak',
  'bl.d-onay_bekliyor',
  // Özet kartı
  'mo.gecerli',
  'mo.suresi',
  'bl.tur-teklif',
  'tk.genel',
  // Belge koşul etiketleri (belge verisini besler, `belge-esle.ts`)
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
  // Yazdır, ödeme planı, ekler, mesajlar, istek, ret, imzalı
  'mo.pdf',
  'mo.plan',
  'mo.ekler',
  'mo.ek-not',
  'mo.pm',
  'mo.pm-alt',
  'mo.pm-yaz',
  'mo.pm-satici',
  'mo.pm-siz',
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
  // Belge önizlemesi: bölüm adı (üretilmiş sözlük) ve belge açık değilken yazı (`site-ek.ts`'te, ortak vitrin anahtarı (STS-76, A-18))
  'mo.belge',
  'odeme.henuz-acik-degil',
  // Bulunamadı
  'mo.yok',
  'mo.yok-alt',
  't.destek',
] as const

/** Yalnız yeni sitenin metinleri (`i18n/sozluk/site-ek.ts`). */
export const TEKLIF_ONAY_EK_ANAHTARLAR = ['teklifOnay.gonderim-kapali', 'teklifOnay.surum-degisti', 'teklifOnay.kabul-beklemede'] as const

export const TEKLIF_ONAY_ANAHTARLARI = [...TEKLIF_ONAY_HAZIR_ANAHTARLAR, ...TEKLIF_ONAY_EK_ANAHTARLAR] as const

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
