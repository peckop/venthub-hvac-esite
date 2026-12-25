import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { KuponlarGovdesi } from '../../../(panel)/panel/kuponlar/govde'

/**
 * Panel ölçüm yolu › Kuponlar (STS-115): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını, gerçek istemci fabrikasını ve sunucu eylemlerini (`eylemler.ts`) İÇE ALMAZ:
 * `eylemler` verilmez, "+ Yeni kupon", Kaydet ve Durdur / Etkinleştir çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumKuponlarSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const supabase = await panelOlcumIstemcisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return KuponlarGovdesi({ supabase, lang, suzgec: 'hepsi', secili: null })
}
