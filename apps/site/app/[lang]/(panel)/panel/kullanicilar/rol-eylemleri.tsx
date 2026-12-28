'use client'

import { useState } from 'react'
import { Button } from '@/components/ds/button/Button'

/**
 * Roller bölümünün eylem satırı (prototip T:19: "Rol ekle" ve iki hazır rol önerisi). Rol yazma yolu bu dilimde yok; düğmeler prototipteki gibi ETKİN görünür
 * (teal çerçeveli / 1 px kenarlı sade) ve basılınca "Henüz açık değil" der, hiçbir şey yazmaz (OPS kararı 12-27; `TalepEkleDugmesi` ile aynı kalıp).
 * Metinler çağıranın sözlükten verdiği hazır dizgilerdir (istemci bileşeni `@/i18n` almaz).
 */
export function RolEylemleri({ henuzAcik, rolEkle, oneriler }: { henuzAcik: string; rolEkle: string; oneriler: readonly string[] }) {
  const [ileti, setIleti] = useState('')
  return (
    <div data-rol-eylemleri="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
      <Button tur="cerceveli" onClick={() => setIleti(henuzAcik)}>
        {rolEkle}
      </Button>
      {oneriler.map((ad) => (
        <Button key={ad} tur="sade" onClick={() => setIleti(henuzAcik)}>
          {ad}
        </Button>
      ))}
      {ileti === '' ? null : (
        <p role="status" aria-live="polite" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {ileti}
        </p>
      )}
    </div>
  )
}
