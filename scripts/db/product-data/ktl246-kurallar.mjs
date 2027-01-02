/**
 * KTL-246 (OPS-857): Lineo 200/250/315 (VRT-17180, 17181, 17182) ölçü (A, B, C) ve ağırlık düzeltmesi + UnoPIM koruma sınıfı (IP): SAF kurallar (ağ yok, dosya yok).
 * `ktl240-kurallar.mjs` ile aynı yöntem ("eski değer KİLİTLİ": alan yalnız manifestteki eski değerdeyse değişir), yalnız VRT sku'ları, ölçü alanları (mm) ve
 * metin alanı (`ip_rating`, yalnız UnoPIM) için genişletilmiştir. Motor `ktl246-motor.mjs` (ktl240-motor.mjs'in bu kurallara bağlı kopyası), çağıran `ktl246-yaz.mjs`.
 * İki hedef: canlı `katalog_model.teknik` (düz sayı) ve UnoPIM `values.common` (ölçü nesnesi; IP düz metin).
 */
import { bosMu, sayiOku, unopimOlcu as unopimOlcuEski } from './ktl236-kurallar.mjs'

export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const SKU = /^VRT-\d{5}$/
export const HEDEFLER = ['canli', 'unopim']
export const METIN_ALANLARI = ['ip_rating']

/** UnoPIM ölçü alanları: ağırlık ve üç ölçü (mm). base_data = değer / bolen. */
const OLCU = {
  size_a_mm: { birim: 'MILLIMETER', aile: 'Length', tabanBirim: 'METER', bolen: 1000, sembol: 'mm' },
  size_b_mm: { birim: 'MILLIMETER', aile: 'Length', tabanBirim: 'METER', bolen: 1000, sembol: 'mm' },
  size_c_mm: { birim: 'MILLIMETER', aile: 'Length', tabanBirim: 'METER', bolen: 1000, sembol: 'mm' },
}
const sabit = (n, h) => n.toFixed(h)

export function unopimOlcu(alan, deger, donor = null) {
  const o = OLCU[alan]
  if (!o) return unopimOlcuEski(alan, deger, donor)
  const d = donor && typeof donor === 'object' ? donor : {}
  return { unit: d.unit ?? o.birim, amount: sabit(deger, 4), family: d.family ?? o.aile, base_data: sabit(deger / o.bolen, 6), base_unit: d.base_unit ?? o.tabanBirim, symbol: d.symbol ?? o.sembol }
}

const metinMi = (alan) => METIN_ALANLARI.includes(alan)
const oku = (alan, v) => (metinMi(alan) ? (typeof v === 'string' && v.trim() ? v.trim() : null) : sayiOku(v))

/**
 * Manifest iç tutarlılığı.
 * @param {any} m
 * @param {{ alanlar: Record<string, string[]>, beklenenSayim: Record<string, number> }} kural
 * @returns {string[]}
 */
export function manifestIhlalleri(m, kural) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const satirlar = m?.satirlar
  if (!Array.isArray(satirlar) || !satirlar.length) return [...h, 'satırlar boş ya da dizi değil']
  const gorulen = new Set()
  const sayim = {}
  for (const s of satirlar) {
    const ad = `${s?.hedef}/${s?.sku}/${s?.alan}`
    if (!HEDEFLER.includes(s?.hedef)) { h.push(`${ad}: hedef geçersiz`); continue }
    if (!SKU.test(s?.sku ?? '')) h.push(`${ad}: sku biçimi geçersiz`)
    if (!(kural.alanlar[s.hedef] ?? []).includes(s?.alan)) h.push(`${ad}: alan bu pakette ${s.hedef} için yazılamaz`)
    if (metinMi(s?.alan)) {
      if (typeof s?.eski !== 'string' || !s.eski.trim()) h.push(`${ad}: eski değer metin olmalı (kilit)`)
      if (typeof s?.yeni !== 'string' || !s.yeni.trim()) h.push(`${ad}: yeni değer metin olmalı`)
    } else {
      if (typeof s?.eski !== 'number' || !Number.isFinite(s.eski) || s.eski <= 0) h.push(`${ad}: eski değer pozitif sayı olmalı (kilit)`)
      if (typeof s?.yeni !== 'number' || !Number.isFinite(s.yeni) || s.yeni <= 0) h.push(`${ad}: yeni değer pozitif sayı olmalı`)
    }
    if (s?.yeni === s?.eski) h.push(`${ad}: yeni değer eskiyle aynı`)
    if (typeof s?.kaynak !== 'string' || s.kaynak.length < 10) h.push(`${ad}: kaynak (belge, sayfa) yazılmamış`)
    if (typeof s?.alinti !== 'string' || !s.alinti.trim()) h.push(`${ad}: sayfa alıntısı yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    const k = `${s.hedef}/${s.alan}`
    sayim[k] = (sayim[k] ?? 0) + 1
  }
  for (const [k, n] of Object.entries(kural.beklenenSayim)) if (sayim[k] !== n) h.push(`${k}: ${sayim[k] ?? 0} satır, beklenen ${n}`)
  for (const k of Object.keys(sayim)) if (!(k in kural.beklenenSayim)) h.push(`${k}: beklenmeyen alan`)
  return h
}

/** Karar: 'zaten-yeni' · 'yazilacak' (eski değerde) · 'beklenmeyen' (DURDURUR). */
export function hedefKarari(onceki, satir) {
  const simdi = oku(satir.alan, onceki)
  if (simdi !== null && simdi === satir.yeni) return { durum: 'zaten-yeni', onceki }
  if (simdi !== null && simdi === satir.eski) return { durum: 'yazilacak', onceki }
  return { durum: 'beklenmeyen', onceki: onceki ?? null }
}

const nesne = (t) => (t && typeof t === 'object' && !Array.isArray(t) ? t : {})

export function canliUygula(teknik, satir) {
  return { ...nesne(teknik), [satir.alan]: satir.yeni }
}

export function unopimUygula(common, satir, donor = null) {
  const c = { ...nesne(common) }
  c[satir.alan] = metinMi(satir.alan) ? satir.yeni : unopimOlcu(satir.alan, satir.yeni, donor)
  return c
}

export function geriAlKarari(simdiki, satir) {
  return oku(satir.alan, simdiki) === satir.yeni ? { eylem: 'geri' } : { eylem: 'atla', neden: 'değer sonradan değişmiş' }
}

export { bosMu }
