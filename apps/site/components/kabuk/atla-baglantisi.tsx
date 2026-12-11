import { KABUK_ANAHTARLARI, kabukMetni, type KabukMetni } from './metin'

/** Sayfa içeriğinin kimliği: sayfalar `<main id="icerik">` üretir, kabuk ikinci bir `main` üretmez. */
export const ICERIK_KIMLIGI = 'icerik'

/**
 * "İçeriğe atla" bağlantısı (WCAG 2.4.1): odağa gelene dek görünmez, gelince sol üstte belirir. Sunucu bileşeni.
 */
export function AtlaBaglantisi({ metin }: { metin?: KabukMetni }) {
  return (
    <a
      href={`#${ICERIK_KIMLIGI}`}
      className="sr-only rounded-kucuk bg-surface-card font-baslik text-body text-primary-navy focus-visible:not-sr-only focus-visible:fixed focus-visible:left-card focus-visible:top-card focus-visible:z-50 focus-visible:px-card focus-visible:py-grid focus-visible:shadow-overlay"
    >
      {kabukMetni(metin, KABUK_ANAHTARLARI.icerigeAtla)}
    </a>
  )
}
