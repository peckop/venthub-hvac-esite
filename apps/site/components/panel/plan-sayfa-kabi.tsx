'use client'

import type { ReactNode } from 'react'

import { PageTitle } from '@/components/ds/cover/PageTitle'

import { useDarEkran } from './liste/dar-ekran'

/**
 * Planlanan sayfa dizini ve iskeleti için ortak sayfa kabı (TSR-285 düzeltme; prototip PanelShell `desen="detay"`, bundle.js 48021+): başlık satırı
 * `PageTitle` (jeton `--sayfa-baslik-*`: 700 ağırlık), ana alan yan boşluğu masaüstünde 24, telefonda 16, alt boşluk 40; üst boşluk 0.
 * Metinler çağıranın sözlükten verdiği hazır dizgilerdir (istemci bileşeni `@/i18n` almaz). Telefondaki alt başlık çubuğu (‹ başlık ⋮) yoktur.
 */
export function PlanSayfaKabi({ baslik, alt, children }: { baslik: string; alt?: string; children: ReactNode }) {
  const dar = useDarEkran()
  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', padding: dar ? '0 var(--bosluk-16) var(--bosluk-40)' : '0 var(--bosluk-24) var(--bosluk-40)' }}>
      <PageTitle baslik={baslik} alt={alt} mobil={dar} />
      {children}
    </main>
  )
}
