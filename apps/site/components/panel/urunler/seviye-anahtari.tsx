'use client'

import { useRouter } from 'next/navigation'

import { Segmented } from '@/components/ds/form/Segmented'

import type { UrunMetni } from './metin'

/**
 * Seri · Model hap süzgeci (URN-392; prototip: arama ve süzgeçlerle AYNI satırda). Liste araç çubuğunun `aracOnu` yerine konur.
 * Geçiş adreste durur (`seviyeGecisi`; adres tabanı çağıranındır), `router.push` ile gidilir: geri tuşu önceki seviyeye döner (bugünkü davranış aynen).
 */

export interface SeviyeAnahtariProps {
  seviye: 'seri' | 'model'
  adresler: Readonly<Record<'seri' | 'model', string>>
  metin: UrunMetni
}

export function SeviyeAnahtari({ seviye, adresler, metin }: SeviyeAnahtariProps) {
  const yonlendirici = useRouter()
  // `span` sarmalayıcı bilinçli: panel.css telefonda `div:has(>[role="tablist"][aria-label])` kapsayıcısını tam genişliğe çeker (ayar satırı kuralı);
  // Seri · Model hapı prototipte içeriği kadardır (375'te 59x36), bu yüzden hapın doğrudan üstü `div` olmaz (ölçüm 26 Aralık, TSR-263).
  return (
    <span style={{ display: 'inline-flex' }}>
      <Segmented
        secenekler={[
          { id: 'seri', ad: metin['pu.seri'] ?? '' },
          { id: 'model', ad: metin['pu.model'] ?? '' },
        ]}
        secili={seviye}
        etiket={metin['pu.seviye'] ?? ''}
        onSec={(id) => {
          if (id === 'seri' || id === 'model') yonlendirici.push(adresler[id])
        }}
      />
    </span>
  )
}
