import {
  aileAgirYukle,
  aileModelleriYukle,
  fotografliModellerYukle,
  kategoriAgaciYukle,
  kategoriSssYukle,
  markaListesiYukle,
  markaSerileriYukle,
  modelAdresiyleYukle,
  modelGalerileriYukle,
  modelGorselleriYukle,
  seriGorselYollariYukle,
  modelKademeleriYukle,
  ozellikSozlugunuYukle,
  ustAileKimlikleYukle,
  vitrinAyariYukle,
} from '@/lib/services/katalog/yukleyici'
import type { ModelYukleyicileri } from './model-sayfasi'

/**
 * Model sayfasının gerçek bağlamaları (TSR-150 MD): ürün sayfasının mevcut önbellekli, çerezsiz yükleyicileri; yeni okuma YOKTUR.
 * Fiyat yükleyicisi bilerek içe alınmaz (fiyat çerezli istemciyle okunur ve sayfayı dinamik yapar; satış kipi bu dilimde kapalıdır).
 * Sarmallar çağrı anında çözülür (bu dosyayı içe alan sayfa testleri yükleyici modülünü kısmen sahteler).
 */
export const MODEL_YUKLEYICILERI: ModelYukleyicileri = {
  model: (parca, dil) => modelAdresiyleYukle(parca, dil),
  seriler: () => markaSerileriYukle(),
  seriAgir: (aileId) => aileAgirYukle(aileId),
  markalar: () => markaListesiYukle(),
  kategoriAgaci: () => kategoriAgaciYukle(),
  gorseller: (modelId) => modelGorselleriYukle(modelId),
  kademeler: (modelId) => modelKademeleriYukle(modelId),
  ozellikSozlugu: () => ozellikSozlugunuYukle(),
  aileModelleri: (aileId) => aileModelleriYukle(aileId),
  sss: (kategoriId) => kategoriSssYukle(kategoriId),
  vitrinAyari: () => vitrinAyariYukle(),
  ustAile: (id) => ustAileKimlikleYukle(id),
  // URN-449: komşu satırların fotoğrafı tek ortak kuraldan (tür sayfasıyla aynı okumalar).
  fotografliModeller: () => fotografliModellerYukle(),
  seriGorselYollari: () => seriGorselYollariYukle(),
  modelGalerileri: (idler) => modelGalerileriYukle(idler),
}
