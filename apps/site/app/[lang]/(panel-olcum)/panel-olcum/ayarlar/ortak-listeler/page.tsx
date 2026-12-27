import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { OrtakListelerGovdesi } from '../../../../(panel)/panel/ayarlar/ortak-listeler/govde'

/**
 * Panel ölçüm yolu › Ayarlar › Ortak listeler (URN-413 B, şartname OL-23, OL-24): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte SALT OKUNUR istemci. Üretim kapısını (`panelKapisi`), gerçek istemci fabrikasını ve belirteç kimliğini (`cagiranBilgisi`) İÇE ALMAZ: kimlik sabit örnek
 * oturumdur (firma sahibi, ayar yedeği kartı çizilir). Dolu hâl: ölçü birimi kartında prototip BIRIM0'ın 13 birimi (biri pasif, biri 12 kayıtta kullanımda); `?bos=1`: birim kartı
 * "Liste boş.", öbür dört kart sabit listelerini yine çizer. `?bolum=birim|yedek` ilgili karta indirir. Örnek veri yalnız kapıdan sonra dinamik içe alınır (üretim paketine girmez).
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumOrtakListelerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { sahtePanelIstemcisi } = await import('@/lib/panel-olcum/sahte-istemci')
  const { ortakListelerOlcumVerisi } = await import('@/lib/panel-olcum/ortak-listeler-ornek')
  const { OLCUM_FIRMA_SAHIBI_OTURUMU } = await import('@/lib/panel-olcum/ornek-veri')
  const arama = await searchParams
  const supabase = sahtePanelIstemcisi(ortakListelerOlcumVerisi(olcumSorgusu(arama).bos))
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return OrtakListelerGovdesi({ supabase, lang, arama, kim: OLCUM_FIRMA_SAHIBI_OTURUMU, taban: PANEL_OLCUM_KOKU })
}
