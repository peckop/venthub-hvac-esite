'use client'

import React from 'react'

import { basHarf } from '../shell/KiyasBaglam'
import { DepoKapsamiBaglam, kapsamliAnahtar } from './DepoKapsami'

/* FilterRail · Süzgeç sütunu (11-30 d-8, görsel 10 tablo kalıbı). Listenin solunda bloklar: başlık + sayılı satırlar (renk noktası data-durum, sorumlu dairesi) ya da haplar (Tarih).
 * Yalnız gösterir; seçim çağıranın süzgecidir (adreste). Stil styles/tokens/tablo.css (vh-rail-*). */
export interface FilterRailOge { id?: string; ad: string; n?: number | string; secili?: boolean; nokta?: string; kisi?: { ad: string; ben?: boolean }; ipucu?: string; /** Arka ucu olmayan öğe: gerçekten devre dışı düğme (odaklanmaz, basılmaz, aria-disabled). Varsayılan: etkin. */ disabled?: boolean; onClick?: () => void; /** 11-30 d-9: satırın sağında × (kayıtlı görünümü sil). */ sil?: { etiket: string; onClick: () => void } }
export interface FilterRailBlok { id?: string; baslik: string; ogeler?: FilterRailOge[]; haplar?: Array<{ id?: string; ad: string; secili?: boolean; onClick?: () => void }> }
export interface FilterRailProps {
  bloklar: FilterRailBlok[]
  /** 12-01 d-12: telefonda satırlar tek sıra yana kayan hap olur. */
  yatay?: boolean
  /** Erişilebilir ad. */
  etiket?: string
  /** Katla, aç ve genişlik yazıları (varsayılan Türkçe). */
  metin?: { ac?: string; katla?: string; genislik?: string }
}

const EN_AZ = 160
const EN_COK = 420
/** Sürüklenmemiş sütunun genişliği (--tablo-sol-g: --kolon-kutu + --bosluk-12); yalnız ayırıcının aria değeri için. */
const VARSAYILAN_G = 172

/* ALT-476 (TSR-299): katlı/genişlik tercihi kullanıcı+kiracı kapsamına bağlı anahtarda durur (`DepoKapsami.ts`); kapsam yoksa eski anahtar. Yalnız görünüş değeri saklanır. */
const rayAnahtari = (kapsam: string | null, k: string) => kapsamliAnahtar('vh-rail:' + (typeof location !== 'undefined' ? location.pathname : '') + k, kapsam)
const oku = (k: string, kapsam: string | null): unknown => { try { const v = localStorage.getItem(rayAnahtari(kapsam, k)); return v == null ? null : JSON.parse(v) } catch { return null } }
const yaz = (k: string, v: unknown, kapsam: string | null) => { try { if (v == null) localStorage.removeItem(rayAnahtari(kapsam, k)); else localStorage.setItem(rayAnahtari(kapsam, k), JSON.stringify(v)) } catch {} }
const sabitAbone = () => () => {}
const sakliKatliOku = (kapsam: string | null) => () => !!oku(':katli', kapsam)
const sinirla = (g: number) => Math.max(EN_AZ, Math.min(EN_COK, Math.round(g)))
const sakliGenOku = (kapsam: string | null) => () => { const v = oku(':gen', kapsam); return typeof v === 'number' && Number.isFinite(v) ? sinirla(v) : null }

