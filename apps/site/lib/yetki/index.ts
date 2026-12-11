import { notFound } from 'next/navigation'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKarari } from './kapi'

/**
 * Panel kapısı (plan §2.10): oturum yok ya da rol yetkisiz ise 404 (`notFound`), geçerse döner.
 * Karar `panelKarari`'ndadır; burası kompozisyon kökü: sunucu istemcisini kurar, kararı uygular.
 * Yapılandırma hatası (Supabase ortam değişkeni yok) 404'e çevrilmez, açık hata olarak yükselir; kapı yine kapalıdır.
 * Dönüş tipi `Promise<void>`: layout `await panelKapisi()` ile geçişi sınar.
 */
export async function panelKapisi(): Promise<void> {
  const supabase = await supabaseSunucuIstemcisi()
  if ((await panelKarari(supabase)) !== 'gec') notFound()
}
