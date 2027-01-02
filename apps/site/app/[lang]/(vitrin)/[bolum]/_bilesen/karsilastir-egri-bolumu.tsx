'use client'

import { useId, useRef, useState, type PointerEvent } from 'react'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import { useKutuOlcusu } from './karsilastir-cizim'
import { EGRI_KALIN, EGRI_KESIK, EGRI_RENK, egridenOku, egriHazirla, egriSinirlari, girdiOku, grafikKur, modelSonucu, type EgriKademe, type Hukum, type ModelSonucu } from './karsilastir-egri'
import { oranYuzde } from '@/components/ds/data/fanEgrisi'
import { doldur, type KarsilastirTabloMetni } from './karsilastir-metin'
import { ModelNo } from './karsilastir-olcu-bolumu'

/**
 * Karşılaştırmanın fan eğrisi bölümü (URN-447; şartname OPS-967/1017 örneği "Eğri bölümü"): bütün modellerin en yüksek hız eğrisi tek grafikte, debi ve basınç girilince
 * model başına YETER / SINIRDA / YETMEZ. Alanlar boş açılır. Hüküm ortak hesaptan gelir (`karsilastir-egri.ts`).
 * Eğriler tablodan sonra, ayrı istekle gelir; istek düşerse yalnız bu bölüm söyler, tablo durur.
 */

export type EgriDurumu = { durum: 'yukleniyor' } | { durum: 'hata' } | { durum: 'ok'; kademeler: ReadonlyMap<string, readonly EgriKademe[]> }

/** Kutulardaki yazı; sayfada tutulur, model kaldırılınca yazılan ihtiyaç kaybolmaz. */
export interface EgriIhtiyaci {
  q: string
  p: string
}
export const BOS_IHTIYAC: EgriIhtiyaci = { q: '', p: '' }

interface Props {
  dil: 'TR' | 'EN'
  mobil: boolean
  metin: KarsilastirTabloMetni
  modeller: ReadonlyArray<{ sku: string; ad: string; kisa: string }>
  egri: EgriDurumu
  onTekrar: () => void
  ihtiyac: EgriIhtiyaci
  onIhtiyac: (yeni: EgriIhtiyaci) => void
  listele: (liste: readonly string[]) => string
}

const renk = (i: number): string => `hsl(var(${EGRI_RENK[i % 2] ?? EGRI_RENK[0]}))`

export function EgriBolumu(props: Props) {
  const { metin, egri, modeller, dil, onTekrar } = props
  if (egri.durum === 'yukleniyor') {
    return (
      <section className="kars-egri" data-karsilastir="egri" data-hal="yukleniyor" aria-label={metin.egriBaslik}>
        <SectionHeading baslik={metin.egriBaslik} />
        <span role="status">{metin.egriYukleniyor}</span>
      </section>
    )
  }
  if (egri.durum === 'hata') {
    return (
      <section className="kars-egri" data-karsilastir="egri" aria-label={metin.egriBaslik}>
        <SectionHeading baslik={metin.egriBaslik} />
        <VerdictBox hal="yetmez" etiket={metin.egriHata} dil={dil}>
          <Button tur="cerceveli" onClick={onTekrar}>
            {metin.tekrar}
          </Button>
        </VerdictBox>
      </section>
    )
  }
  const hazir = modeller.map((m, i) => ({ ...m, i, kademeler: egriHazirla(egri.kademeler.get(m.sku) ?? []) }))
  if (hazir.every((m) => m.kademeler.length === 0)) {
    return (
      <section className="kars-egri" data-karsilastir="egri" aria-label={metin.egriBaslik}>
        <SectionHeading baslik={metin.egriBaslik} />
        <VerdictBox hal="bilgi" etiket={metin.egrisiYok} dil={dil}>
          {metin.egriYokMetin}
        </VerdictBox>
      </section>
    )
  }
  return <Grafikli {...props} hazir={hazir} />
}

interface HazirModel {
  sku: string
  ad: string
  kisa: string
  i: number
  kademeler: EgriKademe[]
}

