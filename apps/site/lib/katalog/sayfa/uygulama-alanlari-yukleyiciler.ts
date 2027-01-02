import {
  aileUygulamaEtiketleriYukle,
  bolumKalemleriYukle,
  kategoriAgaciYukle,
  mahalListesiYukle,
  mahalParcalariYukle,
  markaListesiYukle,
  markaSerileriYukle,
  uygulamaAlanlariYukle,
  uygulamaBolumleriYukle,
} from '@/lib/services/katalog/yukleyici'
import type { UygulamaAlanlariYukleyicileri } from './uygulama-alanlari'

/**
 * Uygulama alanları sayfalarının gerçek bağlamaları (URN-233): URN-188 D3 yükleyicileri (`React.cache` + etiketli kalıcı önbellek, çerezsiz anon okuma istemcisi;
 * `cookies()` okunmaz, sayfa statik/ISR kalır). Yeni okuma YOKTUR: ana sayfa ve marka sayfalarının önbellekli okumaları paylaşılır (mahal, parça, bölüm, kalem, alan,
 * seri etiketi `liste(uygulama)` etiketini; model sayılı seriler `liste(aile)` ve `liste(urun)` etiketlerini taşır; kategori ağacı kendi etiketini). Bu yüzden bir
 * mahal, bölüm ya da seri olayı bu sayfaların ISR girdisini de düşürür (`rendering-cache-standard.md`). Fiyat yükleyicisi BİLEREK yoktur: sayfa fiyat göstermez.
 * Sarmal çağrı anında çözülür (modül yüklenirken değil): başka sayfaların testleri yükleyici modülünü kısmen sahteler.
 */
export const UYGULAMA_ALANLARI_YUKLEYICILERI: UygulamaAlanlariYukleyicileri = {
  kategoriAgaci: () => kategoriAgaciYukle(),
  mahalListesi: () => mahalListesiYukle(),
  mahalParcalari: () => mahalParcalariYukle(),
  uygulamaBolumleri: () => uygulamaBolumleriYukle(),
  bolumKalemleri: () => bolumKalemleriYukle(),
  uygulamaAlanlari: () => uygulamaAlanlariYukle(),
  aileUygulamaEtiketleri: () => aileUygulamaEtiketleriYukle(),
  seriler: () => markaSerileriYukle(),
  markaListesi: () => markaListesiYukle(),
}
