'use client'

import { usePathname } from 'next/navigation'
import type { MouseEvent } from 'react'
import { bantAdresi, bantMetni, type BantAyari } from './bant-menu'

/** Önceki sayfa bu siteden mi (doğrudan açılışta `referrer` boştur). */
function sitedenMi(): boolean {
  try {
    return !!document.referrer && new URL(document.referrer).origin === window.location.origin
  } catch {
    return false
  }
}

/**
 * Telefon başlığının ‹ geri oku (TSR-134; DS `ShellBand` `geri`, kural DS `SiteShell` ile aynı): ana sayfa dışındaki her
 * sayfada. Önceki sayfa sitedense ona döner, doğrudan açıldıysa ana sayfaya. Üst sayfa adı (DS `serit.geri`) sayfa
 * içeriğinden gelir, kabukta yoktur; adres de yoldan türetilmez (uydurulmaz).
 */
export function useGeriOku(bant: BantAyari) {
  const yol = usePathname()
  const anasayfa = bantAdresi(bant, 'anasayfa')
  if (!yol || !anasayfa || yol === anasayfa || yol === `${anasayfa}/`) return null
  return {
    ad: bantMetni(bant, 'tx.e_anasayfa'),
    onClick: (e: MouseEvent) => {
      e.preventDefault()
      if (sitedenMi() && window.history.length > 1) window.history.back()
      else window.location.assign(anasayfa)
    },
  }
}
