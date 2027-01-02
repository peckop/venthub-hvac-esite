'use client'

import React from 'react'
import type { JetHata, JetSonuc } from '@/lib/hesaplayici/hesap'
import { enKucukAralik, olcekCubugu, simgeBoyu, tunelGorunumu, type TunelGorunumu } from '@/lib/hesaplayici/jet-cizim'
import { varsayilanSaftlar, type Fan, type Kat } from '@/lib/hesaplayici/otopark-geometri'
import {
  CizimTanimi, duvarKalinligi, EgzozSimgesi, EtkiKutulari, f1, FAN_SIMGE_BOYU, FanGovdesi, HavaYollari, JetCizgileri, okBasi, SabitKat, sigdir, TazeSimgesi, yelpaze,
  type Aralik, type CizimOlcegi,
} from './hesapla-otopark-cizim'
import { DP, MUT, ON, T, YAZI_STIL } from './hesapla-sahne-3b'
import { yaziGenisligi } from './hesapla-sahne-olcu'
import { doldur, type SahneBicim } from './hesapla-sahne-ortak'

/**
 * Hesapla aracı: jet fan canlı kesiti, ÖLÇEKLİ üst bakış (TSR-335; şartname HS2-47, HS2-47a, HS2-50). Boy yatay eksendedir, hava soldan sağa akar.
 * Otopark, kat planı aracının çizim parçalarıyla (`hesapla-otopark-cizim.tsx`) çizilir; burada salt görünümdür: seçme, sürükleme, klavye yoktur.
 * Boy, en, fan aralığı, fan ve araç boyu aynı ölçektedir; çizilen fan sayısı yazılan adettir. Rampa ve kolon çizilmez: bu araç onları sormaz.
 * Hesap yapmaz: `jet()` sonucu ve seçili önerinin adedi ile aralığı props olarak gelir. Yazılar `metin` nesnesindedir.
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
  /** Kısaltılmış tünel: "Tünel kısaltılarak çizildi." */
  kisa: string
  /** "Fan aralığı {a} m." */
  kisaAralik: string
  /** "Kesik yerde {m} m ve {n} jet fan gösterilmiyor." */
  kisaFan: string
  /** "Kesik yerlerde {m} m gösterilmiyor." */
  kisaBos: string
}

export interface JetSahneProps {
  W: number
  H: number
  /** `jet()` sonucu; hata ise örnek ölçü çizilir, fan çizilmez */
  J: JetSonuc | JetHata
  /** Seçili öneri: toplam adet ve (otoparkta) tablo aralığı; yoksa fan ve akış çizilmez */
  ilk: { n: number; aralik?: Aralik | null; /** Otopark: fan yerleri, m (kat planının sıralı dizimi, `jetOner()`) */ fanlar?: readonly Fan[] | undefined } | null
  fmt: SahneBicim
  /** Dar ekran (telefon) */
  mob?: boolean
  metin: JetSahneMetin
}

/** Geçersiz ölçüde çizilen örnek, m (aracın başlangıç değeri). */
const ORNEK = { L: 50, B: 20 } as const
const olcu = (x: number | undefined, yedek: number): number => (x !== undefined && Number.isFinite(x) && x > 0 ? x : yedek)
/** En küçük px/m: en uzun kat (15.000 m) da kaba sığar, ölçek tabana takılıp taşmaz. */
const OLCEK_EN_AZ = 0.001

