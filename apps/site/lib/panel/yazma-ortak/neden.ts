/** İşlem nedeni sınırları (denetim satırına gider). Karakter = Unicode kod noktası. */
export const NEDEN_EN_AZ = 3
export const NEDEN_EN_FAZLA = 500

export type NedenSonucu = { ok: true; neden: string | null } | { ok: false; hata: 'zorunlu' | 'gecersiz' }

/** Kontrol karakteri: C0 (satır sonu, sekme dahil), DEL, C1 ve satır/paragraf ayırıcıları. */
function kontrolMu(kod: number): boolean {
  return kod <= 0x1f || (kod >= 0x7f && kod <= 0x9f) || kod === 0x2028 || kod === 0x2029
}

/** Kontrol karakterlerini boşluğa çevirir, boşluk öbeklerini tek boşluğa indirir, kırpar: denetim satırı tek satır olur. */
export function nedenTemizle(ham: string): string {
  let cikti = ''
  for (const harf of ham) {
    cikti += kontrolMu(harf.codePointAt(0) ?? 0) ? ' ' : harf
  }
  return cikti.replace(/\s+/g, ' ').trim()
}

/** Karakter (kod noktası) sayısı; sayaç ve sınır aynı ölçüyü kullanır. */
export function nedenUzunluk(metin: string): number {
  return Array.from(metin).length
}

/** Neden girdisini doğrular. Sonuçtaki `neden` temizlenmiş tek satırdır; zorunlu olmayan ve boş girdi `null` verir. */
export function nedenDogrula(girdi: unknown, { zorunlu }: { zorunlu: boolean }): NedenSonucu {
  if (typeof girdi !== 'string') return { ok: false, hata: 'gecersiz' }
  const neden = nedenTemizle(girdi)
  if (neden === '') return zorunlu ? { ok: false, hata: 'zorunlu' } : { ok: true, neden: null }
  const uzunluk = nedenUzunluk(neden)
  if (uzunluk > NEDEN_EN_FAZLA) return { ok: false, hata: 'gecersiz' }
  if (zorunlu && uzunluk < NEDEN_EN_AZ) return { ok: false, hata: 'gecersiz' }
  return { ok: true, neden }
}
