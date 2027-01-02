'use client'

import { usePathname } from 'next/navigation'
import { useSyncExternalStore, type MouseEvent } from 'react'
import { bantAdresi, bantMetni, type BantAyari } from './bant-menu'
import { katalogKipiniOku, ustSayfayaAbone, ustSayfayiOku } from './geri-kaydi'

const aboneYok = () => () => {}

/** Önceki sayfa bu siteden ve geçmişte mi (doğrudan açılışta `referrer` boştur). */
function gecmiseDonulurMu(): boolean {
  try {
    return window.history.length > 1 && !!document.referrer && new URL(document.referrer).origin === window.location.origin
  } catch {
    return false
  }
}

/**
 * Telefon başlığının ‹ geri oku (TSR-134; DS `ShellBand` `geri`, kural DS `SiteShell` ile aynı): ana sayfa dışındaki her
 * sayfada. Önceki sayfa sitedense ona döner, doğrudan açıldıysa ana sayfaya. Üst sayfa adı (DS `serit.geri`) sayfa
 * içeriğinden gelir, kabukta yoktur; adres de yoldan türetilmez (uydurulmaz).
 *
 * Ad gidilen yeri söyler: ana sayfaya gidiyorsa "Anasayfa"; önceki sayfaya dönüyorsa o sayfanın adı bilinmediğinden `ad`
 * boştur (`ShellBand` yalnız "Geri" yazar). `referrer` yalnız tarayıcıda okunur: sunucu çıktısı "Anasayfa" varsayar.
 */
export function useGeriOku(bant: BantAyari) {
  const yol = usePathname()
  const gecmise = useSyncExternalStore(aboneYok, gecmiseDonulurMu, () => false)
  const ust = useSyncExternalStore(ustSayfayaAbone, ustSayfayiOku, () => null)
  const katalogKipi = useSyncExternalStore(ustSayfayaAbone, katalogKipiniOku, () => false)
  const anasayfa = bantAdresi(bant, 'anasayfa')
  if (!yol || !anasayfa || yol === anasayfa || yol === `${anasayfa}/`) return null
  if (katalogKipi) {
    // URN-398: katalog kipi `serit.geri` taşımaz (prototip bundle.js:51946-51952): ad hep "Anasayfa" (`GU ? GU.ad : M('tx.e_anasayfa')`), tıklama önceki sayfa
    // aynı kaynaktansa geri, değilse ana sayfa. Geçmişe dönüşte bile ad "Anasayfa"dır (aşağıdaki kayıtsız dal adı boş bırakır).
    return {
      ad: bantMetni(bant, 'tx.e_anasayfa'),
      onClick: (e: MouseEvent) => {
        e.preventDefault()
        if (gecmiseDonulurMu()) window.history.back()
        else window.location.assign(anasayfa)
      },
    }
  }
  if (ust !== null) {
    // SR-12: sayfa kendi üst sayfasını bildirdi; ‹ oraya gider (prototip `serit.geri`), geçmişe değil.
    return {
      ad: ust.ad,
      onClick: (e: MouseEvent) => {
        if (ust.onClick !== undefined) {
          ust.onClick(e)
          return
        }
        e.preventDefault()
        window.location.assign(ust.href ?? anasayfa)
      },
    }
  }
  return {
    ad: gecmise ? '' : bantMetni(bant, 'tx.e_anasayfa'),
    onClick: (e: MouseEvent) => {
      e.preventDefault()
      if (gecmiseDonulurMu()) window.history.back()
      else window.location.assign(anasayfa)
    },
  }
}
