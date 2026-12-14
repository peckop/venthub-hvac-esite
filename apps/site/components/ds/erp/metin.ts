/**
 * Sözlük okuma (arşivdeki `M` yardımcısı, tek yer). Sözlük yoksa ya da boşsa (yüklenirken) `yedek` (varsayılan boş) döner;
 * sözlük doluyken eksik anahtar ⟦anahtar⟧ çizilir. `yedek` yalnız simgedir (×, +): adsız düğme kalmasın.
 */
export type Metin = Record<string, string | null>

export type Sozluk = (anahtar: string, degerler?: Record<string, string | number> | null, yedek?: string) => string

export function sozluk(metin: Metin | undefined): Sozluk {
  return (anahtar, degerler, yedek = '') => {
    let s = metin?.[anahtar]
    if (s == null) return metin && Object.keys(metin).length ? '⟦' + anahtar + '⟧' : yedek
    if (degerler) for (const [ad, deger] of Object.entries(degerler)) s = s.split('{' + ad + '}').join(String(deger))
    return s
  }
}
