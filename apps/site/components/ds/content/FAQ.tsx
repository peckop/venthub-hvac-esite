'use client'

import React from 'react'
import { ExpandRow } from '../button/ExpandRow'
import { otoBaglanti, type KatalogBaglantisi } from './otoBaglanti'
import { SectionHeading } from './SectionHeading'

/* FAQ — Sık sorulan sorular (Site S5 SSS bloğu). Kart yok; en çok 760 px. Satır ExpandRow (numara 01, 02 …; numarali=false ile numarasız).
 * Cevabı olmayan soru çizilmez (K7). Cevaplar kapalıyken de sunucu çıktısında (SEO). Metin cevapta "- " ile başlayan satırlar madde olur. */
export interface FAQSoru {
  soru: string
  cevap: React.ReactNode
}
export interface FAQProps {
  baslik?: string
  alt?: string
  sorular: FAQSoru[]
  /** Bir soru açılınca öteki kapanır. */
  tekAcik?: boolean
  /** İlk soru açık başlar. */
  ilkAcik?: boolean
  numarali?: boolean
  /** Bulunulan sayfanın kimliği: cevaptaki öteki katalog adları bağlanır, bu bağlanmaz. */
  haric?: string
  /** Cevaptaki katalog adlarının adresleri. */
  baglantilar?: KatalogBaglantisi[]
  dil?: 'TR' | 'EN'
  style?: React.CSSProperties
}

/** "- " ile başlayan ardışık satırlar tek listeye toplanır. */
function paragraflar(cevap: string): Array<string | string[]> {
  const out: Array<string | string[]> = []
  for (const x of cevap.split('\n').map((s) => s.trim()).filter(Boolean)) {
    const son = out[out.length - 1]
    if (!x.startsWith('- ')) out.push(x)
    else if (Array.isArray(son)) son.push(x.slice(2))
    else out.push([x.slice(2)])
  }
  return out
}

export function FAQ({ baslik, alt, sorular = [], tekAcik = false, ilkAcik = false, numarali = true, haric, baglantilar, dil, style }: FAQProps) {
  const gor = sorular.filter((s) => s && s.soru && s.cevap)
  const [acik, setAcik] = React.useState<Record<number, boolean>>(ilkAcik ? { 0: true } : {})
  if (!gor.length) return null
  const bagla = (x: React.ReactNode) => otoBaglanti(x, { baglantilar, haric, dil })
  const govde = (cevap: React.ReactNode) => {
    if (typeof cevap !== 'string' || !cevap.includes('\n')) return bagla(cevap)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        {paragraflar(cevap).map((o, j) => (Array.isArray(o)
          ? <ul key={j} style={{ margin: 0, paddingLeft: 'var(--bosluk-20)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>{o.map((li, k) => <li key={k}>{bagla(li)}</li>)}</ul>
          : <p key={j} style={{ margin: 0 }}>{bagla(o)}</p>))}
      </div>
    )
  }
  return (
    <section lang={dil ? dil.toLowerCase() : undefined} style={{ width: '100%', maxWidth: 'var(--okuma-max)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', fontFamily: 'var(--font-sans)', ...style }}>
      {baslik ? <SectionHeading baslik={baslik} alt={alt} /> : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0, borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
        {gor.map((s, i) => (
          <ExpandRow key={i} no={numarali ? String(i + 1).padStart(2, '0') : undefined} baslik={s.soru} acik={!!acik[i]} onDegisim={(v) => setAcik((o) => (tekAcik ? { [i]: v } : { ...o, [i]: v }))}>{govde(s.cevap)}</ExpandRow>
        ))}
      </div>
    </section>
  )
}
