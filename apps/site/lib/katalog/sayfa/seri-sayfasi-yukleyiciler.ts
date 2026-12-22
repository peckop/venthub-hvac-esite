import {
  aileModelleriYukle,
  aileYukle,
  fotografliModellerYukle,
  kategoriAgaciYukle,
  markaListesiYukle,
  markaSerileriYukle,
  modelGorselleriYukle,
  seriGorselYollariYukle,
  ustAileSerileriYukle,
} from '@/lib/services/katalog/yukleyici'
import type { SeriYukleyicileri } from './seri-sayfasi'

/**
 * Seri sayfasının gerçek bağlamaları (TSR-150 SR, URN-221): ürünler kökü, kategori ve model sayfalarıyla AYNI önbellekli, çerezsiz
 * yükleyiciler (`React.cache` + etiketli kalıcı önbellek). Yeni okuma yoktur. Sarmallar çağrı anında çözülür (bu dosyayı içe alan
 * sayfa testleri yükleyici modülünü kısmen sahteleyebilir). Fiyat yükleyicisi BİLEREK içe alınmaz (sayfa fiyat göstermez).
 *
 * `ustAile`: üst aile satırını KİMLİKLE okuyan yükleyici henüz yoktur (`ustAileYukle` yalnız slug ister). Kimliksiz okuma uydurulmaz:
 * `null` döner ve üst aile adı gerektiren yüzeyler (kırıntıdaki "Lineo serisi", "Bu ürün Lineo serisinden" bölümü) çizilmez.
 * ORTAK DOSYA İSTEĞİ: `lib/services/katalog/yukleyici.ts` `ustAileKimlikleYukle(ustAileId)` (etiket.sayfa/liste ile) eklenince bu satır ona bağlanır.
 */
export const SERI_YUKLEYICILERI: SeriYukleyicileri = {
  aile: (slug, dil) => aileYukle(slug, dil),
  aileModelleri: (id) => aileModelleriYukle(id),
  kategoriAgaci: () => kategoriAgaciYukle(),
  markalar: () => markaListesiYukle(),
  seriler: () => markaSerileriYukle(),
  ustAileSerileri: (id) => ustAileSerileriYukle(id),
  ustAile: () => Promise.resolve(null),
  fotografliModeller: () => fotografliModellerYukle(),
  seriGorselYollari: () => seriGorselYollariYukle(),
  modelGorselleri: (id) => modelGorselleriYukle(id),
}
