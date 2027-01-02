import {
  aileModelleriYukle,
  fotografliModellerYukle,
  kategoriAgaciYukle,
  markaListesiYukle,
  modelGalerileriYukle,
  modelGorselleriYukle,
  seriGorselYollariYukle,
  tumSssYukle,
  ustAileKimlikleYukle,
  yayindakiSerilerYukle,
} from '@/lib/services/katalog/yukleyici'
import type { AramaYukleyicileri } from './arama'

/**
 * Arama sayfasının gerçek bağlamaları (URN-203 D1): URN-188 D3 yükleyicileri (`React.cache` + etiketli kalıcı önbellek, çerezsiz anon
 * okuma istemcisi). Kiracı yükleyicilerde sabittir (`VITRIN_KIRACI_ID`); sorgudan kiracı okunmaz. Fiyat yükleyicisi BİLEREK içe alınmaz:
 * arama sonucu fiyat göstermez (fiyat çerezli istemciyle okunur ve sayfayı kişiselleştirirdi). Serilerin model okuması seri başına bir
 * önbellek girdisidir ve ana sayfa, seri sayfası ve menüyle paylaşılır.
 */
export const ARAMA_YUKLEYICILERI: AramaYukleyicileri = {
  kategoriAgaci: kategoriAgaciYukle,
  yayindakiSeriler: yayindakiSerilerYukle,
  aileModelleri: aileModelleriYukle,
  // Marka süzgeci çipleri (AR-13): marka sayfası ve marka listesiyle paylaşılan önbellekli okuma.
  markalar: () => markaListesiYukle(),
  // Öneri paneli SSS grubu (AR-P2): kategori başına önbellekli okuma (OPS-812: tür başına SSS canlıda).
  sss: () => tumSssYukle(),
  // AR-2: üst aile doğrudan git (tür sayfası ve seri sayfasıyla paylaşılan önbellekli okuma).
  ustAile: (id) => ustAileKimlikleYukle(id),
  // URN-449: model fotoğrafı tek ortak kuraldan (tür sayfasıyla aynı okumalar).
  fotografliModeller: () => fotografliModellerYukle(),
  seriGorselYollari: () => seriGorselYollariYukle(),
  modelGorselleri: (id) => modelGorselleriYukle(id),
  modelGalerileri: (idler) => modelGalerileriYukle(idler),
}
