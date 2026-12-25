import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { UyelerGovdesi } from '../../../(panel)/panel/uyeler/govde'

/**
 * Panel ölçüm yolu › Site kullanıcıları (STS-115): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını, gerçek istemci fabrikasını ve sunucu eylemini (`kaydetRol`) İÇE ALMAZ:
 * `rolEylemi` verilmez (sahte oturumda rol de yoktur), rol formu çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumUyelerSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const supabase = await panelOlcumIstemcisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return UyelerGovdesi({ supabase, lang, suzgec: 'hepsi' })
}
