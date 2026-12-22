import type { KatalogMarka } from '@/lib/services/katalog/tipler'

/**
 * Belgeler sayfasının marka süzgeci logoları (URN-276, Tasarım #3204 `belgelerGovdesi(dil, { markaLogolari })`): marka adı → logo adresi.
 * Anahtar marka adıdır (kırpılmış), çünkü belge kartlarındaki marka adı da böyle yazılır (Vortice, SEAT, Nicotra Gebhardt, Danfoss).
 * Yalnız https logo (marka sayfasıyla aynı kural); adı ya da logosu boş marka haritaya girmez, süzgeç satırı logosuz çizilir.
 * Okuma hatası yutulmaz: logosuz sayfa 24 saat önbelleğe girerdi; ISR yenilemesi düşerse eski sayfa kalır.
 */
export async function belgeMarkaLogolari(markalar: () => Promise<readonly KatalogMarka[]>): Promise<Record<string, string>> {
  const harita: Record<string, string> = {}
  for (const m of await markalar()) {
    const ad = m.ad.trim()
    const logo = m.logo_yol?.trim() ?? ''
    if (ad !== '' && logo.startsWith('https://')) harita[ad] = logo
  }
  return harita
}
