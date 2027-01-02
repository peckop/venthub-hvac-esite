import React from 'react'
import { ExpandRow } from '../button/ExpandRow'
import { guvenliAdres } from '../listing/guvenliAdres'
import { SectionHeading } from './SectionHeading'

/* BrandStory · Marka tanıtımı: marka sayfasında "kimdir" sorusunun uzun cevabı. Paragraflar + kilometre taşları + kaynak listesi.
 * Her paragraf ve taş kaynak taşır; kaynaksız öğe çizilmez, hiçbiri yoksa bölüm çizilmez.
 * SEO: <section> + h2 + <p> + <ol> + <time>; schema.org Organization JSON-LD (ad, kuruluş yılı, site, açıklama). */
export interface BrandStoryItem {
  m: string
  k: string[]
}
export interface BrandStoryProps {
  baslik: string
  paragraf?: BrandStoryItem[]
  kilometre?: Array<BrandStoryItem & { y: string }>
  /** Kaynak listesinin başlığı (sözlükten). */
  kaynakBaslik: string
  /** JSON-LD için. */
  ad?: string
  web?: string
  kurulus?: string
  gorunum?: 'duz' | 'zengin'
  /** Başlığın üstündeki küçük etiket (zengin). */
  ust?: string
  /** Markanın bu sitedeki ürün alanları (zengin). */
  alanlar?: Array<{ ad: string; n?: string; href?: string }>
  alanBaslik?: string
  /** Kaynaklar listesi açık başlar (prototip marka sayfası: varsayılan açık, MRK-31). Varsayılan kapalı. */
  kaynakAcik?: boolean
  mobil?: boolean
  id?: string
  style?: React.CSSProperties
}

type Numarali<T> = T & { n: number[] }