export function JetSahne({ W, H, J, ilk, fmt, mob = false, metin }: JetSahneProps) {
  const S = J.hata === undefined ? J.girdi : null
  const L = olcu(S?.L, ORNEK.L), B = olcu(S?.W, ORNEK.B), tun = S?.tip === 'tunel', n = ilk?.n ?? 0
  const kimlik = 'jet' + React.useId().replace(/[^a-zA-Z0-9]/g, '')
  const D = duvarKalinligi(mob), duvar = D.yuz + D.kes
  /* Üstte uç adları, altta ölçek çubuğu ve ölçü yazısı durur; katın duvarı bunlara değmez. */
  const pay = mob ? { x: 20, ust: 36, alt: 50 } : { x: 44, ust: 56, alt: 72 }
  const gen = Math.max(1, W - 2 * pay.x), yuk = Math.max(1, H - pay.ust - pay.alt)

  const tg = tun ? tunelGorunumu(L, B, n, mob ? { gen, yuk, kesik: 20, esik: 12, hedef: 56 } : { gen, yuk, kesik: 28, esik: 16, hedef: 96 }) : null
  const kat: Kat = { sekil: 'dik', W: L, B, k1: B, k2: L, H: 3, kolon: L, rampa: 'sa' }
  const sonParca = tg?.parcalar.at(-1)
  const serit = tg === null || sonParca === undefined ? 0 : sonParca.px + (sonParca.x1 - sonParca.x0) * tg.s
  const G: CizimOlcegi = { w: W, h: H, dar: mob, ...(tg === null ? sigdir(kat, W, H, pay, OLCEK_EN_AZ) : { s: tg.s, ox: (W - serit) / 2, oy: pay.ust + (yuk - B * tg.s) / 2 }) }
  const cizilenGen = tg === null ? L * G.s : serit
  const ustDuvar = G.oy - duvar, altDuvar = G.oy + B * G.s + duvar

  const yazi = (b: number): React.CSSProperties => ({ ...YAZI_STIL, fontWeight: b, fill: b > 600 ? ON + ')' : MUT + ')' })
  const cikis = tun ? metin.cikis : metin.egzoz, orta = G.ox + cizilenGen / 2
  const cubuk = olcekCubugu(G.s, mob ? 28 : 44), cx = mob ? 12 : 16, cy = mob ? H - 10 : H - 20
  const kisa = tg !== null && tg.parcalar.length > 1 ? kisaltmaYazisi(tg, metin, fmt) : []
  return (
    <>
      <defs><CizimTanimi kimlik={kimlik} /></defs>
      {tg === null
        ? <OtoparkSahnesi kat={kat} G={G} kimlik={kimlik} fanlar={ilk?.fanlar ?? []} ar={ilk?.aralik ?? null} />
        : <TunelSahnesi B={B} G={G} kimlik={kimlik} tg={tg} />}
      <g aria-hidden="true">
        <text x={f1(Math.min(G.ox, orta - 8 - yaziGenisligi(metin.temizHava)))} y={f1(ustDuvar - 8)} style={yazi(500)}>{metin.temizHava}</text>
        <text x={f1(Math.max(G.ox + cizilenGen, orta + 8 + yaziGenisligi(cikis)))} y={f1(ustDuvar - 8)} textAnchor="end" style={yazi(500)}>{cikis}</text>
        {kisa.map((y, i) => <text key={i} data-ha="kisa" x={f1(W / 2)} y={f1(altDuvar + (mob ? 17 : 26) * (i + 1))} textAnchor="middle" style={yazi(500)}>{y}</text>)}
        <g data-ha="olcek" data-m={cubuk.m}>
          <path d={`M${cx} ${cy - 5}V${cy}H${f1(cx + cubuk.px)}V${cy - 5}`} fill="none" stroke={ON + ')'} strokeWidth="1.6" />
          <text x={cx} y={cy - 9} style={yazi(500)}>{fmt(cubuk.m) + ' m'}</text>
        </g>
      </g>
      <text x={f1(W - cx)} y={cy} textAnchor="end" style={yazi(700)}>{doldur(ilk ? metin.olcuAdet : metin.olcu, { boy: fmt(L), en: fmt(B), n })}</text>
    </>
  )
}

const kisaltmaYazisi = (tg: TunelGorunumu, metin: JetSahneMetin, fmt: SahneBicim): string[] => {
  const m = fmt(Math.round(tg.gizliBoy))
  return [
    metin.kisa + (tg.aralik === null ? '' : ' ' + doldur(metin.kisaAralik, { a: fmt(Math.round(tg.aralik)) })),
    tg.gizliFan > 0 ? doldur(metin.kisaFan, { m, n: tg.gizliFan }) : doldur(metin.kisaBos, { m }),
  ]
}

const Fan1 = ({ x, y, kimlik, olcek, uc, ya }: { x: number; y: number; kimlik: string; olcek: number; uc: number; ya: number }) => (
  <g data-fan="" transform={`translate(${f1(x)} ${f1(y)}) scale(${olcek.toFixed(3)})`}><FanGovdesi kimlik={kimlik} uc={uc / olcek} ya={ya / olcek} /></g>
)

