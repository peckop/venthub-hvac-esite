import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { TaleplerGovdesi } from './govde'
import { listeSorgusu } from './liste-sorgusu'

export const dynamic = 'force-dynamic'

/**
 * Panel › Müşteri talepleri (STS-47): SALT OKUNUR. Kapı ilk satırda; bunu page.test.tsx ölçer (kaynak-kapisi.test.ts yalnız lib/yetki ve lib/supabase dosyalarını tarar). Veri yalnız oturumlu sunucu
 * istemcisiyle okunur (RLS), service_role yok, dışa aktarma yok, kişisel veri log'a yazılmaz.
 * "Kayıt yok" ile "okunamadı" ayrı durumdur: okuma hatası boş liste gibi gösterilmez. İmha uyarısı listenin üstünde tek satırdır;
 * `tamam` ve `yetkisiz` iken çizilmez (yetkisizlik listede söylenir). Süzgeç, arama, sıralama ve çekmece istemci bileşenindedir.
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi örnek veriyle çizer, TSR-266); kapı ve gerçek istemci YALNIZ burada kalır.
 */
export default async function TaleplerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  return TaleplerGovdesi({ supabase, lang, sorgu: listeSorgusu(await searchParams) })
}