export function FilterRail({ bloklar = [], etiket, yatay = false, metin }: FilterRailProps) {
  const ek = (k: 'ac' | 'katla' | 'genislik', y: string) => (etiket || '') + ' · ' + (metin?.[k] ?? y)
  const kapsam = React.useContext(DepoKapsamiBaglam)
  const B = bloklar.filter((b) => b && ((b.ogeler && b.ogeler.length) || (b.haplar && b.haplar.length)))
  /* 12-03 Recep: süzgeç sütunu katlanır ve genişliği sürüklenir; son hâl liste başına kendiliğinden saklanır (çift tık varsayılan genişlik). Genişlik kabın --tablo-sol-g değişkenine yazılır (tablo.css ızgarası değişmez).
   * Saklı hâl useSyncExternalStore ile okunur: sunucu çizimi ile ilk istemci çizimi aynı kalır. */
  const sakliKatli = React.useSyncExternalStore(sabitAbone, sakliKatliOku(kapsam), () => false)
  const sakliGen = React.useSyncExternalStore(sabitAbone, sakliGenOku(kapsam), () => null)
  const [katliSecim, setKatli] = React.useState<boolean | null>(null)
  const [genSecim, setGen] = React.useState<number | null | undefined>(undefined)
  const katli = katliSecim ?? sakliKatli
  const gen = genSecim === undefined ? sakliGen : genSecim
  const ref = React.useRef<HTMLElement>(null)
  React.useLayoutEffect(() => {
    let p = ref.current?.parentElement
    while (p && getComputedStyle(p).display === 'contents') p = p.parentElement /* kök neden (Recep 12-03): üst öğe sarmalayıcı (display:contents); değişken ızgaranın kendisine yazılmalı */
    if (!p || yatay) return undefined
    const kap = p
    if (katli) kap.style.setProperty('--tablo-sol-g', 'var(--hedef-min)')
    else if (gen) kap.style.setProperty('--tablo-sol-g', gen + 'px')
    else kap.style.removeProperty('--tablo-sol-g')
    return () => { kap.style.removeProperty('--tablo-sol-g') }
  }, [katli, gen, yatay])
  const katla = (v: boolean) => { setKatli(v); yaz(':katli', v || null, kapsam) }
  const olcu = () => ref.current?.getBoundingClientRect().width ?? VARSAYILAN_G
  const surukle = (e: React.PointerEvent) => { e.preventDefault(); const x0 = e.clientX, w0 = olcu(); let son = w0; const mv = (ev: PointerEvent) => { son = sinirla(w0 + ev.clientX - x0); setGen(son) }; const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); yaz(':gen', son, kapsam) }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up) }
  const klavye = (e: React.KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 16 : e.key === 'ArrowLeft' ? -16 : 0; if (!d) return; e.preventDefault(); const n = sinirla((gen || olcu()) + d); setGen(n); yaz(':gen', n, kapsam) }
  const ok = (yon: 'sol' | 'sag') => <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={yon === 'sol' ? 'M10 4l-4 4 4 4' : 'M6 4l4 4-4 4'}></path></svg>
  if (!B.length) return null
  if (!yatay && katli) return <aside ref={ref} className="vh-rail" data-rail-katli="" aria-label={etiket || undefined}><button type="button" className="vh-rail-katla" aria-expanded="false" aria-label={ek('ac', 'aç')} title={ek('ac', 'aç')} onClick={() => katla(false)}>{ok('sag')}</button></aside>
  if (yatay) return <div className="vh-rail-yatay" role="group" aria-label={etiket || undefined}>{B.flatMap((b) => (b.ogeler || []).map((o, i) => <button key={(b.id || '') + ':' + (o.id != null ? o.id : i)} type="button" className="vh-rail-yhap" aria-pressed={o.secili ? 'true' : 'false'} onClick={o.onClick}>{o.nokta ? <span className="vh-rail-nokta" data-durum={o.nokta} aria-hidden="true"></span> : null}{o.ad}{o.n != null ? ' (' + o.n + ')' : ''}</button>))}</div> /* 12-01 d-12: telefonda tek satır, yana kayan haplar (aynı bloklar) */
  return (
    <aside ref={ref} className="vh-rail" aria-label={etiket || undefined} style={{ position: 'relative' }}><button type="button" className="vh-rail-katla" aria-expanded="true" aria-label={ek('katla', 'katla')} title={ek('katla', 'katla')} onClick={() => katla(true)}>{ok('sol')}</button><span role="separator" aria-orientation="vertical" aria-label={ek('genislik', 'genişlik')} aria-valuemin={EN_AZ} aria-valuemax={EN_COK} aria-valuenow={gen || VARSAYILAN_G} tabIndex={0} onPointerDown={surukle} onKeyDown={klavye} onDoubleClick={() => { setGen(null); yaz(':gen', null, kapsam) }} className="vh-rail-tutamak"></span>
      {B.map((b, bi) => (
        <section key={b.id || bi} className="vh-rail-blok" aria-label={b.baslik}>
          <h3 className="vh-rail-baslik">{b.baslik}</h3>
          {b.ogeler && b.ogeler.length ? <div className="vh-rail-liste">{b.ogeler.map((o, i) => (
            <div key={o.id != null ? o.id : i} className="vh-rail-sat"><button type="button" className="vh-rail-oge" aria-pressed={o.secili ? 'true' : 'false'} onClick={o.disabled ? undefined : o.onClick} disabled={o.disabled || undefined} aria-disabled={o.disabled ? 'true' : undefined} title={o.ipucu || undefined}>
              <span className="vh-rail-sol">{o.nokta ? <span className="vh-rail-nokta" data-durum={o.nokta} aria-hidden="true"></span> : null}{o.kisi ? <span className="vh-pano-kisi" data-ben={o.kisi.ben ? '' : undefined} aria-hidden="true">{basHarf(o.kisi.ad)}</span> : null}<span className="vh-rail-ad">{o.ad}</span></span>
              {o.n != null ? <span className="vh-rail-n">{o.n}</span> : null}
            </button>{o.sil ? <button type="button" className="vh-rail-sil" data-vh-kapat="" aria-label={o.sil.etiket} title={o.sil.etiket} onClick={o.sil.onClick}>×</button> : null}</div>))}</div> : null /* 11-30 d-9: sil → kayıtlı görünümü kaldır (ListToolbar'daki × ile aynı iş) */}
          {b.haplar && b.haplar.length ? <div className="vh-rail-haplar" role="group" aria-label={b.baslik}>{b.haplar.map((o, i) => <button key={o.id != null ? o.id : i} type="button" className="vh-rail-hap" aria-pressed={o.secili ? 'true' : 'false'} onClick={o.onClick}>{o.ad}</button>)}</div> : null}
        </section>))}
    </aside>
  )
}
