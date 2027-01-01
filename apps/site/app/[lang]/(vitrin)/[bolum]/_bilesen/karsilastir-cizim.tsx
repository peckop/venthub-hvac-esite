'use client'

import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type MouseEvent, type RefObject } from 'react'
import { Button } from '@/components/ds/button/Button'
import { MedyaImg } from '@/components/ds/photo/MedyaImg'
import type { KarsilastirOlcuCizimi } from '@/lib/katalog/sayfa/karsilastir'
import { doldur, type KarsilastirTabloMetni } from './karsilastir-metin'
import { DAR_CIZIM_ESIGI, harfleriYerlestir } from './karsilastir-olcu-yardim'

/**
 * Harfli ölçü çizimi (URN-447; şartname OPS-967/1017 örneği "Ölçü çizimi"): serinin kendi görseli, üstünde harfler kayıttaki oranlı konumda. Görsel yüklenemezse harfler
 * 4:3 kareli zeminde aynı oranda durur ve bu yazıyla söylenir. Çakışan harf itilir, nokta ve çizgi asıl yerini gösterir; kenardaki harf çizimin içine alınır.
 */

const yuzde = (x: number): string => `${(x * 100).toFixed(2)}%`
/** Yuvarlağın tahmini genişliği (13 px, en az 24): yerleşim DOM ölçmeden kurulur. */
const harfGenisligi = (h: string): number => Math.max(24, h.length * 10 + 13)

/** Öğenin iç boyutu; `ResizeObserver` yoksa (eski tarayıcı) ölçülmez, çağıran yüzde konumla çizer. */
export function useKutuOlcusu(ref: RefObject<HTMLElement | null>, olcunce?: (en: number) => void): { en: number; boy: number } | null {
  const [olcu, setOlcu] = useState<{ en: number; boy: number } | null>(null)
  const bildir = useEffectEvent((en: number) => olcunce?.(en))
  useEffect(() => {
    const el = ref.current
    if (el === null || typeof ResizeObserver === 'undefined') return
    const gozcu = new ResizeObserver(([kayit]) => {
      if (kayit === undefined) return
      const { width: en, height: boy } = kayit.contentRect
      setOlcu((o) => (o !== null && o.en === en && o.boy === boy ? o : { en, boy }))
      bildir(en)
    })
    gozcu.observe(el)
    return () => gozcu.disconnect()
  }, [ref])
  return olcu
}

export interface CizimProps {
  cizim: KarsilastirOlcuCizimi
  /** Bölümün harf sırası. */
  harfler: readonly string[]
  alt: string
  metin: KarsilastirTabloMetni
  /** Tek modelin çizimi: dar kutuda harfler ancak seçilince görünür. Büyük görünümde verilmez. */
  tekil?: boolean
  /** Basılı harf. */
  secili: string | null
  /** Vurgulanan harf (basılı ya da üstüne gelinen). */
  etkin: string | null
  onSec: (harf: string) => void
  onUstune: (harf: string | null) => void
  onDar?: (dar: boolean) => void
  /** Verilirse altta "Çizimi büyük aç"; verilmezse (büyük görünüm) görselin yeni sekme bağlantısı. */
  onBuyut?: () => void
}

