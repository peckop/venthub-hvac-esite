'use client'

import { type ReactNode, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { TextField } from '@/components/ds/form/TextField'
import { Chip } from '@/components/ds/surface/Chip'
import type { Dil } from '@/lib/dil'
import { type SabitSayfa, sayfalariSuz } from '@/lib/panel/sayfalar/suzgec'

/**
 * Panel › Sayfalar liste kipi (TSR-261; şartname SY-2, SY-3). Arama kutusu satırları süzer (istemci, 13 sabit satır); "Yeni sayfa" ve satır düzenleme
 * açık olmadığı için devre dışıdır ve nedenini başlıkta söyler. Satırlar kayıtlı içerik DEĞİL, sitenin kodda tanımlı sayfalarıdır (yayında).
 */

export interface SayfaListesiMetni {
  ara: string
  yeni: string
  yayinda: string
  bos: string
  acikDegil: string
  baslik: string
}

export function SayfaListesi({ satirlar, dil, metin }: { satirlar: readonly SabitSayfa[]; dil: Dil; metin: SayfaListesiMetni }): ReactNode {
  const [sorgu, setSorgu] = useState('')
  const gorunen = sayfalariSuz(satirlar, sorgu, dil)
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 'var(--bosluk-12)' }}>
        <div style={{ flex: '1 1 16rem', minWidth: 0 }}>
          <TextField etiket={metin.ara} etiketGizli deger={sorgu} onDeger={setSorgu} yerTutucu={metin.ara} />
        </div>
        <Button tur="cerceveli" disabled aria-disabled="true" title={metin.acikDegil}>
          {metin.yeni}
        </Button>
      </div>
      {gorunen.length === 0 ? (
        <p>{metin.bos}</p>
      ) : (
        <ul aria-label={metin.baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none' }}>
          {gorunen.map((s) => (
            <li
              key={s.kod}
              data-sayfa={s.kod}
              style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }}
            >
              <strong style={{ flex: '1 1 12rem', minWidth: 0 }}>{s.ad}</strong>
              <Chip secili disabled title={metin.acikDegil}>
                {metin.yayinda}
              </Chip>
              {s.adres === '' ? <span>—</span> : <a href={s.adres}>{s.adres}</a>}
              <code>{s.kod}</code>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
