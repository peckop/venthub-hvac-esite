/**
 * OPS-870 sıcaklık paketi (yalnız canlı katalog_model.teknik): Design prototipinin ürün verisinden (katalog-2026-10-04.json urun[sku].t), canlıda boş sıcaklık alanları YALNIZ BOŞ alana yazılır.
 * SAF kurallar (ops873-kurallar kopyası; fark: sıcaklık eksi değer alabilir). Her satır "eski null": alan canlıda BOŞ değilse HİÇBİR ŞEY yazılmaz (beklenmeyen: durdurur).
 * Geri alma kararı ortak modülde (`yedek-denetim-kurallari.mjs`): yazılan değer hâlâ yerindeyse alan çıkarılır; sonradan değişmişse DURUR.
 */
import { bosMu, sayiOku } from './ortak-deger-kurallari.mjs'
import { geriAlmaKarari } from './yedek-denetim-kurallari.mjs'

export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const SKU = /^[A-Z]{3}-[A-Za-z0-9]+$/
export const HEDEFLER = ['canli']
const SICAKLIK = { min_operating_temperature_c: [-60, 20], max_operating_temperature_c: [20, 200], max_ambient_temp_c: [20, 100] }

/**
 * Manifest iç tutarlılığı.
 * @param {any} m
 * @param {{ alanlar: Record<string, string[]>, beklenenSayim: Record<string, number> }} kural hedef → izinli alanlar; "hedef/alan" → beklenen satır sayısı
 * @returns {string[]} ihlaller (boş = geçerli)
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
    if (s?.eski !== null) h.push(`${ad}: bu pakette yalnız boş alana yazılır (eski null olmalı)`)
    if (typeof s?.yeni !== 'number' || !Number.isFinite(s.yeni) || !Number.isInteger(s.yeni)) h.push(`${ad}: yeni değer tam sayı olmalı`)
    else if (SICAKLIK[s.alan] && (s.yeni < SICAKLIK[s.alan][0] || s.yeni > SICAKLIK[s.alan][1])) h.push(`${ad}: ${s.yeni} °C ${s.alan} için makul aralıkta değil (${SICAKLIK[s.alan].join(' … ')})`)
    if (!['birebir', 'cevrim'].includes(s?.dizin)) h.push(`${ad}: dizin sınıfı (birebir | cevrim) yazılmamış; baskıda karşılığı olmayan hücre pakete girmez`)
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

const esit = (onceki, yeni) => sayiOku(onceki) === yeni

/**
 * Karar: 'zaten-yeni' · 'yazilacak' (alan BOŞ) · 'beklenmeyen' (başka bir değer: DURDURUR).
 * @param {unknown} onceki canlıda düz değer
 * @param {{ eski: null, yeni: number }} satir
 */
export function hedefKarari(onceki, satir) {
  if (esit(onceki, satir.yeni)) return { durum: 'zaten-yeni', onceki }
  return bosMu(onceki) ? { durum: 'yazilacak', onceki: onceki ?? null } : { durum: 'beklenmeyen', onceki: onceki ?? null }
}

const nesne = (t) => (t && typeof t === 'object' && !Array.isArray(t) ? t : {})

/** Canlı teknik'e satırı uygular. */
export function canliUygula(teknik, satir) {
  return { ...nesne(teknik), [satir.alan]: satir.yeni }
}

/**
 * Geri alma kararı (ortak kural): canlı = onaylı yeni → alan çıkarılır ('geri'); canlı boş → 'zaten-eski'; üçüncü değer → 'dur'.
 * @returns {{ eylem: 'geri' | 'zaten-eski' } | { eylem: 'dur', neden: string }}
 */
export function geriAlKarari(simdiki, satir) {
  return geriAlmaKarari(simdiki, null, satir.yeni, esit)
}
