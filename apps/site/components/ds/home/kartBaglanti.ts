import type React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'

/** Ctrl/Cmd/Shift ya da orta tık: bağlantı yeni sekme/pencere istiyor; `onClick` araya girmez. */
export const tarayiciyaBirak = (e: React.MouseEvent) => e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0

/**
 * Tıklanan yüzeyin öznitelikleri: güvenli adres varsa bağlantı; yalnız `onClick` varsa klavyeyle de basılan düğme
 * (arşivde `div` üstünde yalnız fare tıklaması vardı); ikisi de yoksa düz yüzey.
 */
export function kartOznitelikleri(href: string | null | undefined, onClick: ((e: React.MouseEvent) => void) | undefined) {
  const adres = guvenliAdres(href)
  if (adres) return { href: adres, onClick }
  if (!onClick) return {}
  return {
    role: 'button' as const,
    tabIndex: 0,
    onClick,
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      e.currentTarget.click()
    },
  }
}
