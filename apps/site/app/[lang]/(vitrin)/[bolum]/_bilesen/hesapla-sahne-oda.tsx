import React from 'react'
import { olcekCubugu } from '@/lib/hesaplayici/jet-cizim'
import type { Kat } from '@/lib/hesaplayici/otopark-geometri'
import { kis, type CizimVerisi } from './hesapla-oda-veri'
import { CizimTanimi, duvarKalinligi, EgzozSimgesi, f1, okBasi, SabitKat, type CizimOlcegi } from './hesapla-otopark-cizim'
import { ciziciUst, DP, KART, MUT, ON, T, YAZI_STIL } from './hesapla-sahne-3b'
import { esyaCiz } from './hesapla-sahne-esya'
import { enOndeki } from './hesapla-sahne-fan'
import { yaziGenisligi } from './hesapla-sahne-olcu'
import { Akis, type SahneBicim } from './hesapla-sahne-ortak'

/**
 * Oda için fan, ÜSTTEN ÖLÇEKLİ görünüş (TSR-336, OPS-1016; şartname HS2-130). Otopark kat planının çizim parçalarıyla çizilir.
 * Oda, menfez, kanal genişliği ve kavşak yerleri aynı ölçektedir; menfez ve kol sayısı hesabın sayısıdır. Hesap yapmaz: 3 boyutlu görünüşle aynı `CizimVerisi`ni okur.
 * Ana kanalın odanın dışında kalan boyu çizilmez: kesik işaretiyle dışarıya uzanır. Oda biçimi ve davlumbaz ölçüsü sorulmaz, çizimdeki biçim örnektir.
 */
export interface OdaSahneProps {
  W: number
  H: number
  /** Dar kap (telefon) */
  dar: boolean
  v: CizimVerisi
  kimlik: string
  fmt: SahneBicim
  /** "çıkış" */
  cikis: string
  /** Fana tıklanınca (model listesine git) */
  git: () => void
}

/** Çizimde bundan ince kanal ve küçük menfez görünmez, px. */
const KANAL_EN_AZ = 3
const MENFEZ_EN_AZ = 6

/** Odanın ölçeği ve yeri: en ve boy AYNI ölçekte. Telefonda kenar boşluğu çıkış yazısına yetecek kadardır; oda kalan alanı doldurur. */
export function planOlcegi(v: Pick<CizimVerisi, 'a' | 'b'>, W: number, H: number, dar: boolean): Pick<CizimOlcegi, 's' | 'ox' | 'oy'> {
  const pay = dar ? { sol: 20, sag: 50, ust: 62, alt: 50 } : { sol: 64, sag: 84, ust: 80, alt: 60 }
  const w = W - pay.sol - pay.sag, h = H - pay.ust - pay.alt, s = Math.max(0.001, Math.min(w / v.a, h / v.b))
  return { s, ox: pay.sol + (w - v.a * s) / 2, oy: pay.ust + (h - v.b * s) / 2 }
}

