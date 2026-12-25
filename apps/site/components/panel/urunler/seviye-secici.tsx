'use client'

import { usePathname, useRouter } from 'next/navigation'

import { Segmented } from '@/components/ds/form/Segmented'
import { seviyeGecisi, type UrunSeviyesi } from '@/lib/panel/urunler/seri-esleme'

import type { UrunMetni } from './metin'

/**
 * Seri · Model seviye seçici (UR-4, URN-380). Ayrı rota yok: seviye adreste `?seviye=seri` olarak durur. Geçiş `seviyeGecisi` ile kurulur:
 * arama ve hedefte geçerli Durum süzgeci taşınır, sıralama ve sayfa sıfırlanır, ortak olmayan süzgeç (Model'in `lk-s-seri`, `fotosuz`) adreste kalmaz.
 * Geçiş geçmişe yeni kayıt eklemez (`router.replace`, UR-6); yalnız seri satırından modellere iniş `router.push`tur (`seri-liste.tsx`).
 */
export function SeviyeSecici({ secili, sorgu, metin }: { secili: UrunSeviyesi; sorgu: string; metin: UrunMetni }) {
  const router = useRouter()
  const yol = usePathname()
  const M = (k: string): string => metin[k] ?? ''
  return (
    <Segmented
      tur="kip"
      etiket={M('pu.seviye')}
      secenekler={[
        { id: 'seri', ad: M('pu.seri') },
        { id: 'model', ad: M('pu.model') },
      ]}
      secili={secili}
      onSec={(id) => {
        if ((id !== 'seri' && id !== 'model') || id === secili) return
        const qs = seviyeGecisi(sorgu, id)
        router.replace(qs === '' ? yol : `${yol}?${qs}`, { scroll: false })
      }}
    />
  )
}
