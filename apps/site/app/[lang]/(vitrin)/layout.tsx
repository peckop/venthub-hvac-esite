import type { ReactNode } from 'react'
import { SiteShell } from '@/components/kabuk'

/** Vitrin rota grubu: SiteShell altında (plan §2.4). Kabuğun içi Dalga 0 parça F'dir; bu dosya yalnız bağlar. */
export default function VitrinDuzeni({ children }: { children: ReactNode }) {
  return <SiteShell>{children}</SiteShell>
}
