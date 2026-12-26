import { notFound } from 'next/navigation'
import { PlanDizini } from '@/components/panel/plan-dizini'
import { dilMi } from '@/lib/dil'

/**
 * Panel ölçüm yolu › Planlanan sayfaların dizini (TSR-285 ek): gerçek paneldeki gövdenin aynısı (`PlanDizini`). Kapı ilk iş; üretimde yok.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumPlanDiziniSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return <PlanDizini lang={lang} />
}
