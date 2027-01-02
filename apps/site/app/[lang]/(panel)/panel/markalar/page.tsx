import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { MarkalarGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Markalar (URN-375; şartname sartname-panelkatalogicerik KI-1, KI-2; prototip KatalogIcerik.dc.html 14-17, 58, 72-73): SALT OKUNUR.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok, yazma yok.
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi örnek veriyle çizer); kapı ve gerçek istemci YALNIZ burada kalır, üretim yolunda sahte dal yoktur.
 * Prototipte bölümün kendi başlığı yoktur: yalnız marka çipleri; seçili = sitede görünür (`katalog_marka.durum = yayinda`).
 * Çipler bu dilimde değişmez (devre dışı): görünürlüğü yazan kayıt ve kaydet yolu henüz yok, "Henüz açık değil" başlıkta söylenir.
 * "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır: hata boş liste gibi gösterilmez.
 */
export default async function MarkalarSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  return MarkalarGovdesi({ supabase, lang })
}
