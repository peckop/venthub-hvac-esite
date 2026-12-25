import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { KULLANICILAR_YOLU, PANEL_OLCUM_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { suzgecCoz } from '@/lib/panel/uyeler/gorunum'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { UyelerGovdesi } from '../../../(panel)/panel/uyeler/govde'

/**
 * Panel ölçüm yolu › Site kullanıcıları (STS-115): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını, gerçek istemci fabrikasını ve sunucu eylemini (`kaydetRol`) İÇE ALMAZ:
 * `rolEylemi` verilmez (sahte oturumda rol de yoktur), rol formu çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz.
 * STS-125: `?bos=1` örnek veri yerine boş okuma verir; `?s=` süzgeç sekmesini seçer (yoksa üretimdeki gibi İLK sekme, Müşteri) ve sekmeler ölçüm yolunda kalır (`taban`).
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumUyelerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const { bos, suzgec } = olcumSorgusu(await searchParams)
  const supabase = await panelOlcumIstemcisi(bos)
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return UyelerGovdesi({ supabase, lang, suzgec: suzgecCoz(suzgec), taban: PANEL_OLCUM_KOKU, personelAdresi: tabanAdresi(PANEL_OLCUM_KOKU, lang, KULLANICILAR_YOLU) })
}
