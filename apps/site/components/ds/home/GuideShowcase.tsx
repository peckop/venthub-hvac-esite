'use client'

import React from 'react'
import { ScrollArrows } from '../navigation/ScrollArrows'
import { Card } from '../surface/Card'
import { GuideCard, type GuideCardProps } from './GuideCard'

/* GuideShowcase — ana sayfa rehber vitrini (dergi düzeni). Masaüstü: solda öne çıkan 'one', sağda öteki yazılar alt alta; mobil: öne çıkan + satırlar.
 * serit: aynı kartlar yana kayan şeritte. Bütün yazılar ve bağlantılar DOM'da (SEO). */
export interface GuideShowcaseRehber {
  id?: string
  tur?: string
  ad: string
  ozet?: string
  gorsel?: string | null
  /** Okura görünmez (site haritası kaynaktan alır). */
  tarih?: string
  href?: string
  onClick?: (e: React.MouseEvent) => void
}
export interface GuideShowcaseProps {
  rehberler: GuideShowcaseRehber[]
  serit?: boolean
  mobil?: boolean
  /** Sözlük: t.onceki, t.sonraki. */
  metin?: Record<string, string | null>
  dil?: 'TR' | 'EN'
  style?: React.CSSProperties
}

export function GuideShowcase({ rehberler = [], serit = false, mobil = false, metin, dil = 'TR', style }: GuideShowcaseProps) {
  const M = (k: string): string => { const s = metin && metin[k]; return s == null ? (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* sözlük yüklenirken boş */ : s }
  const sR = React.useRef<HTMLDivElement>(null)
  const [tas, setTas] = React.useState(false)
  React.useEffect(() => {
    const el = sR.current
    if (!serit || !el) return
    const olc = () => setTas(el.scrollWidth > el.clientWidth + 4)
    olc()
    window.addEventListener('resize', olc)
    return () => window.removeEventListener('resize', olc)
  }, [serit, rehberler.length, mobil])
  const [bas, ...kalan] = rehberler
  if (!bas) return null
  const kart = (y: GuideShowcaseRehber, bicim: NonNullable<GuideCardProps['bicim']>, ek?: Partial<GuideCardProps>) => (
    <GuideCard key={(y.id || y.ad) + bicim} bicim={bicim} tur={y.tur} ad={y.ad} ozet={y.ozet} gorsel={y.gorsel} href={y.href} onClick={y.onClick} dil={dil} {...ek} />
  )
  const kok: React.CSSProperties = { fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minWidth: 0, ...style }
  if (serit) {
    const kay = (d: 1 | -1) => {
      const el = sR.current
      if (!el) return
      const az = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      el.scrollBy?.({ left: d * el.clientWidth * 0.8, behavior: az ? 'auto' : 'smooth' })
    }
    return (
      <div style={{ ...kok, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
        {!mobil && tas ? <div style={{ display: 'flex', justifyContent: 'flex-end' }}><ScrollArrows onOnceki={() => kay(-1)} onSonraki={() => kay(1)} oncekiEtiket={M('t.onceki')} sonrakiEtiket={M('t.sonraki')} /></div> : null}
        <div ref={sR} style={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: mobil ? '84%' : 'calc((100% - var(--bosluk-16)) / 2.25)', gap: mobil ? 'var(--bosluk-12)' : 'var(--bosluk-16)', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', overscrollBehaviorX: 'contain', margin: mobil ? '0 calc(-1 * var(--space-page-mobile))' : 0, padding: mobil ? '0 var(--space-page-mobile)' : 0, scrollPaddingInline: mobil ? 'var(--space-page-mobile)' : 0 }}>
          {rehberler.map((y) => <div key={y.id || y.ad} style={{ scrollSnapAlign: 'start', minWidth: 0, display: 'flex' }}>{kart(y, 'one', { style: { width: '100%' } })}</div>)}
        </div>
      </div>
    )
  }
  if (mobil) {
    return (
      <div style={{ ...kok, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
        {kart(bas, 'one')}
        {kalan.length ? <Card dolgu="0" style={{ gap: 0 }}>{kalan.map((y, i) => kart(y, 'satir', { ayrac: i > 0 }))}</Card> : null}
      </div>
    )
  }
  return (
    <div style={{ ...kok, display: 'grid', gridTemplateColumns: kalan.length ? 'minmax(0,1fr) minmax(0,1fr)' : 'minmax(0,1fr)', gap: 'var(--bosluk-16)', alignItems: 'stretch' }}>
      {kart(bas, 'one')}
      {kalan.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>{kalan.map((y) => kart(y, 'kart', { style: { flex: '1 1 0', alignItems: 'center' } }))}</div> : null}
    </div>
  )
}
