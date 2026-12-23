import type { Dil } from '@/lib/dil'

/** `model-sayfasi.ts` `sayiYaz` ile aynı biçim (tr-TR / en-GB, en çok 2 ondalık); döngüsel içe aktarım olmasın diye burada yinelenir. */
const sayiYaz = (n: number, dil: Dil): string => new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 2 }).format(n)

/**
 * Gerilim aralığı değeri (KS-14, prototip `Karsilastir.dc.html:85`): `min_voltage_v` ve `max_voltage_v` ikisi de varsa "min–max V" (en çizgisi U+2013),
 * yalnız biri varsa o tek sayı "x V", ikisi de yoksa `null`. Sıfır ve boş değer "yok" sayılır (prototip `a && b ? … : a || b ? …`). Sayı biçimi model
 * sayfasıyla aynıdır (`sayiYaz`: tr-TR / en-GB, en çok 2 ondalık).
 *
 * TEK KAYNAK: `teknikDegerleri` (model-sayfasi.ts) `voltage_v` boşken bu değeri `voltage_v` yerine koyar; "Besleme" satırı (model sayfası, seri tablosu ve
 * Karşılaştır aynı fonksiyonu kullanır) böylece "220–240 V" ya da "220–240 V · 50 Hz" yazar. Karşılaştır'da bir modelde `voltage_v`, ötekinde yalnız
 * min/max varsa aralık kaybolmaz: o hücre aralığı gösterir (OPS 23 Aralık).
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
