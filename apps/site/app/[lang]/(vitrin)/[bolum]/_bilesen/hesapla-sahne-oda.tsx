'use client'

import React from 'react'
import type { FanTipi } from '@/lib/hesaplayici/fan-tipler'
import type { HatAgaci } from '@/lib/hesaplayici/hat-agaci'
import { pozitif, type HatSatiri } from '@/lib/hesaplayici/hesap'
import { olcekCubugu } from '@/lib/hesaplayici/jet-cizim'
import type { Kat } from '@/lib/hesaplayici/otopark-geometri'
import { CizimTanimi, duvarKalinligi, EgzozSimgesi, f1, okBasi, SabitKat, sigdir, type CizimOlcegi } from './hesapla-otopark-cizim'
import { DP, KART, MUT, ON, T, YAZI_STIL } from './hesapla-sahne-3b'
import type { SahneBicim } from './hesapla-sahne-ortak'

/**
 * Oda için fan, kanalla dışarı: ÖLÇEKLİ üst bakış (TSR-336; şartname HS2-130). Otopark kat planının çizim parçalarıyla çizilir.
 * Oda, menfez, kanal genişliği ve kavşak yerleri aynı ölçektedir; menfez ve kol sayısı hesabın sayısıdır (`hatAgaci`). Hesap yapmaz.
 * Ana kanalın odanın dışında kalan boyu çizilmez: kesik işaretiyle dışarıya uzanır. Oda biçimi ve davlumbaz ölçüsü sorulmaz, çizimdeki biçim örnektir.
 */
export interface OdaSahneProps {
  W: number
  H: number
  mob: boolean
  agac: HatAgaci
  /** Ana kanal satırı; yoksa kanal çizilmez */
  kan: HatSatiri | undefined
  /** Debi var mı; yoksa yalnız oda çizilir */
  akar: boolean
  /** Seçili modelin tipi: çatı fanı dışarıda, duvar fanı duvarda, ötekiler kanalın üstünde çizilir */
  fanTip: FanTipi | null
  fmt: SahneBicim
  /** Üstteki yazılar: menfez ve kanal özeti */
  ozet: readonly string[]
  /** Sağ alttaki yazı: oda ölçüsü */
  olcu: string
  /** "çıkış" */
  cikis: string
  /** Fana tıklanınca (model listesine git) */
  git: () => void
}

/** Çizimde bundan ince kanal ve küçük menfez görünmez, px. */
const KANAL_EN_AZ = 3
const MENFEZ_EN_AZ = 6
/** Davlumbazın çizildiği örnek ölçü, m. */
const DAVLUMBAZ = { en: 2, boy: 1.2 } as const

