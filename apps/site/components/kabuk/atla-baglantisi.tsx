import { KABUK_ANAHTARLARI, kabukMetni, type KabukMetni } from './metin'

/** Sayfa içeriğinin kimliği: sayfalar `<main id="icerik">` üretir, kabuk ikinci bir `main` üretmez. */
export const ICERIK_KIMLIGI = 'icerik'

/**
 * "İçeriğe atla" bağlantısı (WCAG 2.4.1): odağa gelene dek görünmez, gelince sol üstte belirir. Sunucu bileşeni.
 * `!absolute`: taban.css'teki `a { position: relative }` kuralı `sr-only`in absolute'unu eziyordu; bağlantı akışa girip -1 px kenar boşluğuyla
 * kabuğun altındaki her şeyi 1 px yukarı çekiyordu (kabul ölçümü 23 Aralık, O-2: main y 155,8 ↔ prototip 156,8).
 */
export function AtlaBaglantisi({ metin }: { metin?: KabukMetni }) {
  return (
    <a
      href={`#${ICERIK_KIMLIGI}`}
      className="sr-only !absolute rounded-kucuk bg-surface-card font-baslik text-body text-primary-navy focus-visible:not-sr-only focus-visible:!fixed focus-visible:left-card focus-visible:top-card focus-visible:z-50 focus-visible:px-card focus-visible:py-grid focus-visible:shadow-overlay"
    >
      {kabukMetni(metin, KABUK_ANAHTARLARI.icerigeAtla)}
    </a>
  )
}
