'use client'

import { Segmented } from '@/components/ds/form/Segmented'

import type { ListeMetni } from './metin'

/**
 * Tablo · Kart görünüm anahtarı (prototip: etiketli, simge değil). Seri · Model anahtarıyla aynı DS parçası (`Segmented`, kip).
 * Görünüm kalıbın `tablo` / `kart` kipleridir (`lib/panel/liste/tercih.ts`); telefonda çizilmez (liste kendiliğinden kart düzenindedir).
 */
export function GorunumAnahtari({ deger, onDegisim, metin }: { deger: 'tablo' | 'kart'; onDegisim: (v: 'tablo' | 'kart') => void; metin: ListeMetni }) {
  const M = (k: string): string => metin[k] ?? ''
  return (
    <Segmented
      tur="kip"
      etiket={M('t.gorunum')}
      secenekler={[
        { id: 'tablo', ad: M('ds.tablo') },
        { id: 'kart', ad: M('t.kart') },
      ]}
      secili={deger}
      onSec={(id) => {
        if (id === 'tablo' || id === 'kart') onDegisim(id)
      }}
    />
  )
}
