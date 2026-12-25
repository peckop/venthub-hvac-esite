import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { TeknikAlanlarGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Teknik alanlar (URN-378; şartname paneltekniğin TK-1..TK-10): SALT OKUNUR sözlük ekranı. Kapı ilk satırda (bunu page.test.tsx ölçer).
 * Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS; yönetici kiracısı canlı profilden, yönetici anahtarı yok); hiçbir yazma çağrılmaz. "Yeni alan iste" ve talep paneli
 * arka ucu olmadığı için devre dışıdır ("Henüz açık değil"). Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi çizer); kapı ve gerçek istemci YALNIZ burada kalır.
 */
export default async function TeknikAlanlarSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  return TeknikAlanlarGovdesi({ supabase, lang })
}
