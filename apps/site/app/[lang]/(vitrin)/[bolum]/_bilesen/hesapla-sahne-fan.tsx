'use client'

import React from 'react'
import type { HatSatiri } from '@/lib/hesaplayici/hesap'
import { kanalMi, n, sy, type Ihtiyac, type HatSonucu, type HatSatirSonucu } from '@/lib/hesaplayici/fan-secim'
import type { FanCikis } from '@/lib/hesaplayici/fan-tipler'
import { Akis, C, Esya, Insan, Ok, Pervane, T, doldur, kis, type SahneBicim } from './hesapla-sahne-ortak'

/**
 * Hesapla aracı: fan canlı kesiti (bina kesiti: oda, kanal, fan, dış cephe). TSR-311 dilim 2a; şartname HS2-35…HS2-50.
 * Kaynak: çizim `sahne.jsx` `FanSahne` ve `Cerceve` (satır 36-95); gövde, ölçek, `kis` ve akış süreleri çizimle aynıdır.
 * Hesap yapmaz: oda ölçüsü (`ihtiyac`) ve hat sonucu (`hatHesap`) props olarak gelir. Yazılar `metin` nesnesindedir.
 */

/** Fan sahnesi yazıları (sözlükten; `{ad}` yer tutucuları `doldur` ile). */
export interface FanSahneMetin {
  /** SVG erişilebilir adı */
  etiket: string
  menfez: string
  panjur: string
  fan: string
  catiFan: string
  /** "Fan duvarda · Ø{cap}" */
  fanDuvarda: string
  /** "ölçüyü girin" */
  olcuGirin: string
  /** "{ad} · saatte {debi} m³" (kaynaklı debi yöntemi) */
  kaynakEtiket: string
  /** "{a} m² · tavan {h} m" */
  olcuEtiket: string
  /** "↻ {n} dk’da bir" */
  dkdaBir: string
  /** "{n} dirsek" */
  dirsek: string
  /** "Ø{cap} · {boy} m" */
  kanalYuvarlak: string
  /** "{a}×{b} · {boy} m" */
  kanalDikdortgen: string
  /** "%{n}" */
  yuzde: string
  /** Değer yok işareti ("–") */
  yok: string
}

export interface FanSahneProps {
  /** Sahne genişliği ve yüksekliği, px (`Sahne` kabı verir) */
  W: number
  H: number
  /** Oda ve debi (`ihtiyac` sonucu) */
  I: Ihtiyac
  /** Hat satırları (kullanıcının sırasıyla) */
  hat: readonly HatSatiri[]
  /** `hatHesap` sonucu: satır payı ve hız */
  hs: HatSonucu
  cikis: FanCikis
  fmt: SahneBicim
  /** Dar ekran (telefon) */
  mob?: boolean
  /** Çatı fanı */
  cati?: boolean
  /** Parçanın yüzdesine Pa, kanalın üstüne hava hızı yazılır (masaüstü; telefonda bunlar şeridin alt satırındadır, TSR-325) */
  paHiz?: boolean
  /** Fana tıklanınca (model listesine git) */
  git: (hedef: string) => void
  metin: FanSahneMetin
}

interface Hucre { r?: HatSatiri; i?: number; kanal: boolean; boy: number; fan?: boolean; mx?: number; my?: number }
type Nokta = [number, number]