export function OdaSahne({ W, H, dar, v, kimlik, fmt, cikis, git }: OdaSahneProps) {
  const { a, b } = v, D = duvarKalinligi(dar), duvar = D.yuz + D.kes
  const kat: Kat = { sekil: 'dik', W: a, B: b, k1: b, k2: a, H: 3, kolon: a, rampa: 'sa' }
  const G: CizimOlcegi = { w: W, h: H, dar, ...planOlcegi(v, W, H, dar) }
  const X = (x: number): number => G.ox + x * G.s, Y = (y: number): number => G.oy + y * G.s
  const eksen = Y(b / 2), kavsak = X(v.anaX), duvarX = X(a) + duvar, son = W - (dar ? 14 : 24), kalin = (mm: number): number => Math.max(KANAL_EN_AZ, (mm / 1000) * G.s)
  const esya = ciziciUst(X, (y) => Y(b - y), G.s)
  esyaCiz(esya, v.esya, v, 0)
  const kanal = (tur: 'kol' | 'ara' | 'ana' | 'duvar', d: string, mm: number, key: string, o = 1) => (
    <g key={key} data-kanal={tur} data-cap={Math.round(mm)} opacity={o < 1 ? o.toFixed(2) : undefined}>
      <path d={d} stroke={DP + ' / .8)'} strokeWidth={f1(kalin(mm) + 2)} fill="none" />
      <path d={d} stroke={T(1)} strokeWidth={f1(kalin(mm))} fill="none" />
    </g>
  )
  const kollar = v.kollu ? v.men.filter((m) => m.o > 0.02) : [], kesikX = duvarX + (son - duvarX) * (v.fanTip === 'cati' ? 0.2 : 0.4), kesikY = kalin(v.anaEnMm) / 2 + 5
  const fanX = v.fanTip === 'cati' ? son - 12 : v.fanTip === 'duvar' ? X(a) + duvar / 2 : (kavsak + X(a)) / 2
  const fanK = v.fanTip === 'cati' || v.fanTip === 'duvar' ? (dar ? 0.65 : 0.9) : kis(Math.min(((a - v.anaX) * G.s) / 40, Math.max(0.65, kalin(v.anaEnMm) / 24)), 0.35, 1.2)
  const fan = (x: number, k: number) => <g data-ha="fan" onClick={git} style={{ cursor: 'pointer' }} transform={`translate(${f1(x)} ${f1(eksen)}) scale(${k.toFixed(2)})`}><rect x={f1(-22 / k)} y={f1(-22 / k)} width={f1(44 / k)} height={f1(44 / k)} fill="transparent" /><EgzozSimgesi don /></g>
  const ok = <path d={okBasi(son + (dar ? 6 : 10), eksen, 0)} fill="none" stroke={ON + ')'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  const ilk = X(Math.min(v.anaX, ...v.ara.map((k) => k.x0)))
  const cubuk = olcekCubugu(G.s, dar ? 28 : 44), cx = dar ? 12 : 16, cy = H - (dar ? 8 : 12), kol = enOndeki(v), acik = v.kanalO > 0.9 || v.duvarO > 0.9
  const yazi = (w: number): React.CSSProperties => ({ ...YAZI_STIL, fontWeight: w, fill: w > 600 ? ON + ')' : MUT + ')' })
  /** Duvarın dışındaki yazı: çıkışın üstünde ve altında ortalı, kabın dışına taşmaz. */
  const disX = (t: string): string => f1(Math.min((duvarX + W - 4) / 2, W - 4 - yaziGenisligi(t, true) / 2))
  return (
    <>
      <defs><CizimTanimi kimlik={kimlik} /></defs>
      <SabitKat kat={kat} G={G} kimlik={kimlik} rampali={false} parkli={false} />
      <g data-ha="esya" opacity=".5">{esya.out}</g>
      {v.kanalO > 0.01 ? (
        <g opacity={v.kanalO.toFixed(2)}>
          {kollar.map((m, i) => kanal('kol', `M${f1(X(m.x))} ${f1(Y(m.y))}V${f1(eksen)}`, m.capMm, 'kol' + i, m.o))}
          {v.ara.map((k, i) => kanal('ara', `M${f1(X(k.x0))} ${f1(eksen)}H${f1(X(k.x1))}`, k.capMm, 'ara' + i, k.o))}
          {v.anaO > 0.5 ? (
            <>
              {kanal('ana', `M${f1(kavsak)} ${f1(eksen)}H${f1(son)}`, v.anaEnMm, 'ana')}
              <g data-ha="kesik">
                <path d={`M${f1(kesikX - 3)} ${f1(eksen + kesikY)}L${f1(kesikX + 3)} ${f1(eksen - kesikY)}`} stroke={T(4)} strokeWidth="6" />
                <path d={[-3.5, 3.5].map((k) => `M${f1(kesikX - 3 + k)} ${f1(eksen + kesikY)}L${f1(kesikX + 3 + k)} ${f1(eksen - kesikY)}`).join('')} stroke={ON + ')'} strokeWidth="1.6" />
              </g>
            </>
          ) : null}
          {v.kolDamper && kollar.length > 0 ? <path data-ha="damper" d={kollar.map((m) => { const y = Y((m.y + b / 2) / 2), r = kalin(m.capMm) / 2 + 2; return `M${f1(X(m.x) - r)} ${f1(y + r * 0.7)}L${f1(X(m.x) + r)} ${f1(y - r * 0.7)}` }).join('')} stroke={T(4)} strokeWidth="2" strokeLinecap="round" /> : null}
          {v.davlumbaz ? (
            <rect data-ha="davlumbaz" x={f1(X((a - v.davlumbaz.en) / 2))} y={f1(Y((b - v.davlumbaz.boy) / 2))} width={f1(v.davlumbaz.en * G.s)} height={f1(v.davlumbaz.boy * G.s)} rx="4" fill={KART} fillOpacity=".9" stroke={T(3)} strokeWidth="2" />
          ) : null}
          {v.men.map((m, i) => (m.en > 0 && m.o > 0.02 ? <MenfezSimgesi key={i} x={X(m.x)} y={Y(m.y)} en={m.en * G.s} boy={m.boy * G.s} o={m.o} /> : null))}
          <g data-ha="akis">
            {kollar.length > 0 ? <Akis d={kollar.map((m) => `M${f1(X(m.x))} ${f1(Y(m.y))}V${f1(eksen)}`).join('')} sure={v.kanalSure * 1.3} kalin={1.8} renk={T(4)} ara="8 8" per={48} /> : null}
            {v.anaO > 0.5 ? <Akis d={`M${f1(ilk)} ${f1(eksen)}H${f1(son)}`} sure={v.kanalSure} kalin={1.8} renk={T(4)} ara="8 8" per={48} /> : null}
          </g>
          {ok}
          {fan(fanX, fanK)}
        </g>
      ) : null}
      {v.duvarO > 0.01 ? (
        <g data-ha="duvar-fan" opacity={v.duvarO.toFixed(2)}>
          {kanal('duvar', `M${f1(X(a) - 1)} ${f1(eksen)}H${f1(duvarX + 1)}`, v.anaEnMm, 'duvar')}
          <Akis d={`M${f1(duvarX + 4)} ${f1(eksen)}H${f1(son)}`} sure={v.kanalSure * 1.3} kalin={2} renk={ON + ')'} ara="8 8" per={48} />
          {ok}
          {fan(X(a) + duvar / 2, dar ? 0.65 : 0.9)}
        </g>
      ) : null}
      <g aria-hidden="true">
        {acik ? (
          <>
            {v.anaYazi === '' ? null : <text data-ha="cap" x={disX(v.anaYazi)} y={f1(eksen - (v.duvarO > 0.9 ? 22 : Math.max(kesikY, v.fanTip === 'cati' ? 16 : 10) + 6))} textAnchor="middle" style={yazi(700)}>{v.anaYazi}</text>}
            <text x={disX(cikis)} y={f1(eksen + (v.duvarO > 0.9 ? 30 : Math.max(kesikY, v.fanTip === 'cati' ? 16 : 10) + 16))} textAnchor="middle" style={yazi(500)}>{cikis}</text>
            {kol ? <text data-ha="cap" x={f1(X(kol.x))} y={f1(Y(kol.y) + Math.max(4, kol.boy * G.s) / 2 + 17)} textAnchor="middle" style={yazi(700)}>{kol.yazi}</text> : null}
            {v.ara.map((k, i) => (k.yazi !== '' && (k.x1 - k.x0) * G.s > 48 ? <text key={i} data-ha="cap" x={f1(X((k.x0 + k.x1) / 2))} y={f1(eksen - kalin(k.capMm) / 2 - 7)} textAnchor="middle" style={yazi(700)}>{k.yazi}</text> : null))}
          </>
        ) : null}
        <g data-ha="olcek" data-m={cubuk.m}>
          <path d={`M${cx} ${cy - 5}V${cy}H${f1(cx + cubuk.px)}V${cy - 5}`} fill="none" stroke={ON + ')'} strokeWidth="1.6" />
          <text x={cx} y={cy - 9} style={yazi(500)}>{fmt(cubuk.m) + ' m'}</text>
        </g>
      </g>
    </>
  )
}

/** Menfez: gerçek ölçüsünde, kanatları görünür çerçeve. */
function MenfezSimgesi({ x, y, en, boy, o }: { x: number; y: number; en: number; boy: number; o: number }) {
  const w = Math.max(MENFEZ_EN_AZ, en) * o, h = Math.max(MENFEZ_EN_AZ * 0.6, boy) * o
  return (
    <g data-menfez="" transform={`translate(${f1(x)} ${f1(y)})`}>
      <rect x={f1(-w / 2)} y={f1(-h / 2)} width={f1(w)} height={f1(h)} rx="1.5" fill={KART} stroke={T(3)} strokeWidth="1.6" />
      {h > 10 ? <path d={[-0.25, 0, 0.25].map((k) => `M${f1(-w / 2 + 3)} ${f1(h * k)}H${f1(w / 2 - 3)}`).join('')} stroke={T(3)} strokeWidth="1.2" /> : null}
    </g>
  )
}
