/**
 * Teklif iste B yolu model önerisi (TK-14, prototip `_kart/katalog.js` `oneri(debi, basinc, n = 3)`): girilen debiye yakın, basıncı yeten
 * modeller, en sessizi önde. SAF: yükleme yok; aday listesi `/api/urun-bulucu` yanıtından gelir (`KokUrunu`: en yüksek debi, en yüksek basınç, ses).
 *
 * Kural (prototiple birebir):
 *  · debi > 0 değilse öneri yok;
 *  · model debisi, girilen debiden en çok %15 sapar (|d − q| ≤ 0,15 q); debisi olmayan model elenir;
 *  · basınç girildiyse (> 0) modelin en yüksek basıncı ≥ girilen olmalı; basıncı bilinmeyen model elenir;
 *  · sıralama: sesi bilinen önde ve artan; sesi bilinmeyenler sonda, kendi aralarında girilen debiye yakınlığa göre.
 * Ses sınırı seçimi ("çok sessiz olmalı") prototipte öneriyi süzmez; bu da süzmez.
 */

export interface OneriAdayi {
  sku: string
  ad: string
  seri?: string
  href?: string
  gorsel?: string
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  /** En yüksek debi (m³/h). */
  debi?: number
  /** En yüksek basınç (Pa), fan eğrisinin en yüksek basınç noktası. */
  basinc?: number
  /** Ses basıncı (dB(A)). */
  ses?: number
}

export const ONERI_DEBI_SAPMASI = 0.15
export const ONERI_SAYISI = 3

/** Kullanıcı girdisi ("1.500", "1500,5") → sayı; boş ya da geçersizse 0. Binlik noktası TR yazımında ondalık değildir: tek nokta 3 haneli sonlanıyorsa binliktir. */
export function oneriSayisi(ham: string): number {
  const s = ham.trim().replace(/\s/g, '')
  if (s === '') return 0
  const binlik = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)
  const norm = binlik ? s.replace(/\./g, '').replace(',', '.') : s.replace(',', '.')
  const n = Number(norm)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function modelOnerileri(adaylar: readonly OneriAdayi[], debiHam: string, basincHam: string, n: number = ONERI_SAYISI): OneriAdayi[] {
  const q = oneriSayisi(debiHam)
  if (!(q > 0)) return []
  const p = oneriSayisi(basincHam)
  const uyan = adaylar.filter((m) => {
    if (typeof m.debi !== 'number' || Math.abs(m.debi - q) > q * ONERI_DEBI_SAPMASI) return false
    if (p > 0 && !(typeof m.basinc === 'number' && m.basinc >= p)) return false
    return true
  })
  const fark = (m: OneriAdayi): number => Math.abs((m.debi ?? 0) - q)
  uyan.sort((a, b) => {
    const as = a.ses ?? null
    const bs = b.ses ?? null
    if (as === null && bs === null) return fark(a) - fark(b)
    if (as === null) return 1
    if (bs === null) return -1
    return as - bs || fark(a) - fark(b)
  })
  return uyan.slice(0, n)
}
