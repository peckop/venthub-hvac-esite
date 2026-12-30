import { panelKapisi } from '@/lib/yetki'

import { kaydetSeriMarkaZorunlu } from '../_magaza/eylemler'
import { magazaSayfasi } from '../_magaza/sayfa'

export const dynamic = 'force-dynamic'

/**
 * Panel › Mağaza › Site bilgileri (TSR-263; şartname MagazaAyar sekme 3, MA-14, MA-15): salt okunur. Kapı ilk satırda (INV-YENI-SITE-PANEL-KAPI-1);
 * gövde `../_magaza/sayfa.tsx` (üç sekme ortak).
 */
export default async function SiteBilgileriSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  return magazaSayfasi('site-bilgileri', params, kaydetSeriMarkaZorunlu)
}
