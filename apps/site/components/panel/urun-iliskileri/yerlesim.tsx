'use client'

import { type ReactNode, useSyncExternalStore } from 'react'

/**
 * Panel › Ürün ilişkileri yerleşimi (URN-383; UI-2): masaüstünde tür kartları tablonun ÜSTÜNDE, telefonda tablonun ALTINDA (liste önce görünür).
 * Satır içi stil medya sorgusu taşımadığı için sıra `matchMedia` ile seçilir; sunucuda ve ilk çizimde masaüstü sırası (kartlar üstte) kurulur.
 * İki bölüm de sunucu bileşenidir ve `children`/prop olarak gelir: bu istemci ucu yalnız sırayı belirler.
 */
const TELEFON = '(max-width: 700px)'

/** `matchMedia` yoksa (eski ortam, test) masaüstü sırası kalır; abonelik boştur. */
const sorgu = (): MediaQueryList | null => (typeof window.matchMedia === 'function' ? window.matchMedia(TELEFON) : null)

function abone(bildir: () => void): () => void {
  const mq = sorgu()
  if (mq === null) return () => undefined
  mq.addEventListener('change', bildir)
  return () => mq.removeEventListener('change', bildir)
}

const telefonMu = (): boolean => sorgu()?.matches === true
const sunucuda = (): boolean => false

export function IliskiYerlesimi({ kartlar, liste }: { kartlar: ReactNode; liste: ReactNode }) {
  const telefon = useSyncExternalStore(abone, telefonMu, sunucuda)
  return (
    <div data-iliski-yerlesim={telefon ? 'telefon' : 'masaustu'} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)' }}>
      {telefon ? liste : kartlar}
      {telefon ? kartlar : liste}
    </div>
  )
}
