import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { BilgiMerkeziIcerigiGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Katalog içeriği › Bilgi Merkezi (URN-379; şartname sartname-panelkatalogicerik KI-1, KI-7; prototip KatalogIcerik.dc.html 14, 24): SALT OKUNUR.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS, yönetici anahtarı yok), hiçbir yazma çağrılmaz.
 * Yazının "Göster" kutusu devre dışıdır ("Henüz açık değil"): görünürlüğü yazan kayıt yoktur. Durum satırı ("Kayıtlı" / "Kaydedilmemiş") yoktur.
 * Yazma ve düzenleme bu ekranda değildir (Yazı ekranı). Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi çizer); kapı ve gerçek istemci YALNIZ burada kalır.
 */
export default async function BilgiMerkeziIcerigiSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  return BilgiMerkeziIcerigiGovdesi({ supabase, lang })
}
