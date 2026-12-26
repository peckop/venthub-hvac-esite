import type { ReactNode } from 'react'

/**
 * Panel › Ürün ilişkileri yerleşimi (URN-383 UI-2, URN-413 ÜI-12): masaüstünde tür kartları tablonun ÜSTÜNDE, telefonda (700 px ve altı) tablonun ALTINDA
 * (liste önce görünür). Prototip kuralı (PanelUrunIliski :13): `[data-vh-urun-iliski][data-mob="1"]>[data-pi-turler]{order:9}`; sitede ekran genişliği
 * medya sorgusuyla okunur. Sıra CSS `order` ile verilir: DOM sırası hep (kartlar, liste), JS ve ilk çizimden sonra kayma yoktur. Eşik prototipte tanımsızdır,
 * sitedeki 700 px korunur. Sunucu bileşeni: etkileşim yok; iki bölüm de sunucu bileşeni olarak gelir.
 */
const TELEFON_KURALI = '@media (max-width:700px){[data-iliski-yerlesim]>[data-iliski-turler]{order:9}}'

export function IliskiYerlesimi({ kartlar, liste }: { kartlar: ReactNode; liste: ReactNode }) {
  return (
    <div data-iliski-yerlesim="" style={{ display: 'flex', flexDirection: 'column', flex: '1 0 auto', gap: 'var(--bosluk-16)' }}>
      <style>{TELEFON_KURALI}</style>
      {kartlar}
      {liste}
    </div>
  )
}
