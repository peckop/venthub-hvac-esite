'use client'

import React from 'react'
import type { HatSatiri } from '@/lib/hesaplayici/hesap'
import { type Ihtiyac, type HatSonucu, type HatSatirSonucu } from '@/lib/hesaplayici/fan-secim'
import type { FanCikis, FanTipi } from '@/lib/hesaplayici/fan-tipler'
import { Akis, doldur, kis, type SahneBicim } from './hesapla-sahne-ortak'
import { DP, MUT, ON, Pervane3, SOL, SahneTanim, T, T_, cizici, type Cizici } from './hesapla-sahne-3b'
import { esyaCiz, type Esya } from './hesapla-sahne-esya'
import { hatPlani, type HatHucre, type HatPlani } from './hesapla-sahne-hat'
import { kameraSec, odaOlcusu, yaziGenisligi, type Nokta3 } from './hesapla-sahne-olcu'

/**
 * Hesapla aracı: fan canlı kesiti, derinlikli oda (3/4 perspektif, kutu oda: oda, tavan arası, kanal, fan, dış cephe). TSR-326; şartname HS2-35…HS2-50.
 * Görünüm kaynağı: NK cizim-3b (onaylı dördüncü tur). Hesap yapmaz: oda ölçüsü (`ihtiyac`) ve hat sonucu (`hatHesap`) props olarak gelir.
 * Girdi → çizim tablosu: docs/plans/hesapla-cizim-3b-girdi-tablosu-2026-12-30.md. Yazılar `metin` nesnesindedir.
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
  /** Çatı fanı (`fanTip` 'cati' ile aynı) */
  cati?: boolean
  /** Seçili modelin montaj tipi; yoksa ya da bilinmiyorsa kanal tipi çizilir */
  fanTip?: FanTipi | null
  /** Parçanın yüzdesine Pa, kanalın üstüne hava hızı yazılır (masaüstü; telefonda bunlar şeridin alt satırındadır, TSR-325) */
  paHiz?: boolean
  /** Fana tıklanınca (model listesine git) */
  git: (hedef: string) => void
  metin: FanSahneMetin
}

interface Etk { hx: number; hy: number; satir: Array<{ t: string; kalin?: boolean; soluk?: boolean }> }
type XZ = readonly [number, number]

const f1 = (v: number): string => (Math.round(v * 10) / 10).toString()
const say = (v: string | undefined): number => { const x = Number(v); return isFinite(x) && x > 0 ? x : 0 }

/** Çizim ölçüleri: oda sıkıştırması ve hat planı (testte doğrudan okunur). */
export function fanGeometri(girdi: { I: Ihtiyac; hat: readonly HatSatiri[]; cikis: FanCikis; fanTip?: FanTipi | null; cati?: boolean }) {
  const { I, hat, cikis, fanTip, cati } = girdi
  const A0 = I.kay ? 8 : I.a || 20, h0 = I.kay ? 2.5 : I.h || 2.7
  const oda = odaOlcusu(A0, h0)
  const tip: FanTipi | null = cati ? 'cati' : cikis === 'duvar' ? null : fanTip ?? null
  const plan = cikis === 'duvar' ? null : hatPlani({ hat, cikis, tip, a: oda.a, b: oda.b, h: oda.h })
  return { oda, tip, plan, h0 }
}

/** Kamerayı sığdırmak için görünür 3B noktalar (kabuk, ölçü çizgisi, dış çıkış). */
export function fanSinirNoktalari(oda: { a: number; b: number; h: number }, plan: HatPlani | null, duvar: boolean): Nokta3[] {
  const { a, b, h } = oda
  const zr = plan ? plan.zr : h + 0.3
  const p: Nokta3[] = [[-0.55, 0, 0], [a + 0.2, 0, -0.22], [-0.2, 0, zr], [a + 0.2, 0, zr], [-0.2, b + 0.2, zr], [a + 0.2, b + 0.2, zr], [0, b, 0], [a, b, 0]]
  if (plan) {
    p.push([plan.xE + 0.45, plan.yd, plan.z0])
    if (plan.roof) p.push([plan.xr, plan.yd, plan.zr + 0.95])
  }
  if (duvar) p.push([a + 1.7, b * 0.55, h * 0.62])
  return p
}

