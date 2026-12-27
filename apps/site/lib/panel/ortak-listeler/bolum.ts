/**
 * Ortak listeler adres bölümü (URN-413 B; şartname OL-2, OL-3): `?bolum=birim` (Katalog › Ölçü birimleri kısa yolu) ve `?bolum=yedek` (Ayar yedeğini yükle) sayfayı
 * ilgili kartın başına indirir. Beyaz liste dışı değer (ya da çift değerde ilk değer beyaz listede değilse) hiçbir şey yapmaz. Saf: DOM yok (kaydırma `bolume-in.tsx`'te).
 */
export const BOLUMLER = ['birim', 'yedek'] as const
export type Bolum = (typeof BOLUMLER)[number]

export function bolumCoz(ham: string | string[] | undefined): Bolum | null {
  const ilk = Array.isArray(ham) ? ham[0] : ham
  return BOLUMLER.find((b) => b === ilk) ?? null
}
