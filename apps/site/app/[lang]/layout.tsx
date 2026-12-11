import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { DILLER, dilMi } from '@/lib/dil'
import '../globals.css'

/**
 * Kök düzen (ALT-261 iskelet): `<html lang>` dil önekinden gelir. Dil öneki dışındaki ilk parça 404'tür;
 * öneksiz adresin yönlendirmesi `proxy.ts` işidir (Dalga 0 parça C), burada değil.
 */
export function generateStaticParams() {
  return DILLER.map((lang) => ({ lang }))
}

export const dynamicParams = false

export default async function KokDuzen({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return (
    <html lang={lang}>
      <body>{children}</body>
    </html>
  )
}
