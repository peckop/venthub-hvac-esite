import { notFound, redirect } from 'next/navigation'
import { PlanIskeleti } from '@/components/panel/plan-iskeleti'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU, planSayfasiMi, tabanAdresi } from '@/lib/panel/adres'

/**
 * Panel ölçüm yolu › Planlanan sayfa iskeleti (TSR-257 ek): gerçek paneldeki gövdenin aynısı (`PlanIskeleti`). Kapı ilk iş. PI-7: bilinmeyen
 * kimlik ölçüm girişine yönlenir. Kurulu sayfalar (`talepler`) ölçüm kapsamı dışıdır: yönlenmez, iskeleti çizilir.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumPlanSayfasi({ params }: { params: Promise<{ lang: string; kimlik: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { lang, kimlik } = await params
  if (!dilMi(lang)) notFound()
  if (!planSayfasiMi(kimlik)) redirect(tabanAdresi(PANEL_OLCUM_KOKU, lang))
  return <PlanIskeleti lang={lang} kimlik={kimlik} />
}
