'use client'

import { useState } from 'react'
import { Button } from '@/components/ds/button/Button'

/**
 * "Talep ekle" ana düğmesi (STS-128; ortak liste sayfası kalıbının ana düğmesi, `ListeSuzgecSatiri` `eylem` yuvasıyla AYNI davranış): dolu kiremit, etkin görünür;
 * elle talep ekleme kabuğu bağlanana dek basılınca "Henüz açık değil" iletisini verir ve hiçbir veri yazmaz. Talepler listesinde süzgeç sekmesi olmadığı
 * için (durum süzgeci sol sütundadır) kalıbın süzgeç satırı yoktur; düğme sayfa başlığının altında sağa yaslı kendi satırında durur.
 * Metinler çağıranın sözlükten verdiği hazır dizgilerdir (istemci bileşeni `@/i18n` almaz).
 */
export function TalepEkleDugmesi({ ad, henuzAcik }: { ad: string; henuzAcik: string }) {
  const [ileti, setIleti] = useState('')
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 'var(--bosluk-12)' }}>
      {ileti === '' ? null : (
        <p role="status" aria-live="polite" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {ileti}
        </p>
      )}
      <Button tur="ana" onClick={() => setIleti(henuzAcik)}>
        {ad}
      </Button>
    </div>
  )
}
