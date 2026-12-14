'use client'

import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import { PageCover, type PageCoverFoto } from './PageCover'

/* SeriesHeader — seri sayfası kapağı (Foto Dili Akış 4 · S5 6c-4). PageCover (fotoğraf solda) + h1'de marka logosu
 * (marka adı ekranda gizli, h1'de kalır — SEO; logoya basınca marka sayfası) + seri tanımı alt satırı + aralık değerleri
 * + çerçeveli "Sessiz modelinizi bulun ↓" / "Uygun modeli bulun ↓". Seri sayfasında teklif/sepet düğmesi yok. */
export interface SeriesHeaderProps {
  /** Marka adı, veriden gelen yazımla. */
  marka?: string
  /** Yatay logo yolu. Yoksa marka adı görünür yazılır. */
  markaLogo?: string
  markaHref?: string
  seriAdi: string
  seriTanimi?: string
  /** Alt satıra basınca alt kategori sayfası. */
  tanimHref?: string
  /** Aralık değerleri. Boş değer çizilmez. */
  degerler?: Array<{ e: string; v?: string | null }>
  foto?: PageCoverFoto
  /** Bul düğmesi: İhtiyacınız çubuğuna kaydırır. Verilmezse düğme çizilmez. */
  onBul?: ((e: React.MouseEvent) => void) | null
  bulEtiketi?: string
  mobil?: boolean
  metin?: Record<string, string | null>
  /** Sessiz seri (veriden): eylem "Sessiz modelinizi bulun ↓". */
  sessiz?: boolean
  dil?: 'TR' | 'EN'
  style?: React.CSSProperties
}

const GIZLI: React.CSSProperties = { position: 'absolute', width: 'var(--cizgi-ince)', height: 'var(--cizgi-ince)', padding: 0, margin: 'calc(-1 * var(--cizgi-ince))', overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap', border: 0 }

export function SeriesHeader({ marka, markaLogo, markaHref, seriAdi, seriTanimi, tanimHref, degerler = [], foto, onBul, bulEtiketi, mobil = false, metin, dil = 'TR', sessiz = false, style }: SeriesHeaderProps) {
  const [ust, setUst] = React.useState(false)
  const M = (k: string): string => { const s = metin && metin[k]; return s == null ? (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* sözlük yüklenirken boş */ : s }
  const bul = bulEtiketi ?? (sessiz ? M('ds.sessiz-modelinizi-bulun') : M('ds.uygun-modeli-bul'))
  const logoAdres = guvenliAdres(markaLogo)
  const markaAdres = guvenliAdres(markaHref)
  const tanimAdres = guvenliAdres(tanimHref)
  const logo = logoAdres ? <img src={logoAdres} alt="" aria-hidden="true" style={{ display: 'block', height: mobil ? '20px' : '22px', width: 'auto', maxWidth: '160px', objectFit: 'contain', objectPosition: 'left' }} /> : null
  const baslikIcerik = (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', alignItems: 'flex-start' }}>
      {logo ? (markaAdres && marka ? <a href={markaAdres} aria-label={marka} style={{ display: 'flex', alignItems: 'center', minHeight: 'var(--hedef-min)', margin: 'calc((var(--bosluk-20) - var(--hedef-min)) / 2) 0' }}>{logo}</a> : logo) : null}
      <span>{marka ? <span style={logo ? GIZLI : undefined}>{marka + ' '}</span> : null}{seriAdi}</span>
    </span>
  )
  const altSatir = seriTanimi ? (tanimAdres ? <a href={tanimAdres} style={{ color: 'inherit', textDecoration: 'none' }}>{seriTanimi}</a> : seriTanimi) : null
  const dolu = degerler.filter((d) => d.v != null && String(d.v).trim() !== '')
  return (
    <PageCover
      dil={dil}
      baslikIcerik={baslikIcerik}
      baslik={seriAdi}
      altSatir={altSatir}
      foto={foto}
      fotoBoy="seri"
      fotoTaraf="sol"
      mobil={mobil}
      metin={metin}
      style={{ padding: mobil ? undefined : 'var(--bosluk-28) var(--space-page)', ...style }}
      eylem={onBul ? (
        <button data-ds-ozel="ozel" type="button" onClick={onBul} onMouseEnter={() => setUst(true)} onMouseLeave={() => setUst(false)} style={{ height: 'var(--hedef-min)', padding: '0 var(--bosluk-18)', borderRadius: 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', background: ust ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: ust ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer', transition: 'background-color var(--hareket-hizli) var(--hareket-egri), color var(--hareket-hizli) var(--hareket-egri)', WebkitAppearance: 'none' }}>{bul}</button>
      ) : null}
    >
      {dolu.length ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(90px,1fr))', background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', overflow: 'hidden' }}>
          {dolu.map((d, i) => {
            const kol = mobil ? Math.min(2, dolu.length) : dolu.length
            return (
              <div key={d.e} style={{ padding: 'var(--bosluk-12) var(--bosluk-16)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', borderRight: (i + 1) % kol === 0 ? 0 : '1px solid hsl(var(--border-row))', borderTop: i >= kol ? '1px solid hsl(var(--border-row))' : 0, minWidth: 0 }}>
                <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{d.e}</span>
                <b style={{ fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{d.v}</b>
              </div>
            )
          })}
        </div>
      ) : null}
    </PageCover>
  )
}
