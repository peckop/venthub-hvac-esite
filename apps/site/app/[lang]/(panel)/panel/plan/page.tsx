import { notFound } from 'next/navigation'
import { PlanDizini } from '@/components/panel/plan-dizini'
import { dilMi } from '@/lib/dil'
import { panelKapisi } from '@/lib/yetki'

export const dynamic = 'force-dynamic'

/**
 * Panel › Planlanan sayfaların dizini (TSR-285; prototip PanelIskelet, sayfa kimliği verilmeyen hâl): `/<dil>/panel/plan`. Gerçek sayfası
 * kurulmamış menü maddeleri modül başına listelenir, her biri `panel/plan/<kimlik>` iskeletine bağlanır. Kimlik verilirse
 * `plan/[kimlik]` iskeleti açılır (bilinmeyen kimlik panel girişine yönlenir; davranış orada değişmedi). Kapı ilk satırda (kaynak-kapisi.test.ts).
 */
export default async function PlanDiziniSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return <PlanDizini lang={lang} />
}
