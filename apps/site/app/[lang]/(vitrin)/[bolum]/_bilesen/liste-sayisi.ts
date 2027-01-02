import type { KabukListesi } from '@/components/kabuk/liste-saglayici'

/**
 * "Teklif listesine git (n ürün)" kartlarının sayısı (URN-272): kabuk başlığındaki Teklif düğmesinin sayacıyla AYNI toplam, yani satır
 * değil ADET toplamı (`site-ust-bant.tsx` `sayac`). İki yer aynı listeyi ayrı biçimde sayarsa kullanıcı aynı ekranda iki farklı sayı görür
 * (seri sayfasında kart 1, düğme 2). Sağlayıcı yoksa ya da liste boşsa 0.
 */
export function listeUrunSayisi(liste: Pick<KabukListesi, 'urunler'> | null): number {
  return liste === null ? 0 : liste.urunler.reduce((toplam, u) => toplam + u.adet, 0)
}
