import { type Rol, rolOku, type RolTasiyan } from '@/lib/yetki/roller'

/**
 * Teklifler ekranında kâr ve maliyet DEĞERİNİ görebilen roller (prototip `MDY.yetki('maliyet')`). Rol yalnız doğrulanmış belirteçteki `app_metadata.user_role`'dür
 * (kural 12); oturum yok ya da rol tanınmıyorsa `false` (fail-closed). Karar SUNUCUDA verilir ve sonuç `teklifleriOku`'ya geçer: istemci rolü kendisi belirleyemez.
 * Panele zaten yalnız bu iki rol girer (`PANEL_ROLLERI`); modül×eylem izni (`role_permissions`) geldiğinde bu liste oradan okunur.
 */
export const MALIYET_ROLLERI: readonly Rol[] = ['super_admin', 'admin']

export function maliyetGorurMu(kimlik: RolTasiyan | null | undefined): boolean {
  const rol = rolOku(kimlik)
  return rol !== null && MALIYET_ROLLERI.includes(rol)
}
