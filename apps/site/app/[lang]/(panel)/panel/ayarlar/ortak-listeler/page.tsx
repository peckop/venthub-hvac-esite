import { notFound } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { OrtakListelerGovdesi } from './govde'

export const dynamic = 'force-dynamic'

/**
 * Panel › Ayarlar › Firma › Ortak listeler (URN-413 B; prototip PanelOrtakListe, menü kimliği `ay-ortak`): SALT OKUNUR. Adres iki dilde aynıdır
 * (`/panel/ayarlar/ortak-listeler`, ayrı İngilizce yol yok). Kapı ilk satırda (page.test.tsx ölçer). Beş kart: ödeme, teslim, ölçü birimleri, para, proje türleri; ayrıca
 * ayar yedeği kartı (yalnız `admin` ve `super_admin`). Veri yalnız oturumlu sunucu istemcisiyle okunur (RLS; yönetici anahtarı yok), hiçbir yazma çağrılmaz.
 * Gövde `govde.tsx`'tedir (ölçüm yolu aynı gövdeyi çizer); kapı ve gerçek istemci YALNIZ burada kalır. `?bolum=birim` ölçü birimleri kartına, `?bolum=yedek` yedek kartına indirir.
 */
export default async function OrtakListelerSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const arama = await searchParams
  const supabase = await supabaseSunucuIstemcisi()
  return OrtakListelerGovdesi({ supabase, lang, arama })
}
