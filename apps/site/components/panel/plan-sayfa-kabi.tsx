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
    // Masaüstünde başlık prototip PanelShell'in başlık satırı işaretini taşır (`data-gf-kabuk` + `data-panel-sayfa-ust`): `tokens/panel.css` 107 başlığı
    // `--size-h2` (panel kapsamında 20 px) ve satır 1.2 yapar (prototip bundle.js 48875/48918: `--sayfa-baslik-boy, --size-h2`). Telefonda işaret yok: 24 px kalır.
    <main id="icerik" data-gf-kabuk={dar ? undefined : ''} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', padding: dar ? '0 var(--bosluk-16) var(--bosluk-40)' : '0 var(--bosluk-24) var(--bosluk-40)' }}>
      <div data-panel-sayfa-ust={dar ? undefined : ''}>
        <PageTitle baslik={baslik} alt={alt} mobil={dar} />
      </div>
      {children}
    </main>
  )
}
