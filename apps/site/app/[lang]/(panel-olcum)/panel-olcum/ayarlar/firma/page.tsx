import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { firmaGovdesi } from '../../../../(panel)/panel/ayarlar/firma/govde'

/**
 * Panel ölçüm yolu › Ayarlar › Firma bilgileri (TSR-257 ikinci PR, dilim 2): üretim sayfasının AYNI gövdesi (`govde.tsx`), sabit örnek veriyle. Kapı ilk iş (üretimde 404);
 * kilitler açıksa sahte istemci (`lib/panel-olcum/istemci`). Üretim kapısını ve üretim kaydetme eylemini İÇE ALMAZ. TSR-288: alanlar düzenlenebilir ve alt yapışık kayıt
 * çubuğu ölçülebilsin diye ölçüm yolunun KENDİ eylemi verilir (`lib/panel-olcum/firma-eylem.ts`): hiçbir şey yazmaz, yalnız başarılı döner.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumFirmaSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { panelOlcumIstemcisi } = await import('@/lib/panel-olcum/istemci')
  const supabase = await panelOlcumIstemcisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const { panelOlcumFirmaKaydet } = await import('@/lib/panel-olcum/firma-eylem')
  return firmaGovdesi(supabase, lang, panelOlcumFirmaKaydet, PANEL_OLCUM_KOKU)
}
