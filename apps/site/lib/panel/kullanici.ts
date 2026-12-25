import type { SupabaseClient } from '@supabase/supabase-js'
import { oturumKullanicisi } from '@/lib/hesap/ortak'
import type { Database } from '@db/database.types'

/**
 * Panel üst şeridindeki avatar ve hesap menüsü için görünür kimlik (TSR-268). Yalnız GÖSTERİM: yetki kararı buradan çıkmaz
 * (kural 12: yetki `app_metadata`dan, `lib/yetki`). Ad olarak oturumun e-postası gösterilir; ayrı bir ad alanı yoktur.
 * Oturum çözülemezse (ağ, oturum yok) boş döner: avatar çizilmez, hesap menüsü açılmaz; panel kapısı zaten ayrıca korur.
 */
export interface PanelKullanicisi {
  readonly harf: string
  readonly ad: string
}

/** E-postanın baş iki harf/rakamı büyük harfle ("ornek.kisi@..." → "OR"); bulunamazsa "?" yerine tek karakter "•". */
export function avatarHarfi(eposta: string): string {
  const yerel = eposta.split('@')[0] ?? ''
  const harfler = Array.from(yerel.toLocaleUpperCase('tr')).filter((c) => /[\p{L}\p{N}]/u.test(c))
  return harfler.slice(0, 2).join('') || '•'
}

export async function panelKullanicisi(supabase: SupabaseClient<Database>): Promise<PanelKullanicisi | undefined> {
  const sonuc = await oturumKullanicisi(supabase)
  if (sonuc.tur !== 'tamam' || !sonuc.eposta) return undefined
  return { harf: avatarHarfi(sonuc.eposta), ad: sonuc.eposta }
}
