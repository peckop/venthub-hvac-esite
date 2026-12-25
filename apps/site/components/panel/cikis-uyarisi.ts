'use client'

import { useEffect } from 'react'

import type { VhPencere } from '@/components/ds/shell/vh-global'

/**
 * Panel düzenleme ekranları için ortak "kaydedilmemiş değişiklik" çıkış uyarısı (TSR-260, HL-11). Ekran yalnız `kirli` bilgisini verir;
 * kanca üç şeyi birlikte yönetir:
 *  - `window.__vhDegisti` bayrağı (kabuğun kendi penceresi okuyabilir),
 *  - tarayıcı kapatma/yenileme (`beforeunload`),
 *  - uygulama içi bağlantı tıklaması (menü, kırıntı, liste bağlantısı): onay sorulur, vazgeçilirse sayfada kalınır.
 * Uyarı vermez: yeni sekmede açma (Ctrl/Cmd/Shift/Alt ya da orta tık), `target="_blank"`, indirme, başka kaynağa (origin) giden bağlantı,
 * aynı sayfadaki `#` bağlantısı. KAPSAM DIŞI: tarayıcının geri/ileri düğmesi (geçmiş gezinmesi bu kancayla yakalanmaz).
 */
export function bagliCikisKirliMi(e: MouseEvent, konum: Location): boolean {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false
  const hedef = e.target instanceof Element ? e.target.closest('a[href]') : null
  if (!hedef || hedef.getAttribute('target') === '_blank' || hedef.hasAttribute('download')) return false
  const adres = new URL((hedef as HTMLAnchorElement).href, konum.href)
  if (adres.origin !== konum.origin) return false
  if (adres.pathname === konum.pathname && adres.search === konum.search) return false
  return true
}

export function useCikisUyarisi(kirli: boolean, soru: string): void {
  useEffect(() => {
    const w = window as VhPencere
    w.__vhDegisti = kirli
    return () => {
      w.__vhDegisti = false
    }
  }, [kirli])

  useEffect(() => {
    if (!kirli) return
    const kapat = (e: BeforeUnloadEvent): void => e.preventDefault()
    const tikla = (e: MouseEvent): void => {
      if (!bagliCikisKirliMi(e, window.location)) return
      if (!window.confirm(soru)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', kapat)
    document.addEventListener('click', tikla, true)
    return () => {
      window.removeEventListener('beforeunload', kapat)
      document.removeEventListener('click', tikla, true)
    }
  }, [kirli, soru])
}
