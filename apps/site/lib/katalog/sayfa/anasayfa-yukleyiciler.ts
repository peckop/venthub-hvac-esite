import {
  aileModelleriYukle,
  aileUygulamaEtiketleriYukle,
  bolumKalemleriYukle,
  fotografliModellerYukle,
  seriGorselYollariYukle,
  kategoriAgaciYukle,
  kategoriModelSayilariYukle,
  kategoriSerileriYukle,
  mahalListesiYukle,
  mahalParcalariYukle,
  markaListesiYukle,
  modelGorselleriYukle,
  rehberAileBaglariYukle,
  rehberListesiYukle,
  uygulamaAlanlariYukle,
  uygulamaBolumleriYukle,
  yayindakiSerilerYukle,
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
  seriGorselYollari: seriGorselYollariYukle,
  markaListesi: markaListesiYukle,
  modelSayilari: kategoriModelSayilariYukle,
  mahalListesi: mahalListesiYukle,
  mahalParcalari: mahalParcalariYukle,
  uygulamaBolumleri: uygulamaBolumleriYukle,
  bolumKalemleri: bolumKalemleriYukle,
  uygulamaAlanlari: uygulamaAlanlariYukle,
  aileUygulamaEtiketleri: aileUygulamaEtiketleriYukle,
  yayindakiSeriler: yayindakiSerilerYukle,
  rehberListesi: rehberListesiYukle,
  rehberAileBaglari: rehberAileBaglariYukle,
}
