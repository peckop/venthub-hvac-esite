'use client'

import React from 'react'
import { MedyaImg } from '../photo/MedyaImg'
import { TextField, type TextFieldProps } from '../form/TextField'
import { RowMenu, type RowMenuAction } from '../data/RowMenu'
import { Button } from '../button/Button'
import { ImageViewer } from '../photo/ImageViewer'
import { sozluk, type Metin } from './metin'
import { useOdakTuzagi } from './odakTuzagi'

/* QuoteLineTable — teklif satırları (11-05; 11-06 ERP satırı: sıra no · sık satır · Enter/↑↓ ile hücre gezme · set bileşeni girintili): bölüm başlığı + satır; hücreler TextField hucre.
 * Alternatif/opsiyonel satır zemin ve rozetle ayrılır, toplama girmez (VHBelge.toplam). Hesap çağıranda; tablo yalnız çizer ve değişikliği bildirir. */
export interface QuoteLine {
  id: string
  /** Satır altında küçük bilgi (11-26 E2). */
  bilgi?: string
  /** bilgi uyarı renginde. */
  bilgiUyari?: boolean
  /** İskonto üst sınırı aşıldı — hücre kiremit, odakta/üstüne gelince balon (yazı bu). */
  iskUyari?: string
  /** Ürün kodu ya da boş (serbest satır). */
  kod?: string
  ad: string
  /** Bölüm adı; "Ana › Alt" alt bölüm. */
  bolum?: string
  miktar: number | string
  birim?: string
  fiyat: number | string
  /** İskonto kademeleri (%). */
  isk?: Array<number | string>
  kdv: number | string
  /** Biçimli satır tutarı (çağıran hesaplar). */
  tutar: string
  /** Dövizli belgede TL karşılığı. */
  tutarAlt?: string
  alternatif?: boolean
  opsiyonel?: boolean
  bedel?: 'fiyatli' | 'dahil' | 'haric' | 'bedelsiz'
  /** Küçük ürün görseli adresi. */
  gorsel?: string
  /** Teslim tarihi (ISO). */
  teslim?: string
  /** Teslim kutusuna yazılmakta olan, henüz tamam olmayan değer. */
  _teslimYaz?: string | null
  /** Set bileşeni: ana satırın id'si. */
  ust?: string
  /** Set ana satırı: bileşen sayısı. */
  setAna?: number
  aciklama?: string
  /** Yalnız bu satırın açıklaması; null = ürün kaydındaki. */
  aciklamaOzel?: string | null
  tur?: 'hizmet' | 'diger'
  /** Fiyat liste fiyatından elle değiştiyse iz metni. */
  elle?: string
  /** Rozet satırında kısa not. */
  not?: string
  /** Maliyet sütunu: biçimli birim alış. */
  alis?: string
  alisKaynak?: string
  /** Satır kâr marjı %. */
  karOran?: number
  gelen?: number
  kalan?: number
  /** Stok rozeti (yalnız okunur). */
  stok?: { yazi: string; uyari?: boolean; ipucu?: string }
}
type Eylem = { ad: string; onClick?: () => void; tehlike?: boolean; disabled?: boolean }
export interface QuoteLineTableProps {
  /** Stok sütunu (satir.stok). */
  stok?: boolean
  satirlar: QuoteLine[]
  /** Maliyet sütunları (yalnız yetkili kullanıcıda). */
  maliyet?: boolean
  /** Görünen iskonto kademesi (1–3). */
  kademe?: 1 | 2 | 3
  /** Fiyatsız belge (irsaliye). */
  fiyatsiz?: boolean
  /** Gönderilmiş belge: düzenleme kapalı. */
  kilit?: boolean
  /** Fiyat başlığındaki para (TL · USD · EUR). */
  para?: string
  onDegis?: (id: string, patch: Partial<QuoteLine>) => void
  eylemler?: (id: string) => Eylem[]
  onBak?: (id: string) => void
  teslim?: boolean
  izleme?: boolean
  secili?: string[]
  onSecili?: (ids: string[]) => void
  toplu?: Array<{ ad: string; onClick: (ids: string[]) => void; tehlike?: boolean }>
  gizli?: Array<'isk' | 'kdv'>
  secKilit?: boolean
  secimOzet?: (ids: string[]) => string
  bolumler?: Record<string, { ara?: string; gizle?: boolean; opsiyonel?: boolean }>
  bolumEylem?: (bolum: string) => Eylem[]
  aktif?: string
  onAktif?: (id: string) => void
  /** Önceki revizyona göre fark. */
  fark?: Record<string, Record<string, boolean> | 'yeni'>
  onSirala?: (tasinan: string, hedef: string) => void
  bos?: string
  bosEylem?: { ad: string; onClick: () => void }
  etiket?: string
  mobil?: boolean
  metin?: Metin
  /** Sayı biçimi dili. */
  yerel?: string
  style?: React.CSSProperties
}

const sayi = (v: unknown) => Number(String(v ?? '').replace(',', '.'))

/** f-68 madde 13: kademeli iskonto tek hücrede "10+5+2". Görünen kademe yetmezse kalanlar son görünen hücrede eşdeğer tek orana çevrilir (1 kademede 10+5+2 → 16,21). */
export function iskontoDagit(isk: Array<number | string> | undefined, i: number, v: string, kademeSayisi: number): Array<number | string> {
  const a = (isk || [0, 0, 0]).slice()
  if (!v.includes('+')) { a[i] = v; return a }
  const p0 = v.split('+').map((x) => x.trim()).filter((x) => x !== '')
  const n = Math.max(1, Math.min(3, kademeSayisi || 1) - i)
  const p = p0.slice(0, n)
  if (p0.length > n) {
    const kalan = p0.slice(n - 1).reduce((m, x) => m * (1 - (sayi(x) || 0) / 100), 1)
    p[n - 1] = String(Math.round((1 - kalan) * 10000) / 100)
  }
  p.forEach((x, j) => { a[i + j] = x })
  return a
}

