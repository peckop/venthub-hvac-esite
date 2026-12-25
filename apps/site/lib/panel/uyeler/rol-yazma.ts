import { type Rol, rolMu } from '@/lib/yetki/roller'

import { rpcHatasiniEsle } from '../yazma-ortak/hata-esle'
import type { YazmaHatasi } from '../yazma-ortak/yazma-tipleri'

/**
 * Panel › Site › Site kullanıcıları "Rolü kaydet" yazma çekirdeği (STS-113 yazma dilimi). DI'lı ve çerezsiz: ilk parametre oturumlu istemci (kural 2),
 * yönetici anahtarı yok. Yeni migration YOK: mevcut `public.set_user_admin_role(user_id, new_role)` işlevine bağlanır.
 *
 * GÜVENLİK ("rolü yalnız firma sahibi değiştirir" kuralı UYGULAMA kapısıdır, veritabanında DEĞİL: işlev admin'e de açıktır, RPC'yi doğrudan çağıran admin bu kapıyı
 * aşabilir; DB'nin kendi kuralları yalnız son super_admin, super_admin atama/değiştirme ve kiracı kapısıdır. Aşma açığı ayrı kartta ele alınır):
 *  - Yalnız `super_admin` (firma sahibi) yazar. `oturumRolu` çağıranın doğrulanmış belirteç rolüdür (`app_metadata.user_role`, kural 12; `user_profiles.role` değil);
 *    başka her değer (null dahil) RPC'ye HİÇ gitmeden `yetkisiz` döner.
 *  - Hedef kimlik UUID biçiminde, yeni rol yedi bilinen koddan biri olmalı; değilse `dogrulama` ve RPC çağrılmaz.
 *  - Rol değişince `admin_audit_log` satırını `enforce_role_change` tetiği yazar; burada ayrıca denetim yazılmaz. Denetim satırı veritabanı tetiğinde yazılır; satır sayısı GARANTİ EDİLMEZ (INSERT ... ON CONFLICT DO UPDATE çakışmada BEFORE INSERT tetiğini de çalıştırır, bir kayıt iki satır bırakabilir; ayrı kartta).
 *  - SIZINTI KURALI: RPC `message` alanı yalnız bilinen parçaları EŞLEMEK için okunur; istemciye ve log'a HAM METİN gitmez, yalnız `kod` gider.
 *
 * Veritabanı iletileri (migration 20261104100000 enforce_role_change, 20261104110000 set_user_admin_role; hepsi SQLSTATE P0001):
 *  - 'son super_admin dusurulemez ...'        → `son-sahip`
 *  - 'not authorized to change own role'      → `kendi-rol`  (genel 'not authorized' eşlemesinden ÖNCE bakılır: ikisi aynı öneki taşır)
 *  - 'not authorized' (çağıran yetkisiz, hedefin profili yok ya da başka kiracıda: işlev üçünü AYNI iletiyle reddeder, ayırt edilemez), 'only super_admin can ...' → `yetkisiz`
 *  - 'Invalid role: x' / 'invalid role x'     → `dogrulama`
 *  - başka P0001 → `kayit-yapilamadi`; kodlu hatalar (42501, ağ, 57014 ...) `rpcHatasiniEsle` ile.
 */

/** Rol yazmanın hata kodları: ortak kodlar + iki ekrana özel kod. */
export type RolHatasi = YazmaHatasi | { kod: 'son-sahip' } | { kod: 'kendi-rol' }

/** Eylem dönüşü: SABİT şekil. */
export type RolSonucu = { ok: true } | { ok: false; hata: RolHatasi }

export interface RolIstegi {
  /** Çağıranın doğrulanmış oturum rolü (belirteçten); okunamadıysa null. */
  readonly oturumRolu: Rol | null
  readonly hedefId: unknown
  readonly yeniRol: unknown
}

/** Çekirdeğin ihtiyacı yalnız bu tek `rpc` çağrısıdır (`SupabaseClient<Database>` bunu karşılar; testte tipli sahte verilir, tip delen dökümsüz). */
export interface RolIstemcisi {
  rpc(
    ad: 'set_user_admin_role',
    bagimsiz: { user_id: string; new_role: string },
  ): PromiseLike<{ data: unknown; error: { code?: string | null; message?: string | null } | null }>
}

/** Yalnız firma sahibi rol yazar. */
export const ROL_YAZAN: Rol = 'super_admin'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const yok = (hata: RolHatasi): RolSonucu => ({ ok: false, hata })

/** RPC hatasını istemciye giden koda çevirir; `message` yalnız eşleme için okunur ve hiçbir yere kopyalanmaz. */
export function rolHatasiniEsle(hata: { code?: string | null; message?: string | null } | null): RolHatasi {
  if (hata?.code === 'P0001') {
    const ileti = typeof hata.message === 'string' ? hata.message.toLowerCase() : ''
    if (ileti.includes('son super_admin')) return { kod: 'son-sahip' }
    if (ileti.includes('own role')) return { kod: 'kendi-rol' }
    if (ileti.includes('not authorized') || ileti.includes('only super_admin')) return { kod: 'yetkisiz' }
    if (ileti.includes('invalid role')) return { kod: 'dogrulama', alanlar: { rol: 'gecersiz' } }
    return { kod: 'kayit-yapilamadi' }
  }
  return rpcHatasiniEsle(hata)
}

export async function rolKaydet(supabase: RolIstemcisi, istek: RolIstegi): Promise<RolSonucu> {
  if (istek.oturumRolu !== ROL_YAZAN) return yok({ kod: 'yetkisiz' })
  if (typeof istek.hedefId !== 'string' || !UUID.test(istek.hedefId)) return yok({ kod: 'dogrulama', alanlar: { uye: 'gecersiz' } })
  if (!rolMu(istek.yeniRol)) return yok({ kod: 'dogrulama', alanlar: { rol: 'gecersiz' } })
  try {
    const yanit = await supabase.rpc('set_user_admin_role', { user_id: istek.hedefId, new_role: istek.yeniRol })
    if (yanit.error) return yok(rolHatasiniEsle(yanit.error))
    return yanit.data === true ? { ok: true } : yok({ kod: 'kayit-yapilamadi' })
  } catch {
    // postgrest-js ağ kopmasında fırlatmaz; yine de fırlarsa geçici hata sayılır (ayrıntı gösterilmez).
    return yok({ kod: 'ag' })
  }
}
