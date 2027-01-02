'use client'

import React from 'react'
import { ListeBaglam, OlcuBaglam, OnizlemeBaglam, ucurBul, uzunBas } from '../shell/KiyasBaglam'
import { CategoryCard } from './CategoryCard'
import { guvenliAdres, guvenliGorselCss } from './guvenliAdres'

/* SeriesCard — seri kartı (iş emri #14 D, Recep 10-25): CategoryCard kalıbı birebir — fotoğraf · "marka + kısa seri adı →" · "n model"; kartın tamamı basılır.
 * İkinci kopya değil: görünümü CategoryCard çizer, bu parça yalnız seri verisini ona çevirir (§1.1). Marka satırı ve "Aç →" düğmesi yok.
 * Kullanıldığı yerler: uygulama alanı bölümleri (ApplicationSection), ana sayfa "Uygulama alanlarından".
 * Mobilde yerinde açılır (mobil-kart-kesif 3 · 10-27): seri.modeller verilirse karta basınca sayfa değişmez; çap/model çipleri + seçilen model satırı (Ekle). Başlık "Seri sayfası →" bağlantısı. */
export interface SeriesCardSeri {
  slug: string
  /** Tam ad (title'da). */
  ad: string
  /** Ekrandaki kısa ad ("Lineo Quiet") veriden gelir; verilmezse `ad` gösterilir. Parça ad kısaltmaz (dil bağımlı kural, iş emri #3). */
  kisaAd?: string
  /** Ekranda büyük harf (sayfa diline göre). */
  marka?: string
  modelSayisi?: number
  foto?: string | null
  /** Seri 2+ serili bir ürün ailesindeyse true: "Aç →" simgesi ürün ailesi (14b). */
  ailede?: boolean
  /** Mobil yerinde açılır: çip etiketi (Ø150), alt (550 m³/h). Verilirse karta basınca sayfa değişmez. */
  modeller?: Array<{ sku: string; ad: string; etiket: string; alt?: string }>
}

export interface SeriesCardProps {
  seri: SeriesCardSeri
  onAc?: (slug: string) => void
  /** Açılan kartta seçilen modeli ekler. */
  onEkle?: (sku: string) => void
  href?: string
  mobil?: boolean
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>
  /** Büyük harfe dönüşen öğelerin dili (lang): 'TR' → tr (İ), 'EN' → en (I). Varsayılan 'TR'. */
  dil?: 'TR' | 'EN'
  /** Sayı biçimi; verilmezse dil'den. */
  yerel?: string
  /** CategoryCard fotoğraf yüksekliği. Arşivde CategoryCard bu değeri okumuyor; burada da etkisi yok. */
  fotoYukseklik?: number
  style?: React.CSSProperties
}

