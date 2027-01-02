import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { panelKapisi } from '@/lib/yetki'
import { SayfalarGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Mağaza › Sayfalar (TSR-261; şartname sartname-panelsayfa SY-1..SY-3, C bölümü; prototip panel-sayfa/PanelSayfa.dc.html liste kipi): SALT OKUNUR.
 * Kapı ilk satırda (page.test.tsx ölçer). Canlıda sayfa kayıt tablosu yok (25 Aralık ölçümü): liste sitenin kodda çizdiği sabit sayfalardır
 * (`lib/panel/sayfalar/okuma.ts`); veri tabanına istek atılmaz, yazma yok. Kayıtlı içerik varmış gibi gösterilmez: bir not bunu söyler; "Yeni sayfa",
 * Kaydet, Vazgeç ve düzenleme "Henüz açık değil" kalır (düzenleyici, künye ve bölümler kayıt tablosu gelince ayrı iştir).
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi çizer); kapı YALNIZ burada kalır.
 */
export default async function SayfalarSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return SayfalarGovdesi({ lang })
}
