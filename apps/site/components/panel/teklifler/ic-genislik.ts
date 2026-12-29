import { useCallback, useSyncExternalStore } from 'react'

/**
 * Bir öğenin iç genişliği (`clientWidth`, px) ve değişince yeniden çizim (Teklifler önizleme paneli kararı: prototip `icW`, liste kabının iç genişliği, pencere değil).
 * Öğe henüz bağlanmamışken (`null`), sunucuda ve ölçüm yapılamayan ortamda `0` döner: panel çizilmez (güvenli taraf). `ResizeObserver` yoksa pencere `resize` olayına düşer.
 */
export function useIcGenislik(oge: HTMLElement | null): number {
  const abone = useCallback(
    (f: () => void): (() => void) => {
      window.addEventListener('resize', f)
      if (oge === null || typeof ResizeObserver === 'undefined') return () => window.removeEventListener('resize', f)
      const gozlemci = new ResizeObserver(f)
      gozlemci.observe(oge)
      return () => {
        window.removeEventListener('resize', f)
        gozlemci.disconnect()
      }
    },
    [oge],
  )
  return useSyncExternalStore(
    abone,
    () => oge?.clientWidth ?? 0,
    () => 0,
  )
}
