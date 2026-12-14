'use client'

import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import { Card } from '../surface/Card'
import { kartOznitelikleri, tarayiciyaBirak } from './kartBaglanti'

/* ApplicationTile — uygulama alanı kutusu: simge · ad → · alt satır · sayı. Kart yüzeyi Card'dan; simge yoksa kutu çizilmez, kart 2 px petrol üst kuralla başlar (§3).
 * Seçici (secili verilirse): ok çizilmez; mobilde sıkıştırılmış düğme (3 sütun ızgara). Adres varsa bağlantı (aria-current), yoksa düğme (aria-pressed). */
export interface ApplicationTileProps {
  ad: string
  alt?: string
  /** Alt satırın altında sayı ("16 seri · 128 model"). */
  sayi?: string
  ikon?: string | null
  href?: string
  onClick?: (e: React.MouseEvent) => void
  secili?: boolean
  mobil?: boolean
  style?: React.CSSProperties
}

export function ApplicationTile({ ad, alt, sayi, ikon, href, onClick, secili, mobil = false, style }: ApplicationTileProps) {
  const adres = guvenliAdres(href)
  const ikonAdres = guvenliAdres(ikon)
  const secici = secili != null
  if (mobil && secici) {
    const stil: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '5px', width: '100%', height: '100%', minHeight: '68px', padding: 'var(--bosluk-8) var(--bosluk-4)', boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-ince) solid ' + (secili ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))'), ...(ikonAdres ? null : { borderTop: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))' }), background: secili ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: secili ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', textDecoration: 'none', textAlign: 'center', font: 'inherit', fontFamily: 'var(--font-sans)', cursor: 'pointer', ...style }
    const icerik = (
      <>
        {ikonAdres ? <span aria-hidden="true" style={{ flex: 'none', width: '30px', height: '30px', borderRadius: 'var(--radius-kucuk)', background: secili ? 'hsl(var(--surface-card))' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><img src={ikonAdres} alt="" width={24} height={24} /></span> : null}
        <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, lineHeight: 1.2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', textWrap: 'pretty', overflowWrap: 'anywhere' }}>{ad}</span>
      </>
    )
    return adres
      ? <a href={adres} onClick={onClick ? (e) => { if (tarayiciyaBirak(e)) return; e.preventDefault(); onClick(e) } : undefined} aria-current={secili ? 'true' : undefined} data-etkin="secim" style={stil}>{icerik}</a>
      : <button type="button" onClick={onClick} aria-pressed={secili} data-etkin="secim" style={stil}>{icerik}</button>
  }
  const kutu = mobil ? 48 : 72, sim = mobil ? 36 : 48
  const durum = !secici ? null : adres ? { 'aria-current': secili ? 'true' as const : undefined } : { 'aria-pressed': secili }
  return (
    <Card {...kartOznitelikleri(href, onClick)} {...durum} dolgu={mobil ? '12px 14px 12px 12px' : '12px 16px 12px 12px'} style={{ display: 'grid', gridTemplateColumns: ikonAdres ? kutu + 'px minmax(0,1fr)' : 'minmax(0,1fr)', alignItems: 'center', ...(ikonAdres ? null : { borderTop: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))' }), gap: mobil ? '12px' : '14px', height: '100%', minHeight: mobil ? '72px' : '96px', ...(secili ? { outline: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))', outlineOffset: 'calc(-1 * var(--bosluk-2))' } : null), ...style }}>
      {ikonAdres ? <span style={{ width: kutu + 'px', height: kutu + 'px', borderRadius: 'var(--radius-kucuk)', background: 'var(--foto-sahne-zemin)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><img src={ikonAdres} alt="" width={sim} height={sim} /></span> : null}
      <span style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
        <span style={{ fontSize: mobil ? 'var(--size-body-small)' : 'var(--size-body)', fontWeight: 600, lineHeight: 1.3, textWrap: 'pretty' }}>{ad}{secici ? null : <span aria-hidden="true"> →</span>}</span>
        {alt ? <span style={{ fontSize: 'var(--size-overline)', lineHeight: 1.4, color: 'hsl(var(--text-body))', textWrap: 'pretty', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{alt}</span> : null}
        {sayi ? <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{sayi}</span> : null}
      </span>
    </Card>
  )
}
