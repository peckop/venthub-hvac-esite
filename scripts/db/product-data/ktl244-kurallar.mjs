/**
 * KTL-244 · OPS-850: Vortice Lineo, Lineo Quiet ve Vort Quadro Evo canlı `katalog_model.teknik` BOŞ alanlarına değer: SAF kurallar (ağ yok, dosya yok).
 * Yazıcı `ktl244-yaz.mjs`, veri `ktl244-manifest.json`. Yöntem ktl239'un model_teknik bölümüyle aynıdır; fark: alan kümesi (bool dahil).
 * Yalnız BOŞ alana yazılır; dolu alan ezilmez.
 */
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
/** alan → değer türü ('sayi' | 'metin' | 'dogru'). */
export const TEKNIK_ALANLARI = {
  min_delivery_m3h: 'sayi',
  max_pressure_pa: 'sayi',
  max_delivery_ls: 'sayi',
  noise_lpa_3m_db: 'sayi',
  noise_lpa_3m_casing_db: 'sayi',
  weight_kg: 'sayi',
  rpm_max: 'sayi',
  size_a_mm: 'sayi',
  size_b_mm: 'sayi',
  size_c_mm: 'sayi',
  min_voltage_v: 'sayi',
  max_voltage_v: 'sayi',
  frequency_hz: 'sayi',
  ip_rating: 'metin',
  motor_type: 'metin',
  has_timer: 'dogru',
  erp_compliant: 'dogru',
}
export const BEKLENEN_SAYIM = {
  min_delivery_m3h: 5, max_pressure_pa: 2, max_delivery_ls: 6, noise_lpa_3m_db: 20, noise_lpa_3m_casing_db: 6, weight_kg: 34, rpm_max: 23,
  size_a_mm: 17, size_b_mm: 17, size_c_mm: 17, min_voltage_v: 29, max_voltage_v: 29, frequency_hz: 11, ip_rating: 12, motor_type: 11, has_timer: 5, erp_compliant: 6,
}
const SKU = /^VRT-\d{5}$/
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const gorulen = new Set()
  const sayim = {}
  for (const t of m?.model_teknik ?? []) {
    const ad = `${t?.sku}.${t?.alan}`
    if (!SKU.test(t?.sku ?? '')) h.push(`${ad}: sku biçimi geçersiz`)
    const tur = TEKNIK_ALANLARI[t?.alan]
    if (!tur) { h.push(`${ad}: alan bu pakette yazılamaz`); continue }
    if (tur === 'sayi' && (typeof t.deger !== 'number' || !Number.isFinite(t.deger) || t.deger <= 0)) h.push(`${ad}: değer pozitif sayı olmalı`)
    if (tur === 'metin' && (typeof t.deger !== 'string' || t.deger.trim() !== t.deger || !t.deger)) h.push(`${ad}: değer dolu, kırpılmış metin olmalı`)
    if (tur === 'dogru' && t.deger !== true) h.push(`${ad}: yalnız true yazılır (false kaynakta açık değil)`)
    if (t.alan === 'ip_rating' && !/^IP[0-9X][0-9]$/.test(t.deger ?? '')) h.push(`${ad}: IP biçimi geçersiz`)
    if (t.alan === 'frequency_hz' && t.deger !== 50) h.push(`${ad}: yalnız tek değer 50 yazılır`)
    if (t.alan === 'motor_type' && t.deger !== 'AC') h.push(`${ad}: motor tipi bu pakette yalnız AC`)
    if (bos(t.kaynak) || String(t.kaynak).length < 10) h.push(`${ad}: kaynak (belge, sayfa) yazılmamış`)
    if (bos(t.alinti)) h.push(`${ad}: sayfa alıntısı yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[t.alan] = (sayim[t.alan] ?? 0) + 1
  }
  if (!gorulen.size) h.push('paket boş')
  for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) if (sayim[alan] !== n) h.push(`${alan}: ${sayim[alan] ?? 0} satır, beklenen ${n}`)
  return h
}

/** Sayı, bool ya da metin eşitliği: ikisi de sayıya çevrilebiliyorsa sayı olarak, değilse metin olarak. */
export function degerEsit(a, b) {
  if (a === undefined || a === null || b === undefined || b === null) return false
  const na = typeof a === 'number' ? a : typeof a === 'string' && a.trim() !== '' ? Number(a.replace(',', '.')) : NaN
  const nb = typeof b === 'number' ? b : typeof b === 'string' && b.trim() !== '' ? Number(b.replace(',', '.')) : NaN
  if (Number.isFinite(na) && Number.isFinite(nb)) return na === nb
  return String(a) === String(b)
}

const nesne = (t) => (t && typeof t === 'object' && !Array.isArray(t) ? t : {})

/** Canlı teknik ↔ satır. Yalnız BOŞ alana yazılır; dolu farklı değer ezilmez. */
export function teknikKarari(teknik, satir) {
  const t = nesne(teknik)
  const onceki = t[satir.alan]
  if (degerEsit(onceki, satir.deger)) return { durum: 'zaten-yeni', onceki }
  if (!bos(onceki)) return { durum: 'dolu-farkli', onceki }
  return { durum: 'yazilacak', onceki: onceki ?? null, yeniTeknik: { ...t, [satir.alan]: satir.deger } }
}

/** Geri alma: yazılan değer yerindeyse alan çıkarılır (önceden yoktu); değişmişse dokunulmaz. */
export function teknikGeriAl(teknik, satir) {
  const t = nesne(teknik)
  if (!degerEsit(t[satir.alan], satir.deger)) return { durum: 'atla' }
  const { [satir.alan]: _cikan, ...kalan } = t
  return { durum: 'geri', yeniTeknik: kalan }
}

/** Kuru koşu RPC yanıtı denetimi (yalnız güncelleme, yalnız izinli kolon). */
export function rpcDenetle(rapor, adet, { izinli }) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.ekle) h.push(`${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  for (const s of rapor?.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !izinli.includes(k))
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}
