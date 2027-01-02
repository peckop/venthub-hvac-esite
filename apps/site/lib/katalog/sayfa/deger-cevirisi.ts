import type { Dil } from '@/lib/dil'

/**
 * Canlıda İngilizce sözcük taşıyan teknik değerlerin dile göre gösterimi (URN-339, OPS 23 Aralık).
 * - `discharge_type`: kapalı sözlük (yalnız bilinen değer çizilir; yeni değer satır DÜŞÜRÜR ve bekçi testi kırmızı gösterir: uydurma çeviri yok).
 * - `atex_zone` / `atex_marking`: "Zone", "Category", "Directive" sözcükleri Türkçede Bölge, Kategori, Direktif; işaretleme ("Ex h IIB T3 Gc") aynen kalır.
 */

const ATIS: Readonly<Record<string, { tr: string; en: string }>> = {
  horizontal: { tr: 'Yatay', en: 'Horizontal' },
  radial: { tr: 'Radyal', en: 'Radial' },
}

/** Bekçi testi bu listeyi canlı değerlerle karşılaştırır. */
export const ATIS_DEGERLERI: readonly string[] = Object.keys(ATIS)

/** `discharge_type` değerini dile çevirir; sözlükte olmayan değerde `null` (satır çizilmez). */
export function atisTipi(deger: string, dil: Dil): string | null {
  const d = deger.trim().toLocaleLowerCase('en-US')
  // Sözlük değer etiketi zaten çevrilmişse (Yatay/Radyal/Horizontal) o da geçerli değerdir.
  const e = ATIS[d] ?? Object.values(ATIS).find((x) => x.tr.toLocaleLowerCase('tr') === deger.trim().toLocaleLowerCase('tr') || x.en.toLocaleLowerCase('en-US') === d)
  return e === undefined ? null : dil === 'tr' ? e.tr : e.en
}

const ATEX_SOZCUKLERI: readonly (readonly [RegExp, string])[] = [
  [/\bZone\b/gu, 'Bölge'],
  [/\bzone\b/gu, 'bölge'],
  [/\bCategory\b/gu, 'Kategori'],
  [/\bcategory\b/gu, 'kategori'],
  [/\bDirective\b/gu, 'Direktif'],
  [/\bdirective\b/gu, 'direktif'],
]

/** ATEX bölge/işaret metnindeki İngilizce sözcükleri Türkçeye çevirir; EN'de metin aynen kalır. */
export function atexMetni(deger: string, dil: Dil): string {
  if (dil !== 'tr') return deger
  return ATEX_SOZCUKLERI.reduce((m, [kalip, tr]) => m.replace(kalip, tr), deger)
}

/** `teknikDegerleri` haritasına uygulanır: çevrilemeyen `discharge_type` haritadan düşer. */
export function degerleriCevir(harita: Map<string, string>, dil: Dil): void {
  const atis = harita.get('discharge_type')
  if (atis !== undefined) {
    const c = atisTipi(atis, dil)
    if (c === null) harita.delete('discharge_type')
    else harita.set('discharge_type', c)
  }
  for (const k of ['atex_zone', 'atex_marking']) {
    const v = harita.get(k)
    if (v !== undefined) harita.set(k, atexMetni(v, dil))
  }
}
