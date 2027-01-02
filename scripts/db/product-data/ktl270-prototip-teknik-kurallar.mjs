/**
 * KTL-270 (OPS-887) · Prototip `teknik-degerler-2026-11-03.json` dosyasında olup canlıda BOŞ teknik hücreler: SAF kurallar (ağ yok, dosya yok; testli).
 * Yazıcı `ktl270-prototip-teknik-yaz.mjs`, veri `ktl270-prototip-teknik-manifest.json`. Yalnız BOŞ hücreye yazılır; dolu hücre ezilmez.
 * Yazma/geri alma kararı ve RPC denetimi KTL-238'in kurallarıdır (aynen içe aktarılır).
 * Kaynak: prototip dosyası (Design İçerik föy satırları); kaynak PDF'i bu pakette OKUNMADI, manifestteki "kaynak" alanı bunu açıkça yazar.
 * `noise_lwa_db` anahtarı `katalog_ozellik` sözlüğünde yoktur: manifestin `ozellik_sozluk` satırı yazım sırasında önce eklenir (diğer anahtarlar sözlükte vardır).
 */
import { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari } from './hucre-kurallari.mjs'

export { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const sayi = (min, max) => ({ tur: 'sayi', min, max })
const metin = (desen) => ({ tur: 'metin', desen })
/** Yazılabilen anahtarlar ve değer türü/sınırı (OPS-887 dönüşüm kuralları manifestte `donusum_kurallari` olarak yazılıdır). */
export const ALANLAR = {
  sec_kwh_m2_yil: sayi(-60, 0),
  motor_life_h: sayi(1000, 100000),
  mounting_height_text: metin(/^\d+(,\d+)?( \/ \d+(,\d+)?)*$/),
  noise_lwa_db: sayi(10, 140),
  phase: metin(/^[13]$/),
  ip_rating: metin(/^IP[0-9X]{2}$/),
  insulation_class: metin(/^Class [BFH]$/),
  electrical_protection_class: metin(/^Class (I|II|III)$/),
  weight_kg: sayi(0.01, 5000),
  blade_diameter_mm: sayi(100, 3000),
  diameter_mm: sayi(50, 2000),
  absorbed_current_a: sayi(0.01, 500),
  thermal_efficiency_pct: sayi(20, 100),
  // OPS düzeltmesi: tek sayı gerilim ("3 V", "200 V") kopmuş ifadeydi; alt sınır 12 V. Pakette voltage_v değeri yok (BEKLENEN_SAYIM 0), kural ileriye dönük bekçidir.
  voltage_v: sayi(12, 1000),
  voltage_alt_v: sayi(100, 1000),
  min_voltage_v: sayi(100, 1000),
  max_voltage_v: sayi(100, 1000),
  frequency_hz: sayi(50, 60),
  max_operating_temperature_c: sayi(20, 1000),
  min_operating_temperature_c: sayi(-80, 60),
  max_delivery_m3h: sayi(100, 500000),
  filter_classes: metin(/^[GMF][1-9]$/),
  atex_marking: metin(/^II \d[GD](\/[GD])? h /),
  rpm_max: sayi(100, 20000),
  motor_poles: sayi(2, 12),
  size_a_mm: sayi(1, 10000),
  size_b_mm: sayi(1, 10000),
  size_c_mm: sayi(1, 10000),
  size_d_mm: sayi(1, 10000),
}
/** Pakete giren değer sayısı (anahtar başına); sayım değişirse paket onayı yenilenir. */
export const BEKLENEN_SAYIM = {
  sec_kwh_m2_yil: 75, motor_life_h: 18, mounting_height_text: 8, noise_lwa_db: 127, phase: 181, ip_rating: 12, insulation_class: 1,
  electrical_protection_class: 71, weight_kg: 18, blade_diameter_mm: 64, diameter_mm: 4, absorbed_current_a: 1, thermal_efficiency_pct: 4,
  voltage_v: 0, voltage_alt_v: 40, min_voltage_v: 67, max_voltage_v: 67, frequency_hz: 19, max_operating_temperature_c: 235,
  min_operating_temperature_c: 49, max_delivery_m3h: 2, filter_classes: 26, atex_marking: 9, rpm_max: 1, motor_poles: 1,
  size_a_mm: 107, size_b_mm: 100, size_c_mm: 107, size_d_mm: 61,
}
export const BEKLENEN_MODEL = 665
/** Sözlüğe eklenecek anahtar (bu pakette tek): satır alanları ve değerleri sabittir. */
export const SOZLUK_ALANLARI = ['anahtar', 'etiket_tr', 'etiket_en', 'grup', 'birim', 'sira', 'bicim', 'durum', 'kaynak']
export const SOZLUK_BEKLENEN = { anahtar: 'noise_lwa_db', etiket_tr: 'Ses gücü LwA', etiket_en: 'Sound power LwA', grup: 'performans', birim: 'dB(A)', bicim: 'say1', durum: 'yayinda', kaynak: 'design-ozellik-sozlugu' }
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
  h.push(...sozlukIhlalleri(m))
  return h
}

/** Sözlük satırı: yalnız noise_lwa_db, alanları sabit; sıra pozitif tam sayı. */
export function sozlukIhlalleri(m) {
  const h = []
  const s = m?.ozellik_sozluk
  if (!Array.isArray(s) || s.length !== 1) return [`ozellik_sozluk tek satır olmalı (${Array.isArray(s) ? s.length : 'yok'})`]
  const r = s[0]
  if (Object.keys(r).sort().join() !== [...SOZLUK_ALANLARI].sort().join()) h.push(`ozellik_sozluk alanları ${SOZLUK_ALANLARI.join(',')} olmalı`)
  for (const [k, v] of Object.entries(SOZLUK_BEKLENEN)) if (r[k] !== v) h.push(`ozellik_sozluk.${k} "${r[k]}", beklenen "${v}"`)
  if (!Number.isInteger(r.sira) || r.sira <= 0) h.push('ozellik_sozluk.sira pozitif tam sayı olmalı')
  return h
}
