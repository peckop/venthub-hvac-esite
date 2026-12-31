import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { UrunIliskileriGovdesi } from '../../../(panel)/panel/urun-iliskileri/govde'

/**
 * Panel ölçüm yolu › Ürün ilişkileri (URN-413 ÜI-15): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle (beş ilişki, her türden bir tane). Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci (`lib/panel-olcum/istemci`). Üretim kapısını (`panelKapisi`) ve gerçek istemci fabrikasını İÇE ALMAZ.
 * `?bos=1` örnek veri yerine boş okuma verir (canlıdaki ilk açılış hâli); `lk-` parametreleri (arama, süzgeç, sıralama, sayfa) gövdeye aynen geçer.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumUrunIliskileriSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const arama = await searchParams
  const { bos } = olcumSorgusu(arama)
  const supabase = await panelOlcumIstemcisi(bos)
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  // URN-435: ölçüm yolunda da "Süzgece uyan N satırın hepsini seç" çıksın diye SALT OKUNUR ölçüm kimlik eylemi (örnek veri; üretim yolu `kimlik-eylemi.ts` kullanır).
  const { olcumIliskiKimlikleri } = await import('@/lib/panel-olcum/kimlik-eylem')
  // URN-438: `?cokistek=1` oran sınırı reddi iletisini ölçtürür (sahte sınır, okuma yok); verilmezse sınır yok (ölçüm yolu eski yol).
  const { olcumCokIstek, olcumCokIstekSiniri } = await import('@/lib/panel-olcum/cok-istek')
  return UrunIliskileriGovdesi({ supabase, lang, arama, taban: PANEL_OLCUM_KOKU, kimlikleriOku: olcumIliskiKimlikleri, sinir: olcumCokIstek(arama) ? olcumCokIstekSiniri : undefined })
}
