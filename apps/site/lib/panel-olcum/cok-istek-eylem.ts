'use server'

import type { DisaAktarSonucu } from '@/lib/panel/kullanicilar/disa-aktar'
import { panelOlcumKapisi } from './ortam'

/**
 * Panel ÖLÇÜM yolu Kullanıcılar "çok istek" eylemi (URN-438; `?cokistek=1`): sunucu bileşeninden istemciye işlev ancak sunucu eylemi olarak geçer, bu yüzden ayrı `'use server'` dosyasıdır.
 * Üç ölçüm kilidi ilk işte koşar (kapalıysa 404); okuma, dosya ve iz yazımı YOKTUR, sonuç hep oran sınırı reddi kodudur. Üretim sayfaları bu dosyayı bağlamaz.
 */
export async function olcumCokIstekDisaAktar(): Promise<DisaAktarSonucu> {
  await panelOlcumKapisi()
  return { ok: false, hata: { kod: 'cok-istek' } }
}
