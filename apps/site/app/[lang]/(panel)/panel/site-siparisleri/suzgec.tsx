'use client'

import { useRouter } from 'next/navigation'
import { Segmented } from '@/components/ds/form/Segmented'

/**
 * Site siparişleri süzgeci (STS-107): dört seçenek, hepsi sayaçlı. Seçim adrese yazılır (`?s=`), liste ve sayaçları sunucu hesaplar;
 * bu bileşen yalnız adrese gider. Metinler çağıranın sözlükten verdiği hazır etiketlerdir (istemci `@/i18n` almaz).
 */
export function SiparisSuzgeci({
  secenekler,
  secili,
  adresler,
  etiket,
}: {
  secenekler: ReadonlyArray<{ id: string; ad: string }>
  secili: string
  adresler: Readonly<Record<string, string>>
  etiket: string
}) {
  const yonlendirici = useRouter()
  return (
    <Segmented
      secenekler={secenekler.map((s) => ({ id: s.id, ad: s.ad }))}
      secili={secili}
      etiket={etiket}
      onSec={(id) => {
        const adres = adresler[id]
        if (adres !== undefined) yonlendirici.push(adres)
      }}
    />
  )
}
