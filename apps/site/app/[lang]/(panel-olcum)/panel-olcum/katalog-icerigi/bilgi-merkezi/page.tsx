import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { BilgiMerkeziIcerigiGovdesi } from '../../../../(panel)/panel/katalog-icerigi/bilgi-merkezi/govde'

/**
 * Panel ölçüm yolu › Katalog içeriği › Bilgi Merkezi (TSR-257 ikinci PR, dilim 2): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını (`panelKapisi`) ve gerçek istemci fabrikasını İÇE ALMAZ.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumBilgiMerkeziIcerigiSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const supabase = await panelOlcumIstemcisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return BilgiMerkeziIcerigiGovdesi({ supabase, lang })
}
