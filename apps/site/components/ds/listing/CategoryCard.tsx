'use client'

import React from 'react'
import { OlcuBaglam, OnizlemeBaglam, uzunBas } from '../shell/KiyasBaglam'
import { PhotoStage } from '../photo/PhotoStage'
import { LinkRow } from './LinkRow'
import { AdMetni } from '../data/AdMetni' /* URN-422 */
import { guvenliAdres, guvenliGorselCss } from './guvenliAdres'

/* altlar: her satırda isteğe bağlı 44×36 küçük fotoğraf (türü tanımayan kullanıcı görerek seçsin · Recep 10-26).
 * altlar (Ürünler sayfası, v3 kart dili + tür listesi · Recep 10-26): kartın altında alt seviye satırları (44 px, ad · sayı). 6 ya da azsa hepsi; fazlaysa ilk 5 + "Tümü (n) →" (kartın kendi sayfası). Satır basınca kart değil o satır açılır.
 * CategoryCard — ürün grubu / ürün türü kartı (kart-dili-kararlar 10-24 · Kart Dili Akış v2 3a): fotoğraf · ad → · "n model". Sade kart; nokta, fotoğraf geçişi, marka ve seri satırı yok (A+ iptal).
 * Beyaz, hairline, 16 px köşe; PhotoStage kenardan 8, köşe 12 (masaüstü 160, mobil 120). Ad 16/600 (mobil 15), en az 2 satır yer tutar, kesilmez. "n model" 13 text-body.
 * Hizalama (Recep 10-25): kart bulunduğu hücreyi doldurur (height 100%); yan yana kartlar eşit boy, ad üstte aynı hizada, "n model" altta aynı hizada (margin-top auto).
 * Kart sonraki sayfayı açar. Kısalma (tek serili tür → seri, tek modelli seri → ürün) çağıranın href'inde.
 * TSR-111 sapması: alt satırlı kartta dış kap bağlantı değil, başlık bölümü bağlantı (iç içe <a> geçersiz HTML, sunucu çiziminde hydration bozar). */
export interface CategoryCardKategori {
  slug: string
  ad: string
  foto?: string | null
  /** Kartta "n model". */
  modelSayisi?: number
  /** Uzun basma önizlemesinin alt satırı (arşiv gövdesi okur, arşiv tipinde yoktu). */
  alt?: string
  ozet?: string
}

export interface CategoryCardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'style' | 'onClick' | 'onKeyDown' | 'onMouseEnter' | 'onMouseLeave' | 'children'> {
  kategori: CategoryCardKategori
  /** Kartın altında alt seviye satırları (Ürünler: türler). 6'dan fazlaysa ilk 5 + "Tümü (n) →". */
  altlar?: Array<{ ad: string; n?: number; foto?: string | null; href?: string; onClick?: (e: React.MouseEvent) => void }>
  /** Kartta "n model" altında küçük etiketler: türde öteki koşulları da taşıyan model sayıları (ör. "11 ATEX"). */
  ozellik?: string[]
  onAc?: (slug: string) => void
  /** Gerçek adres; seçici kullanımda da verilir (SEO: kart bağlantı kalır, onAc paneli açar). */
  href?: string
  /** Seçici kart (ürün grubu Kart görünümü): seçiliyse kalın petrol çerçeve + aria-expanded. Verilmezse kart sıradan bağlantı. */
  secili?: boolean
  mobil?: boolean
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>
  /** Sayı biçimi (Intl yerel kodu). Varsayılan 'tr-TR'. */
  yerel?: string
  style?: React.CSSProperties
}

