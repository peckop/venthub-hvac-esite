import { notFound, redirect } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { KURULU_SAYFALAR, PANEL_OLCUM_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { seriAdresiniTemizle, seviyeOku, urunSorgusuUret } from '@/lib/panel/urunler/seri-esleme'
import { UrunlerGovdesi } from '../../../(panel)/panel/urunler/govde'

/**
 * Panel ölçüm yolu › Ürünler (TSR-257 ikinci PR, dilim 3): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle; seri seviyesi ve site kipi aynı adres parçalarıyla.
 * Seri adresinin temizleme yönlendirmesi ölçüm adresine yapılır. Kapı ilk iş (üretimde 404); kilitler açıksa sahte SALT OKUNUR istemci. Üretim kapısını İÇE ALMAZ.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumUrunlerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const adresSorgusu = await searchParams
  const supabase = await panelOlcumIstemcisi(olcumSorgusu(adresSorgusu).bos)
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = urunSorgusuUret(adresSorgusu)
  if (seviyeOku(sorgu) === 'seri') {
    const temiz = seriAdresiniTemizle(sorgu)
    if (temiz !== null) redirect(`${tabanAdresi(PANEL_OLCUM_KOKU, lang, KURULU_SAYFALAR.urunler ?? 'urunler')}?${temiz}`)
  }
  // URN-435: "Süzgece uyan N satırın hepsini seç" ölçüm yolunda da çıksın diye SALT OKUNUR ölçüm kimlik eylemleri (örnek veri; üretim yolu `kimlik-eylemi.ts` kullanır). Seçili dışa aktarma yuvası verilmez.
  const { olcumUrunKimlikleri, olcumSeriKimlikleri } = await import('@/lib/panel-olcum/kimlik-eylem')
  return UrunlerGovdesi({ supabase, lang, sorgu, taban: PANEL_OLCUM_KOKU, kimlikler: { urun: olcumUrunKimlikleri, seri: olcumSeriKimlikleri } })
}
