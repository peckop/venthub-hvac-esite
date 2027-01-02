'use client'

import React from 'react'
import { RowMenu } from '../data/RowMenu'
import { DurumCubuguBaglam, OlcuBaglam } from '../shell/KiyasBaglam'
import { aramasizSorgu, DepoKapsamiBaglam, kapsamliAnahtar } from './DepoKapsami'
import { arama as ARAMA, aramaOner } from './arama'
import { ViewToggle } from './ViewToggle'

/* ListToolbar — S5 parca/ListToolbar (DESIGN-MENU). Tek araç çubuğu (karar 7): arama · model sayısı · Sırala · Grupla (kat kapsamında yok) · Liste/Kart · Sütunlar.
 * `kip="panel"` (11-06 · liste kalıbı): üstte görünüm sekmeleri (Tümü · Müşteriler · Pasif …, sayılı), altında tek satır: arama · süzgeç düğmeleri (seçilince "Rol: Müşteri ×") · sağda kayıt sayısı.
 * Süzgeç nesnesi SelectField props'uyla aynı ({ baslik, secenekler, secili, onSec }); sayfa var olanı verir. */
export type ListToolbarSira = 'seri' | 'debi-artan' | 'debi-azalan' | 'basinc-azalan' | 'ses' | 'guc'
export type ListToolbarGrup = 'yok' | 'seri' | 'cap' | 'devir' | 'motor'

/** Panel kipi süzgeci: SelectField props'uyla aynı nesne (sayfa var olanı verir). */
export interface ListToolbarSuzgec {
  baslik: string
  secenekler: Array<{ deger: string; ad: string }>
  secili?: string
  onSec?: (v: string) => void
  /** f-69 (Recep 12-03): aralık süzgeci — menü yerine "en az / en çok" sayı kutusu açılır; secenekler[1..] (ör. Fiyatı yok) altında kalır. ozet doluysa düğmede "başlık: ozet ×". */
  aralik?: { enAz?: string; enCok?: string; onDeger: (enAz: string, enCok: string) => void; etiketAz: string; etiketCok: string; yerTutucu?: string; uygula?: string; temizle?: string; not?: string }
  ozet?: string
}

type AramaKutuOz = {
  deger?: string
  onDeger?: (v: string) => void
  yerTutucu?: string
  etiket?: string
  /** f-96 alana göre arama: yazarken öneri (tur: sayi · metin · kod; yazılanın sınıfına uyan önce), seçilen alan kutuda çip. */
  alanlar?: Array<{ id: string; ad: string; tur?: 'sayi' | 'metin' | 'kod' | Array<'sayi' | 'metin' | 'kod'> }>
  alan?: string
  onAlan?: (id: string) => void
}

type Gorunum = { id: string; ad: string; n?: number; secili?: boolean; onSec: () => void; /** Önizleme 'yeni görünüm' (11-29): sayaç kartının zemin tonu. */ ton?: 'bilgi' | 'uyari' | 'tehlike' | 'tamam' | 'nesnel' }

export interface ListToolbarProps {
  /** 'panel' (11-06 · liste kalıbı). Site kipi (varsayılan) model listesi içindir. */
  kip?: 'site' | 'panel'
  /** panel: arama kutusu (TextField props'uyla aynı: deger, onDeger, yerTutucu). */
  aramaKutu?: AramaKutuOz
  /** panel: süzgeç düğmeleri. */
  suzgecler?: ListToolbarSuzgec[]
  /** panel: kayıtlı görünüm sekmeleri. */
  gorunumler?: Gorunum[]
  /** panel: kayıt sayısı yazısı. PanelShell içinde masaüstünde alttaki durum çubuğunda gösterilir (11-13). */
  sayiMetin?: string
  /** Panel kipi (11-30): satırın sonunda "⚙ Sütunlar"; aynı sayfadaki DataTable (sutunDisarda) sütun panelini açar. */
  sutunDugme?: boolean
  /** 11-30 d-9: panel; görünüm sekmeleri araç çubuğunda çizilmez (süzgeç sütununun ilk bloğu: FilterRail). Kayıtlı görünüm deposu: ListToolbar.gorunumKayit. */
  gorunumYanda?: boolean
  /** TSR-304b: panel kipinde "Görünümü kaydet" düğmesi (ve telefondaki tek öğeli Diğer menüsü) çizilsin mi; varsayılan true. Kullanıcılar prototipinde yok. */
  gorunumKaydet?: boolean
  /** TSR-304c yuva 2 (prototip Teklifler `aracSag`: Grupla · Önizleme): araç satırının en sağında, Sütunlar düğmesinden sonra çizilen öğe. Telefonda çizilmez. Verilmezse hiçbir şey çizilmez. */
  sag?: React.ReactNode
  /** TSR-307 (K2): `sag` yuvası görünüm anahtarından (`aracSonu`) HEMEN sonra çizilir; "Görünümü kaydet" ve "Sütunlar" sağ kenara yaslı kalır (prototip Teklifler: Tablo · Kart · Pano · Takvim | Grupla · Önizleme | … | Görünümü kaydet · Sütunlar). Varsayılan false (bugünkü: en sonda). */
  sagOnce?: boolean
  /** TSR-307 (K4): telefonda satır sarar ve arama kabı tam genişlik alır (süzgeç düğmeleri ve ⋯ alt satıra iner; prototip Teklifler 375). Varsayılan false (en çok iki süzgeçte tek satır). */
  telefonSarar?: boolean
  /** TSR-304d: "Sütunlar" düğmesi yeni görünümde (G2) de satırın SAĞ kenarına yaslanır (prototip Kullanıcılar: yalnız Sütunlar var ve sağda). Varsayılan false (bugünkü yerleşim). */
  sutunSagda?: boolean
  /** TSR-304d: "Sütunlar" düğmesi yeni görünümde (G2) telefonda da çizilir (prototip Kullanıcılar 375: liste başında 44 px düğme; Talepler'de yok). Varsayılan false. */
  sutunTelefonda?: boolean
  /** TSR-307: telefonda ⋯ düğmesi sağa itilmez, arama kabından 16 px (gap 8 + 8) ayrılır ve arama kabı kalan genişliği doldurur (prototip Ürün ilişkileri 375: kap 293,5, aralık 16). Varsayılan false (bugünkü: kap 300'e kadar, aralık ≈ 10). */
  telefonAraGenis?: boolean
  /** panel (liste kalıbı, TSR-263): süzgeç düğmelerinden sonra, "Görünümü kaydet" düğmesinden ÖNCE araç çubuğuna konan öğe (prototip: Tablo · Kart anahtarı bu satırdadır). Telefonda çizilmez. */
  aracSonu?: React.ReactNode
  /** Görünen model sayısı. */
  sayi: number
  kapsam?: 'kat' | 'dal' | 'aile'
  sira?: ListToolbarSira
  onSira?: (v: ListToolbarSira) => void
  grup?: ListToolbarGrup
  onGrup?: (v: ListToolbarGrup) => void
  gorunum?: 'liste' | 'kart'
  onGorunum?: (v: 'liste' | 'kart') => void
  /** Kontrollü arama metni. arama ya da onArama verilince arama kutusu çizilir. */
  arama?: string
  onArama?: (q: string) => void
  /** Liste görünümünde "Sütunlar" seçimi (ModelRow değer sütunları). */
  sutunlar?: Array<{ id: string; ad: string; secili?: boolean }>
  onSutunlar?: (v: Array<{ id: string; ad: string; secili?: boolean }>) => void
  mobil?: boolean
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>
  /** Sayı biçimi (Intl yerel kodu). Varsayılan 'tr-TR'. */
  yerel?: string
  /** Panel kipi: yeni görünüm (ModuleShell ile aynı prop). Verilmezse bağlandıktan sonra `<html data-gorsel="2">` okunur; sunucu çiziminde kapalıdır. */
  yeniGorunum?: boolean
  style?: React.CSSProperties
}