/** Bina kesiti: kanalla dışarı (menfez → kanal → fan → panjur) ya da duvardan dışarı. */
export function FanSahne({ W, H, I, hat, hs, cikis, fmt, mob, cati, paHiz, git, metin }: FanSahneProps) {
  const yer = H - 34, xF = W - (mob ? 46 : 58), tavan = cati ? 56 : 30
  const yz = (x: HatSatirSonucu | undefined): string => (I.HQ && x ? ' ' + doldur(metin.yuzde, { n: x.yuz }) + (paHiz ? ' · ' + fmt(x.pay * hs.P) + ' Pa' : '') : '')
  const A0 = I.kay ? 8 : I.a || 20, h0 = I.kay ? 2.5 : I.h || 2.7, duvar = cikis === 'duvar', M = I.M
  const maxW = (xF - 34) * (duvar ? 0.62 : mob ? 0.5 : hat.length > 4 ? 0.52 : 0.64), maxH = (yer - tavan) * (duvar ? 0.74 : 0.56), kok = Math.sqrt(A0)
  const olc = Math.min(maxW / kok, maxH / h0, 100), rw = kis(kok * olc, mob ? 104 : 150, maxW), rh = kis(h0 * olc, 62, maxH)
  const x0 = duvar ? xF - rw : 26, x1 = x0 + rw, yT = yer - rh, xF2 = xF + 8
  const v = Math.max(0.5, ...hs.satir.map((x) => x.hiz || 0)), sure = kis(1.9 / v, 0.16, 2.2), odaSure = kis(5 / ((I.HQ && I.V ? I.HQ / I.V : 4)), 0.5, 5)
  const etk: React.ReactNode[] = [], g: React.ReactNode[] = []
  /* oda içi akış */
  const top = hat.reduce((t, r) => t + (kanalMi(r) ? sy(r.dirsek) : 0), 0)
  const riser = !duvar && top >= 1, xs = duvar ? x1 : riser ? x0 + rw * 0.66 : x1, ys = riser ? yT : yT + Math.min(30, rh * 0.28)
  const odaAkis = [0.2, 0.5, 0.82].map((_k, i) => riser
    ? `M${x0 + 6} ${yer - 9 - i * 5}C${x0 + rw * (0.3 + 0.15 * i)} ${yer - 8 - rh * 0.1 * i} ${xs - (i - 1) * 16} ${yer - rh * 0.35} ${xs + (i - 1) * 6} ${yT + 12}`
    : `M${x0 + 6} ${yer - 9 - i * 5}C${x0 + rw * (0.4 + 0.1 * i)} ${yer - 8} ${x1 - 50} ${ys + (i - 0.5) * 16} ${x1 - 24} ${ys + (i - 1) * 6}`)
  const cerceve = { W, H, yer, xF, tavan, x0, x1, yT, rw, rh, I, fmt, M, olc, mob, odaAkis, odaSure, metin }
  if (!duvar) {
    const roof = !!cati || (top >= 2 && top % 2 === 0), jog = Math.max(0, Math.floor((top - (riser ? 1 : 0) - (roof ? 1 : 0)) / 2))
    const yD = riser ? kis((tavan + yT) / 2 + 6, 62, yT - 26) : ys, xA = riser ? xs : x1, xE = roof ? xF - 26 : xF
    const bas = hat.length > 0 && hat[0]?.tip === 'menfez', son = hat.length > 1 && hat[hat.length - 1]?.tip === 'panjur'
    const hucre: Hucre[] = []
    hat.forEach((r, i) => {
      if ((i === 0 && bas) || (i === hat.length - 1 && son)) return
      hucre.push({ r, i, kanal: kanalMi(r), boy: kanalMi(r) ? Math.max(1, sy(r.boy)) : 0 })
    })
    if (!cati) hucre.push({ fan: true, kanal: false, boy: 0 })
    const span = xE - xA - 16, sabit = Math.min(44, span / (hucre.length + 1)), nS = hucre.filter((c) => !c.kanal).length, nK = hucre.length - nS, bT = hucre.reduce((t, c) => t + c.boy, 0) || 1
    const esnek = Math.max(0, span - nS * sabit), enAz = Math.min(46, esnek / Math.max(1, nK)), kalan = esnek - enAz * nK
    let x = xA + 8, y = yD, yon = 1
    const dT = hucre.reduce((t, c) => t + (c.kanal && c.r ? sy(c.r.dirsek) : 0), 0) || 1
    let jK = Math.min(jog, 6)
    const pts: Nokta[] = riser ? [[xs, yT], [xs, yD]] : [[x1, ys]]
    const kalinlik = (r: HatSatiri): number => {
      const c = r.tip === 'yuvarlak' ? n(r.cap) : Math.sqrt((n(r.a) || 1) * (n(r.b) || 1) * 1.273)
      return kis(8 + (c || 100) / 26, 10, 26)
    }
    const ilkK = hucre.find((c) => c.kanal)
    const kal0 = ilkK?.r ? kalinlik(ilkK.r) : 14
    const tum: Nokta[] = pts.map((p): Nokta => [p[0], p[1]])
    const parca = (P: Nokta[], k: number) => (
      <g key={'p' + g.length}>
        <polyline points={P.map((p) => p.join(',')).join(' ')} fill="none" stroke={C.soluk} strokeWidth={k + 3} strokeLinejoin="round" />
        <polyline points={P.map((p) => p.join(',')).join(' ')} fill="none" stroke={C.koyu} strokeWidth={k} strokeLinejoin="round" />
      </g>
    )
    let cur: Nokta[] = pts.slice(), kalS = kal0
    const sonKanal = hucre.map((q) => q.kanal).lastIndexOf(true)
    hucre.forEach((c, ci) => {
      const w = c.kanal ? enAz + kalan * c.boy / bT : sabit
      if (c.kanal && c.r) {
        const kk = kalinlik(c.r), nj = ci === sonKanal ? jK : Math.min(jK, Math.round(jog * sy(c.r.dirsek) / dT))
        jK -= nj
        if (!cur.length) cur = [[x, y]]
        else cur.push([x, y])
        tum.push([x, y])
        for (let j = 1; j <= nj; j++) {
          const xj = x + w * j / (nj + 1)
          cur.push([xj, y]); tum.push([xj, y])
          y += yon * 24; yon = -yon
          cur.push([xj, y]); tum.push([xj, y])
        }
        cur.push([x + w, y]); tum.push([x + w, y])
        g.push(parca(cur, kk))
        cur = [[x + w, y]]
        kalS = kk
        const dr = sy(c.r.dirsek), boyM = sy(c.r.boy)
        const kanalAd = (c.r.tip === 'yuvarlak'
          ? doldur(metin.kanalYuvarlak, { cap: c.r.cap || metin.yok, boy: fmt(boyM, boyM % 1 ? 1 : 0) })
          : doldur(metin.kanalDikdortgen, { a: c.r.a || metin.yok, b: c.r.b || metin.yok, boy: fmt(boyM, boyM % 1 ? 1 : 0) }))
        if (w > 70) {
          etk.push(
            <g key={'e' + ci}>
              {paHiz && hs.satir[c.i ?? -1]?.hiz ? <T x={x + w / 2} y={Math.min(yD, y) - kk / 2 - 39} orta soluk>{fmt(hs.satir[c.i ?? -1]?.hiz ?? 0, 1) + ' m/s'}</T> : null}
              <T x={x + w / 2} y={Math.min(yD, y) - kk / 2 - 24} orta kalin>{kanalAd}</T>
              <T x={x + w / 2} y={Math.min(yD, y) - kk / 2 - 9} orta soluk>{(dr ? doldur(metin.dirsek, { n: dr }) : '') + (dr && I.HQ ? ' ·' : '') + yz(hs.satir[c.i ?? -1])}</T>
            </g>,
          )
        }
      } else {
        cur.push([x + w, y]); tum.push([x + w, y])
        g.push(parca(cur, kalS))
        cur = [[x + w, y]]
        const mx = x + w / 2
        if (c.fan) { c.mx = mx; c.my = y }
        else {
          g.push(
            <g key={'el' + ci}>
              <rect x={mx - 13} y={y - 17} width="26" height="34" rx="5" fill={C.petrol} stroke={C.soluk} strokeWidth="1.8" />
              {[-7, 0, 7].map((d) => <line key={d} x1={mx + d} x2={mx + d} y1={y - 11} y2={y + 11} stroke={C.soluk} strokeWidth="1.6" />)}
            </g>,
          )
          if (w > 34 && hucre.length < 6) etk.push(<g key={'ee' + ci}><T x={mx} y={y + 34} orta soluk>{yz(hs.satir[c.i ?? -1]).trim()}</T></g>)
        }
      }
      x += w
    })
    cur.push([xE, y]); tum.push([xE, y])
    const yU = 14
    if (roof) { const yS = cati ? tavan - 8 : yU + 10; cur.push([xE, yS]); tum.push([xE, yS]) }
    else { cur.push([xF2 + 2, y]); tum.push([xF2 + 2, y]) }
    g.push(parca(cur, kalS))
    const F: Hucre | undefined = cati ? undefined : hucre[hucre.length - 1]
    const d = 'M' + tum.map((p) => p.map((q) => q.toFixed(1)).join(' ')).join('L')
    const pan = son ? hs.satir[hat.length - 1] : undefined, men = bas ? hs.satir[0] : undefined
    return (
      <Cerceve {...cerceve}>
        {g}
        <Akis d={d} sure={sure} kalin={3} />
        {bas ? (
          <g>
            <rect x={xs - 17} y={riser ? yT - 3 : ys - 15} width={riser ? 34 : 6} height={riser ? 7 : 30} rx="2" fill={C.kart} />
            {!mob ? <T x={riser ? xs + 23 : x1 - 10} y={riser ? yT - 11 : ys + 28} son={!riser}>{metin.menfez + yz(men)}</T> : null}
          </g>
        ) : null}
        {F?.mx != null && F.my != null ? (
          <g onClick={() => git('model')} style={{ cursor: 'pointer' }}>
            <Pervane x={F.mx} y={F.my} sure={kis(sure * 1.6, 0.5, 2.5)} r={kis(sabit * 0.4, 12, 17)} />
            <T x={F.mx} y={F.my + 40} orta kalin>{metin.fan}</T>
          </g>
        ) : null}
        {cati ? (
          <g onClick={() => git('model')} style={{ cursor: 'pointer' }}>
            <path d={`M${xE - 24} ${tavan}V${tavan - 6}H${xE + 24}V${tavan}Z`} fill={C.soluk} />
            <Pervane x={xE} y={tavan - 24} sure={kis(sure * 1.6, 0.5, 2.5)} r={14} />
            <Ok x={xE - 34} y={tavan - 24} yon={180} />
            <Ok x={xE + 34} y={tavan - 24} />
            <T x={xE - 46} y={tavan - 20} son kalin>{metin.catiFan}</T>
            {pan && !mob ? <T x={xE - 24} y={tavan + 24} son>{metin.panjur + yz(pan)}</T> : null}
          </g>
        ) : roof ? (
          <g>
            <path d={`M${xE - 17} ${yU + 6}H${xE + 17}L${xE + 9} ${yU - 3}H${xE - 9}Z`} fill={C.kart} />
            <Ok x={xE - 24} y={yU + 2} yon={205} />
            <Ok x={xE + 26} y={yU + 2} yon={-25} />
            {pan && !mob ? <T x={xE - 24} y={tavan + 24} son>{metin.panjur + yz(pan)}</T> : null}
          </g>
        ) : (
          <g>
            {son ? <g>{[-12, -4, 4, 12].map((k) => <line key={k} x1={xF2 - 1} x2={xF2 + 7} y1={y + k - 2} y2={y + k + 3} stroke={C.kart} strokeWidth="3" strokeLinecap="round" />)}</g> : null}
            <Ok x={xF2 + 21} y={y - 7} />
            <Ok x={xF2 + 28} y={y + 5} />
            {pan && !mob ? <T x={xF - 8} y={y + 40} son>{metin.panjur + yz(pan)}</T> : null}
          </g>
        )}
        {etk}
      </Cerceve>
    )
  }
  const r = hat[0], yy = ys + 4
  return (
    <Cerceve {...cerceve} duvar>
      <rect x={xF - 6} y={yy - 14} width="16" height="28" fill={C.koyu} stroke={C.soluk} strokeWidth="1.5" />
      <Akis d={`M${xF - 20} ${yy}H${W - 6}`} sure={sure} kalin={3} />
      <g onClick={() => git('model')} style={{ cursor: 'pointer' }}><Pervane x={xF - 10} y={yy} sure={kis(sure * 1.6, 0.5, 2.5)} r={mob ? 14 : 18} /></g>
      <Ok x={xF + 26} y={yy - 7} />
      <Ok x={xF + 33} y={yy + 5} />
      <T x={x1 - 4} y={yT - 11} son kalin>{doldur(metin.fanDuvarda, { cap: r?.cap || metin.yok })}</T>
    </Cerceve>
  )
}

