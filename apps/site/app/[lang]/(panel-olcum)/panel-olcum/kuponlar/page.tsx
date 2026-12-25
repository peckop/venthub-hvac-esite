import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { suzgecCoz } from '@/lib/panel/kuponlar/gorunum'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { KuponlarGovdesi } from '../../../(panel)/panel/kuponlar/govde'

/**
 * Panel ölçüm yolu › Kuponlar (STS-115): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını, gerçek istemci fabrikasını ve sunucu eylemlerini (`eylemler.ts`) İÇE ALMAZ:
 * `eylemler` verilmez, "+ Yeni kupon", Kaydet ve Durdur / Etkinleştir çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz.
 * STS-125: `?bos=1` örnek veri yerine boş okuma verir; `?s=` süzgeç sekmesini seçer (yoksa Hepsi) ve sekmeler ölçüm yolunda kalır (`taban`).
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumKuponlarSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const { bos, suzgec } = olcumSorgusu(await searchParams)
  const supabase = await panelOlcumIstemcisi(bos)
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return KuponlarGovdesi({ supabase, lang, suzgec: suzgec === undefined ? 'hepsi' : suzgecCoz(suzgec), secili: null, taban: PANEL_OLCUM_KOKU })
}
