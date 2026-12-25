'use server'

import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { cagiranBilgisi } from '@/lib/panel/kullanicilar/kimlik'
import { type DisaAktarSonucu, kullaniciDisaAktar } from '@/lib/panel/kullanicilar/disa-aktar'
import { type KullaniciSonucu, type TopluSonucu, kullaniciRolKaydet, kullaniciTopluRolKaydet } from '@/lib/panel/kullanicilar/yazma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { csvMetniDilden } from './metin-dilden'

/**
 * Panel › Kullanıcılar sunucu eylemleri (STS-126). İNCE KABUK: kararlar `lib/panel/kullanicilar/` altındadır (DI'lı, çerezsiz testli). Dışa açık her işlev bir uç
 * noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()` (INV-YENI-SITE-PANEL-KAPI-1);
 *  - rol, kiracı ve kendi kimliğimiz YALNIZ doğrulanmış belirteçten gelir (`cagiranBilgisi`); düğmenin gizli olması yetki değildir, yalnız `super_admin` yazar ve indirir;
 *  - kiracı kimliği ve kendi kimliğimiz imzada YOKTUR (istemci veremez);
 *  - dönüş SABİT şekildir: ham hata metni ve SQL istemciye gitmez, yalnız kod.
 * Rol yazma TEK yoldan geçer (`rolKaydet` → `set_user_admin_role`). Dosya `'use server'` olduğundan yalnız async işlev dışa açılır.
 */

/** Tek kişinin rolünü kaydeder. */
export async function kaydetKullaniciRol(hedefId: string, yeniRol: string): Promise<KullaniciSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return kullaniciRolKaydet(supabase, { ...(await cagiranBilgisi(supabase)), hedefId, yeniRol })
}

/** Seçilenlerin rolünü SIRALI kaydeder; sonuç "N başarılı, M başarısız" özetidir. */
export async function topluKullaniciRol(hedefIdler: string[], yeniRol: string): Promise<TopluSonucu> {
  await panelKapisi()
  const supabase = await supabaseSunucuIstemcisi()
  return kullaniciTopluRolKaydet(supabase, { ...(await cagiranBilgisi(supabase)), hedefIdler, yeniRol })
}

/** Kullanıcı CSV'si: önce denetim izi yazılır, iz yazılamazsa dosya verilmez. Dil istemciden gelir ama doğrulanır. */
export async function kullaniciCsvIndir(dil: string): Promise<DisaAktarSonucu> {
  await panelKapisi()
  const gercekDil = dilMi(dil) ? dil : VARSAYILAN_DIL
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  return kullaniciDisaAktar(supabase, { oturumRolu: kim.oturumRolu, kiraciId: kim.kiraciId, aktorId: kim.benimId, metin: csvMetniDilden(gercekDil), dil: gercekDil })
}
