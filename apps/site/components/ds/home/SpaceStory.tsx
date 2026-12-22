'use client'

import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import { MedyaImg } from '../photo/MedyaImg'
import { tarayiciyaBirak } from './kartBaglanti'

/* SpaceStory — mekân tanıtımı: fotoğraf · üst satır · sorun (başlık) · çözüm · düğme. Görsel yoksa kesik çizgili yer tutucu.
 * Mobil: görsel üstte. ters: görsel sağda. tam: yüksek çözünürlüklü fotoğraf kenardan kenara, metin derin petrol degrade üstünde. */
export interface SpaceStoryProps {
  ust?: string
  baslik: string
  metin?: string
  dugme?: { ad: string; href?: string; onClick?: (e: React.MouseEvent) => void }
  gorsel?: string | null
  gorselAlt?: string
  /** Görsel yokken yer tutucu yazısı ("Mekân fotoğrafı"). */
  yerTutucu?: string
  ters?: boolean
  tam?: boolean
  mobil?: boolean
  /** Sayfanın ilk görünen başlığı bu ise etiket h1 olur (görünüş değişmez; varsayılan h2). */
  h1?: boolean
  style?: React.CSSProperties
}

export function SpaceStory({ ust, baslik, metin: govde, dugme, gorsel, gorselAlt, yerTutucu, ters = false, tam = false, mobil = false, h1 = false, style }: SpaceStoryProps) {
  const Baslik = h1 ? 'h1' : 'h2'
  const [hv, setHv] = React.useState(false)
  const foto = guvenliAdres(gorsel)
  /* koyu: fotoğraf üstünde beyaz yazı; açık: petrol */
  const dugmeEl = (koyu: boolean) => {
    if (!dugme) return null
    const ana = koyu ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))'
    const dolu = koyu ? 'hsl(var(--surface-card))' : 'hsl(var(--primary-navy))'
    const doluYazi = koyu ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-on-dark))'
    const { onClick } = dugme
    return (
      <a href={guvenliAdres(dugme.href) || '#'} onClick={onClick ? (e) => { if (tarayiciyaBirak(e)) return; e.preventDefault(); onClick(e) } : undefined} onMouseEnter={() => setHv(true)} onMouseLeave={() => setHv(false)} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-20)', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid ' + ana, background: hv ? dolu : 'transparent', color: hv ? doluYazi : ana, fontSize: 'var(--size-body-small)', fontWeight: 600, whiteSpace: 'nowrap', textDecoration: 'none', transition: 'background-color var(--hareket-hizli) var(--hareket-egri), color var(--hareket-hizli) var(--hareket-egri)' }}>
        {dugme.ad}
        <span aria-hidden="true">→</span>
      </a>
    )
  }
  const ustStili: React.CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase' }
  if (tam && foto) {
    return (
      <section style={{ position: 'relative', isolation: 'isolate', overflow: 'hidden', minHeight: mobil ? '440px' : '540px', borderRadius: mobil ? 0 : 'var(--radius-kart-buyuk)', margin: mobil ? '0 calc(-1 * var(--space-page-mobile))' : 0, display: 'flex', alignItems: 'flex-end', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-on-dark))', ...style }}>
        <MedyaImg src={foto} alt={gorselAlt || ''} loading="lazy" style={{ position: 'absolute', inset: 0, zIndex: -2, width: '100%', height: '100%', objectFit: 'cover' }} />
        <span aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -1, background: mobil ? 'linear-gradient(0deg, hsl(var(--surface-deep) / 0.94) 0%, hsl(var(--surface-deep) / 0.7) 45%, transparent 80%)' : 'linear-gradient(90deg, hsl(var(--surface-deep) / 0.94) 0%, hsl(var(--surface-deep) / 0.84) 42%, hsl(var(--surface-deep) / 0.4) 66%, transparent 86%)' }}></span>
        {/* UA-73 (kabul turu A): prototipte bu kutu content-box'tır (sayfada global border-box yok), `max-width` yalnız içeriği sınırlar, dolgu dışarıdan eklenir
            (başlık 425,6 px, 3 satır). Önizleme preflight'ı border-box yapınca içerik dolgu kadar (112 px) daralıyordu (313,6 px, 4 satır). */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', maxWidth: mobil ? '100%' : 'min(40ch, 46%)', boxSizing: mobil ? undefined : 'content-box', padding: mobil ? 'var(--bosluk-24) var(--space-page-mobile)' : 'var(--bosluk-48) var(--bosluk-56, 56px)' }}>
          {ust ? <span style={{ ...ustStili, color: 'hsl(var(--text-on-dark-muted))' }}>{ust}</span> : null}
          <Baslik style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-h2-mobil)' : 'var(--size-h1)', fontWeight: 'var(--weight-h1)', letterSpacing: '-0.025em', lineHeight: 1.1, textWrap: 'balance' }}>{baslik}</Baslik>
          {govde ? <p style={{ margin: 0, fontSize: mobil ? 'var(--size-body)' : 'var(--size-editorial)', lineHeight: 1.55, color: 'hsl(var(--text-on-dark))', textWrap: 'pretty' }}>{govde}</p> : null}
          {dugmeEl(true)}
        </div>
      </section>
    )
  }
  const fotoEl = (
    <div style={{ position: 'relative', minWidth: 0, aspectRatio: mobil ? '4 / 3' : '5 / 4', borderRadius: 'var(--radius-kart)', overflow: 'hidden', background: foto ? 'hsl(var(--surface-inset))' : 'hsl(var(--surface-subtle))', border: foto ? 0 : 'var(--cizgi-orta) dashed hsl(var(--border-control))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {foto ? <MedyaImg src={foto} alt={gorselAlt || ''} loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-muted))' }}>{yerTutucu}</span>}
    </div>
  )
  return (
    <section style={{ display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : ters ? 'minmax(0,6fr) minmax(0,5fr)' : 'minmax(0,5fr) minmax(0,6fr)', gap: mobil ? 'var(--bosluk-16)' : 'var(--bosluk-48)', alignItems: 'center', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      {ters && !mobil ? null : fotoEl}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', minWidth: 0, maxWidth: '52ch' }}>
        {ust ? <span style={{ ...ustStili, color: 'hsl(var(--primary-navy))' }}>{ust}</span> : null}
        <Baslik style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-h2-mobil)' : 'var(--size-h2)', fontWeight: 'var(--weight-h1)', letterSpacing: '-0.02em', lineHeight: 1.15, textWrap: 'balance' }}>{baslik}</Baslik>
        {govde ? <p style={{ margin: 0, fontSize: 'var(--size-editorial)', lineHeight: 1.6, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{govde}</p> : null}
        {dugmeEl(false)}
      </div>
      {ters && !mobil ? fotoEl : null}
    </section>
  )
}