export function SeriesCard({ seri, onAc, onEkle, href, mobil = false, metin, dil = 'TR', yerel, style }: SeriesCardProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let x = metin && metin[k]; if (x == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* sözlük yüklenirken boş */; if (v) for (const z in v) x = String(x).split('{' + z + '}').join(String(v[z])); return x }
  const MOB = React.useContext(OlcuBaglam), LB = React.useContext(ListeBaglam), ON = React.useContext(OnizlemeBaglam) /* uzun basınca önizleme: seri sayfası · modeller (Recep 10-28) */
  const [acik, setAcik] = React.useState(false), [si, setSi] = React.useState(0)
  if (!seri) return null
  const ad = [seri.marka, seri.kisaAd || seri.ad].filter(Boolean).join(' ')
  const L = seri.modeller || []
  if (MOB && L.length) {
    const m = L[Math.min(si, L.length - 1)], n = LB && m ? LB.adet(m.sku) : 0
    return (
      <div style={{ display: 'flex', flexDirection: 'column', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', border: (acik ? '1.5px solid hsl(var(--primary-navy))' : '1px solid hsl(var(--border-hairline))'), overflow: 'hidden', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
        <button data-etkin="kart" type="button" {...(ON ? uzunBas(() => ON.ac({ ad: seri.ad, foto: seri.foto ?? undefined, alt: seri.marka, eylemler: [...(onAc ? [{ ad: M('ds.onizleme-seri-ac'), onClick: () => onAc(seri.slug) }] : []), { ad: M('ds.onizleme-modeller'), onClick: () => setAcik(true) }] })) : {})} aria-expanded={acik} onClick={() => setAcik(!acik)} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-10)', border: 0, background: 'transparent', font: 'inherit', textAlign: 'left', cursor: 'pointer', color: 'inherit' }}>
          <span style={{ flex: 'none', width: 'var(--kontrol-56)', height: 'var(--kontrol-56)', borderRadius: 'var(--bosluk-12)', background: 'hsl(var(--surface-subtle)) center / 80% no-repeat', backgroundImage: guvenliGorselCss(seri.foto) }}></span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>{seri.marka ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{seri.marka}</span> : null}<b style={{ fontSize: 'var(--size-body)' }}>{seri.kisaAd || seri.ad}</b><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M((seri.modelSayisi || L.length) === 1 && metin?.['ds.n-model-1'] ? 'ds.n-model-1' : 'ds.n-model', { n: seri.modelSayisi || L.length })}</span></span>
          <span aria-hidden="true" style={{ color: 'hsl(var(--primary-navy))', transform: acik ? 'rotate(180deg)' : 'none', transition: 'transform var(--hareket-hizli) var(--hareket-egri)' }}>▾</span>
        </button>
        {acik ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', padding: '0 var(--bosluk-10) var(--bosluk-10)' }}>
          <div style={{ display: 'flex', gap: 'var(--bosluk-6)', overflowX: 'auto', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', paddingBottom: 'var(--bosluk-2)' }}>{L.map((x, i) => <button data-etkin="genel" key={x.sku} type="button" onClick={() => setSi(i)} aria-pressed={i === si} style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--cizgi-ince)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-6) var(--bosluk-10)', border: 0, borderRadius: 'var(--bosluk-12)', background: i === si ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-subtle))', color: i === si ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', font: 'inherit', cursor: 'pointer' }}><b style={{ fontSize: 'var(--size-caption)', whiteSpace: 'nowrap' }}>{x.etiket}</b>{x.alt ? <span style={{ fontSize: 'var(--size-overline)', opacity: 0.85, whiteSpace: 'nowrap' }}>{x.alt}</span> : null}</button>)}</div>
          {m ? <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-8)', borderRadius: 'var(--bosluk-12)', background: 'hsl(var(--p2-tint))' }}><span style={{ flex: 1, minWidth: 0, fontSize: 'var(--size-caption)' }}><b>{m.ad}</b>{m.alt ? ' · ' + m.alt : ''}</span>{onEkle ? <button data-etkin="genel" type="button" aria-label={M('ds.kaydir-teklife')} onClick={(e) => { ucurBul(e.currentTarget); onEkle(m.sku) }} style={{ flex: 'none', minWidth: 'var(--kontrol-36)', height: 'var(--kontrol-36)', padding: n ? '0 10px' : 0, border: 0, borderRadius: 'var(--bosluk-18)', background: n ? 'hsl(var(--brand-cyan-ink))' : 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontWeight: 700, cursor: 'pointer' }}>{n ? '✓ ' + n : '+'}</button> : null}</div> : null}
          {onAc ? <a data-etkin="kart" href={guvenliAdres(href) || '#'} onClick={(e) => { e.preventDefault(); onAc(seri.slug) }} style={{ alignSelf: 'flex-start', minHeight: 'var(--hedef-min)', display: 'flex', alignItems: 'center', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{M('ds.seri-sayfasi')}</a> : null}
        </div> : null}
      </div>
    )
  }
  return <CategoryCard kategori={{ slug: seri.slug, ad, foto: seri.foto, modelSayisi: seri.modelSayisi }} onAc={onAc} href={href} mobil={mobil} metin={metin} yerel={yerel || (String(dil).toUpperCase() === 'EN' ? 'en-GB' : 'tr-TR')} style={style} />
}
