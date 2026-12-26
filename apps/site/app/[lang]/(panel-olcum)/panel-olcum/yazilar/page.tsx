import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { YazilarGovdesi } from '../../../(panel)/panel/yazilar/govde'

/**
 * Panel ölçüm yolu › Yazılar (TSR-257 ikinci PR, dilim 2): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını (`panelKapisi`) ve gerçek istemci fabrikasını İÇE ALMAZ.
 * URN-400: `?bos=1` örnek yazılar yerine boş okuma verir (gerçek "Yayında yazı yok." hâli); yalnız ölçüm yolunda, üretim sayfası bu seçeneği bilmez.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumYazilarSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const supabase = await panelOlcumIstemcisi(olcumSorgusu(await searchParams).bos)
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return YazilarGovdesi({ supabase, lang, taban: PANEL_OLCUM_KOKU })
}
