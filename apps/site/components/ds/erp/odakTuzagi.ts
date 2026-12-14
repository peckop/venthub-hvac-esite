'use client'

import React from 'react'

/**
 * Açılan pencerede odak yönetimi (Panel kullanmayan pencereler için): açılınca odak pencereye (ya da `ilk` seçicisine),
 * Tab / Shift+Tab pencerede döner (`tuzak`), Esc kapatır, kapanınca odak açan öğeye döner.
 * Üst üste pencerede yalnız en son açılan tuşu işler (açılış sırası; belgedeki sıra değil). Odak bu kancayı kullanmayan başka bir `dialog`'daysa karışmaz.
 */
const ODAKLANIR = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/** Açık pencereler, açılış sırasıyla. */
const yigin: React.RefObject<HTMLElement | null>[] = []

export function useOdakTuzagi(ref: React.RefObject<HTMLElement | null>, acik: boolean, onKapat: (() => void) | undefined, { tuzak = true, ilk }: { tuzak?: boolean; ilk?: string } = {}) {
  const tus = React.useEffectEvent((e: KeyboardEvent) => {
    const kap = ref.current
    if (!kap || e.defaultPrevented) return
    const etkin = document.activeElement
    if ([...yigin].reverse().find((r) => r.current) !== ref) return
    const baska = etkin?.closest('[role="dialog"]')
    if (baska && !kap.contains(baska) && !baska.contains(kap)) return
    /* Açık bir menü varken Esc menünündür. */
    if (e.key === 'Escape') { if (document.querySelector('[role="menu"]')) return; e.preventDefault(); onKapat?.(); return }
    if (e.key !== 'Tab' || !tuzak) return
    const L = [...kap.querySelectorAll<HTMLElement>(ODAKLANIR)].filter((x) => !x.closest('[hidden]') && x.style.display !== 'none')
    const bas = L[0], son = L[L.length - 1]
    if (!bas || !son) return
    if (e.shiftKey && (etkin === bas || etkin === kap || !kap.contains(etkin))) { e.preventDefault(); son.focus() }
    else if (!e.shiftKey && (etkin === son || !kap.contains(etkin))) { e.preventDefault(); bas.focus() }
  })
  React.useEffect(() => {
    if (!acik) return undefined
    const onceki = document.activeElement
    const dinle = (e: KeyboardEvent) => tus(e)
    document.addEventListener('keydown', dinle)
    yigin.push(ref)
    const kap = ref.current
    const hedef = (ilk ? kap?.querySelector<HTMLElement>(ilk) : null) ?? kap
    hedef?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('keydown', dinle)
      yigin.splice(yigin.lastIndexOf(ref), 1)
      if (onceki instanceof HTMLElement && onceki.isConnected) onceki.focus({ preventScroll: true })
    }
  }, [acik, ref, ilk])
}