export function BrandStory({ baslik, paragraf = [], kilometre = [], kaynakBaslik, ad, web, kurulus, gorunum = 'zengin', ust, alanlar = [], alanBaslik, kaynakAcik = false, mobil = false, id, style }: BrandStoryProps) {
  const P = paragraf.filter((x) => x && x.m && x.k && x.k.length)
  const K = kilometre.filter((x) => x && x.y && x.m && x.k && x.k.length)
  if (!P.length && !K.length) return null
  const KY: string[] = []
  const no = <T extends BrandStoryItem>(x: T): Numarali<T> => ({ ...x, n: x.k.map((u) => { let i = KY.indexOf(u); if (i < 0) { KY.push(u); i = KY.length - 1 } return i + 1 }) })
  const Pn = P.map(no)
  const Kn = K.map(no)
  const onEk = id || 'mk'
  const sup = (L: number[]) => (
    <sup style={{ marginLeft: 'var(--bosluk-2)', fontSize: 'var(--size-caption)', lineHeight: 0 }}>
      {L.map((n, i) => <React.Fragment key={n}>{i ? ',' : ''}<a href={'#' + onEk + '-k' + n} style={{ color: 'hsl(var(--brand-cyan-ink))', textDecoration: 'none' }}>{n}</a></React.Fragment>)}
    </sup>
  )
  const cz = 'hsl(var(--border-control))'
  const ld = { '@context': 'https://schema.org', '@type': 'Organization', name: ad, url: guvenliAdres(web), foundingDate: kurulus || undefined, description: P.map((x) => x.m).join(' ') }
  /* `<` kaçışlanır: metin script öğesini kapatamaz */
  const ldMetni = <script type="application/ld+json">{JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
  const kaynaklar = (
    <ExpandRow tur="kucuk" sonSatir="yok" acik={kaynakAcik} baslik={kaynakBaslik + ' · ' + KY.length}>
      <ol style={{ margin: 0, paddingLeft: 'var(--bosluk-20)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        {KY.map((u, i) => {
          const adres = guvenliAdres(u)
          const gorunen = u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
          return (
            <li key={u} id={onEk + '-k' + (i + 1)} style={{ overflowWrap: 'anywhere' }}>
              {adres ? <a href={adres} target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--brand-cyan-ink))' }}>{gorunen}</a> : gorunen}
            </li>
          )
        })}
      </ol>
    </ExpandRow>
  )

  if (gorunum === 'zengin') {
    /* Zengin görünüm: tonlu kart · solda öykü (ilk paragraf iri) + ürün alanları · sağda büyük yıllı kilometre taşları. */
    const tasEl = Kn.length ? (
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', borderLeft: 'var(--cizgi-kalin) solid hsl(var(--brand-cyan-ink) / 0.35)', paddingLeft: 'var(--bosluk-20)' }}>
        {Kn.map((x, i) => (
          <li key={i} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
            <span aria-hidden="true" style={{ position: 'absolute', left: 'calc(-1 * var(--bosluk-20) - var(--bosluk-6) - var(--cizgi-kalin) / 2)', top: 'var(--bosluk-12)', width: 'var(--bosluk-12)', height: 'var(--bosluk-12)', borderRadius: '50%', background: 'hsl(var(--brand-cyan-ink))' }}></span>
            <time style={{ fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-h2-mobil)' : 'var(--size-h1)', fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.02em', color: 'hsl(var(--primary-navy))', fontVariantNumeric: 'tabular-nums' }}>{x.y}</time>
            <span style={{ fontSize: 'var(--size-body)', lineHeight: 1.5, textWrap: 'pretty' }}>{x.m}{sup(x.n)}</span>
          </li>
        ))}
      </ol>
    ) : null
    const alanEl = alanlar.length ? (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
        {alanBaslik ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 'var(--weight-overline)', letterSpacing: 'var(--track-overline)', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{alanBaslik}</span> : null}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
          {alanlar.map((a) => (
            <li key={a.ad}>
              <a href={guvenliAdres(a.href) || '#'} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--rozet-boy-genis)', padding: '0 var(--bosluk-14)', borderRadius: 'var(--radius-hap)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', color: 'hsl(var(--text-strong))', fontSize: 'var(--size-body-small)', fontWeight: 600, textDecoration: 'none' }}>
                <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>
                {a.ad}
                {a.n ? <span style={{ fontWeight: 500, color: 'hsl(var(--text-body))' }}>{a.n}</span> : null}
              </a>
            </li>
          ))}
        </ul>
      </div>
    ) : null
    return (
      <section id={id} data-vh-marka-tanitim="" aria-label={baslik} style={{ display: 'flex', flexDirection: 'column', gap: mobil ? 'var(--bosluk-20)' : 'var(--bosluk-28)', padding: mobil ? 'var(--bosluk-20)' : 'var(--bosluk-40)', borderRadius: 'var(--radius-kart-buyuk)', background: 'hsl(var(--p2-tint))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
        <SectionHeading baslik={baslik} etiket={ust} mobil={mobil} />
        <div style={{ display: 'grid', gridTemplateColumns: mobil || !Kn.length ? 'minmax(0,1fr)' : 'minmax(0,1.5fr) minmax(0,1fr)', gap: mobil ? 'var(--bosluk-24)' : 'var(--bosluk-48)', alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-20)', minWidth: 0 }}>
            {Pn.map((x, i) => <p key={i} style={{ margin: 0, maxWidth: '60ch', fontFamily: i === 0 ? 'var(--font-baslik)' : undefined, fontSize: i === 0 ? (mobil ? 'var(--size-h3)' : 'var(--size-h2)') : 'var(--size-editorial)', fontWeight: i === 0 ? 700 : 400, lineHeight: i === 0 ? 1.3 : 'var(--lh-editorial)', letterSpacing: i === 0 ? '-0.01em' : undefined, color: i === 0 ? 'hsl(var(--primary-navy))' : undefined, textWrap: 'pretty' }}>{x.m}{sup(x.n)}</p>)}
            {alanEl}
          </div>
          {tasEl}
        </div>
        {kaynaklar}
        {ldMetni}
      </section>
    )
  }

  const nokta: React.CSSProperties = { position: 'absolute', width: 'var(--bosluk-12)', height: 'var(--bosluk-12)', borderRadius: '50%', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))', boxSizing: 'border-box' }
  const yil: React.CSSProperties = { display: 'block', fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)', fontWeight: 700, color: 'hsl(var(--primary-navy))', fontVariantNumeric: 'tabular-nums' }
  const yol = mobil ? (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', borderLeft: 'var(--cizgi-kalin) solid ' + cz, marginLeft: 'var(--bosluk-6)' }}>
      {Kn.map((x, i) => (
        <li key={i} style={{ position: 'relative', padding: '0 0 var(--bosluk-16) var(--bosluk-20)' }}>
          <span aria-hidden="true" style={{ ...nokta, left: 'calc(-1 * var(--bosluk-6) - var(--cizgi-kalin) / 2)', top: 'var(--bosluk-4)' }}></span>
          <time style={yil}>{x.y}</time>
          <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.45 }}>{x.m}{sup(x.n)}</span>
        </li>
      ))}
    </ol>
  ) : (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(' + Kn.length + ', minmax(0, 1fr))', gap: 'var(--bosluk-12)', maxWidth: 'calc(' + Kn.length + ' * 220px)' }}>
      {Kn.map((x, i) => (
        <li key={i} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', paddingTop: 'var(--bosluk-24)' }}>
          <span aria-hidden="true" style={{ position: 'absolute', top: 'var(--bosluk-6)', left: i === 0 ? 'var(--bosluk-6)' : 'calc(-1 * var(--bosluk-6))', right: i === Kn.length - 1 ? 'auto' : 'calc(-1 * var(--bosluk-6))', width: i === Kn.length - 1 ? 0 : undefined, height: 'var(--cizgi-kalin)', background: cz }}></span>
          <span aria-hidden="true" style={{ ...nokta, top: 0, left: 0 }}></span>
          <time style={yil}>{x.y}</time>
          <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.45, textWrap: 'pretty' }}>{x.m}{sup(x.n)}</span>
        </li>
      ))}
    </ol>
  )
  return (
    <section id={id} data-vh-marka-tanitim="" aria-label={baslik} style={{ display: 'flex', flexDirection: 'column', gap: mobil ? 'var(--bosluk-16)' : 'var(--bosluk-24)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      <SectionHeading baslik={baslik} mobil={mobil} />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: mobil ? 'var(--bosluk-20)' : 'var(--bosluk-36)', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', maxWidth: '64ch' }}>
          {Pn.map((x, i) => <p key={i} style={{ margin: 0, fontSize: i === 0 && !mobil ? 'var(--size-editorial)' : 'var(--size-body)', lineHeight: i === 0 && !mobil ? 'var(--lh-editorial)' : 1.6, textWrap: 'pretty' }}>{x.m}{sup(x.n)}</p>)}
        </div>
        {Kn.length ? <div style={{ paddingTop: mobil ? 0 : 'var(--bosluk-6)' }}>{yol}</div> : null}
      </div>
      {kaynaklar}
      {ldMetni}
    </section>
  )
}
