import { markaListesiYukle, modelGorselleriYukle, modelYukle, yayindakiSerilerYukle } from '@/lib/services/katalog/yukleyici'
import type { HesaplaYukleyicileri } from './hesapla-urunler'

/**
 * Hesapla sayfasının gerçek bağlamaları (URN-206): çerezsiz anon okuma istemcisi, `React.cache` + etiketli kalıcı önbellek (URN-193).
 * Fiyat yükleyicisi BİLEREK içe alınmaz; sayfa statik/ISR kalır (rendering-cache-standard §1).
 */
export const HESAPLA_YUKLEYICILERI: HesaplaYukleyicileri = {
  model: (sku) => modelYukle(sku),
  modelGorselleri: (modelId) => modelGorselleriYukle(modelId),
  yayindakiSeriler: () => yayindakiSerilerYukle(),
  markaListesi: () => markaListesiYukle(),
}
