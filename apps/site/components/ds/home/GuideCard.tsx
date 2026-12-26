'use client'

import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import { MedyaImg } from '../photo/MedyaImg'
import { PhotoStage } from '../photo/PhotoStage'
import { OlcuBaglam } from '../shell/KiyasBaglam'
import { Card } from '../surface/Card'
import { kartOznitelikleri } from './kartBaglanti'

/* GuideCard — Bilgi Merkezi yazı kartı: küçük görsel · konu · başlık · özet · okuma süresi. Görselsiz kartta görsel alanı çizilmez.
 * bicim: kart (varsayılan) · one (üstte görsel) · satir (kartsız liste satırı) · kapak (dik belge kapağı + yazılı eylem). Yazı tarihi okura görünmez. */
export interface GuideCardProps {
  bicim?: 'kart' | 'one' | 'satir' | 'kapak'
  /** satir: üstte ince ayraç çizgisi. */
  ayrac?: boolean
  tur?: string
  ad: string
  ozet?: string
  gorsel?: string | null
  /** Okuma süresi ("6 dk okuma"). */
  okuma?: string
  /** satir · kapak: yazılı eylem ("İndir · PDF · 2,4 MB"). */
  eylem?: string
  href?: string
  onClick?: (e: React.MouseEvent) => void
  dil?: 'TR' | 'EN'
  style?: React.CSSProperties
}

const KIRP = (n: number): React.CSSProperties => ({ display: '-webkit-box', WebkitLineClamp: n, WebkitBoxOrient: 'vertical', overflow: 'hidden' })
const ALT_STILI: React.CSSProperties = { marginTop: 'auto', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }

export function GuideCard({ bicim = 'kart', ayrac = false, tur, ad, ozet, gorsel, okuma, eylem, href, onClick, dil = 'TR', style }: GuideCardProps) {
  const MOB = React.useContext(OlcuBaglam)
  const foto = guvenliAdres(gorsel)
  const oz = kartOznitelikleri(href, onClick)
  const dy = MOB ? 'var(--bosluk-12)' : 'var(--bosluk-18)', dx = MOB ? 'var(--bosluk-14)' : 'var(--bosluk-20)'
  const ust = tur ? <span lang={dil.toLowerCase()} style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: 'var(--track-overline, 0.08em)', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{tur}</span> : null
  const alt = okuma ? <span style={ALT_STILI}>{okuma}</span> : null
  const kucukGorsel = (boy: string) => (foto ? (
    <span aria-hidden="true" style={{ width: boy, height: boy, borderRadius: 'var(--radius-kucuk)', background: 'var(--foto-sahne-zemin)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <MedyaImg src={foto} alt="" loading="lazy" decoding="async" style={{ maxWidth: '84%', maxHeight: '84%', objectFit: 'contain', mixBlendMode: 'multiply' }} />
    </span>
  ) : null)

  if (bicim === 'one') {
    return (
      <Card {...oz} dolgu="0" style={{ overflow: 'hidden', gap: 0, height: '100%', ...style }}>
        {foto ? <PhotoStage src={foto} alt="" boy="kart" yukseklik={MOB ? 120 : 140} zemin="beyaz" tembel style={{ flex: 'none', margin: 'var(--bosluk-8)', width: 'auto' }} /> : null}
        <span style={{ flex: '1 1 auto', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', padding: dy + ' ' + dx + ' ' + (MOB ? 'var(--bosluk-16)' : 'var(--bosluk-20)') }}>
          {ust}
          <span style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)', fontWeight: 700, lineHeight: 1.25, minHeight: '2.5em', textWrap: 'balance' }}>{ad}</span>
          {ozet ? <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))', ...KIRP(3) }}>{ozet}</span> : null}
          {alt}
        </span>
      </Card>
    )
  }
  if (bicim === 'kapak') {
    return (
      <Card {...oz} dolgu="0" style={{ overflow: 'hidden', gap: 0, height: '100%', ...style }}>
        <span aria-hidden="true" style={{ display: 'block', aspectRatio: '3 / 4', margin: 'var(--bosluk-8) var(--bosluk-8) 0', borderRadius: 'var(--radius-kucuk)', background: 'var(--foto-sahne-zemin)', overflow: 'hidden', border: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>{foto ? <MedyaImg src={foto} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', display: 'block' }} /> : null}</span>
        <span style={{ flex: '1 1 auto', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', padding: 'var(--bosluk-12) var(--bosluk-14) var(--bosluk-14)' }}>
          {ust}
          <span style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-body)', fontWeight: 700, lineHeight: 1.3, minHeight: '2.6em', ...KIRP(2) }}>{ad}</span>
          {okuma ? <span style={{ ...ALT_STILI, marginTop: 0 }}>{okuma}</span> : null}
          {eylem ? <span style={{ marginTop: 'auto', paddingTop: 'var(--bosluk-8)', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{eylem} <span aria-hidden="true">→</span></span> : null}
        </span>
      </Card>
    )
  }
  if (bicim === 'satir') {
    return (
      <a {...oz} style={{ display: 'grid', gridTemplateColumns: (foto ? 'var(--gorsel-56, 56px) ' : '') + 'minmax(0,1fr) auto', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-12) var(--bosluk-14)', borderTop: ayrac ? 'var(--cizgi-ince) solid hsl(var(--border-row))' : 0, color: 'hsl(var(--text-strong))', textDecoration: 'none', fontFamily: 'var(--font-sans)', ...style }}>
        {kucukGorsel('var(--gorsel-56, 56px)')}
        <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}>
          {ust}
          <span style={{ fontSize: 'var(--size-body)', fontWeight: 600, lineHeight: 1.3, ...KIRP(2) }}>{ad}</span>
          {alt}
        </span>
        {eylem ? <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', whiteSpace: 'nowrap' }}>{eylem}</span> : <span aria-hidden="true" style={{ color: 'hsl(var(--text-body))', fontSize: 'var(--size-h3)' }}>›</span>}
      </a>
    )
  }
  return (
    <Card {...oz} dolgu={dy + ' ' + dx} style={{ display: 'grid', gridTemplateColumns: foto ? 'var(--gorsel-72) minmax(0,1fr)' : 'minmax(0,1fr)', alignItems: 'start', gap: 'var(--bosluk-12)', height: '100%', ...style }}>
      {kucukGorsel('var(--gorsel-72)')}
      <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0 }}>
        {ust}
        <span style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-body)', fontWeight: 600, lineHeight: 1.3, ...KIRP(2) }}>{ad}</span>
        {ozet ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))', ...KIRP(2) }}>{ozet}</span> : null}
        {alt}
      </span>
    </Card>
  )
}
