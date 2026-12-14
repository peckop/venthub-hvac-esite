'use client'

import React from 'react'
import { TextField } from '../form/TextField'
import { Button } from '../button/Button'
import { Chip } from '../surface/Chip'
import { kaydirmaKilit } from '../shell/KiyasBaglam'
import { sozluk, type Metin } from './metin'
import { useOdakTuzagi } from './odakTuzagi'

/* ProductPicker — ürün seçici (11-05 · Recep "ürün seçimi zor"). Masaüstünde sağdan çekmece (perde ve Esc kapatır, teklif arkada), telefonda tam ekran. Üç sütun: süzgeç · tablo · seçim.
 * Görünüş dili DataTable ile aynı. Veri, süzgeç motoru ve kayıt çağırandan; parça yalnız çizer. */
export interface ProductPickerDugum { id: string; ad: string; n?: number; secili?: boolean; acik?: boolean; onClick?: () => void; alti?: ProductPickerDugum[] }
export interface ProductPickerSuzgec { id: string; baslik: string; secenekler: Array<{ deger: string | number; ad: string; n?: number }>; secili?: Array<string | number>; onSec?: (deger: string | number) => void }
export interface ProductPickerSatir { id: string; ad: string; kod?: string; alt?: string; foto?: string; hucreler?: Record<string, string>; fiyat?: string }
export interface ProductPickerProps {
  acik?: boolean
  onKapat?: () => void
  baslik?: string
  agac?: ProductPickerDugum[]
  /** Ağacın en üstü ("Bütün katalog"). */
  kok?: { ad: string; n?: number; secili?: boolean; onClick?: () => void }
  suzgecler?: ProductPickerSuzgec[]
  arama?: string
  onArama?: (q: string) => void
  /** Etkin süzgeç çipleri. */
  cipler?: Array<{ ad: string; kaldir: () => void }>
  onTemizle?: () => void
  /** Kayıtlı süzgeçler. */
  kayitli?: Array<{ id: string; ad: string; onClick: () => void; onSil?: () => void }>
  onKaydet?: (ad: string) => void
  /** Değer sütunları (türe göre). */
  sutunlar?: Array<{ id: string; ad: string }>
  satirlar?: ProductPickerSatir[]
  /** Toplam uyan model (satirlar ilk N olabilir). */
  toplam?: number
  onDahaFazla?: () => void
  siralama?: { id: string; yon: 'artan' | 'azalan' }
  onSirala?: (id: string) => void
  /** Seçim: id → adet. */
  secim?: Record<string, number>
  onSecim?: (secim: Record<string, number>) => void
  /** Sağ liste (seçilenler, süzgeç dışındakiler dahil). */
  secilenler?: Array<{ id: string; ad: string; alt?: string; adet: number }>
  onEkle?: () => void
  ekleAd?: string
  bos?: string
  mobil?: boolean
  metin?: Metin
}

const yazi: React.CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }
const kucuk: React.CSSProperties = { fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }
const onay: React.CSSProperties = { flex: 'none', width: 'var(--simge-20)', height: 'var(--simge-20)', margin: 0, accentColor: 'hsl(var(--primary-navy))' }