type Cevir = (k: string, y: string) => string
type Konum = { x: number; y: number }

/* Kayıtlı görünüm deposu tek yer (11-06 · 11-30 d-9): o anki süzgeç + arama (adres sorgusu) ve sütun düzeni adla, liste başına (önizlemede tarayıcı, canlıda kullanıcı ayarı). ListToolbar ve süzgeç sütunu (FilterRail) aynı yerden okur; değişince 'vh-gorunum' olayı. */
export type KayitliGorunum = { id: string; ad: string; q: string; sutun?: { a: string; g: string | null; s: string | null } | null }

const kayitMi = (x: unknown): x is KayitliGorunum => !!x && typeof x === 'object' && 'id' in x && typeof x.id === 'string' && 'ad' in x && typeof x.ad === 'string' && 'q' in x && typeof x.q === 'string'

/** localStorage yazılamazsa (dolu, kapalı) görünümler oturum boyunca burada tutulur. */
const bellek = new Map<string, string>()

/* ALT-476 (TSR-299): depo anahtarı kullanıcı+kiracı kapsamına bağlanır (`kapsam`, DepoKapsami.ts; verilmezse eski anahtar) ve kayıtlı görünüm sorgusuna ARAMA METNİ girmez (`lk-q`):
 * arama kişisel veri taşıyabilir, kalıcı kayıt olmaz. Eski kayıtlarda kalmış arama parametresi okurken de ayıklanır. */
const gorunumKayit = {
  anahtar: (kapsam: string | null = null): string => kapsamliAnahtar('vh-gorunum:' + (typeof location !== 'undefined' ? location.pathname : ''), kapsam),
  ham: (kapsam: string | null = null): string => { const k = gorunumKayit.anahtar(kapsam), b = bellek.get(k); if (b !== undefined) return b; try { return localStorage.getItem(k) || '[]' } catch { return '[]' } },
  coz: (ham: string): KayitliGorunum[] => { try { const L: unknown = JSON.parse(ham); return Array.isArray(L) ? L.filter(kayitMi).map((g) => ({ ...g, q: aramasizSorgu(g.q) })) : [] } catch { return [] } },
  liste: (kapsam: string | null = null): KayitliGorunum[] => gorunumKayit.coz(gorunumKayit.ham(kapsam)),
  yaz: (L: KayitliGorunum[], kapsam: string | null = null) => { const k = gorunumKayit.anahtar(kapsam), v = JSON.stringify(L.map((g) => ({ ...g, q: aramasizSorgu(g.q) }))); try { localStorage.setItem(k, v); bellek.delete(k) } catch { bellek.set(k, v) } try { window.dispatchEvent(new Event('vh-gorunum')) } catch {} },
  /* Eski (kapsamsız) anahtar bakımı, kapsam değişince bir kez: kapsam YOKKEN içindeki arama parametresi (eski sürümde kaydedilmiş `lk-q`) ayıklanıp anahtara yeniden yazılır;
   * kapsam GELİNCE kapsamsız eski anahtar silinir (başka kullanıcının ya da önceki oturumun kaydı bu kullanıcıya açılmaz, içindeki arama metni depoda kalmaz). Değişiklik olduysa true. */
  eskiyiTemizle: (kapsam: string | null): boolean => {
    try {
      const k = gorunumKayit.anahtar(null), ham = localStorage.getItem(k)
      if (ham === null) return false
      if (kapsam !== null) { localStorage.removeItem(k); bellek.delete(k); return true }
      if (!ham.includes('lk-q')) return false
      localStorage.setItem(k, JSON.stringify(gorunumKayit.coz(ham))); bellek.delete(k); return true
    } catch { return false }
  },
  ekle: (k: Omit<KayitliGorunum, 'id'>, kapsam: string | null = null) => gorunumKayit.yaz([...gorunumKayit.liste(kapsam), { ...k, id: String(Date.now()) }], kapsam),
  sil: (id: string, kapsam: string | null = null) => gorunumKayit.yaz(gorunumKayit.liste(kapsam).filter((x) => x.id !== id), kapsam),
  sorgu: (): string => { try { const q = new URLSearchParams(location.search); ['id', 'srcmap', '_omeo'].forEach((x) => q.delete(x)); const s = aramasizSorgu(q.toString()); return s ? '?' + s : '' } catch { return '' } },
  /* 11-14: görünüm sütun düzenini de saklar (DataTable window.__vhSutunAn); açılınca yazılır ve tablo 'vh-sutun' olayıyla yeniden okur. Saklı sorgu yalnız "?" ile başlıyorsa adrese eklenir (yol değişmez). */
  ac: (g: KayitliGorunum) => { try { if (g.sutun && g.sutun.a) { if (g.sutun.g != null) localStorage.setItem(g.sutun.a, g.sutun.g); if (g.sutun.s != null) localStorage.setItem(g.sutun.a + ':sira', g.sutun.s); window.dispatchEvent(new CustomEvent('vh-sutun', { detail: { a: g.sutun.a } })) } history.pushState(null, '', location.pathname + (g.q.startsWith('?') ? aramasizSorgu(g.q) : '')); window.dispatchEvent(new PopStateEvent('popstate')) } catch {} },
}