function OtoparkSahnesi({ kat, G, kimlik, fanlar, ar }: { kat: Kat; G: CizimOlcegi; kimlik: string; fanlar: readonly Fan[]; ar: Aralik | null }) {
  const saft = varsayilanSaftlar(kat), olcek = simgeBoyu(G.s, enKucukAralik(fanlar)) / FAN_SIMGE_BOYU
  const X = (x: number): number => G.ox + x * G.s, Y = (y: number): number => G.oy + y * G.s
  const akar = fanlar.length > 0 && ar !== null
  return (
    <>
      <clipPath id={kimlik + '-kat'}><rect x={f1(G.ox)} y={f1(G.oy)} width={f1(kat.W * G.s)} height={f1(kat.B * G.s)} /></clipPath>
      <SabitKat kat={kat} G={G} kimlik={kimlik} rampali={false} />
      {akar ? (
        <>
          <g clipPath={`url(#${kimlik}-kat)`}><EtkiKutulari fanlar={fanlar} ar={ar} G={G} /></g>
          <g data-ha="akis" fill="none" stroke={MUT + ')'} strokeLinecap="round" strokeLinejoin="round">
            <JetCizgileri kat={kat} fanlar={fanlar} ar={ar} G={G} bas={22 * olcek} />
            <HavaYollari kat={kat} saft={saft} fanlar={fanlar} ar={ar} G={G} />
          </g>
        </>
      ) : null}
      {fanlar.length > 0 ? (
        <g data-ha="fan">
          {fanlar.map((q, i) => <Fan1 key={i} x={X(q.x)} y={Y(q.y)} kimlik={kimlik} olcek={olcek} {...(ar === null ? { uc: 24 * olcek, ya: 6 * olcek } : yelpaze(kat, q, ar, G.s, 24 * olcek))} />)}
        </g>
      ) : null}
      {(['taze', 'egzoz'] as const).map((k) => (
        <g key={k} transform={`translate(${f1(X(saft[k].x))} ${f1(Y(saft[k].y))}) scale(${G.dar ? 0.6 : 0.85})`}>{k === 'taze' ? <TazeSimgesi /> : <EgzozSimgesi don={akar} />}</g>
      ))}
    </>
  )
}

/** Şeritteki araçların aralığı ve en az tünel eni, m: yalnız çizim, trafik girdisiyle ilgisi yok. */
const ARAC_ARALIGI = 24
const ARACLI_EN = 7

