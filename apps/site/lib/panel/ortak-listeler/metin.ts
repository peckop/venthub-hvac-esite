import { ODEME_KODLARI, PARA_KODLARI, PROJE_TURLERI } from './varsayilan'

/**
 * Panel › Ortak listeler metni (URN-413 B). Saf modül: `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4); sayfanın sunucu bileşeni bu anahtarları
 * sözlükten seçip `metin` olarak verir (`app/[lang]/(panel)/panel/ayarlar/ortak-listeler/metin-dilden.ts`). Anahtarların hepsi üretilmiş sözlükte (ya da
 * `site-ek.ts`'te) vardır, yedek metin yoktur; varlığı `metin.test.ts` ölçer. Anahtar adları sözlükle birebirdir.
 */

export const ORTAK_ANAHTARLARI = [
  // sayfa kabı: başlık, alt (kırıntıyı kabuk verir), kural, yükleniyor, devre dışı ipucu
  'ol.baslik', 'ol.alt', 'ol.kural', 'liste.yukleniyor', 'pu.henuz-acik-degil', 'pn.anasayfa', 'pn.geri', 'pn.diger-islemler', 'ol.kullanim-yok-ipucu',
  // beş kartın başlığı ve açıklaması (sıra: ödeme, teslim, ölçü birimleri, para, proje)
  'ol.odeme', 'ol.odeme-ac', 'ol.teslim', 'ol.teslim-ac', 'ol.birim', 'ol.birim-ac', 'ol.para', 'ol.para-ac', 'ol.proje', 'ol.proje-ac',
  // satır: ad, temel değer, tam sayı, kullanım, pasif, sil, yerel para
  'ol.c-ad', 'ol.sabit', 'st.bi-tam', 'ol.kullanimda-n', 'ol.kullanilmiyor', 'ol.pasif', 'ol.sil', 'ol.yerel', 'ol.h-ol-yerel',
  // boş ve hata durumları (birim kartı)
  'ol.bos', 'liste.okunamadi', 'liste.yetkisiz',
  // ekleme formu
  'ol.yeni-kod', 'ol.yeni-ad', 'ol.yer-odeme', 'ol.yer-teslim', 'ol.yer-para', 'ol.yer-proje', 'st.bi-yeni', 'st.bi-yeni-yer', 'st.bi-ekle',
  'ol.yer-ad-odeme', 'ol.yer-ad-teslim', 'ol.yer-ad-para', 'ol.yer-ad-proje', 'ol.yer-ad-birim',
  // ayar yedeği
  'ol.yd-baslik', 'ol.yd-ac', 'ol.yd-yetki', 'ol.yd-indir', 'ol.yd-sec', 'ol.yd-dosya', 'ol.yd-dosya-ac', 'bk.yd-indir',
] as const

/** Değer adlarının anahtarları: ödeme `ca.odeme-<kod>`, para `pf.p-<KOD>`, proje türü `ds.teklif-*` (teklif formuyla aynı kayıt). Teslim şekli adsızdır. */
export const AD_ANAHTARLARI: readonly string[] = [
  ...ODEME_KODLARI.map((k) => `ca.odeme-${k}`),
  ...PARA_KODLARI.map((k) => `pf.p-${k}`),
  ...PROJE_TURLERI.map((p) => p.anahtar),
]

/** Ölçü birimi adı yedeği: `pk.b2-<kod>` (adet, set, takım, kutu, paket, metre, m², m³, kg, litre, saat, gün, götürü). Önek olarak seçilir. */
export const BIRIM_AD_ONEKI = 'pk.b2-'

export type OrtakMetni = Readonly<Record<string, string>>

/** Telefonda ve masaüstünde ayar yedeği kartının (istemci) ihtiyaç duyduğu anahtarlar. */
export const YEDEK_ANAHTARLARI = ['ol.yd-baslik', 'ol.yd-ac', 'ol.yd-yetki', 'ol.yd-indir', 'ol.yd-sec', 'ol.yd-dosya', 'ol.yd-dosya-ac', 'bk.yd-indir', 'pu.henuz-acik-degil'] as const
