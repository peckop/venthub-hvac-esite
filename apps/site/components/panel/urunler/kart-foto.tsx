'use client'

import { useState } from 'react'

import { Button } from '@/components/ds/button'
import type { KartGorseli } from '@/lib/panel/urunler/kart-gorsel'

import type { UrunKartiMetni } from './kart-metin'

/**
 * Özet bandı fotoğraf önizlemesi (URN-404, UK-3; prototip PanelUrun.dc.html:18 `obFotoImg` / `obKucuk`): 4:3 ana görsel, birden çok görsel varsa
 * altında küçük görsel şeridi (ilk sekiz); küçüğe basınca ana görsel değişir. Görsel adresi `gorselAdresi` ile çözülmüş https adresidir (okuma katmanı).
 * Düz `<img>`: panelin Görseller ekranı da böyle çizer ve `next.config.ts`'te uzak görsel sunucusu (`remotePatterns`) tanımlı değildir; boyut
 * öznitelikleri (width/height) yerleşim kaymasını önler.
 */

const ANA_GENISLIK = 640
const ANA_YUKSEKLIK = 480
const KUCUK_BOYUT = 56

export function KartFoto({ gorseller, ad, dil, metin }: { gorseller: readonly KartGorseli[]; ad: string; dil: 'tr' | 'en'; metin: UrunKartiMetni }) {
  const [secili, setSecili] = useState(0)
  const aktif = gorseller[Math.min(secili, gorseller.length - 1)]
  if (aktif === undefined) return null
  const altMetin = (g: KartGorseli): string => ((dil === 'en' ? g.altEn : g.altTr) ?? g.altTr ?? g.altEn ?? ad)
  return (
    <div
      data-urun-foto=""
      style={{
        flex: '2 1 var(--kolon-kart)',
        minWidth: 0,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--bosluk-8)',
        padding: 'var(--bosluk-12)',
        background: 'hsl(var(--surface-card))',
        border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
        borderRadius: 'var(--radius-kart)',
      }}
    >
      {/* Yatay taşma kapısı (URN-404 fark 21): ızgara sütunu `minmax(0, 1fr)` ve görsel `minWidth: 0`; yoksa özgün genişlik (640) sütunu ve sayfayı genişletir (375 px'te belge 482). */}
      <div style={{ aspectRatio: '4 / 3', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', placeItems: 'center', overflow: 'hidden', minWidth: 0 }}>
        <img src={aktif.adres} alt={altMetin(aktif)} width={ANA_GENISLIK} height={ANA_YUKSEKLIK} data-foto-ana="" style={{ width: 'auto', height: 'auto', minWidth: 0, maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
      </div>
      {gorseller.length > 1 ? (
        <div data-foto-kucukler="" style={{ display: 'flex', gap: 'var(--bosluk-8)', overflowX: 'auto' }}>
          {gorseller.slice(0, 8).map((g, i) => (
            <Button key={`${i}-${g.adres}`} tur="sade" onClick={() => setSecili(i)} aria-label={(metin['pk.ob-foto-n'] ?? '').replace('{n}', String(i + 1))} aria-pressed={i === secili}>
              <img
                src={g.adres}
                alt=""
                width={KUCUK_BOYUT}
                height={KUCUK_BOYUT}
                data-secili={i === secili ? 'evet' : 'hayir'}
                style={{ display: 'block', width: 'var(--bosluk-56)', height: 'var(--bosluk-56)', objectFit: 'contain', outline: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', outlineOffset: 'var(--bosluk-2)', borderRadius: 'var(--radius-kucuk)' }}
              />
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
