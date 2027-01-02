'use server'

import { kuponDurdurYaz, kuponGuncelleYaz, kuponOlusturYaz, type KuponSonucu } from '@/lib/panel/kuponlar/yazma'
import { oturumRolu } from '@/lib/panel/uyeler/oturum-rolu'
import { yazmaIstemcisiMi } from '@/lib/panel/yazma-ortak/rpc-yazma'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel › Site › Kuponlar sunucu eylemleri (STS-115). İNCE KABUK: karar `lib/panel/kuponlar/yazma.ts`'tedir (DI'lı, çerezsiz testli).
 * Dışa açık her işlev bir uç noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()` (INV-YENI-SITE-PANEL-KAPI-1);
 *  - yetki kararı YALNIZ doğrulanmış oturum belirtecindeki rolden verilir (`oturumRolu`); düğmenin görünmesi yetki değildir ve rol yoksa RPC'ye HİÇ gidilmez;
 *  - kiracı kimliği imzada YOKTUR (kural 12): işlev kiracıyı canlı profilden alır;
 *  - dönüş SABİT şekil: ham RPC iletisi ve SQL istemciye gitmez, yalnız hata kodu gider.
 * Dosya `'use server'` olduğundan yalnız async işlev dışa açılır.
 */

async function baglam() {
  const supabase = await supabaseSunucuIstemcisi()
  return { supabase, rol: await oturumRolu(supabase) }
}

const KAYIT_YAPILAMADI = { ok: false, hata: { kod: 'kayit-yapilamadi' } } as const

/** Yeni kupon. `form` ham form değerleridir (kod, tur, deger, baslangic, bitis, sinir, enaz); doğrulama sunucuda yeniden koşar. */
export async function olusturKupon(form: unknown, neden: unknown): Promise<KuponSonucu> {
  await panelKapisi()
  const { supabase, rol } = await baglam()
  if (!yazmaIstemcisiMi(supabase)) return KAYIT_YAPILAMADI
  return kuponOlusturYaz(supabase, { oturumRolu: rol, form, neden })
}

/** Kuponu durdurur (`etkin: false`) ya da yeniden etkinleştirir (`etkin: true`); `beklenen` ekranın okuduğu `updated_at` ham metnidir. */
export async function durdurKupon(kuponId: string, etkin: boolean, neden: string, beklenen: string): Promise<IslemSonucu> {
  await panelKapisi()
  const { supabase, rol } = await baglam()
  if (!yazmaIstemcisiMi(supabase)) return KAYIT_YAPILAMADI
  return kuponDurdurYaz(supabase, { oturumRolu: rol, kuponId, etkin, neden, beklenen })
}

/** Yalnız değişen düzenlenebilir alanlar (baslangic, bitis, sinir, enaz). */
export async function guncelleKupon(kuponId: string, alanlar: unknown, neden: string, beklenen: string): Promise<IslemSonucu> {
  await panelKapisi()
  const { supabase, rol } = await baglam()
  if (!yazmaIstemcisiMi(supabase)) return KAYIT_YAPILAMADI
  return kuponGuncelleYaz(supabase, { oturumRolu: rol, kuponId, alanlar, neden, beklenen })
}
