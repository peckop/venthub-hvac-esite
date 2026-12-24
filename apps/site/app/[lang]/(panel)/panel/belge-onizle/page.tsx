import { notFound } from 'next/navigation'
import { BelgeOnizle } from '@/components/ds/belge/BelgeOnizle'
import { dilMi, dilParams } from '@/lib/dil'
import { panelKapisi } from '@/lib/yetki'
import { belgeMetniDilden } from './metin-dilden'
import '@/styles/belge-cikti.css'
import '@/styles/belge-teklif-v4.css'
import './belge-onizle.css'

export const dynamic = 'force-dynamic'

type Sorgu = Record<string, string | string[] | undefined>

/** Yinelenen parametrede ilk değer geçer. */
const ilk = (deger: string | string[] | undefined): string | undefined => (Array.isArray(deger) ? deger[0] : deger)

/**
 * Belge önizleme (TSR-113). Gömme (`?gom=1`): veri açan sayfadan postMessage ile gelir (BelgePencere / CanliBelge
 * sözleşmesi). `?yazdir=1` bir kez yazdırır, `?surum=4` (kaynaktaki `?v=4` de) teklifin yeni görünümü, `?tur=` belge türü.
 * Veri adresten okunmaz. Belge stilleri bu rota tarafından basılır (bileşen içe almaz).
 */
export default async function BelgeOnizleSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>
  searchParams: Promise<Sorgu>
}) {
  await panelKapisi()
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  const sorgu = await searchParams
  return (
    <main id="icerik" data-belge-gomme={ilk(sorgu.gom) === '1' ? '' : undefined}>
      <BelgeOnizle
        metin={belgeMetniDilden(lang)}
        dil={lang}
        tur={ilk(sorgu.tur)}
        surum={ilk(sorgu.surum) === '4' || ilk(sorgu.v) === '4' ? 4 : undefined}
        gom={ilk(sorgu.gom) === '1'}
        yazdir={ilk(sorgu.yazdir) === '1'}
      />
    </main>
  )
}
