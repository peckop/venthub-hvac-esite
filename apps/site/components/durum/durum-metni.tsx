'use client'

import { useParams } from 'next/navigation'
import { dilCoz } from '@/lib/dil'
import { createContext, useContext, type ReactNode } from 'react'
import { YEDEK_METIN, type DurumMetni } from './yedek-metin'

/**
 * Durum metni bağlamı: hata sınırı (`error.tsx`) ve `loading.tsx` dosyaları istemci/parametresiz olduğu için sözlüğe ulaşamaz.
 * Kök düzen (`app/[lang]/layout.tsx`, sunucu) sözlükten kısa tabloyu seçip bu sağlayıcıya verir; sağlayıcı düzenin içinde olduğundan
 * hata ve yükleme dosyaları (düzenin altındadır) okuyabilir. Tam sözlük istemciye gitmez (INV-YENI-SITE-SOZLUK-3).
 */
const Baglam = createContext<DurumMetni | null>(null)

export function DurumMetniSaglayici({ metin, children }: { metin: DurumMetni; children: ReactNode }) {
  return <Baglam.Provider value={metin}>{children}</Baglam.Provider>
}

/** Sağlayıcı yoksa (kök düzen çöktü) adresteki dile göre yedek tablo. */
export function useDurumMetni(): DurumMetni {
  const bagli = useContext(Baglam)
  const { lang } = useParams<{ lang?: string }>() ?? {}
  return bagli ?? YEDEK_METIN[dilCoz(lang ?? '')?.dil ?? 'tr']
}
