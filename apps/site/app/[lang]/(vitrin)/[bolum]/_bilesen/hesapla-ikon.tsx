/**
 * Hesapla aracı çizgi ikonları (TSR-311 dilim 2b; çizim `app.jsx` satır 9-14). 24 viewBox, çizgi 1,6, `currentColor`. Yazı içermez.
 */
export const IK = {
  fan: ['M3 20V9l9-5 9 5v11', 'M12 10.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6', 'M12 13.500l1.600-2M12 13.500l1 2.400M12 13.500l-2.500-.4'],
  perde: ['M5 21V6h14v15', 'M4 3h16v3H4z', 'M8 9v7M12 9v9M16 9v7'],
  jet: ['M3 7h18v10H3z', 'M6 12h6', 'M12 9.500v5l4-2.500z', 'M18 12h1.500'],
  banyo: ['M3 13h18v2a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z', 'M6 13V6a2.500 2.500 0 0 1 5 0', 'M9 6h4', 'M7 19v2M17 19v2'],
  mutfak: ['M8 3h8l3 6H5z', 'M4 14h16v7H4z', 'M9 11.500v0M15 11.500v0', 'M12 14v7'],
  oda: ['M3 12h18', 'M5 12v8M19 12v8', 'M8 5h8v5H8z', 'M12 10v2'],
  ev: ['M3 11l9-7 9 7', 'M5 10v10h14V10', 'M10 20v-6h4v6'],
  depo: ['M3 20V8l9-4 9 4v12', 'M7 20v-8h10v8', 'M7 16h10M12 12v4'],
  baska: ['M5 12h.01M12 12h.01M19 12h.01'],
  kanal: ['M3 17V8h14', 'M7 17v-5h10', 'M20 6v8M17 6v8'],
  duvar: ['M6 3v18M11 3v18', 'M6 8h5M6 14h5', 'M14 12h7M18 9l3 3-3 3'],
  asagi: ['M6 9l6 6 6-6'],
  yukari: ['M6 15l6-6 6 6'],
  sol: ['M15 6l-6 6 6 6'],
} as const satisfies Readonly<Record<string, readonly string[]>>

export type IkonAdi = keyof typeof IK

/** Çizgi ikonu: `d` yol dizisi. Süs olduğu için ekran okuyucudan gizlenir. */
export function Yol({ d, b = 24, k = 1.6 }: { d: readonly string[]; b?: number; k?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={b} height={b} fill="none" stroke="currentColor" strokeWidth={k} strokeLinecap="round" strokeLinejoin="round">
      {d.map((x, i) => <path key={i} d={x} />)}
    </svg>
  )
}
