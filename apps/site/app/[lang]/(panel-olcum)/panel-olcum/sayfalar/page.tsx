import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { SayfalarGovdesi } from '../../../(panel)/panel/sayfalar/govde'

/**
 * Panel ölçüm yolu › Sayfalar (TSR-257 ikinci PR, dilim 2): üretim sayfasının AYNI gövdesi (`govde.tsx`); liste kodda sabit, veri tabanı yok.
 * Kapı ilk iş (üretimde 404). Üretim kapısını (`panelKapisi`) İÇE ALMAZ.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumSayfalarSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return SayfalarGovdesi({ lang })
}