const gorunumAbone = (f: () => void) => { window.addEventListener('vh-gorunum', f); return () => window.removeEventListener('vh-gorunum', f) } /* 11-30 d-9: süzgeç sütunundan silinince de güncel */

/* Pencere genişliği ve data-gorsel yalnız istemcide bilinir: sunucu çizimi ve ilk istemci çizimi `false` görür (hydration uyuşmaz olmaz). */
const boyutAbone = (f: () => void) => { window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }
const darOku = () => window.innerWidth < 768
const genisOku = () => window.innerWidth >= 768
const gorselAbone = (f: () => void) => { const g = new MutationObserver(f); g.observe(document.documentElement, { attributes: true, attributeFilter: ['data-gorsel'] }); return () => g.disconnect() }
const gorselOku = () => document.documentElement.dataset.gorsel === '2'
const kapali = () => false

/* f-69 (Recep 12-03 R1): aralık süzgeci — sabit bantlar yerine "en az / en çok" sayı kutusu. Süzgeç nesnesinde aralik verilince menü yerine bu kutu açılır; secenekler (ör. "Fiyatı yok") altında kalır. Enter ya da Uygula yazar, Esc / dışarı tık kapatır. */
function AralikMenu({ s, x, y, onKapat }: { s: ListToolbarSuzgec; x: number; y: number; onKapat: () => void }) {
  const A = s.aralik!, R = React.useRef<HTMLDivElement>(null), [az, setAz] = React.useState(A.enAz || ''), [cok, setCok] = React.useState(A.enCok || '')
  const kapatR = React.useRef(onKapat)
  React.useEffect(() => { kapatR.current = onKapat })
  React.useEffect(() => { const d = (e: MouseEvent) => { if (R.current && !R.current.contains(e.target as Node)) kapatR.current() }, k = (e: KeyboardEvent) => { if (e.key === 'Escape') kapatR.current() }; const t = setTimeout(() => document.addEventListener('mousedown', d), 0); document.addEventListener('keydown', k); R.current?.querySelector('input')?.focus(); return () => { clearTimeout(t); document.removeEventListener('mousedown', d); document.removeEventListener('keydown', k) } }, [])
  const sayi = (v: string) => v.replace(/[^0-9]/g, ''), uygula = () => { A.onDeger?.(sayi(az), sayi(cok)); onKapat() }
  const kutu: React.CSSProperties = { width: '100%', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', font: 'inherit', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))', fontVariantNumeric: 'tabular-nums' }
  const etk: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', flex: '1 1 0', minWidth: 0, fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-body))' }
  const yaz: React.CSSProperties = { display: 'flex', alignItems: 'center', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8)', border: 0, borderRadius: 'var(--radius-dugme)', background: 'transparent', font: 'inherit', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))', cursor: 'pointer', textAlign: 'left' }
  return (
    <div ref={R} role="dialog" aria-label={s.baslik} data-vh-aralik="" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); uygula() } }} style={{ position: 'fixed', left: 'max(var(--bosluk-8), min(' + x + 'px, calc(100vw - min(calc(100vw - var(--bosluk-16)), calc(var(--kolon-mini) * 2)) - var(--bosluk-8))))' /* f-70: dar ekranda sağdan taşmaz */, top: y, zIndex: 95, width: 'min(calc(100vw - var(--bosluk-16)), calc(var(--kolon-mini) * 2))', boxSizing: 'border-box' /* f-71: dolgu + çizgi genişliğe dahil */, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-12)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-kart)', boxShadow: '0 var(--bosluk-16) var(--bosluk-40) calc(-1 * var(--bosluk-12)) hsl(var(--text-strong) / 0.45), 0 0 0 var(--cizgi-ince) hsl(var(--border-hairline))' /* RowMenu ile aynı gölge */, fontFamily: 'var(--font-sans)' } /* çalışma anı konumu */}>
      <div style={{ display: 'flex', gap: 'var(--bosluk-8)', alignItems: 'flex-end' }}>
        <label style={etk}>{A.etiketAz}<input inputMode="numeric" value={az} onChange={(e) => setAz(sayi(e.target.value))} placeholder={A.yerTutucu || ''} style={kutu} /></label>
        <span aria-hidden="true" style={{ minHeight: 'var(--hedef-min)', display: 'flex', alignItems: 'center', color: 'hsl(var(--text-body))' }}>–</span>
        <label style={etk}>{A.etiketCok}<input inputMode="numeric" value={cok} onChange={(e) => setCok(sayi(e.target.value))} placeholder={A.yerTutucu || ''} style={kutu} /></label>
      </div>
      {A.not ? <div style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{A.not}</div> : null}
      <div style={{ display: 'flex', gap: 'var(--bosluk-8)', justifyContent: 'flex-end' }}>
        <button data-ds-ozel="ozel" type="button" onClick={() => { A.onDeger?.('', ''); onKapat() }} style={{ ...yaz, fontWeight: 600 }}>{A.temizle || 'Temizle'}</button>
        <button data-ds-ozel="ozel" type="button" onClick={uygula} style={{ ...yaz, fontWeight: 700, background: 'hsl(var(--primary-navy))', color: 'hsl(var(--surface-card))', padding: '0 var(--bosluk-12)' }}>{A.uygula || 'Uygula'}</button>
      </div>
      {(s.secenekler || []).length > 1 ? <div role="group" style={{ display: 'flex', flexDirection: 'column', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-control))', paddingTop: 'var(--bosluk-4)' }}>{s.secenekler.slice(1).map((o) => <button key={o.deger} type="button" aria-pressed={o.deger === s.secili} onClick={() => { s.onSec?.(o.deger === s.secili ? s.secenekler[0]!.deger : o.deger); onKapat() }} style={yaz}>{(o.deger === s.secili ? '✓ ' : '') + o.ad}</button>)}</div> : null}
    </div>
  )
}

