/**
 * KTL-184: jsonb değerlerini anahtar SIRASINDAN bağımsız derin karşılaştırır.
 * Postgres jsonb nesne anahtarlarını kendi sırasıyla (uzunluk, sonra alfabetik) döndürür; `JSON.stringify` kıyası bu yüzden
 * eşit değerlere yanlış "istenen değerde değil" der (22 Aralık yazımında iki kademe betiğinin son denetimi). Dizi sırası ANLAMLIDIR.
 * undefined ile null eşit sayılmaz; sayılar sayıyla, metin metinle kıyaslanır.
 */
export function jsonbEsit(a, b) {
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => jsonbEsit(x, b[i]))
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && jsonbEsit(a[k], b[k]))
}
