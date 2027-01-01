'use client'

import React from 'react'
import { Button } from '../button/Button'
import { CompareButton } from '../button/CompareButton'
import { QuoteRequestButton } from '../button/QuoteRequestButton'
import { formatPrice, kdvEtiket } from '../data/bicim' /* para yazımı tek kaynak */
import { QuantityStepper } from '../data/QuantityStepper'
import { guvenliAdres } from '../listing/guvenliAdres'
import { ImageViewer } from '../photo/ImageViewer'
import { FiyatNot } from '../product/FiyatNot'
import { VariantPicker, type VariantPickerEksen } from '../product/VariantPicker'
import { GoruntuBaglam, KiyasBaglam } from '../shell/KiyasBaglam'
import { Badge } from '../surface/Badge'
import { TrustLine, type TrustLineOge } from '../surface/TrustLine'
import { PageCover } from './PageCover'

/* ProductCover — ürün sayfası kapağı (Foto Dili Akış 5b · Alternatifler 9a, 6a; Karar 7 · 1b: sütun 5 : 7, h1 40).
 * PageCover + logo + öne çıkan değer yuvası + temel değerler + VariantPicker + fiyat + ana eylem + Karşılaştır. Teklif kipinde fiyat yok.
 * İlk ekran: ana eylem pencere altından 16 px içeride değilse yalnız iç boşluk 28 → 20. Mobilde seçim ve fiyat MobileBuyBar'a geçer (bu parça çizmez).
 * Açıklama paragrafı kapakta çizilmez (sayfada "Ürün hakkında"). Para biçimi veriden: KDV durumu `kdvDahil` prop'udur. */
export interface ProductCoverProps {
  /** Güven satırı öğeleri (TrustLine). */
  guven?: TrustLineOge[]
  /** Mobilde tek giriş: "Bize ulaşın" (vh-ulas-ac olayı, ürün konusuyla). */
  iletisim?: { metin: string }
  secimEtiketi?: string
  marka?: string
  markaLogo?: string
  markaHref?: string
  /** Ürün adı (h1). */
  ad: string
  altSatir?: React.ReactNode
  gorseller?: string[]
  /** Görsel modelin değil serinin: "Seri görseli" yazılır. */
  seriGorseli?: boolean
  /** Öne çıkan değer yuvası: <FeatureSlot …/>. */
  yuva?: React.ReactNode
  belge?: { ad: string; href?: string }
  eksenler?: VariantPickerEksen[]
  secim?: Record<string, string>
  onSecim?: (secim: Record<string, string>, degisenEksen: string) => void
  kip?: 'teklif' | 'satis'
  /** KDV hariç ₺. Yalnız satış kipinde görünür. */
  fiyat?: number | null
  fiyatNot?: { metin: string; onClick?: () => void } | null
  kdvOrani?: number
  /** Fiyat KDV dahil mi (sunucudan). Arşivde window.VHKatalog'dan okunuyordu. */
  kdvDahil?: boolean
  listede?: boolean
  onEkle?: (adet: number) => void
  karsilastirmada?: boolean
  onKarsilastir?: () => void
  mobil?: boolean
  metin?: Record<string, string | null>
  yerel?: string
  /** Temel değerler (3–4). Değeri olmayan çizilmez. */
  degerler?: Array<{ ad: string; v: React.ReactNode; birim?: string; ek?: string }>
  ozellikler?: string[]
  /** Model kodu: alt satırın yanında kopyalama düğmesi. */
  kod?: string
  adet?: number
  onAdet?: (n: number) => void
  teknikFoy?: { href?: string; onClick?: (e: React.MouseEvent) => void }
  onSecimKarsiliyor?: () => void
  onTopluAlim?: () => void
  fotoTaraf?: 'sol' | 'sag'
  dil?: 'TR' | 'EN'
  style?: React.CSSProperties
}

