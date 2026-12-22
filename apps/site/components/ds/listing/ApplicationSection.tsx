'use client'

import React from 'react'
import { SectionHeading } from '../content/SectionHeading'
import { SeriesCard, type SeriesCardSeri } from './SeriesCard'

/* ApplicationSection — uygulama alanı sayfasında bir ihtiyaç bölümü (iş emri #6 madde 2 · kaynak DESIGN-MENU Konut Listesi Taslak.dc.html 2a).
 * Başlık (Schibsted 700 24, mobil 20) + yanında ilgili ürün türleri tek satır (13 text-body, " · " ile); altta 1 px hairline, 8 dolgu.
 * Altında seri kartları (SeriesCard) ızgarası: masaüstü 4 sütun, mobil 2 sütun; gap 12. Serisi olmayan bölüm çizilmez (K7). */
export interface ApplicationSectionProps {
  /** Kapaktaki "↓" çiplerinin hedefi. */
  id?: string
  baslik: string
  /** İlgili ürün türlerinin adları (veriden). */
  turler?: string[]
  /** SeriesCard verisi (+ href: ailenin kendi sayfası). */
  seriler: Array<SeriesCardSeri & { href?: string }>
  mobil?: boolean
  /** Sayfanın ilk görünen başlığı bu bölümse başlık etiketi h1 olur (görünüş değişmez). */
  h1?: boolean
  /** Arayüz sözcükleri. */
  metin?: Record<string, string | null>
  onSeri?: (seri: SeriesCardSeri) => void
  /** Büyük harfe dönüşen öğelerin dili (lang): 'TR' → tr (İ), 'EN' → en (I). Varsayılan 'TR'. */
  dil?: 'TR' | 'EN'
  style?: React.CSSProperties
}

export function ApplicationSection({ id, baslik, turler = [], seriler = [], mobil = false, h1 = false, metin, dil = 'TR', onSeri, style }: ApplicationSectionProps) {
  const S = (seriler || []).filter(Boolean)
  if (!S.length) return null
  return (
    <section id={id} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', minWidth: 0, scrollMarginTop: 'var(--capa-pay)', ...style }}>
      <SectionHeading baslik={baslik} mobil={mobil} h1={h1} alt={turler.length ? turler.filter(Boolean).join(' · ') : undefined} style={{ paddingBottom: 'var(--bosluk-8)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }} />
      <div style={{ display: 'grid', gridTemplateColumns: mobil ? 'repeat(2,minmax(0,1fr))' : 'repeat(4,minmax(0,1fr))', gap: 'var(--bosluk-12)' }}>
        {S.map((s) => <SeriesCard key={s.slug || s.ad} seri={s} mobil={mobil} metin={metin} dil={dil} href={s.href} onAc={onSeri ? () => onSeri(s) : undefined} />)}
      </div>
    </section>
  )
}
