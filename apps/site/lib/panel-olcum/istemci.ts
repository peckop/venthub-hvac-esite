import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { PANEL_OLCUM_VERISI } from './ornek-veri'
import { panelOlcumKapisi } from './ortam'
import { sahtePanelIstemcisi } from './sahte-istemci'

/**
 * Panel ölçüm yolunun veri istemcisi (TSR-257 ikinci PR): üç kilit açık değilse `notFound()` (404, kapı `ortam.ts`), açıksa örnek veriyle konuşan SALT OKUNUR sahte istemci.
 * YALNIZ `(panel-olcum)` rota grubundaki sayfalar çağırır. Üretim yolu (`(panel)`) bu dosyayı İÇE ALMAZ ve gerçek istemci fabrikasına (`supabaseSunucuIstemcisi`) dallanma ya da ortam bayrağı eklenmez;
 * ekran bileşenleri istemciyi parametre olarak alır, hangi istemcinin verildiğine sayfa karar verir.
 */
export async function panelOlcumIstemcisi(): Promise<SupabaseClient<Database>> {
  await panelOlcumKapisi()
  return sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
}
