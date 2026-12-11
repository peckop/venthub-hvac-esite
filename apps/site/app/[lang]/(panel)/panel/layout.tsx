import type { ReactNode } from 'react'
import { PanelShell } from '@/components/kabuk'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel rota grubu (ERP): her istekte sunucuda oturum ve rol kapısından geçer (plan §2.10). Kapı geçmezse
 * `panelKapisi` 404 verir; kabuğa hiçbir şey ulaşmaz.
 */
export const dynamic = 'force-dynamic'

export default async function PanelDuzeni({ children }: { children: ReactNode }) {
  await panelKapisi()
  return <PanelShell>{children}</PanelShell>
}
