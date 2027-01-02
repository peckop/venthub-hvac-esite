import { ANASAYFA_YUKLEYICILERI } from '../katalog/sayfa/anasayfa-yukleyiciler'
import { yaziOzetleriYukle, yaziYukle } from '../services/katalog/yukleyici'
import type { KatalogYazi, KatalogYaziOzeti } from '../services/katalog/tipler'
import type { YaziListeYukleyicileri } from './liste'

/**
 * Bilgi Merkezi sayfalarının gerçek bağlamaları (URN-204): URN-188 D3 yükleyicileri (`React.cache` + etiketli kalıcı önbellek, çerezsiz anon okuma istemcisi;
 * `cookies()` okunmaz, sayfa statik/ISR kalır). Yazı özetleri ve yazı gövdesi `liste(rehber)` etiketini taşır (`icerik_yazi` olayı); seri, model ve fotoğraf okumaları
 * ana sayfayla PAYLAŞILIR (aynı önbellek girdileri). Fiyat yükleyicisi BİLEREK yoktur: sayfa fiyat göstermez. Sarmal çağrı anında çözülür.
 */
export interface YaziYukleyicileri extends YaziListeYukleyicileri {
  /** Kodla tek yazı (gövdesiyle); çağıran kodu yalnız `yaziOzetleri` listesinden alır. */
  yazi(kod: string): Promise<KatalogYazi | null>
}

export const YAZI_YUKLEYICILERI: YaziYukleyicileri = {
  yaziOzetleri: (): Promise<readonly KatalogYaziOzeti[]> => yaziOzetleriYukle(),
  yazi: (kod) => yaziYukle(kod),
  rehberAileBaglari: () => ANASAYFA_YUKLEYICILERI.rehberAileBaglari(),
  yayindakiSeriler: () => ANASAYFA_YUKLEYICILERI.yayindakiSeriler(),
  fotografliModeller: () => ANASAYFA_YUKLEYICILERI.fotografliModeller(),
  aileModelleri: (aileId) => ANASAYFA_YUKLEYICILERI.aileModelleri(aileId),
  modelGorselleri: (modelId) => ANASAYFA_YUKLEYICILERI.modelGorselleri(modelId),
}