export function CategoryCard({ kategori, altlar, ozellik, onAc, href: hrefHam, secili, mobil = false, metin, yerel = 'tr-TR', style, ...rest }: CategoryCardProps) {
  /* secili (seçici kart · Recep 10-28 D): kalın petrol çerçeve, aria-expanded; hover ile karışmaz (hover yalnız ince çerçeve rengi). href kalır (SEO). */
  const secSt = secili ? { borderColor: 'hsl(var(--primary-navy))', boxShadow: '0 0 0 var(--cizgi-ince) hsl(var(--primary-navy))' } : null, secA = secili === undefined ? {} : { 'aria-expanded': !!secili }
  const ON = React.useContext(OnizlemeBaglam) /* uzun basınca önizleme: sayfayı aç + alt seviyeler (Recep 10-28) */
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s }
  /* Tekil: anahtar kart sözlüğünde yoksa çoğul anahtara düşer ('⟦…⟧' basılmaz). */
  const modelSayisiYazisi = (s: number) => M(s === 1 && metin?.['ds.n-model-1'] ? 'ds.n-model-1' : 'ds.n-model', { n: s.toLocaleString(yerel) })
  const [hv, setHv] = React.useState(false)
  const KARO = React.useContext(OlcuBaglam) /* mobil karo (mobil-kart-kesif 2 · 10-27): foto 56, ad 12/600 ortalı, sayı altta; tür listesi yok — 3 sütun ızgarada */
  if (!kategori) return null
  const n = kategori.modelSayisi
  const href = guvenliAdres(hrefHam)
  const tikla = (e: React.MouseEvent) => { if (onAc) { e.preventDefault(); onAc(kategori.slug) } }
  /* href yoksa bağlantı rolündeki öğe Enter ile de açılır (href varsa tarayıcı Enter'ı tıklamaya çevirir; iki kez açılmaz). */
  const enter = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !href && onAc) onAc(kategori.slug) }
  const Bag = (href ? 'a' : 'div') as 'a'
  if (KARO && altlar && altlar.length) { /* mobil raf kartı (Ürünler · Recep 10-27): solda fotoğraf, ad + sayı, altında türler kaydırılan çip şeridi (fotoğraflı) — iki dokunuşta ürün türü */
    return (
      <div style={{ display: 'flex', flexDirection: 'column', background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', overflow: 'hidden', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minWidth: 0, ...style }}>
        <Bag {...(ON && onAc ? uzunBas(() => ON.ac({ ad: kategori.ad, foto: kategori.foto ?? undefined, alt: kategori.alt || kategori.ozet, eylemler: [{ ad: M('ds.onizleme-sayfa-ac'), onClick: () => onAc(kategori.slug) }, ...altlar.slice(0, 3).flatMap((x) => { const f = x.onClick; return f ? [{ ad: x.ad, onClick: f as () => void }] : [] })] })) : {})} href={href} role={href ? undefined : 'link'} tabIndex={0} onClick={tikla} onKeyDown={enter} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-10) var(--bosluk-12) var(--bosluk-8) var(--bosluk-10)', textDecoration: 'none', color: 'inherit' }}>
          <span style={{ flex: 'none', width: 'var(--gorsel-72)', height: 'var(--gorsel-60)', borderRadius: 'var(--bosluk-12)', background: 'hsl(var(--surface-subtle)) center / 82% no-repeat', backgroundImage: guvenliGorselCss(kategori.foto) }}></span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><b style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)', lineHeight: 1.15 }}>{kategori.ad}</b><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{n != null ? `${modelSayisiYazisi(n)} · ` : null}{M('ds.n-tur', { n: altlar.length })}</span></span>
          <span aria-hidden="true" style={{ flex: 'none', width: 'var(--kontrol-32)', height: 'var(--kontrol-32)', borderRadius: 'var(--bosluk-16)', background: 'hsl(var(--p2-tint))', color: 'hsl(var(--primary-navy))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>›</span>
        </Bag>
        <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', gap: 'var(--bosluk-6)', overflowX: 'auto', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', padding: '0 var(--bosluk-10) var(--bosluk-10)', scrollbarWidth: 'none', scrollSnapType: 'x proximity' }}>
          {altlar.map((x, i) => <a key={i} href={guvenliAdres(x.href) || '#'} onClick={(e) => { if (x.onClick) { e.preventDefault(); x.onClick(e) } }} style={{ flex: 'none', scrollSnapAlign: 'start', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-6)', minHeight: 'var(--bosluk-40)', padding: 'var(--bosluk-4) var(--bosluk-10) var(--bosluk-4) var(--bosluk-4)', borderRadius: 'var(--bosluk-20)', background: 'hsl(var(--surface-subtle))', textDecoration: 'none', color: 'hsl(var(--text-strong))', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap' }}><span style={{ width: 'var(--kontrol-32)', height: 'var(--kontrol-32)', borderRadius: 'var(--bosluk-16)', background: 'hsl(var(--surface-card)) center / 80% no-repeat', backgroundImage: guvenliGorselCss(x.foto) }}></span>{x.ad}{x.n != null ? <span style={{ fontWeight: 400, color: 'hsl(var(--text-body))' }}>{x.n}</span> : null}</a>)}
        </div>
      </div>
    )
  }
  if (KARO) {
    return (
      <Bag href={href} role={href ? undefined : 'link'} tabIndex={0} onClick={tikla} onKeyDown={enter} onMouseEnter={() => setHv(true)} onMouseLeave={() => setHv(false)} style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--bosluk-6)', height: '100%', padding: 'var(--bosluk-10) var(--bosluk-6)', boxSizing: 'border-box', background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid ' + (hv ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))'), transition: 'border-color var(--hareket-hizli) var(--hareket-egri)', textDecoration: 'none', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minWidth: 0, ...secSt, ...style }} {...secA} {...rest}>
        <span style={{ alignSelf: 'stretch', height: 'var(--bosluk-64)', borderRadius: 'var(--bosluk-10)', background: 'hsl(var(--surface-subtle)) center / auto 84% no-repeat', backgroundImage: guvenliGorselCss(kategori.foto) }}></span>
        <b style={{ fontSize: 'var(--size-overline)', lineHeight: 1.2, minHeight: '2.4em' /* 1 ve 2 satırlı adlar aynı boyda (10-27) */, textAlign: 'center', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{kategori.ad}</b>
        {n != null ? <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{M(n === 1 ? 'ds.n-model-1' : 'ds.n-model', { n: Number(n).toLocaleString(yerel) })}</span> : null}
      </Bag>
    )
  }
  const alt = altlar && altlar.length ? altlar : null
  /* Alt satır yoksa kartın tamamı bağlantı (arşivdeki gibi); varsa dış kap div, başlık bölümü bağlantı. */
  const Kok = (alt ? 'div' : Bag) as 'a'
  const bagOz = { href, role: href ? undefined : 'link', tabIndex: 0, onKeyDown: enter, ...secA }
  const baslik = (
    <>
      {kategori.foto ? <PhotoStage src={kategori.foto} alt={kategori.ad} boy="kart" tembel style={{ margin: 'var(--bosluk-8)', width: 'auto' }} /> : <span aria-hidden="true" style={{ display: 'block', aspectRatio: '4 / 3', margin: 'var(--bosluk-8)', borderRadius: 'var(--radius-kucuk)', background: 'var(--foto-sahne-zemin)' }}></span> /* Recep 11-02: fotoğrafsız kartta aynı boyda boş fotoğraf alanı (çizgi yok) */}
      <span style={{ flex: alt ? 'none' : '1 1 auto', display: 'flex', flexDirection: 'column', gap: '3px', padding: mobil ? '4px 12px 12px' : '6px 16px 16px' }}>
        <b title={kategori.ad} style={{ fontSize: mobil ? 'var(--size-body-small)' : 'var(--size-body)', fontWeight: 'var(--weight-baslik)', lineHeight: 1.3, minHeight: '2.6em', textWrap: 'balance', overflowWrap: 'break-word', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}><AdMetni ad={kategori.ad + ' →'} /></b> {/* kart kuralı: ad en çok 2 satır (tam ad title'da; kısa ad veride) */}
        {typeof n === 'number' ? <span style={{ marginTop: 'auto', fontSize: 'var(--size-overline)', lineHeight: 1.35, color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{modelSayisiYazisi(n)}</span> : null}
        {ozellik && ozellik.length ? <span style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-4)', marginTop: 'var(--bosluk-2)' }}>{ozellik.map((o) => <span key={o} style={{ padding: '2px var(--bosluk-8)', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--p2-tint))', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-overline)', fontWeight: 600, lineHeight: 1.5, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{o}</span>)}</span> : null /* Recep 10-30: kartta türün içinde kaç modelin öteki koşulları da taşıdığı (ör. "11 ATEX") */}
      </span>
    </>
  )
  const satirlar = () => {
    if (!alt) return null
    const cok = alt.length > 6, gor = cok ? alt.slice(0, 5) : alt
    const sat: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-10)', minHeight: 'var(--bosluk-48)', padding: '0 ' + (mobil ? '12px' : '16px'), borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontSize: 'var(--size-body-small)', color: 'hsl(var(--primary-navy))', textDecoration: 'none', cursor: 'pointer', background: 'transparent' }
    return (
      <span role="list" style={{ display: 'flex', flexDirection: 'column' }}>
        {gor.map((a, j) => <span key={j} role="listitem" onClick={(e) => e.stopPropagation() /* satır kendi sayfasını açar, kartınkini değil */} style={{ display: 'block' }}><LinkRow ad={a.ad} foto={a.foto || undefined} href={a.href} onClick={a.onClick} sag={typeof a.n === 'number' ? a.n.toLocaleString(yerel) : null} style={{ padding: '0 ' + (mobil ? '12px' : '16px') }} /></span>)} {/* satır tek kaynak: LinkRow (10-28) */}
        {cok ? <span role="listitem" style={{ display: 'block' }}><a href={href || '#'} onClick={(e) => { e.stopPropagation(); tikla(e) }} style={{ ...sat, fontWeight: 600 }}>{M('ds.tumu-n', { n: alt.length })}</a></span> : null}
      </span>
    )
  }
  return (
    <Kok {...(alt ? {} : bagOz)} onClick={tikla} onMouseEnter={() => setHv(true)} onMouseLeave={() => setHv(false)} style={{ display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box', background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid ' + (hv ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))'), overflow: 'hidden', transition: 'border-color var(--hareket-hizli) var(--hareket-egri)', cursor: 'pointer', textDecoration: 'none', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minWidth: 0, ...secSt, ...style }} {...rest}>
      {alt ? <Bag {...bagOz} style={{ display: 'flex', flexDirection: 'column', textDecoration: 'none', color: 'inherit' }}>{baslik}</Bag> : baslik}
      {satirlar()}
    </Kok>
  )
}