/** Tünel: iki duvar arasında ölçekli şerit. Kısaltılmışsa parçaların kesik kenarı zikzaktır (HS2-47a). */
function TunelSahnesi({ B, G, kimlik, tg }: { B: number; G: CizimOlcegi; kimlik: string; tg: TunelGorunumu }) {
  const { yuz, kes } = duvarKalinligi(G.dar), D = yuz + kes, h = B * G.s, y0 = G.oy - D, y1 = G.oy + h + D, dis = G.dar ? 3 : 4
  const olcek = tg.simge / FAN_SIMGE_BOYU, son = tg.parcalar.length - 1
  const zikzak = (x: number): string[] => Array.from({ length: 9 }, (_, i) => `${f1(x + (i % 2 === 0 ? -dis : dis))} ${f1(y0 + ((y1 - y0) * i) / 8)}`)
  const parcalar = tg.parcalar.map((p, i) => {
    const a = G.ox + p.px, b = a + (p.x1 - p.x0) * G.s
    const sol = i > 0 ? zikzak(a) : [`${f1(a)} ${f1(y0)}`, `${f1(a)} ${f1(y1)}`], sag = i < son ? zikzak(b) : [`${f1(b)} ${f1(y0)}`, `${f1(b)} ${f1(y1)}`]
    return { ...p, a, b, sol: i > 0 ? sol : null, sag: i < son ? sag : null, cerceve: `M${sol.join('L')}L${[...sag].reverse().join('L')}Z` }
  })
  const seritler = [0.1, 0.9], akisY = (o: number): number => G.oy + h * o
  const aracli = B >= ARACLI_EN && 4.3 * G.s >= 5
  const araclar = !aracli ? [] : parcalar.flatMap((p) => {
    const ilk = Math.ceil(p.x0 / ARAC_ARALIGI), ad = Math.max(0, Math.floor(p.x1 / ARAC_ARALIGI) - ilk + 1)
    return Array.from({ length: ad }, (_, i) => ilk + i).flatMap((k) => [0, 1].flatMap((s) => {
      const x = k * ARAC_ARALIGI + s * 11 + 4
      return (k * 7 + s * 3) % 5 < 3 && x > p.x0 + 3 && x < p.x1 - 3 ? [{ x: p.a + (x - p.x0) * G.s, y: akisY(s === 0 ? 0.27 : 0.73) }] : []
    }))
  })
  const cizgi = (o: number): string => parcalar.map((p) => `M${f1(p.a + 10)} ${f1(akisY(o))}H${f1(p.b - 10)}`).join('')
  const akar = tg.fanlar.length > 0
  const ucu = (i: number, px: number): number => { const p = parcalar[i]; return Math.max(20 * olcek, Math.min((tg.aralik ?? Infinity) * 0.45 * G.s, p === undefined ? Infinity : p.b - G.ox - px - 8)) }
  return (
    <>
      {parcalar.map((p, i) => (
        <g key={i} data-ha="parca">
          <clipPath id={`${kimlik}-p${i}`}><path d={p.cerceve} /></clipPath>
          <g clipPath={`url(#${kimlik}-p${i})`}>
            {([[y0, kes, null], [y0 + kes, yuz, T(2)], [G.oy + h, yuz, T(3)], [G.oy + h + yuz, kes, null]] as const).map(([y, boy, renk], j) => (
              <React.Fragment key={j}>
                <rect x={f1(p.a - dis)} y={f1(y)} width={f1(p.b - p.a + 2 * dis)} height={boy} fill={renk ?? T(1)} stroke={DP + ' / .7)'} strokeWidth=".8" />
                {renk === null ? <rect x={f1(p.a - dis)} y={f1(y)} width={f1(p.b - p.a + 2 * dis)} height={boy} fill={`url(#${kimlik}-hat)`} /> : null}
              </React.Fragment>
            ))}
            <rect data-ha="zemin" x={f1(p.a - dis)} y={f1(G.oy)} width={f1(p.b - p.a + 2 * dis)} height={f1(h)} fill={`url(#${kimlik}-zem)`} />
            {h >= 14 ? <path d={`M${f1(p.a)} ${f1(akisY(0.5))}H${f1(p.b)}`} stroke={MUT + ')'} strokeOpacity=".55" strokeWidth="1.2" strokeDasharray="10 12" /> : null}
          </g>
          {[p.sol, p.sag].map((z, j) => (z === null ? null : <path key={j} data-ha="kesik" d={`M${z.join('L')}`} fill="none" stroke={ON + ')'} strokeWidth="2" strokeLinejoin="round" />))}
        </g>
      ))}
      {araclar.map((a, i) => <use key={i} href={`#${kimlik}-oto`} transform={`translate(${f1(a.x)} ${f1(a.y)}) rotate(90) scale(${G.s.toFixed(3)})`} />)}
      {akar ? (
        <>
          <g data-ha="akis" fill="none" stroke={MUT + ')'} strokeLinecap="round" strokeLinejoin="round">
            {seritler.map((o) => <path key={o} className="ha-akis" strokeWidth="2.5" strokeDasharray="14 10" d={cizgi(o)} />)}
            <path className="ha-akis" strokeWidth="2" strokeDasharray="14 10" d={tg.fanlar.map((f) => `M${f1(G.ox + f.px + 22 * olcek)} ${f1(akisY(0.5))}h${f1(Math.max(0, ucu(f.parca, f.px) - 22 * olcek))}`).join('')} />
            <path strokeWidth="2.5" d={parcalar.flatMap((p) => seritler.map((o) => okBasi(p.b - 10, akisY(o), 0))).join('')} />
          </g>
          <g data-ha="fan">{tg.fanlar.map((f, i) => <Fan1 key={i} x={G.ox + f.px} y={akisY(0.5)} kimlik={kimlik} olcek={olcek} uc={ucu(f.parca, f.px)} ya={Math.min(h * 0.3, 24)} />)}</g>
        </>
      ) : null}
    </>
  )
}
