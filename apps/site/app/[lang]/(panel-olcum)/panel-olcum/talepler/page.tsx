import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { TaleplerGovdesi } from '../../../(panel)/panel/talepler/govde'
import { listeSorgusu } from '../../../(panel)/panel/talepler/liste-sorgusu'

/**
 * Panel ölçüm yolu › Müşteri talepleri (TSR-266): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek talep verisiyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını (`panelKapisi`) ve gerçek istemci fabrikasını İÇE ALMAZ.
 * STS-125: `?bos=1` örnek talepler yerine boş okuma verir (gerçek "Yeni talep yok" hâli).
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumTaleplerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const adresSorgusu = await searchParams
  const supabase = await panelOlcumIstemcisi(olcumSorgusu(adresSorgusu).bos)
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return TaleplerGovdesi({ supabase, lang, sorgu: listeSorgusu(adresSorgusu), taban: PANEL_OLCUM_KOKU })
}
