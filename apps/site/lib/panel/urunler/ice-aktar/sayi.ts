/**
 * Hücre okuyucuları (IA-7, F9). Saf. Küçültmede `toLocaleLowerCase('en-US')` kullanılır; Türkçe `İ` önce `i`ye çevrilir
 * (en-US küçültmesi `İ`yi `i` + birleştirici nokta yapar), `I` zaten `i` olur: "HAYIR", "DAHİL", "Hariç" doğru okunur.
 */
import type { KdvKipi, ParaBirimi } from './tipler'

export const kucukYaz = (metin: string): string => metin.trim().replace(/İ/g, 'i').toLocaleLowerCase('en-US').replace(/\u0307/g, '')

/** Ad eşleme anahtarı (seri, tür): küçük harf, aksan ve noktasız ı katlanır ("KANAL FANI" = "Kanal Fanı"). */
export const eslemeAnahtari = (metin: string): string => kucukYaz(metin).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i')

export type Okuma<T> = { readonly tur: 'bos' } | { readonly tur: 'hata' } | { readonly tur: 'deger'; readonly deger: T }
const BOS: Okuma<never> = { tur: 'bos' }
const HATA: Okuma<never> = { tur: 'hata' }
const deger = <T>(d: T): Okuma<T> => ({ tur: 'deger', deger: d })

/**
 * Türkçe yazımlı sayı: nokta binlik, virgül ondalıktır. Baştaki ve sondaki harf/simge (birim, ₺) atılır; ortada boşluk binlik sayılır.
 *  "1.250" = 1250 (F9), "1.250,00" = 1250, "1,5" = 1.5, "12.5" = 12.5 (üç haneli olmayan tek nokta ondalık), "0.250" = 0.25,
 *  "1,250.50" = 1250.5 (son ayraç ondalıktır). Okunamayan ("12-15", "abc", "1.2.3") `null`.
 */
export function sayiOku(ham: string): number | null {
  const sade = ham.replace(/\s+/g, '').replace(/^[^\d.,+-]+/, '').replace(/[^\d.,]+$/, '')
  const m = /^([+-]?)(\d[\d.,]*)$/.exec(sade)
  const isaret = m?.[1]
  const govde = m?.[2]
  if (isaret === undefined || govde === undefined) return null
  const nokta = govde.split('.').length - 1
  const virgul = govde.split(',').length - 1
  let temiz: string
  if (nokta > 0 && virgul > 0) {
    const ondalik = govde.lastIndexOf('.') > govde.lastIndexOf(',') ? '.' : ','
    const binlik = ondalik === '.' ? ',' : '.'
    if (govde.split(ondalik).length - 1 !== 1) return null
    temiz = govde.split(binlik).join('').replace(ondalik, '.')
  } else if (virgul > 0) {
    // tek virgül ondalık; birden çok virgül binliktir ("1,250,000")
    temiz = virgul === 1 ? govde.replace(',', '.') : govde.split(',').join('')
  } else if (nokta > 0) {
    const binlikGibi = /^[1-9]\d{0,2}(\.\d{3})+$/.test(govde)
    if (binlikGibi) temiz = govde.split('.').join('')
    else if (nokta === 1) temiz = govde
    else return null
  } else temiz = govde
  const n = Number(`${isaret}${temiz}`)
  return Number.isFinite(n) ? n : null
}

/** Boş = para birimi verilmemiş (çağıran TRY varsayar). */
export function paraOku(ham: string): Okuma<ParaBirimi> {
  const s = kucukYaz(ham)
  if (s === '') return BOS
  if (/^(tl|try|₺)$/.test(s)) return deger('TRY')
  if (/^(usd|\$|dolar)$/.test(s)) return deger('USD')
  if (/^(eur|€|euro|avro)$/.test(s)) return deger('EUR')
  return HATA
}

/** Boş = hariç varsayılır (çağıran). EN karşılıklar (incl/excl) mesaj metniyle tutarlı olsun diye kabul edilir. */
export function kdvOku(ham: string): Okuma<KdvKipi> {
  const s = kucukYaz(ham)
  if (s === '') return BOS
  if (/^(dahil|incl\.?|including|included)$/.test(s)) return deger('dahil')
  if (/^(hari[cç]|excl\.?|excluding|excluded)$/.test(s)) return deger('haric')
  return HATA
}

/** Boş = görünür (çağıran). `true` görünür, `false` gizli. */
export function sitedeOku(ham: string): Okuma<boolean> {
  const s = kucukYaz(ham)
  if (s === '') return BOS
  if (/^(evet|e|1|true|yes|görünür|gorunur)$/.test(s)) return deger(true)
  if (/^(hayır|hayir|h|0|false|no|gizli)$/.test(s)) return deger(false)
  return HATA
}
