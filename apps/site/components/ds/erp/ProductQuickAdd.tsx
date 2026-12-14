'use client'

import React from 'react'
import { Button } from '../button/Button'
import { sozluk, type Metin } from './metin'

/* ProductQuickAdd — teklifte hızlı ürün ekleme (11-05). Kutu + altında öneri listesi (listbox). Yazıdaki "× n" / "x n" adet olur. Ürüne özgü bir şey bilmez.
 * ↑↓ seçer, Enter ilkini (ya da seçiliyi) ekler, Esc kapatır. Liste sonundaki "Katalogda ara" ve "Hızlı ürün" satırları da ok tuşlarıyla seçilir. */
export interface ProductQuickAddOneri { id: string; ad: string; alt?: string; sag?: string }
export interface ProductQuickAddProps {
  /** Seç ya da oluştur (TSR-89): kutunun sağında kesik çizgili "+ Yeni ürün"; onClick'e yazılan ad gelir. */
  yeni?: { ad: string; onClick: (yazi: string) => void }
  /** f-126: kutunun sağında tek "Ürün ekle" düğmesi. Verilince `yeni` ayrı düğme olmaz, liste sonunda iki satır olur. */
  pencere?: { ad: string; onClick: (yazi: string) => void }
  deger?: string
  onDeger?: (q: string) => void
  oneriler?: ProductQuickAddOneri[]
  /** Seçilen ürün ve adet (yazıdaki "× n", yoksa 1). */
  onSec?: (id: string, adet: number) => void
  /** Yazıda "+" varsa Enter: her parça {q, n} olarak gelir ("4 QE60 + montaj"). */
  onCoklu?: (parcalar: Array<{ q: string; n: number }>) => void
  /** Eşleşme yokken Enter (ikinci kez): serbest satır (yazı ad olur). */
  onSerbest?: (ad: string, adet: number) => void
  etiket?: string
  yerTutucu?: string
  /** Form alanı kipi: seçimden sonra kutu boşalmaz. */
  kalici?: boolean
  zorunlu?: boolean
  /** Kiremit çerçeve + aria-invalid; aciklama kırmızı yazılır. */
  hata?: boolean
  /** Kutunun altındaki satır. */
  aciklama?: string
  metin?: Metin
  style?: React.CSSProperties
}

/** "AVE-20200 × 2" ve "2 lineo" → {q, n}. */
export function hizliYaziCoz(s: string): { q: string; n: number } {
  const son = String(s || '').match(/^(.*?)\s*[×xX*]\s*(\d+)\s*$/)
  if (son) return { q: (son[1] ?? '').trim(), n: Math.max(1, Number(son[2])) }
  const bas = String(s || '').trim().match(/^(\d+)\s*(?:[×xX*]|adet)?\s+(.+)$/i)
  return bas ? { q: (bas[2] ?? '').trim(), n: Math.max(1, Number(bas[1])) } : { q: String(s || '').trim(), n: 1 }
}

