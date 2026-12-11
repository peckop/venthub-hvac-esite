import { sahipAlan } from './sahip-alan'

/**
 * Rol sözlüğü ve panel kapısının SAF karar mantığı (ALT-261 Dalga 0 parça G; plan §2.10).
 * Veritabanı, ağ ve çerez yok: her dal tabloyla sınanır (`roller.test.ts`). Supabase çağrısı `oturum.ts`'dedir.
 *
 * Rol kaynağı yalnız `app_metadata.user_role`'dür (kural 12). Kullanıcının kendi yazabildiği meta alanı
 * (`raw_user_meta_data` / `user_metadata`) hiçbir koldan okunmaz; `kaynak-kapisi.test.ts` kaynakta o adların
 * geçmediğini ayrıca ölçer.
 */

/** `user_profiles_role_check` ile birebir (ayna testi: `roller.test.ts`, migration `20260619121417`). */
export const ROLLER = ['super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer', 'user'] as const
export type Rol = (typeof ROLLER)[number]

export function rolMu(deger: unknown): deger is Rol {
  return typeof deger === 'string' && (ROLLER as readonly string[]).includes(deger)
}

/**
 * Panele (ERP) giren roller. Bilerek EN DAR küme: modül×eylem izni (`tenant_roles` / `role_permissions`,
 * plan §2.10) henüz yok ve K13 (moderator/viewer izin içeriği) açık. Kabuk tüm modül menüsünü taşıyacağından,
 * DB'den izin okumayan bir kapı dar roller (warehouse, sales, moderator, viewer) için "UI izni ⊆ DB izni"
 * ilkesini kırardı. Genişletmek bu sabitin tek satırıdır; izin yardımcısı geldikten sonra yapılır.
 * `user` plan gereği panelsizdir.
 */
export const PANEL_ROLLERI: readonly Rol[] = ['super_admin', 'admin']

export type ErisimKarari = 'gec' | 'reddet'

/** Rol taşıyan kimlik: doğrulanmış belirteç talepleri ya da kullanıcı nesnesi (ikisinde de `app_metadata` vardır). */
export interface RolTasiyan {
  readonly app_metadata?: unknown
}

/** Rolü yalnız `app_metadata.user_role`'den okur; yoksa, metin değilse ya da sözlükte yoksa `null`. */
export function rolOku(kimlik: RolTasiyan | null | undefined): Rol | null {
  const rol = sahipAlan(sahipAlan(kimlik, 'app_metadata'), 'user_role')
  return rolMu(rol) ? rol : null
}

/** Oturum yok ya da rol yetkisiz → `'reddet'`. Karar kapalıdır (fail-closed): yalnız açık izin `'gec'` verir. */
export function panelErisimi(kimlik: RolTasiyan | null | undefined): ErisimKarari {
  const rol = rolOku(kimlik)
  return rol !== null && PANEL_ROLLERI.includes(rol) ? 'gec' : 'reddet'
}
