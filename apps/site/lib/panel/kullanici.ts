import type { SupabaseClient } from '@supabase/supabase-js'
import { oturumKullanicisi } from '@/lib/hesap/ortak'
import { basHarf } from '@/lib/kimlik/gorunen-ad'
import type { Database } from '@db/database.types'

/**
 * Panel üst şeridindeki avatar ve hesap menüsü için görünür kimlik (TSR-268, STS-143). Yalnız GÖSTERİM: yetki kararı buradan çıkmaz
 * (kural 12: yetki `app_metadata`dan, `lib/yetki`). Görünen ad oturumun `user_metadata.full_name` (yoksa `name`) alanıdır (`oturumKullanicisi`,
 * ek sorgu yok, temizlenmiş düz metin); ad yoksa e-postanın kendisi gösterilir. Baş harf vitrin bandı, alt çubuk ve Hesabım ile AYNI tek kuraldan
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
  const ad = sonuc.ad ?? sonuc.eposta
  if (ad === null || ad === '') return undefined
  const harf = basHarf(ad)
  return harf === '' ? undefined : { harf, ad }
}
