import {
  aileAgirYukle,
  aileModelleriYukle,
  kategoriAgaciYukle,
  markaListesiYukle,
  markaSerileriYukle,
  modelGorselleriYukle,
  modelKademeleriYukle,
  modelYukle,
  ozellikSozlugunuYukle,
} from '@/lib/services/katalog/yukleyici'
import type { KarsilastirYukleyicileri } from './karsilastir'

/**
 * Karşılaştır ucunun gerçek bağlamaları (URN-270): ürün sayfasının mevcut önbellekli, çerezsiz yükleyicileri; yeni okuma YOKTUR.
 * SKU ile model okuması `modelYukle` (`liste(urun)` etiketi), çocuk okumalar model kimliğiyle etiketlidir.
 */
export const KARSILASTIR_YUKLEYICILERI: KarsilastirYukleyicileri = {
  model: (sku) => modelYukle(sku),
  seriler: () => markaSerileriYukle(),
  seriAgir: (aileId) => aileAgirYukle(aileId),
  markalar: () => markaListesiYukle(),
  kategoriAgaci: () => kategoriAgaciYukle(),
  gorseller: (modelId) => modelGorselleriYukle(modelId),
  kademeler: (modelId) => modelKademeleriYukle(modelId),
  ozellikSozlugu: () => ozellikSozlugunuYukle(),
  aileModelleri: (aileId) => aileModelleriYukle(aileId),
}