export function FanSahne(props: FanSahneProps) {
  const { W, H, mob, I, hat, hs, cikis, metin, git } = props
  /* Uç değer: 99.999 üstü sayı yazıda taşmasın (alan 1e9 gibi girdi); kullanıcı yazısı da kısalır */
  const fmt = (x: number | null | undefined, k?: number): string => (x != null && Number.isFinite(x) && Math.abs(x) > 99999 ? "> 99.999" : props.fmt(x, k))
  const kisa = (v: string | undefined): string | undefined => (v !== undefined && v.length > 8 ? v.slice(0, 8) + "…" : v)
  const duvar = cikis === 'duvar'
  const { oda, tip, plan, h0 } = fanGeometri({ I, hat, cikis, fanTip: props.fanTip, cati: props.cati })
  const m = mob ? 6 : 14, band = mob ? 0 : 54, alt = mob ? 18 : 24
  const { kamera } = kameraSec(fanSinirNoktalari(oda, plan, duvar), oda.a, oda.h, { kx0: m + (mob ? 14 : 20), kx1: W - m, ky0: m + band, ky1: H - m - alt })
  const c = cizici(kamera)
  const etk: Etk[] = []
  const yz = (x: HatSatirSonucu | undefined): string => (I.HQ && x ? ' ' + doldur(metin.yuzde, { n: x.yuz }) + (props.paHiz ? ' · ' + fmt(x.pay * hs.P) + ' Pa' : '') : '')
  const v = Math.max(0.5, ...hs.satir.map((x) => (Number.isFinite(x.hiz) ? x.hiz || 0 : 0)))
  const dur = !I.HQ
  const kanalSure = kis(1.2 / v, 0.12, 1.6), odaSure = kis(7 / (I.HQ && I.V ? I.HQ / I.V : 4), 0.6, 6), donSure = kis(260 / (I.HQ || 260), 0.35, 2.5)
  const { a, b, h } = oda
  const minPx = mob ? 18 : 26
  const yd = b * 0.55
  const kanalAd = (r: HatSatiri): string => {
    const boyM = say(r.boy)
    return r.tip === 'yuvarlak'
      ? doldur(metin.kanalYuvarlak, { cap: kisa(r.cap) || metin.yok, boy: fmt(boyM, boyM % 1 ? 1 : 0) })
      : doldur(metin.kanalDikdortgen, { a: kisa(r.a) || metin.yok, b: kisa(r.b) || metin.yok, boy: fmt(boyM, boyM % 1 ? 1 : 0) })
  }
  const zr = plan ? plan.zr : h + 0.3
  kabuk(c, a, b, h, zr, plan)
  esyaCiz(c, (I.M.esya ?? null) as Esya, oda, minPx)
  const hedef: Nokta3 = plan ? (plan.riser ? [plan.xm, yd, h - 0.1] : [a - 0.15, yd, plan.z0 - 0.1]) : [a - 0.2, yd, h * 0.62]
  odaAkisi(c, a, b, h, hedef, odaSure, dur, mob)
  c.poly([[0, 0, h], [a, 0, h], [a, b, h], [0, b, h]], ON + ' / .075)', ON + ' / .55)', 1.2)
  c.kesit(c.R3(0, a, h, h + 0.04, 0))
  let fanTik: React.ReactNode = null
  const hizAd = (hc: HatHucre): string => (props.paHiz && hc.i != null && hs.satir[hc.i]?.hiz ? ' · ' + fmt(hs.satir[hc.i]?.hiz ?? 0, 1) + ' m/s' : '')
  if (plan) {
    const kw = (kal: number): number => Math.max(kal * c.k(yd), mob ? 5 : 6)
    const men = plan.bas ? hs.satir[0] : undefined
    if (plan.riser) {
      if (plan.bas) {
        c.box(plan.xm - 0.3, yd - 0.3, h - 0.07, 0.6, 0.6, 0.07, SOL)
        for (let i = 0; i < 5; i++) c.ln3([plan.xm - 0.24 + i * 0.12, yd - 0.3, h - 0.035], [plan.xm - 0.24 + i * 0.12, yd - 0.3, h - 0.01], DP + ' / .6)', 1.2)
      } else c.poly(c.daire(plan.xm, yd, h, Math.max(0.1, plan.maxKal / 2), 'z'), DP + ' / .7)', MUT + ' / .9)', 1.2)
    } else if (plan.bas) c.box(a - 0.07, yd - 0.3, plan.z0 - 0.3, 0.07, 0.6, 0.6, SOL)
    else c.poly(c.daire(a, yd, plan.z0, Math.max(0.1, plan.maxKal / 2), 'x'), DP + ' / .7)', MUT + ' / .9)', 1.2)
    if (plan.bas && !mob) {
      const P = c.q(plan.riser ? plan.xm - 0.27 : a - 0.05, yd, plan.riser ? h : plan.z0)
      etk.push({ hx: P[0], hy: P[1], satir: [{ t: metin.menfez + yz(men), kalin: true }] })
    }
    if (!plan.roof) c.poly(c.daire(a, yd, plan.zSon, Math.max(0.12, plan.maxKal * 0.8), 'x'), DP + ' / .7)', MUT + ' / .6)', 1)
    const cizKanal = (yol: readonly XZ[], kal: number, gen: number, dik: boolean): void => {
      if (yol.length < 2) return
      if (dik) {
        for (let i = 1; i < yol.length; i++) {
          const p0 = yol[i - 1] as XZ, p1 = yol[i] as XZ
          if (Math.abs(p1[1] - p0[1]) < 1e-6) c.box(Math.min(p0[0], p1[0]), yd - gen / 2, p0[1] - kal / 2, Math.abs(p1[0] - p0[0]), gen, kal, T(1))
          else c.box(p0[0] - gen / 2, yd - gen / 2, Math.min(p0[1], p1[1]), gen, gen, Math.abs(p1[1] - p0[1]), T(1))
        }
        return
      }
      const d = 'M' + yol.map((p) => { const P = c.q(p[0], yd, p[1]); return f1(P[0]) + ' ' + f1(P[1]) }).join('L')
      const w = kw(kal)
      c.ek(
        <g fill="none" strokeLinejoin="round">
          <path d={d} stroke={DP + ')'} strokeWidth={f1(w + 3)} />
          <path d={d} stroke={T(1)} strokeWidth={f1(w)} />
          <path d={d} stroke={T(3)} strokeWidth={f1(w * 0.34)} transform={`translate(${f1(w * 0.27)} ${f1(w * 0.27)})`} opacity=".85" />
          <path d={d} stroke={SOL} strokeWidth={f1(w * 0.44)} transform={`translate(${f1(-w * 0.12)} ${f1(-w * 0.16)})`} opacity=".9" />
        </g>,
      )
    }
    const ilkK = plan.hucre.find((x) => x.kanal)
    const kal0 = ilkK?.kal ?? 0.2, gen0 = ilkK?.gen ?? 0.2, dik0 = ilkK?.dik ?? false
    cizKanal(plan.basYol, kal0, gen0, dik0)
    const sonK = [...plan.hucre].reverse().find((x) => x.kanal)
    plan.hucre.forEach((hc, ci) => {
      const zc = (hc.yol[0] as XZ)[1]
      if (hc.kanal) {
        cizKanal(hc.yol, hc.kal, hc.gen, hc.dik)
        if (plan.kesinti === ci) {
          const P = c.q((hc.x0 + hc.x1) / 2, yd, zc), w = kw(hc.kal)
          c.ek(<path d={`M${f1(P[0] - 3)} ${f1(P[1] - w * 0.75)}L${f1(P[0] + 3)} ${f1(P[1] - w * 0.1)}L${f1(P[0] - 3)} ${f1(P[1] + w * 0.1)}L${f1(P[0] + 3)} ${f1(P[1] + w * 0.75)}`} fill="none" stroke={DP + ')'} strokeWidth="2.2" strokeLinecap="round" />)
        }
        if (!mob && hc.r) {
          const P = c.q((hc.x0 + hc.x1) / 2, yd, Math.min(...hc.yol.map((p) => p[1])) + hc.kal / 2)
          const iki = (hc.dirsek ? doldur(metin.dirsek, { n: hc.dirsek }) : '') + (hc.dirsek && I.HQ ? ' ·' : '') + yz(hs.satir[hc.i ?? -1])
          etk.push({ hx: P[0], hy: P[1], satir: [{ t: kanalAd(hc.r) + hizAd(hc), kalin: true }, ...(iki.trim() ? [{ t: iki, soluk: true }] : [])] })
        }
      } else if (hc.fan) {
        const fl = Math.max(0.5, hc.x1 - hc.x0), mx = (hc.x0 + hc.x1) / 2
        const rf = kis((sonK?.kal ?? ilkK?.kal ?? 0.2) * 0.85, 0.17, 0.4), kf = c.k(yd)
        const rect = (x0: number, z0: number, x1: number, z1: number, fill: string, st: string, sw: number, rx: number): void => {
          const p = c.q(x0, yd, z1), r2 = c.q(x1, yd, z0)
          c.ek(<rect x={f1(p[0])} y={f1(p[1])} width={f1(r2[0] - p[0])} height={f1(r2[1] - p[1])} rx={f1(rx)} fill={fill} stroke={st} strokeWidth={sw} />)
        }
        const fx0 = mx - fl / 2 + 0.05, fx1 = mx + fl / 2 - 0.05
        rect(fx0 - 0.045, zc - rf - 0.05, fx0, zc + rf + 0.05, T(3), DP + ')', 1, 2)
        rect(fx1, zc - rf - 0.05, fx1 + 0.045, zc + rf + 0.05, T(3), DP + ')', 1, 2)
        rect(fx0, zc - rf, fx1, zc + rf, 'url(#ha-fan)', DP + ')', 1.2, rf * kf * 0.45)
        c.ln3([fx0 + 0.07, yd, zc + rf * 0.58], [fx1 - 0.07, yd, zc + rf * 0.58], 'hsl(var(--surface-card) / .7)', 1.3)
        c.box(mx - 0.1, yd - 0.09, zc + rf - 0.01, 0.2, 0.18, 0.1, T(2))
        const wz = rf * 0.62
        rect(mx - 0.15, zc - wz, mx + 0.15, zc + wz * 0.55, DP + ')', ON + ' / .8)', 1, 3)
        const P = c.q(mx, yd, zc + rf + 0.1)
        fanTik = (
          <g onClick={() => git('model')} style={{ cursor: 'pointer' }}>
            <rect x={f1(P[0] - 26)} y={f1(P[1] - 4)} width="52" height={f1(rf * kf * 2 + 20)} fill="transparent" />
            <Pervane3 c={c} x={mx} y={yd} z={zc - wz * 0.22} r={wz * 0.95 * kf} sx={0.5} sure={donSure} dur={dur} />
          </g>
        )
        if (!mob) etk.push({ hx: P[0], hy: P[1], satir: [{ t: metin.fan, kalin: true }] })
      } else {
        const P = c.q((hc.x0 + hc.x1) / 2, yd, zc)
        const ew = Math.max(0.3, hc.x1 - hc.x0 - 0.1), cx = (hc.x0 + hc.x1) / 2
        c.box(hc.x0 + 0.05, yd - 0.25, zc - 0.25, ew, 0.5, 0.5, T(2))
        for (const d of [-0.3, 0, 0.3]) c.ln3([cx + d * ew * 0.5, yd - 0.25, zc - 0.17], [cx + d * ew * 0.5, yd - 0.25, zc + 0.17], SOL, 1.4)
        const e = yz(hs.satir[hc.i ?? -1]).trim()
        if (!mob && e) etk.push({ hx: P[0], hy: P[1], satir: [{ t: e, soluk: true }] })
      }
    })
    cizKanal(plan.sonYol, sonK?.kal ?? kal0, sonK?.gen ?? gen0, sonK?.dik ?? dik0)
    const tum: XZ[] = [...plan.basYol, ...plan.hucre.flatMap((x) => x.yol), ...plan.sonYol]
    if (tum.length > 1) c.ek(<Akis d={'M' + tum.map((p) => { const P = c.q(p[0], yd, p[1]); return f1(P[0]) + ' ' + f1(P[1]) }).join('L')} sure={kanalSure} kalin={mob ? 2 : 2.6} renk={T(4)} ara="8 12" dur={dur} />)
    const pan = plan.son ? hs.satir[hat.length - 1] : undefined
    if (plan.roof) {
      const kc = Math.max(0.17, (sonK?.gen ?? 0.2) / 2)
      c.poly([[0, 0, zr], [a, 0, zr], [a, b, zr], [0, b, zr]], 'hsl(var(--pq-soluk) / .17)', 'hsl(var(--pq-soluk) / .6)', 1.2)
      c.poly(c.daire(plan.xr, yd, zr, kc, 'z'), SOL, DP + ')', 1.2)
      const pz0 = zr + 0.3, pz1 = pz0 + 0.3
      if (tip === 'cati') {
        c.box(plan.xr - 0.3, yd - 0.3, zr + 0.02, 0.6, 0.6, 0.28, T(2))
        c.box(plan.xr - 0.36, yd - 0.36, zr + 0.3, 0.72, 0.72, 0.07, SOL)
        c.poly(c.daire(plan.xr, yd - 0.31, zr + 0.17, 0.12, 'y'), DP + ' / .8)', SOL, 1)
        const P = c.q(plan.xr, yd - 0.31, zr + 0.17)
        fanTik = (
          <g onClick={() => git('model')} style={{ cursor: 'pointer' }}>
            <rect x={f1(P[0] - 22)} y={f1(P[1] - 30)} width="44" height="60" fill="transparent" />
            <Pervane3 c={c} x={plan.xr} y={yd - 0.31} z={zr + 0.17} r={0.12 * c.k(yd)} sx={1} sure={donSure} dur={dur} />
          </g>
        )
        const Q = c.q(plan.xr, yd, zr + 0.4)
        if (!mob) etk.push({ hx: Q[0], hy: Q[1], satir: [{ t: metin.catiFan, kalin: true }] })
        if (!mob && pan) { const R = c.q(plan.xr + 0.4, yd, zr + 0.1); etk.push({ hx: R[0], hy: R[1], satir: [{ t: metin.panjur + yz(pan), kalin: true }] }) }
        for (const yon of [-1, 1]) c.ln3([plan.xr + yon * 0.5, yd, zr + 0.5], [plan.xr + yon * 0.5, yd, zr + 0.9], ON + ' / .85)', 1.8)
      } else {
        c.box(plan.xr - 0.19, yd - 0.19, pz0, 0.38, 0.38, 0.3, T(2))
        for (let i = 1; i <= 4; i++) { const z = pz0 + (0.3 * i) / 5; c.ln3([plan.xr - 0.16, yd - 0.19, z - 0.03], [plan.xr + 0.16, yd - 0.19, z], SOL, 1.7) }
        c.poly([[plan.xr - 0.26, yd, pz1], [plan.xr + 0.26, yd, pz1], [plan.xr + 0.21, yd, pz1 + 0.09], [plan.xr - 0.21, yd, pz1 + 0.09]], SOL, DP + ')', 1.2)
        const Q = c.q(plan.xr, yd, pz1 + 0.09)
        if (!mob && pan) etk.push({ hx: Q[0], hy: Q[1], satir: [{ t: metin.panjur + yz(pan), kalin: true }] })
        ;[0, 1].forEach((i) => {
          const A = c.q(plan.xr + 0.23, yd, pz0 + 0.1 + i * 0.1), C = c.q(plan.xr + 0.5, yd, pz0 + 0.12 + i * 0.1), E = c.q(plan.xr + 0.75, yd, pz0 + 0.02 + i * 0.12)
          c.ek(<Akis d={`M${f1(A[0])} ${f1(A[1])}Q${f1(C[0])} ${f1(C[1])} ${f1(E[0])} ${f1(E[1])}`} sure={kanalSure * (1 + i * 0.12)} kalin={mob ? 1.4 : 1.8} renk={ON + ' / .85)'} ara="6 9" dur={dur} />)
        })
      }
    } else {
      const zx = plan.zSon, kc = Math.max(0.15, plan.maxKal * 0.9)
      if (tip === 'duvar') {
        c.poly(c.daire(plan.xE, yd, zx, kc, 'x'), T(3), SOL, 1.6)
        const P = c.q(plan.xE, yd, zx)
        fanTik = (
          <g onClick={() => git('model')} style={{ cursor: 'pointer' }}>
            <rect x={f1(P[0] - 22)} y={f1(P[1] - 22)} width="44" height="44" fill="transparent" />
            <Pervane3 c={c} x={plan.xE} y={yd} z={zx} r={kc * c.k(yd) * 0.85} sx={0.45} sure={donSure} dur={dur} />
          </g>
        )
        if (!mob) etk.push({ hx: P[0], hy: P[1], satir: [{ t: metin.fan, kalin: true }] })
      } else if (plan.son) {
        c.box(plan.xE, yd - kc, zx - kc, 0.08, kc * 2, kc * 2, SOL)
        for (const k of [-0.6, -0.2, 0.2, 0.6]) c.ln3([plan.xE + 0.08, yd - kc * 0.9, zx + kc * k], [plan.xE + 0.08, yd + kc * 0.9, zx + kc * k], DP + ' / .6)', 1.6)
      }
      if (!mob && pan && tip !== 'duvar') { const Q = c.q(plan.xE + 0.08, yd, zx + kc); etk.push({ hx: Q[0], hy: Q[1], satir: [{ t: metin.panjur + yz(pan), kalin: true }] }) }
      ;[0, 1].forEach((i) => {
        const A = c.q(plan.xE + 0.3, yd, zx - 0.1 + i * 0.2), E = c.q(plan.xE + 0.95, yd, zx - 0.1 + i * 0.2)
        c.ek(<Akis d={`M${f1(A[0])} ${f1(A[1])}L${f1(E[0])} ${f1(E[1])}`} sure={kanalSure * (1 + i * 0.12)} kalin={mob ? 1.4 : 1.8} renk={ON + ' / .85)'} ara="6 9" dur={dur} />)
      })
    }
  } else {
    const r0 = hat[0], zf = h * 0.62, kc = 0.34
    c.poly(c.daire(a, yd, zf, kc + 0.05, 'x'), DP + ' / .9)', MUT + ' / .8)', 1.4)
    c.box(a, yd - kc, zf - kc, 0.25, kc * 2, kc * 2, T(3))
    const P = c.q(a, yd, zf)
    fanTik = (
      <g onClick={() => git('model')} style={{ cursor: 'pointer' }}>
        <rect x={f1(P[0] - 24)} y={f1(P[1] - 24)} width="48" height="48" fill="transparent" />
        <Pervane3 c={c} x={a - 0.02} y={yd} z={zf} r={kc * c.k(yd) * 0.9} sx={0.45} sure={donSure} dur={dur} />
      </g>
    )
    ;[0, 1].forEach((i) => {
      const A = c.q(a + 0.3, yd, zf - 0.12 + i * 0.24), E = c.q(a + 1.5, yd, zf - 0.12 + i * 0.24)
      c.ek(<Akis d={`M${f1(A[0])} ${f1(A[1])}L${f1(E[0])} ${f1(E[1])}`} sure={kanalSure * (1 + i * 0.12)} kalin={mob ? 1.4 : 2} renk={ON + ' / .85)'} ara="6 9" dur={dur} />)
    })
    if (!mob) etk.push({ hx: P[0], hy: P[1], satir: [{ t: doldur(metin.fanDuvarda, { cap: kisa(r0?.cap) || metin.yok }), kalin: true }] })
  }
  const d0 = c.q(-0.55, 0, 0), d1 = c.q(-0.55, 0, h)
  const tavanYazi = fmt(h0, 1) + ' m', tw = yaziGenisligi(tavanYazi), mid = (d0[1] + d1[1]) / 2
  const dk0 = I.kay || !I.V ? null : I.d ? 60 / I.d : null
  const dk = dk0 !== null && Number.isFinite(dk0) && dk0 >= 0.1 ? dk0 : null
  const altEtiket = I.kay ? doldur(metin.kaynakEtiket, { ad: I.M.ad, debi: fmt(I.Qh) }) : !I.a || !I.h ? metin.olcuGirin : doldur(metin.olcuEtiket, { a: fmt(I.a, I.a % 1 ? 1 : 0), h: fmt(I.h, 1) })
  const dkYazi = dk ? doldur(metin.dkdaBir, { n: fmt(dk, dk < 10 && dk % 1 ? 1 : 0) }) : null
  const altP = c.q(a / 2, 0, -0.22)
  const dkP = c.q(0.15, b, h * 0.62)
  const bantlar = bantYerlesim(etk, W, m)
  const yazi = { fontSize: 'var(--size-caption)', paintOrder: 'stroke', stroke: DP + ')', strokeWidth: 3, strokeLinejoin: 'round' } as const
  return (
    <>
      <SahneTanim />
      {c.out}
      {fanTik}
      <g aria-hidden="true">
        <path d={`M${f1(d0[0])} ${f1(d0[1])}L${f1(d1[0])} ${f1(d1[1])}M${f1(d0[0] - 4)} ${f1(d0[1])}H${f1(d0[0] + 4)}M${f1(d1[0] - 4)} ${f1(d1[1])}H${f1(d1[0] + 4)}`} stroke={MUT + ' / .8)'} strokeWidth="1" fill="none" />
        <text transform={`translate(${f1(d0[0] - 6)} ${f1(mid + tw / 2)}) rotate(-90)`} x="0" y="0" style={{ ...yazi, fontWeight: 500, fill: MUT + ')' }}>{tavanYazi}</text>
      </g>
      {bantlar.map((l, i) => (
        <g key={i}>
          <path d={`M${f1(l.bx)} ${f1(l.ys - 2)}V${f1(l.ys)}H${f1(l.hx)}V${f1(l.hy)}`} fill="none" stroke={ON + ' / .7)'} strokeWidth="1" />
          <circle cx={f1(l.hx)} cy={f1(l.hy)} r="2.4" fill={ON + ' / .9)'} />
          {l.satir.map((s, j) => (
            <text key={j} x={f1(l.x0)} y={f1(l.y[j] ?? l.ys)} style={{ ...yazi, fontWeight: s.kalin ? 700 : 500, fill: s.soluk ? MUT + ')' : ON + ')' }}>{s.t}</text>
          ))}
        </g>
      ))}
      {mob ? (
        <g>
          <text x={dkYazi ? m : W / 2} y={H - m - 3} textAnchor={dkYazi ? 'start' : 'middle'} style={{ ...yazi, fontWeight: 700, fill: ON + ')' }}>{altEtiket}</text>
          {dkYazi ? <text x={W - m} y={H - m - 3} textAnchor="end" style={{ ...yazi, fontWeight: 700, fill: ON + ')' }}>{dkYazi}</text> : null}
        </g>
      ) : (
        <g>
          <text x={f1(Math.max(altP[0], 12 + altEtiket.length * 3.4))} y={f1(altP[1] + 22)} textAnchor="middle" style={{ fontSize: 'var(--size-caption)', fontWeight: 700, fill: ON + ')' }}>{altEtiket}</text>
          {dkYazi ? (
            <g>
              <rect x={f1(dkP[0])} y={f1(dkP[1] + 8)} width="114" height="24" rx="12" fill={DP + ')'} />
              <text x={f1(dkP[0] + 57)} y={f1(dkP[1] + 25)} textAnchor="middle" style={{ fontSize: 'var(--size-caption)', fontWeight: 700, fill: ON + ')' }}>{dkYazi}</text>
            </g>
          ) : null}
        </g>
      )}
    </>
  )
}

