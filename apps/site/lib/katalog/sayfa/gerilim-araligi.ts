import type { Dil } from '@/lib/dil'
import { sayiYaz } from './model-sayfasi'

/**
 * Gerilim aralığı değeri (KS-14, prototip `Karsilastir.dc.html:85`): `min_voltage_v` ve `max_voltage_v` ikisi de varsa "min–max V" (en çizgisi U+2013),
 * yalnız biri varsa o tek sayı "x V", ikisi de yoksa `null`. Sıfır ve boş değer "yok" sayılır (prototip `a && b ? … : a || b ? …`). Sayı biçimi model
 * sayfasıyla aynıdır (`sayiYaz`: tr-TR / en-GB, en çok 2 ondalık). Karşılaştır tablosu tek kaynak olarak bunu kullanır; model sayfası bu anahtarları
 * tabloda göstermez (prototip `digerOzellikSatirlari` onları ayrı ele alır), yani başka çağıranı yoktur.
 */
export function gerilimAraligi(teknik: unknown, dil: Dil): string | null {
  const alan = (anahtar: string): number | null => {
    if (typeof teknik !== 'object' || teknik === null) return null
    const d = (teknik as Record<string, unknown>)[anahtar]
    const n = typeof d === 'number' ? d : typeof d === 'string' && d.trim() !== '' ? Number(d.replace(',', '.')) : NaN
    return Number.isFinite(n) && n !== 0 ? n : null
  }
  const alt = alan('min_voltage_v')
  const ust = alan('max_voltage_v')
  if (alt !== null && ust !== null) return `${sayiYaz(alt, dil)}\u2013${sayiYaz(ust, dil)} V`
  const tek = alt ?? ust
  return tek === null ? null : `${sayiYaz(tek, dil)} V`
}

/** Prototipin koşulu (`!rs.some(t => t.besleme)`): modellerden birinde `voltage_v` doluysa tabloda "Besleme" satırı vardır ve ayrı aralık satırı çizilmez. */
export function beslemeSatiriVar(teknikler: readonly unknown[]): boolean {
  return teknikler.some((t) => {
    if (typeof t !== 'object' || t === null) return false
    const v = (t as Record<string, unknown>).voltage_v
    return v !== null && v !== undefined && String(v).trim() !== '' && v !== 0
  })
}
