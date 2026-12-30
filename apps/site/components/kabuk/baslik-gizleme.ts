'use client'

import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'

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
  // TSR-324b "gizle ve tut": bölüme kaydırma (`bolumeKaydir`) başlığa `vh-baslik-tut` der; başlık yön ne olursa olsun kapanır ve
  // hareket sırasında ve sonunda kapalı kalır. Tutma yalnız kullanıcının KENDİ kaydırmasıyla (tekerlek, dokunma, tuş, kaydırma çubuğu)
  // ya da başlıkta menü açılınca / odak gizli başlığa girince biter; sonra bugünkü kural işler.
  const tut = useRef(false)
  const goster = useCallback(() => {
    tut.current = false
    setGizli(false)
  }, [])
  useEffect(() => {
    let son = window.scrollY
    const panelVar = () => !!document.querySelector('[data-kabuk-baslik] [aria-expanded="true"]')
    const oku = () => {
      const st = window.scrollY
      if (tut.current) {
        if (!panelVar()) {
          son = st
          return
        }
        tut.current = false
      }
      const dip = document.documentElement.scrollHeight - st - window.innerHeight < 8
      const fark = st - son
      // Başlıktan açılmış bir panel (Ürünler menüsü) varken başlık yerinde kalır; panel onunla birlikte kaçmasın.
      const panelAcik = panelVar()
      if (panelAcik || dip || st < 80) setGizli(false)
      else if (fark > 4) setGizli(true)
      else if (fark < -4) setGizli(false)
      else return
      son = st
    }
    const tutOlay = (e: Event) => {
      if ((e as CustomEvent<{ tut?: boolean } | null>).detail?.tut !== true || panelVar()) return
      tut.current = true
      son = window.scrollY
      setGizli(true)
    }
    const birak = () => {
      if (!tut.current) return
      tut.current = false
      son = window.scrollY
    }
    const tus = (e: KeyboardEvent) => {
      if (/^(Arrow|Page|Home|End|Space| )/.test(e.key || e.code || '')) birak()
    }
    // Kaydırma çubuğunu tutmak: işaretçi görünür alanın dışında (çubuk üstünde).
    const cubuk = (e: PointerEvent) => {
      if (e.clientX >= document.documentElement.clientWidth) birak()
    }
    window.addEventListener('scroll', oku, { passive: true })
    window.addEventListener('vh-baslik-tut', tutOlay)
    document.addEventListener('wheel', birak, { capture: true, passive: true })
    document.addEventListener('touchstart', birak, { capture: true, passive: true })
    document.addEventListener('keydown', tus, true)
    document.addEventListener('pointerdown', cubuk, true)
    return () => {
      window.removeEventListener('scroll', oku)
      window.removeEventListener('vh-baslik-tut', tutOlay)
      document.removeEventListener('wheel', birak, { capture: true })
      document.removeEventListener('touchstart', birak, { capture: true })
      document.removeEventListener('keydown', tus, true)
      document.removeEventListener('pointerdown', cubuk, true)
    }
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