/** Yerel binlik ayraçlı yazımı ("1.234,5") noktalı sayı yazısına çevirir; ayraç kalıba uymuyorsa virgül ondalık sayılır. */
function sayiCoz(v: string, binlik: string, ondalik: string): string {
  const [tam = '', ...kesir] = v.split(ondalik)
  const [ilk = '', ...uc] = tam.split(binlik)
  const gruplu = kesir.length < 2 && uc.length > 0 && /^-?[1-9]\d{0,2}$/.test(ilk) && uc.every((x) => /^\d{3}$/.test(x))
  return gruplu ? [[ilk, ...uc].join(''), ...kesir].join('.') : v.replace(',', '.')
}

const AY = ' › '
const uyariRenk = 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))'
const fkRenk = 'hsl(var(--action-terracotta-deep))'
const kutuDugme: React.CSSProperties = { width: 'var(--hedef-min)', height: 'var(--hedef-min)', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'transparent', color: 'hsl(var(--text-body))', fontSize: 'var(--size-simge-yazi)', fontWeight: 700, lineHeight: 1, cursor: 'pointer' }
const caption: React.CSSProperties = { fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }
const rakam: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' }

export function QuoteLineTable({ stok = false, satirlar = [], kademe = 1, fiyatsiz = false, kilit = false, para = '', onDegis, eylemler, onBak, teslim = false, izleme = false, secili, onSecili, toplu, gizli = [], secKilit = false, secimOzet, bolumler, bolumEylem, aktif, onAktif, fark, onSirala, bos, bosEylem, etiket, mobil = false, metin, maliyet = false, yerel = 'tr-TR', style }: QuoteLineTableProps) {
  const [buy, setBuy] = React.useState<{ src: string; ad: string } | null>(null)
  const [telId, setTelId] = React.useState<string | null>(null)
  const telRef = React.useRef<HTMLDivElement>(null)
  const telKapat = () => setTelId(null)
  const telR = mobil && telId ? satirlar.find((x) => String(x.id) === telId) ?? null : null
  useOdakTuzagi(telRef, !!telR, telKapat)
  /* Görsel panelin üstünde açılır: en son açılan pencere Esc ve Tab'ı alır. */
  const buyRef = React.useRef<HTMLDivElement>(null)
  useOdakTuzagi(buyRef, !!buy, () => setBuy(null), { ilk: '[data-vh-kapat]' })
  /* Yarım yazım (odaktaki hücre): "10+" kademesi ve binlik ayraçlı sayı, değer dönüşümünde kaybolmasın. */
  const [taslak, setTaslak] = React.useState<{ k: string; v: string } | null>(null)
  const M = sozluk(metin)
  const [men, setMen] = React.useState<{ L: RowMenuAction[]; x: number; y: number } | null>(null)
  const [tasi, setTasi] = React.useState<string | null>(null), [hedef, setHedef] = React.useState<string | null>(null)
  const [kapali, setKapali] = React.useState<Record<string, boolean>>({})
  const [sonSecilen, setSonSecilen] = React.useState<string | null>(null)
  const [iskOdak, setIskOdak] = React.useState<string | null>(null)
  const ondalik = (1.1).toLocaleString(yerel).charAt(1)
  const binlik = new Intl.NumberFormat(yerel).formatToParts(11111).find((p) => p.type === 'group')?.value ?? '.'
  const menAc = (id: string, x: number, y: number) => {
    const S0 = secili || []
    if (toplu && toplu.length && S0.length > 1 && S0.includes(id)) { setMen({ L: toplu.map((t) => ({ ad: t.ad, tehlike: t.tehlike, onClick: () => t.onClick(S0) })), x, y }); return }
    const L = eylemler ? eylemler(id) : []
    if (L && L.length) setMen({ L, x, y })
  }
  const d = (id: string, k: keyof QuoteLine) => (v: string) => onDegis?.(id, { [k]: v })
  const K = fiyatsiz || gizli.includes('isk') ? [] : [0, 1, 2].slice(0, Math.max(1, Math.min(3, kademe)))
  const FY = !fiyatsiz, KD = FY && !gizli.includes('kdv')
  const hucreHata = (r: QuoteLine, k: 'miktar' | 'fiyat' | 'kdv') => (k === 'miktar' ? !(sayi(r.miktar) > 0) : k === 'fiyat' ? sayi(r.fiyat) < 0 : false)
  const iskHata = (r: QuoteLine, i: number) => { const v = sayi(r.isk?.[i] ?? 0); return !(v >= 0 && v <= 100) }
  const fk = (r: QuoteLine, k: string) => { const f = fark?.[r.id]; return !!f && (f === 'yeni' || !!f[k]) }
  /* 11-26 TASARIM F11: sayı yerel biçimde; kilitli hücrede fiyat binlik ayraçlı. Değer çekirdeğe noktalı gider. */
  const trS = (v: unknown, para2: boolean) => { const n = sayi(v); return Number.isFinite(n) ? n.toLocaleString(yerel, para2 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 3 }) : String(v) }
  const hucre = (r: QuoteLine, k: 'miktar' | 'fiyat' | 'kdv', et: string) => (kilit
    ? <span style={{ ...rakam, color: fk(r, k) ? fkRenk : undefined, fontWeight: fk(r, k) ? 700 : undefined }}>{r[k] === '' || r[k] == null ? '–' : trS(r[k], k === 'fiyat')}{fk(r, k) ? ' ▲' : ''}</span>
    : <span onBlur={() => setTaslak(null)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') setTaslak(null) }} style={{ display: 'block' }}><TextField hucre sayisal etiket={et} deger={taslak?.k === r.id + ':' + k ? taslak.v : r[k] == null ? '' : String(r[k]).replace('.', ondalik)} onDeger={(v) => { setTaslak(v.includes(binlik) ? { k: r.id + ':' + k, v } : null); d(r.id, k)(sayiCoz(v, binlik, ondalik)) }} metin={metin} hata={hucreHata(r, k)} /></span>)
  const iskH = (r: QuoteLine, i: number) => {
    const deger = r.isk?.[i], anahtar = r.id + ':' + i
    if (kilit) return <span style={{ color: fk(r, 'isk') ? fkRenk : undefined, fontWeight: fk(r, 'isk') ? 700 : undefined }}>{Number(deger) ? '%' + deger : ''}{fk(r, 'isk') && Number(deger) ? ' ▲' : ''}</span>
    const ac = () => { if (r.iskUyari) setIskOdak(anahtar) }
    const yarim = taslak?.k === anahtar ? taslak.v : null
    const dagit = (v: string) => onDegis?.(r.id, { isk: iskontoDagit(r.isk, i, v, K.length) })
    /* "+" içeren yazım odaktayken bekler; blur, Enter ya da Esc'te dağıtılır. */
    const bitir = () => { if (yarim != null) { setTaslak(null); dagit(yarim) } }
    const alan: Partial<TextFieldProps> = { yerTutucu: '0', onDeger: (v) => { if (v.includes('+')) setTaslak({ k: anahtar, v }); else { setTaslak(null); dagit(v) } } }
    return <span data-isk-hucre="" onFocus={ac} onBlur={() => { setIskOdak(null); bitir() }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') bitir() }} onMouseEnter={ac} onMouseLeave={(e) => { if (!e.currentTarget.contains(document.activeElement)) setIskOdak(null) }} style={{ position: 'relative', display: 'block' }}><TextField hucre sayisal hata={iskHata(r, i) || !!r.iskUyari} etiket={M('ql.isk', null, '%') + ' ' + (i + 1)} deger={yarim ?? (deger == null || deger === 0 ? '' : String(deger))} metin={metin} {...alan} />{r.iskUyari && iskOdak === anahtar ? <span role="status" data-isk-balon="" style={{ position: 'absolute', zIndex: 40, top: 'calc(100% + var(--bosluk-6))', right: 0, width: 'max-content', maxWidth: 'min(300px, 80vw)', display: 'flex', gap: 'var(--bosluk-8)', alignItems: 'flex-start', padding: 'var(--bosluk-10) var(--bosluk-12)', boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-ince) solid ' + fkRenk, background: 'hsl(var(--surface-card))', boxShadow: '0 var(--bosluk-8) var(--bosluk-24) calc(-1 * var(--bosluk-8)) hsl(var(--text-strong) / 0.35)', fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-strong))', textAlign: 'left', whiteSpace: 'normal', textWrap: 'pretty' }}><span aria-hidden="true" style={{ flex: 'none', display: 'grid', placeItems: 'center', width: 'var(--bosluk-20)', height: 'var(--bosluk-20)', borderRadius: '50%', background: fkRenk, color: 'hsl(var(--surface-card))', fontWeight: 700 }}>!</span><span style={{ minWidth: 0 }}><b style={{ display: 'block', color: fkRenk, fontSize: 'var(--size-body-small)' }}>{M('ql.isk-asim')}</b>{r.iskUyari}</span></span> : null}</span>
  }
  const tG = (iso: string | undefined) => (iso ? iso.split('-').reverse().join('.') : '')
  const teslimH = (r: QuoteLine) => (kilit ? <span style={rakam}>{tG(r.teslim)}</span> : <TextField hucre etiket={M('ql.teslim')} deger={r._teslimYaz != null ? r._teslimYaz : tG(r.teslim)} yerTutucu={metin?.['ql.teslim-ipucu'] ?? (yerel.startsWith('tr') ? 'GG.AA.YYYY' : 'DD.MM.YYYY')} onDeger={(v) => onDegis?.(r.id, /^\d{2}\.\d{2}\.\d{4}$/.test(v) ? { teslim: v.split('.').reverse().join('-'), _teslimYaz: null } : !v ? { teslim: '', _teslimYaz: null } : { _teslimYaz: v })} metin={metin} />)
  const ucNokta = (id: string) => (eylemler ? <button type="button" aria-label={M('dt.eylemler', null, '⋯')} aria-haspopup="menu" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); menAc(id, b.right - 240, b.bottom + 4) }} style={kutuDugme}>⋯</button> : null)
  const rozet = (r: QuoteLine) => {
    const L = [r.alternatif ? M('ql.alternatif') : r.opsiyonel ? M('ql.opsiyonel') : '', r.bedel && r.bedel !== 'fiyatli' ? M('ql.bedel-' + r.bedel) : '', r.setAna ? M('ql.set', { n: r.setAna }) : '', r.not || ''].filter(Boolean)
    return L.length ? <span style={{ fontSize: 'var(--size-tablo-bas, var(--size-caption))', fontWeight: 600, color: 'hsl(var(--tablo-bas-renk, var(--text-body)))' }}>{L.join(' · ')}</span> : null
  }
  const bag: React.CSSProperties = { padding: 0, border: 0, background: 'none', font: 'inherit', fontSize: 'var(--size-caption)', color: 'hsl(var(--primary-navy))', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer', position: 'relative' }
  const bagT = (ad2: string, f: () => void) => (ad2 ? <button data-ds-ozel="ozel" type="button" onClick={f} style={bag}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'var(--hedef-min-ic, 24px)', transform: 'translateY(-50%)' }}></span>{ad2}</button> : null)
  const aciklamaEl = (r: QuoteLine) => {
    if (r.ust) return null
    const oz = r.aciklamaOzel != null, ac = oz ? r.aciklamaOzel : r.aciklama || ''
    if (kilit) return ac ? <span data-satir-aciklama="" style={caption}>{ac}</span> : null
    if (oz) return <span data-satir-aciklama="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><TextField hucre etiket={M('ql.aciklama')} deger={r.aciklamaOzel ?? ''} yerTutucu={M('ql.aciklama-ipucu')} onDeger={(v) => onDegis?.(r.id, { aciklamaOzel: v })} metin={metin} />{r.aciklama ? <span style={{ display: 'flex', gap: 'var(--bosluk-8)', ...caption }}>{M('ql.aciklama-bu')}{bagT(M('ql.aciklama-don'), () => onDegis?.(r.id, { aciklamaOzel: null }))}</span> : null}</span>
    return <span data-satir-aciklama="" style={{ display: 'flex', flexWrap: 'wrap', gap: '0 var(--bosluk-8)', ...caption }}>{ac ? <span>{ac}</span> : null}{bagT(M(ac ? 'ql.aciklama-farkli' : 'ql.aciklama-ekle'), () => onDegis?.(r.id, { aciklamaOzel: ac ?? '' }))}</span>
  }
  const gorselYer = satirlar.some((x) => x.gorsel && !x.ust)
  const ad = (r: QuoteLine) => {
    const buyutAd = M('ql.gorsel-buyut', { a: r.ad || r.kod || '' }, r.ad || r.kod || '⊕')
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', minWidth: 0 }}>{r.gorsel && !r.ust ? <button type="button" data-ql-gorsel="" aria-label={buyutAd} title={buyutAd} onClick={() => setBuy({ src: r.gorsel as string, ad: r.ad || r.kod || '' })} style={{ position: 'relative', flex: 'none', padding: 0, border: 0, background: 'none', cursor: 'zoom-in', lineHeight: 0 }}><span aria-hidden="true" style={{ position: 'absolute', inset: 'min(0px, calc((var(--gorsel-satir, 32px) - var(--hedef-min)) / 2))' }}></span><MedyaImg src={r.gorsel} alt="" aria-hidden="true" style={{ width: 'var(--gorsel-satir, 32px)', height: 'var(--gorsel-satir, 32px)', objectFit: 'contain', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))' }} /></button> : gorselYer && !r.ust ? <span data-ql-gorsel-yer="" aria-hidden="true" style={{ flex: 'none', width: 'var(--gorsel-satir, 32px)', height: 'var(--gorsel-satir, 32px)' }}></span> : null}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0, paddingLeft: r.ust ? 'var(--bosluk-20)' : 0, borderLeft: r.ust ? 'var(--cizgi-kalin) solid hsl(var(--border-hairline))' : 0 }}>
          {kilit || r.kod ? (onBak && r.kod ? <button data-ds-ozel="baglanti" type="button" onClick={() => onBak(r.id)} style={{ position: 'relative', alignSelf: 'flex-start', padding: 0, border: 0, background: 'none', font: 'inherit', fontWeight: 600, textAlign: 'left', color: 'hsl(var(--primary-navy))', textDecoration: 'underline', textUnderlineOffset: '3px', textDecorationColor: 'hsl(var(--border-hairline))', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'var(--bosluk-24)', transform: 'translateY(-50%)' }}></span>{r.ad || r.kod}</button> : <span style={{ fontWeight: 600 }}>{r.ad || '–'}</span>) : <TextField hucre etiket={M('ql.ad')} deger={r.ad || ''} yerTutucu={M('ql.ad-ipucu')} onDeger={d(r.id, 'ad')} metin={metin} />}
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: '0 var(--bosluk-8)', ...caption }}>{r.kod ? <span>{r.kod}</span> : <span>{M('ql.tur-' + (r.tur === 'diger' ? 'diger' : 'hizmet'))}</span>}{rozet(r)}{fark?.[r.id] === 'yeni' ? <span style={{ fontSize: 'var(--size-caption)', fontWeight: 700, color: fkRenk }}>{M('ql.yeni')}</span> : null}</span>
          {aciklamaEl(r)}
          {r.bilgi ? <span data-satir-bilgi="" style={{ fontSize: 'var(--size-caption)', ...rakam, fontWeight: r.bilgiUyari ? 600 : 400, color: r.bilgiUyari ? uyariRenk : 'hsl(var(--text-body))' }}>{r.bilgi}</span> : null}
        </div></div>
    )
  }
  /* f-83 X2-48 alt bölüm: "Ana › Alt", ana bölümün hemen altında; ana bölüm katlanınca altları da gizlenir. */
  const ham: Array<{ b: string; L: QuoteLine[] }> = []
  satirlar.forEach((r) => { const b = r.bolum || ''; let g = ham.find((x) => x.b === b); if (!g) { g = { b, L: [] }; ham.push(g) } g.L.push(r) })
  const gruplar: typeof ham = []
  ham.forEach((g) => { if (g.b.includes(AY)) return; gruplar.push(g); ham.forEach((x) => { if (x.b.includes(AY) && x.b.split(AY)[0] === g.b) gruplar.push(x) }) })
  ham.forEach((x) => { if (!gruplar.includes(x)) gruplar.push(x) })
  const anaKapali = (b: string) => b.includes(AY) && !!kapali[b.split(AY)[0] ?? '']
  const kpG = (b: string) => !!kapali[b] || anaKapali(b)
  const kap: React.CSSProperties = { display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRadius: 'var(--qlt-kose, var(--radius-kart))', background: 'var(--qlt-zemin, hsl(var(--surface-card)))', border: 'var(--qlt-kenar, var(--cizgi-ince) solid hsl(var(--border-hairline)))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))', ...style }
  const bolumBas = (b: string, n0: number) => {
    if (!b) return null
    const alt = b.includes(AY), bAd = alt ? b.split(AY).slice(1).join(AY) : b
    const o = bolumler?.[b] || {}, kp = !!kapali[b]
    const ek = [M('ql.bolum-n', { n: n0 }), o.gizle ? M('ql.bolum-gizli') : '', o.opsiyonel ? M('ql.bolum-ops') : ''].filter(Boolean).join(' · ')
    return <div data-ql-bolum={b} data-ql-alt-bolum={alt ? '' : undefined} style={{ ...(alt ? { marginInlineStart: 'var(--bosluk-20)' } : {}), display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', padding: 'var(--qlt-bolum-dolgu, var(--bosluk-8) var(--bosluk-4) var(--bosluk-4) var(--bosluk-4))', background: 'var(--qlt-bolum-zemin, transparent)', color: 'var(--qlt-bolum-renk, inherit)', fontSize: 'var(--qlt-bolum-boy, inherit)' }}><button type="button" aria-expanded={!kp} onClick={() => setKapali((x) => ({ ...x, [b]: !kp }))} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8)', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'none', fontFamily: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}><span aria-hidden="true">{kp ? '▸' : '▾'}</span>{bAd}</button><span style={caption}>{ek}</span><span style={{ flex: 1 }}></span>{o.ara ? <span style={{ ...caption, ...rakam }}>{M('ql.ara-toplam')} <b style={{ color: 'hsl(var(--text-strong))' }}>{o.ara}</b></span> : null}{bolumEylem && !kilit ? <button type="button" aria-label={M('ql.bolum-eylem', { b }, '⋯ ' + b)} aria-haspopup="menu" onClick={(e) => { const L = bolumEylem(b); const r0 = e.currentTarget.getBoundingClientRect(); if (L && L.length) setMen({ L, x: r0.right - 240, y: r0.bottom + 4 }) }} style={kutuDugme}>⋯</button> : null}</div>
  }
  const menEl = men ? <RowMenu acik eylemler={men.L} konum={{ x: men.x, y: men.y }} onKapat={() => setMen(null)} etiket={M('dt.eylemler', null, '⋯')} /> : null
  const buyEl = buy ? <div ref={buyRef}><ImageViewer acik gorseller={[{ src: buy.src, alt: buy.ad }]} baslik={buy.ad} metin={metin} onKapat={() => setBuy(null)} /></div> : null
  const bosEl = !satirlar.length ? <div data-satir-bos="" style={{ flex: 'none', minHeight: 'max-content', padding: 'var(--qlt-bos-dolgu, var(--bosluk-24) var(--bosluk-16))', display: 'flex', flexDirection: 'var(--qlt-bos-yon, column)' as React.CSSProperties['flexDirection'], flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-8) var(--bosluk-12)', textAlign: 'center', color: 'hsl(var(--text-body))' }}><span style={{ flex: '0 1 auto', minWidth: 0, textWrap: 'pretty', maxWidth: 'min(52ch, 100%)', lineHeight: 1.45 }}>{bos || ''}</span>{bosEylem?.onClick ? <Button tur="cerceveli" onClick={bosEylem.onClick}>{bosEylem.ad}</Button> : null}</div> : null
  const alternatifZemin = (r: QuoteLine) => (r.alternatif || r.opsiyonel ? 'hsl(var(--surface-subtle))' : '')

  if (mobil) {
    const sat = (et: string, el: React.ReactNode) => <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) var(--alan-tutar)', alignItems: 'center', gap: 'var(--bosluk-8)' }}><span style={{ color: 'hsl(var(--text-body))' }}>{et}</span>{el}</div>
    return (
      <div data-quote-lines="" style={kap}>{bosEl}{buyEl}
        {satirlar.length ? <div role="list" aria-label={etiket} style={{ display: 'flex', flexDirection: 'column' }}>{gruplar.map((g) => <React.Fragment key={g.b || '_'}>{g.b && !anaKapali(g.b) ? <div role="listitem">{bolumBas(g.b, g.L.filter((x) => !x.ust).length)}</div> : null}{(kpG(g.b) ? [] : g.L).map((r) => {
          const isk = (r.isk || []).filter((x) => Number(x))
          const ozet = [r.kod, String(r.miktar ?? '') + (r.birim ? ' ' + r.birim : '') + (FY && r.fiyat !== '' && r.fiyat != null ? ' × ' + trS(r.fiyat, true) + (para ? ' ' + para : '') : ''), isk.length ? '%' + isk.join(' + %') + ' ' + M('ql.isk') : ''].filter(Boolean).join(' · ')
          return <div key={r.id} data-satir-id={r.id} role="listitem" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', background: alternatifZemin(r) || undefined }}>
            <div data-ql-ozet="" style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--bosluk-8)' }}><button type="button" aria-expanded={telId === String(r.id)} aria-haspopup="dialog" data-ql-ac="" onClick={() => setTelId(String(r.id))} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-start', gap: 'var(--bosluk-10)', minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'transparent', font: 'inherit', textAlign: 'left', color: 'hsl(var(--text-strong))', cursor: 'pointer' }}>{r.gorsel && !r.ust ? <MedyaImg src={r.gorsel} alt="" aria-hidden="true" style={{ flex: 'none', width: 'var(--gorsel-44)', height: 'var(--gorsel-44)', objectFit: 'contain', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))' }} /> : null}<span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><span style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--bosluk-8)', minWidth: 0 }}><b style={{ flex: 1, minWidth: 0, fontWeight: 600, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{r.ad || r.kod || M('ql.urun')}</b>{FY ? <b style={{ flex: 'none', ...rakam }}>{r.tutar}</b> : null}</span>{rozet(r)}<span style={{ ...caption, ...rakam }}>{ozet}</span></span></button>{ucNokta(r.id)}</div>
          </div>
        })}</React.Fragment>)}</div> : null}
        {telR ? <><div data-ql-ort="" aria-hidden="true" onClick={telKapat} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'hsl(var(--text-strong) / .45)' }} /><div data-ql-panel="" role="dialog" aria-modal="true" aria-label={telR.ad || telR.kod || M('ql.urun', null, '…')} tabIndex={-1} ref={telRef} style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 91, maxHeight: '88vh', display: 'flex', flexDirection: 'column', background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart) var(--radius-kart) 0 0', boxShadow: 'var(--shadow-overlay)', outline: 'none' }}><div style={{ flex: '1 1 auto', minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}><div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--bosluk-8)' }}><div style={{ flex: 1, minWidth: 0 }}>{ad(telR)}</div><button type="button" aria-label={M('ql.kapat', null, '×')} data-ql-kapa="" onClick={telKapat} style={{ flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', padding: 0, border: 0, background: 'transparent', font: 'inherit', color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}>{'▴'}</button>{ucNokta(telR.id)}</div>{sat(M('ql.adet'), hucre(telR, 'miktar', M('ql.adet', null, '#')))}{FY ? sat(M('ql.fiyat') + (para ? ' (' + para + ')' : ''), hucre(telR, 'fiyat', M('ql.fiyat', null, '¤'))) : null}{K.map((i) => <React.Fragment key={i}>{sat(M('ql.isk') + (K.length > 1 ? ' ' + (i + 1) : '') + ' %', iskH(telR, i))}</React.Fragment>)}{KD ? sat(M('ql.kdv') + ' %', hucre(telR, 'kdv', M('ql.kdv', null, '%'))) : null}{FY ? <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-8)', fontWeight: 700 }}><span>{M('ql.tutar')}</span><span style={rakam}>{telR.tutar}</span></div> : null}</div><div data-ql-panel-alt="" style={{ flex: 'none', display: 'flex', justifyContent: 'flex-end', padding: 'var(--bosluk-10) var(--bosluk-16)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}><Button tur="ana" onClick={telKapat}>{metin?.['tk.tamam'] != null ? M('tk.tamam') : M('ql.kapat', null, '✓')}</Button></div></div></> : null}
        {menEl}
      </div>
    )
  }

  const th: React.CSSProperties = { padding: '0 var(--bosluk-8)', height: 'var(--qlt-bas-boy, var(--tablo-satir, var(--hedef-min)))', textAlign: 'left', fontSize: 'var(--size-tablo-bas, var(--size-caption))', fontWeight: 'var(--qlt-bas-agirlik, 600)' as React.CSSProperties['fontWeight'], color: 'hsl(var(--tablo-bas-renk, var(--text-body)))', background: 'hsl(var(--qlt-bas-zemin, var(--surface-subtle)))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', whiteSpace: 'nowrap' }
  const td: React.CSSProperties = { padding: 'var(--qlt-hucre-dolgu, var(--bosluk-2) var(--bosluk-8))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', verticalAlign: 'middle' }
  const sag: React.CSSProperties = { ...th, textAlign: 'right' }
  const tdSag: React.CSSProperties = { ...td, textAlign: 'right' }
  const sec = !!onSecili && (!kilit || secKilit)
  const n = (FY ? 5 : 3) + (stok ? 1 : 0) + (KD ? 1 : 0) + K.length + (teslim ? 1 : 0) + (izleme ? 2 : 0) + (eylemler ? 1 : 0) + (sec ? 1 : 0) + (maliyet && !fiyatsiz ? 2 : 0)
  const S = secili || [], tumId = satirlar.filter((r) => !r.ust).map((r) => r.id), hepsi = tumId.length > 0 && tumId.every((x) => S.includes(x))
  const kutu = (v: boolean, f: () => void, et: string) => <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'var(--hedef-min)', height: 'var(--hedef-min)', transform: 'translate(-50%,-50%)' }}></span><input type="checkbox" checked={v} onChange={f} aria-label={et} style={{ width: 'var(--onay-kutu, var(--simge-16))', height: 'var(--onay-kutu, var(--simge-16))', margin: 0, accentColor: 'hsl(var(--primary-navy))', cursor: 'pointer' }} /></label>
  /* Klavye (11-06): Enter / ↓ alttaki satırın aynı hücresine, ↑ üsttekine; Tab tarayıcıda. Ctrl A hepsini seç · Esc seçimi kaldır (hücre dışında). */
  const tus = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement
    if (sec && t.tagName !== 'INPUT' && t.tagName !== 'TEXTAREA') {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); onSecili?.(tumId); return }
      if (e.key === 'Escape' && S.length) { e.preventDefault(); onSecili?.([]); return }
    }
    if (t.tagName !== 'INPUT') return
    const yon = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!yon) return
    const tdE = t.closest('td'), trE = t.closest('tr')
    if (!tdE || !trE) return
    const sut = [...trE.children].indexOf(tdE)
    let s: Element | null = trE
    do { s = yon > 0 ? s.nextElementSibling : s.previousElementSibling } while (s && !s.hasAttribute('data-ql-satir'))
    const h = s?.children[sut]?.querySelector('input')
    if (h) { e.preventDefault(); h.focus(); h.select() }
  }
  const sur = !!onSirala && !kilit
  /* Sıra numarası: görünen satırlar içinde, set bileşenleri saymaz. */
  const siraNo = new Map<string, number>()
  let sira = 0
  gruplar.forEach((g) => { if (!kpG(g.b)) g.L.forEach((r) => { if (!r.ust) siraNo.set(r.id, ++sira) }) })
  const satirEl = (r: QuoteLine) => {
    const ak = aktif === r.id, sc = S.includes(r.id)
    const zemin = ak || sc ? 'hsl(var(--p2-tint, var(--surface-subtle)))' : alternatifZemin(r)
    const tasinir = sur && !r.ust
    return <tr key={r.id} data-ql-satir="" data-satir-id={r.id} aria-selected={sc || undefined} draggable={tasinir || undefined}
      onDragStart={tasinir ? (e) => { setTasi(r.id); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', r.id) } catch {} } : undefined}
      onDragOver={sur && tasi ? (e) => { e.preventDefault(); if (hedef !== r.id) setHedef(r.ust || r.id) } : undefined}
      onDrop={sur && tasi ? (e) => { e.preventDefault(); onSirala?.(tasi, r.ust || r.id); setTasi(null); setHedef(null) } : undefined}
      onDragEnd={sur ? () => { setTasi(null); setHedef(null) } : undefined}
      onFocus={onAktif ? () => onAktif(r.id) : undefined}
      onClick={(e) => {
        if (sec && !r.ust && (e.shiftKey || e.ctrlKey || e.metaKey) && !/^(INPUT|BUTTON|SELECT|TEXTAREA|LABEL)$/.test((e.target as HTMLElement).tagName)) {
          e.preventDefault()
          let x2: string[]
          if (e.shiftKey && sonSecilen && tumId.includes(sonSecilen)) { const a0 = tumId.indexOf(sonSecilen), b0 = tumId.indexOf(r.id); x2 = Array.from(new Set(S.concat(tumId.slice(Math.min(a0, b0), Math.max(a0, b0) + 1)))) }
          else x2 = sc ? S.filter((x) => x !== r.id) : S.concat(r.id)
          setSonSecilen(r.id); onSecili?.(x2); return
        }
        onAktif?.(r.id)
      }}
      onMouseEnter={(e) => { if (!ak && !sc) e.currentTarget.style.background = 'hsl(var(--surface-subtle))' }} onMouseLeave={(e) => { e.currentTarget.style.background = zemin }}
      onContextMenu={eylemler ? (e) => { e.preventDefault(); menAc(r.id, e.clientX, e.clientY) } : undefined}
      style={{ boxShadow: hedef === r.id && tasi && tasi !== r.id ? 'inset 0 2px 0 hsl(var(--primary-navy))' : undefined, opacity: tasi === r.id ? 0.5 : undefined, background: zemin || undefined }}>
      {sec ? <td style={td}>{r.ust ? null : kutu(sc, () => { setSonSecilen(r.id); onSecili?.(sc ? S.filter((x) => x !== r.id) : S.concat(r.id)) }, M('ql.sec', null, '✓') + ': ' + (r.ad || r.kod || ''))}</td> : null}
      <td style={{ ...tdSag, color: 'hsl(var(--text-body))', ...rakam }}>{r.ust ? '' : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-4)' }}>{sur ? <span aria-hidden="true" title={M('ql.surukle') || undefined} style={{ cursor: 'grab', color: 'hsl(var(--text-muted))', letterSpacing: '-2px' }}>⋮⋮</span> : null}{siraNo.get(r.id)}</span>}</td>
      <td style={td}>{ad(r)}</td>
      {stok ? <td data-ql-stok="" style={td}>{r.stok && !r.ust ? <span data-ql-stok-etiket="" data-uyari={r.stok.uyari ? '' : undefined} title={r.stok.ipucu || undefined} style={{ display: 'inline-block', padding: '1px var(--bosluk-6)', borderRadius: 'var(--radius-kucuk)', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', background: r.stok.uyari ? 'hsl(var(--durum-sari, 37 65% 47%) / .16)' : 'hsl(var(--accent-air-green) / .12)', color: r.stok.uyari ? 'hsl(var(--text-strong))' : 'hsl(var(--accent-air-green-deep, var(--accent-air-green)))' }}>{r.stok.yazi}</span> : null}</td> : null}
      <td style={tdSag}>{hucre(r, 'miktar', M('ql.adet', null, '#'))}</td>
      {izleme ? <><td data-iz-gelen="" style={{ ...tdSag, ...rakam }}>{r.ust || r.gelen == null ? '' : r.gelen}</td><td data-iz-kalan="" style={{ ...tdSag, ...rakam, fontWeight: Number(r.kalan) > 0 ? 600 : 400 }}>{r.ust || r.kalan == null ? '' : r.kalan}</td></> : null}
      {FY ? <td style={tdSag}>{hucre(r, 'fiyat', M('ql.fiyat', null, '¤'))}{r.elle ? <span data-fiyat-elle="" title={r.elle} style={{ display: 'block', ...caption }}>{M('ql.elle')}</span> : null}</td> : null}
      {K.map((i) => <td key={i} style={tdSag}>{iskH(r, i)}</td>)}
      {KD ? <td style={tdSag}>{hucre(r, 'kdv', M('ql.kdv', null, '%'))}</td> : null}
      {teslim ? <td style={td}>{teslimH(r)}</td> : null}
      {FY ? <td style={{ ...tdSag, fontWeight: 700, whiteSpace: 'nowrap', ...rakam }}>{r.tutar}{r.tutarAlt ? <span data-ql-tl="" style={{ display: 'block', fontWeight: 400, ...caption }}>{r.tutarAlt}</span> : null}</td> : null}
      {maliyet && FY ? <><td style={{ ...tdSag, whiteSpace: 'nowrap', ...rakam, lineHeight: 1.25 }}>{r.alis || '–'}{r.alisKaynak ? <span style={{ display: 'block', ...caption }}>{r.alisKaynak}</span> : null}</td><td style={{ ...tdSag, whiteSpace: 'nowrap', fontWeight: 600, ...rakam, color: r.karOran == null ? 'hsl(var(--text-body))' : r.karOran < 15 ? 'hsl(var(--status-danger))' : r.karOran < 25 ? 'hsl(var(--uyari-renk, var(--warn-amber)))' : 'hsl(var(--accent-air-green))' }}>{r.karOran == null ? '–' : <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 'var(--bosluk-2)' }}><span>{new Intl.NumberFormat(yerel, { style: 'percent', maximumFractionDigits: 2 }).format(r.karOran / 100)}</span><span aria-hidden="true" style={{ width: 'var(--bosluk-44, 44px)', height: 'var(--bosluk-4)', borderRadius: 'var(--bosluk-96)', background: 'hsl(var(--surface-inset))', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: Math.max(0, Math.min(100, Math.abs(Number(r.karOran) || 0) * 2.5)) + '%', background: r.karOran < 15 ? 'hsl(var(--status-danger))' : 'hsl(var(--accent-air-green))' }}></span></span></span>}</td></> : null}
      {eylemler ? <td style={{ ...td, padding: 0 }}>{ucNokta(r.id)}</td> : null}
    </tr>
  }
  return (
    <div data-quote-lines="" style={kap}>
      {sec && S.length && toplu && toplu.length ? <div data-ql-toplu="" role="toolbar" aria-label={M('ql.toplu', null, '…')} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-4) var(--bosluk-16)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', background: 'hsl(var(--p2-tint, var(--surface-subtle)))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}><b>{M('ql.secili-n', { n: S.length }, String(S.length))}{secimOzet ? ' · ' + secimOzet(S) : ''}</b>{toplu.map((t, i) => <button data-ds-ozel="ozel" key={i + ':' + t.ad} type="button" onClick={() => t.onClick(S)} style={{ minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'none', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 700, color: t.tehlike ? fkRenk : 'hsl(var(--primary-navy))', cursor: 'pointer' }}>{t.ad}</button>)}<button data-ds-ozel="ozel" type="button" onClick={() => onSecili?.([])} style={{ marginLeft: 'auto', minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'none', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', cursor: 'pointer' }}>{M('ql.secimi-kaldir', null, '×')}</button></div> : null}
      <div data-ql-kap="" style={{ overflowX: 'auto', overflowY: 'hidden' }}>
        <table aria-label={etiket} onKeyDown={kilit ? undefined : tus} onFocus={(e) => { const t: EventTarget = e.target; if (t instanceof HTMLInputElement) t.select() }} style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <colgroup>{sec ? <col style={{ width: 'var(--sutun-kutu, 36px)' }} /> : null}<col style={{ width: 'var(--sutun-no, 40px)' }} /><col style={{ width: 'auto', minWidth: 'var(--tablo-ilk-dar)' }} />{stok ? <col style={{ width: 'var(--sutun-kisa)' }} /> : null}<col style={{ width: 'var(--sutun-kisa)' }} />{izleme ? <><col style={{ width: 'var(--sutun-kisa)' }} /><col style={{ width: 'var(--sutun-kisa)' }} /></> : null}{FY ? <col style={{ width: 'var(--sutun-orta)' }} /> : null}{K.map((i) => <col key={i} style={{ width: 'var(--sutun-isk)' }} />)}{KD ? <col style={{ width: 'var(--sutun-kisa)' }} /> : null}{teslim ? <col style={{ width: 'var(--sutun-orta)' }} /> : null}{FY ? <col style={{ width: 'var(--sutun-orta)' }} /> : null}{maliyet && FY ? <><col style={{ width: 'var(--sutun-orta)' }} /><col style={{ width: 'var(--sutun-kisa)' }} /></> : null}{eylemler ? <col style={{ width: 'var(--hedef-min)' }} /> : null}</colgroup>
          <thead><tr>{sec ? <th style={th}>{kutu(hepsi, () => onSecili?.(hepsi ? [] : tumId), M('ql.hepsini-sec', null, '✓'))}</th> : null}<th style={sag}>#</th><th style={th}>{M('ql.urun')}</th>{stok ? <th data-ql-stok-bas="" style={th}>{M('ql.stok')}</th> : null}<th style={sag}>{izleme ? M('ql.iz-siparis') : M('ql.adet')}</th>{izleme ? <><th style={sag}>{M('ql.iz-gelen')}</th><th style={sag}>{M('ql.iz-kalan')}</th></> : null}{FY ? <th style={sag}>{M('ql.fiyat')}{para ? ' · ' + para : ''}</th> : null}{K.map((i) => <th key={i} style={sag}>{M('ql.isk')}{K.length > 1 ? ' ' + (i + 1) : ''} %</th>)}{KD ? <th style={sag}>{M('ql.kdv')} %</th> : null}{teslim ? <th style={th}>{M('ql.teslim')}</th> : null}{FY ? <th style={sag}>{M('ql.tutar')}</th> : null}{maliyet && FY ? <><th style={sag}>{M('ql.alis')}</th><th style={sag}>{M('ql.kar-oran')}</th></> : null}{eylemler ? <td style={th}></td> : null}</tr></thead>
          <tbody>{gruplar.map((g) => <React.Fragment key={g.b || '_'}>{g.b && !anaKapali(g.b) ? <tr><td colSpan={n} style={{ padding: 0, borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>{bolumBas(g.b, g.L.filter((x) => !x.ust).length)}</td></tr> : null}{(kpG(g.b) ? [] : g.L).map(satirEl)}</React.Fragment>)}</tbody>
        </table>
      </div>
      {bosEl}{buyEl}{menEl}
    </div>
  )
}
