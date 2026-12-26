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
  '@media (max-width: 767px){main[data-gf-kabuk] [data-panel-sayfa-ust] h1{font-size:var(--size-h1)!important;line-height:var(--sayfa-baslik-satir,1.3)!important}}'

export function PlanSayfaKabi({ baslik, alt, children }: { baslik: string; alt?: string; children: ReactNode }) {
  const dar = useDarEkran()
  return (
    // Başlık prototip PanelShell'in başlık satırı işaretini her zaman taşır (`data-gf-kabuk` + `data-panel-sayfa-ust`; JS'ten bağımsız, hidrasyon uyuşmazlığı yok):
    // `tokens/panel.css` 107 masaüstünde başlığı `--size-h2` (panel kapsamında 20 px) ve satır 1.2 yapar (prototip bundle.js 48875/48918). Telefon (< 768 px, `useDarEkran`
    // ile aynı eşik) için aşağıdaki medya kuralı aynı özgüllükte ve sonra geldiği için 107'yi ezer: 24 px ve PageTitle satırı kalır. `--size-h1` kullanılır, `--size-h1-mobil` DEĞİL: kaskad kanıtı olcu.css:112 `[data-olcu="mobil"]` kapsamında `--size-h1-mobil: 24px` ve `--size-h1: var(--size-h1-mobil)` (satır 125-127);
    // `panel.css:16` panel kapsamında `--size-h1: 24px`; ikisi de 24. `--size-h1-mobil` panel kapsamında tanımsızdır ve `tipografi.css:50` :root değeri 26 (vitrin) çözülür; `--size-h1` her iki kapsamda 24'tür, vitrin jetonuna dokunulmaz.
    <main id="icerik" data-gf-kabuk="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', padding: dar ? '0 var(--bosluk-16) var(--bosluk-40)' : '0 var(--bosluk-24) var(--bosluk-40)' }}>
      <style>{TELEFON_BASLIK}</style>
      <div data-panel-sayfa-ust="">
        <PageTitle baslik={baslik} alt={alt} mobil={dar} />
      </div>
      {children}
    </main>
  )
}
