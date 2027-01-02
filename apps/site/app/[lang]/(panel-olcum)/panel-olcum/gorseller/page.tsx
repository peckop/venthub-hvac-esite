import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { gorselSorgusuUret } from '@/lib/panel/gorseller/sorgu'
import { GorsellerGovdesi } from '../../../(panel)/panel/gorseller/govde'

/**
 * Panel ölçüm yolu › Görseller (URN-392): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını (`panelKapisi`) ve gerçek istemci fabrikasını İÇE ALMAZ.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumGorsellerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const supabase = await panelOlcumIstemcisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  // URN-435: ölçüm yolunda da "Süzgece uyan N satırın hepsini seç" çıksın diye SALT OKUNUR ölçüm kimlik eylemi (örnek veri; üretim yolu `kimlik-eylemi.ts` kullanır).
  const { olcumGorselKimlikleri } = await import('@/lib/panel-olcum/kimlik-eylem')
  const arama = await searchParams
  // URN-438: `?cokistek=1` oran sınırı reddi iletisini ölçtürür (sahte sınır, okuma yok); verilmezse sınır yok (ölçüm yolu eski yol).
  const { olcumCokIstek, olcumCokIstekSiniri } = await import('@/lib/panel-olcum/cok-istek')
  return GorsellerGovdesi({ supabase, lang, sorgu: gorselSorgusuUret(arama), kimlikleriOku: olcumGorselKimlikleri, sinir: olcumCokIstek(arama) ? olcumCokIstekSiniri : undefined })
}