/* f-96 alana göre arama (Recep onayı; Odoo 19 Search): yazarken öneri listesi — yazılanın sınıfına uyan alanlar önce, en altta "Bütün alanlarda". Seçilen alan kutuda çip (× ile kalkar, boş kutuda ⌫ da kaldırır). Enter: işaretli öneri, yoksa bütün alanlar. aramaKutu.alanlar verilmezse eski düz arama. */
function AramaKutu({ arama, T, kutuStil }: { arama: AramaKutuOz; T: Cevir; kutuStil: React.CSSProperties }) {
  const [yerel, setYerel] = React.useState<string | null>(null), zR = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined), dis = arama.deger || ''
  if (yerel != null && yerel === dis) setYerel(null) /* dışarıdaki değer yakaladı: kendi kopyasını bırak */
  React.useEffect(() => () => clearTimeout(zR.current), [])
  const yaz = (v: string) => { setYerel(v); clearTimeout(zR.current); zR.current = setTimeout(() => { arama.onDeger?.(v) }, 150) } /* f-100 Recep (hız): yazarken 150 ms bekleme; kutu anında, liste duruşta süzülür */
  const q = yerel != null ? yerel : dis, AL = arama.alanlar || [], sec = arama.alan ? AL.find((a) => a.id === arama.alan) : null, [acik, setAcik] = React.useState(false), [i, setI] = React.useState(-1), R = React.useRef<HTMLDivElement>(null), id = React.useId()
  const O: Array<{ id: string; ad: string; hepsi?: boolean }> = !sec && AL.length && String(q).trim() ? [...aramaOner(q, AL), { id: '', ad: T('lt.ara-hepsi', 'Bütün alanlarda'), hepsi: true }] : []
  const [onceQ, setOnceQ] = React.useState(q)
  if (onceQ !== q) { setOnceQ(q); setI(-1) }
  React.useEffect(() => { if (!acik) return undefined; const d = (e: Event) => { if (R.current && !R.current.contains(e.target as Node)) setAcik(false) }; document.addEventListener('pointerdown', d); return () => document.removeEventListener('pointerdown', d) }, [acik])
  const sec2 = (o: { id: string; hepsi?: boolean } | null | undefined) => { setAcik(false); if (o && !o.hepsi && arama.onAlan) arama.onAlan(o.id) }
  const tus = (e: React.KeyboardEvent) => { if (e.key === 'Backspace' && !q && sec && arama.onAlan) { arama.onAlan(''); return } if (!O.length || !acik) { if (e.key === 'ArrowDown' && O.length) { setAcik(true); e.preventDefault() } return } if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => (x + 1) % O.length) } else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => (x <= 0 ? O.length - 1 : x - 1)) } else if (e.key === 'Enter') { e.preventDefault(); sec2(i >= 0 ? O[i] : null) } else if (e.key === 'Escape') { setAcik(false) } }
  const cip: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-4)', flex: 'none', maxWidth: '50%', minHeight: 'var(--bosluk-24)', padding: '0 var(--bosluk-2) 0 var(--bosluk-8)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-inset))', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-strong))', whiteSpace: 'nowrap' }
  return (
    <div ref={R} data-vh-ara="" onClick={(e) => { if (!(e.target as Element).closest('button,input,[role="listbox"]')) e.currentTarget.querySelector('input')?.focus() /* büyüteç ve alan çipi de girişe odaklar */ }} style={{ ...kutuStil, position: 'relative' }}>
      <style>{'[data-vh-ara] input::placeholder{color:revert;opacity:revert}' /* prototip: tarayıcı varsayılan placeholder rengi (preflight gri-400 veriyordu); renk değeri yazılmaz */}</style>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true" style={{ flex: 'none', stroke: 'hsl(var(--text-body))', strokeWidth: 1.8, strokeLinecap: 'round' }}><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg>
      {sec ? <span data-vh-ara-alan="" style={cip}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{sec.ad}</span><button type="button" data-vh-kapat="" aria-label={T('lt.ara-alan-kaldir', 'Alanı kaldır') + ': ' + sec.ad} onClick={(e) => { e.preventDefault(); arama.onAlan?.('') }} style={{ position: 'relative', display: 'grid', placeItems: 'center', width: 'var(--bosluk-20)', height: 'var(--bosluk-20)', padding: 0, border: 0, borderRadius: 'var(--radius-kucuk)', background: 'transparent', font: 'inherit', color: 'hsl(var(--text-body))', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'var(--hedef-min)', height: 'var(--hedef-min)', transform: 'translate(-50%, -50%)' }}></span>×</button></span> : null}
      <input data-cercevesiz="" type="search" role={AL.length ? 'combobox' : undefined} aria-expanded={AL.length ? (acik && O.length > 0 ? 'true' : 'false') : undefined} aria-controls={AL.length ? id : undefined} aria-activedescendant={acik && i >= 0 ? id + '-' + i : undefined} aria-autocomplete={AL.length ? 'list' : undefined} value={q} onChange={(e) => { yaz(e.target.value); setAcik(true) }} onFocus={() => setAcik(true)} onKeyDown={tus} placeholder={sec ? T('lt.ara-alanda', '{a} içinde ara').replace('{a}', sec.ad) : arama.yerTutucu} aria-label={(sec ? sec.ad + ': ' : '') + (arama.etiket || arama.yerTutucu || '')} style={{ flex: 1, minWidth: 0, border: 0, outline: 0, padding: 'revert' /* prototip: tarayıcı varsayılan iç boşluğu 1px 2px (preflight sıfırlıyordu); değer yazılmaz */, background: 'transparent', font: 'inherit', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }} />
      {acik && O.length ? <div id={id} role="listbox" data-vh-ara-oner="" aria-label={T('lt.ara-oner', 'Nerede aransın')} style={{ position: 'absolute', zIndex: 40 /* arşiv: var(--z-acilir, 40); token tanımlı değil */, top: 'calc(100% + var(--bosluk-4))', left: 0, minWidth: '100%', width: 'max-content', maxWidth: 'var(--kolon-orta)', display: 'flex', flexDirection: 'column', padding: 'var(--bosluk-4)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', boxShadow: 'var(--golge-acilir)' }}>
        <span aria-hidden="true" style={{ padding: 'var(--bosluk-4) var(--bosluk-8)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{T('lt.ara-oner', 'Nerede aransın')}</span>
        {O.map((o, j) => <div key={o.id || '*'} id={id + '-' + j} role="option" aria-selected={j === i ? 'true' : 'false'} onPointerDown={(e) => e.preventDefault()} onClick={(e) => { e.preventDefault(); sec2(o) }} onPointerEnter={() => setI(j)} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-6)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8)', borderRadius: 'var(--radius-kucuk)', background: j === i ? 'hsl(var(--surface-subtle))' : 'transparent', borderTop: o.hepsi && j ? 'var(--cizgi-ince) solid hsl(var(--border-row))' : 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))', cursor: 'pointer', whiteSpace: 'nowrap' }}><b style={{ fontWeight: 600 }}>{o.ad}</b><span style={{ color: 'hsl(var(--text-body))', overflow: 'hidden', textOverflow: 'ellipsis' }}>{q}</span></div>)}
      </div> : null}
    </div>
  )
}

