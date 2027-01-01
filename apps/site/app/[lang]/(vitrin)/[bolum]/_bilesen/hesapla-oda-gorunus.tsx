'use client'

import React from 'react'
import { Segmented } from '@/components/ds/form/Segmented'
import { araVeri, cizimHedefi, kameraYolu, SURE, ustOpakligi, yumusat, type CizimVerisi, type OdaVeri } from './hesapla-oda-veri'
import { ayniDeger } from './hesapla-otopark-cizim'
import { MUT, ON, YAZI_STIL } from './hesapla-sahne-3b'
import { FanSahne } from './hesapla-sahne-fan'
import { OdaSahne } from './hesapla-sahne-oda'
import type { SahneBicim } from './hesapla-sahne-ortak'

/**
 * Oda için fan: iki görünüşlü çizim (OPS-1016). 3 boyutlu açılır; "Üstten, ölçekli" ile plana geçilir. İki görünüş AYNI `OdaVeri`yi çizer, özet ve oda ölçüsü
 * yazıları ikisinde de aynı yerdedir. Geçişte kamera yükselir, plan onun yerine belirir; girdi değişince sayılar akar. Azaltılmış harekette ikisi de anındadır.
 */
export type Gorunus = '3b' | 'ust'
const GORUNUSLER: readonly Gorunus[] = ['3b', 'ust']

/** Görünüş düğmesi: tek seçimli (radiogroup); ok, Home ve End tuşları da seçer, odak seçiliye geçer. */
export function GorunusSecici({ secili, onSec, etiket, adlar }: { secili: Gorunus; onSec: (g: Gorunus) => void; etiket: string; adlar: Readonly<Record<Gorunus, string>> }) {
  const tus = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const i = GORUNUSLER.indexOf(secili), n = GORUNUSLER.length
    const j = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    const g = GORUNUSLER[j]
    if (g === undefined) return
    e.preventDefault()
    onSec(g)
    e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')[j]?.focus()
  }
  return (
    <div className="ha-gorunus" onKeyDown={tus}>
      <Segmented tur="kip" yanit etiket={etiket} secili={secili} secenekler={GORUNUSLER.map((id) => ({ id, ad: adlar[id] }))} onSec={(id) => onSec(id === 'ust' ? 'ust' : '3b')} />
    </div>
  )
}

const AZALT = '(prefers-reduced-motion: reduce)'
const azaltAbone = (f: () => void): (() => void) => {
  const m = window.matchMedia?.(AZALT)
  m?.addEventListener('change', f)
  return () => m?.removeEventListener('change', f)
}
const azaltOku = (): boolean => window.matchMedia?.(AZALT)?.matches === true
const azaltSunucu = (): boolean => false

/** Çizilen hâl: veri ve görünüş (0 = 3 boyutlu, 1 = üstten). */
interface Kare { v: CizimVerisi; g: number }

/** Çizilen hâli hedefe götürür. Yeni hedef yarım kalan geçişi bulunduğu yerden sürdürür; azaltılmış harekette hedef doğrudan döner. */
function useGecis(v: CizimVerisi, g: number): Kare {
  const azalt = React.useSyncExternalStore(azaltAbone, azaltOku, azaltSunucu)
  const [kare, setKare] = React.useState<Kare>({ v, g })
  const son = React.useRef<Kare>(kare)
  React.useEffect(() => {
    const p = son.current
    if (azalt || ayniDeger(p, { v, g })) { son.current = { v, g }; return }
    let no = 0, bas: number | null = null
    const adim = (z: number): void => {
      bas ??= z
      const tv = Math.min(1, (z - bas) / SURE.veri), tg = Math.min(1, (z - bas) / SURE.gorunus)
      const k: Kare = { v: araVeri(p.v, v, yumusat(tv)), g: p.g + (g - p.g) * yumusat(tg) }
      son.current = k
      setKare(k)
      if (tg < 1) no = requestAnimationFrame(adim)
    }
    no = requestAnimationFrame(adim)
    return () => cancelAnimationFrame(no)
  }, [v, g, azalt])
  return azalt ? { v, g } : kare
}

export interface OdaCizimiProps {
  W: number
  H: number
  veri: OdaVeri
  gorunus: Gorunus
  fmt: SahneBicim
  /** Üstteki yazılar: menfez ve kanal özeti */
  ozet: readonly string[]
  /** Sağ alttaki yazı: oda ölçüsü */
  olcu: string
  cikis: string
  git: () => void
}

/** Çizimin kendisi: telefonda yazı ve boşluk sıkılaşır; sınır kabın genişliğidir. */
const DAR_KAP = 480

/** Üst bileşen her çizimde yeni nesne kurar: değerce aynı girdi yeniden çizilmez ve geçiş yeniden başlamaz. */
export const OdaCizimi = React.memo(function OdaCizimi({ W, H, veri, gorunus, fmt, ozet, olcu, cikis, git }: OdaCizimiProps) {
  const dar = W < DAR_KAP, kimlik = 'oda' + React.useId().replace(/[^a-zA-Z0-9]/g, '')
  const hedef = React.useMemo(() => cizimHedefi(veri, W, H, dar), [veri, W, H, dar])
  const { v, g } = useGecis(hedef, gorunus === 'ust' ? 1 : 0)
  const ust = ustOpakligi(g), x = dar ? 12 : 16, k = 0.92 + 0.08 * ust
  const yazi = (w: number): React.CSSProperties => ({ ...YAZI_STIL, fontWeight: w, fill: w > 600 ? ON + ')' : MUT + ')' })
  return (
    <>
      {ust < 1 ? <g data-gorunus="3b" opacity={ust > 0 ? (1 - ust).toFixed(3) : undefined}><FanSahne W={W} H={H} dar={dar} v={v} p={kameraYolu(g)} fmt={fmt} git={git} /></g> : null}
      {ust > 0 ? (
        <g data-gorunus="ust" {...(ust < 1 ? { opacity: ust.toFixed(3), transform: `translate(${((W * (1 - k)) / 2).toFixed(1)} ${(H * 0.55 * (1 - k)).toFixed(1)}) scale(${k.toFixed(3)})` } : {})}>
          <OdaSahne W={W} H={H} dar={dar} v={v} kimlik={kimlik} fmt={fmt} cikis={cikis} git={git} />
        </g>
      ) : null}
      <g aria-hidden="true">
        {ozet.map((y, i) => <text key={y} data-ha="ozet" x={x} y={(dar ? 20 : 28) + i * (dar ? 18 : 20)} style={yazi(i === 0 ? 700 : 500)}>{y}</text>)}
        <text data-ha="oda-olcusu" x={W - x} y={H - (dar ? 8 : 12)} textAnchor="end" style={yazi(700)}>{olcu}</text>
      </g>
    </>
  )
}, ayniDeger)
