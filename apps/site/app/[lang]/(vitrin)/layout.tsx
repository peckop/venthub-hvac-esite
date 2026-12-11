import type { ReactNode } from 'react'
import { SiteShell } from '@/components/kabuk'
import { kabukMetniParametreden } from '@/components/kabuk/dilden-metin'

/**
 * Vitrin rota grubu: SiteShell altında (plan §2.4). Kabuğun içi Dalga 0 parça F'dir; bu dosya yalnız bağlar.
 * Dil `params`'tan gelir ve doğrulanır (geçersizse 404); kabuğa tam sözlük değil yalnız kabuk anahtarları verilir.
 */
export default async function VitrinDuzeni({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ lang: string }>
}) {
  const metin = await kabukMetniParametreden(params)
  return <SiteShell metin={metin}>{children}</SiteShell>
}
