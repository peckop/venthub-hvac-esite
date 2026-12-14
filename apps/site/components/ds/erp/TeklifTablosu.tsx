'use client'

import React from 'react'
import { Button } from '../button/Button'
import { ZincirNoktalari, type ZincirAdim } from '../data/ZincirNoktalari'
import { sozluk, type Metin, type Sozluk } from './metin'
import { useOdakTuzagi } from './odakTuzagi'

/* TeklifTablosu · Teklif tablosu (f-30). Kalıp uploads/10-teklif-tablosu-7.html: HTML yapısı ve sınıfları, stil ./teklif-tablosu.css (kapsam .vh-tt).
 * Stili bileşen içe almaz (kalip.css kuralı): ilk tüketici sayfa `components/ds/erp/teklif-tablosu.css`'i içe alır; her sayfaya inmez.
 * Davranış kalıbın kendi betiğiyle aynı (arama, Hepsi/Benim/Süresi doldu, durum, sorumlu, kâr aralığı, satır seçince önizleme).
 * Yazılar sözlükten (tt.*); sözlük gelmeden tablo çizilmez (adsız düğme olmasın). Özellik anahtarları (ozellik.kar …) varsayılan açık. */
type Durum = 'taslak' | 'onay' | 'gonderildi' | 'kabul' | 'siparis' | 'kaybedildi' | 'iptal'
export interface TeklifTablosuSatir {
  id: string
  no: string
  rev: string
  musteri: string
  proje: string
  dk: Durum
  /** Grup ve süzgeç durumu; verilmezse dk. */
  dk0?: Durum
  durumAd: string
  gec: boolean
  gecerli: number | null
  acik: boolean
  bitti: boolean
  kazanildi: boolean
  sahip: string
  sorumlu: string
  sorumluKisa: string
  /** Tutarlar kuruş. */
  genel: number
  net: number
  maliyet: number | null
  karTutar: number | null
  oran: number | null
  kalem: number
  kalemler: { ad: string; tutar: number | null }[]
  gorusmeler: { tarih: string; kim: string; metin: string }[]
  bekle: number
  yas: number | null
  adim: string
  /** Küçük harfli arama metni (çağıran hazırlar, aynı yerelle). */
  arama: string
  zincir?: ZincirAdim[]
}
export interface TeklifTablosuProps {
  teklifler: TeklifTablosuSatir[]
  /** Etkin modülün alt sayfaları (7 yuva). */
  menu?: { ad: string; aktif?: boolean; onClick?: (e?: React.MouseEvent) => void }[]
  modulAd?: string
  /** Açık belge sekmeleri (2 yuva). */
  sekmeler?: { ad: string; onClick?: () => void }[]
  /** Oturumdaki kullanıcının baş harfleri (Benim süzgeci). */
  ben?: string
  ozellik?: { kar?: boolean; onizleme?: boolean; secim?: boolean; sorumlu?: boolean }
  gorunum?: 'tablo' | 'kart' | 'pano'
  kullanicilar?: { ad: string }[]
  /** Sözlük (tt.* anahtarları). */
  metin?: Metin
  /** Sayı biçimi ve arama küçültme dili. */
  yerel?: string
  /** Para simgesi. */
  para?: string
  on?: { yeni?: () => void; ac?: (id: string) => void; gonder?: (ids: string[]) => void; pdf?: (ids: string[]) => void; sil?: (ids: string[], bitti: () => void) => void; sorumlu?: (ids: string[], ad: string) => void; gorunum?: (g: string) => void; modulMenu?: (el: HTMLElement) => void; komut?: () => void }
}

const RENK: Record<Durum, string> = { taslak: 'gri', onay: 'sari', gonderildi: 'petrol', kabul: 'yesil', siparis: 'koyu-yesil', kaybedildi: 'kirmizi', iptal: 'gri' }
/* Kalıp: süresi dolan teklif kendi durumunun grubunda, etiketi kırmızı "Süresi doldu". */
const SIRA: Durum[] = ['onay', 'taslak', 'gonderildi', 'kabul', 'siparis', 'kaybedildi', 'iptal']
const DURUM = ['taslak', 'onay', 'gonderildi', 'kabul', 'siparis', 'kaybedildi', 'iptal', 'suresi-doldu'] as const
const PAY = ['taslak', 'onay', 'gonderildi', 'kabul', 'siparis'] as const

