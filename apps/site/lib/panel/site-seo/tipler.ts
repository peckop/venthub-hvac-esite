import type { Dil } from '@/lib/dil'

/**
 * Panel › Mağaza › Arama motoru ve Yönlendirmeler tipleri (URN-390; şartname panelsiteseo SS-1..16, SM-1..9). SALT OKUNUR ekran:
 * kayıt tablosu (özel başlık/açıklama) ve yönlendirme yazma yolu yoktur; liste sitenin BUGÜN ürettiği değerleri gösterir.
 */

/** Sayfa türü (SS-6, SS-8): ürün grubu, ürün türü, seri, Bilgi Merkezi, sabit sayfa. */
export type SeoTuru = 'grup' | 'tur' | 'seri' | 'rehber' | 'sabit'

export const SEO_TURLERI: readonly SeoTuru[] = ['grup', 'tur', 'seri', 'rehber', 'sabit']

/**
 * Durum (SS-7): kayıt tablosu olmadığı için hiçbir sayfa "Özel" değildir. `uzun`: sayfanın bugün ürettiği sekme başlığı 60 ya da açıklaması 160
 * karakteri aşıyor (TR ya da EN).
 */
export type SeoDurumu = 'varsayilan' | 'uzun'

/** Her dil için değer; o dilde sayfa (ya da değer) yoksa `null` (başka dilden ödünç alınmaz). */
export type DilDegeri = Readonly<Record<Dil, string | null>>

export interface SeoSayfasi {
  /** Kararlı kimlik: `<tür öneki>:<kod>` (g: grup, t: tür, s: seri, r: rehber, sb: sabit). */
  id: string
  tur: SeoTuru
  /** Sayfanın adı (grup/tür/seri: veritabanındaki ad; rehber/sabit: sayfanın kendi başlığı, marka eki yok). */
  ad: DilDegeri
  /** Dil başına kanonik adres (rota modülünden); o dilde sayfa çizilmiyorsa `null`. */
  adres: DilDegeri
  /** Sayfanın bugün ürettiği `<title>` (marka eki dahil: `<başlık> | <marka>`); sayfa o dilde yoksa `null`. */
  baslik: DilDegeri
  /** Sayfanın bugün ürettiği meta description; sayfa açıklama üretmiyorsa `null`. */
  aciklama: DilDegeri
  durum: SeoDurumu
}

/** Google'ın yaklaşık kırptığı uzunluklar (şartname SM-2: uyarı, ret değil). */
export const BASLIK_SINIRI = 60
export const ACIKLAMA_SINIRI = 160

export type SeoOkuma =
  | { durum: 'tamam'; sayfalar: readonly SeoSayfasi[] }
  | { durum: 'bos' }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }

/** Yönlendirme satırı türü: sitenin `proxy.ts`inin gerçekten verdiği durum kodu (308 kalıcı yönlendirme, 410 kalkmış adres). */
export type YonlendirmeTuru = '308' | '410'

export interface YonlendirmeSatiri {
  /** Eski adres (dil önekli, sorgusuz); listede benzersizdir. */
  eski: string
  /** Yeni adres; 410 satırında yoktur (`null`). */
  yeni: string | null
  tur: YonlendirmeTuru
}

export type YonlendirmeOkuma = { durum: 'tamam'; satirlar: readonly YonlendirmeSatiri[] } | { durum: 'bos' }

/** Adres parametresi `bolum`: `yonlendirme` değilse `seo` (bilinmeyen değer seo'ya düşer, SS-2). */
export type SeoBolumu = 'seo' | 'yonlendirme'

export const YONLENDIRME_TURLERI: readonly YonlendirmeTuru[] = ['308', '410']
