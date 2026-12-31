import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { sayfaOkumaSiniri } from '@/lib/panel/liste/sayfa-oku-siniri'
import { cagiranBilgisi } from '@/lib/panel/teklifler/kimlik'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { UrunIliskileriGovdesi } from './govde'
import { iliskiKimlikleriniOku } from './kimlik-eylemi'

export const dynamic = 'force-dynamic'

/**
 * Panel › Katalog › Ayarlar › Ürün ilişkileri (URN-383; şartname sartname-paneluruniliski UI-1..UI-8, prototip sayfa k-iliski): SALT OKUNUR genel bakış.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS; yönetici anahtarı yok), hiçbir yazma çağrılmaz (UI-8).
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi çizer); kapı ve gerçek istemci YALNIZ burada kalır. Okuma: `lib/panel/urun-iliskileri/okuma.ts` (`iliskileriOku`).
 */
export default async function UrunIliskileriSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const arama = await searchParams
  const supabase = await supabaseSunucuIstemcisi()
  // URN-438: tam tarama okumasına kullanıcı anahtarlı oran sınırı (sınıf `sayfa-oku`, kilitsiz); kimlik yalnız doğrulanmış belirteçten. Ölçüm yolu sınır VERMEZ.
  const sinir = sayfaOkumaSiniri(async () => {
    const kim = await cagiranBilgisi(supabase)
    return { kiraciId: kim.kiraciId, aktorId: kim.benimId }
  })
  return UrunIliskileriGovdesi({ supabase, lang, arama, kimlikleriOku: iliskiKimlikleriniOku, sinir })
}
