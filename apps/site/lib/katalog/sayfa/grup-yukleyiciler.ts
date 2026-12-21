import {
  aileModelleriYukle,
  kategoriAgaciYukle,
  kategoriModelSayilariYukle,
  kategoriSssYukle,
  kategoriYukle,
  markaListesiYukle,
  markaSerileriYukle,
} from '@/lib/services/katalog/yukleyici'
import type { GrupYukleyicileri } from './grup'

/**
 * Ürün grubu sayfasının gerçek bağlamaları (TSR-150 GR): ürünler kökü ve seri/model listesiyle AYNI önbellekli, çerezsiz yükleyiciler
 * (`yukleyiciler.ts` ile aynı kalıp). Yeni okuma yoktur; kategori SSS'i (`kategoriSssYukle`) URN-195'ten beri vardır. Sarmallar çağrı
 * anında çözülür (bu dosyayı içe alan sayfa testleri yükleyici modülünü kısmen sahteler).
 */
export const GRUP_YUKLEYICILERI: GrupYukleyicileri = {
  kategori: (slug, dil) => kategoriYukle(slug, dil),
  kategoriAgaci: () => kategoriAgaciYukle(),
  modelSayilari: () => kategoriModelSayilariYukle(),
  seriler: () => markaSerileriYukle(),
  markalar: () => markaListesiYukle(),
  aileModelleri: (aileId) => aileModelleriYukle(aileId),
  sss: (kategoriId) => kategoriSssYukle(kategoriId),
}
