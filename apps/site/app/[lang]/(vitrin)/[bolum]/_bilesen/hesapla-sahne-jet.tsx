'use client'

import React from 'react'
import type { JetHata, JetSonuc } from '@/lib/hesaplayici/hesap'
import { Akis, C, Ok, T, doldur, kis, type SahneBicim } from './hesapla-sahne-ortak'

/**
 * Hesapla aracı: jet fan canlı kesiti (plan, üstten görünüş). Birim sayısı ve sıraları hesaptan gelir.
 * TSR-311 dilim 2a; şartname HS2-35…HS2-50. Kaynak: çizim `sahne.jsx` `JetSahne` (satır 114-130); gövde ve ölçek çizimle aynıdır.
 * Hesap yapmaz: `jet()` sonucu ve ilk önerinin sayısı (yan aralık varsa) props olarak gelir. Yazılar `metin` nesnesindedir.
 */
export interface JetSahneMetin {
  etiket: string
  /** "temiz hava" */
  temizHava: string
  /** "çıkış" (tünel) */
  cikis: string
  /** "egzoz" (otopark) */
  egzoz: string
  /** "{boy} m × {en} m" */
  olcu: string
  /** "{boy} m × {en} m · {n} jet fan" */
  olcuAdet: string
}

export interface JetSahneProps {
  W: number
  H: number
  /** `jet()` sonucu; hata ise örnek plan çizilir, fan çizilmez */
  J: JetSonuc | JetHata
  /** İlk öneri: toplam adet ve (otoparkta) yan aralık; yoksa fan çizilmez */
  ilk: { n: number; aralik?: { yan: number } | null } | null
  fmt: SahneBicim
  metin: JetSahneMetin
}

export function JetSahne({ W, H, J, ilk, fmt, metin }: JetSahneProps) {
  const S = J.hata === undefined ? J : null
  const L = S ? S.girdi.L : 50, B = S ? S.girdi.W : 20, tun = S ? S.girdi.tip === 'tunel' : false
  const gw = W - 56, oran = kis(gw * B / L, 96, H - 118), x0 = 28, y0 = (H - 26 - oran) / 2, w = gw, h = oran
  let k = 1, m = 1
  if (ilk) {
    if (tun || !ilk.aralik) { k = 1; m = ilk.n }
    else { k = Math.max(1, Math.ceil(B / ilk.aralik.yan - 1e-9)); m = Math.max(1, Math.ceil(ilk.n / k)) }
  }
  const cizM = Math.min(m, 14), cizK = Math.min(k, 6), sure = 0.8
  const slot = Math.max(8, Math.round(w / 26)), ps = Math.min(24, h * 0.2)
  return (
    <>
      <rect x={x0} y={y0} width={w} height={h} rx="4" fill={C.oda} stroke={C.yazi} strokeWidth="2.5" />
      {tun ? (
        <>
          <line x1={x0} x2={x0 + w} y1={y0 + h / 2} y2={y0 + h / 2} stroke={C.soluk} strokeWidth="2" strokeDasharray="16 14" />
          <line x1={x0} x2={x0} y1={y0 + 3} y2={y0 + h - 3} stroke={C.oda} strokeWidth="5" />
          <line x1={x0 + w} x2={x0 + w} y1={y0 + 3} y2={y0 + h - 3} stroke={C.oda} strokeWidth="5" />
        </>
      ) : Array.from({ length: slot + 1 }, (_, i) => {
        const x = x0 + w * i / slot
        return (
          <g key={i} stroke={C.soluk} strokeWidth="1.3">
            <line x1={x} x2={x} y1={y0} y2={y0 + ps} />
            <line x1={x} x2={x} y1={y0 + h - ps} y2={y0 + h} />
          </g>
        )
      })}
      {Array.from({ length: cizK * cizM }, (_, i) => {
        const a = i % cizM, b = Math.floor(i / cizM), cw = w / cizM, x = x0 + cw * (a + 0.2), y = y0 + h * (b + 0.5) / cizK + (tun ? -h * 0.25 : 0)
        if (!ilk || (i >= ilk.n && ilk.n < cizK * cizM)) return null
        return (
          <g key={i}>
            <path d={`M${x + 12} ${y}L${x + cw * 0.72} ${y - Math.min(16, h * 0.13)}V${y + Math.min(16, h * 0.13)}Z`} fill={C.hava} opacity="0.35" />
            <Akis d={`M${x + 14} ${y}H${x + cw * 0.72}`} sure={sure} />
            <rect x={x - 12} y={y - 7} width="24" height="14" rx="7" fill={C.kart} stroke={C.nokta} strokeWidth="2" />
          </g>
        )
      })}
      <Ok x={x0 - 6} y={y0 + h / 2} b={9} />
      <Ok x={x0 + w + 16} y={y0 + h / 2} b={9} />
      <T x={x0} y={y0 - 12} soluk>{metin.temizHava}</T>
      <T x={x0 + w} y={y0 - 12} son soluk>{tun ? metin.cikis : metin.egzoz}</T>
      <T x={x0 + w / 2} y={y0 + h + 24} orta kalin>{doldur(ilk ? metin.olcuAdet : metin.olcu, { boy: fmt(L), en: fmt(B), n: ilk ? ilk.n : 0 })}</T>
    </>
  )
}
