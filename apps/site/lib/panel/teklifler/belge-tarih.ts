/**
 * Yeni teklif belge ekranı: tarih yardımcıları (STS-169; prototip `tG`/`tK` GG.AA.YYYY ↔ ISO ve geçerlilik çipleri 7·15·30). SAF; saat dilimi sapması yok:
 * hesap UTC gün sayısıyla yapılır (yerel saat girmez). "Bugün" ekranın DIŞINDAN gelir (sunucu İstanbul tarihi verir): ekran kendi saatini okumaz, hidrasyon uyuşmazlığı olmaz.
 */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/

function parcala(iso: string): { y: number; a: number; g: number } | null {
  const m = ISO.exec(iso)
  if (m === null) return null
  const y = Number(m[1])
  const a = Number(m[2])
  const g = Number(m[3])
  const t = new Date(Date.UTC(y, a - 1, g))
  return t.getUTCFullYear() === y && t.getUTCMonth() === a - 1 && t.getUTCDate() === g ? { y, a, g } : null
}

/** "31.12.2026" ya da "31/12/2026" → "2026-12-31"; geçersiz (olmayan gün dahil) `null`. */
export function tarihCoz(yazi: string): string | null {
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(yazi.trim())
  if (m === null) return null
  const iso = `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`
  return parcala(iso) === null ? null : iso
}

/** "2026-12-31" → "31.12.2026"; geçersizse boş. */
export function tarihGoster(iso: string): string {
  const p = parcala(iso)
  return p === null ? '' : `${String(p.g).padStart(2, '0')}.${String(p.a).padStart(2, '0')}.${p.y}`
}

const gunSayisi = (p: { y: number; a: number; g: number }): number => Math.round(Date.UTC(p.y, p.a - 1, p.g) / 86_400_000)

/** `bas`tan `bit`e takvim günü farkı (bit − bas); biri geçersizse `null`. */
export function gunFarki(bas: string, bit: string): number | null {
  const x = parcala(bas)
  const y = parcala(bit)
  return x === null || y === null ? null : gunSayisi(y) - gunSayisi(x)
}

/** `iso` + n gün (ISO); geçersizse `null`. */
export function gunEkle(iso: string, n: number): string | null {
  const p = parcala(iso)
  if (p === null || !Number.isInteger(n)) return null
  const t = new Date(Date.UTC(p.y, p.a - 1, p.g + n))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}

export const GECERLILIK_CIPLERI = [7, 15, 30] as const
