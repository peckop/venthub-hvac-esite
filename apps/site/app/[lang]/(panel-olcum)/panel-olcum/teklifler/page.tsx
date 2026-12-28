import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'
import { TekliflerGovdesi } from '../../../(panel)/panel/teklifler/govde'

/**
 * Panel ölçüm yolu › Teklifler (STS-141): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404). Üretim kapısını (`panelKapisi`),
 * gerçek istemci fabrikasını ve sunucu eylemini (`eylemler.ts`) İÇE ALMAZ: okuma sonucu örnek ham satırların üretimle AYNI çözücüsünden gelir (`olcum-ornek.ts`, kapıdan sonra
 * dinamik içe alınır, üretim paketine girmez); `csvEylemi` verilmez, CSV ve Yeni teklif düğmeleri çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz.
 * `?bos=1` "Henüz teklif yok" hâlini verir; `?zor=1` varsayılan 12 teklifin ardına zor kayıtlar ekler (uzun ad, boş tutar, süresi geçmiş, eksi kâr); `?hz=`, `?tarih=`, `?kaynak=site`, `?g=pano` üretimdeki gibi çalışır.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumTekliflerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { OLCUM_SIMDI, olcumOkumasi } = await import('@/lib/panel/teklifler/olcum-ornek')
  const adresSorgusu = await searchParams
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return TekliflerGovdesi({ okuma: Promise.resolve(olcumOkumasi(olcumSorgusu(adresSorgusu).bos, true, olcumSorgusu(adresSorgusu).zor)), lang, sorgu: teklifSorgusu(adresSorgusu), simdi: OLCUM_SIMDI, taban: PANEL_OLCUM_KOKU })
}
