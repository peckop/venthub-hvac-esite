import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { bolumCoz } from '@/lib/panel/site-seo/baslik'
import { listeSorgusu } from '@/lib/panel/site-seo/sorgu'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { AramaMotoruGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Mağaza › Arama motoru ve Yönlendirmeler (URN-390; şartname panelsiteseo SS-1..SS-16, SM-1..SM-9): SALT OKUNUR, iki menü kimliği (`site-seo`, `site-yonlendirme`)
 * TEK şablon; adres `?bolum=seo|yonlendirme`, bilinmeyen değer seo'ya düşer. Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle
 * okunur (RLS), yönetici anahtarı yok, hiçbir yazma çağrılmaz. Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi çizer); kapı ve gerçek istemci YALNIZ burada kalır.
 * "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır: hata boş liste gibi gösterilmez. Özel başlık kaydı ve yönlendirme yazma yolu bu işte yok (SM-1..SM-7, SM-9
 * ayrı iş): sayfa sitenin bugün ürettiği başlık ve açıklamaları ve proxy'nin kullandığı 308/410 tablolarını gösterir.
 */
export default async function AramaMotoruSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = await searchParams
  const supabase = await supabaseSunucuIstemcisi()
  return AramaMotoruGovdesi({ supabase, lang, bolum: bolumCoz(sorgu?.bolum), sorgu: listeSorgusu(sorgu) })
}
