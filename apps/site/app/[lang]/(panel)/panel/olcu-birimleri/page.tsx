import { notFound, permanentRedirect } from 'next/navigation'

import { dilMi } from '@/lib/dil'
import { KURULU_SAYFALAR, panelAdresi } from '@/lib/panel/adres'
import { panelKapisi } from '@/lib/yetki'

export const dynamic = 'force-dynamic'

/**
 * Eski adres `/<dil>/panel/olcu-birimleri` (URN-389) KALICI yönlenir: ölçü birimleri artık ayrı sayfa değil, Ortak listeler sayfasının ölçü birimleri kartıdır
 * (URN-413 B; hedef `KURULU_SAYFALAR['k-birim']` = `ayarlar/ortak-listeler?bolum=birim`, menü satırı da aynı adrese gider). Dil öneki korunur.
 * Kapı ilk satırda (kaynak-kapisi.test.ts): oturumsuz çağıran yönlenmeden önce kapıya takılır.
 */
export default async function OlcuBirimleriEskiAdresi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const hedef = KURULU_SAYFALAR['k-birim']
  if (hedef === undefined) notFound()
  permanentRedirect(panelAdresi(lang, hedef))
}
