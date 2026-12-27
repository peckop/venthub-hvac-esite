'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/ds/button/Button'

/**
 * Teklifler araç satırının SAĞI (STS-141; prototip teklifler-mantik.js 165, 194 `aracSag`: Grupla · Önizleme; kalıp yuvası `aracSag`). Yalnız TABLO görünümünde çizilir
 * (prototip: Kart'ta Önizleme, Pano'da hiçbiri; bu kalıpta Kart gövdesi sağ panel çizmez, bu yüzden Kart'ta da yoktur). Kalıp çekirdeği görünüm kipini yuvaya vermediği için
 * kip, aynı araç satırındaki Tablo · Kart · Pano seçicisinin seçili sekmesinden okunur (`useTabloGorunumu`) ve liste bunu `GorunumDeposu` ile öğrenir (sağ panel ve çekmece kararı).
 */
export interface GorunumDeposu {
  readonly yaz: (tablo: boolean) => void
  readonly oku: () => boolean
  readonly abone: (f: () => void) => () => void
}

/** Liste ile araç satırı arasındaki küçük depo: "tablo görünümü açık mı" (başlangıç: evet; kalıp varsayılanı tablodur). */
export function gorunumDeposuKur(): GorunumDeposu {
  let tablo = true
  const aboneler = new Set<() => void>()
  return {
    yaz: (yeni) => {
      if (yeni === tablo) return
      tablo = yeni
      for (const f of aboneler) f()
    },
    oku: () => tablo,
    abone: (f) => {
      aboneler.add(f)
      return () => {
        aboneler.delete(f)
      }
    },
  }
}

/**
 * Araç satırındaki görünüm seçicisinin (`role="tablist"`, adı `etiket`) seçili sekmesi `tabloAd` mı? Seçici ya da seçili sekme bulunamazsa (kalıp görünüm anahtarını kapattıysa)
 * `true`: tablo varsayılandır. Seçim değişince (`aria-selected`) yeniden okunur.
 */
export function useTabloGorunumu(kok: HTMLElement | null, etiket: string, tabloAd: string): boolean {
  const ustBul = useCallback((): Element | null => kok?.closest('[data-liste-ust-satir]') ?? null, [kok])
  const abone = useCallback(
    (f: () => void): (() => void) => {
      const ust = ustBul()
      if (ust === null || typeof MutationObserver === 'undefined') return () => undefined
      const gozlemci = new MutationObserver(f)
      gozlemci.observe(ust, { subtree: true, attributes: true, attributeFilter: ['aria-selected'], childList: true })
      return () => gozlemci.disconnect()
    },
    [ustBul],
  )
  const oku = useCallback((): boolean => {
    const ust = ustBul()
    if (ust === null) return true
    const seciciler = [...ust.querySelectorAll('[role="tablist"]')].filter((t) => t.getAttribute('aria-label') === etiket)
    const secili = seciciler.map((t) => t.querySelector('[role="tab"][aria-selected="true"]')).find((s) => s !== null && s !== undefined)
    return secili === undefined || secili === null ? true : (secili.textContent ?? '').trim() === tabloAd
  }, [ustBul, etiket, tabloAd])
  return useSyncExternalStore(abone, oku, () => true)
}

export interface TeklifAracSagProps {
  readonly M: (anahtar: string) => string
  readonly depo: GorunumDeposu
  /** Gruplama açık mı (varsayılan açık: durum). */
  readonly grup: boolean
  readonly onGrup: () => void
  /** Önizleme düğmesinin basılı hâli (tercih; yer yoksa da basılı olabilir). */
  readonly onizleme: boolean
  readonly onOnizleme: () => void
}

export function TeklifAracSag({ M, depo, grup, onGrup, onizleme, onOnizleme }: TeklifAracSagProps) {
  const [kok, setKok] = useState<HTMLDivElement | null>(null)
  const tablo = useTabloGorunumu(kok, M('t.gorunum'), M('ds.tablo'))
  useEffect(() => {
    depo.yaz(tablo)
  }, [depo, tablo])
  return (
    <div ref={setKok} data-teklif-arac-sag="" hidden={!tablo} style={{ display: tablo ? 'inline-flex' : 'none', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
      <Button tur={grup ? 'cerceveli' : 'sade'} aria-pressed={grup} data-arac="grup" onClick={onGrup}>
        {M('tk.tt-grup')}
      </Button>
      <Button tur={onizleme ? 'cerceveli' : 'sade'} aria-pressed={onizleme} data-arac="onizleme" onClick={onOnizleme}>
        {M('tk.tt-onizleme')}
      </Button>
    </div>
  )
}
