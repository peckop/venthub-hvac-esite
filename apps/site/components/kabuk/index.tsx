import type { ReactNode } from 'react'

/**
 * İki kabuk (plan §2.4). İskelette yalnız sözleşme: imza sabit, içi Dalga 0 parça F (TASARIM) ile dolar.
 * Rota düzenleri bu iki adı içe aktarır; parça F dosyayı değiştirir, düzenlere dokunmaz.
 */
export function SiteShell({ children }: { children: ReactNode }) {
  return <>{children}</>
}

export function PanelShell({ children }: { children: ReactNode }) {
  return <>{children}</>
}
