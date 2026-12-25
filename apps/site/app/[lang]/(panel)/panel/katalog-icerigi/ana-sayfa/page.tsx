import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { AnaSayfaIcerigiGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Katalog içeriği › Ana sayfa (URN-379; şartname sartname-panelkatalogicerik KI-1, KI-3..KI-6; prototip KatalogIcerik.dc.html 14, 18-23): SALT OKUNUR.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS, yönetici anahtarı yok), hiçbir yazma çağrılmaz.
 * Yalnız Sekmeler gerçek okumadır (`uygulama_mahal`); Bölümler repo kaynağıdır (sitenin bölümleri), Duyuru ve açılış ile Öne çıkan seriler için canlıda tablo yoktur ve boş çizilir.
 * Anahtarlar, ↑ ↓ ve seçiciler devre dışıdır; durum satırı ("Kayıtlı" / "Kaydedilmemiş") yoktur. Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi çizer); kapı ve gerçek istemci YALNIZ burada kalır.
 */
export default async function AnaSayfaIcerigiSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  return AnaSayfaIcerigiGovdesi({ supabase, lang })
}
