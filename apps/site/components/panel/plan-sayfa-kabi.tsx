'use client'

import type { ReactNode } from 'react'

import { PageTitle } from '@/components/ds/cover/PageTitle'

import { useDarEkran } from './liste/dar-ekran'

/**
 * Planlanan sayfa dizini ve iskeleti için ortak sayfa kabı (TSR-285 düzeltme; prototip PanelShell `desen="detay"`, bundle.js 48021+): başlık satırı
 * `PageTitle` (jeton `--sayfa-baslik-*`: 700 ağırlık), ana alan yan boşluğu masaüstünde 24, telefonda 16, alt boşluk 40; üst boşluk 0.
 * Metinler çağıranın sözlükten verdiği hazır dizgilerdir (istemci bileşeni `@/i18n` almaz). Telefondaki alt başlık çubuğu (‹ başlık ⋮) yoktur.
 */
/** Telefonda `tokens/panel.css` 107'yi geri alır (özgüllük aynı, bu kural belgede sonra gelir). */
export const TELEFON_BASLIK =
  '@media (max-width: 767px){main[data-gf-kabuk] [data-panel-sayfa-ust] h1{font-size:var(--size-h1-mobil)!important;line-height:var(--sayfa-baslik-satir,1.3)!important}}'

export function PlanSayfaKabi({ baslik, alt, children }: { baslik: string; alt?: string; children: ReactNode }) {
  const dar = useDarEkran()
  return (
    // Başlık prototip PanelShell'in başlık satırı işaretini her zaman taşır (`data-gf-kabuk` + `data-panel-sayfa-ust`; JS'ten bağımsız, hidrasyon uyuşmazlığı yok):
    // `tokens/panel.css` 107 masaüstünde başlığı `--size-h2` (panel kapsamında 20 px) ve satır 1.2 yapar (prototip bundle.js 48875/48918). Telefon (< 768 px, `useDarEkran`
    // ile aynı eşik) için aşağıdaki medya kuralı aynı özgüllükte ve sonra geldiği için 107'yi ezer: 24 px (`--size-h1-mobil`) ve PageTitle satırı kalır.
    <main id="icerik" data-gf-kabuk="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', padding: dar ? '0 var(--bosluk-16) var(--bosluk-40)' : '0 var(--bosluk-24) var(--bosluk-40)' }}>
      <style>{TELEFON_BASLIK}</style>
      <div data-panel-sayfa-ust="">
        <PageTitle baslik={baslik} alt={alt} mobil={dar} />
      </div>
      {children}
    </main>
  )
}
