/**
 * Hesabım görünen ad kaynağı (STS-58, TSR-199 HT-2, HB-40): oturumdaki kullanıcının profil adı (`user_profiles.full_name`).
 *
 * NE YAPAR: yalnız OKUR. Satır `id = oturum kullanıcısı` süzgeciyle seçilir (kural 12; RLS asıl kapıdır, süzgeç ek savunma) ve yalnız
 * `full_name` kolonu istenir (telefon, rol, tenant istemciye gitmesin). DI (kural 2): ilk parametre `supabase`.
 *
 * "Ad yok" ile "okunamadı" AYRI durumlardır: profil satırı ya da adı boşsa `ad: null` ile `tamam` döner (hata değil); okuma
 * başarısızsa `hata` döner. Çağıran (hesap sayfası) hatada ekranı bozmaz, görünen adı e-postaya düşürür: ad, bir sayı ya da
 * liste gibi yanıltıcı bir değer değil, yalnız karşılama satırıdır.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { oturumKullanicisi, secim, sorgula, type HesapSonucu } from './ortak'

export const PROFIL_OKUNAN_KOLONLAR = ['full_name'] as const

const SECIM = secim(PROFIL_OKUNAN_KOLONLAR)

/**
 * Kimliği ÇAĞIRANIN çözdüğü oturumdan gelen kullanıcının profil adı (STS-146): oturumu zaten çözmüş çağıran (panel düzeni) ikinci bir `getUser`
 * turu yemesin. `kullaniciId` oturumdan gelmelidir (kullanıcı girdisi değil); RLS yine asıl kapıdır. Satır ya da ad yoksa `ad` null (hata değil).
 */
export async function profilAdiniKimlikleOku(supabase: SupabaseClient<Database>, kullaniciId: string): Promise<HesapSonucu<{ ad: string | null }>> {
  const yanit = await sorgula<{ full_name: string | null }>(
    supabase.from('user_profiles').select(SECIM).eq('id', kullaniciId).maybeSingle(),
  )
  if (yanit.tur === 'hata') return yanit
  const ad = yanit.data?.full_name?.trim() ?? ''
  return { tur: 'tamam', ad: ad === '' ? null : ad }
}

/** Oturumdaki kullanıcının profil adı; satır ya da ad yoksa `ad` null (hata değil). */
export async function profilAdiniOku(supabase: SupabaseClient<Database>): Promise<HesapSonucu<{ ad: string | null }>> {
  const oturum = await oturumKullanicisi(supabase)
  if (oturum.tur === 'hata') return oturum
  return profilAdiniKimlikleOku(supabase, oturum.kullaniciId)
}