export function HarfliCizim({ cizim, harfler, alt, metin, tekil = false, secili, etkin, onSec, onUstune, onDar, onBuyut }: CizimProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [hal, setHal] = useState<'bekler' | 'hazir' | 'yedek'>('bekler')
  const dar = (en: number): boolean => tekil && en > 0 && en < DAR_CIZIM_ESIGI && hal !== 'yedek'
  const olcu = useKutuOlcusu(ref, (en) => onDar?.(dar(en)))
  const darMi = olcu !== null && dar(olcu.en)
  const yerler = harfler.flatMap((harf) => {
    const k = cizim.konum[harf]
    return k === undefined ? [] : [{ harf, oran: k }]
  })
  const merkez =
    olcu === null || olcu.en === 0 || olcu.boy === 0
      ? null
      : harfleriYerlestir(yerler.map(({ harf, oran }) => ({ x: oran[0] * olcu.en, y: oran[1] * olcu.boy, w: harfGenisligi(harf) })), olcu.en, olcu.boy, !darMi)
  const kayma = (i: number): { dx: number; dy: number; x: number; y: number } | null => {
    const m = merkez?.[i]
    const oran = yerler[i]?.oran
    if (m === undefined || oran === undefined || olcu === null) return null
    const x = oran[0] * olcu.en
    const y = oran[1] * olcu.boy
    return { dx: m.x - x, dy: m.y - y, x, y }
  }
  return (
    <div className="kars-cizim">
      <div ref={ref} className="kars-ciz" data-hal={hal} data-dar={darMi ? '' : undefined}>
        <MedyaImg src={cizim.src} alt={alt} onYuklendi={() => setHal('hazir')} onError={() => setHal('yedek')} />
        {darMi ? null : (
          <svg aria-hidden="true">
            {yerler.map(({ harf }, i) => {
              const k = kayma(i)
              if (k === null || Math.hypot(k.dx, k.dy) <= 11) return null
              return (
                <g key={harf}>
                  <line x1={k.x} y1={k.y} x2={k.x + k.dx} y2={k.y + k.dy} stroke="currentColor" />
                  <circle cx={k.x} cy={k.y} r={3} fill="currentColor" />
                </g>
              )
            })}
          </svg>
        )}
        {yerler.flatMap(({ harf }) =>
          (cizim.ek[harf] ?? []).map((e, j) => <span key={`${harf}${j}`} className="kars-ek" data-on={etkin === harf ? '' : undefined} aria-hidden="true" style={{ left: yuzde(e[0]), top: yuzde(e[1]) }} />),
        )}
        {yerler.map(({ harf, oran }, i) => {
          const k = kayma(i)
          /* `position: absolute` SATIR İÇİ verilir: taban.css'in mobil basma alanı kuralı (`position: relative !important`) yalnız satır içi konumlu öğeyi muaf tutar; sınıfla verilen kaybeder ve yuvarlaklar akışta yığılır. */
          const stil: CSSProperties & Record<'--dx' | '--dy', string> = { position: 'absolute', left: yuzde(oran[0]), top: yuzde(oran[1]), '--dx': `${(k?.dx ?? 0).toFixed(1)}px`, '--dy': `${(k?.dy ?? 0).toFixed(1)}px` }
          return (
            <button
              key={harf}
              type="button"
              className="kars-hr"
              data-on={etkin === harf ? '' : undefined}
              aria-pressed={secili === harf}
              aria-label={doldur(metin.harfListede, { harf })}
              style={stil}
              onClick={() => onSec(harf)}
              onPointerEnter={(e) => (e.pointerType === 'touch' ? undefined : onUstune(harf))}
              onPointerLeave={(e) => (e.pointerType === 'touch' ? undefined : onUstune(null))}
            >
              {harf}
            </button>
          )
        })}
      </div>
      <div className="kars-yertut">
        {hal === 'yedek' ? <span role="status">{metin.cizimHata}</span> : null}
        {onBuyut !== undefined && hal !== 'yedek' ? (
          <button type="button" aria-haspopup="dialog" onClick={onBuyut}>
            {metin.buyukAc}
          </button>
        ) : null}
        {onBuyut === undefined && hal !== 'yedek' ? (
          <a href={cizim.src} target="_blank" rel="noopener noreferrer">
            {metin.yeniSekme}
          </a>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Büyük çizim: yerleşik `<dialog>` (odak tuzağı, Esc ve odağın düğmeye dönmesi tarayıcıdan). Kıyas panelinin içinde açıldığı için tuş olayları burada durur: `Panel`
 * Esc'i ve Tab'ı `document` üzerinde dinler, yoksa Esc çizimle birlikte paneli de kapatırdı.
 */
export function BuyukCizim({ baslik, seciliMetin, onKapat, ...cizim }: { baslik: string; seciliMetin: string; onKapat: () => void } & Omit<CizimProps, 'tekil' | 'onDar' | 'onBuyut'>) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d === null) return
    const durdur = (e: KeyboardEvent) => e.stopPropagation()
    d.addEventListener('keydown', durdur)
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '')
    return () => d.removeEventListener('keydown', durdur)
  }, [])
  const kapat = () => {
    const d = ref.current
    if (d !== null && typeof d.close === 'function') d.close()
    else onKapat()
  }
  const zeminTiki = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target !== e.currentTarget) return
    const r = e.currentTarget.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) kapat()
  }
  return (
    <dialog ref={ref} className="kars-buyuk" aria-label={baslik} onClose={onKapat} onClick={zeminTiki}>
      <div className="kars-buyuk-bas">
        <h2>{baslik}</h2>
        <Button tur="kapat" aria-label={cizim.metin.kapat} onClick={kapat}>
          ✕
        </Button>
      </div>
      <p className="kars-sec" role="status">
        {seciliMetin}
      </p>
      <HarfliCizim {...cizim} />
    </dialog>
  )
}
