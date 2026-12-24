/**
 * KTL-270 · Prototip `teknik-degerler-2026-11-03.json` dosyasında olup canlıda BOŞ üç teknik anahtar: SAF kurallar (ağ yok, dosya yok; testli).
 * Yazıcı `ktl270-prototip-teknik-yaz.mjs`, veri `ktl270-prototip-teknik-manifest.json`. Yalnız BOŞ alana yazılır; dolu alan ezilmez.
 * Yazma/geri alma kararı ve RPC denetimi KTL-238'in kurallarıdır (aynen içe aktarılır).
 * Anahtarlar `katalog_ozellik`te 832c sözlük satırlarıyla vardır: sec_kwh_m2_yil (say1), motor_life_h (say), mounting_height_text (metin).
 * Kaynak: prototip dosyası (Design İçerik föy satırları); kaynak PDF'i bu pakette OKUNMADI, bu yüzden manifestteki "kaynak" alanı bunu açıkça yazar.
 */
import { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari } from './ktl238-kurallar.mjs'

export { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
/** Yazılabilen anahtarlar ve değer türü/sınırı. */
export const ALANLAR = {
  sec_kwh_m2_yil: { tur: 'sayi', min: -60, max: 0 },
  motor_life_h: { tur: 'sayi', min: 1000, max: 100000 },
  mounting_height_text: { tur: 'metin', desen: /^\d+(,\d+)?( \/ \d+(,\d+)?)*$/ },
}
/** Pakete giren değer sayısı (anahtar başına); sayım değişirse paket onayı yenilenir. */
export const BEKLENEN_SAYIM = { sec_kwh_m2_yil: 75, motor_life_h: 18, mounting_height_text: 8 }
export const BEKLENEN_MODEL = 100
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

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
    if (kural.tur === 'sayi') {
      if (typeof t.deger !== 'number' || !Number.isFinite(t.deger)) h.push(`${ad}: sayı olmalı (${JSON.stringify(t.deger)})`)
      else if (t.deger < kural.min || t.deger > kural.max) h.push(`${ad}: ${t.deger} izinli aralık [${kural.min}, ${kural.max}] dışında`)
    } else if (typeof t.deger !== 'string' || !kural.desen.test(t.deger)) h.push(`${ad}: metin biçimi geçersiz (${JSON.stringify(t.deger)})`)
    if (bos(t?.kaynak) || String(t.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (bos(t?.alinti)) h.push(`${ad}: alıntı (prototip ham değeri) yok`)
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
