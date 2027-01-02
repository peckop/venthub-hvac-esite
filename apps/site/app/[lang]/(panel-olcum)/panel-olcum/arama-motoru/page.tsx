import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { bolumCoz } from '@/lib/panel/site-seo/baslik'
import { listeSorgusu } from '@/lib/panel/site-seo/sorgu'
import { AramaMotoruGovdesi } from '../../../(panel)/panel/arama-motoru/govde'

/**
 * Panel ölçüm yolu › Arama motoru ve Yönlendirmeler (URN-392): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle; `?bolum=seo|yonlendirme`
 * üretimle aynı çözülür (`bolumCoz`, bilinmeyen değer seo). Kapı ilk iş (üretimde 404); kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`).
 * Üretim kapısını (`panelKapisi`) ve gerçek istemci fabrikasını İÇE ALMAZ; okuma işlevine dokunmaz, yalnız gövdeyi çağırır.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumAramaMotoruSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const supabase = await panelOlcumIstemcisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = await searchParams
  return AramaMotoruGovdesi({ supabase, lang, bolum: bolumCoz(sorgu?.bolum), sorgu: listeSorgusu(sorgu) })
}
