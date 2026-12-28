import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { GECICI_YENILEME_BASLIGI, yenidenDenemeAdresi } from './gecici-yenileme'
import { panelKarari } from './kapi'

/**
 * Panel kapısı (plan §2.10): oturum yok ya da rol yetkisiz ise 404 (`notFound`), geçerse döner.
 * Karar `panelKarari`'ndadır; burası kompozisyon kökü: sunucu istemcisini kurar, kararı uygular.
 * Yapılandırma hatası (Supabase ortam değişkeni yok) 404'e çevrilmez, açık hata olarak yükselir; kapı yine kapalıdır.
 * Dönüş tipi `Promise<void>`: layout `await panelKapisi()` ile geçişi sınar.
 */
export async function panelKapisi(): Promise<void> {
  const supabase = await supabaseSunucuIstemcisi()
  if ((await panelKarari(supabase)) !== 'gec') {
    // ALT-292: yenileme geçici başarısız olup çerez bu istekten düşürüldüyse 404 yerine aynı adrese BİR KEZ yeniden yönlen (Hesabım ile aynı davranış; ikinci turda 404).
    const yeniden = yenidenDenemeAdresi((await headers()).get(GECICI_YENILEME_BASLIGI))
    if (yeniden !== null) redirect(yeniden)
    notFound()
  }
}
