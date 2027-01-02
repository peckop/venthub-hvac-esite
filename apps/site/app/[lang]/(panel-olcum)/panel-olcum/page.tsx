import { notFound } from 'next/navigation'

/**
 * Panel ölçüm yolu › Masa (TSR-257 ek): gerçek panel ana ekranı gibi iskelette boştur. Kapı ilk iş (layout'a güvenilmez: istemci gezinmesinde
 * Next ortak düzeni yeniden çizmez); üretim koşulu satır içi.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumMasa() {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  return <main id="icerik" />
}
