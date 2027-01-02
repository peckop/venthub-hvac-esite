/**
 * Ana sayfa bölümleri (URN-379; şartname KI-3, KM-4; prototip KatalogIcerik.dc.html 18-19 ve `anaBolumler`, katalog.js:798).
 *
 * BU LİSTE REPO KAYNAĞIDIR, VERİTABANI DEĞİL: canlıda ana sayfa bölüm sırası ve gizli bölümler için tablo yoktur (şartname E-3). Liste, sitenin bugün
 * çizdiği ana sayfa bölümlerinin sitedeki sırasıdır; kaynağı `app/[lang]/(vitrin)/page.tsx` ve `_bilesen/*` içindeki `data-as` işaretleridir:
 *   kisisel  `urun-seridi.tsx` (tekrar gelen ziyaretçide kapağın üstünde "Son baktıklarınız")
 *   kim      `mahal-secici.tsx` (kapak ve bina sekmeleri)
 *   one      kapağın içinde (öne çıkan seriler bandı), `kim`in hemen ardında
 *   alan     kapağın içinde (uygulama alanı çipleri), `one`ın ardında
 *   adim     `anasayfa-bolumleri.tsx` (Nasıl teklif alınır)
 *   marka    `anasayfa-bolumleri.tsx` (Markalar)
 *   rehber   `rehber-bolumu.tsx` (Bilgi Merkezi)
 * Küme prototipin kendi listesidir (`anaBolumler`, katalog.js:798: kim, kisisel, one, alan, adim, rehber, marka); `grup` prototipte ayrı bölüm değildir, listede yoktur.
 * Sıra sitenin bugünkü sırasıdır (OPS 25 Aralık).
 * Site bu listeyi OKUMAZ; yani listeyi değiştirmek siteyi değiştirmez. Sıra ve görünürlük kaydı gelince bu sabit kalkar (KATALOG'a istek).
 *
 * `ad` ve `alt` sözlük anahtarlarıdır; anahtar sözlükte yoksa satır çizilmez (boş başlıklı satır olmaz) ve `metin.ts` `EKSIK_ANAHTARLAR`'da listelenir.
 */
export interface AnaSayfaBolumu {
  kimlik: string
  ad: string
  alt: string
}

export const ANA_SAYFA_BOLUMLERI = [
  { kimlik: 'kisisel', ad: 'pn.as-kisisel', alt: 'pn.as-kisisel-alt' },
  { kimlik: 'kim', ad: 'pn.as-kim', alt: 'pn.as-kim-alt' },
  { kimlik: 'one', ad: 'pn.as-one', alt: 'pn.as-one-alt' },
  { kimlik: 'alan', ad: 'pn.as-alan', alt: 'pn.as-alan-alt' },
  { kimlik: 'adim', ad: 'pn.as-adim', alt: 'pn.as-adim-alt' },
  { kimlik: 'marka', ad: 'pn.as-marka', alt: 'pn.as-marka-alt' },
  { kimlik: 'rehber', ad: 'pn.as-rehber', alt: 'pn.as-rehber-alt' },
] as const satisfies readonly AnaSayfaBolumu[]
