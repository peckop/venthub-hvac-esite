'use client'

import { useSearchParams } from 'next/navigation'
import { BelgelerAlani, type BelgelerAlaniProps } from './belgeler-alani'

/**
 * Adres sorgusunu okuyan uç (BL-38, CLAUDE.md kural 5): `?q=<sözcük>` varsa arama kutusu o sözcükle dolu açılır ve sözcük çipi görünür
 * (aramadan "belgeler?q=<belge adı>" yolu). `useSearchParams` yalnız burada; `belgelerGovdesi` bu ucu kendi `Suspense`'iyle sarar, sayfa
 * statik kalır. `key={q}`: adres sorgusu aynı sayfada değişirse (yeni arama) süzgeç o sözcükle yeniden kurulur.
 */
export function BelgelerSorgu(props: Omit<BelgelerAlaniProps, 'ilkQ'>) {
  const q = useSearchParams()?.get('q') ?? ''
  return <BelgelerAlani key={q} {...props} ilkQ={q} />
}
