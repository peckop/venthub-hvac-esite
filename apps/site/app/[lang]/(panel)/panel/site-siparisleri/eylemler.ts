'use server'

import { siparisGecisiYaz } from '@/lib/panel/site-siparisleri/yazma'
import { oturumRolu } from '@/lib/panel/uyeler/oturum-rolu'
import { yazmaIstemcisiMi } from '@/lib/panel/yazma-ortak/rpc-yazma'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel › Site siparişleri sunucu eylemi (STS-115). İNCE KABUK: karar `lib/panel/site-siparisleri/yazma.ts`'tedir. Kalıp `uyeler/eylemler.ts`:
 * ilk ifade `await panelKapisi()`; yetki doğrulanmış belirteçteki rolden; kiracı imzada yok; dönüş sabit şekil (ham RPC iletisi gitmez).
 * Yalnız üç geçiş açıktır: processing, delivered, cancelled (ödenmemiş sipariş); diğer hedefler RPC'ye gitmeden reddedilir.
 */

/** `beklenen`: ekranın okuduğu `updated_at` HAM metni (iyimser kilit). */
export async function gecSiparis(siparisId: string, hedef: string, neden: string, beklenen: string): Promise<IslemSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  if (!yazmaIstemcisiMi(supabase)) return { ok: false, hata: { kod: 'kayit-yapilamadi' } }
  return siparisGecisiYaz(supabase, { oturumRolu: await oturumRolu(supabase), siparisId, hedef, neden, beklenen })
}
