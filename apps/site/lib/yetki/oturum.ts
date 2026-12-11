import { sahipAlan } from './sahip-alan'
import type { RolTasiyan } from './roller'

/**
 * Doğrulanmış kimliği çıkaran ince sarmalayıcı (ALT-261 Dalga 0 parça G). Karar mantığı `roller.ts`'dedir.
 *
 * İki doğrulama, ikisi de şart:
 * 1. `getUser()`: kimlik Auth sunucusunda doğrulanır (iptal edilmiş oturum geçmez). `getSession()` kullanılmaz:
 *    çerezden okur, çerez güvenilmez.
 * 2. `getClaims()`: rolün TAŞIYICISI imzası doğrulanmış belirteçtir. `custom_access_token_hook` rolü
 *    (`app_metadata.user_role`) yalnız belirtece yazar (migration `20260602080000`, satır 45); `getUser()`'ın
 *    döndürdüğü kullanıcı satırındaki `app_metadata` ise kayıt anında yazılan değerdir ve `user_profiles.role`
 *    değişince güncellenmez. Rolü kullanıcı satırından okumak yöneticileri dışarıda bırakırdı.
 *    Belirteç `sub`'ı ile `getUser()` kimliği eşleşmezse kimlik reddedilir.
 *
 * Bayat rol: rol düşürülünce eski belirteç süresi dolana dek eski rolü taşır (`rls-yetki-karari-standard.md` §9).
 *
 * İstemci DI ile gelir (kural 2); tip `SupabaseClient<Database>`'in kullandığı iki yöntemle sınırlıdır.
 */
export interface KimlikIstemcisi {
  readonly auth: {
    getUser(): Promise<{ data: { user: { id: string } | null } | null; error: unknown }>
    getClaims(): Promise<{ data: { claims: unknown } | null; error: unknown }>
  }
}

export interface DogrulanmisKimlik extends RolTasiyan {
  readonly id: string
}

/** Oturum yoksa, doğrulama hata verirse, çağrı fırlatırsa ya da kimlikler eşleşmezse `null` (hepsi "oturum yok"). */
export async function dogrulanmisKimlik(supabase: KimlikIstemcisi): Promise<DogrulanmisKimlik | null> {
  try {
    const kullanici = await supabase.auth.getUser()
    const id = kullanici.data?.user?.id
    if (kullanici.error || typeof id !== 'string' || id === '') return null

    const talepler = await supabase.auth.getClaims()
    const yuk = talepler.data?.claims
    if (talepler.error || sahipAlan(yuk, 'sub') !== id) return null

    return { id, app_metadata: sahipAlan(yuk, 'app_metadata') }
  } catch {
    return null
  }
}
