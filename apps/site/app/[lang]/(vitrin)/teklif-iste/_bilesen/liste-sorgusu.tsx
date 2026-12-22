'use client'

import { useSearchParams } from 'next/navigation'
import { useContext, useEffect, useRef } from 'react'
import { KabukListeBaglam } from '@/components/kabuk/liste-saglayici'
import { listeOku, PAYLASIM_SORGUSU } from '@/lib/teklif/paylasim'

/**
 * Paylaşılan liste adresini içe alan uç (STS-51, TSR-198 TL-20; `?liste=KOD:ADET,…`, CLAUDE.md kural 5): `useSearchParams` yalnız
 * burada, çağıran dar bir `Suspense` ile sarar, sayfa statik (ISR) kalır. Hiçbir şey çizmez. Liste bir kez içe alınır: alındıktan
 * sonra `liste` parametresi adresten silinir, sayfa yenilenince ya da geri dönülünce yeniden eklenmez (prototip `iceAl`).
 * Adres dışarıdan gelir: kod biçimi, adet ve satır sayısı `listeOku`da sınırlanır; alıcının listesinde olan koda dokunulmaz.
 */
export function ListeSorgusu() {
  const sorgu = useSearchParams()
  const ham = sorgu?.get(PAYLASIM_SORGUSU) ?? null
  const liste = useContext(KabukListeBaglam)
  const iceAl = liste?.iceAl
  const alindi = useRef<string | null>(null)
  useEffect(() => {
    if (!ham || !iceAl || alindi.current === ham) return
    alindi.current = ham
    const ogeler = listeOku(ham)
    if (ogeler.length) iceAl(ogeler)
    const adres = new URL(window.location.href)
    adres.searchParams.delete(PAYLASIM_SORGUSU)
    window.history.replaceState(window.history.state, '', `${adres.pathname}${adres.search}${adres.hash}`)
  }, [ham, iceAl])
  return null
}
