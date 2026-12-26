/**
 * OPS-878 besleme gerilimi paketi (yalnız canlı katalog_model.teknik): DOLU alanı değiştirir (voltage_v), min/max_voltage_v'yi boş alana yazar.
 * ESKİ DEĞER KİLİDİ: her satırda "eski" vardır; canlıdaki değer eski de yeni de değilse hücre "beklenmeyen"dir ve MODELİN TÜMÜ yazılmaz (modelin hücreleri birlikte anlamlıdır:
 * voltage_v kaldırılmadan min/max aralığı sitede görünmez). yeni null = alan KALDIRILIR. Geri alma kararı ortak modülde (yedek-denetim-kurallari.mjs).
 */
import { bosMu, sayiOku } from './ortak-deger-kurallari.mjs'
import { bos, geriAlmaKarari } from './yedek-denetim-kurallari.mjs'

export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const SKU = /^[A-Z]{3}-[A-Za-z0-9-]+$/
export const HEDEFLER = ['canli']
const ARALIK = { voltage_v: [50, 1000], min_voltage_v: [50, 1000], max_voltage_v: [50, 1000] }

/** @param {any} m @param {{ alanlar: Record<string, string[]>, beklenenSayim: Record<string, number> }} kural @returns {string[]} */
export function manifestIhlalleri(m, kural) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const satirlar = m?.satirlar
  if (!Array.isArray(satirlar) || !satirlar.length) return [...h, 'satırlar boş ya da dizi değil']
  const gorulen = new Set()
  const sayim = {}
  const model = {}
  for (const s of satirlar) {
    const ad = `${s?.hedef}/${s?.sku}/${s?.alan}`
    if (!HEDEFLER.includes(s?.hedef)) { h.push(`${ad}: hedef geçersiz`); continue }
    if (!SKU.test(s?.sku ?? '')) h.push(`${ad}: sku biçimi geçersiz`)
    if (!(kural.alanlar[s.hedef] ?? []).includes(s?.alan)) h.push(`${ad}: alan bu pakette ${s.hedef} için yazılamaz`)
    const aralik = ARALIK[s?.alan]
    if (s?.alan === 'voltage_v') {
      if (typeof s.eski !== 'number') h.push(`${ad}: voltage_v için eski değer (canlıda beklenen sayı) yazılmalı`)
      if (s.yeni !== null && typeof s.yeni !== 'number') h.push(`${ad}: yeni değer sayı ya da null (alanı kaldır) olmalı`)
    } else if (s?.eski !== null) h.push(`${ad}: min/max alanına yalnız boş alana yazılır (eski null olmalı)`)
    else if (typeof s.yeni !== 'number') h.push(`${ad}: yeni değer sayı olmalı`)
    for (const v of [s?.eski, s?.yeni]) if (typeof v === 'number' && aralik && (!Number.isInteger(v) || v < aralik[0] || v > aralik[1])) h.push(`${ad}: ${v} V makul aralıkta değil (${aralik.join(' … ')})`)
    if (s?.dizin !== 'birebir') h.push(`${ad}: dizin sınıfı birebir olmalı (baskıda aynen basılı)`)
    if (typeof s?.kaynak !== 'string' || !/dizin: .+ s\.\d+/.test(s.kaynak)) h.push(`${ad}: kaynak (belge, sayfa) yazılmamış`)
    if (typeof s?.alinti !== 'string' || s.alinti.length < 20) h.push(`${ad}: sayfa alıntısı yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    const k = `${s.hedef}/${s.alan}`
    sayim[k] = (sayim[k] ?? 0) + 1
    ;(model[s.sku] ??= {})[s.alan] = s
  }
  for (const [sku, a] of Object.entries(model)) {
    const mn = a.min_voltage_v?.yeni
    const mx = a.max_voltage_v?.yeni
    if ((mn === undefined) !== (mx === undefined)) h.push(`${sku}: min ve max birlikte yazılmalı`)
    if (mn !== undefined && mx !== undefined && !(mn < mx)) h.push(`${sku}: min ${mn} < max ${mx} olmalı`)
    if (mn !== undefined && a.voltage_v && a.voltage_v.yeni !== null) h.push(`${sku}: aralık yazılan modelde voltage_v kaldırılmalı (yoksa sitede aralık görünmez)`)
  }
  for (const [k, n] of Object.entries(kural.beklenenSayim)) if (sayim[k] !== n) h.push(`${k}: ${sayim[k] ?? 0} satır, beklenen ${n}`)
  for (const k of Object.keys(sayim)) if (!(k in kural.beklenenSayim)) h.push(`${k}: beklenmeyen alan`)
  return h
}

const esit = (onceki, deger) => (deger === null ? bos(onceki) : sayiOku(onceki) === deger)

/**
 * Hücre kararı: 'zaten-yeni' · 'yazilacak' (canlı = beklenen eski) · 'beklenmeyen' (üçüncü değer: model yazılmaz).
 * @param {unknown} onceki canlıda düz değer
 * @param {{ eski: number | null, yeni: number | null }} satir
 */
export function hedefKarari(onceki, satir) {
  if (esit(onceki, satir.yeni)) return { durum: 'zaten-yeni', onceki: onceki ?? null }
  if (esit(onceki, satir.eski)) return { durum: 'yazilacak', onceki: onceki ?? null }
  return { durum: 'beklenmeyen', onceki: onceki ?? null }
}

const nesne = (t) => (t && typeof t === 'object' && !Array.isArray(t) ? t : {})

/** Canlı teknik'e satırı uygular: yeni null → alan KALDIRILIR. */
export function canliUygula(teknik, satir) {
  const t = { ...nesne(teknik) }
  if (satir.yeni === null) delete t[satir.alan]
  else t[satir.alan] = satir.yeni
  return t
}

/** Yedeğe dönüş: onceki null → alan kaldırılır. */
export function yedegeDon(teknik, alan, onceki) {
  const t = { ...nesne(teknik) }
  if (onceki === null || onceki === undefined) delete t[alan]
  else t[alan] = onceki
  return t
}

/** Geri alma kararı: canlı = onaylı yeni → 'geri'; canlı = yedekteki eski → 'zaten-eski'; üçüncü değer → 'dur'. */
export function geriAlKarari(simdiki, yedekEski, satir) {
  return geriAlmaKarari(simdiki, yedekEski, satir.yeni, (a, b) => (b === null ? bos(a) : sayiOku(a) === sayiOku(b)))
}

/** Modeli atla/yaz kararı: modelin hücrelerinden biri beklenmeyense model YAZILMAZ. */
export function modelKarari(hucreKararlari) {
  if (hucreKararlari.some((k) => k.durum === 'beklenmeyen')) return 'atla'
  if (hucreKararlari.every((k) => k.durum === 'zaten-yeni')) return 'zaten-yeni'
  return 'yaz'
}
void bosMu
