import type { SupabaseClient } from '@supabase/supabase-js'
import { oturumKullanicisi } from '@/lib/hesap/ortak'
import { profilAdiniKimlikleOku } from '@/lib/hesap/profil'
import { adiTemizle, basHarf } from '@/lib/kimlik/gorunen-ad'
import type { Database } from '@db/database.types'

/**
 * Panel üst şeridindeki avatar ve hesap menüsü için görünür kimlik (TSR-268, STS-143). Yalnız GÖSTERİM: yetki kararı buradan çıkmaz
 * (kural 12: yetki `app_metadata`dan, `lib/yetki`). Görünen ad Hesabım ile AYNI kaynaktan gelir: profil kaydı `user_profiles.full_name` (STS-146, tek
 * sorgu, yalnız kendi satırı); profil okunamazsa ya da adı boşsa eski yol: oturumun `user_metadata.full_name` (yoksa `name`), o da yoksa e-postanın kendisi. Baş harf vitrin bandı, alt çubuk ve Hesabım ile AYNI tek kuraldan
 * gelir (`lib/kimlik/gorunen-ad.ts`): iki ve daha çok kelimede ilk + son kelimenin harfi, tek kelimede ilk iki harf, e-postada ilk harf.
 * Oturum çözülemezse (ağ, oturum yok) ya da gösterilecek ad ve e-posta yoksa boş döner: avatar çizilmez, hesap menüsü açılmaz; panel kapısı zaten ayrıca korur.
 */
export interface PanelKullanicisi {
  readonly harf: string
  readonly ad: string
}

export async function panelKullanicisi(supabase: SupabaseClient<Database>): Promise<PanelKullanicisi | undefined> {
  const sonuc = await oturumKullanicisi(supabase)
  if (sonuc.tur !== 'tamam') return undefined
  // Hesabım ile AYNI kaynak (STS-146): profil adı (`user_profiles.full_name`, yalnız kendi satırı, RLS). Okunamazsa (hata, satır yok, ad boş) eski yol:
  // oturumun `user_metadata` adı, o da yoksa e-posta. Profil adı da diğer dış girdiler gibi `adiTemizle`den geçer; ad log'a yazılmaz.
  const profil = await profilAdiniKimlikleOku(supabase, sonuc.kullaniciId)
  const profilAdi = profil.tur === 'tamam' ? adiTemizle(profil.ad) : null
  const ad = profilAdi ?? sonuc.ad ?? sonuc.eposta
  if (ad === null || ad === '') return undefined
  const harf = basHarf(ad)
  return harf === '' ? undefined : { harf, ad }
}
