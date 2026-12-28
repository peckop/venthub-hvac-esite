/**
 * Ölçü ve ad yazımı: tek kaynak (URN-422, vitrin düzen taraması 27 Aralık; OPS emriyle ds/data'ya eklendi).
 *
 * Neden: "95 m³/h · 26,9 dB(A)", "0,25 kW", "200–2.740 m³/h" gibi ölçü ile birim satır sonunda ayrılıyor ve
 * "…LL TP HCS", "…MD", "…ES" gibi model kodu sonu tek başına son satıra düşüyordu. Düzeltme sayfa sayfa değil
 * burada: ölçü metni `olcuBagla`/`olcuYaz`, ad metni `adBagla` (görünümü `AdMetni`) kullanır.
 * Bölünmez boşluk (U+00A0) metin eşleştirmede normal boşluk gibi okunur (testing-library varsayılan düzeltmesi `\s`).
 */
export const NBSP = '\u00a0'

/** Birimler, uzundan kısaya (sıra önemli: "mm" "m"den, "dB(A)" "dB"den önce). */
const BIRIMLER = ['m³/h', 'm³/s', 'dB\\(A\\)', 'kWh', 'kPa', 'rpm', 'm/s', 'L/s', 'l/s', 'dB', 'kW', 'Pa', 'Hz', 'kg', 'mm', 'cm', 'm²', 'm³', '°C', 'W', 'm']
const OLCU_RE = new RegExp(`(\\d)[ \\t]+(?=(?:${BIRIMLER.join('|')})(?![\\p{L}\\d³²]))`, 'gu')

/** Sayıdan hemen sonraki birimi bölünmez boşlukla bağlar: "95 m³/h" → "95\u00a0m³/h". */
export function olcuBagla(metin: string): string {
  return metin ? metin.replace(OLCU_RE, `$1${NBSP}`) : metin
}

/** " · " ayracının ÖNÜNDEKİ boşluğu bağlar: ayraç satır sonunda kalır, satır "·" ile başlamaz. */
export function ayracBagla(metin: string): string {
  return metin ? metin.replace(/ · /g, `${NBSP}· `) : metin
}

/** Tek büyük harf ya da çaplı harf ("A 156", "ØM 4,5", "Ø 100") + değer: harf ile değer ayrı satıra düşmez. */
const HARF_DEGER_RE = /(^|[\s·])(Ø[A-Z]?|[A-Z])[ \t]+(?=\d)/gu
export function harfDegerBagla(metin: string): string {
  return metin ? metin.replace(HARF_DEGER_RE, `$1$2${NBSP}`) : metin
}

/** Ölçüler hücresi ("A 156 · B 174 · C 90 mm"): harf+değer, ayraç ve birim bağı birlikte. */
export function olcuHucresiBagla(metin: string): string {
  return olcuBagla(harfDegerBagla(ayracBagla(metin)))
}

/** Değer + birim tek parça; değer yoksa boş döner ("yoksa yazılmaz"). */
export function olcuYaz(deger: string | number | null | undefined, birim?: string | null): string {
  if (deger === null || deger === undefined || String(deger).trim() === '') return ''
  const v = String(deger)
  return birim ? `${v}${NBSP}${birim}` : v
}

/** Model kodu parçası: en çok 4 karakter; en az iki büyük harf ("ES", "LL", "HCS", "IoT", "kW") ya da harf+rakam ("M2", "12V"). Salt sayı kod sayılmaz. */
function kodParcasi(t: string): boolean {
  if (t.length === 0 || t.length > 4) return false
  if (/^[\d.,/]+$/.test(t)) return false
  if ((t.match(/\p{Lu}/gu) ?? []).length >= 2) return true
  return /\p{L}/u.test(t) && /\d/.test(t)
}

/**
 * Ad sonunu bağlar: son sözcük hiçbir zaman tek başına son satıra düşmez; sondaki kısa kodlar (en çok üç) önceki
 * sözcükle birlikte tek parça kalır. Birim sonu ("0,25 kW") önce `olcuBagla` ile bağlanır. İdempotent.
 */
export function adBagla(ad: string): string {
  if (!ad) return ad
  const parcalar = olcuBagla(ad.replace(/\u00a0/g, ' ')).split(' ') /* önce bağları çöz: ikinci uygulama aynı sonucu verir */
  const n = parcalar.length
  if (n < 2) return parcalar.join(' ')
  let bas = n - 1
  while (bas > 0 && kodParcasi(parcalar[bas] as string) && n - 1 - bas < 3) bas--
  if (bas === n - 1) bas = n - 2
  return parcalar.slice(0, bas).concat(parcalar.slice(bas).join(NBSP)).join(' ')
}
