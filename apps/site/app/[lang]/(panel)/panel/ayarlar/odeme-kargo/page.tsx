import { panelKapisi } from '@/lib/yetki'

import { magazaSayfasi } from '../_magaza/sayfa'

export const dynamic = 'force-dynamic'

/**
 * Panel › Mağaza › Ödeme ve kargo (TSR-263; şartname MagazaAyar sekme 2, MA-9..MA-13, MM-9): salt okunur. Kapı ilk satırda (INV-YENI-SITE-PANEL-KAPI-1);
 * gövde `../_magaza/sayfa.tsx` (üç sekme ortak). Satışın açık olup olmadığı yalnız `satis_kipi_oku` RPC'sinden gelir.
 */
export default async function OdemeKargoSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  return magazaSayfasi('odeme-kargo', params)
}
