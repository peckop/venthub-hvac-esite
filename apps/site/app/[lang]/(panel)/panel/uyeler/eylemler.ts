'use server'

import { oturumRolu } from '@/lib/panel/uyeler/oturum-rolu'
import { rolKaydet } from '@/lib/panel/uyeler/rol-yazma'
import type { RolSonucu } from '@/lib/panel/uyeler/rol-yazma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel › Site › Site kullanıcıları sunucu eylemi (STS-113 yazma dilimi). İNCE KABUK: karar `lib/panel/uyeler/rol-yazma.ts`'tedir (DI'lı, çerezsiz testli).
 * Dışa açık her işlev bir uç noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()` (INV-YENI-SITE-PANEL-KAPI-1);
 *  - rol kararı YALNIZ oturum belirtecinden verilir (`oturumRolu`); düğmenin gizli olması yetki değildir, yalnız `super_admin` yazar;
 *  - kiracı kimliği imzada YOKTUR (kural 12): kiracı sınırını veritabanı işlevi oturum belirtecinden uygular;
 *  - dönüş SABİT şekil: ham hata metni ve SQL istemciye gitmez (`RolSonucu`).
 * Dosya `'use server'` olduğundan yalnız async işlev dışa açılır (tipler `lib/panel/uyeler/rol-yazma.ts`'te).
 */

/** Üyenin rolünü kaydeder. `hedefId` üyenin kimliği, `yeniRol` yedi bilinen koddan biri; geçersizse RPC'ye gidilmez. */
export async function kaydetRol(hedefId: string, yeniRol: string): Promise<RolSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return rolKaydet(supabase, { oturumRolu: await oturumRolu(supabase), hedefId, yeniRol })
}
