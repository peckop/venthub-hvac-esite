import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { suzgecCoz } from '@/lib/panel/iadeler/gorunum'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { IadelerGovdesi } from '../../../(panel)/panel/iadeler/govde'

/**
 * Panel ölçüm yolu › İadeler (STS-115): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını, gerçek istemci fabrikasını ve sunucu eylemini (`gecIade`) İÇE ALMAZ:
 * `eylem` verilmez, geçiş düğmeleri çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz.
 * Süzgeç üretimdeki gibi İLK sekme (Açık) ile açılır; `?s=` yoksa Açık. Sekme bağlantıları ölçüm köküne (`/<dil>/panel-olcum/iadeler`) gider,
 * üretim adresine (`/panel/...`) atlamaz (TSR-277). STS-125: `?bos=1` örnek veri yerine boş okuma verir (yalnız ölçüm yolunda).
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumIadelerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const { bos, suzgec } = olcumSorgusu(await searchParams)
  const supabase = await panelOlcumIstemcisi(bos)
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return IadelerGovdesi({ supabase, lang, suzgec: suzgecCoz(suzgec), taban: PANEL_OLCUM_KOKU })
}
