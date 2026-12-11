import type { ReactNode } from 'react'
import { PanelShell } from '@/components/kabuk'
import { kabukMetniParametreden } from '@/components/kabuk/dilden-metin'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel rota grubu (ERP): her istekte sunucuda oturum ve rol kapısından geçer (plan §2.10). Kapı geçmezse
 * `panelKapisi` 404 verir; kabuğa hiçbir şey ulaşmaz. Kapıdan sonra dil `params`'tan alınıp doğrulanır (geçersizse 404)
 * ve kabuğa tam sözlük değil yalnız kabuk anahtarları verilir.
 */
export const dynamic = 'force-dynamic'

export default async function PanelDuzeni({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ lang: string }>
}) {
  await panelKapisi()
  const metin = await kabukMetniParametreden(params)
  return <PanelShell metin={metin}>{children}</PanelShell>
}
