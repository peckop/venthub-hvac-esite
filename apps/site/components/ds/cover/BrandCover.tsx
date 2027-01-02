import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import { PhotoStage } from '../photo/PhotoStage'

/* BrandCover · Marka kapağı (11-07: masaüstü K-M3 çatı · telefon J-T1 şerit · ds-karar-2026-11-07-marka-kapak).
 * Kimlik sayfası: logo başlık yerinde (ad ekranda yazılmaz, h1 metninde kalır). Altında "kimdir" cümlesi + künye satırı + resmî site. Kapakta sayı ve düğme yok.
 * Masaüstü: logo → cümle → künye tek eksende; logodan inen çizgi dallara (ürün grupları ya da seriler) ayrılır. Bir sırada en çok 8 dal; fazlası eşit sıralara.
 * Telefon: logo, cümle, künye 2 × 2, site; dallar parmakla kayan şerit. Fotoğrafı olmayan dal boş sahneyle durur. Sunucu bileşeni: dallar bağlantıdır. */
export interface BrandCoverDal {
  id: string
  ad: string
  foto?: string | null
  href?: string
}
export interface BrandCoverProps {
  ad: string
  /** Yatay logo; verilirse başlığın yerine geçer. */
  logo?: string
  /** "Kimdir" cümlesi (kaynaklı). */
  cumle?: string
  /** Künye: Menşei · Kuruluş · Merkez · Grup (kaynaklı satırlar). */
  kunye?: Array<{ k: string; v: string }>
  web?: { href: string; ad?: string }
  dallar?: BrandCoverDal[]
  mobil?: boolean
  /** Küçük açıklama etiketi (ör. önizlemede "kaynak bekliyor"). */
  not?: string
  style?: React.CSSProperties
}

const CIZGI = 'hsl(var(--border-control))'
const GIZLI: React.CSSProperties = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }

