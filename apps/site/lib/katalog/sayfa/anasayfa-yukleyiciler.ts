import {
  aileModelleriYukle,
  fotografliModellerYukle,
  kategoriAgaciYukle,
  kategoriSerileriYukle,
  markaListesiYukle,
  modelGorselleriYukle,
} from '@/lib/services/katalog/yukleyici'
import type { AnaSayfaYukleyicileri } from './anasayfa-yukle'

/**
 * Ana sayfanın gerçek bağlamaları (URN-212): URN-188 D3 yükleyicileri (`React.cache` + etiketli kalıcı önbellek, çerezsiz anon
 * okuma istemcisi; `cookies()` okunmaz, sayfa statik/ISR kalır). Fiyat yükleyicisi BİLEREK içe alınmaz: ana sayfa fiyat yüzeyi
 * değildir (`FIYAT_YUZEYLERI['ana-sayfa']` = false) ve fiyat çerezli istemciyle okunur.
 */
export const ANASAYFA_YUKLEYICILERI: AnaSayfaYukleyicileri = {
  kategoriAgaci: kategoriAgaciYukle,
  kategoriSerileri: kategoriSerileriYukle,
  aileModelleri: aileModelleriYukle,
  modelGorselleri: modelGorselleriYukle,
  fotografliModeller: fotografliModellerYukle,
  markaListesi: markaListesiYukle,
}
