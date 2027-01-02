import { notFound, redirect } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { KURULU_SAYFALAR, panelAdresi } from '@/lib/panel/adres'
import { seriAdresiniTemizle, seviyeOku, urunSorgusuUret } from '@/lib/panel/urunler/seri-esleme'

import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { UrunlerGovdesi } from './govde'
import { iceAktarBaglamiOku, iceAktarYaz } from './ice-aktar-eylemi'
import { seriKimlikleriniOku, seriSecilileriDisaAktar, urunKimlikleriniOku, urunSecilileriDisaAktar } from './kimlik-eylemi'

export const dynamic = 'force-dynamic'

/**
 * Panel › Ürünler (TSR-259, D1a): SALT OKUNUR model listesi. Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu
 * istemcisiyle ve `katalog_panel_model_liste` RPC'siyle okunur (yetki RPC içinde), yönetici anahtarı yok, hiçbir yazma RPC'si çağrılmaz.
 * Kiracı oturum belirtecindeki `app_metadata.tenant_id`'den gelir; belirteçte yoksa RPC çağrılmaz ve "yetkisiz" gösterilir.
 * "Kayıt yok" ile "okunamadı" ve "yetkisiz" ayrı durumlardır: hata boş liste gibi gösterilmez. Arama, süzgeç, sıralama ve sayfa adrestedir
 * (`lk-` parametreleri) ve burada, sunucuda, beyaz listeden geçirilerek RPC parametresine çevrilir.
 * Seri seviyesi (URN-380, `?seviye=seri`, ayrı rota yok): aynı kapı ve kiracı kuralı; veri `katalog_aile` + tek sorguyla model sayısı (`lib/panel/urunler/seri-okuma.ts`),
 * hiçbir yazma ve RPC yok. Seri'de geçersiz adres parçası okumadan ÖNCE temiz adrese yönlendirilir.
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi örnek veriyle çizer); kapı, yönlendirme ve gerçek istemci YALNIZ burada kalır, üretim yolunda sahte dal yoktur.
 */
export default async function UrunlerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  // Sorgu: `lk-` parametreleri + `seviye` + `gelis` (seviye adreste, ayrı rota yok; URN-380). Başka parametre istemciye taşınmaz.
  const sorgu = urunSorgusuUret(await searchParams)
  if (seviyeOku(sorgu) === 'seri') {
    // Seri'de anlamsız adres parçaları (gelis, lk-s-seri, fotosuz, ad dışı sıralama, gruplama) adreste sessizce kalmaz: temiz adrese yönlenir (okumadan önce).
    const temiz = seriAdresiniTemizle(sorgu)
    if (temiz !== null) redirect(`${panelAdresi(lang, KURULU_SAYFALAR.urunler ?? 'urunler')}?${temiz}`)
  }
  const supabase = await supabaseSunucuIstemcisi()
  return UrunlerGovdesi({ supabase, lang, sorgu, iceAktar: { baglamOku: iceAktarBaglamiOku, onUygula: iceAktarYaz }, kimlikler: { urun: urunKimlikleriniOku, seri: seriKimlikleriniOku, urunSecili: urunSecilileriDisaAktar, seriSecili: seriSecilileriDisaAktar } })
}
