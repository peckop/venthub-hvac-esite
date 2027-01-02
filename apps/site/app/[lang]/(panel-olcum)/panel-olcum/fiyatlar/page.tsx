import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { listeSorgusu } from '../../../(panel)/panel/urunler/liste-sorgusu'
import { FiyatlarGovdesi } from '../../../(panel)/panel/fiyatlar/govde'

/**
 * Panel ölçüm yolu › Fiyatlar (TSR-257 ikinci PR, dilim 3): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını (`panelKapisi`) ve gerçek istemci fabrikasını İÇE ALMAZ.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumFiyatlarSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const supabase = await panelOlcumIstemcisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = listeSorgusu(await searchParams)
  return FiyatlarGovdesi({ supabase, lang, sorgu })
}
