'use server'

import { iadeGecisiYaz } from '@/lib/panel/iadeler/yazma'
import { oturumRolu } from '@/lib/panel/uyeler/oturum-rolu'
import { yazmaIstemcisiMi } from '@/lib/panel/yazma-ortak/rpc-yazma'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel › Site › İadeler sunucu eylemi (STS-115). İNCE KABUK: karar `lib/panel/iadeler/yazma.ts`'tedir. Kalıp `uyeler/eylemler.ts`:
 * ilk ifade `await panelKapisi()`; yetki doğrulanmış belirteçteki rolden; kiracı imzada yok; dönüş sabit şekil (ham RPC iletisi gitmez).
 * `received -> refunded` (para iadesi) panelden KAPALIDIR: hedef olarak gelirse RPC'ye gitmeden reddedilir.
 */

/** `beklenen`: ekranın okuduğu `updated_at` HAM metni (iyimser kilit). */
export async function gecIade(iadeId: string, hedef: string, neden: string, beklenen: string): Promise<IslemSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  if (!yazmaIstemcisiMi(supabase)) return { ok: false, hata: { kod: 'kayit-yapilamadi' } }
  return iadeGecisiYaz(supabase, { oturumRolu: await oturumRolu(supabase), iadeId, hedef, neden, beklenen })
}
