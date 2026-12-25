import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { SiparislerGovdesi } from '../../../(panel)/panel/site-siparisleri/govde'

/**
 * Panel ölçüm yolu › Site siparişleri (STS-115): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını (`panelKapisi`), gerçek istemci fabrikasını ve sunucu eylemini (`gecSiparis`)
 * İÇE ALMAZ: `eylem` verilmez, geçiş düğmeleri çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumSiteSiparisleriSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const supabase = await panelOlcumIstemcisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return SiparislerGovdesi({ supabase, lang, suzgec: 'hepsi' })
}