export function BrandCover({ ad, logo, cumle, kunye = [], web, dallar = [], mobil = false, not, style }: BrandCoverProps) {
  const logoAdres = guvenliAdres(logo)
  const webAdres = guvenliAdres(web?.href)
  const baslik = (
    <h1 style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-h1-mobil)' : 'var(--size-h1)', fontWeight: 'var(--weight-h1)', letterSpacing: '-0.03em', lineHeight: 1.02, color: 'hsl(var(--primary-navy))' }}>
      {logoAdres ? (
        <>
          <img src={logoAdres} alt="" style={{ display: 'block', height: mobil ? 'var(--bosluk-44)' : 'var(--bosluk-80)', width: 'auto' }} />
          <span style={GIZLI}>{ad}</span>
        </>
      ) : ad}
    </h1>
  )
  const cumleEl = cumle ? <p style={{ margin: 0, fontSize: mobil ? 'var(--size-body)' : 'var(--size-editorial)', lineHeight: mobil ? 1.5 : 'var(--lh-editorial)', color: 'hsl(var(--text-strong))', maxWidth: '56ch', textAlign: mobil ? 'left' : 'center', textWrap: 'balance' }}>{cumle}</p> : null
  const webEl = web && webAdres ? <a href={webAdres} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{/* MRK-11: `a` inline-flex; ad ile ok TEK öğede kalır (prototip tek metin düğümü "ad ↗"). Ok doğrudan flex öğesi olursa önündeki boşluk satır sonu sayılıp silinir ve bağlantı ~4 px daralır. */}<span>{web.ad || web.href.replace(/^https?:\/\//, '')} <span aria-hidden="true">↗</span></span></a> : null
  const notEl = not ? <span style={{ alignSelf: mobil ? 'flex-start' : 'center', padding: 'var(--bosluk-2) var(--bosluk-8)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-inset))', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{not}</span> : null
  const dal = (d: BrandCoverDal, boy: number) => (
    <a key={d.id} href={guvenliAdres(d.href) || '#' + d.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--bosluk-6)', textAlign: 'center', textDecoration: 'none', color: 'hsl(var(--text-strong))', minHeight: 'var(--hedef-min)' }}>
      <PhotoStage src={d.foto} bos boy="kart" yukseklik={boy} sahneZemini={false} />
      <span style={{ fontSize: 'var(--size-caption)', fontWeight: 600, lineHeight: 1.3, textWrap: 'balance' }}>{d.ad}</span>
    </a>
  )
  const zemin: React.CSSProperties = { boxSizing: 'border-box', borderRadius: 'var(--bosluk-20)', background: 'linear-gradient(180deg, hsl(var(--surface-card)), hsl(var(--surface-subtle)))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontFamily: 'var(--font-sans)' }

  if (mobil) {
    return (
      <header data-vh-marka-kapak="" style={{ ...zemin, padding: 'var(--bosluk-20) var(--bosluk-16)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', overflow: 'hidden', ...style }}>
        {baslik}
        {cumleEl}
        {notEl}
        {kunye.length ? (
          <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 'var(--bosluk-8)' }}>
            {kunye.map((z) => (
              <div key={z.k} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', padding: 'var(--bosluk-10) var(--bosluk-12)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
                <dt style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{z.k}</dt>
                <dd style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 700 }}>{z.v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {webEl}
        {dallar.length ? <nav aria-label={ad} style={{ margin: '0 calc(-1 * var(--bosluk-16))', padding: '0 var(--bosluk-16)', display: 'grid', gridAutoFlow: 'column', gridAutoColumns: '120px', gap: 'var(--bosluk-8)', overflowX: 'auto', scrollbarWidth: 'none' }}>{dallar.map((d) => dal(d, 90))}</nav> : null}
      </header>
    )
  }

  const sat = dallar.length > 8 ? Math.ceil(dallar.length / 6) : 1
  const adet = Math.ceil(dallar.length / sat)
  const sira = Array.from({ length: sat }, (_, s) => dallar.slice(s * adet, (s + 1) * adet))
  return (
    <header data-vh-marka-kapak="" style={{ ...zemin, padding: 'var(--bosluk-36) var(--bosluk-36) var(--bosluk-28)', display: 'flex', flexDirection: 'column', ...style }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--bosluk-16)' }}>
        {baslik}
        {cumleEl}
        {notEl}
        {kunye.length || webEl ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 'var(--bosluk-6) var(--bosluk-10)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
            {kunye.map((z, i) => (
              <React.Fragment key={z.k}>
                {i ? <span aria-hidden="true">·</span> : null}
                <span style={{ display: 'inline-flex', gap: 'var(--bosluk-4)', alignItems: 'baseline' }}>
                  <span>{z.k}</span>
                  <b style={{ color: 'hsl(var(--text-strong))', fontWeight: 600 }}>{z.v}</b>
                </span>
              </React.Fragment>
            ))}
            {kunye.length && webEl ? <span aria-hidden="true">·</span> : null}
            {webEl}
          </div>
        ) : null}
      </div>
      {dallar.length ? (
        <nav aria-label={ad} style={{ display: 'flex', flexDirection: 'column' }}>
          {sira.map((F, s) => (
            <React.Fragment key={s}>
              <span aria-hidden="true" style={{ alignSelf: 'center', width: 'var(--cizgi-kalin)', height: s ? 'var(--bosluk-20)' : 'var(--bosluk-32)', background: CIZGI, marginTop: s ? 0 : 'var(--bosluk-20)' }}></span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + F.length + ', minmax(0, ' + (dallar.length <= 4 ? '180px' : '1fr') + '))', justifyContent: 'center', gap: 'var(--bosluk-8)' }}>
                {F.map((d, i) => (
                  <div key={d.id} style={{ position: 'relative', paddingTop: 'var(--bosluk-24)' }}>
                    <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: i === 0 ? '50%' : 'calc(-1 * var(--bosluk-4))', right: i === F.length - 1 ? '50%' : 'calc(-1 * var(--bosluk-4))', height: 'var(--cizgi-kalin)', background: CIZGI }}></span>
                    <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: '50%', width: 'var(--cizgi-kalin)', height: 'var(--bosluk-16)', background: CIZGI }}></span>
                    {dal(d, 110)}
                  </div>
                ))}
              </div>
              {s < sira.length - 1 ? <span aria-hidden="true" style={{ alignSelf: 'center', width: 'var(--cizgi-kalin)', height: 'var(--bosluk-12)', background: CIZGI }}></span> : null}
            </React.Fragment>
          ))}
        </nav>
      ) : null}
    </header>
  )
}
