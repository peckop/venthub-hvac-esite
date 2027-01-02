import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import { Chip } from '../surface/Chip'
import { Ayar, Cetvel, Gorsel, Kontrol, Yol } from './ArticleEtkilesim'
import { BASLIK_STILI, Ref, type VhAdres } from './satirIci'

/* ArticleBody — Yazı gövdesi (S5 uzun yazı): Rehber yazısının blokları tek parçadan.
 * Düz (sunucuda): p · h3 · ul / ol ([kalın baş, metin]) · tablo (ilk sütun sabit) · kisaca · adim (bölüme atlar) · bag (ilgili ürün çipleri).
 * Etkileşimli (ArticleEtkilesim, istemci): ayar · cetvel · yol · kl (kontrol listesi) · gorsel (basınca tam ekran). Renk, yazı, köşe token. */
export interface ArticleBlok {
  /** p · h3 · ul · ol · kl · tablo · ayar · cetvel · yol · bag · kisaca · adim · gorsel. */
  t: string
  x?: string
  /** ul/ol/kl öğesi: metin ya da [kalın baş, metin]; kisaca/adim öğesi { x, bolum }. */
  li?: Array<string | [string, string] | { x: string; bolum: string }>
  /** kisaca: true → maddeler bağlantı değil, düz özet. */
  duz?: boolean
  src?: string
  alt?: string
  debi?: Array<string | number>
  debiAd?: string
  debiBirim?: string
  ilk?: string
  fark?: string
  whoIsaret?: Array<{ db: number; ad: string }>
  whoNot?: string
  uyari?: string
  kaynak?: string
  kesit?: string
  kesitAd?: string
  kademeAd?: string
  etk?: string[]
  birim?: string[]
  baslik?: string
  b?: string[]
  s?: string[][]
  /** cetvel: WHO işaretlerinin gösterileceği satır sıraları. */
  who?: number[]
  ogeler?: Array<{ id?: string; ad: string; kat?: string; tanim?: string; lp?: number[] }>
  kademeler?: string[]
  olcum?: string
}
export interface ArticleBodyProps {
  bloklar: ArticleBlok[]
  /** Arayüz sözcükleri: ds.kl-tamam, t.temizle, t.buyut, t.kapat. */
  metin?: Record<string, string | null>
  /** 'yol' bloğunda kesit görseli (blokta yoksa). */
  kesit?: string
  /** 'bag' bloğunda ilgili ürün çipleri. */
  ilgili?: Array<{ ad: string; href?: string }>
  ilgiliBaslik?: string
  /** Tablo satırı → seri/tür sayfası: ilk hücre yazısı → adres. Karşılığı olmayan satır düz kalır. */
  satirBaglari?: Record<string, string>
  /** Metindeki `vh:tür/anahtar` bağlantılarının adresleri. */
  vhAdres?: VhAdres
  mobil?: boolean
  style?: React.CSSProperties
}

