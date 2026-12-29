'use client'

import { createContext, type ReactNode, useContext, useState, useSyncExternalStore } from 'react'

import { PanoOzet, type PanoOzetOge } from '@/components/ds/data/PanoOzet'

/**
 * Teklifler sayfa BAŞLIĞI özeti yuvası (STS-141, prototip PanelShell `baslik-ek`: açık · kazanma · süresi dolacak · cevapsız; kalıp yuvası `ListeSayfasi.ozetBaslik`).
 * Özet liste verisinden ve liste durumundan (hızlı görünüm) çıkar, başlık ise sayfa gövdesinin ÜSTÜNDE (Suspense dışında) çizilir: bu yüzden liste özeti bu yuvaya YAZAR,
 * başlıktaki parça (`TeklifBaslikOzeti`) oradan OKUR (süzgeç yuvasıyla `ekran-suzgeci.tsx` aynı kalıp). Veri gelene kadar ve liste yokken (okuma hatası, yetkisiz) özet boştur
 * ve hiçbir şey çizilmez. Özet öğeleri yalnız sayı ve etiket taşır; kişisel veri yok.
 */
export interface BaslikOzetiYuvasi {
  readonly yaz: (ogeler: readonly PanoOzetOge[]) => void
  readonly oku: () => readonly PanoOzetOge[]
  readonly abone: (f: () => void) => () => void
}

const BOS: readonly PanoOzetOge[] = []

export function baslikOzetiKur(): BaslikOzetiYuvasi {
  let ogeler = BOS
  const aboneler = new Set<() => void>()
  return {
    yaz: (yeni) => {
      ogeler = yeni.length === 0 ? BOS : yeni
      for (const f of aboneler) f()
    },
    oku: () => ogeler,
    abone: (f) => {
      aboneler.add(f)
      return () => {
        aboneler.delete(f)
      }
    },
  }
}

const Baglam = createContext<BaslikOzetiYuvasi | null>(null)

export function BaslikOzetiSaglayici({ children }: { children: ReactNode }) {
  const [yuva] = useState(baslikOzetiKur)
  return <Baglam.Provider value={yuva}>{children}</Baglam.Provider>
}

/** Yuva ya da (sağlayıcı yoksa) `null`. */
export const useBaslikOzetiYuvasi = (): BaslikOzetiYuvasi | null => useContext(Baglam)

const sabitAbone = (): (() => void) => () => undefined
const sabitBos = (): readonly PanoOzetOge[] => BOS

/** `ListeSayfasi.ozetBaslik` yuvasına verilen parça: yuvadaki özeti `PanoOzet` ile çizer (öğe düğmesi hızlı görünümü açar). */
export function TeklifBaslikOzeti() {
  const yuva = useBaslikOzetiYuvasi()
  const ogeler = useSyncExternalStore(yuva?.abone ?? sabitAbone, yuva?.oku ?? sabitBos, sabitBos)
  if (ogeler.length === 0) return null
  return (
    <div data-teklif-baslik-ozeti="">
      <PanoOzet ozet={[...ogeler]} />
    </div>
  )
}