function PanelToolbar({ aramaKutu, arama: aramaEski, suzgecler = [], gorunumler, gorunumYanda = false, gorunumKaydet = true, sag, sagOnce = false, telefonSarar = false, sutunSagda = false, sutunTelefonda = false, telefonAraGenis = false, aracSonu, sayiMetin, sutunDugme = false, metin, yeniGorunum, style }: ListToolbarProps) {
  const OLM = React.useContext(OlcuBaglam) /* 11-30 OPS (B5): kabuk mobil (önizlemedeki mobil düğmesi) pencere genişliğinden önce gelir */
  const dar = React.useSyncExternalStore(boyutAbone, darOku, kapali), genis = React.useSyncExternalStore(boyutAbone, genisOku, kapali)
  const TEL = OLM || dar /* 11-30 OPS: telefonda tablo kart; Sütunlar işe yaramaz, Görünümü kaydet ⋯ içinde */
  const [telMen, setTelMen] = React.useState<Konum | null>(null)
  const gorsel2 = React.useSyncExternalStore(gorselAbone, gorselOku, kapali)
  const G2 = yeniGorunum ?? gorsel2 /* 11-30 OPS (görsel 16): yeni görünümde görünüm sekmeleri, arama, süzgeç ve Sütunlar tek satır; sığmazsa alta kayar */
  const [men, setMen] = React.useState<(Konum & { i: number }) | null>(null)
  /* 11-13 (5b): kabukta durum çubuğu varsa kayıt sayısı oraya yazılır; burada gösterilmez. */
  const DC = React.useContext(DurumCubuguBaglam)
  React.useEffect(() => { if (!DC) return undefined; DC.yaz(sayiMetin || ''); return () => DC.yaz('') }, [DC, sayiMetin])
  /* Kayıtlı görünüm (11-06): o anki süzgeç + arama (adres sorgusu) adla saklanır, sekme olarak çıkar; basınca adres değişir ve sayfa popstate ile süzgeci okur. */
  const kapsam = React.useContext(DepoKapsamiBaglam)
  const hamKayit = React.useSyncExternalStore(gorunumAbone, () => gorunumKayit.ham(kapsam), () => '[]')
  const kay = gorunumKayit.coz(hamKayit)
  React.useEffect(() => { if (gorunumKayit.eskiyiTemizle(kapsam)) window.dispatchEvent(new Event('vh-gorunum')) }, [kapsam])
  const [yeni, setYeni] = React.useState<string | null>(null)
  /* 11-14: görünüm sütun düzenini de saklar (DataTable window.__vhSutunAn). */
  const sutunAl = () => { try { const a = (window as Window & { __vhSutunAn?: string }).__vhSutunAn; return a ? { a, g: localStorage.getItem(a), s: localStorage.getItem(a + ':sira') } : null } catch { return null } }
  const T: Cevir = (k, y) => metin?.[k] ?? y
  const arama = aramaKutu || (aramaEski && typeof aramaEski === 'object' ? (aramaEski as AramaKutuOz) : null)
  const bos = (s: ListToolbarSuzgec) => { if (s.aralik && s.ozet) return false; const L = s.secenekler || []; return !L.length || s.secili == null || s.secili === '' || s.secili === L[0]!.deger }
  const adi = (s: ListToolbarSuzgec) => (s.aralik && s.ozet) ? s.ozet : (s.secenekler || []).find((o) => o.deger === s.secili)?.ad || ''
  const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))', cursor: 'pointer', whiteSpace: 'nowrap' }
  const liste = suzgecler.filter(Boolean)
  const sutunlu = !!DC || (G2 && TEL && !!((gorunumler && gorunumler.length) || kay.length))
  const kaydet = () => { if (!yeni?.trim()) return; gorunumKayit.ekle({ ad: yeni.trim(), q: gorunumKayit.sorgu(), sutun: sutunAl() }, kapsam); setYeni(null) }
  const adKutusu = (stil: React.CSSProperties) => <input autoFocus value={yeni ?? ''} placeholder={T('lt.gorunum-ad', 'Görünüm adı')} aria-label={T('lt.gorunum-ad', 'Görünüm adı')} onChange={(e) => setYeni(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') kaydet(); else if (e.key === 'Escape') setYeni(null) }} onBlur={() => setYeni(null)} style={{ height: 'calc(var(--hedef-min) - 8px)', padding: '0 var(--bosluk-8)', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', borderRadius: 'var(--radius-kucuk)', font: 'inherit', fontSize: 'var(--size-body-small)', ...stil }} />
  const kaydetDugmesi = (kenar: React.CSSProperties['marginLeft']) => <button data-ds-ozel="ozel" type="button" onClick={() => setYeni('')} title={T('liste.gorunum-kaydet-ipucu', 'O anki süzgeci ve sütun düzenini adla kaydeder')} style={{ flex: 'none', marginLeft: kenar, minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8)', border: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', cursor: 'pointer', whiteSpace: 'nowrap' }}>{T('lt.gorunum-kaydet', '+ Görünümü kaydet')}</button>
  const sekmeKutusu: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: G2 ? 0 : 'var(--bosluk-4)', rowGap: 'var(--bosluk-4)', overflowX: 'auto', scrollbarWidth: 'none', borderBottom: G2 ? 0 : 'var(--cizgi-ince) solid hsl(var(--border-hairline))', paddingLeft: G2 ? '1px' : 0, ...(genis && !TEL ? { flexWrap: 'wrap', overflowX: 'visible' } : null) /* 11-23 OPS tur3 4: masaüstü ve tablette sekmeler alt satıra iner; telefonda yatay kayar */, ...(G2 ? { flex: 'none', maxWidth: '100%' } : null) }
  /* 11-23 OPS dış göz 29: dar ekranda etkin sekme görünür alana kayar */
  const etkineKaydir = (e: HTMLDivElement | null) => { if (!e) return; const on = e.querySelector<HTMLElement>('[aria-selected="true"],[aria-pressed="true"]'); if (on && e.scrollWidth > e.clientWidth) { const l = on.offsetLeft - e.offsetLeft, r = l + on.offsetWidth; if (l < e.scrollLeft || r > e.scrollLeft + e.clientWidth) e.scrollLeft = Math.max(0, l - 16) } }
  /* TSR-111: kayıtlı görünümdeki × düğmesi tablist içinde duramaz (axe aria-required-children); görünümler role="group" + aria-pressed.
   * Tek istisna yeni görünümün hazır sekmeleri: panel.css `[data-liste-arac]>[role="tablist"]>button` seçicisine bağlı, orada tablist/tab kalır. */
  const hazir = G2
        /* 11-30 Recep (görsel 02): sayaç kartı yerine bitişik ince düğme grubu (32 px, ad + sayı); 11-29 önizleme 'gorsel 2': hızlı süzgeçler durum sayacı kartı */
        ? (gorunumler || []).map((g) => <button key={g.id} type="button" role="tab" data-lt-sayac="" data-lt-sifir={g.n === 0 ? '' : undefined} aria-selected={!!g.secili} onClick={g.onSec} style={{ position: 'relative', flex: '0 0 auto', height: 'var(--kontrol-32, 32px)', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', padding: '0 var(--bosluk-12)', border: 'var(--cizgi-ince) solid ' + (g.secili ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), marginLeft: '-1px', background: g.secili ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: g.secili ? 700 : 500, color: g.secili ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', cursor: 'pointer', whiteSpace: 'nowrap' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'var(--hedef-min)', transform: 'translateY(-50%)' }}></span><span>{g.ad}</span>{g.n != null ? <b style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: g.secili ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-body))' }}>{g.n}</b> : null}</button>)
        : (gorunumler || []).map((g) => <button key={g.id} type="button" aria-pressed={!!g.secili} onClick={g.onSec} style={{ flex: 'none', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', border: 0, borderBottom: 'var(--cizgi-kalin, 2px) solid ' + (g.secili ? 'hsl(var(--primary-navy))' : 'transparent'), marginBottom: '-1px', background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: g.secili ? 700 : 500, color: g.secili ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))', cursor: 'pointer', whiteSpace: 'nowrap' }}>{g.ad}{g.n != null ? <span style={{ marginLeft: 'var(--bosluk-6)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-body))', fontWeight: 500 }}>{g.n}</span> : null}</button>)
  const kayitli = kay.map((g) => { const on = gorunumKayit.sorgu() === g.q; return <span key={g.id} style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', borderBottom: 'var(--cizgi-kalin, 2px) solid ' + (on ? 'hsl(var(--primary-navy))' : 'transparent'), marginBottom: '-1px' }}><button type="button" aria-pressed={on} onClick={() => gorunumKayit.ac(g)} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-4) 0 var(--bosluk-12)', border: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: on ? 700 : 500, color: on ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))', cursor: 'pointer', whiteSpace: 'nowrap' }}>{'★ ' + g.ad}</button><button data-vh-kapat="" type="button" aria-label={T('lt.gorunum-sil', 'Görünümü sil') + ': ' + g.ad} onClick={() => gorunumKayit.yaz(kay.filter((x) => x.id !== g.id), kapsam)} style={{ position: 'relative', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8)', border: 0, background: 'transparent', color: 'hsl(var(--text-muted))', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'var(--hedef-min)', height: 'var(--hedef-min)', transform: 'translate(-50%,-50%)' }}></span>×</button>{/* 11-23 OPS dış göz 22: basma alanı 23 → 44 (görünmez katman) */}</span> })
  /* 11-30 OPS: telefonda kayıt sayısı sekme satırında */
  const sayiYazi = TEL && sayiMetin ? <span data-lt-sayi="" style={{ flex: 'none', marginLeft: 'auto', paddingInline: 'var(--bosluk-8)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{sayiMetin}</span> : null
  const hazirVar = !!(gorunumler && gorunumler.length)
  return (
    <div data-liste-arac="" data-tek-satir={G2 ? '' : undefined} style={{ display: 'flex', flexDirection: G2 ? 'row' : 'column', ...(G2 ? { flexWrap: 'wrap', alignItems: 'center' } : null), gap: G2 ? 'var(--bosluk-8)' : 'var(--bosluk-10)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      {/* 11-30 d-9: gorunumYanda → görünümler süzgeç sütununda (FilterRail ilk bloğu) */}
      {!gorunumYanda && (hazirVar || kay.length) ? (G2
        ? <>
          {hazirVar ? <div role="tablist" ref={etkineKaydir} style={sekmeKutusu}>{hazir}{sayiYazi}</div> : null}
          {kay.length ? <div role="group" ref={etkineKaydir} style={sekmeKutusu}>{kayitli}{hazirVar ? null : sayiYazi}</div> : null}
        </>
        : <div role="group" ref={etkineKaydir} style={sekmeKutusu}>{hazir}{kayitli}{yeni != null ? adKutusu({ flex: 'none', width: '160px' }) : gorunumKaydet ? kaydetDugmesi('auto') : null}</div>) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)', ...(G2 ? { flex: '1 1 0', minWidth: 'min(100%, var(--kolon-genis))' } : null), ...(G2 && TEL && liste.length <= 2 && !(sayiMetin && !sutunlu) && !telefonSarar ? { flexWrap: 'nowrap' } : null) /* 11-30 c-4: sayı yazısı aynı satırdaysa satır kırılır, süzgeç kısalmaz; c-2: telefonda ⋯ arama satırında kalır */ }}>
        {arama ? <AramaKutu arama={arama} T={T} kutuStil={{ flex: G2 && TEL ? (telefonSarar ? '1 1 100%' : '1 1 var(--kolon-mini)') : G2 ? '1 1 var(--kolon-kutu)' : '1 1 var(--kolon-dar)' /* TSR-304: yeni görünümde arama kabı taban 160 (prototip Ürünler label flex 1/1/160; 240 tabanı 1366'da sağ grubu sığdırmayıp Sütunlar'ı ikinci satıra sarıyordu, tablo +44) */, ...(G2 && TEL ? { minWidth: 'calc(var(--hedef-min) * 2)' } : null), maxWidth: 'var(--kolon-kart)' /* 11-30 OPS */, display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid hsl(var(--border-input, var(--border-control)))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))' }} /> : null}
        {liste.map((s, i) => { const b = bos(s); return (
          <span key={s.baslik || i} style={{ display: 'inline-flex', ...(G2 && TEL ? { minWidth: 'calc(var(--hedef-min) * 1.5)', flex: '0 1 auto' } : null) /* 11-30 c-3: süzgeç düğmesi 0'a inmez */ }}>
            <button type="button" aria-haspopup="menu" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMen(men && men.i === i ? null : { i, x: r.left, y: r.bottom + 4 }) }} style={{ ...btn, borderColor: b ? 'hsl(var(--border-input, var(--border-control)))' : 'hsl(var(--primary-navy))', color: b ? 'hsl(var(--text-strong))' : 'hsl(var(--primary-navy))', borderRadius: b ? btn.borderRadius : 'var(--radius-dugme) 0 0 var(--radius-dugme)', ...(G2 && TEL ? { minWidth: 0 } : null) }}><span style={G2 && TEL ? { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } : undefined}>{b ? s.baslik : s.baslik + ': ' + adi(s)}</span><span aria-hidden="true" style={{ fontSize: 'var(--size-caption)', lineHeight: 1 }}>▾</span></button>
            {!b ? <button data-vh-kapat="" type="button" aria-label={(metin?.['pu.temizle'] || '×') + ' · ' + s.baslik} onClick={() => { s.aralik?.onDeger?.('', ''); s.onSec?.(s.secenekler[0]?.deger ?? '') }} style={{ ...btn, position: 'relative', padding: '0 var(--bosluk-8)', borderColor: 'hsl(var(--primary-navy))', borderLeft: 0, borderRadius: '0 var(--radius-dugme) var(--radius-dugme) 0', color: 'hsl(var(--primary-navy))' }}><span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 'var(--hedef-min)', transform: 'translateX(-50%)' }}></span>×</button> : null}
          </span>) })}
        {men && liste[men.i] ? (liste[men.i]!.aralik
          ? <AralikMenu s={liste[men.i]!} x={men.x} y={men.y} onKapat={() => setMen(null)} />
          : <RowMenu acik eylemler={(liste[men.i]!.secenekler || []).map((o) => ({ ad: (o.deger === liste[men.i]!.secili ? '✓ ' : '') + o.ad, onClick: () => { liste[men.i]!.onSec?.(o.deger); setMen(null) } }))} konum={{ x: men.x, y: men.y }} onKapat={() => setMen(null)} etiket={liste[men.i]!.baslik} />) : null}
        {sutunlu || !sayiMetin ? null : <span style={{ marginLeft: 'auto', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{sayiMetin}</span>}
        {G2 && TEL && yeni == null && gorunumKaydet ? <button type="button" aria-haspopup="menu" aria-label={T('lt.diger', 'Diğer')} data-lt-diger="" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setTelMen(telMen ? null : { x: Math.max(8, r.right - 220), y: r.bottom + 4 }) }} style={{ ...btn, marginLeft: telefonAraGenis ? 'var(--bosluk-8)' : 'auto', padding: '0 var(--bosluk-10)', border: 0, background: 'transparent', color: 'hsl(var(--primary-navy))' }}>{'⋯'}</button> : null}
        {telMen ? <RowMenu acik eylemler={[{ ad: T('lt.gorunum-kaydet', '+ Görünümü kaydet'), onClick: () => { setTelMen(null); setYeni('') } }]} konum={telMen} onKapat={() => setTelMen(null)} etiket={T('lt.diger', 'Diğer')} /> : null}
        {(G2 || gorunumYanda) && yeni != null && (TEL || !G2) ? adKutusu({ flex: '1 1 100%' }) /* f-33: görünümler süzgeç sütunundayken ad kutusu düğmenin yerinde açılır */ : null}
        {!TEL && aracSonu != null ? aracSonu : null}
        {sagOnce && !TEL && sag != null ? sag : null}
        {G2 && !TEL ? (yeni != null ? adKutusu({ flex: 'none', width: '160px' }) : gorunumKaydet ? kaydetDugmesi('auto') : null) : null /* 11-30 OPS (görsel 16): Görünümü kaydet sağda, Sütunlar'ın yanında; prototip: ikisi araç çubuğunun sağ kenarına yaslı (TSR-298, 1604) */}
        {sutunDugme && (!(G2 && TEL) || sutunTelefonda) ? <button type="button" aria-haspopup="dialog" data-lt-sutun="" onClick={(e) => { const r0 = e.currentTarget.getBoundingClientRect(); window.dispatchEvent(new CustomEvent('vh-sutun-ac', { detail: { x: r0.right - 260, y: r0.bottom + 4 } })) }} style={{ ...btn, marginLeft: (DC && !G2) || (sutunSagda && !(G2 && !TEL && yeni == null && gorunumKaydet)) ? 'auto' : undefined /* TSR-304d: Görünümü kaydet düğmesi sağa yaslıysa (kaydetDugmesi('auto')) Sütunlar ona bitişik kalır; ikisi birden auto alırsa kaydet düğmesi ortada kalıyordu */, border: 0, background: 'transparent', color: 'hsl(var(--primary-navy))' }}>{'⚙ ' + T('dt.sutunlar', 'Sütunlar')}</button> : null /* 11-30 OPS: düğme araç çubuğunda, tabloya olayla açtırır (DataTable sutunDisarda) */}
        {!sagOnce && !TEL && sag != null ? sag : null}
      </div>
    </div>
  )
}

