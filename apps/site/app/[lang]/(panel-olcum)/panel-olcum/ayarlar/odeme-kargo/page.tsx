import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { magazaGovdesi } from '../../../../(panel)/panel/ayarlar/_magaza/govde'

/**
 * Panel ölçüm yolu › Ayarlar › Ödeme ve kargo (TSR-257 ikinci PR, dilim 2): üretim sayfasının AYNI gövdesi (`_magaza/govde.tsx`), sabit örnek veriyle (satış kipi RPC'si dahil).
 * Kapı ilk iş (üretimde 404). Üretim kapısını (`panelKapisi`) ve gerçek istemci fabrikasını İÇE ALMAZ.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumOdemeKargoSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const supabase = await panelOlcumIstemcisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return magazaGovdesi('odeme-kargo', lang, supabase, PANEL_OLCUM_KOKU)
}
