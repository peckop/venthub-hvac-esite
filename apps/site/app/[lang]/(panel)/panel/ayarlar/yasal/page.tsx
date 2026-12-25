import { panelKapisi } from '@/lib/yetki'

import { magazaSayfasi } from '../_magaza/sayfa'

export const dynamic = 'force-dynamic'

/**
 * Panel › Mağaza › Yasal ve arama motoru (TSR-263; şartname MagazaAyar sekme 4, MA-16): salt okunur. Kapı ilk satırda (INV-YENI-SITE-PANEL-KAPI-1);
 * gövde `../_magaza/sayfa.tsx` (üç sekme ortak). Yasal metin bağlantıları `rotaAdresi` ile üretilir ve yeni sekmede açılır.
 */
export default async function YasalSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  return magazaSayfasi('yasal', params)
}
