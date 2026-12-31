'use client'

import React from 'react'
import type { Durum } from './hesapla-durum'

/**
 * Hesapla araçları arası ortak durum kabı (TSR-331, şartname HS3-9): girilen değerler araç değişince kaybolmaz. Kap `app/[lang]/(vitrin)/hesapla/layout.tsx` içinde durur;
 * `hesapla/[arac]` sayfaları arasında geçiş bu düzeni yeniden kurmaz, bu yüzden istemci durumu yol değişince yaşar. Giriş ekranı bu düzenin dışındadır.
 * Kap yoksa (test, tek başına çizim) `HesaplaGovdesi` kendi yerel durumunu kullanır.
 */
export interface DurumKabi {
  elle: Durum | null
  setElle: React.Dispatch<React.SetStateAction<Durum | null>>
}

const KapBaglami = React.createContext<DurumKabi | null>(null)

export function HesaplaDurumSaglayici({ children }: { children: React.ReactNode }) {
  const [elle, setElle] = React.useState<Durum | null>(null)
  const deger = React.useMemo<DurumKabi>(() => ({ elle, setElle }), [elle])
  return <KapBaglami.Provider value={deger}>{children}</KapBaglami.Provider>
}

/** Üst kap durumu; kap yoksa yerel durum (kuralları aynı). */
export function useHesaplaDurumu(): DurumKabi {
  const kap = React.useContext(KapBaglami)
  const [yerel, setYerel] = React.useState<Durum | null>(null)
  return kap ?? { elle: yerel, setElle: setYerel }
}
