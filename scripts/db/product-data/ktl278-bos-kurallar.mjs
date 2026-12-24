/**
 * KTL-278 (OPS-893) · Kalan boşlar paketi: (1) prototip `urun[sku].t` anahtarlarından canlıda BOŞ teknik hücreler (`katalog_model.teknik`),
 * (2) aile kısa adı (`katalog_aile.kisa_ad_tr/en`, prototip `aile[kod].sAd/sAdEn`). SAF kurallar (ağ yok, dosya yok; testli).
 * Yazıcı `ktl278-bos-yaz.mjs`, veri `ktl278-bos-manifest.json`, üretici `ktl278-bos-manifest-uret.mjs`. Yalnız BOŞ hücreye yazılır; dolu hücre ezilmez.
 * Yazma/geri alma kararı ve RPC denetimi KTL-238 ve KTL-271 kurallarıdır (aynen içe aktarılır). 887 (ktl270) ve 891 (ktl275) paketlerindeki hücreler bu pakette YOKTUR.
 * Yazılmayanlar: canlıda başka adla dolu (max_static_pressure_pa↔max_pressure_pa, rated_power_w↔max_absorbed_power_w), ses (ölçüm mesafesi belirsiz, KTL-235),
 * canlı değerlerle çelişen hücreler (çapraz tutarlılık) ve dönüşümü belirsiz 887 artığı: hepsi gerekçeyle ayrı listede, pakette değil.
 */
import { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari } from './ktl238-kurallar.mjs'
import { aileGeriAl, aileKarari } from './ktl271-seri-adi-kurallar.mjs'

export { aileGeriAl, aileKarari, degerEsit, rpcDenetle, teknikGeriAl, teknikKarari }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const sayi = (min, max) => ({ tur: 'sayi', min, max })
const metin = (desen) => ({ tur: 'metin', desen })
/** Yazılabilen anahtarlar, değer türü ve sınırı. Hepsi canlı sözlükte (`katalog_ozellik`) vardır; sözlük satırı eklenmez. */
export const ALANLAR = {
  max_static_pressure_pa: sayi(1, 20000),
  max_delivery_ls: sayi(0.1, 150000),
  frequency_hz: { tur: 'sayi', izin: [50, 60] },
  motor_efficiency_class: metin(/^IE[1-5]$/),
  voltage_v: sayi(100, 1000),
  motor_type: metin(/^(AC|EC|DC)$/),
  max_ambient_temp_c: sayi(20, 200),
  nominal_delivery_m3h: sayi(1, 500000),
  nominal_static_pressure_pa: sayi(1, 20000),
  max_absorbed_power_w: sayi(1, 500000),
  atex_zone: metin(/^Zone [0-2](, Category \d[GD])?(, Directive [\d/A-Z.]+)?$/),
  rpm_max: sayi(100, 20000),
  weight_kg: sayi(0.01, 5000),
  heating_power_w: sayi(1, 500000),
  max_delivery_m3h: sayi(1, 500000),
  min_delivery_m3h: sayi(1, 500000),
  min_static_pressure_pa: sayi(0, 20000),
}
/** Pakete giren değer sayısı (anahtar başına); sayım değişirse paket onayı yenilenir. */
export const BEKLENEN_SAYIM = {
  max_static_pressure_pa: 43, max_delivery_ls: 236, frequency_hz: 44, motor_efficiency_class: 36, voltage_v: 15, motor_type: 12,
  max_ambient_temp_c: 10, nominal_delivery_m3h: 8, nominal_static_pressure_pa: 8, max_absorbed_power_w: 6, atex_zone: 6, rpm_max: 5,
  weight_kg: 4, heating_power_w: 4, max_delivery_m3h: 3, min_delivery_m3h: 3, min_static_pressure_pa: 3,
}
export const BEKLENEN_MODEL = 345
export const AILE_ALANLARI = ['kisa_ad_tr', 'kisa_ad_en']
export const BEKLENEN_AILE_SAYIM = { kisa_ad_tr: 12, kisa_ad_en: 13 }
export const BEKLENEN_AILE = 13
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const num = (x) => (bos(x) ? null : Number(x))

/** Değerin kendi türü ve sınırı. @returns {string|null} ihlal metni */
export function degerIhlali(alan, deger) {
  const k = ALANLAR[alan]
  if (!k) return 'bu pakette yazılabilen anahtar değil'
  if (k.tur === 'sayi') {
    if (typeof deger !== 'number' || !Number.isFinite(deger)) return `sayı olmalı (${JSON.stringify(deger)})`
    if (k.izin) return k.izin.includes(deger) ? null : `izinli değer değil (${k.izin.join('/')}): ${deger}`
    return deger < k.min || deger > k.max ? `${deger} izinli aralık [${k.min}, ${k.max}] dışında` : null
  }
  return typeof deger === 'string' && k.desen.test(deger) ? null : `metin biçimi geçersiz (${JSON.stringify(deger)})`
}

