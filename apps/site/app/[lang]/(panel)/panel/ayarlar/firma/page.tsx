import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { FIRMA_KAYDI_ACIK } from '@/lib/panel/ayar/firma-kayit-bayragi'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { kaydetFirma } from './eylemler'
import { firmaGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Ayarlar › Firma bilgileri (TSR-256 PR1: okuma ve çizim; şartname MagazaAyar sekme 1, MA-1..MA-8, MM-1, MM-4). Kapı ilk satırda
 * (INV-YENI-SITE-PANEL-KAPI-1). Veri yalnız oturumlu sunucu istemcisiyle `firma_ayar`'dan okunur; yönetici anahtarı yok, kiracı yalnız belirteçten.
 * Kaydetme bayrağa bağlıdır (`FIRMA_KAYDI_ACIK`); kapalıyken düğmeler devre dışıdır. Okunamadı ve yetkisiz ayrı kartlardır, boş kayıt hata değil: varsayılanlarla çizilir.
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi eylemsiz çizer); kapı, gerçek istemci ve kaydetme eylemi YALNIZ burada kalır.
 */
export default async function FirmaBilgileriSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  return firmaGovdesi(supabase, lang, FIRMA_KAYDI_ACIK ? kaydetFirma : undefined)
}
