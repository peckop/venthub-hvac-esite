import {
  aileModelleriYukle,
  aileModelSiralariYukle,
  fotografliModellerYukle,
  kategoriAgaciYukle,
  kategoriSerileriYukle,
  kategoriSssYukle,
  kategoriYukle,
  markaListesiYukle,
  modelGalerileriYukle,
  modelGorselleriYukle,
  seriGorselYollariYukle,
  seriModelleriTopluYukle,
  ustAileKimlikleYukle,
} from '@/lib/services/katalog/yukleyici'
import { GRUP_YUKLEYICILERI } from './grup-yukleyiciler'
import type { TurYukleyicileri } from './tur-sayfasi-yukle'

/**
 * Ürün türü sayfasının gerçek bağlamaları: URN-188 D3 yükleyicileri (`React.cache` + etiketli kalıcı önbellek, çerezsiz anon okuma
 * istemcisi; `cookies()` okunmaz, sayfa statik/ISR kalır). Fiyat yükleyicisi BİLEREK içe alınmaz (sayfa fiyat göstermez).
 * Sarmallar çağrı anında çözülür (modül yüklenirken değil): bu dosyayı içe alan testler yükleyici modülünü kısmen sahteleyebilir.
 */
export const TUR_YUKLEYICILERI: TurYukleyicileri = {
  kategori: (slug, dil) => kategoriYukle(slug, dil),
  kategoriAgaci: () => kategoriAgaciYukle(),
  kategoriSerileri: (id) => kategoriSerileriYukle(id),
  aileModelleri: (id) => aileModelleriYukle(id),
  markalar: () => markaListesiYukle(),
  kategoriSss: (id) => kategoriSssYukle(id),
  fotografliModeller: () => fotografliModellerYukle(),
  seriGorselYollari: () => seriGorselYollariYukle(),
  modelGorselleri: (id) => modelGorselleriYukle(id),
  modelGalerileri: (idler) => modelGalerileriYukle(idler),
  seriModelleriToplu: (idler) => seriModelleriTopluYukle(idler),
  aileModelSiralari: async (id) => [...(await aileModelSiralariYukle(id))],
  ustAile: (id) => ustAileKimlikleYukle(id),
  // URN-317: iş süzmesinin `alan:` hedefleri grup sayfasıyla AYNI okumadan gelir.
  aileAlanKodlari: async () => (await GRUP_YUKLEYICILERI.aileAlanKodlari?.()) ?? new Map(),
}
