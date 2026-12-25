import { useSyncExternalStore } from 'react'

/**
 * Dar ekran (< 768 px) bilgisi, liste kalıbının tek yeri (TSR-277): çekirdek (kart görünümü, kısa sayfalama) ve sayfa kalıbı (24 px başlık)
 * AYNI ölçüyü okur. Sunucuda `false` döner; tarayıcıda gerçek genişliğe geçer (useSyncExternalStore hidrasyon uyuşmazlığı vermez).
 */
const abone = (f: () => void): (() => void) => {
  window.addEventListener('resize', f)
  return () => window.removeEventListener('resize', f)
}
const oku = (): boolean => window.innerWidth < 768
const sunucu = (): boolean => false

export function useDarEkran(): boolean {
  return useSyncExternalStore(abone, oku, sunucu)
}