export function ProductQuickAdd({ yeni, pencere, deger = '', onDeger, oneriler = [], onSec, onSerbest, onCoklu, etiket, yerTutucu, kalici = false, zorunlu = false, hata = false, aciklama, metin, style }: ProductQuickAddProps) {
  const M = sozluk(metin)
  /* i null: kullanıcı ok tuşuna basmadı; öneri varsa ilki seçili sayılır. */
  const [i, setI] = React.useState<number | null>(null), [acik, setAcik] = React.useState(false), [sor, setSor] = React.useState(false)
  const id = React.useId()
  const zaman = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  React.useEffect(() => () => { if (zaman.current) clearTimeout(zaman.current) }, [])
  const cok = !!onCoklu && deger.includes('+'), cokN = cok ? deger.split('+').filter((x) => x.trim()).length : 0
  const L = cok ? [] : oneriler.slice(0, 8), yazi = hizliYaziCoz(deger).q, goster = acik && yazi.length > 0
  const ekler: Array<{ kip: 'pencere' | 'yeni'; yazi: string }> = goster && pencere?.ad && !cok
    ? [{ kip: 'pencere', yazi: M('pq.katalogda-ara', null, pencere.ad) }, ...(yeni?.onClick ? [{ kip: 'yeni' as const, yazi: M('pq.hizli-urun', { a: yazi }, yeni.ad) }] : [])]
    : []
  const toplam = L.length + ekler.length
  const aktif = i ?? (L.length ? 0 : -1)
  const listeli = goster && toplam > 0
  const sec = (o: ProductQuickAddOneri) => { onSec?.(o.id, hizliYaziCoz(deger).n); if (!kalici) onDeger?.(''); setI(null); setAcik(false) }
  const ekSec = (kip: 'pencere' | 'yeni') => { setAcik(false); if (kip === 'pencere') pencere?.onClick(yazi); else yeni?.onClick(yazi) }
  const tus = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAcik(true); setI(Math.min(toplam - 1, aktif + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, aktif - 1)) }
    else if (e.key === 'Escape') { if (goster) e.preventDefault(); setAcik(false) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (onCoklu && deger.includes('+')) { const P = deger.split('+').map(hizliYaziCoz).filter((x) => x.q); if (P.length) { onCoklu(P); onDeger?.(''); setAcik(false); return } }
      const { q, n } = hizliYaziCoz(deger)
      const oneri = L[aktif], ek = ekler[aktif - L.length]
      if (oneri) sec(oneri)
      else if (ek) ekSec(ek.kip)
      else if (q && onSerbest) { if (!sor) { setSor(true); setAcik(true); return } setSor(false); onSerbest(q, n); onDeger?.('') }
    }
  }
  const kutu = (
    <input id={id} type="text" role="combobox" aria-label={etiket ? undefined : yerTutucu || M('pq.ara', null, '…')} aria-expanded={listeli} aria-controls={listeli ? id + '-l' : undefined} aria-activedescendant={listeli && aktif >= 0 ? id + '-o' + aktif : undefined} aria-autocomplete="list" aria-required={zorunlu || undefined} aria-invalid={hata || undefined} aria-describedby={aciklama ? id + '-a' : undefined} autoComplete="off" value={deger} placeholder={yerTutucu}
      onChange={(e) => { onDeger?.(e.target.value); setAcik(true); setI(null); setSor(false) }} onKeyDown={tus} onFocus={() => { if (zaman.current) clearTimeout(zaman.current); setAcik(true) }} onBlur={() => { if (zaman.current) clearTimeout(zaman.current); zaman.current = setTimeout(() => setAcik(false), 150) }}
      style={{ boxSizing: 'border-box', width: '100%', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', border: 'var(--cizgi-ince) solid ' + (hata ? 'hsl(var(--status-danger))' : 'hsl(var(--border-control))'), borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }} />
  )
  const sar = <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex' }}>{kutu}</span>
  const yeniAd = yeni?.ad ? yeni.ad.replace(/^\+\s*/, '') : ''
  const ogeStil = (k: number): React.CSSProperties => ({ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-6) var(--bosluk-10)', borderRadius: 'var(--radius-kucuk)', background: k === aktif ? 'hsl(var(--surface-subtle))' : 'transparent', cursor: 'pointer' })
  return (
    <div data-product-quick-add="" style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', fontFamily: 'var(--font-sans)', ...style }}>
      {etiket ? <label htmlFor={id} style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{etiket}{zorunlu ? <span aria-hidden="true" style={{ color: 'hsl(var(--field-required))' }}> *</span> : null}</label> : null}
      {pencere?.ad
        ? <span style={{ display: 'flex', alignItems: 'stretch', gap: 'var(--bosluk-8)', minWidth: 0 }}>{sar}<Button tur="cerceveli" data-urun-ekle="" onMouseDown={(e: React.MouseEvent) => e.preventDefault()} onClick={() => { setAcik(false); pencere.onClick(yazi) }}>{pencere.ad}</Button></span>
        : yeni && yeniAd
          ? <span style={{ display: 'flex', alignItems: 'stretch', gap: 'var(--bosluk-6)', minWidth: 0 }}>{sar}<button type="button" data-alan-yeni="" onMouseDown={(e) => e.preventDefault()} onClick={() => yeni.onClick(yazi)} aria-label={yeniAd} title={yeniAd} style={{ position: 'relative', flex: 'none', width: 'var(--hedef-min)', minHeight: 'var(--hedef-min)', padding: 0, border: 'var(--cizgi-ince) dashed hsl(var(--primary-navy) / 0.55)', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', minHeight: '100%', transform: 'translateY(-50%)' }}></span><span aria-hidden="true">+</span></button></span>
          : kutu}
      {aciklama ? <span id={id + '-a'} style={{ fontSize: 'var(--size-caption)', color: hata ? 'hsl(var(--status-danger))' : 'hsl(var(--text-body))' }}>{aciklama}</span> : null}
      {goster ? <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 40, marginTop: 'var(--bosluk-4)', padding: 'var(--bosluk-4)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', boxShadow: 'var(--shadow-overlay)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', maxHeight: '360px', overflowY: 'auto' }}>
        {L.length ? null : <div role="status" style={{ padding: 'var(--bosluk-10)', fontSize: 'var(--size-body-small)', fontWeight: sor ? 600 : 400, color: sor ? 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))' : 'hsl(var(--text-body))' }}>{cok ? M('pq.coklu', { n: cokN }) : onSerbest ? M(sor ? 'pq.serbest-sor' : 'pq.serbest', { a: yazi }) : M('pq.yok')}</div>}
        {listeli ? <ul id={id + '-l'} role="listbox" aria-label={etiket || yerTutucu || M('pq.ara', null, '…')} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {L.map((o, k) => <li key={o.id} id={id + '-o' + k} role="option" aria-selected={k === aktif} onMouseDown={(e) => { e.preventDefault(); sec(o) }} onMouseEnter={() => setI(k)} style={ogeStil(k)}>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{o.ad}</span>{o.alt ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{o.alt}</span> : null}</span>
            {o.sag ? <span style={{ flex: 'none', fontSize: 'var(--size-body-small)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{o.sag}</span> : null}
          </li>)}
          {ekler.map((x, j) => <li key={x.kip} id={id + '-o' + (L.length + j)} role="option" aria-selected={L.length + j === aktif} data-pq-pencere={x.kip === 'pencere' ? '' : undefined} data-pq-yeni={x.kip === 'yeni' ? '' : undefined} onMouseDown={(e) => { e.preventDefault(); ekSec(x.kip) }} onMouseEnter={() => setI(L.length + j)} style={{ ...ogeStil(L.length + j), borderTop: j === 0 ? 'var(--cizgi-ince) solid hsl(var(--border-row))' : undefined, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{x.yazi}</li>)}
        </ul> : null}
      </div> : null}
    </div>
  )
}
