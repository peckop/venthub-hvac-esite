'use client'

import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useState, type RefObject } from 'react'

export interface BaslikGizleme {
  gizli: boolean
  /** Başlığı geri getirir (klavye odağı gizli başlığa girince); sonraki kaydırma kuralı yine uygular. */
  goster: () => void
}

/** Başlık ve alt sekme çubuğunun gizlenme durumu (`OlcuKoku` verir, `SiteUstBant` okur). */
export const BaslikGizliBaglam = createContext<BaslikGizleme>({ gizli: false, goster: () => {} })

/**
 * TSR-134: prototipin gizlenme kuralı, DS `SiteShell` ile aynı: aşağı 4 px'ten fazla kayınca gizli; yukarı kayınca, ilk
 * 80 px'te ve sayfa dibinde görünür. Kaydırma kaynağı penceredir (vitrin kabuğu kayan bir kutunun içinde değildir).
 */
export function useBaslikGizli(): BaslikGizleme {
  const [gizli, setGizli] = useState(false)
  const goster = useCallback(() => setGizli(false), [])
  useEffect(() => {
    let son = window.scrollY
    const oku = () => {
      const st = window.scrollY
      const dip = document.documentElement.scrollHeight - st - window.innerHeight < 8
      const fark = st - son
      // Başlıktan açılmış bir panel (Ürünler menüsü) varken başlık yerinde kalır; panel onunla birlikte kaçmasın.
      const panelAcik = !!document.querySelector('[data-kabuk-baslik] [aria-expanded="true"]')
      if (panelAcik || dip || st < 80) setGizli(false)
      else if (fark > 4) setGizli(true)
      else if (fark < -4) setGizli(false)
      else return
      son = st
    }
    window.addEventListener('scroll', oku, { passive: true })
    return () => window.removeEventListener('scroll', oku)
  }, [])
  return useMemo(() => ({ gizli, goster }), [gizli, goster])
}

/**
 * Görünen başlığın boyu (`[data-kabuk-baslik]`; öteki genişliğin varyantı `display:none` olduğundan 0 ölçülür). Yapışkan
 * alt öğelerin `--kabuk-ust` / `--kabuk-tam` değişkenleri bundan gelir.
 */
export function useBaslikBoyu(kok: RefObject<HTMLElement | null>): number {
  const [boy, setBoy] = useState(0)
  useLayoutEffect(() => {
    const basliklar = [...(kok.current?.querySelectorAll<HTMLElement>('[data-kabuk-baslik]') ?? [])]
    const olc = () => setBoy(basliklar.map((b) => b.offsetHeight).find((h) => h > 0) ?? 0)
    olc()
    if (typeof ResizeObserver === 'undefined') return
    const gozlem = new ResizeObserver(olc)
    basliklar.forEach((b) => gozlem.observe(b))
    return () => gozlem.disconnect()
  }, [kok])
  return boy
}