function Grafikli({ dil, mobil, metin, hazir, ihtiyac, onIhtiyac, listele }: Props & { hazir: readonly HazirModel[] }) {
  const kimlik = useId()
  const kutu = useRef<HTMLDivElement>(null)
  const ilkGirdi = useRef<HTMLInputElement>(null)
  const olcu = useKutuOlcusu(kutu)
  const [gez, setGez] = useState<number | null>(null)
  const [vurgu, setVurgu] = useState<number | null>(null)

  const bicim = (enCok: number) => {
    const b = new Intl.NumberFormat(dil === 'EN' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: enCok })
    return (x: number): string => b.format(x)
  }
  const tam = bicim(0)
  const girdiYaz = bicim(1)
  const eksenYaz = bicim(1)

  const q = girdiOku(ihtiyac.q, dil, false)
  const p = girdiOku(ihtiyac.p, dil, true)
  const egrili = hazir.filter((m) => m.kademeler.length > 0)
  const sinir = egriSinirlari(egrili)
  const sonuclar = hazir.map((m): ModelSonucu => modelSonucu(m.kademeler, q.deger, p.deger))
  const genislik = Math.max(280, Math.round(olcu?.en ?? 0) || (mobil ? 325 : 622))
  const g = grafikKur({
    modeller: egrili.map((m) => ({ i: m.i, kademeler: m.kademeler, sonuc: sonuclar[m.i] ?? { hukum: 'egriyok' } })),
    q: q.deger,
    p: p.deger,
    genislik,
    yukseklik: mobil ? 260 : 330,
  })
  const soluk = (i: number): boolean => vurgu !== null && vurgu !== i
  // Aynı kısa adlı iki model varsa (JET 20 · 1400 ve 2800 d/dk) tam ad yazılır.
  const yaz = (m: HazirModel): string => (hazir.filter((z) => z.kisa === m.kisa).length > 1 ? m.ad : m.kisa)

  const alan = (tur: 'q' | 'p') => {
    const oku = tur === 'q' ? q : p
    const ad = tur === 'q' ? metin.debi : metin.basinc
    const enCok = Math.ceil(tur === 'q' ? sinir.q : sinir.p)
    return (
      <div className="kars-alan">
        <label htmlFor={`${kimlik}-${tur}`}>{ad}</label>
        <span className="kars-kutu">
          <input
            ref={tur === 'q' ? ilkGirdi : undefined}
            id={`${kimlik}-${tur}`}
            inputMode="decimal"
            autoComplete="off"
            value={ihtiyac[tur]}
            aria-invalid={oku.gecersiz ? true : undefined}
            aria-describedby={oku.gecersiz ? `${kimlik}-${tur}-hata` : undefined}
            onChange={(e) => onIhtiyac({ ...ihtiyac, [tur]: e.target.value })}
          />
          <span aria-hidden="true">{tur === 'q' ? 'm³/h' : 'Pa'}</span>
        </span>
        {oku.gecersiz ? (
          <span id={`${kimlik}-${tur}-hata`} className="kars-girdi-hata" role="alert">
            {metin.gecersiz}
          </span>
        ) : null}
        <input
          type="range"
          min={0}
          max={enCok}
          step={tur === 'q' ? (enCok > 500 ? 10 : enCok > 100 ? 5 : 1) : 1}
          value={Math.min(enCok, oku.deger ?? 0)}
          aria-label={doldur(metin.kaydirici, { ad })}
          aria-valuetext={`${girdiYaz(oku.deger ?? 0)} ${tur === 'q' ? 'm³/h' : 'Pa'}`}
          onChange={(e) => onIhtiyac({ ...ihtiyac, [tur]: e.target.value })}
        />
      </div>
    )
  }

  const gezin = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (r.width === 0) return
    const debi = ((((e.clientX - r.left) / r.width) * g.genislik - g.sol) / (g.sag - g.sol)) * g.enCokQ
    setGez(debi >= 0 && debi <= g.enCokQ ? debi : null)
  }

  const okuma =
    gez === null ? (
      q.deger !== null && p.deger !== null ? (
        `${metin.okumaGirdi}${egrili.some((m) => m.kademeler.length > 1) ? ` ${metin.okumaDusuk}` : ''}`
      ) : (
        metin.okuma
      )
    ) : (
      <>
        <span>
          <b>{tam(gez)} m³/h</b>
        </span>
        {egrili.map((m) => {
          const basinc = egridenOku(m.kademeler, gez)
          return (
            <span key={m.sku}>
              {m.i + 1}: {basinc === null ? metin.aralikDisi : `${tam(basinc)} Pa`}
            </span>
          )
        })}
        <span>{metin.grafikten}</span>
      </>
    )

  return (
    <section className="kars-egri" data-karsilastir="egri" data-mobil={mobil ? '' : undefined} aria-label={metin.egriBaslik}>
      <SectionHeading baslik={metin.egriBaslik} />
      <p className="kars-alt">{metin.egriNot}</p>
      <div className="kars-giris">
        {alan('q')}
        {alan('p')}
        <Button
          tur="sade"
          onClick={() => {
            onIhtiyac(BOS_IHTIYAC)
            ilkGirdi.current?.focus()
          }}
        >
          {metin.temizle}
        </Button>
      </div>
      <Sonuc metin={metin} q={q.deger} p={p.deger} hazir={hazir} sonuclar={sonuclar} yaz={yaz} sayi={girdiYaz} listele={listele} />
      <div className="kars-eduz-kap">
        <div className="kars-eduz">
          <div>
            <div className="kars-graf">
              <div ref={kutu}>
                <svg
                  viewBox={`0 0 ${g.genislik} ${g.yukseklik}`}
                  role="img"
                  aria-label={doldur(metin.grafikAd, { modeller: egrili.map((m) => `${m.i + 1} ${m.ad}`).join(', ') })}
                  onPointerMove={gezin}
                  onPointerDown={gezin}
                  onPointerLeave={(e) => (e.pointerType === 'touch' ? undefined : setGez(null))}
                >
                  {g.yCizgileri.map((c) => (
                    <g key={`y${c.deger}`}>
                      <line x1={g.sol} x2={g.sag} y1={c.y} y2={c.y} stroke="hsl(var(--border-row))" />
                      <text x={g.sol - 6} y={c.y + 4} textAnchor="end">
                        {eksenYaz(c.deger)}
                      </text>
                    </g>
                  ))}
                  {g.xCizgileri.map((c) => (
                    <g key={`x${c.deger}`}>
                      <line y1={g.ust} y2={g.alt} x1={c.x} x2={c.x} stroke="hsl(var(--border-row))" />
                      <text x={c.x} y={g.alt + 16} textAnchor="middle">
                        {eksenYaz(c.deger)}
                      </text>
                    </g>
                  ))}
                  <text x={g.sag} y={g.yukseklik - 4} textAnchor="end" fontWeight={600}>
                    m³/h
                  </text>
                  <text x={g.sol - 6} y={13} textAnchor="end" fontWeight={600}>
                    Pa
                  </text>
                  {g.egriler.map((e) => {
                    const cizgi = { fill: 'none', stroke: soluk(e.i) ? 'hsl(var(--border-control))' : renk(e.i), strokeDasharray: EGRI_KESIK[e.i] }
                    return (
                      <g key={e.i}>
                        {e.dusuk === undefined ? null : <path data-dusuk={e.i} d={e.dusuk} strokeWidth={1} {...cizgi} />}
                        <path data-egri={e.i} d={e.yol} strokeWidth={EGRI_KALIN[e.i]} strokeLinejoin="round" {...cizgi} />
                      </g>
                    )
                  })}
                  {g.hat === undefined ? null : <path data-hat="" d={g.hat} fill="none" stroke="hsl(var(--text-body))" strokeWidth={1.5} strokeDasharray="5 5" />}
                  {g.rozetler.map((r) => (
                    <g key={r.i}>
                      <circle cx={r.x} cy={r.y} r={10} fill={soluk(r.i) ? 'hsl(var(--surface-inset))' : renk(r.i)} stroke="hsl(var(--surface-card))" strokeWidth={2} />
                      <text x={r.x} y={r.y + 4.5} textAnchor="middle" fontWeight={600} style={{ fill: `hsl(var(${soluk(r.i) ? '--text-body' : '--text-on-dark'}))` }}>
                        {r.i + 1}
                      </text>
                    </g>
                  ))}
                  {g.ihtiyac === undefined ? null : <line x1={g.ihtiyac.x} x2={g.ihtiyac.x} y1={g.ihtiyac.y} y2={g.alt} stroke="hsl(var(--primary-navy))" strokeDasharray="2 3" />}
                  {g.noktalar.map((n) =>
                    soluk(n.i) ? null : <circle key={n.i} data-nokta={n.i} cx={n.x} cy={n.y} r={6} fill="hsl(var(--action-terracotta))" stroke="hsl(var(--surface-card))" strokeWidth={2} />,
                  )}
                  {g.ihtiyac === undefined ? null : <circle data-ihtiyac="" cx={g.ihtiyac.x} cy={g.ihtiyac.y} r={5} fill="hsl(var(--surface-card))" stroke="hsl(var(--primary-navy))" strokeWidth={2} />}
                  {gez === null || gez > g.enCokQ ? null : (
                    <g pointerEvents="none">
                      <line x1={g.X(gez)} x2={g.X(gez)} y1={g.ust} y2={g.alt} stroke="hsl(var(--primary-navy))" />
                      {egrili.map((m) => {
                        const basinc = egridenOku(m.kademeler, gez)
                        return basinc === null ? null : <circle key={m.sku} cx={g.X(gez)} cy={g.Y(basinc)} r={4} fill={renk(m.i)} />
                      })}
                    </g>
                  )}
                </svg>
              </div>
            </div>
            <p className="kars-oku">{okuma}</p>
          </div>
          <ul className="kars-hkl">
            {hazir.map((m) => (
              <HukumSatiri key={m.sku} m={m} sonuc={sonuclar[m.i] ?? { hukum: 'egriyok' }} metin={metin} tam={tam} bir={girdiYaz} vurgulu={vurgu === m.i} onVurgu={setVurgu} />
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function Sonuc({
  metin,
  q,
  p,
  hazir,
  sonuclar,
  yaz,
  sayi,
  listele,
}: {
  metin: KarsilastirTabloMetni
  q: number | null
  p: number | null
  hazir: readonly HazirModel[]
  sonuclar: readonly ModelSonucu[]
  yaz: (m: HazirModel) => string
  sayi: (x: number) => string
  listele: (liste: readonly string[]) => string
}) {
  if (q === null || p === null) {
    return (
      <div className="kars-sonuc" role="status">
        <b>{metin.girin}</b>
        <span>{metin.girinAlt}</span>
      </div>
    )
  }
  const olan = (...h: Hukum[]): string[] => hazir.filter((m) => h.includes(sonuclar[m.i]?.hukum ?? 'egriyok')).map(yaz)
  const yeten = olan('yeter', 'buyuk')
  const ihtiyac = { q: sayi(q), p: sayi(p) }
  const oteki = ([
    [metin.sinirdaListe, olan('sinirda')],
    [metin.yetmeyenListe, olan('yetmez')],
    [metin.aralikDisiListe, olan('yok')],
    [metin.egrisizListe, olan('egriyok')],
  ] as const)
    .filter(([, liste]) => liste.length > 0)
    .map(([sablon, liste]) => doldur(sablon, { modeller: listele(liste) }))
  return (
    <div className="kars-sonuc" role="status">
      <b>{yeten.length === 0 ? doldur(metin.yetenYok, ihtiyac) : doldur(metin.yeten, { ...ihtiyac, modeller: listele(yeten) })}</b>
      {oteki.length === 0 ? null : <span>{oteki.join(' ')}</span>}
    </div>
  )
}

function HukumSatiri({ m, sonuc, metin, tam, bir, vurgulu, onVurgu }: { m: HazirModel; sonuc: ModelSonucu; metin: KarsilastirTabloMetni; tam: (x: number) => string; bir: (x: number) => string; vurgulu: boolean; onVurgu: (i: number | null) => void }) {
  const { hukum, nokta } = sonuc
  const egrisiz = hukum === 'egriyok'
  const etiket: Record<Hukum, readonly [simge: string, yazi: string] | null> = {
    yeter: ['✓', metin.yeter],
    buyuk: ['✓', metin.yeter],
    sinirda: ['', metin.sinirda],
    yetmez: ['✗', metin.yetmez],
    yok: ['', metin.degerlendirilemedi],
    egriyok: ['', metin.egrisiYok],
    bekle: null,
  }
  const aciklama = (): string => {
    if (egrisiz) return metin.hkEgriYok
    if (hukum === 'bekle') return m.kademeler.length > 1 ? doldur(metin.hkKademe, { n: String(m.kademeler.length) }) : metin.girin
    if (nokta === undefined) return metin.hkAralik
    return [
      doldur(metin.hkSonuc, { q: bir(nokta.x.q), p: tam(nokta.x.p ?? 0), oran: bir(oranYuzde(nokta.r)) }),
      ...(m.kademeler.length > 1 ? [doldur(metin.hkHiz, { ad: nokta.ad })] : []),
      ...(hukum === 'buyuk' ? [metin.hkBuyuk] : []),
      ...(hukum === 'sinirda' ? [metin.hkSinir] : []),
    ].join(' ')
  }
  const h = etiket[hukum]
  return (
    <li
      className="kars-hk"
      data-h={hukum}
      data-on={vurgulu ? '' : undefined}
      onPointerEnter={(e) => (e.pointerType === 'touch' || egrisiz ? undefined : onVurgu(m.i))}
      onPointerLeave={(e) => (e.pointerType === 'touch' ? undefined : onVurgu(null))}
    >
      <span className="kars-hk-bas">
        <ModelNo i={m.i} egrisiz={egrisiz} />
        {egrisiz ? null : (
          <svg width="28" height="10" aria-hidden="true">
            <line x1={0} x2={28} y1={5} y2={5} stroke={renk(m.i)} strokeWidth={EGRI_KALIN[m.i]} strokeDasharray={EGRI_KESIK[m.i]} />
          </svg>
        )}
        <span>{m.ad}</span>
      </span>
      {h === null ? null : (
        <span className="kars-hkm">
          {h[0] === '' ? null : <span aria-hidden="true">{h[0]} </span>}
          {h[1]}
        </span>
      )}
      <p>{aciklama()}</p>
    </li>
  )
}
