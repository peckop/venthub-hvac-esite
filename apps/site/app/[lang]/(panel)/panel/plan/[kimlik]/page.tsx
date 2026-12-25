import { notFound, redirect } from 'next/navigation'
import { PlanIskeleti } from '@/components/panel/plan-iskeleti'
import { dilMi } from '@/lib/dil'
import { KURULU_SAYFALAR, panelAdresi, planSayfasiMi } from '@/lib/panel/adres'
import { panelKapisi } from '@/lib/yetki'

export const dynamic = 'force-dynamic'

/**
 * Panel › Planlanan sayfa iskeleti (TSR-257; şartname PanelIskelet PI-1..8, PM-1..3): henüz kurulmamış her menü sayfasının
 * adresi. Gövde `components/panel/plan-iskeleti.tsx`'tedir (ölçüm yolu da aynısını çizer). PI-7: bilinmeyen kimlik panel girişine
 * yönlenir. PM-3: gerçek sayfası kurulmuş kimlik o sayfaya yönlenir. Kapı ilk satırda (kaynak-kapisi.test.ts).
 */
export default async function PlanSayfasi({ params }: { params: Promise<{ lang: string; kimlik: string }> }) {
  await panelKapisi()
  const { lang, kimlik } = await params
  if (!dilMi(lang)) notFound()
  if (!planSayfasiMi(kimlik)) redirect(panelAdresi(lang))
  const kurulu = KURULU_SAYFALAR[kimlik]
  if (kurulu !== undefined) redirect(panelAdresi(lang, kurulu))
  return <PlanIskeleti lang={lang} kimlik={kimlik} />
}
