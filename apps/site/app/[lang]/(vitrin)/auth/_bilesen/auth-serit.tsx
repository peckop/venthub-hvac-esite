'use client'

import React from 'react'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukSerit } from '@/components/kabuk/kabuk-serit'
import type { AuthMetni } from './auth-tipler'
import type { KirintiOgesi } from './auth-parcalar'

/**
 * Giriş ekranlarının konum şeridi (GS-1, GS-52): sitenin ortak şeridi (`KabukSerit`, `konum` mekanizması) kullanılır; sayfaya özel kırıntı
 * çizilmez. Masaüstünde "Anasayfa › Giriş" satırı (son öğe bulunulan sayfa, bağlantısız), telefonda "‹ üst sayfa". İstemci ucudur çünkü ölçü
 * (telefon / masaüstü) kabuğun bağlamından okunur.
 */
export function AuthSerit({ m, ogeler }: { m: AuthMetni; ogeler: readonly KirintiOgesi[] }) {
  const mobil = React.useContext(OlcuBaglam)
  const konum = ogeler.map((o) => ({ ad: o.ad, ...(o.href ? { href: o.href } : {}) }))
  const ust = ogeler.length > 1 ? ogeler[ogeler.length - 2] : undefined
  const son = ogeler[ogeler.length - 1]
  return (
    <KabukSerit
      mobil={mobil}
      metin={{
        'tx.e_konumN': m['tx.e_konumN'],
        'ds.konum-gizli-seviyeler': m['ds.konum-gizli-seviyeler'],
        'ds.bolumler': m['ds.bolumler'],
        'ds.diger-n': m['ds.diger-n'],
      }}
      konum={konum}
      {...(ust === undefined ? {} : { geri: { ad: ust.ad, ...(ust.href ? { href: ust.href } : {}) } })}
      {...(son === undefined ? {} : { sayfaAdi: son.ad })}
      bolumler={[]}
    />
  )
}
