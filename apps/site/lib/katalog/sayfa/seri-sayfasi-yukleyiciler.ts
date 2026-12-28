import {
  aileModelleriYukle,
  aileModelSiralariYukle,
  aileYukle,
  fotografliModellerYukle,
  kategoriAgaciYukle,
  markaListesiYukle,
  markaSerileriYukle,
  modelGalerileriYukle,
  modelGorselleriYukle,
  seriEgriKademeleriYukle,
  seriGorselYollariYukle,
  seriSesKademeleriYukle,
  ustAileIcerikYukle,
  ustAileKimlikleYukle,
  ustAileSerileriYukle,
  yayindakiModelAdlariYukle,
  yayindakiSkularYukle,
} from '@/lib/services/katalog/yukleyici'
import type { SeriYukleyicileri } from './seri-sayfasi'

/**
 * Seri sayfasının gerçek bağlamaları (TSR-150 SR, URN-221): ürünler kökü, kategori ve model sayfalarıyla AYNI önbellekli, çerezsiz
 * yükleyiciler (`React.cache` + etiketli kalıcı önbellek). Yeni okuma: `ustAile` (URN-260) ve `seriEgriKademeleri` (URN-278: serinin P-Q eğrileri, `model_id in (…)` TEK okuma; "Fan performansı" ve ihtiyaç süzmesi). `seriSesKademeleri` serinin modellerinin Lp dolu
 * kademelerini TEK toplu okumayla getirir (`model_id in (…)`, model başına ayrı okuma değil); etiketi mevcut kademe olayının çektiğiyle aynıdır. Sarmallar çağrı anında çözülür (bu dosyayı içe alan
 * sayfa testleri yükleyici modülünü kısmen sahteleyebilir). Fiyat yükleyicisi BİLEREK içe alınmaz (sayfa fiyat göstermez).
 *
 * `ustAile` (URN-260): üst aile satırını KİMLİKLE okuyan `ustAileKimlikleYukle` (önbellekli, `liste(aileSayfa)` etiketli). Kimliği boş
 * seride çağrılmaz (`seriSayfasi` yalnız `ust_aile_id` doluyken çağırır).
 */
export const SERI_YUKLEYICILERI: SeriYukleyicileri = {
  aile: (slug, dil) => aileYukle(slug, dil),
  aileModelleri: (id) => aileModelleriYukle(id),
  aileModelSiralari: (id) => aileModelSiralariYukle(id),
  kategoriAgaci: () => kategoriAgaciYukle(),
  markalar: () => markaListesiYukle(),
  seriler: () => markaSerileriYukle(),
  ustAileSerileri: (id) => ustAileSerileriYukle(id),
  ustAile: (id) => ustAileKimlikleYukle(id),
  // `katalog_ust_aile.icerik` (KTL-224, URN-333): aile sayfasındaki `icerik` yükleyicisiyle AYNI önbellekli okuma. Kolon boşsa katalog sayfası verisi
  // yoktur ve "Katalog modu" düğmesi çizilmez; dolu olsa da seri kodu `katalogModu.sayfa` içinde değilse çizilmez (seriSayfasi).
  ustAileIcerik: (ustAileId) => ustAileIcerikYukle(ustAileId),
  fotografliModeller: () => fotografliModellerYukle(),
  seriGorselYollari: () => seriGorselYollariYukle(),
  modelGorselleri: (id) => modelGorselleriYukle(id),
  modelGalerileri: (idler) => modelGalerileriYukle(idler),
  seriSesKademeleri: (idler, dil) => seriSesKademeleriYukle(idler, dil),
  seriEgriKademeleri: (idler, dil) => seriEgriKademeleriYukle(idler, dil),
  yayindakiSkular: (skular) => yayindakiSkularYukle(skular),
  yayindakiModelAdlari: (skular) => yayindakiModelAdlariYukle(skular),
}
