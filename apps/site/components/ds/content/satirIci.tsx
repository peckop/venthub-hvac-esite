import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'

/* Yazı gövdesinin satır içi biçimi: **kalın**, [metin](vh:tür/anahtar | https:…) bağlantısı, [n] kaynak numarası (üst simge).
 * Metin React düğümü olarak çizilir; ham HTML yorumlanmaz. `vh:` anahtarı `vhAdres`ten çözülür, çözülemeyen ya da güvensiz adres düz yazı kalır. */
export type VhAdres = Record<string, string>

const BICIM = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((vh:[^)\s]+|https?:[^)\s]+)\)/g
const KAYNAK_NO = /\s?((?:\[\d+\])+)(?!\()/g

function Satir({ x, vhAdres }: { x: string; vhAdres?: VhAdres }) {
  const o: React.ReactNode[] = []
  let i = 0
  let k = 0
  for (const m of x.matchAll(BICIM)) {
    if (m.index > i) o.push(x.slice(i, m.index))
    const [tum, kalin, ad = '', hedef = ''] = m
    if (kalin != null) o.push(<b key={k++} style={{ color: 'hsl(var(--text-strong))' }}>{kalin}</b>)
    else {
      const adres = guvenliAdres(hedef.startsWith('vh:') ? vhAdres?.[hedef] : hedef)
      o.push(adres ? <a key={k++} href={adres} rel={hedef.startsWith('vh:') ? undefined : 'noopener noreferrer'} style={{ color: 'hsl(var(--primary-navy))', textDecoration: 'underline', textUnderlineOffset: '2px' }}>{ad}</a> : ad)
    }
    i = m.index + tum.length
  }
  if (i < x.length) o.push(x.slice(i))
  return <>{o}</>
}

export function Ref({ x, vhAdres }: { x?: string | null; vhAdres?: VhAdres }) {
  const s = String(x || '')
  const o: React.ReactNode[] = []
  let i = 0
  let k = 0
  for (const m of s.matchAll(KAYNAK_NO)) {
    if (m.index > i) o.push(<Satir key={'s' + k++} x={s.slice(i, m.index)} vhAdres={vhAdres} />)
    o.push(<sup key={k++} style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--size-overline)', color: 'hsl(var(--brand-cyan-ink))', marginLeft: '2px' }}>{'[' + (m[1]?.match(/\d+/g) || []).join(', ') + ']'}</sup>)
    i = m.index + m[0].length
  }
  if (i < s.length) o.push(<Satir key={'s' + k++} x={s.slice(i)} vhAdres={vhAdres} />)
  return <>{o}</>
}

export const BASLIK_STILI: React.CSSProperties = { margin: 0, fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--text-strong))' }
export const KUCUK_STILI: React.CSSProperties = { fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }
