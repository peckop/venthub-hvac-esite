'use client'

import React from 'react'
import { SectionHeading } from '../content/SectionHeading'
import { OlcuBaglam } from '../shell/KiyasBaglam'
import { olcuBagla } from '../data/olcu'

/* SeriesArticle — ürün ailesi sayfasının "ürünleri" bölümündeki seri makalesi (şartname AL-28..30, prototip Aile.dc.html:24).
 * Bir seri bir makale: üstte ince çizgi; yanında fotoğraf paneli (varsa), metin yanda; masaüstünde satır sırası serilerde dönüşümlü (`ters`).
 * Başlık SectionHeading vurgu (seviye 3, sıra no etiketi); altında tek cümle özet, 3 sayı şeridi (debi · basınç · ses), isteğe bağlı sınır kutusu
 * ve "incele →" bağlantısı. Parça yazı tutmaz: ad, özet, sayı ve etiketler çağıranın sözlüğünden gelir; özet düğümü çağıranda TermText ile sarılabilir. */
export interface SeriesArticleSayi {
  /** Değer ve birim: "200–2.590 m³/h". */
  v: string
  /** Etiket: "Debi". */
  e: string
}

export interface SeriesArticleProps {
  /** Bağlantı çapası: kapaktaki seri kartı `#seri-<id>` ile buraya gelir. */
  id?: string
  /** Sıra etiketi (başlığın üstünde): "01". */
  no?: string
  ad: string
  /** Tek cümlelik özet (düğüm: TermText olabilir). */
  ozet?: React.ReactNode
  /** Tam üç sayı: debi aralığı, en yüksek basınç, en düşük ses. */
  sayilar?: SeriesArticleSayi[]
  /** Fotoğraf düğümü (MedyaImg); verilmezse fotoğraf paneli çizilmez, metin tam genişlik. */
  foto?: React.ReactNode
  /** 'foto' ürün fotoğrafı: görsel 0,8 ölçekle (prototip data-al-foto); 'cizim' çizim/motor görseli: ölçek yok. Varsayılan 'foto'. */
  fotoTur?: 'foto' | 'cizim'
  /** Masaüstünde fotoğraf sağda, metin solda (dönüşümlü sıra). Telefonda yok sayılır: fotoğraf üstte. */
  ters?: boolean
  /** Sınır kutusu (VerdictBox düğümü); aile kipinde verilmez. */
  sinir?: React.ReactNode
  /** "Seriyi incele →" bağlantısı; href yoksa çizilmez. */
  incele?: { etiket: string; href: string; onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void }
  /** Telefon boyu; verilmezse kabuğun ölçü bağlamından. */
  mobil?: boolean
  style?: React.CSSProperties
}

export function SeriesArticle({ id, no, ad, ozet, sayilar = [], foto, fotoTur = 'foto', ters = false, sinir, incele, mobil, style }: SeriesArticleProps) {
  const MOB = React.useContext(OlcuBaglam)
  const m = mobil ?? MOB
  const sayi = sayilar.slice(0, 3)
  return (
    <article
      id={id}
      data-al-seri=""
      data-ters={ters ? '1' : '0'}
      style={{
        scrollMarginTop: 'var(--capa-pay)',
        display: 'flex',
        flexDirection: ters && !m ? 'row-reverse' : 'row',
        flexWrap: 'wrap',
        gap: 'var(--bosluk-24) var(--bosluk-40)',
        alignItems: 'center',
        paddingTop: 'var(--bosluk-28)',
        borderTop: '1px solid hsl(var(--border-row))',
        fontFamily: 'var(--font-sans)',
        color: 'hsl(var(--text-strong))',
        ...style,
      }}
    >
      {foto ? (
        <div style={{ flex: '1 1 280px', minWidth: 0, display: 'grid', placeItems: 'center', padding: 'var(--bosluk-24)', boxSizing: 'border-box', minHeight: 260, borderRadius: 'var(--radius-kart, var(--bosluk-16))', background: 'hsl(var(--surface-subtle))' }}><div data-al-foto={fotoTur} style={{ display: 'grid', placeItems: 'center', transform: fotoTur === 'foto' ? 'scale(0.8)' : 'none' }}>{foto}</div></div>
      ) : null}
      <div style={{ flex: '1.3 1 320px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
        <SectionHeading vurgu seviye={3} etiket={no} baslik={ad} mobil={m} />
        {ozet ? <p data-al-ozet="" style={{ margin: 0, fontSize: m ? 'var(--size-body-small)' : 'var(--size-editorial)', lineHeight: 'var(--lh-editorial)', color: 'hsl(var(--text-strong))', textWrap: 'pretty', maxWidth: 'var(--okuma-max)' }}>{ozet}</p> : null}
        {sayi.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: m ? 'repeat(3, auto)' /* URN-422 (10, 17): telefonda eşit üçte bir (~106 px) "2.740 m³/h", "25,0 dB(A)" değerini sığdırmıyordu; sütun içeriğe göre */ : 'repeat(3, minmax(0, 1fr))', gap: 'var(--bosluk-12)', borderTop: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))', paddingTop: 'var(--bosluk-12)' }}>
            {sayi.map((n) => (
              <div key={n.e} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}>
                <b style={{ fontSize: 'var(--size-h3)', fontVariantNumeric: 'tabular-nums' }}>{olcuBagla(n.v) /* URN-422 (10): "200–2.740 m³/h" birim ikinci satıra düşmez */}</b>
                <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{n.e}</span>
              </div>
            ))}
          </div>
        ) : null}
        {sinir}
        {incele && incele.href ? (
          <a href={incele.href} onClick={incele.onClick} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', fontWeight: 600, color: 'hsl(var(--primary-navy))', textDecoration: 'none' }}>{incele.etiket}</a>
        ) : null}
      </div>
    </article>
  )
}
