import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { listeSorgusu } from '../urunler/liste-sorgusu'
import { FiyatlarGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Fiyatlar (URN-376; şartname panelfiyatlar FY-1..FY-12): SALT OKUNUR. Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu
 * sunucu istemcisiyle okunur (RLS; kiracı belirteçten, yönetici anahtarı yok); hiçbir yazma çağrılmaz. Hesap yapılmaz: tutarlar kayıttaki
 * net / kdv_orani / brut'tür, para birimi simgesi kaydın kendisinden gelir. "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır.
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi örnek veriyle çizer); kapı ve gerçek istemci YALNIZ burada kalır, üretim yolunda sahte dal yoktur.
 */
export default async function FiyatlarSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const supabase = await supabaseSunucuIstemcisi()
  const sorgu = listeSorgusu(await searchParams)
  return FiyatlarGovdesi({ supabase, lang, sorgu })
}