export function OdaSahne({ W, H, mob, agac, kan, akar, fanTip, fmt, ozet, olcu, cikis, git }: OdaSahneProps) {
  const kimlik = 'oda' + React.useId().replace(/[^a-zA-Z0-9]/g, '')
  const { a, b } = agac.oda, D = duvarKalinligi(mob), duvar = D.yuz + D.kes
  const kat: Kat = { sekil: 'dik', W: a, B: b, k1: b, k2: a, H: 3, kolon: a, rampa: 'sa' }
  const pay = mob ? { x: 46, ust: 56, alt: 46 } : { x: 84, ust: 74, alt: 66 }
  const G: CizimOlcegi = { w: W, h: H, dar: mob, ...sigdir(kat, W, H, pay, 0.001) }
  const X = (x: number): number => G.ox + x * G.s, Y = (y: number): number => G.oy + y * G.s
  const eksen = Y(b / 2), kavsak = X(agac.kavsaklar.at(-1) ?? a / 2), duvarX = X(a) + duvar, son = W - (mob ? 14 : 24)
  const kol = agac.satirlar.find((r) => r.parca === 'kol'), kalin = (mm: number): number => Math.max(KANAL_EN_AZ, (mm / 1000) * G.s)
  const anaMm = kan ? pozitif(kan.tip === 'yuvarlak' ? kan.cap : kan.a) ?? 0 : 0
  const kanal = (tur: 'kol' | 'ara' | 'ana', d: string, mm: number, key: string) => (
    <g key={key} data-kanal={tur} data-cap={mm}>
      <path d={d} stroke={DP + ' / .8)'} strokeWidth={f1(kalin(mm) + 2)} fill="none" />
      <path d={d} stroke={T(1)} strokeWidth={f1(kalin(mm))} fill="none" />
    </g>
  )
  const fanX = fanTip === 'cati' ? son - 12 : fanTip === 'duvar' ? X(a) + duvar / 2 : (kavsak + X(a)) / 2, kesikX = duvarX + (son - duvarX) * (fanTip === 'cati' ? 0.2 : 0.4)
  const kesikY = kalin(anaMm) / 2 + 5
  const cubuk = olcekCubugu(G.s, mob ? 28 : 44), cx = mob ? 12 : 16, cy = mob ? H - 10 : H - 20, satir = mob ? 18 : 20
  const yazi = (w: number): React.CSSProperties => ({ ...YAZI_STIL, fontWeight: w, fill: w > 600 ? ON + ')' : MUT + ')' })
  return (
    <>
      <defs><CizimTanimi kimlik={kimlik} /></defs>
      <SabitKat kat={kat} G={G} kimlik={kimlik} rampali={false} parkli={false} />
      {akar ? (
        <>
          {kol ? agac.yerler.map((p, i) => kanal('kol', `M${f1(X(p.x))} ${f1(Y(p.y))}V${f1(eksen)}`, pozitif(kol.cap) ?? 0, 'kol' + i)) : null}
          {agac.aralar.map((k, i) => kanal('ara', `M${f1(X(k.x0))} ${f1(eksen)}H${f1(X(k.x1))}`, k.cap, 'ara' + i))}
          {kan ? kanal('ana', `M${f1(kavsak)} ${f1(eksen)}H${f1(son)}`, anaMm, 'ana') : null}
          {kan ? (
            <g data-ha="kesik">
              <path d={`M${f1(kesikX - 3)} ${f1(eksen + kesikY)}L${f1(kesikX + 3)} ${f1(eksen - kesikY)}`} stroke={T(4)} strokeWidth="6" />
              <path d={[-3.5, 3.5].map((k) => `M${f1(kesikX - 3 + k)} ${f1(eksen + kesikY)}L${f1(kesikX + 3 + k)} ${f1(eksen - kesikY)}`).join('')} stroke={ON + ')'} strokeWidth="1.6" />
            </g>
          ) : null}
          {kol && (pozitif(kol.damper) ?? 0) > 0 ? <path data-ha="damper" d={agac.yerler.map((p) => { const y = Y((p.y + b / 2) / 2), r = kalin(pozitif(kol.cap) ?? 0) / 2 + 2; return `M${f1(X(p.x) - r)} ${f1(y + r * 0.7)}L${f1(X(p.x) + r)} ${f1(y - r * 0.7)}` }).join('')} stroke={T(4)} strokeWidth="2" strokeLinecap="round" /> : null}
          {agac.davlumbaz ? (
            <rect data-ha="davlumbaz" x={f1(X(a / 2 - Math.min(DAVLUMBAZ.en, a * 0.5) / 2))} y={f1(Y(b / 2 - Math.min(DAVLUMBAZ.boy, b * 0.5) / 2))} width={f1(Math.min(DAVLUMBAZ.en, a * 0.5) * G.s)} height={f1(Math.min(DAVLUMBAZ.boy, b * 0.5) * G.s)} rx="4" fill={KART} fillOpacity=".9" stroke={T(3)} strokeWidth="2" />
          ) : null}
          {agac.menfez ? agac.yerler.map((p, i) => <MenfezSimgesi key={i} x={X(p.x)} y={Y(p.y)} en={((agac.menfez?.boy.en ?? 0) / 1000) * G.s} boy={((agac.menfez?.boy.boy ?? 0) / 1000) * G.s} />) : null}
          <g data-ha="akis" fill="none" stroke={T(4)} strokeLinecap="round" strokeLinejoin="round">
            {kol ? <path className="ha-akis" strokeWidth="1.8" strokeDasharray="8 8" d={agac.yerler.map((p) => `M${f1(X(p.x))} ${f1(Y(p.y))}V${f1(eksen)}`).join('')} /> : null}
            <path className="ha-akis" strokeWidth="1.8" strokeDasharray="8 8" d={`M${f1(X(agac.kavsaklar[0] ?? a / 2))} ${f1(eksen)}H${f1(son)}`} />
          </g>
          <path d={okBasi(son + (mob ? 6 : 10), eksen, 0)} fill="none" stroke={ON + ')'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <g data-ha="fan" onClick={git} style={{ cursor: 'pointer' }} transform={`translate(${f1(fanX)} ${f1(eksen)}) scale(${mob ? 0.65 : 0.9})`}><EgzozSimgesi don /></g>
        </>
      ) : null}
      <g aria-hidden="true">
        {ozet.map((y, i) => <text key={y} data-ha="ozet" x={cx} y={(mob ? 20 : 28) + i * satir} style={yazi(i === 0 ? 700 : 500)}>{y}</text>)}
        {akar ? <text x={W - cx} y={f1(eksen - Math.max(kesikY, mob ? 12 : 16) - 6)} textAnchor="end" style={yazi(500)}>{cikis}</text> : null}
        <g data-ha="olcek" data-m={cubuk.m}>
          <path d={`M${cx} ${cy - 5}V${cy}H${f1(cx + cubuk.px)}V${cy - 5}`} fill="none" stroke={ON + ')'} strokeWidth="1.6" />
          <text x={cx} y={cy - 9} style={yazi(500)}>{fmt(cubuk.m) + ' m'}</text>
        </g>
      </g>
      <text x={f1(W - cx)} y={cy} textAnchor="end" style={yazi(700)}>{olcu}</text>
    </>
  )
}

/** Menfez: gerçek ölçüsünde, kanatları görünür çerçeve. */
function MenfezSimgesi({ x, y, en, boy }: { x: number; y: number; en: number; boy: number }) {
  const w = Math.max(MENFEZ_EN_AZ, en), h = Math.max(MENFEZ_EN_AZ * 0.6, boy)
  return (
    <g data-menfez="" transform={`translate(${f1(x)} ${f1(y)})`}>
      <rect x={f1(-w / 2)} y={f1(-h / 2)} width={f1(w)} height={f1(h)} rx="1.5" fill={KART} stroke={T(3)} strokeWidth="1.6" />
      {h > 10 ? <path d={[-0.25, 0, 0.25].map((k) => `M${f1(-w / 2 + 3)} ${f1(h * k)}H${f1(w / 2 - 3)}`).join('')} stroke={T(3)} strokeWidth="1.2" /> : null}
    </g>
  )
}