/** Üst bant yerleşimi: etiketler hedef x'e göre soldan sağa dizilir, 12 px aralık; ikinci satır varsa üst satır yukarı çıkar. */
export function bantYerlesim(etk: readonly Etk[], W: number, m: number): Array<Etk & { x0: number; bx: number; ys: number; y: number[] }> {
  const y2 = m + 29
  const sirali = [...etk].sort((p, q) => p.hx - q.hx)
  const gen = sirali.map((e) => Math.max(...e.satir.map((s) => yaziGenisligi(s.t, s.kalin))))
  const toplam = gen.reduce((t, w) => t + w, 0)
  /* Aralık: sığıyorsa 16, sığmıyorsa sığdıran en küçük (en az 4); etiketler asla üst üste binmez */
  const GAP = Math.max(4, Math.min(16, (W - 2 * m - toplam) / Math.max(1, sirali.length - 1)))
  const x0s: number[] = []
  let imle = m
  sirali.forEach((e, i) => {
    const w = gen[i] ?? 0
    const x0 = Math.max(imle, e.hx - w + 8)
    x0s.push(x0)
    imle = x0 + w + GAP
  })
  /* sağdan sola: sağ kenarı aşan etiketler geri çekilir, komşusunu da iter */
  let sinir = W - m
  for (let i = sirali.length - 1; i >= 0; i--) {
    const w = gen[i] ?? 0
    const x0 = Math.min(x0s[i] ?? m, sinir - w)
    x0s[i] = Math.max(m, x0)
    sinir = (x0s[i] ?? m) - GAP
  }
  return sirali.map((e, i) => {
    const w = gen[i] ?? 0, x0 = x0s[i] ?? m
    const y = e.satir.length === 2 ? [y2 - 16, y2] : [y2]
    return { ...e, x0, bx: Math.max(x0 + 6, Math.min(x0 + w - 6, e.hx)), ys: y2 + 8, y }
  })
}

