'use client'

import React from 'react'
import { SectionRail, type SectionRailProps } from '@/components/ds/shell/SectionRail'
import { ustSayfayiYaz } from './geri-kaydi'

/**
 * Sayfa şeridi (SR-12): `SectionRail` + üst sayfa kaydı. Telefonda ‹ geri başlıkta durur (prototip: şeride geri verilmez, çift ‹ olmaz) ve
 * üst sayfaya gider; şerit yalnız bölüm sekmelerini taşır. Masaüstünde şerit geriyi eskisi gibi verir (konum satırı).
 */
export function KabukSerit(p: SectionRailProps) {
  const { geri, mobil = false } = p
  const ad = geri?.ad
  const href = geri?.href
  const onClick = geri?.onClick
  React.useEffect(() => {
    if (!mobil || ad === undefined) return
    ustSayfayiYaz({ ad, ...(href === undefined ? {} : { href }), ...(onClick === undefined ? {} : { onClick }) })
    return () => ustSayfayiYaz(null)
  }, [mobil, ad, href, onClick])
  return <SectionRail {...p} {...(mobil ? { geri: undefined } : {})} />
}
