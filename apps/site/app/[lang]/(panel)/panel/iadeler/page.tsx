import { notFound } from 'next/navigation'
import { dilMi } from '@/lib/dil'
import { suzgecCoz } from '@/lib/panel/iadeler/gorunum'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { gecIade } from './eylemler'
import { IadelerGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Site › İadeler (şartname sartname-panelsite-iade-kupon-uye-sepet IA-1..IA-7; STS-115 durum geçişi). Kapı ilk satırda (page.test.tsx ölçer).
 * Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS), yönetici anahtarı yok. Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi örnek veriyle çizer);
 * kapı, gerçek istemci ve sunucu eylemi YALNIZ burada kalır, üretim yolunda sahte dal yoktur.
 * Yazma: yalnız ileri durum geçişleri (onayla, reddet, iptal, yolda, teslim alındı; sunucu eylemi `gecIade`); neden zorunlu, denetim satırını işlev yazar.
 * Kapalı kalanlar "Henüz açık değil": para iadesi (teslim alındı -> iade edildi), "+ Yeni iade", İyzico iadesi, e-posta. "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır.
 */
export default async function IadelerSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const suzgec = suzgecCoz((await searchParams)?.s)
  const supabase = await supabaseSunucuIstemcisi()
  return IadelerGovdesi({ supabase, lang, suzgec, eylem: gecIade })
}