/**
 * Canlı teknik değerlerle çapraz tutarlılık. Çelişki varsa metin döner (hücre yazılmaz); yoksa null.
 * Üretici ve yazıcı aynı işlevi kullanır: canlı durum değişmişse yazım durur.
 */
export function caprazCeliski(t, alan, v) {
  const teknik = t && typeof t === 'object' ? t : {}
  const n = (x) => num(teknik[x])
  if (alan === 'max_delivery_ls' && n('max_delivery_m3h') !== null) {
    const beklenen = v * 3.6
    if (Math.abs(beklenen - n('max_delivery_m3h')) / n('max_delivery_m3h') > 0.02) return `l/s×3,6 = ${beklenen.toFixed(0)} m³/h, canlı max_delivery_m3h ${n('max_delivery_m3h')}`
  }
  if (alan === 'max_static_pressure_pa' && n('max_pressure_pa') !== null && Math.abs(n('max_pressure_pa') - v) > 0.5) return `canlı max_pressure_pa ${n('max_pressure_pa')}`
  if (alan === 'voltage_v') {
    if (n('min_voltage_v') !== null && n('max_voltage_v') !== null && (v < n('min_voltage_v') || v > n('max_voltage_v'))) return `canlı gerilim aralığı ${n('min_voltage_v')}-${n('max_voltage_v')}`
    if (teknik.phase === '3' && v < 380) return 'canlı faz 3 ama gerilim 380 altı'
  }
  if (alan === 'max_absorbed_power_w' && n('rated_power_w') !== null && v < n('rated_power_w')) return `canlı anma gücü ${n('rated_power_w')}`
  if (alan === 'nominal_delivery_m3h' && n('max_delivery_m3h') !== null && v > n('max_delivery_m3h') * 1.001) return `canlı max debi ${n('max_delivery_m3h')}`
  if (alan === 'nominal_static_pressure_pa') {
    const mx = n('max_static_pressure_pa') ?? n('max_pressure_pa')
    if (mx !== null && v > mx * 1.001) return 'nominal basınç canlı en yüksek basınçtan büyük'
  }
  if (alan === 'min_delivery_m3h' && n('max_delivery_m3h') !== null && v > n('max_delivery_m3h')) return `canlı max debi ${n('max_delivery_m3h')}`
  if (alan === 'min_static_pressure_pa' && n('max_static_pressure_pa') !== null && v > n('max_static_pressure_pa')) return 'canlı en yüksek basınçtan büyük'
  return null
}

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  if (Array.isArray(m?.ozellik_sozluk) && m.ozellik_sozluk.length) h.push('bu pakette sözlük satırı olmamalı (tüm anahtarlar sözlükte vardır)')
  const gorulen = new Set()
  const sayim = {}
  const modeller = new Set()
  for (const t of m?.model_teknik ?? []) {
    const ad = `${t?.sku}.${t?.alan}`
    const ih = degerIhlali(t?.alan, t?.deger)
    if (ih) h.push(`${ad}: ${ih}`)
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(String(t?.sku))) h.push(`${ad}: sku biçimi`)
    if (bos(t?.kaynak) || String(t.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (bos(t?.alinti)) h.push(`${ad}: alıntı (prototip ham değeri) yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[t?.alan] = (sayim[t?.alan] ?? 0) + 1
    modeller.add(t?.sku)
  }
  for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) if ((sayim[alan] ?? 0) !== n) h.push(`${alan}: ${sayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  if (modeller.size !== BEKLENEN_MODEL) h.push(`model sayısı ${modeller.size}, onaylı ${BEKLENEN_MODEL}`)
  if (!gorulen.size) h.push('model paketi boş')
  const aileGorulen = new Set()
  const aileSayim = {}
  const aileler = new Set()
  for (const s of m?.satirlar ?? []) {
    const ad = `${s?.kod}.${s?.alan}`
    if (!AILE_ALANLARI.includes(s?.alan)) { h.push(`${ad}: aile için yalnız ${AILE_ALANLARI.join(', ')} yazılır`); continue }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(s?.kod))) h.push(`${ad}: aile kodu biçimi`)
    if (s.onceki !== null) h.push(`${ad}: onceki null olmalı (yalnız boş hücreye yazılır)`)
    if (typeof s.deger !== 'string' || bos(s.deger) || s.deger !== s.deger.trim() || s.deger.length > 40) h.push(`${ad}: değer geçersiz (${JSON.stringify(s.deger)})`)
    if (bos(s.kaynak) || String(s.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (bos(s.alinti)) h.push(`${ad}: alıntı yok`)
    if (aileGorulen.has(ad)) h.push(`${ad}: iki kez`)
    aileGorulen.add(ad)
    aileSayim[s.alan] = (aileSayim[s.alan] ?? 0) + 1
    aileler.add(s.kod)
  }
  for (const [alan, n] of Object.entries(BEKLENEN_AILE_SAYIM)) if ((aileSayim[alan] ?? 0) !== n) h.push(`${alan}: ${aileSayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  if (aileler.size !== BEKLENEN_AILE) h.push(`aile sayısı ${aileler.size}, onaylı ${BEKLENEN_AILE}`)
  return h
}
