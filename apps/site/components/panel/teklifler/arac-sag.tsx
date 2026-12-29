'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/ds/button/Button'

/**
 * Teklifler araç satırının SAĞI (STS-141; prototip teklifler-mantik.js 165, 194 `aracSag`: Grupla · Önizleme; kalıp yuvası `aracSag`, TSR-307 K2: görünüm anahtarından HEMEN sonra).
 * Prototipte Tablo'da Grupla + Önizleme, Kart'ta yalnız Önizleme, Pano'da hiçbiri vardır. Kalıp çekirdeği görünüm kipini yuvaya vermediği için kip, aynı araç satırındaki
 * Tablo · Kart · Pano seçicisinin seçili sekmesinden okunur (`useGorunumKipi`) ve liste bunu `GorunumDeposu` ile öğrenir (sağ panel ve çekmece kararı).
 */
export type GorunumKipi = 'tablo' | 'kart' | 'diger'

export interface GorunumDeposu {
  readonly yaz: (kip: GorunumKipi) => void
  readonly oku: () => GorunumKipi
  readonly abone: (f: () => void) => () => void
}

/** Liste ile araç satırı arasındaki küçük depo: görünüm kipi (başlangıç: tablo; kalıp varsayılanı tablodur). `diger` Pano ve Takvim gibi ek görünümlerdir. */
export function gorunumDeposuKur(): GorunumDeposu {
  let kip: GorunumKipi = 'tablo'
  const aboneler = new Set<() => void>()
  return {
    yaz: (yeni) => {
      if (yeni === kip) return
      kip = yeni
      for (const f of aboneler) f()
    },
    oku: () => kip,
    abone: (f) => {
      aboneler.add(f)
      return () => {
        aboneler.delete(f)
      }
    },
  }
}

/**
 * Araç satırındaki görünüm seçicisinin (`role="tablist"`, adı `etiket`) seçili sekmesi hangi kip? Seçici ya da seçili sekme bulunamazsa (kalıp görünüm anahtarını kapattıysa)
 * `tablo`: tablo varsayılandır. Seçim değişince (`aria-selected`) yeniden okunur.
 */
export function useGorunumKipi(kok: HTMLElement | null, etiket: string, tabloAd: string, kartAd: string): GorunumKipi {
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
  const oku = useCallback((): GorunumKipi => {
    const ust = ustBul()
    if (ust === null) return 'tablo'
    const seciciler = [...ust.querySelectorAll('[role="tablist"]')].filter((t) => t.getAttribute('aria-label') === etiket)
    const secili = seciciler.map((t) => t.querySelector('[role="tab"][aria-selected="true"]')).find((s) => s !== null && s !== undefined)
    if (secili === undefined || secili === null) return 'tablo'
    const ad = (secili.textContent ?? '').trim()
    return ad === tabloAd ? 'tablo' : ad === kartAd ? 'kart' : 'diger'
  }, [ustBul, etiket, tabloAd, kartAd])
  return useSyncExternalStore(abone, oku, () => 'tablo')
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
  const kip = useGorunumKipi(kok, M('t.gorunum'), M('ds.tablo'), M('t.kart'))
  useEffect(() => {
    depo.yaz(kip)
  }, [depo, kip])
  return (
    <div ref={setKok} data-teklif-arac-sag="" hidden={kip === 'diger'} style={{ display: kip === 'diger' ? 'none' : 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
      {kip === 'tablo' ? (
        <Button tur={grup ? 'cerceveli' : 'sade'} aria-pressed={grup} data-arac="grup" onClick={onGrup}>
          {M('tk.tt-grup')}
        </Button>
      ) : null}
      <Button tur={onizleme ? 'cerceveli' : 'sade'} aria-pressed={onizleme} data-arac="onizleme" onClick={onOnizleme}>
        {M('tk.tt-onizleme')}
      </Button>
    </div>
  )
}
