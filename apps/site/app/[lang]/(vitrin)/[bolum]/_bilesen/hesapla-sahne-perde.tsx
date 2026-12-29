'use client'

import React from 'react'
import type { PerdeHata, PerdeSonuc } from '@/lib/hesaplayici/hesap'
import { Akis, C, Insan, Ok, T, doldur, kis, type SahneBicim } from './hesapla-sahne-ortak'

/**
 * Hesapla aracı: hava perdesi canlı kesiti (kapının önden görünüşü; ölçekli en ve boy, perde birimleri, zemine inen jet).
 * TSR-311 dilim 2a; şartname HS2-35…HS2-50. Kaynak: çizim `sahne.jsx` `PerdeSahne` (satır 97-112); gövde ve ölçek çizimle aynıdır.
 * Hesap yapmaz: `perde()` sonucu ve ilk önerinin birim sayısı props olarak gelir. Yazılar `metin` nesnesindedir.
 */
export interface PerdeSahneMetin {
  etiket: string
  /** "rüzgâr" */
  ruzgar: string
  /** "m/s çıkış" */
  cikisHiz: string
  /** "m/s zemin" */
  zeminHiz: string
  /** "≈ {n}" (hız değeri) */
  yaklasik: string
  /** "{en} m × {boy} m" */
  olcu: string
  /** "{en} m × {boy} m · {n} perde" */
  olcuAdet: string
}

export interface PerdeSahneProps {
  W: number
  H: number
  /** `perde()` sonucu; hata ise (ölçü yok) örnek kapı çizilir, jet ve hız yazısı çizilmez */
  P: PerdeSonuc | PerdeHata
  /** İlk öneri (kaç birim): yoksa tek birim çizilir, ölçü etiketinde adet yazılmaz */
  ilk: { n: number } | null
  /** Rüzgâr düzeyi: yok, hafif, orta, siddetli */
  ruzgar: string
  fmt: SahneBicim
  metin: PerdeSahneMetin
}

const RUZGAR_OK: Readonly<Record<string, number>> = { yok: 0, hafif: 1, orta: 2, siddetli: 3 }

export function PerdeSahne({ W, H, P, ilk, ruzgar, fmt, metin }: PerdeSahneProps) {
  const S = P.hata === undefined ? P : null
  const yer = H - 34, W0 = S ? S.girdi.W : 1.5, H0 = S ? S.girdi.H : 2.5
  const olc = Math.min((W - 150) / W0, (yer - 66) / H0, 118), w = W0 * olc, h = H0 * olc, x0 = (W - w) / 2, y0 = yer - h
  const nn = ilk ? ilk.n : 1, v = S ? S.cikisHiz : 0
  const jet = Math.max(5, Math.round(w / 17)), ruz = RUZGAR_OK[ruzgar] ?? 0, us = Math.max(26, olc * 0.19)
  return (
    <>
      <rect x="0" y={yer} width={W} height={H - yer} fill={C.koyu} />
      <rect x={x0} y={y0} width={w} height={h} fill={C.oda} />
      <path d={`M${x0} ${yer}V${y0}H${x0 + w}V${yer}`} fill="none" stroke={C.yazi} strokeWidth="3" />
      <line x1="0" x2={W} y1={yer} y2={yer} stroke={C.soluk} strokeWidth="1.5" />
      <Insan x={x0 + w * 0.5} y={yer - 1} s={olc} />
      {S ? Array.from({ length: jet }, (_, i) => {
        const x = x0 + w * (i + 0.5) / jet
        return <Akis key={i} d={`M${x} ${y0 + 2}V${yer - 5}`} sure={kis(3.6 / v, 0.18, 1.6) * (0.92 + (i % 3) * 0.08)} kalin={3} ara="7 12" />
      }) : null}
      {Array.from({ length: nn }, (_, i) => (
        <g key={i}>
          <rect x={x0 + w * i / nn + 1.5} y={y0 - us} width={w / nn - 3} height={us - 1} rx="6" fill={C.kart} />
          <line x1={x0 + w * i / nn + 10} x2={x0 + w * (i + 1) / nn - 10} y1={y0 - 7} y2={y0 - 7} stroke={C.nokta} strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}
      {Array.from({ length: ruz }, (_, i) => (
        <g key={i}>
          <path d={`M${8 + i * 6} ${y0 + h * (0.35 + i * 0.16)}H${x0 - 22}`} stroke={C.soluk} strokeWidth="2.2" strokeLinecap="round" />
          <Ok x={x0 - 18} y={y0 + h * (0.35 + i * 0.16)} renk={C.soluk} />
        </g>
      ))}
      {ruz ? <T x={8} y={y0 + h * 0.35 - 12} soluk>{metin.ruzgar}</T> : null}
      {S ? (
        <>
          <T x={x0 + w + 12} y={y0 + 14} kalin>{doldur(metin.yaklasik, { n: fmt(S.cikisHiz, 1) })}</T>
          <T x={x0 + w + 12} y={y0 + 31} soluk>{metin.cikisHiz}</T>
          <T x={x0 + w + 12} y={yer - 24} kalin>{doldur(metin.yaklasik, { n: fmt(S.zeminHiz, 2) })}</T>
          <T x={x0 + w + 12} y={yer - 7} soluk>{metin.zeminHiz}</T>
        </>
      ) : null}
      <T x={x0 + w / 2} y={yer + 22} orta kalin>{doldur(ilk ? metin.olcuAdet : metin.olcu, { en: fmt(W0, 1), boy: fmt(H0, 1), n: nn })}</T>
    </>
  )
}
