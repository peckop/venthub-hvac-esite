'use client'

import { type ReactNode, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { TextField } from '@/components/ds/form/TextField'
import { Chip } from '@/components/ds/surface/Chip'
import type { Dil } from '@/lib/dil'
import { type YaziGorunumu, yazilariSuz } from '@/lib/panel/yazilar/suzgec'

/**
 * Panel › Yazılar liste kipi (TSR-262; şartname YZ-2, YZ-3, YZ-16). Arama kutusu satırları süzer (istemci); "Yeni yazı" ve satır düzenleme açık
 * olmadığı için devre dışıdır ve nedenini başlıkta söyler. Satır: ad, durum rozeti, kod, konu, güncelleme tarihi, dil durumu.
 */

export interface YaziListesiMetni {
  ara: string
  yeni: string
  /** Arama sonuçsuz. */
  bos: string
  /** Hiç yazı okunamadı/yok (arama boşken). */
  hicYok: string
  acikDegil: string
  baslik: string
}

export function YaziListesi({ satirlar, dil, metin }: { satirlar: readonly YaziGorunumu[]; dil: Dil; metin: YaziListesiMetni }): ReactNode {
  const [sorgu, setSorgu] = useState('')
  const gorunen = yazilariSuz(satirlar, sorgu, dil)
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
        <p>{satirlar.length === 0 ? metin.hicYok : metin.bos}</p>
      ) : (
        <ul aria-label={metin.baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none' }}>
          {gorunen.map((y) => (
            <li
              key={y.id}
              data-yazi={y.kod}
              style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }}
            >
              <strong style={{ flex: '1 1 14rem', minWidth: 0 }}>{y.ad}</strong>
              <Chip secili={y.durum === 'yayinda'} disabled title={metin.acikDegil}>
                {y.durumAd}
              </Chip>
              {y.konuAd === '' ? null : <span>{y.konuAd}</span>}
              {y.tarihMetni === '' ? null : <span>{y.tarihMetni}</span>}
              <span data-dil-durumu={y.enEksik ? 'eksik' : 'tamam'}>{y.dilMetni}</span>
              <code>{y.kod}</code>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
