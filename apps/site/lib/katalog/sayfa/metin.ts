import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * Liste sayfalarının (ürünler kökü, kategori, seri; URN-189) istemci bileşenlerine giden sözlük parçası. SUNUCU tarafıdır;
 * `'use client'` dosyası bunu içe almaz (INV-YENI-SITE-SOZLUK-3). Tam sözlük (~1 MB) istemciye taşınmaz (kural 4): yalnız
 * `CategoryCard` ve `SeriesCard`'ın kullandığı anahtarlar (bileşen kaynağındaki `M('...')` çağrıları).
 */
export const KART_ANAHTARLARI = [
  'ds.n-model',
  // Telefon yaprak kartı tek modelde tekil anahtarı ister (`CategoryCard`); yoksa kart "⟦ds.n-model-1⟧" yazar (#3059 doğrulayıcı B1).
  'ds.n-model-1',
  'ds.n-tur',
  'ds.onizleme-sayfa-ac',
  'ds.tumu-n',
  'ds.kaydir-teklife',
  'ds.onizleme-modeller',
  'ds.onizleme-seri-ac',
  'ds.seri-sayfasi',
] as const satisfies readonly SozlukAnahtari[]

/** Sayfanın sunucuda çizdiği başlıklar (istemciye ayrıca gitmez, HTML'de metin olarak durur). */
export const BASLIK_ANAHTARLARI = {
  urunler: 'tx.e_urunler',
  altKategoriler: 't.alt-kategoriler',
  seriler: 't.urun-aileleri',
  modeller: 't.modeller',
} as const satisfies Record<string, SozlukAnahtari>

/** Dilin kart metni: yalnız `KART_ANAHTARLARI`. Anahtar sözlükte yoksa derleme kırmızıdır. */
export function kartMetniDilden(dil: Dil): Record<string, string> {
  const kaynak = sozluk(dil)
  return Object.fromEntries(KART_ANAHTARLARI.map((anahtar) => [anahtar, kaynak[anahtar]]))
}

/** Bileşenin sayı ve tarih biçimi için yerel ad. */
export function yerelAd(dil: Dil): string {
  return dil === 'tr' ? 'tr-TR' : 'en-US'
}
