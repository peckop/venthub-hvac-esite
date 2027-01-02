'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { ihtiyacOku } from '@/lib/katalog/sayfa/grup-istemci'

/** Adres sorgusundan okunan ihtiyaç: debi (m³/h) ve varsa basınç (Pa). */
export interface IhtiyacSorgusuDegeri {
  debi: number
  basinc: number | null
}

/**
 * Adres sorgusunu okuyan uç (TK-13 = HS-144, CLAUDE.md kural 5): `?ihtD=<debi>&ihtP=<basınç>` ("Bu debiyle teklif iste" bağlantıları)
 * geçerliyse form "teknik ihtiyacım var" yolu seçili, debi ve basınç dolu açılır. `useSearchParams` yalnız burada; çağıran bu ucu
 * kendi `Suspense`'iyle sarar, sayfa statik (ISR) kalır (rendering-cache-standard §1). Hiçbir şey çizmez: yalnız geçerli değeri bir
 * kez bildirir. Sayı biçimi ve üst sınır `ihtiyacOku`da denetlenir (sorgu dışarıdan gelir); geçersiz sorgu yok sayılır, form değişmez.
 */
export function IhtiyacSorgusu({ onOku }: { onOku: (deger: IhtiyacSorgusuDegeri) => void }) {
  const sorgu = useSearchParams()
  const ihtD = sorgu?.get('ihtD') ?? null
  const ihtP = sorgu?.get('ihtP') ?? null
  useEffect(() => {
    const deger = ihtiyacOku(ihtD, ihtP)
    if (deger !== null) onOku(deger)
  }, [ihtD, ihtP, onOku])
  return null
}