/** Kuruş → "12.345,67 ₺". kisa: tam liraysa ondalık yazılmaz (kalıbın kalem listesi). Sıfır "0,00 ₺". */
export function kurusYaz(k: number | null | undefined, yerel = 'tr-TR', kisa = false, para = '₺'): string {
  const n = Number(k || 0) / 100
  let s = n.toLocaleString(yerel, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (kisa && s.endsWith('00') && /\D00$/.test(s)) s = s.slice(0, -3)
  return s + ' ' + para
}
/** Değer zaten yüzde: bölmeden biçimlenir (bölme 1,45'i 1,4'e düşürüyordu). Eksi, yüzde simgesinden sonra yazılır (arşiv: "%-5,0"). */
const yuzde = (x: number | null | undefined, yerel: string) => {
  if (x == null) return '—'
  const p = new Intl.NumberFormat(yerel, { style: 'unit', unit: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).formatToParts(Number(x))
  const [a, b, ...kalan] = p
  return (a?.type === 'minusSign' && b?.type === 'unit' ? [b, a, ...kalan] : p).map((y) => y.value).join('')
}
const wSinif = (o: number) => {
  const L = [56, 64, 72, 80, 88], h = Math.max(0, Math.min(100, o * 3.7))
  return 'w-' + L.reduce((e, x) => (Math.abs(x - h) < Math.abs(e - h) ? x : e), 56)
}
const ort = (L: number[]) => (L.length ? L.reduce((a, b) => a + b, 0) / L.length : null)
const oranlar = (L: TeklifTablosuSatir[]) => L.map((x) => x.oran).filter((x): x is number => x != null)
const topla = (L: TeklifTablosuSatir[]) => L.reduce((a, x) => a + x.genel, 0)
const durum0 = (x: TeklifTablosuSatir) => x.dk0 ?? x.dk

/* f-32 Recep: Grupla kullanıcının seçimidir ve saklanır. Sunucuda ve ilk karede açık; kayıtlı seçim sonra uygulanır. */
const GRUPLA = 'vh-tt-grupla'
const dinleyiciler = new Set<() => void>()
let bellek: boolean | null = null
const gruplaOku = () => { try { const v = localStorage.getItem(GRUPLA); return v == null ? bellek ?? true : v !== '0' } catch { return bellek ?? true } }
const gruplaAbone = (f: () => void) => { dinleyiciler.add(f); return () => { dinleyiciler.delete(f) } }
const gruplaYaz = (v: boolean) => { bellek = v; try { localStorage.setItem(GRUPLA, v ? '1' : '0') } catch {} dinleyiciler.forEach((f) => f()) }

const Simgeler = () => (
  <svg className="pt-sprite" aria-hidden="true"><symbol id="ic-menu" viewBox="0 0 16 16"><path d="M2 4H14M2 8H14M2 12H14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></symbol><symbol id="ic-modul" viewBox="0 0 16 16"><rect x="2" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.4" /><rect x="9" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.4" /><rect x="2" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.4" /><rect x="9" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.4" /></symbol><symbol id="ic-zil" viewBox="0 0 16 16"><path d="M8 2.2C5.8 2.2 4.2 3.8 4.2 6V9.2L2.8 11.2H13.2L11.8 9.2V6C11.8 3.8 10.2 2.2 8 2.2Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /><path d="M6.5 12.6C6.8 13.4 7.3 13.8 8 13.8C8.7 13.8 9.2 13.4 9.5 12.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></symbol><symbol id="ic-arti" viewBox="0 0 12 12"><path d="M6 2V10M2 6H10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></symbol><symbol id="ic-tablo" viewBox="0 0 14 14"><path d="M2 3.5H12M2 7H12M2 10.5H12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></symbol><symbol id="ic-kart" viewBox="0 0 14 14"><rect x="2" y="2" width="4.2" height="4.2" rx="0.8" stroke="currentColor" strokeWidth="1.4" /><rect x="7.8" y="2" width="4.2" height="4.2" rx="0.8" stroke="currentColor" strokeWidth="1.4" /><rect x="2" y="7.8" width="4.2" height="4.2" rx="0.8" stroke="currentColor" strokeWidth="1.4" /><rect x="7.8" y="7.8" width="4.2" height="4.2" rx="0.8" stroke="currentColor" strokeWidth="1.4" /></symbol><symbol id="ic-pano" viewBox="0 0 14 14"><rect x="1.8" y="2.2" width="3" height="9.6" rx="0.6" stroke="currentColor" strokeWidth="1.3" /><rect x="5.5" y="2.2" width="3" height="9.6" rx="0.6" stroke="currentColor" strokeWidth="1.3" /><rect x="9.2" y="2.2" width="3" height="9.6" rx="0.6" stroke="currentColor" strokeWidth="1.3" /></symbol><symbol id="ic-acik" viewBox="0 0 14 14"><path d="M3.5 5.2L7 8.8L10.5 5.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></symbol></svg>
)

const Ikon = ({ id, boy }: { id: string; boy: number }) => <svg width={boy} height={boy} aria-hidden="true"><use href={'#' + id} /></svg>
const duz: React.CSSProperties = { border: 0, background: 'transparent', padding: 0, cursor: 'pointer' }

function SorumluListesi({ konum, kullanicilar, etiket, onSec, onKapat }: { konum: { x: number; y: number }; kullanicilar: { ad: string }[]; etiket: string; onSec: (ad: string) => void; onKapat: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null)
  useOdakTuzagi(ref, true, onKapat, { tuzak: false, ilk: 'button' })
  /* Açan düğme dış tık sayılmaz: yoksa mousedown kapatır, click yeniden açar. */
  const disari = React.useEffectEvent((e: MouseEvent) => { const h = e.target as Element; if (!ref.current?.contains(h) && !h.closest?.('[data-sorumlu-tetik]')) onKapat() })
  React.useEffect(() => {
    const f = (e: MouseEvent) => disari(e)
    document.addEventListener('mousedown', f)
    return () => document.removeEventListener('mousedown', f)
  }, [])
  return (
    <div ref={ref} role="group" aria-label={etiket} style={{ position: 'fixed', left: konum.x, top: konum.y, zIndex: 50, minWidth: 200, background: 'hsl(var(--surface-card))', border: '1px solid hsl(var(--border-hairline))', borderRadius: 6, boxShadow: '0 8px 24px hsl(0 0% 0% / .18)', padding: 6 }}>
      {(kullanicilar.length ? kullanicilar : [{ ad: '—' }]).map((u, i) => <button data-ds-ozel="ozel" key={i} type="button" className="pt-suzgec-oge" onClick={() => onSec(u.ad)}><span className="pt-suzgec-sol">{u.ad}</span></button>)}
    </div>
  )
}

export function TeklifTablosu(props: TeklifTablosuProps) {
  /* Sözlük gelmeden düğme çizilmez. */
  if (!props.metin || !Object.keys(props.metin).length) return <div className="vh-tt" data-kalip="teklif-tablosu" aria-busy="true" />
  return <Tablo {...props} metin={props.metin} />
}

function Tablo({ teklifler = [], menu = [], modulAd = '', sekmeler = [], ben = '', ozellik = {}, gorunum = 'tablo', kullanicilar = [], metin, yerel = 'tr-TR', para = '₺', on = {} }: TeklifTablosuProps & { metin: Metin }) {
  const M: Sozluk = sozluk(metin)
  const t = (k: string, p?: Record<string, string | number>) => M('tt.' + k, p)
  const oz = (k: 'kar' | 'onizleme' | 'secim' | 'sorumlu') => ozellik[k] !== false
  const tl = (k: number | null | undefined, kisa = false) => kurusYaz(k, yerel, kisa, para)
  const yuz = (x: number | null | undefined) => yuzde(x, yerel)
  const [q, setQ] = React.useState(''), [kip, setKip] = React.useState<'hepsi' | 'benim' | 'suresi-dolan'>('hepsi'), [durum, setDurum] = React.useState<string>('hepsi'), [sahip, setSahip] = React.useState('hepsi'), [minKar, setMinKar] = React.useState(0), [gunS, setGun] = React.useState(0)
  const [secId, setSecId] = React.useState<string | null>(null), [sec, setSec] = React.useState<string[]>([]), [onAcik, setOnAcik] = React.useState(true), [sorPop, setSorPop] = React.useState<{ x: number; y: number } | null>(null)
  const grupla = React.useSyncExternalStore(gruplaAbone, gruplaOku, () => true)
  const [kapaliG, setKapaliG] = React.useState<string[]>([])
  const kisayol = React.useEffectEvent((e: KeyboardEvent) => {
    if ((e.key !== 't' && e.key !== 'T') || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !on.yeni) return
    const h = e.target as HTMLElement | null
    if (h && (/INPUT|TEXTAREA|SELECT/.test(h.tagName) || h.isContentEditable || h.closest('[role="dialog"]'))) return
    on.yeni()
  })
  React.useEffect(() => {
    const f = (e: KeyboardEvent) => kisayol(e)
    document.addEventListener('keydown', f)
    return () => document.removeEventListener('keydown', f)
  }, [])
  const D = teklifler.filter((x) => !gunS || x.yas == null || x.yas <= gunS)
  const karVal = (x: TeklifTablosuSatir) => (x.oran == null || x.oran < 0 ? 0 : x.oran)
  const ara = q.trim().toLocaleLowerCase(yerel)
  const gorunur = D.filter((x) => (kip === 'hepsi' || (kip === 'benim' && x.sahip === ben) || (kip === 'suresi-dolan' && x.gec)) && (durum === 'hepsi' || durum0(x) === durum || (durum === 'suresi-doldu' && x.gec)) && (sahip === 'hepsi' || x.sahip === sahip) && karVal(x) >= minKar && (!ara || x.arama.indexOf(ara) !== -1))
  const secX = D.find((x) => x.id === secId) ?? gorunur[0] ?? null, secSet = new Set(sec)
  const isaretle = (id: string) => setSec((s) => (s.includes(id) ? s.filter((y) => y !== id) : s.concat(id)))
  const hepsiSecili = gorunur.length > 0 && gorunur.every((x) => secSet.has(x.id))
  const acikL = D.filter((x) => x.acik), bitmis = D.filter((x) => x.bitti), kab = bitmis.filter((x) => x.kazanildi), O = oranlar(D), topT = topla(D)
  const sure = (x: TeklifTablosuSatir) => (x.gecerli == null ? '' : x.gecerli < 0 ? t('doldu') : t('gun', { n: x.gecerli }))
  const ad = (k: string) => t('d_' + k)
  const durumAd = (x: TeklifTablosuSatir) => (x.gec ? ad('suresi-doldu') : x.durumAd)
  const durumN = (k: string) => (k === 'hepsi' ? D.length : D.filter((x) => durum0(x) === k || (k === 'suresi-doldu' && x.gec)).length)
  const sahipL = [...new Set(D.map((x) => x.sahip))]
  const menuSlot = [0, 1, 2, 3, 4, 5, 6].map((i) => menu[i] ?? null), sekmeSlot = [0, 1].map((i) => sekmeler[i] ?? null)
  const modulAc = (e: React.MouseEvent) => on.modulMenu?.(e.currentTarget as HTMLElement)
  const gruplar: Array<{ k: string; G: TeklifTablosuSatir[] }> = grupla
    ? SIRA.map((k) => ({ k, G: gorunur.filter((x) => durum0(x) === k) }))
    : [{ k: '*', G: SIRA.flatMap((s) => gorunur.filter((x) => durum0(x) === s)) }]
  const satirEl = (x: TeklifTablosuSatir) => (
    <tr key={x.id} className={'pt-satir' + (secX && secX.id === x.id ? ' secili' : '') + (x.gec ? ' gecikmis' : '')} data-parca="TeklifSatir" onClick={(e) => { if (!(e.target as HTMLElement).closest('input, button')) setSecId(x.id) }} onDoubleClick={() => on.ac?.(x.id)} style={{ cursor: 'pointer' }}>
      <td className="pt-orta-hucre"><input type="checkbox" checked={secSet.has(x.id)} onChange={() => isaretle(x.id)} aria-label={t('satirSec', { no: x.no || '—' })} /></td>
      <td><button data-ds-ozel="ozel" type="button" className="pt-belge-no" aria-current={secX && secX.id === x.id ? 'true' : undefined} onClick={() => setSecId(x.id)} style={duz}>{x.no || '—'}</button><span className="pt-belge-rev">{x.rev}</span></td>
      <td><span className="pt-musteri-ad">{x.musteri || '—'}</span><span className="pt-musteri-alt">{t('kalemAlt', { n: x.kalem }) + (x.proje ? ' · ' + x.proje.split(' · ')[0] : '')}</span></td>
      <td><span className={'pt-durum-hap ' + RENK[x.dk]} data-parca="DurumHapi">{durumAd(x)}</span>{x.zincir && x.zincir.length ? <span data-tt-zincir="" style={{ marginLeft: 6, verticalAlign: 'middle', display: 'inline-flex' }}><ZincirNoktalari zincir={x.zincir} /></span> : null}<span className={'pt-adim-satir' + (x.gec ? ' gecikmis-yazi' : '')}>{x.adim}</span></td>
      <td className="pt-sag-hucre"><span className="pt-tutar-deger">{tl(x.genel)}</span><span className="pt-sure-alt">{sure(x)}</span></td>
      {oz('kar') && <td className="pt-sag-hucre"><div className="pt-kar-hucre"><span className="pt-kar-yazi">{yuz(x.oran)}</span><div className="pt-kar-cubuk"><div className={'pt-kar-dolgu' + (x.oran != null && x.oran > 0 ? ' ' + wSinif(x.oran) : '')} style={x.oran != null && x.oran > 0 ? undefined : { width: 0 }}></div></div></div></td>}
      <td className="pt-orta-hucre"><span className={'pt-sorumlu-daire ' + (x.sorumlu && x.sahip === ben ? 'petrol' : 'gri')} data-parca="SorumluDaire" title={x.sorumlu || t('sorumluYok')}>{x.sorumlu ? x.sahip : '—'}</span></td>
    </tr>
  )
  const suzgec = (k: string, secili: boolean, ic: React.ReactNode) => <button key={k} type="button" className={'pt-suzgec-oge' + (secili ? ' secili' : '')} data-durum={k} aria-pressed={secili} onClick={() => setDurum(k)}>{ic}<span className="pt-suzgec-adet">{durumN(k)}</span></button>
  const nokta = (k: string) => <span className={'pt-nokta ' + (k === 'suresi-doldu' ? 'suresi' : k)}></span>
  return (
    <div className="vh-tt" data-kalip="teklif-tablosu"><Simgeler />
      <div className="pt-kabuk">
        <header className="pt-ust-serit" data-parca="UstSerit">
          <div className="pt-ust-sol">
            <div className="pt-ust-simge-grup">
              <Button tur="ikon" type="button" className="pt-ust-ikon-dugme" onClick={modulAc} style={{ cursor: 'pointer' }} aria-label={t('menu')}><Ikon id="ic-menu" boy={16} /></Button>
              <span className="pt-ust-ikon-dugme" onClick={modulAc} style={{ cursor: 'pointer' }} aria-hidden="true"><Ikon id="ic-modul" boy={15} /></span>
              <button data-ds-ozel="ozel" type="button" className="pt-ust-modul-ad" onClick={modulAc} style={duz}>{modulAd || '—'}</button>
            </div>
            <nav className="pt-ust-menuler" aria-label={t('modulMenu')}>{menuSlot.map((x, i) => (x
              ? <button data-ds-ozel="ozel" key={i} type="button" className={'pt-ust-oge' + (x.aktif ? ' aktif' : '')} aria-current={x.aktif ? 'page' : undefined} onClick={(e) => x.onClick?.(e)} style={{ borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0, cursor: 'pointer', ...(x.aktif ? {} : { background: 'transparent' }) }}>{x.ad}</button>
              : <span key={i} className="pt-ust-oge" aria-hidden="true">—</span>))}</nav>
          </div>
          <div className="pt-ust-sag">
            <div className="pt-komut-kutu"><input type="text" className="pt-komut-girdi" readOnly onClick={() => on.komut?.()} onKeyDown={(e) => { if (e.key === 'Enter') on.komut?.() }} placeholder={t('komut')} aria-label={t('komut')} /><span className="pt-komut-kisayol">Ctrl K</span></div>
            <Button tur="ikon" type="button" className="pt-ust-ikon-dugme" aria-label={t('bildirim')}><Ikon id="ic-zil" boy={15} /></Button>
            <span className="pt-md-rozet">{ben || '—'}</span>
          </div>
        </header>
        <div className="pt-sayfa-baslik" data-parca="SayfaBaslik"><div className="pt-sekme-liste" role="group" aria-label={t('sekmeler')}><button type="button" className="pt-sekme-dugme aktif" aria-current="page">{t('sekmeTeklifler')}</button>{sekmeSlot.map((x, i) => <button key={i} type="button" className="pt-sekme-dugme" disabled={!x} onClick={() => x?.onClick?.()}>{x ? x.ad : '—'}</button>)}</div></div>
        <main className="pt-icerik">
          <section className="pt-ozet-blok" aria-label={t('ozetAria')}>
            <div className="pt-ozet-satir"><h1 className="pt-sayfa-ad">{t('baslik')}</h1><div className="pt-ozet-metrikler">
              <span className="pt-ozet-metrik">{t('acik')} <strong>{t('adet', { n: acikL.length }) + ' · ' + tl(topla(acikL))}</strong></span>
              <span className="pt-ozet-metrik">{t('kabulOran')} <strong>{bitmis.length ? yuz((kab.length / bitmis.length) * 100) : '—'}</strong></span>
              {oz('kar') && <span className="pt-ozet-metrik">{t('ortKar')} <strong>{yuz(ort(O))}</strong></span>}
              <span className="pt-ozet-metrik">{t('dolacak')} <strong>{acikL.filter((x) => x.gecerli != null && x.gecerli >= 0 && x.gecerli <= 7).length}</strong></span>
              <span className="pt-ozet-metrik pt-ozet-uyari">{t('bekleyen')} <strong>{acikL.filter((x) => x.bekle > 5).length}</strong></span>
            </div></div>
            <div className="pt-pay-cubuk" role="img" aria-label={t('payAria') + ': ' + PAY.map((k) => ad(k) + ' ' + tl(topla(D.filter((x) => x.dk === k)))).join(', ')}>{PAY.map((k) => { const T = topla(D.filter((x) => x.dk === k)); return <span key={k} className={'pt-pay-' + k} title={ad(k) + ' ' + tl(T)} style={topT > 0 ? { flex: String(T / topT) } : undefined}></span> })}</div>
          </section>
          <div className="pt-arac-cubugu" data-parca="AracCubugu">
            <div className="pt-arac-sol"><button data-ds-ozel="ozel" type="button" className="pt-ana-dugme" onClick={() => on.yeni?.()}><Ikon id="ic-arti" boy={12} /><span>{t('yeni')}</span><span className="pt-tus-rozet" aria-hidden="true">T</span></button></div>
            <div className="pt-arac-orta"><input value={q} onChange={(e) => setQ(e.target.value)} className="pt-arama-kutu" type="text" placeholder={t('ara')} aria-label={t('ara')} /><div className="pt-kip-grup" role="group" aria-label={t('kapsam')}>{([['hepsi', 'hepsi'], ['benim', 'benim'], ['suresi-dolan', 'suresiDolan']] as const).map(([k, a]) => <button key={k} type="button" className={'pt-kip-dugme' + (kip === k ? ' secili' : '')} data-kip={k} aria-pressed={kip === k} onClick={() => setKip(k)}>{t(a)}</button>)}</div></div>
            <div className="pt-arac-sag">
              <div className="pt-gorunum-grup" role="group" aria-label={t('gorunumAria')}>{(['tablo', 'kart', 'pano'] as const).map((g) => <button data-ds-ozel="ozel" key={g} type="button" className={'pt-gorunum-dugme' + (gorunum === g ? ' secili' : '')} aria-pressed={gorunum === g} onClick={() => on.gorunum?.(g)}><Ikon id={'ic-' + g} boy={13} /><span>{t(g)}</span></button>)}</div>
              <button type="button" className={'pt-ikincil-dugme' + (grupla ? ' aktif' : '')} aria-pressed={grupla} onClick={() => gruplaYaz(!grupla)}>{t('grupla')}</button>
              <button data-ds-ozel="ozel" type="button" className={'pt-ikincil-dugme' + (onAcik ? ' aktif' : '')} aria-pressed={onAcik} onClick={() => setOnAcik((v) => !v)}>{t('onizleme')}</button>
            </div>
          </div>
          {oz('secim') && sec.length > 0 && <div className="pt-secim-serit"><div className="pt-secim-sol"><span>{t('secili', { n: sec.length })}</span><button data-ds-ozel="ozel" type="button" className="pt-secim-eylem" onClick={() => on.gonder?.(sec)}>{t('gonder')}</button><button data-ds-ozel="ozel" type="button" className="pt-secim-eylem" onClick={() => on.pdf?.(sec)}>{t('pdf')}</button>{oz('sorumlu') && <button data-ds-ozel="ozel" type="button" className="pt-secim-eylem" data-sorumlu-tetik="" aria-expanded={!!sorPop} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setSorPop(sorPop ? null : { x: r.left, y: r.bottom + 4 }) }}>{t('sorumluDegistir')}</button>}</div><button data-ds-ozel="ozel" type="button" className="pt-sil-dugme" onClick={() => on.sil?.(sec, () => setSec([]))}>{t('sil')}</button></div>}
          {sorPop && sec.length > 0 && <SorumluListesi konum={sorPop} kullanicilar={kullanicilar} etiket={t('sorumluDegistir')} onKapat={() => setSorPop(null)} onSec={(u) => { setSorPop(null); if (u !== '—') on.sorumlu?.(sec, u) }} />}
          <div className="pt-calisma-alani">
            <aside className="pt-suzgec-panel" aria-label={t('suzgecler')}>
              <div className="pt-suzgec-blok"><div className="pt-suzgec-baslik">{t('kayitli')}</div><div className="pt-suzgec-liste">
                {suzgec('hepsi', durum === 'hepsi', <span className="pt-suzgec-sol">{t('tumTeklifler')}</span>)}
                {suzgec('suresi-doldu', false, <span className="pt-suzgec-sol"><span className="pt-nokta suresi"></span>{t('acil')}</span>)}
              </div></div>
              <div className="pt-suzgec-blok"><div className="pt-suzgec-baslik">{t('durumlar')}</div><div className="pt-suzgec-liste">{DURUM.map((k) => suzgec(k, durum === k, <span className="pt-suzgec-sol">{nokta(k)}{ad(k)}</span>))}</div></div>
              {oz('sorumlu') && <div className="pt-suzgec-blok"><div className="pt-suzgec-baslik">{t('sorumlu')}</div><div className="pt-suzgec-liste">
                <button type="button" className={'pt-suzgec-oge' + (sahip === 'hepsi' ? ' secili' : '')} data-sahip="hepsi" aria-pressed={sahip === 'hepsi'} onClick={() => setSahip('hepsi')}><span className="pt-suzgec-sol">{t('tumu')}</span><span className="pt-suzgec-adet">{D.length}</span></button>
                {sahipL.map((h) => <button key={h} type="button" className={'pt-suzgec-oge' + (sahip === h ? ' secili' : '')} data-sahip={h} aria-pressed={sahip === h} onClick={() => setSahip(h)}><span className="pt-suzgec-sol"><span className={'pt-sorumlu-daire ' + (h === ben ? 'petrol' : 'gri')} data-parca="SorumluDaire">{h}</span><span>{D.find((y) => y.sahip === h)?.sorumluKisa || '—'}</span></span><span className="pt-suzgec-adet">{D.filter((y) => y.sahip === h).length}</span></button>)}
              </div></div>}
              <div className="pt-suzgec-blok"><div className="pt-suzgec-baslik">{t('tarih')}</div><div className="pt-tarih-haplar">{([[7, 'g7'], [30, 'g30'], [0, 'tumu']] as const).map(([g, a]) => <button data-ds-ozel="ozel" key={g} type="button" className={'pt-tarih-btn' + (gunS === g ? ' secili' : '')} aria-pressed={gunS === g} onClick={() => setGun(g)}>{t(a)}</button>)}</div></div>
              {oz('kar') && <div className="pt-suzgec-blok"><div className="pt-suzgec-baslik">{t('karAralik')}</div><select className="pt-kar-aralik-sec" aria-label={t('karAralik')} value={String(minKar)} onChange={(e) => setMinKar(Number(e.target.value))}><option value="0">{t('karTumu', { a: O.length ? yuz(Math.min(...O)) + '–' + yuz(Math.max(...O)) : '—' })}</option><option value="18">{t('kar18')}</option><option value="20">{t('kar20')}</option></select></div>}
            </aside>
            <section className="pt-tablo-panel" aria-label={t('tabloAria')}><div className="pt-tablo-kaydir"><table className="pt-tablo">
              <thead><tr><th className="pt-col-sec pt-orta-hucre"><input type="checkbox" aria-label={t('tumunuSec')} checked={hepsiSecili} onChange={() => setSec(hepsiSecili ? [] : gorunur.map((x) => x.id))} /></th><th className="pt-col-no">{t('cNo')}</th><th className="pt-col-musteri">{t('cMusteri')}</th><th className="pt-col-durum">{t('cDurum')}</th><th className="pt-col-tutar pt-sag-hucre">{t('cTutar')}</th>{oz('kar') && <th className="pt-col-kar pt-sag-hucre">{t('cKar')}</th>}<th className="pt-col-sorumlu pt-orta-hucre">{t('cSor')}</th></tr></thead>
              <tbody>{gruplar.map(({ k, G }) => {
                if (!G.length) return null
                const kp = kapaliG.includes(k)
                return <React.Fragment key={k}>{grupla && <tr className="pt-grup-satir"><td colSpan={oz('kar') ? 7 : 6}><div className="pt-grup-ic"><button data-ds-ozel="ozel" type="button" className="pt-grup-sol" aria-expanded={!kp} title={kp ? t('grupAc') : t('grupKapa')} onClick={() => setKapaliG((L) => (L.includes(k) ? L.filter((y) => y !== k) : L.concat(k)))} style={{ ...duz, color: 'inherit' }}><svg width="12" height="12" aria-hidden="true" style={kp ? { transform: 'rotate(-90deg)' } : undefined}><use href="#ic-acik" /></svg>{nokta(k)}<span>{ad(k) + ' (' + G.length + ')'}</span></button><span className="pt-grup-sag">{oz('kar') && <span className="pt-grup-kar">{t('ortKarKisa', { o: yuz(ort(oranlar(G))) })}</span>}<span className="pt-grup-tutar">{tl(topla(G))}</span></span></div></td></tr>}{(kp ? [] : G).map(satirEl)}</React.Fragment>
              })}</tbody>
            </table></div></section>
            {oz('onizleme') && onAcik && <aside className="pt-onizleme-panel" aria-label={t('onAria')}>
              <div className="pt-onizleme-ust">
                <div className="pt-onizleme-baslik"><span className="pt-onizleme-no">{secX ? (secX.no || '—') + ' · ' + secX.rev : '—'}</span><span className={'pt-durum-hap ' + (secX ? RENK[secX.dk] : 'gri')} data-parca="DurumHapi">{secX ? durumAd(secX) : '—'}</span></div>
                <div className="pt-onizleme-kutu"><div className="pt-onizleme-etiket"><span>{secX?.musteri || '—'}</span> · <span>{secX?.proje || '—'}</span></div><div className="pt-onizleme-satir"><span>{t('net')}</span><strong>{secX ? tl(secX.net) : '—'}</strong></div>{oz('kar') && <div className="pt-onizleme-satir"><span>{t('maliyet')}</span><span>{secX && secX.maliyet != null ? tl(secX.maliyet) : '—'}</span></div>}{oz('kar') && <div className="pt-onizleme-satir"><span>{t('kar')}</span><strong>{secX && secX.karTutar != null ? tl(secX.karTutar) + ' (' + yuz(secX.oran) + ')' : '—'}</strong></div>}</div>
                <div className="pt-onizleme-kutu"><div className="pt-onizleme-etiket">{t('ilk4')}</div>{(secX && secX.kalemler.length ? secX.kalemler.slice(0, 4) : [null]).map((s, i) => <div key={i} className="pt-onizleme-kalem"><span className="pt-onizleme-kalem-ad">{s ? i + 1 + '. ' + s.ad : '—'}</span><span className="pt-onizleme-kalem-tutar">{s && s.tutar != null ? tl(s.tutar, true) : ''}</span></div>)}</div>
                <div className="pt-onizleme-kutu"><div className="pt-onizleme-etiket">{t('son3')}</div>{(secX && secX.gorusmeler.length ? secX.gorusmeler.slice(0, 3) : [null]).map((g, i) => <div key={i} className="pt-gorusme-satir"><div className="pt-gorusme-ust">{g ? [g.tarih, g.kim].filter(Boolean).join(' · ') : '—'}</div><div>{g ? g.metin : t('gorusmeYok')}</div></div>)}</div>
              </div>
              <div className="pt-onizleme-alt-dugmeler"><button data-ds-ozel="ozel" type="button" className="pt-panel-btn" onClick={() => { if (secX) on.ac?.(secX.id) }}>{t('detay')}</button><button data-ds-ozel="ozel" type="button" className="pt-panel-btn petrol" onClick={() => { if (secX) on.gonder?.([secX.id]) }}>{t('gonder')}</button></div>
            </aside>}
          </div>
          <footer className="pt-alt-toplam"><span>{t('sayac', { n: D.length, g: gorunur.length })}</span><span>{oz('kar') ? t('toplam', { t: tl(topT), o: yuz(ort(O)) }) : t('toplamKarsiz', { t: tl(topT) })}</span></footer>
        </main>
      </div>
    </div>
  )
}
