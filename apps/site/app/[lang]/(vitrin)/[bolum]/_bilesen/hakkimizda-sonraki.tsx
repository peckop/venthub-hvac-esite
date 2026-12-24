'use client'

import { useRouter } from 'next/navigation'
import React from 'react'
import { NextSteps } from '@/components/ds/navigation/NextSteps'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

/** "Sırada ne var?" (URN-208). DS `NextSteps` yol kartları düğmedir; gezinme burada bağlanır. */
export function HakkimizdaSonraki({
  baslik,
  basaDon,
  yollar,
}: {
  baslik: string
  basaDon: string
  yollar: readonly { ad: string; alt?: string; href: string }[]
}) {
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  return (
    /* HK-16: prototipte "Sırada ne var?" üstündeki aralık 22; içerik sütunu gap 26 → farkı eksi kenar boşluğu kapatır. */
    <div style={{ marginTop: 'calc(var(--bosluk-22) - var(--bosluk-26))' }}>
      <NextSteps
        mobil={mobil}
        baslik={baslik}
        basaDon={basaDon}
        eylemler={yollar.map((yol) => ({ ad: yol.ad, ...(yol.alt === undefined ? {} : { alt: yol.alt }), onClick: () => router.push(yol.href) }))}
      />
    </div>
  )
}