const GIZLI: React.CSSProperties = { position: 'absolute', width: 'var(--cizgi-ince)', height: 'var(--cizgi-ince)', padding: 0, margin: 'calc(-1 * var(--cizgi-ince))', overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap', border: 0 }

/** Debi değeri (m³/h) hava akışı çizgisinin hızını verir. */
function debiBul(degerler: ProductCoverProps['degerler']): number | undefined {
  const d = degerler?.find((x) => /m³\/h|m3\/h/i.test(x.birim || ''))
  if (!d) return undefined
  const n = typeof d.v === 'number' ? d.v : parseFloat(String(d.v).replace(/\./g, '').replace(',', '.'))
  return n > 0 ? n : undefined
}

export function ProductCover({ guven, iletisim, ozellikler, secimEtiketi, marka, markaLogo, markaHref, ad, altSatir, gorseller = [], seriGorseli = false, yuva, belge, degerler = [], kod, adet = 1, onAdet, teknikFoy, onSecimKarsiliyor, onTopluAlim, eksenler, secim, onSecim, kip = 'teklif', fiyat, fiyatNot, kdvOrani = 20, kdvDahil = false, listede = false, onEkle, karsilastirmada: karsilastirmadaP, onKarsilastir: onKarsilastirP, mobil = false, metin, dil = 'TR', fotoTaraf = 'sol', yerel = 'tr-TR', style }: ProductCoverProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s }
  const KB = React.useContext(KiyasBaglam) /* kıyas kabuktan */
  const onKarsilastir = onKarsilastirP || (KB && kod ? () => KB.cevir(kod, { adlar: { tr: ad, en: ad }, foto: gorseller[0] }) : undefined)
  const karsilastirmada = karsilastirmadaP ?? (KB && kod ? KB.skular.includes(kod) : false)
  const GB = React.useContext(GoruntuBaglam)
  const [gi, setGi] = React.useState(0)
  const [tamF, setTamF] = React.useState(false)
  const [sik, setSik] = React.useState(false) /* tek sıkılaştırma: iç boşluk 28 → 20 */
  const eylemRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (mobil) return
    const olc = () => {
      const el = eylemRef.current
      if (el) setSik((o) => o || el.getBoundingClientRect().bottom + window.scrollY > window.innerHeight - 16)
    }
    const boyut = () => { setSik(false); requestAnimationFrame(olc) }
    const raf = requestAnimationFrame(olc)
    window.addEventListener('resize', boyut)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', boyut) }
  }, [mobil])

  const [kopya, setKopya] = React.useState(false)
  const kopyaT = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  React.useEffect(() => () => clearTimeout(kopyaT.current), [])
  const kopyala = async () => {
    if (!kod) return
    try { await navigator.clipboard.writeText(kod) } catch { return /* pano yok: "kopyalandı" denmez */ }
    setKopya(true)
    clearTimeout(kopyaT.current)
    kopyaT.current = setTimeout(() => setKopya(false), 1500)
  }

  const ik: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', boxSizing: 'border-box', borderRadius: 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', textDecoration: 'none', cursor: 'pointer' }
  const kodDugme = kod ? (
    <>
      {M('ds.kodu-kopyala') ? (
        <Button tur="ikon" type="button" onClick={kopyala} aria-label={M('ds.kodu-kopyala')} title={M('ds.kodu-kopyala')} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 'var(--bosluk-28)', height: 'var(--bosluk-28)', marginLeft: 'var(--space-inline)', padding: 0, border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', cursor: 'pointer', verticalAlign: 'middle' }}>
          <span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'var(--hedef-min)', height: 'var(--hedef-min)', transform: 'translate(-50%,-50%)' }}></span>
          {kopya
            ? <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"></path></svg>
            : <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><rect x="5" y="5" width="8" height="8" rx="1.5"></rect><path d="M3 10.5V4a1 1 0 0 1 1-1h6.5"></path></svg>}
        </Button>
      ) : null /* sözlük yokken adsız düğme çizilmez */}
      <span aria-live="polite" style={{ marginLeft: 'var(--space-inline)', fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{kopya ? M('ds.kopyalandi') : ''}</span>
    </>
  ) : null
  const altYazi = typeof altSatir === 'string' && kod && altSatir.endsWith(kod) ? altSatir.slice(0, -kod.length).replace(/\s*·\s*$/, '') : altSatir /* kod düğmeyle birlikte kırılır */
  const D = degerler.filter((x) => x.v != null && String(x.v).trim() !== '')
  const n = gorseller.length
  const g = Math.min(gi, Math.max(0, n - 1))
  const fiyatVar = typeof fiyat === 'number' && fiyat > 0
  const goster = kip === 'satis' && fiyatVar
  const urunAdi = [marka, ad].filter(Boolean).join(' ')
  const galeri = gorseller.map((src, j) => ({ src, alt: urunAdi + (n > 1 ? ' · ' + (j + 1) : '') }))
  const baslikIcerik = <span>{marka ? <span style={markaLogo ? GIZLI : undefined}>{marka + ' '}</span> : null}{ad}</span>
  const src = gorseller[g]
  const belgeAdres = guvenliAdres(belge?.href)

  return (
    <PageCover
      akis={g === 0 ? debiBul(degerler) : undefined}
      cekmece={mobil}
      seviye="model"
      marka={marka}
      markaLogo={markaLogo}
      markaHref={markaHref}
      sutunlar={fotoTaraf === 'sol' ? 'minmax(0,5fr) minmax(0,7fr)' : 'minmax(0,7fr) minmax(0,5fr)'}
      dil={dil}
      fotoTaraf={fotoTaraf}
      baslik={ad}
      baslikIcerik={baslikIcerik}
      altSatir={kodDugme ? <span>{altYazi}{altYazi ? ' · ' : ''}<span style={{ whiteSpace: 'nowrap' }}>{kod}{kodDugme}</span></span> : altSatir}
      foto={src ? {
        src,
        alt: urunAdi + (seriGorseli ? ' · ' + M('ds.seri-gorseli') : ''),
        ust: seriGorseli ? <span style={{ position: 'absolute', left: 'var(--bosluk-16)', bottom: 'var(--bosluk-14)', pointerEvents: 'none', fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--text-body))' }}>{M('ds.seri-gorseli')}</span> : null,
        onKaydir: n > 1 ? (y) => setGi((g + y + n) % n) : undefined,
        onAc: () => { if (GB) GB.ac({ gorseller: galeri, baslangic: g, onDegis: setGi }); else setTamF(true) },
      } : null}
      fotoBoy="buyuk"
      kucukler={n > 1 ? { gorseller, secili: g, onSec: setGi } : null}
      mobil={mobil}
      metin={metin}
      style={{ padding: mobil ? '0' : (sik ? '20px' : '28px') + ' 32px', ...style }}
    >
      {yuva}
      {GB ? null : <ImageViewer acik={tamF} onKapat={() => setTamF(false)} baslangic={g} onDegis={setGi} metin={metin} gorseller={galeri} />}
      {mobil && iletisim ? <a href="#" onClick={(e) => { e.preventDefault(); window.dispatchEvent(new CustomEvent('vh-ulas-ac', { detail: { konu: iletisim.metin } })) }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', color: 'hsl(var(--primary-navy))', fontWeight: 600, fontSize: 'var(--size-caption)', textDecoration: 'none' }}>{M('ds.urun-ulas')}</a> : null}
      {ozellikler && ozellikler.length ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-6)' }}>{ozellikler.filter(Boolean).map((x) => <Badge key={x} sinif="nesnel" dil={dil} style={{ textTransform: 'none', letterSpacing: 0, fontSize: 'var(--rozet-boy)' /* MD-14: prototipin görünen ölçüsü (Badge'in --rozet-boy okuması, 24 px; kenarlıklı 138×34 çip), OPS kararı 24 Aralık */ }}>{x}</Badge>)}</div> : null}
      {D.length ? (
        <div style={mobil ? { display: 'flex', gap: 'var(--bosluk-8)', overflowX: 'auto', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', margin: '0 calc(-1 * var(--space-page-mobile))', padding: '0 var(--space-page-mobile) var(--bosluk-2)', scrollSnapType: 'x proximity' } : { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(128px, 100%), 1fr))', gap: 'var(--bosluk-8)' }}>
          {D.map((x) => (
            <div key={x.ad} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0, flex: mobil ? 'none' : undefined, scrollSnapAlign: 'start', padding: mobil ? 'var(--bosluk-10)' : 'var(--bosluk-10) var(--bosluk-14)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
              <span lang={dil.toLowerCase()} style={{ whiteSpace: 'pre-line', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: 'var(--track-overline, 0.08em)', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{x.ad}</span>
              <span style={{ fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-h3)' : 'var(--size-h2)', fontWeight: 700, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))', display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 'var(--bosluk-4)' }}>
                <span style={{ whiteSpace: 'nowrap' }}>{x.v}</span>
                {x.birim ? <span style={{ whiteSpace: 'nowrap', fontFamily: 'var(--font-sans)', fontWeight: 400, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{x.birim}</span> : null}
              </span>
              {x.ek ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{x.ek}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
      {belge && belgeAdres && !teknikFoy ? <a href={belgeAdres} style={{ ...ik, alignSelf: 'flex-start', height: 'var(--hedef-min)' }}>{belge.ad}</a> : null}
      {!mobil ? (
        <>
          {eksenler && eksenler.length ? <div style={{ paddingTop: 'var(--bosluk-14)', marginTop: 'var(--bosluk-2)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-control))' }}><VariantPicker yerlesim="satir" etiket={secimEtiketi} eksenler={eksenler} secim={secim} onSecim={onSecim} /></div> : null}
          <div ref={eylemRef} style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: 'var(--bosluk-14) var(--bosluk-24)', marginTop: 'var(--bosluk-4)', flexWrap: 'wrap' }}>
            {goster && typeof fiyat === 'number' ? (
              <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--bosluk-8)', whiteSpace: 'nowrap' }}>
                  <span style={{ fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums', fontSize: 'var(--size-fiyat)', fontWeight: 700, color: 'hsl(var(--text-strong))' }}>{formatPrice(fiyat, yerel)}</span>
                  <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--text-body))' }}>{kdvEtiket(M, kdvOrani, kdvDahil)}</span>
                </span>
                {kdvDahil ? null : <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{M('ds.kdv-dahil-fiyat', { fiyat: formatPrice(fiyat * (1 + kdvOrani / 100), yerel) })}</span>}
                <FiyatNot not={fiyatNot} />
              </span>
            ) : null}
            <span style={{ display: 'flex', gap: 'var(--bosluk-10)', alignItems: 'center', flexWrap: 'wrap' }}>
              {onAdet ? <QuantityStepper deger={adet} min={1} onDegisim={onAdet} metin={metin} etiket={M('t.adet')} /> : null}
              <QuoteRequestButton boyut="etiket" kip={kip} fiyatVar={fiyatVar} listede={listede} onClick={() => onEkle?.(adet)} metin={metin} />
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
            <CompareButton boyut="etiket" yazili secili={karsilastirmada} onClick={onKarsilastir} metin={metin} />
            {teknikFoy ? <a href={guvenliAdres(teknikFoy.href) || '#'} onClick={teknikFoy.onClick} style={ik}>{M('ds.teknik-foy-indir')}</a> : null}
            {onSecimKarsiliyor ? <button data-ds-ozel="ozel" type="button" onClick={onSecimKarsiliyor} style={ik}>{M('ds.secim-karsiliyor-mu')}</button> : null}
            {kip === 'satis' && onTopluAlim ? <button data-ds-ozel="ozel" type="button" onClick={onTopluAlim} style={ik}>{M('ds.toplu-alim-teklif')}</button> : null}
          </div>
        </>
      ) : null}
      {guven && guven.length ? <TrustLine ogeler={guven} mobil={mobil} /> : null}
    </PageCover>
  )
}