const ATLA: React.CSSProperties = { display: 'flex', minHeight: 'var(--hedef-min)', boxSizing: 'border-box', textDecoration: 'none', color: 'hsl(var(--text-strong))', alignItems: 'flex-start' }
const UST_ETIKET: React.CSSProperties = { fontSize: 'var(--size-overline)', fontWeight: 700, letterSpacing: 'var(--track-overline, 0.08em)', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }
const NUMARA: React.CSSProperties = { flex: 'none', display: 'grid', placeItems: 'center', width: 'var(--rozet-no)', height: 'var(--rozet-no)', borderRadius: 'var(--radius-hap)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-caption)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }

type Oge = NonNullable<ArticleBlok['li']>[number]
const ogeAl = (it: Oge): [string, string] => (Array.isArray(it) ? it : ['', typeof it === 'string' ? it : it.x])
const atlamaOgeleri = (k: ArticleBlok) => (k.li || []).flatMap((it) => (typeof it === 'object' && !Array.isArray(it) ? [it] : []))

/** Kısaca satırında kaynak numarası yazılmaz (bölümde var). */
const temiz = (x: string) => x.replace(/\s*\[\d+(?:[,\s–-]+\d+)*\]/g, '').replace(/\s+([.,;:])/g, '$1').trim()

function Kisaca({ k }: { k: ArticleBlok }) {
  const metinStili: React.CSSProperties = { minWidth: 0, fontSize: 'var(--size-body)', lineHeight: 1.5, fontWeight: 600, paddingTop: 'var(--cizgi-kalin)' }
  return (
    <nav aria-label={k.baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-20) var(--bosluk-24)', borderRadius: 'var(--radius-kart-buyuk)', background: 'hsl(var(--p2-tint))', borderTop: 'var(--vurgu-ust)' }}>
      {k.baslik ? <span style={UST_ETIKET}>{k.baslik}</span> : null}
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        {atlamaOgeleri(k).map((it, j) => (
          <li key={j}>
            {k.duz ? (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-4) 0', color: 'hsl(var(--text-strong))' }}>
                <span aria-hidden="true" style={NUMARA}>{j + 1}</span>
                <span style={metinStili}>{temiz(it.x)}</span>
              </div>
            ) : (
              <a href={'#' + it.bolum} className="hover:underline" style={{ ...ATLA, gap: 'var(--bosluk-12)', padding: 'var(--bosluk-4) 0' }}>
                <span aria-hidden="true" style={NUMARA}>{j + 1}</span>
                <span style={metinStili}>{temiz(it.x)} <span aria-hidden="true" style={{ color: 'hsl(var(--primary-navy))' }}>→</span></span>
              </a>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

function Adim({ k, mobil }: { k: ArticleBlok; mobil: boolean }) {
  return (
    <nav aria-label={k.baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      {k.baslik ? <span style={UST_ETIKET}>{k.baslik}</span> : null}
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gridAutoFlow: mobil ? 'column' : undefined, gridAutoColumns: mobil ? 'minmax(200px, 72%)' : undefined, gridTemplateColumns: mobil ? undefined : 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--bosluk-8)', overflowX: mobil ? 'auto' : undefined, scrollSnapType: mobil ? 'x mandatory' : undefined, scrollbarWidth: 'none' }}>
        {atlamaOgeleri(k).map((it, j) => (
          <li key={j} style={{ scrollSnapAlign: 'start', minWidth: 0 }}>
            <a href={'#' + it.bolum} className="hover:underline" style={{ ...ATLA, gap: 'var(--bosluk-10)', height: '100%', padding: 'var(--bosluk-10) var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))' }}>
              <span aria-hidden="true" style={{ ...NUMARA, width: '28px', height: '28px', borderRadius: '50%' }}>{j + 1}</span>
              <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.4, fontWeight: 600, paddingTop: '4px' }}>{it.x}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}

function Tablo({ k, satirBaglari, vhAdres }: { k: ArticleBlok; satirBaglari?: Record<string, string>; vhAdres?: VhAdres }) {
  const b = k.b || []
  return (
    <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      {k.baslik ? <figcaption style={BASLIK_STILI}>{k.baslik}</figcaption> : null}
      <div tabIndex={0} role="region" aria-label={k.baslik || b[0]} style={{ overflowX: 'auto', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--size-caption)', lineHeight: 1.5 }}>
          <thead>
            <tr>{b.map((h, i) => <th key={i} scope="col" style={{ textAlign: 'left', padding: 'var(--bosluk-10) var(--bosluk-12)', fontWeight: 600, color: 'hsl(var(--text-body))', whiteSpace: 'nowrap', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', position: i ? undefined : 'sticky', left: 0, background: 'hsl(var(--surface-card))' }}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {(k.s || []).map((r, j) => (
              <tr key={j}>
                {r.map((c, i) => {
                  const adres = !i && satirBaglari && Object.hasOwn(satirBaglari, c) ? guvenliAdres(satirBaglari[c]) : undefined
                  return (
                    // `boxSizing: 'content-box'`: prototipte (Tailwind preflight yok) minWidth 110/140 İÇERİK genişliğidir, yatay padding eklenir (134/164 px); sitede global border-box
                    // bu iki sütunu 24 px dar bırakıyordu (375 px'te tablo 420,2 ↔ 468,2 px; bundle.js:29736-29800 ile satır satır aynı, tek fark kutu modeli).
                    <td key={i} style={{ boxSizing: 'content-box', verticalAlign: 'top', padding: adres ? '0 var(--bosluk-12)' : 'var(--bosluk-10) var(--bosluk-12)', minWidth: i ? '140px' : '110px', fontWeight: i ? 400 : 600, color: i ? 'hsl(var(--text-body))' : 'hsl(var(--text-strong))', borderTop: j ? 'var(--cizgi-ince) solid hsl(var(--border-row))' : 0, position: i ? undefined : 'sticky', left: 0, background: 'hsl(var(--surface-card))' }}>
                      {adres ? (
                        <a href={adres} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-4)', minHeight: 'var(--hedef-min)', color: 'hsl(var(--primary-navy))', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
                          <Ref x={c} />
                          <span aria-hidden="true">→</span>
                        </a>
                      ) : <Ref x={c} vhAdres={vhAdres} />}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

export function ArticleBody({ metin, bloklar = [], kesit, ilgili = [], ilgiliBaslik, satirBaglari, vhAdres, mobil = false, style }: ArticleBodyProps) {
  const p: React.CSSProperties = { margin: 0, maxWidth: 'var(--okuma-max)', fontSize: mobil ? 'var(--size-body)' : 'var(--size-body-large, 17px)', lineHeight: 1.65, color: 'hsl(var(--text-body))', textWrap: 'pretty' }
  const kalinBas = (bas: string) => (bas ? <b style={{ color: 'hsl(var(--text-strong))' }}>{bas + ' '}</b> : null)
  const blok = (k: ArticleBlok, i: number): React.ReactNode => {
    switch (k.t) {
      case 'p':
        return <p key={i} style={p}><Ref x={k.x} vhAdres={vhAdres} /></p>
      case 'h3':
        return <h3 key={i} style={{ ...BASLIK_STILI, fontSize: 'var(--size-editorial)', marginTop: 'var(--bosluk-8)' }}><Ref x={k.x} vhAdres={vhAdres} /></h3>
      case 'ul':
        return (
          <ul key={i} style={{ ...p, paddingLeft: 'var(--bosluk-20)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
            {(k.li || []).map((it, j) => { const [bas, x] = ogeAl(it); return <li key={j}>{kalinBas(bas)}<Ref x={x} vhAdres={vhAdres} /></li> })}
          </ul>
        )
      case 'ol':
        return (
          <ol key={i} style={{ ...p, listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column' }}>
            {(k.li || []).map((it, j) => {
              const [bas, x] = ogeAl(it)
              return (
                <li key={j} style={{ display: 'grid', gridTemplateColumns: 'var(--bosluk-28) minmax(0,1fr)', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-10) 0', borderTop: j ? 'var(--cizgi-ince) solid hsl(var(--border-row))' : 0 }}>
                  <span aria-hidden="true" style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--size-caption)', color: 'hsl(var(--brand-cyan-ink))', paddingTop: '3px' }}>{String(j + 1).padStart(2, '0')}</span>
                  <span>{kalinBas(bas)}<Ref x={x} vhAdres={vhAdres} /></span>
                </li>
              )
            })}
          </ol>
        )
      case 'kl':
        return <Kontrol key={i} k={k} metin={metin} vhAdres={vhAdres} />
      case 'tablo':
        return <Tablo key={i} k={k} satirBaglari={satirBaglari} vhAdres={vhAdres} />
      case 'kisaca':
        return k.li?.length ? <Kisaca key={i} k={k} /> : null
      case 'adim':
        return k.li?.length ? <Adim key={i} k={k} mobil={mobil} /> : null
      case 'gorsel':
        return k.src ? <Gorsel key={i} k={k} metin={metin} vhAdres={vhAdres} /> : null
      case 'ayar':
        return <Ayar key={i} k={k} vhAdres={vhAdres} />
      case 'cetvel':
        return <Cetvel key={i} k={k} vhAdres={vhAdres} />
      case 'yol':
        return <Yol key={i} k={k} kesit={kesit} metin={metin} vhAdres={vhAdres} />
      case 'bag':
        return ilgili.length ? (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
            {ilgiliBaslik ? <span style={{ ...UST_ETIKET, fontWeight: 600 }}>{ilgiliBaslik}</span> : null}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
              {ilgili.map((u, j) => <Chip key={j + ':' + u.ad} href={guvenliAdres(u.href)}>{u.ad + ' →'}</Chip>)}
            </div>
          </div>
        ) : null
      default:
        return null
    }
  }
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-18)', fontFamily: 'var(--font-sans)', ...style }}>{bloklar.map(blok)}</div>
}
