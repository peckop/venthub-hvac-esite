/**
 * Panel › Katalog içeriği (URN-379; şartname sartname-panelkatalogicerik KI-1, KI-3..KI-7): okuma şekilleri. SALT OKUNUR.
 * Bu ekranlar canlıda saklanan bir ayarı göstermez: görünürlük, sıra, duyuru ve öne çıkan seri kayıtları için tablo YOKTUR (şartname C bölümü).
 * Yalnız iki gerçek okuma vardır: ana sayfanın bina sekmeleri (`uygulama_mahal`) ve Bilgi Merkezi yazı listesi (`icerik_yazi`).
 */

/** Ana sayfa bina sekmesi (`uygulama_mahal`, `tip` ≠ `mekan`). Adlar iki dilde ayrı taşınır; hangisinin çizileceğini çağıran seçer. */
export interface BinaSekmesi {
  id: string
  kod: string
  adTr: string
  adEn: string | null
}

export type SekmeOkuma = { durum: 'tamam'; sekmeler: readonly BinaSekmesi[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/** Bilgi Merkezi yazısı (`icerik_yazi`, `tur = 'rehber'`). `gorunur` = `durum === 'yayinda'` (ayrı bir görünürlük alanı yoktur). */
export interface RehberYazisi {
  id: string
  kod: string
  /** Konu kodu (`guvenlik`, `konfor`, `verimlilik`); kodsuz yazıda `null`. */
  raf: string | null
  baslik: string
  /** `yayin_tarihi` (YYYY-MM-DD) ya da `null`. */
  yayinTarihi: string | null
  gorunur: boolean
}

export type YaziOkuma = { durum: 'tamam'; yazilar: readonly RehberYazisi[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }
