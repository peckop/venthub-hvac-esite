'use client'

import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import { otoBaglanti, type KatalogBaglantisi } from './otoBaglanti'

/* TermText · Terim açıklamalı metin. Tanımlı terimin metindeki ilk geçişi noktalı alt çizgili düğme olur; basınca (farede üstüne gelince de)
 * tek cümle tanım + isteğe bağlı rehber bağlantısı. Tanım kapalıyken de DOM'da (SEO). Esc, dışarı basma ve odağın çıkması kapatır. */
export interface TermTextTerim {
  terim: string
  /** Aynı anlama gelen yazımlar. */
  esler?: string[]
  tanim: string
  href?: string
  hrefMetin?: string
}
export interface TermTextProps {
  dil?: 'TR' | 'EN'
  /** Bulunulan sayfanın kimliği (kendine bağlantı verilmez). */
  haric?: string
  /** Düz parçalardaki katalog adlarının adresleri. */
  baglantilar?: KatalogBaglantisi[]
  metin: string
  terimler?: TermTextTerim[]
  as?: 'span' | 'p' | 'div'
  style?: React.CSSProperties
}

const HARF = /[\p{L}\p{N}]/u
const sinir = (c: string | undefined) => !c || !HARF.test(c)

/** Uzunluğu koruyan küçültme ('İ' en yerelinde iki kod birimine açılır; indeksler kaymasın). */
const kucult = (s: string, yerel: string) => Array.from(s, (c) => c.toLocaleLowerCase(yerel).slice(0, c.length)).join('')

/** Her terimin (ya da eşinin) kelime olarak ilk geçişi; çakışanlardan ilk tanımlanan kalır. */
function eslesmeler(s: string, terimler: TermTextTerim[], yerel: string) {
  const low = kucult(s, yerel)
  const bul: Array<{ i: number; n: number; t: TermTextTerim }> = []
  for (const t of terimler) {
    let en = -1, uz = 0
    for (const a of [t.terim, ...(t.esler || [])].filter(Boolean)) {
      const al = kucult(a, yerel)
      let i = low.indexOf(al)
      while (i >= 0 && !(sinir(low[i - 1]) && sinir(low[i + al.length]))) i = low.indexOf(al, i + 1)
      if (i >= 0 && (en < 0 || i < en)) { en = i; uz = a.length }
    }
    if (en >= 0 && !bul.some((b) => en < b.i + b.n && b.i < en + uz)) bul.push({ i: en, n: uz, t })
  }
  return bul.sort((a, b) => a.i - b.i)
}

export function TermText({ metin = '', terimler = [], as = 'span', dil = 'TR', haric, baglantilar, style }: TermTextProps) {
  const [acik, setAcik] = React.useState<number | null>(null)
  const kok = React.useRef<HTMLElement | null>(null)
  const onEk = React.useId()
  React.useEffect(() => {
    if (acik == null) return undefined
    const disari = (e: PointerEvent) => { if (kok.current && !kok.current.contains(e.target as Node)) setAcik(null) }
    const tus = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const yer = kok.current?.querySelector(`[data-terim="${acik}"]`)
      if (yer?.contains(document.activeElement)) yer.querySelector('button')?.focus()
      setAcik(null)
    }
    document.addEventListener('pointerdown', disari)
    document.addEventListener('keydown', tus)
    return () => { document.removeEventListener('pointerdown', disari); document.removeEventListener('keydown', tus) }
  }, [acik])
  if (!metin) return null

  const oto = (x: string, key: string) => <React.Fragment key={key}>{otoBaglanti(x, { baglantilar, haric, dil })}</React.Fragment>
  const parca: React.ReactNode[] = []
  let p = 0
  eslesmeler(metin, terimler, dil === 'EN' ? 'en' : 'tr-TR').forEach((b, k) => {
    if (b.i > p) parca.push(oto(metin.slice(p, b.i), 'o' + k))
    const on = acik === k
    const id = onEk + 'terim-' + k
    const adres = guvenliAdres(b.t.href)
    parca.push(
      <span
        key={'t' + k}
        data-terim={k}
        style={{ position: 'relative', display: 'inline' }}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') setAcik(k) }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAcik((v) => (v === k ? null : v)) }}
        onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setAcik((v) => (v === k ? null : v)) }}
      >
        <button type="button" aria-expanded={on} aria-describedby={id} onClick={() => setAcik(on ? null : k)} style={{ position: 'relative', whiteSpace: 'nowrap', font: 'inherit', color: 'inherit', background: 'none', border: 0, padding: 0, margin: 0, cursor: 'help', textDecoration: 'underline dotted', textDecorationThickness: '1.5px', textUnderlineOffset: '3px', textDecorationColor: 'hsl(var(--primary-navy))' }}>
          <span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', minWidth: '100%', width: 'var(--bosluk-24)', height: 'var(--bosluk-24)', transform: 'translate(-50%,-50%)' }}></span>
          {metin.slice(b.i, b.i + b.n)}
        </button>
        <span id={id} role="tooltip" style={on ? { position: 'absolute', left: 0, top: 'calc(100% + 8px)', zIndex: 20, width: 'min(330px, calc(80vw + 30px))', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', padding: 'var(--bosluk-12) var(--bosluk-14)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', borderRadius: 'var(--radius-kucuk)', boxShadow: '0 12px 30px hsl(var(--primary-navy) / .18)', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 400, lineHeight: 1.5, color: 'hsl(var(--text-strong))', textAlign: 'left', whiteSpace: 'normal' } : { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>
          {/* kartla terim arasındaki 8 px boşluk köprü: fare karta inerken kart kapanmaz */}
          {on ? <span aria-hidden="true" data-terim-kopru="" style={{ position: 'absolute', left: 0, right: 0, bottom: '100%', height: 'calc(8px + var(--cizgi-ince))' }} /> : null}
          <b style={{ color: 'hsl(var(--primary-navy))' }}>{b.t.terim}</b>
          <span>{b.t.tanim}</span>
          {adres ? (
            <a href={adres} tabIndex={on ? undefined : -1} style={{ position: 'relative', alignSelf: 'flex-start', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>
              <span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'max(100%, var(--hedef-min))', height: 'var(--hedef-min)', transform: 'translate(-50%, -50%)' }}></span>
              {b.t.hrefMetin || '→'}
            </a>
          ) : null}
        </span>
      </span>,
    )
    p = b.i + b.n
  })
  if (p < metin.length) parca.push(oto(metin.slice(p), 'son'))
  const Etiket = as as 'div'
  return <Etiket ref={kok as React.RefObject<HTMLDivElement | null>} style={style}>{parca}</Etiket>
}
