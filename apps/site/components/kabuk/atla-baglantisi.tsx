import { KABUK_ANAHTARLARI, kabukMetni, type KabukMetni } from './metin'

/** Sayfa içeriğinin kimliği: sayfalar `<main id="icerik">` üretir, kabuk ikinci bir `main` üretmez. */
export const ICERIK_KIMLIGI = 'icerik'

/**
 * "İçeriğe atla" bağlantısı (WCAG 2.4.1): odağa gelene dek görünmez, gelince sol üstte belirir. Sunucu bileşeni.
 * Konum satır içi `position: absolute` yazılır: taban.css'teki `position: relative !important` kuralı (mobil basma alanı) yalnız satır içi stilinde
 * absolute/fixed/sticky olan öğeyi atlar; `!absolute` sınıfı o kuralı yenemiyordu (#3392 işe yaramadı). Bağlantı akışa girip -1 px kenar
 * boşluğuyla kabuğun altındaki her şeyi 1 px yukarı çekiyordu (kabul ölçümü 23 Aralık, O-2: main y 155,83 ↔ prototip 156,82). Odakta `!fixed`
 * satır içi değeri ezer ve bağlantı sol üstte belirir (canlı sayfada denendi: main y 156,82; odakta fixed, x 16, y 16, 118×40).
 */
export function AtlaBaglantisi({ metin }: { metin?: KabukMetni }) {
  return (
    <a
      href={`#${ICERIK_KIMLIGI}`}
      style={{ position: 'absolute' }}
      className="sr-only rounded-kucuk bg-surface-card font-baslik text-body text-primary-navy focus-visible:not-sr-only focus-visible:!fixed focus-visible:left-card focus-visible:top-card focus-visible:z-50 focus-visible:px-card focus-visible:py-grid focus-visible:shadow-overlay"
    >
      {kabukMetni(metin, KABUK_ANAHTARLARI.icerigeAtla)}
    </a>
  )
}