export function ProductPicker({ acik = false, onKapat, baslik, agac = [], kok, suzgecler = [], arama = '', onArama, cipler = [], onTemizle, kayitli = [], onKaydet, sutunlar = [], satirlar = [], toplam, onDahaFazla, siralama, onSirala, secim = {}, onSecim, secilenler = [], onEkle, ekleAd, bos, mobil = false, metin }: ProductPickerProps) {
  const M = sozluk(metin)
  const [kad, setKad] = React.useState<string | null>(null), [suzAcik, setSuzAcik] = React.useState(false), [acilan, setAcilan] = React.useState<Record<string, boolean>>({})
  /* 11-28 B3: telefonda aramaya yazınca süzgeç çekmecesi kendiliğinden kapanır. */
  /* Ondalık ya da binlik ayraçlı adet yazılırken kutudaki yazı korunur; yoksa "2,5" 25 olur. */
  const [adetTaslak, setAdetTaslak] = React.useState<{ id: string; v: string } | null>(null)
  const onAramaS = (v: string) => { if (mobil && suzAcik && v.trim()) setSuzAcik(false); onArama?.(v) }
  const pencere = React.useRef<HTMLDivElement>(null)
  useOdakTuzagi(pencere, acik, onKapat)
  React.useEffect(() => (acik ? kaydirmaKilit() : undefined), [acik])
  if (!acik) return null
  const n = secilenler.length
  const sec = (id: string, on: boolean) => { const y = { ...secim }; if (on) y[id] = y[id] || 1; else delete y[id]; onSecim?.(y) }
  /* Adet tam sayı: "1.000" ve "1,000" binliktir; diğer ayraçlarda ayraçtan sonrası atılır. */
  const adet = (id: string, v: string) => {
    setAdetTaslak(/[.,]/.test(v) ? { id, v } : null)
    const tam = /^[1-9]\d{0,2}([.,]\d{3})+$/.test(v) ? v : v.split(/[.,]/)[0] ?? ''
    onSecim?.({ ...secim, [id]: Math.max(1, parseInt(tam.replace(/\D/g, ''), 10) || 1) })
  }
  const hepsi = satirlar.length > 0 && satirlar.every((r) => secim[r.id])
  const dugumEl = (d: ProductPickerDugum, derin: number): React.ReactNode => <React.Fragment key={d.id}><button type="button" onClick={d.onClick} aria-current={d.secili ? 'true' : undefined} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', width: '100%', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8) 0 calc(var(--bosluk-8) + ' + derin + ' * var(--bosluk-14))', border: 0, borderRadius: 'var(--radius-kucuk)', background: d.secili ? 'hsl(var(--p2-tint))' : 'transparent', ...yazi, fontWeight: d.secili ? 700 : 500, textAlign: 'left', cursor: 'pointer' }}><span style={{ flex: 1, minWidth: 0 }}>{d.ad}</span>{d.n != null ? <span style={{ ...kucuk, fontVariantNumeric: 'tabular-nums' }}>{d.n}</span> : null}</button>{d.acik && d.alti ? d.alti.map((x) => dugumEl(x, derin + 1)) : null}</React.Fragment>
  const suzEl = (g: ProductPickerSuzgec) => {
    const L = g.secenekler || [], cok = L.length > 6 && !acilan[g.id], G = cok ? L.slice(0, 6) : L
    return <fieldset key={g.id} style={{ margin: 0, padding: 'var(--bosluk-12) 0 0', border: 0, borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', display: 'flex', flexDirection: 'column', gap: 0 }}><legend style={{ padding: 0, ...yazi, fontWeight: 700 }}>{g.baslik}</legend>{G.map((o) => { const on = (g.secili || []).some((x) => String(x) === String(o.deger)); return <label key={String(o.deger)} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', minHeight: 'var(--hedef-min)', ...yazi, cursor: 'pointer' }}><input type="checkbox" checked={on} onChange={() => g.onSec?.(o.deger)} style={onay} /><span style={{ flex: 1, minWidth: 0 }}>{o.ad}</span>{o.n != null ? <span style={{ ...kucuk, fontVariantNumeric: 'tabular-nums' }}>{o.n}</span> : null}</label> })}{cok ? <Button tur="baglanti" onClick={() => setAcilan((a) => ({ ...a, [g.id]: true }))}>{M('ps.tumu', { n: L.length }, '+' + (L.length - 6))}</Button> : null}</fieldset>
  }
  const sol = (
    <aside data-ps-suzgec="" aria-label={M('ps.kategori') || undefined} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', minWidth: 0 }}>
      {kayitli.length || onKaydet ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}><b style={{ ...yazi, fontWeight: 700 }}>{M('ps.kayitli')}</b>{kayitli.map((k) => <div key={k.id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-4)' }}><button data-ds-ozel="ozel" type="button" onClick={k.onClick} style={{ flex: 1, minWidth: 0, minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8)', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'transparent', ...yazi, color: 'hsl(var(--primary-navy))', fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}>{k.ad}</button>{k.onSil ? <Button tur="kapat" aria-label={M('ps.kayitli-sil', { a: k.ad }, '× ' + k.ad)} onClick={k.onSil}>×</Button> : null}</div>)}{!kayitli.length ? <span style={kucuk}>{M('ps.kayitli-yok')}</span> : null}</div> : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><b style={{ ...yazi, fontWeight: 700, paddingBottom: 'var(--bosluk-4)' }}>{M('ps.kategori')}</b>{kok ? dugumEl({ id: '_kok', ...kok }, 0) : null}{agac.map((d) => dugumEl(d, 0))}</div>
      {suzgecler.map(suzEl)}
    </aside>
  )
  const thS: React.CSSProperties = { padding: '0 var(--bosluk-8)', height: 'var(--hedef-min)', textAlign: 'left', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-body))', background: 'hsl(var(--surface-subtle))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', whiteSpace: 'nowrap', position: 'sticky', top: 0, zIndex: 1 }
  const tdS: React.CSSProperties = { padding: 'var(--bosluk-6) var(--bosluk-8)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', verticalAlign: 'middle', ...yazi }
  const siraBas = (id: string, ad: string, sag?: boolean) => <th key={id} style={{ ...thS, textAlign: sag ? 'right' : 'left' }} aria-sort={siralama && siralama.id === id ? (siralama.yon === 'artan' ? 'ascending' : 'descending') : undefined}>{onSirala ? <button data-ds-ozel="ozel" type="button" onClick={() => onSirala(id)} style={{ minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'transparent', font: 'inherit', color: 'inherit', cursor: 'pointer' }}>{ad || id}{siralama && siralama.id === id ? (siralama.yon === 'artan' ? ' ↑' : ' ↓') : ''}</button> : ad}</th>
  const kutu = (on: boolean, f: (e: React.ChangeEvent<HTMLInputElement>) => void, ad: string) => <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 'var(--hedef-min)', minHeight: 'var(--hedef-min)', cursor: 'pointer' }}><input type="checkbox" aria-label={ad} checked={on} onChange={f} style={onay} /></label>
  const foto = (r: ProductPickerSatir) => <span style={{ flex: 'none', width: 'var(--bosluk-40)', height: 'var(--bosluk-40)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))', overflow: 'hidden', display: 'grid', placeItems: 'center' }}>{r.foto ? <img src={r.foto} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : null}</span>
  const uyan = toplam != null ? toplam : satirlar.length
  const orta = (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-8) var(--bosluk-12)' }}><div style={{ flex: mobil ? '1 1 160px' : '1 1 280px', minWidth: 0 }}><TextField id="ps-ara" etiket={M('ps.ara', null, '⌕')} yerTutucu={M('ps.ara-ipucu')} deger={arama} onDeger={onAramaS} metin={metin} /></div>{mobil ? <Button tur="cerceveli" onClick={() => setSuzAcik((x) => !x)}>{M(suzAcik ? 'ps.suzgec-kapa' : 'ps.suzgec-ac', null, '☰')}</Button> : null}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)' }}><span style={{ ...kucuk, fontVariantNumeric: 'tabular-nums' }}>{M('ps.uyan', { n: uyan })}</span>{cipler.map((c, i) => <Chip key={i} secili onClick={c.kaldir}>{c.ad}</Chip>)}{cipler.length && onTemizle ? <Button tur="baglanti" onClick={onTemizle}>{M('pu.temizle', null, '×')}</Button> : null}{onKaydet && cipler.length ? (kad == null ? <Button tur="baglanti" onClick={() => setKad('')}>{M('ps.kaydet', null, '+')}</Button> : <span style={{ display: 'flex', alignItems: 'flex-end', gap: 'var(--bosluk-8)' }}><span style={{ width: 'var(--alan-metin)' }}><TextField id="ps-kad" etiket={M('ps.kayit-ad')} deger={kad} onDeger={setKad} metin={metin} /></span><Button tur="cerceveli" disabled={!kad.trim()} onClick={() => { onKaydet(kad.trim()); setKad(null) }}>{M('ps.kaydet-k', null, '✓')}</Button></span>) : null}</div>
      {mobil && suzAcik ? <div data-ps-suzgec-dar="" style={{ maxHeight: '38vh', overflowY: 'auto', overscrollBehavior: 'contain', paddingBottom: 'var(--bosluk-8)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>{sol}</div> : null}
      <div style={{ overflow: 'auto', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', maxHeight: mobil ? 'none' : 'calc(100vh - 260px)' }}>
        {satirlar.length ? (mobil
          ? <div role="list">{satirlar.map((r) => <div key={r.id} role="listitem" style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-8)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>{kutu(!!secim[r.id], (e) => sec(r.id, e.target.checked), r.ad)}{foto(r)}<span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}><span style={{ ...yazi, fontWeight: 600 }}>{r.ad}</span><span style={kucuk}>{[r.kod, r.alt].filter(Boolean).join(' · ')}</span><span style={kucuk}>{sutunlar.map((s) => r.hucreler?.[s.id]).filter((x) => x && x !== '–').join(' · ')}</span></span><span style={{ ...yazi, fontVariantNumeric: 'tabular-nums' }}>{r.fiyat}</span></div>)}</div>
          : <table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr><th style={{ ...thS, width: 'var(--hedef-min)', padding: 0 }}>{kutu(hepsi, () => { const y = { ...secim }; satirlar.forEach((r) => { if (hepsi) delete y[r.id]; else y[r.id] = y[r.id] || 1 }); onSecim?.(y) }, M('ps.hepsi', null, '✓'))}</th>{siraBas('ad', M('ql.urun'))}{sutunlar.map((s) => siraBas(s.id, s.ad, true))}{siraBas('fiyat', M('ql.fiyat'), true)}<th style={{ ...thS, width: 'var(--sutun-kisa)', textAlign: 'right' }}>{M('ql.adet', null, '#')}</th></tr></thead>
            <tbody>{satirlar.map((r) => <tr key={r.id} aria-selected={!!secim[r.id]} style={{ background: secim[r.id] ? 'hsl(var(--p2-tint) / 0.5)' : undefined }}><td style={{ ...tdS, padding: 0 }}>{kutu(!!secim[r.id], (e) => sec(r.id, e.target.checked), r.ad)}</td><td style={{ ...tdS, minWidth: '280px' }}><span style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)' }}>{foto(r)}<span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><span style={{ fontWeight: 600 }}>{r.ad}</span><span style={kucuk}>{[r.kod, r.alt].filter(Boolean).join(' · ')}</span></span></span></td>{sutunlar.map((s) => <td key={s.id} style={{ ...tdS, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{r.hucreler?.[s.id] || '–'}</td>)}<td style={{ ...tdS, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{r.fiyat || '–'}</td><td style={{ ...tdS, textAlign: 'right' }}>{secim[r.id] ? <span onBlur={() => setAdetTaslak(null)} style={{ display: 'block' }}><TextField hucre sayisal etiket={M('ql.adet', null, '#')} deger={adetTaslak?.id === r.id ? adetTaslak.v : String(secim[r.id])} onDeger={(v) => adet(r.id, v)} metin={metin} /></span> : null}</td></tr>)}</tbody></table>)
          : <p style={{ margin: 0, padding: 'var(--bosluk-24) var(--bosluk-16)', ...kucuk, fontSize: 'var(--size-body-small)' }}>{bos || ''}</p>}
        {onDahaFazla && toplam != null && toplam > satirlar.length ? <div style={{ padding: 'var(--bosluk-8)', display: 'flex', justifyContent: 'center' }}><Button tur="baglanti" onClick={onDahaFazla}>{M('ps.daha', { n: toplam - satirlar.length }, '+' + (toplam - satirlar.length))}</Button></div> : null}
      </div>
    </section>
  )
  const secilenYazi = M('ps.secilen', { n }, String(n))
  const ekleDugmesi = <Button tur="ana" disabled={!n} onClick={onEkle}>{ekleAd || M('ps.ekle', { n }, '✓ ' + n)}</Button>
  return (
    <>{mobil ? null : <div aria-hidden="true" onClick={onKapat} style={{ position: 'fixed', inset: 0, zIndex: 79, background: 'hsl(var(--text-strong) / 0.45)' }}></div>}
      <div ref={pencere} tabIndex={-1} role="dialog" aria-modal="true" aria-label={baslik || M('ps.baslik', null, '…')} data-product-picker="" style={{ position: 'fixed', ...(mobil ? { inset: 0 } : { top: 0, right: 0, bottom: 0, width: 'min(1320px, calc(100vw - var(--bosluk-48)))', boxShadow: 'var(--shadow-overlay)', borderLeft: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }), zIndex: 80, display: 'flex', flexDirection: 'column', background: 'hsl(var(--surface-page))', fontFamily: 'var(--font-sans)' }}>
        <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: 'var(--kontrol-56)', padding: '0 var(--bosluk-16)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'hsl(var(--surface-card))' }}><b style={{ flex: 1, minWidth: 0, fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)' }}>{baslik || M('ps.baslik')}</b><Button tur="kapat" aria-label={M('ps.kapat', null, '×')} onClick={onKapat}>×</Button></div>
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: mobil ? 'var(--bosluk-12) var(--bosluk-12) calc(var(--bosluk-96) + env(safe-area-inset-bottom, 0px))' : 'var(--bosluk-20) var(--bosluk-24)', display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'minmax(190px, 220px) minmax(0,1fr)', gap: 'var(--bosluk-20)', alignItems: 'start' }}>
          {mobil ? null : <div style={{ position: 'sticky', top: 0, maxHeight: 'calc(100vh - 100px)', overflowY: 'auto' }}>{sol}</div>}
          {orta}
        </div>
        {mobil ? null : <div data-ps-alt="" style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-16)', padding: 'var(--bosluk-10) var(--bosluk-24)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'hsl(var(--surface-card))' }}><b style={{ flex: 'none', ...yazi }}>{secilenYazi}</b><span style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...kucuk }}>{secilenler.map((x) => (x.adet > 1 ? x.adet + ' × ' : '') + x.ad).join(' · ')}</span>{ekleDugmesi}</div>}
        {mobil ? <div style={{ position: 'fixed', left: 'var(--bosluk-12)', right: 'var(--bosluk-12)', bottom: 'calc(var(--bosluk-12) + env(safe-area-inset-bottom, 0px))', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-10) var(--bosluk-14)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', boxShadow: 'var(--shadow-overlay)' }}><span style={{ flex: 1, ...yazi }}>{secilenYazi}</span>{ekleDugmesi}</div> : null}
      </div></>
  )
}