/** Oda içi hava akışı: derinlikten gelip çıkışa toplanan yumuşak çizgiler. */
function odaAkisi(c: Cizici, a: number, b: number, h: number, hd: Nokta3, sure: number, dur: boolean, mob: boolean | undefined): void {
  const baslar: Nokta3[] = [[a * 0.85, b * 0.13, h * 0.33], [a * 0.75, b * 0.16, h * 0.48], [a * 0.57, b * 0.13, h * 0.37], [a * 0.43, b * 0.13, h * 0.55], [a * 0.7, b * 0.37, h * 0.33]]
  const ofs: Array<readonly [number, number]> = [[0.25, -0.1], [0.12, -0.2], [0, -0.25], [-0.12, -0.12], [0.2, 0]]
  baslar.slice(0, mob ? 4 : 5).forEach((s, i) => {
    const o = ofs[i] ?? [0, 0]
    const e: Nokta3 = [hd[0] + o[0], Math.max(0.2, hd[1] + o[1]), hd[2]]
    const p1: Nokta3 = [s[0], s[1] + b * 0.15, h * 0.85], p2: Nokta3 = [(s[0] + e[0]) / 2, e[1] + b * 0.3, h - 0.15]
    const pts: XZ[] = []
    for (let j = 0; j <= 24; j++) {
      const t = j / 24, u = 1 - t
      const P = (k: 0 | 1 | 2): number => u * u * u * s[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * e[k]
      pts.push(c.q(P(0), P(1), P(2)))
    }
    const A = pts[22] as XZ, B = pts[24] as XZ
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, d = mob ? 4 : 5.5
    c.ek(
      <g>
        <Akis d={'M' + pts.map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L')} sure={sure * (1 + i * 0.06)} kalin={mob ? 1.8 : 2.4} renk={SOL} ara="11 13" dur={dur} />
        <path d={`M${f1(B[0])} ${f1(B[1])}L${f1(B[0] - ux * d * 1.5 - uy * d)} ${f1(B[1] - uy * d * 1.5 + ux * d)}L${f1(B[0] - ux * d * 1.5 + uy * d)} ${f1(B[1] - uy * d * 1.5 - ux * d)}Z`} fill={SOL} />
      </g>,
    )
  })
}

/** Oda kabuğu: zemin, ızgara, arka ve yan duvarlar, kesit çerçeveleri, tavan arası ve çatı döşemesi. */
function kabuk(c: Cizici, a: number, b: number, h: number, zr: number, plan: HatPlani | null): void {
  const { poly, ln3, R3, kesit } = c
  poly([[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0]], 'url(#ha-zem)', MUT + ' / .35)', 1)
  for (let i = 1; i < Math.min(Math.floor(a), 40); i++) ln3([i, 0, 0], [i, b, 0], ON + ' / .07)', 1)
  for (let j = 1; j < Math.min(Math.floor(b), 40); j++) ln3([0, j, 0], [a, j, 0], ON + ' / .07)', 1)
  poly(R3(0, a, 0, h, b), 'url(#ha-arka)')
  poly(R3(0, a, h, zr, b), T_(4, '.96'))
  poly([[0, 0, 0], [0, b, 0], [0, b, h], [0, 0, h]], 'url(#ha-yan)')
  poly([[0, 0, h], [0, b, h], [0, b, zr], [0, 0, zr]], T_(4, '.96'))
  poly([[a, 0, 0], [a, b, 0], [a, b, h], [a, 0, h]], 'url(#ha-yan2)')
  poly([[a, 0, h], [a, b, h], [a, b, zr], [a, 0, zr]], T_(4, '.96'))
  ln3([0, b, 0], [0, b, zr], MUT + ' / .35)', 1); ln3([a, b, 0], [a, b, zr], MUT + ' / .35)', 1)
  ln3([0, 0, 0.07], [0, b, 0.07], MUT + ' / .22)', 1); ln3([0, b, 0.07], [a, b, 0.07], MUT + ' / .22)', 1)
  kesit(R3(-0.2, a + 0.2, -0.22, 0, 0)); kesit(R3(-0.2, 0, -0.22, zr, 0)); kesit(R3(a, a + 0.2, 0, zr, 0))
  kesit([[-0.2, 0, zr], [0, 0, zr], [0, b + 0.2, zr], [-0.2, b + 0.2, zr]]); kesit([[a, 0, zr], [a + 0.2, 0, zr], [a + 0.2, b + 0.2, zr], [a, b + 0.2, zr]]); kesit([[0, b, zr], [a, b, zr], [a, b + 0.2, zr], [0, b + 0.2, zr]])
  if (plan) kesit(R3(0, a, plan.zr - 0.2, plan.zr, 0))
  else kesit(R3(0, a, h + 0.04, zr, 0))
}
