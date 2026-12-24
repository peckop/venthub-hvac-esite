/**
 * KTL-305 (OPS-908) · Prototipte görünüp canlıda BOŞ olan güç, akım ve besleme teknik hücreleri: SAF kurallar (ağ yok, dosya yok; testli).
 * Yazıcı `ktl305-guc-akim-besleme-yaz.mjs`, veri `ktl305-guc-akim-besleme-manifest.json`. Yalnız BOŞ hücreye yazılır; dolu hücre ezilmez.
 * Yazma/geri alma kararı ve RPC denetimi KTL-238'in kurallarıdır (aynen içe aktarılır). UnoPIM'e yazım yok.
 * Kaynak: prototip `assets/veri/icerik/<seri>.json` (D, ekstra); güç değeri D.W (W), akım değeri "Akım (katalog)" satırının prototipte gösterilen sayısı,
 * besleme değeri "Besleme (katalog)" satırı ve JET-A için kaynak katalog başlığı (Industrial Ventilation s.46, "V~50HZ").
 */
import { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari } from './ktl238-kurallar.mjs'

export { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const sayi = (min, max) => ({ tur: 'sayi', min, max })
/** Yazılabilen anahtarlar ve değer sınırı. */
export const ALANLAR = {
  rated_power_w: sayi(1, 100000),
  absorbed_current_a: sayi(0.01, 500),
  voltage_v: sayi(12, 1000),
  frequency_hz: sayi(50, 60),
}
/** Pakete giren değer sayısı (anahtar başına); sayım değişirse paket onayı yenilenir. */
export const BEKLENEN_SAYIM = { rated_power_w: 23, absorbed_current_a: 14, voltage_v: 12, frequency_hz: 23 }
export const BEKLENEN_MODEL = 52
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/** Katalog metnindeki sayılar ("0.35/0.20 · 0.40/0.23", "0.45-0.47", "11,4/6,6") */
export function katalogSayilari(metin) {
  return [...String(metin ?? '').matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')))
}

/** Prototipin gösterdiği akım değeri katalog metnindeki sayılardan biri mi (aralık/kademe içinde)? */
export function akimKatalogta(deger, metin) {
  return katalogSayilari(metin).some((n) => Math.abs(n - deger) < 1e-9)
}

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const gorulen = new Set()
  const sayim = {}
  const modeller = new Set()
  for (const t of m?.model_teknik ?? []) {
    const ad = `${t?.sku}.${t?.alan}`
    const kural = ALANLAR[t?.alan]
    if (!kural) { h.push(`${ad}: bu pakette yazılabilen anahtar değil`); continue }
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(String(t?.sku))) h.push(`${ad}: sku biçimi`)
    if (typeof t.deger !== 'number' || !Number.isFinite(t.deger)) h.push(`${ad}: sayı olmalı (${JSON.stringify(t.deger)})`)
    else if (t.deger < kural.min || t.deger > kural.max) h.push(`${ad}: ${t.deger} izinli aralık [${kural.min}, ${kural.max}] dışında`)
    if (bos(t?.kaynak) || String(t.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (bos(t?.alinti)) h.push(`${ad}: alıntı (prototip ham değeri) yok`)
    if (t?.alan === 'absorbed_current_a' && !akimKatalogta(t.deger, t.katalog_metni)) h.push(`${ad}: ${t.deger} katalog metnindeki sayılar arasında değil (${t.katalog_metni})`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[t.alan] = (sayim[t.alan] ?? 0) + 1
    modeller.add(t.sku)
  }
  for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) if ((sayim[alan] ?? 0) !== n) h.push(`${alan}: ${sayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  if (modeller.size !== BEKLENEN_MODEL) h.push(`model sayısı ${modeller.size}, onaylı ${BEKLENEN_MODEL}`)
  if (!gorulen.size) h.push('paket boş')
  return h
}
