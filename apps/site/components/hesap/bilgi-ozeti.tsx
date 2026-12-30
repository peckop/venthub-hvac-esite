'use client'

import { useSyncExternalStore } from 'react'
import { SpecGrid } from '@/components/ds/data/SpecGrid'

/**
 * Bilgilerim üst kartı (prototip Hesap.dc `bilgi`): DS SpecGrid, satırlar E-posta ve Ad soyad (boş değer çizilmez), `mobil` bayrağı telefon genişliğinde
 * (prototipte `mob`): 375'te iki sütun. Sunucu çizimi masaüstüdür; telefonda istemci eşlemesiyle iki sütuna döner.
 */
export interface BilgiOzetiProps {
  satirlar: Array<{ ad: string; v: string | null }>
}

const TELEFON_SORGUSU = '(max-width: 767px)'

function useTelefon(): boolean {
  return useSyncExternalStore(
    (degisti) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined
      const sorgu = window.matchMedia(TELEFON_SORGUSU)
      sorgu.addEventListener('change', degisti)
      return () => sorgu.removeEventListener('change', degisti)
    },
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(TELEFON_SORGUSU).matches,
    () => false,
  )
}

export function BilgiOzeti({ satirlar }: BilgiOzetiProps) {
  const telefon = useTelefon()
  return <SpecGrid satirlar={satirlar} mobil={telefon} />
}
