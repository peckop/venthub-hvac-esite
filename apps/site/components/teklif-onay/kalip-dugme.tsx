import type { ButtonHTMLAttributes, ReactNode } from 'react'

/**
 * STS-142 (TASARIM kararı): müşteri teklif onay sayfasına ÖZGÜ düğme (prototip `pt-tek-turuncu-btn` ve `pt-ikincil-dugme`: 44 px, 14 px, 700 ağırlık,
 * ana düğme köşe 4, ikincil köşe 6). Ortak DS `Button` DEĞİŞMEZ; stil yalnız `teklif-onay.css` içindedir (`[data-teklif-onay] .to-dugme`).
 * `href` verilirse bağlantı çizilir (yeni sürümü aç); verilmezse `button`. Tam genişlik her zaman (prototipte iki türün de `width: 100%`'i vardır).
 */
export interface KalipDugmeProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className' | 'type'> {
  tur: 'ana' | 'ikincil'
  href?: string | undefined
  children: ReactNode
}

export function KalipDugme({ tur, href, children, ...oz }: KalipDugmeProps) {
  const sinif = `to-dugme to-dugme-${tur}`
  if (href !== undefined) {
    return (
      <a className={sinif} href={href}>
        {children}
      </a>
    )
  }
  return (
    <button type="button" className={sinif} {...oz}>
      {children}
    </button>
  )
}
