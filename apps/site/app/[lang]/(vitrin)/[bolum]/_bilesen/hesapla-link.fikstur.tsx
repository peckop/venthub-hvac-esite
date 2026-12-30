import React from 'react'

/** Test yardımcısı: `next/link` yerine düz bağlantı; basılınca `gezinti` çağrılır (hesapla-govdesi.fikstur.tsx kurar). Ayrı dosya: sahte modül, sarmalayıcıyı içe almaz (döngü yok). */
let gezinti: ((href: string) => void) | null = null

export function gezintiKur(f: ((href: string) => void) | null): void {
  gezinti = f
}

export function LinkSahte({ href, onClick, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      href={href}
      {...rest}
      onClick={(e) => {
        onClick?.(e)
        e.preventDefault()
        gezinti?.(href)
      }}
    >
      {children}
    </a>
  )
}
