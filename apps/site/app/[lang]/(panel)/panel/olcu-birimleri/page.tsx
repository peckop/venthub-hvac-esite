import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { OlcuBirimleriGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Katalog › Ayarlar › Ölçü birimleri (URN-389; prototip Ortak listeler › Ölçü birimleri, sayfa k-birim): SALT OKUNUR liste.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS; yönetici anahtarı yok), hiçbir yazma çağrılmaz.
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi çizer); kapı ve gerçek istemci YALNIZ burada kalır. Okuma: `lib/panel/olcu-birimleri/okuma.ts` (`olcuBirimleriniOku`).
 */
export default async function OlcuBirimleriSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const arama = await searchParams
  const supabase = await supabaseSunucuIstemcisi()
  return OlcuBirimleriGovdesi({ supabase, lang, arama })
}
