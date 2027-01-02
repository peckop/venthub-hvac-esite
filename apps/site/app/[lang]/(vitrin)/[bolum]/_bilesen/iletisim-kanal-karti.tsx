'use client'

import type { MouseEvent, ReactNode } from 'react'
import { Card } from '@/components/ds/surface/Card'
import { GERI_ARAMA_OLAYI } from '@/components/kabuk/geri-arama'

/**
 * İletişim "Hızlı ulaşım" kartı. Prototipte "Beni arayın" kartı geri arama panelini açar (`vh-geri-arama-ac` olayı, IL-8);
 * olayı dinleyen panel yoksa (kabuksuz sayfa) bağlantı yedeği çalışır ve sayfadaki konu bölümüne iner. Öteki kartlar düz bağlantıdır.
 */
export function IletisimKanalKarti({
  href,
  geriArama = false,
  dis = false,
  children,
}: {
  href: string
  geriArama?: boolean
  dis?: boolean
  children: ReactNode
}) {
  const ac = geriArama
    ? (e: MouseEvent) => {
        e.preventDefault()
        window.dispatchEvent(new Event(GERI_ARAMA_OLAYI))
      }
    : undefined
  return (
    <Card href={href} dolgu="var(--bosluk-20)" style={{ height: '100%' }} onClick={ac} {...(dis ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {children}
    </Card>
  )
}