function SiteToolbar({ sayi = 0, kapsam = 'dal', sira, onSira, grup, onGrup, gorunum, onGorunum, arama, onArama, sutunlar, onSutunlar, mobil = false, metin, yerel = 'tr-TR', style }: ListToolbarProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s }
  const [icQ, setIcQ] = React.useState('')
  const [sutAcik, setSutAcik] = React.useState(false)
  const Q = arama ?? icQ
  const aramaVar = arama !== undefined || typeof onArama === 'function'
  const [icSira, setIcSira] = React.useState<ListToolbarSira>('seri')
  const [icGrup, setIcGrup] = React.useState<ListToolbarGrup>(kapsam === 'kat' ? 'yok' : 'seri')
  const [icGor, setIcGor] = React.useState<'liste' | 'kart'>('liste')
  const S = sira ?? icSira, G = grup ?? icGrup, V = gorunum ?? icGor
  const SIRA: Array<[ListToolbarSira, string]> = [['seri', M('t.seri-ve-boyut')], ['debi-artan', M('t.debi-artan')], ['debi-azalan', M('t.debi-azalan')], ['basinc-azalan', M('t.basinc-azalan')], ['ses', M('t.ses-en-sessizden')], ['guc', M('t.guc-en-dusukten')]]
  const GRUP: Array<[ListToolbarGrup, string]> = [['yok', M('t.gruplama-yok')], ['seri', M('tx.markaKolS')], ['cap', M('js.Çap')], ['devir', M('t.devir')], ['motor', M('t.motor-tipi')]]
  const sel: React.CSSProperties = { minHeight: 'var(--hedef-min)', minWidth: 0, width: mobil ? '100%' : 'auto', padding: '0 36px 0 var(--bosluk-16)', border: 'var(--cizgi-ince) solid hsl(var(--border-input, var(--border-control)))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', font: 'inherit', fontWeight: 600, color: 'hsl(var(--text-strong))', cursor: 'pointer' }
  const lab: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', minWidth: 0, fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-body))' }
  const et: React.CSSProperties = { display: mobil ? 'none' : 'inline' }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-10) var(--bosluk-14)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      {aramaVar ? (
        <label style={{ order: -1, flex: mobil ? '1 1 100%' : '1 1 260px', maxWidth: mobil ? 'none' : '360px', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))' }}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" style={{ flex: 'none', stroke: 'hsl(var(--text-body))', strokeWidth: 1.8, strokeLinecap: 'round' }}><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg>
          <input data-cercevesiz="" value={Q} onChange={(e) => { if (arama === undefined) setIcQ(e.target.value); onArama?.(e.target.value) }} placeholder={M('ds.model-kod-ya-da-seri-ara')} aria-label={M('ds.model-kod-ya-da-seri-ara')} style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: 'transparent', font: 'inherit', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }} />
        </label>
      ) : null}
      <span style={{ order: mobil && kapsam === 'kat' ? 2 : 0, flex: mobil ? (kapsam === 'kat' ? '1 1 0' : '1 1 100%') : '1 1 auto', minWidth: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{M('ds.n-model', { n: sayi.toLocaleString(yerel) })}</span>
      <label style={{ ...lab, order: 1, flex: mobil ? '1 1 100%' : '0 1 auto' }}><span style={et}>{M('t.sirala')}</span>
        <select value={S} onChange={(e) => { const v = e.target.value as ListToolbarSira; if (sira === undefined) setIcSira(v); onSira?.(v) }} aria-label={M('t.sirala')} style={sel}>{SIRA.map(([id, ad]) => <option key={id} value={id}>{ad}</option>)}</select>
      </label>
      {kapsam !== 'kat' ? (
        <label style={{ ...lab, order: 2, flex: mobil ? '1 1 0' : '0 1 auto' }}><span style={et}>{M('t.grupla')}</span>
          <select value={G} onChange={(e) => { const v = e.target.value as ListToolbarGrup; if (grup === undefined) setIcGrup(v); onGrup?.(v) }} aria-label={M('t.grupla')} style={sel}>{GRUP.map(([id, ad]) => <option key={id} value={id}>{ad}</option>)}</select>
        </label>
      ) : null}
      <ViewToggle deger={V} onDegisim={(id) => { if (gorunum === undefined) setIcGor(id); onGorunum?.(id) }} metin={metin} style={{ order: 3, marginLeft: mobil ? 'auto' : 0 }} /> {/* görünüm düğmesi tek kaynak: ViewToggle (10-28) */}
      {Array.isArray(sutunlar) && sutunlar.length && V === 'liste' ? (
        <div style={{ order: 4, position: 'relative', flex: 'none' }}>
          <button type="button" aria-expanded={sutAcik} onClick={() => setSutAcik((v) => !v)} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', background: sutAcik ? 'hsl(var(--p2-tint))' : 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', font: 'inherit', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>{M('t.sutunlar')} ⌄</button>
          {sutAcik ? (
            <div role="group" aria-label={M('t.sutunlar')} style={{ position: 'absolute', right: 0, top: 'calc(100% + var(--bosluk-6))', zIndex: 20, minWidth: 'var(--kart-min-220)', padding: 'var(--bosluk-6)', display: 'flex', flexDirection: 'column', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', boxShadow: 'var(--shadow-overlay)' }}>
              {sutunlar.map((s) => (
                <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-10)', borderRadius: 'var(--radius-kucuk)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))', cursor: 'pointer' }}>
                  <input type="checkbox" checked={!!s.secili} onChange={() => onSutunlar?.(sutunlar.map((x) => (x.id === s.id ? { ...x, secili: !x.secili } : x)))} style={{ width: 'var(--bosluk-18)', height: 'var(--bosluk-18)', accentColor: 'hsl(var(--primary-navy))' }} />{s.ad}
                </label>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function ListToolbar(props: ListToolbarProps) {
  if (props.kip === 'panel') return <PanelToolbar {...props} />
  return <SiteToolbar {...props} />
}
ListToolbar.gorunumKayit = gorunumKayit
/** f-96: arama tek yer (sayfalar ve liste aynı işlevi kullanır). */
ListToolbar.arama = ARAMA
