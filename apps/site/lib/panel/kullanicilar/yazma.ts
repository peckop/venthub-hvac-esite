import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { rolKaydet, ROL_YAZAN, type RolHatasi } from '@/lib/panel/uyeler/rol-yazma'
import type { Rol } from '@/lib/yetki/roller'

import { atanabilirRolMu } from './gorunum'
import { profilRolleriOku } from './okuma'
import { degisimEngeli } from './son-sahip'
import { sirayla, type TopluHata } from './toplu'

/**
 * Panel › Kullanıcılar rol yazma kapısı (STS-126). Rol yazma TEK yoldan geçer: `lib/panel/uyeler/rol-yazma.ts` `rolKaydet` → `set_user_admin_role`
 * (ALT-445 sonrası `user_profiles`'a doğrudan yazma kapalıdır). Bu dosya yalnız ÖN KAPIDIR ve RPC'den önce, veritabanına gitmeden reddeder:
 *  1. oturum rolü `super_admin` (belirteçten; ROL_YAZAN) + kiracı + kendi kimliğimiz, yoksa `yetkisiz`;
 *  2. yeni rol atanabilir altı koddan biri (firma sahibi ve müşteri rolü atanamaz), yoksa `dogrulama`;
 *  3. hedef profili BU KİRACIDA okunur (açık tenant_id süzgeci): kendi satırı `kendi-rol`, firma sahibi `sahip`, profil yok ya da müşteri `yok`.
 * Veritabanındaki gerçek kapılar (enforce_role_change: son sahip, kendi rol, aktör doğrulaması) ayrıca çalışır; buradaki kurallar onların YERİNE değil ÜSTÜNE konur.
 * Hata ayrıntısı istemciye gitmez: yalnız kod.
 */

export type KullaniciHatasi = RolHatasi | { kod: 'sahip' }
export type KullaniciSonucu = { ok: true } | { ok: false; hata: KullaniciHatasi }

export interface YazmaKimligi {
  /** Çağıranın doğrulanmış oturum rolü (belirteçten); okunamadıysa null. */
  readonly oturumRolu: Rol | null
  readonly kiraciId: string | null
  /** Çağıranın doğrulanmış kimliği; yoksa null. */
  readonly benimId: string | null
}

export const TOPLU_SINIR = 50

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const yok = (hata: KullaniciHatasi): { ok: false; hata: KullaniciHatasi } => ({ ok: false, hata })
const yetkisiz = yok({ kod: 'yetkisiz' })
const gecersizUye = yok({ kod: 'dogrulama', alanlar: { uye: 'gecersiz' } })

function kapiAcik(k: YazmaKimligi): k is { oturumRolu: Rol; kiraciId: string; benimId: string } {
  return k.oturumRolu === ROL_YAZAN && k.kiraciId !== null && k.benimId !== null
}

function engelHatasi(engel: 'kendi' | 'sahip' | 'yok'): KullaniciHatasi {
  return engel === 'kendi' ? { kod: 'kendi-rol' } : engel === 'sahip' ? { kod: 'sahip' } : { kod: 'yok' }
}

export async function kullaniciRolKaydet(supabase: SupabaseClient<Database>, istek: YazmaKimligi & { hedefId: unknown; yeniRol: unknown }): Promise<KullaniciSonucu> {
  if (!kapiAcik(istek)) return yetkisiz
  if (typeof istek.hedefId !== 'string' || !UUID.test(istek.hedefId)) return gecersizUye
  if (!atanabilirRolMu(istek.yeniRol)) return yok({ kod: 'dogrulama', alanlar: { rol: 'gecersiz' } })
  const profil = await profilRolleriOku(supabase, istek.kiraciId, [istek.hedefId])
  if (profil.durum === 'yetkisiz') return yetkisiz
  if (profil.durum === 'olculemedi') return yok({ kod: 'kayit-yapilamadi' })
  const engel = degisimEngeli({ id: istek.hedefId, rol: profil.roller.get(istek.hedefId) ?? null }, istek.benimId)
  if (engel !== null) return yok(engelHatasi(engel))
  return rolKaydet(supabase, { oturumRolu: istek.oturumRolu, hedefId: istek.hedefId, yeniRol: istek.yeniRol })
}

export type TopluSonucu =
  | { ok: true; basarili: number; basarisiz: number; hatalar: readonly TopluHata[] }
  | { ok: false; hata: KullaniciHatasi }

/** Sıralı toplu rol: tek profil okuması, sonra her hedef için ön kapı + tek RPC; ilk hatada durmaz. */
export async function kullaniciTopluRolKaydet(supabase: SupabaseClient<Database>, istek: YazmaKimligi & { hedefIdler: unknown; yeniRol: unknown }): Promise<TopluSonucu> {
  if (!kapiAcik(istek)) return yetkisiz
  const ham = istek.hedefIdler
  if (!Array.isArray(ham) || ham.length === 0 || ham.length > TOPLU_SINIR) return gecersizUye
  const kimlikler: string[] = []
  for (const h of ham as unknown[]) {
    if (typeof h !== 'string' || !UUID.test(h)) return gecersizUye
    const k = h.toLowerCase()
    if (!kimlikler.includes(k)) kimlikler.push(k)
  }
  const yeniRol = istek.yeniRol
  if (!atanabilirRolMu(yeniRol)) return yok({ kod: 'dogrulama', alanlar: { rol: 'gecersiz' } })
  const profil = await profilRolleriOku(supabase, istek.kiraciId, kimlikler)
  if (profil.durum === 'yetkisiz') return yetkisiz
  if (profil.durum === 'olculemedi') return yok({ kod: 'kayit-yapilamadi' })
  const { oturumRolu, benimId } = istek
  const ozet = await sirayla(kimlikler, async (id): Promise<{ ok: true } | { ok: false; hata: { kod: string } }> => {
    const engel = degisimEngeli({ id, rol: profil.roller.get(id) ?? null }, benimId)
    if (engel !== null) return { ok: false, hata: engelHatasi(engel) }
    return rolKaydet(supabase, { oturumRolu, hedefId: id, yeniRol })
  })
  return { ok: true, ...ozet }
}
