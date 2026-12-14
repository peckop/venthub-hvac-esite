'use client'

import React from 'react'
import { SectionHeading } from '../content/SectionHeading'
import { ScrollArrows } from '../navigation/ScrollArrows'
import { Chip } from '../surface/Chip'
import { guvenliAdres } from './guvenliAdres'

/* Seçim paneli · SelectionPanel — seçici karonun/kartın altında açılan tonlu panel: alt başlık (h3) · ek (n model) · "Tümü →" · isteğe bağlı oklar; içerik çağırandan (kart şeridi).
 * Tek kaynak: ana sayfa Uygulama alanları ve ürün grubu Kart görünümü (Recep 10-27 · 10-28 D). "Tümü →" gerçek bağlantı (SEO).
 * koyu (Recep 10-30 · ana sayfa Amazon düzeni): petrol zemin, beyaz yazı; seçili karo (petrol) ile tek parça okunur. secenekler: başlığın altında alt seçim çipleri (alanın bölümleri). */
export interface SelectionPanelProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'style' | 'title' | 'children'> {
  /** Seçilen öğenin adı (h3). */
  baslik: React.ReactNode
  /** Başlığın yanında küçük bilgi ("43 model"). */
  ek?: React.ReactNode
  /** Sağda "Tümü →" (SectionHeading tumu kalıbı). */
  tumu?: { metin: string; onClick?: (e: React.MouseEvent) => void; href?: string; aria?: string }
  /** Şerit okları (masaüstü, şerit taşıyorsa). */
  oklar?: { onOnceki: () => void; onSonraki: () => void; oncekiEtiket?: string; sonrakiEtiket?: string }
  /** Alt seçim çipleri (ör. uygulama alanının bölümleri); 2+ öğede çizilir. */
  secenekler?: Array<{ ad: string; secili?: boolean; onClick?: () => void }>
  /** Koyu zemin (ana sayfa Amazon düzeni): petrol zemin, beyaz başlık; seçili petrol karoyla tek parça. */
  koyu?: boolean
  mobil?: boolean
  children?: React.ReactNode
  style?: React.CSSProperties
}

export function SelectionPanel({ baslik, ek, tumu, oklar, secenekler, koyu = false, mobil = false, children, style, ...rest }: SelectionPanelProps) {
  const zem: React.CSSProperties = koyu ? { background: 'hsl(var(--primary-navy))', border: 0, padding: mobil ? 'var(--bosluk-16) var(--bosluk-14)' : 'var(--bosluk-20) var(--bosluk-24) var(--bosluk-24)', gap: mobil ? 'var(--bosluk-12)' : 'var(--bosluk-14)' } : { background: 'hsl(var(--p2-tint))', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy) / 0.18)', padding: 'var(--bosluk-12)', gap: 'var(--bosluk-10)' }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, borderRadius: 'var(--radius-kart)', boxSizing: 'border-box', ...zem, ...style }} {...rest}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', flexWrap: 'wrap' }}>
        <SectionHeading seviye={3} baslik={baslik} ek={ek} tumu={tumu ? { ...tumu, href: guvenliAdres(tumu.href) } : undefined} koyu={koyu} mobil={mobil} style={{ flex: '1 1 auto', minWidth: 0 }} />
        {oklar ? <ScrollArrows onOnceki={oklar.onOnceki} onSonraki={oklar.onSonraki} oncekiEtiket={oklar.oncekiEtiket} sonrakiEtiket={oklar.sonrakiEtiket} /> : null}
      </div>
      {secenekler && secenekler.length > 1 ? <div role="group" style={{ display: 'flex', gap: 'var(--bosluk-8)', overflowX: 'auto', scrollbarWidth: 'none', margin: mobil ? '0 calc(-1 * var(--bosluk-14))' : 0, padding: mobil ? '0 var(--bosluk-14)' : 0 }}>{secenekler.map((s, i) => <Chip key={i} secili={!!s.secili} onClick={s.onClick} style={koyu ? { flex: 'none', background: s.secili ? 'hsl(var(--surface-card))' : 'hsl(var(--text-on-dark) / 0.12)', color: s.secili ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-on-dark))' } : { flex: 'none' }}>{s.ad}</Chip>)}</div> : null}
      {children}
    </div>
  )
}
