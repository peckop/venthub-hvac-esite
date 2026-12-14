'use client'

import React from 'react'

/**
 * Açılan pencerede odak yönetimi (Panel kullanmayan pencereler için): açılınca odak pencereye (ya da `ilk` seçicisine),
 * Tab / Shift+Tab pencerede döner (`tuzak`), Esc kapatır, kapanınca odak açan öğeye döner.
 * Üst üste pencerede yalnız odağı içeren ya da belgedeki son `dialog` tuşu işler.
 */
const ODAKLANIR = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

export function useOdakTuzagi(ref: React.RefObject<HTMLElement | null>, acik: boolean, onKapat: (() => void) | undefined, { tuzak = true, ilk }: { tuzak?: boolean; ilk?: string } = {}) {
  const tus = React.useEffectEvent((e: KeyboardEvent) => {
    const kap = ref.current
    if (!kap || e.defaultPrevented) return
    const etkin = document.activeElement
    const pencereler = document.querySelectorAll('[role="dialog"]')
    const sahip = kap.contains(etkin) || pencereler[pencereler.length - 1] === kap
    if (!sahip) return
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
    const kap = ref.current
    const hedef = (ilk ? kap?.querySelector<HTMLElement>(ilk) : null) ?? kap
    hedef?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('keydown', dinle)
      if (onceki instanceof HTMLElement && onceki.isConnected) onceki.focus({ preventScroll: true })
    }
  }, [acik, ref, ilk])
}