interface CerceveProps {
  W: number; H: number; yer: number; xF: number; tavan: number; x0: number; x1: number; yT: number; rw: number; rh: number
  I: Ihtiyac; fmt: SahneBicim; M: Ihtiyac['M']; olc: number; mob: boolean | undefined; odaAkis: string[]; odaSure: number
  duvar?: boolean; metin: FanSahneMetin; children?: React.ReactNode
}

/** Bina kesitinin çerçevesi: zemin, dış cephe, oda, eşya, insan, oda içi akış, alt etiket, hava değişimi çipi. */
function Cerceve({ W, H, yer, xF, tavan, x0, x1, yT, rw, rh, I, fmt, M, olc, mob, odaAkis, odaSure, duvar, metin, children }: CerceveProps) {
  const bx = 14, dk = I.kay || !I.V ? null : I.d ? 60 / I.d : null
  const etiket = I.kay
    ? doldur(metin.kaynakEtiket, { ad: M.ad, debi: fmt(I.Qh) })
    : !I.a || !I.h
      ? metin.olcuGirin
      : doldur(metin.olcuEtiket, { a: fmt(I.a, I.a % 1 ? 1 : 0), h: fmt(I.h, 1) })
  return (
    <>
      <rect x="0" y={yer} width={W} height={H - yer} fill={C.koyu} />
      <line x1="0" x2={W} y1={yer} y2={yer} stroke={C.soluk} strokeWidth="1.5" />
      {duvar
        ? <path d={`M${xF + 5} ${yer}V${tavan}H${bx}`} fill="none" stroke={C.soluk} strokeWidth="2.5" strokeLinejoin="round" />
        : <path d={`M${bx} ${yer}V${tavan}H${xF + 5}V${yer}`} fill="none" stroke={C.soluk} strokeWidth="2.5" strokeLinejoin="round" />}
      <rect x={x0} y={yT} width={rw} height={rh} fill={C.oda} stroke={C.yazi} strokeWidth="2" />
      <Esya tur={M.esya} x0={x0} x1={x1} y={yer - 1} h={rh} />
      <Insan x={x0 + rw * (duvar ? 0.6 : M.esya === 'oda' || M.esya === 'depo' || M.esya === 'mutfak' ? 0.86 : 0.7)} y={yer - 1} s={olc} />
      {odaAkis.map((d, i) => <Akis key={i} d={d} sure={odaSure} kalin={2.4} ara="1 13" />)}
      <Ok x={x0 + 4} y={yer - 14} />
      <line x1={x0} x2={x0} y1={yer - 26} y2={yer - 3} stroke={C.oda} strokeWidth="3" />
      <T x={Math.max(x0 + rw / 2, 12 + etiket.length * 3.4)} y={yer + 22} orta kalin>{etiket}</T>
      {dk ? (
        <g>
          <rect x={x0 + 8} y={yT + 8} width={mob ? 108 : 114} height="24" rx="12" fill={C.koyu} />
          <T x={x0 + (mob ? 62 : 65)} y={yT + 25} orta kalin>{doldur(metin.dkdaBir, { n: fmt(dk, dk < 10 && dk % 1 ? 1 : 0) })}</T>
        </g>
      ) : null}
      {children}
    </>
  )
}
