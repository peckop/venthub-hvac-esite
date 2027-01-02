'use client'

import React from 'react'
import { Button } from '../button/Button'

/* YaziYanListe — Bilgi Merkezi yazısının yapışkan "İçindekiler" listesi (TSR-169, BM-66…BM-75): masaüstünde solda, 240 px (--yazi-yan), üstte --capa-pay'de yapışır, kendi içinde kayar.
 * Satır: numara (--brand-cyan-ink, tabular) + ad (en çok 2 satır, title) + okunduysa ✓; etkin satır: --p2-tint zemin + kiremit sol çizgi, aria-current. Satır en az --hedef-min.
 * Okundu sayacı ve "Baştan" yalnız en az bir bölüm okunduysa. Altta yapışkan şerit: tam genişlik dolu "Teklif iste" (sayfadaki TEK dolu kiremit, K5).
 * Etkin satır liste içinde ortalanır; kullanıcı listenin üstündeyse ya da son 4 sn içinde kaydırdıysa itilmez, satır zaten görünüyorsa kıpırdamaz.
 * Telefonda çizilmez (çağıran): yol bilgisi konum şeridindedir. Metinleri çağıran verir (sözlükten). Kaydırma takibi (hangi bölüm etkin) çağıranın: bu bileşen yalnız gösterir. */
export interface YaziYanOge {
  /** Bölüm kartının id'si (`#id` bağı). */
  id: string
  /** "01"… */
  no: string
  ad: string
  okundu?: boolean
}

export interface YaziYanListeProps {
  /** "İçindekiler". */
  baslik: string
  ogeler: readonly YaziYanOge[]
  /** Etkin satırın id'si. */
  etkin?: string | null
  /** Bir satıra basılınca (varsayılan bağ iptal edilir); çağıran sayfayı o karta kaydırır. */
  onGit: (id: string) => void
  /** "✓ 2 / 8 okundu"; boşsa sayaç ve Baştan çizilmez. */
  sayac?: string
  sifirla?: { ad: string; onClick: () => void }
  /** ✓ işaretinin erişilebilir adı ("Okundu"). */
  okunduEtiket: string
  /** Altta tam genişlik dolu düğme ("Teklif iste"); verilmezse şerit çizilmez. */
  eylem?: { ad: string; href?: string; onClick?: () => void }
  style?: React.CSSProperties
}

const SON_KAYDIRMA_PENCERESI = 4000

export function YaziYanListe({ baslik, ogeler, etkin, onGit, sayac, sifirla, okunduEtiket, eylem, style }: YaziYanListeProps) {
  const kapRef = React.useRef<HTMLElement | null>(null)
  const sonKullaniciKaydirmasi = React.useRef(0)
  const isaretle = React.useCallback(() => { sonKullaniciKaydirmasi.current = Date.now() }, [])
  React.useEffect(() => {
    const kap = kapRef.current
    if (!kap || !etkin) return
    const bag = [...kap.querySelectorAll<HTMLElement>('a[data-vh-yan-satir]')].find((a) => a.dataset.id === etkin)
    if (!bag || typeof kap.scrollTo !== 'function') return
    if (kap.matches(':hover') || Date.now() - sonKullaniciKaydirmasi.current < SON_KAYDIRMA_PENCERESI) return
    const r = bag.getBoundingClientRect()
    const kr = kap.getBoundingClientRect()
    if (r.top >= kr.top + 40 && r.bottom <= kr.bottom - 60) return
    kap.scrollTo({ top: Math.max(0, bag.offsetTop - kap.clientHeight / 2 + bag.offsetHeight / 2), behavior: 'smooth' })
  }, [etkin])
  return (
    <aside ref={kapRef} data-vh-yazi-yan="" onWheel={isaretle} onTouchMove={isaretle} aria-label={baslik} style={{ position: 'sticky', top: 'var(--capa-pay)', flex: '0 0 var(--yazi-yan)', maxHeight: 'calc(100vh - var(--capa-pay) - var(--bosluk-16))', overflowY: 'auto', overscrollBehavior: 'contain', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', ...style }}>
      <span style={{ fontSize: 'var(--size-overline)', fontWeight: 'var(--weight-overline)', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{baslik}</span>
      {sayac ? (
        <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
          {sayac}
          {sifirla ? <Button tur="baglanti" onClick={sifirla.onClick}>{sifirla.ad}</Button> : null}
        </span>
      ) : null}
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', borderLeft: 'var(--cizgi-kalin) solid hsl(var(--border-hairline))' }}>
        {ogeler.map((o) => {
          const bu = etkin === o.id
          return (
            <li key={o.id}>
              <a
                href={'#' + o.id}
                data-vh-yan-satir=""
                data-id={o.id}
                aria-current={bu ? 'true' : undefined}
                onClick={(e) => { e.preventDefault(); onGit(o.id) }}
                style={{ display: 'flex', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', alignItems: 'center', padding: 'var(--bosluk-4) var(--bosluk-12)', marginLeft: 'calc(-1 * var(--cizgi-kalin))', borderLeft: 'var(--cizgi-kalin) solid ' + (bu ? 'hsl(var(--action-terracotta))' : 'transparent'), background: bu ? 'hsl(var(--p2-tint))' : 'transparent', fontSize: 'var(--size-caption)', lineHeight: 1.35, color: 'hsl(var(--text-strong))', textDecoration: 'none' }}
              >
                <span style={{ flex: 'none', fontWeight: 700, color: 'hsl(var(--brand-cyan-ink))', fontVariantNumeric: 'tabular-nums' }}>{o.no}</span>
                <span title={o.ad} style={{ flex: '1 1 auto', minWidth: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{o.ad}</span>
                {o.okundu ? <span aria-label={okunduEtiket} style={{ flex: 'none', fontWeight: 700, color: 'hsl(var(--primary-navy))' }}>✓</span> : null}
              </a>
            </li>
          )
        })}
      </ol>
      {eylem ? (
        <div style={{ position: 'sticky', bottom: 0, padding: 'var(--bosluk-12) 0 var(--bosluk-4)', background: 'hsl(var(--surface-page))' }}>
          <Button tur="ana" tam href={eylem.href} onClick={eylem.onClick}>{eylem.ad}</Button>
        </div>
      ) : null}
    </aside>
  )
}
