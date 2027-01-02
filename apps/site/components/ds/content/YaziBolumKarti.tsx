'use client'

import React from 'react'
import { Button } from '../button/Button'
import { SectionHeading } from './SectionHeading'

/* YaziBolumKarti — Bilgi Merkezi yazısının bölüm özet kartı (TSR-169, BM-108…BM-111, BM-114, BM-191): üst kenarı 4 px kiremit (--vurgu-ust), sıra no, h3 bölüm adı, tek cümle özet, "Devamını oku →".
 * Bölümün TAM metni kartın içindeki `hidden` kapta sunucu HTML'inde durur (OPS hükmü 12: panel kapalıyken de bulunur, null dönülmez); kapıyı çağıran `children` ile doldurur.
 * Özet arama özetinden çıkarılır (`data-nosnippet`). Kart `scroll-margin-top: --capa-pay`; vurgulu ise kiremit halka (2,2 sn'yi çağıran yönetir). */
export interface YaziBolumKartiProps {
  id: string
  no: string
  ad: string
  ozet?: string
  devam: string
  onAc: () => void
  vurgu?: boolean
  mobil?: boolean
  /** Bölümün tam gövdesi (ArticleBody); gizli kapta durur. */
  children?: React.ReactNode
}

export function YaziBolumKarti({ id, no, ad, ozet, devam, onAc, vurgu = false, mobil = false, children }: YaziBolumKartiProps) {
  return (
    <article id={id} data-vh-vurgu={vurgu ? 'true' : 'false'} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-20)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderTop: 'var(--vurgu-ust)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', scrollMarginTop: 'var(--capa-pay)', transition: 'box-shadow .3s', boxShadow: vurgu ? '0 0 0 var(--cizgi-kalin) hsl(var(--action-terracotta))' : 'none' }}>
      <span style={{ fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--brand-cyan-ink))', fontVariantNumeric: 'tabular-nums' }}>{no}</span>
      <SectionHeading seviye={3} baslik={ad} mobil={mobil} />
      {ozet ? <p data-nosnippet="" style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{ozet}</p> : null}
      <Button tur="baglanti" onClick={onAc} style={{ marginTop: 'auto', alignSelf: 'flex-start' }}>{devam} →</Button>
      <div hidden data-vh-tam="" style={{ flexDirection: 'column', gap: 'var(--bosluk-14)', paddingTop: 'var(--bosluk-8)' }}>{children}</div>
    </article>
  )
}
