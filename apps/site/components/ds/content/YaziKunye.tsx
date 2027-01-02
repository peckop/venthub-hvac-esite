import React from 'react'

/* YaziKunye — Bilgi Merkezi yazı künyesi (TSR-169, BM-80): yan yana, sararak, 32 px oval çipler ("12 sn kısa", "10 dk tamamı", "5 kaynak").
 * Çip: min-height --rozet-boy-genis, padding 0 --bosluk-12, --radius-hap, ince kenar, --surface-card, --size-caption 600 tabular, tek satır.
 * Metni çağıran yazar (sözlükten); boş çip çizilmez, hiç çip yoksa künye çizilmez. Yazar ve tarih yok (okura görünmez). Rozet (24 px, Badge) değil: ayrı bileşen. */
export interface YaziKunyeProps {
  ciplar: ReadonlyArray<string | null | undefined | false>
  style?: React.CSSProperties
}

export function YaziKunye({ ciplar, style }: YaziKunyeProps) {
  const dolu = ciplar.filter((c): c is string => typeof c === 'string' && c.length > 0)
  if (!dolu.length) return null
  return (
    <ul data-vh-kunye="" style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', ...style }}>
      {dolu.map((c) => (
        <li key={c} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 'var(--rozet-boy-genis)', padding: '0 var(--bosluk-12)', borderRadius: 'var(--radius-hap)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'hsl(var(--surface-card))', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-strong))', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{c}</li>
      ))}
    </ul>
  )
}
