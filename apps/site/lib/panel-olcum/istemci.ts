import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { PANEL_OLCUM_BOS_VERISI, PANEL_OLCUM_VERISI } from './ornek-veri'
import { panelOlcumKapisi } from './ortam'
import { sahtePanelIstemcisi } from './sahte-istemci'

/**
 * Panel ölçüm yolunun veri istemcisi (TSR-257 ikinci PR): üç kilit açık değilse `notFound()` (404, kapı `ortam.ts`), açıksa örnek veriyle konuşan SALT OKUNUR sahte istemci.
 * YALNIZ `(panel-olcum)` rota grubundaki sayfalar çağırır. Üretim yolu (`(panel)`) bu dosyayı İÇE ALMAZ ve gerçek istemci fabrikasına (`supabaseSunucuIstemcisi`) dallanma ya da ortam bayrağı eklenmez;
 * ekran bileşenleri istemciyi parametre olarak alır, hangi istemcinin verildiğine sayfa karar verir.
 * `bos` (STS-125, adreste `?bos=1`): örnek veri yerine BOŞ okuma verisi (`PANEL_OLCUM_BOS_VERISI`); kapı yine ilk iştir, seçenek kapıyı açmaz.
 */
export async function panelOlcumIstemcisi(bos = false): Promise<SupabaseClient<Database>> {
  await panelOlcumKapisi()
  return sahtePanelIstemcisi(bos ? PANEL_OLCUM_BOS_VERISI : PANEL_OLCUM_VERISI)
}
