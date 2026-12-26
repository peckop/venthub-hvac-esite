/**
 * OPS-873 teknik alan aktarımı (yalnız canlı katalog_model.teknik): Design prototipinin ürün verisinden, canlıda hiç olmayan teknik alanlar YALNIZ BOŞ alana yazılır.
 * SAF kurallar (ops869-kurallar kopyası, UnoPIM kolu çıkarıldı). Her satır "eski null": alan canlıda BOŞ değilse HİÇBİR ŞEY yazılmaz (beklenmeyen: durdurur).
 * Geri alma: yazılan değer hâlâ yerindeyse alan çıkarılır; sonradan değişmişse dokunulmaz.
 */
import { bosMu, sayiOku } from './ortak-deger-kurallari.mjs'

export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const SKU = /^[A-Z]{3}-[A-Za-z0-9]+$/
export const HEDEFLER = ['canli']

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
    if (!((typeof s?.yeni === 'number' && Number.isFinite(s.yeni) && s.yeni > 0) || (typeof s?.yeni === 'string' && s.yeni.trim() === s.yeni && s.yeni.length > 0))) h.push(`${ad}: yeni değer pozitif sayı ya da boş olmayan metin olmalı`)
    if (!['birebir', 'cevrim', 'yok'].includes(s?.dizin)) h.push(`${ad}: dizin sınıfı (birebir | cevrim | yok) yazılmamış`)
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

/**
 * Karar: alan şu an ne? durum: 'zaten-yeni' · 'yazilacak' (eski değerde) · 'beklenmeyen' (ikisi de değil: DURDURUR).
 * @param {unknown} onceki canlıda düz değer, UnoPIM'de ölçü nesnesi
 * @param {{ eski: number | null, yeni: number | null }} satir
 */
const esit = (onceki, yeni) => (typeof yeni === 'number' ? sayiOku(onceki) === yeni : String(onceki ?? '').trim() === yeni)

/**
 * Karar: alan şu an ne? durum: 'zaten-yeni' · 'yazilacak' (alan BOŞ) · 'beklenmeyen' (başka bir değer: DURDURUR). Bu pakette yalnız boş alana yazılır.
 * @param {unknown} onceki canlıda düz değer
 * @param {{ eski: null, yeni: number | string }} satir
 */
export function hedefKarari(onceki, satir) {
  if (esit(onceki, satir.yeni)) return { durum: 'zaten-yeni', onceki }
  return bosMu(onceki) ? { durum: 'yazilacak', onceki: onceki ?? null } : { durum: 'beklenmeyen', onceki: onceki ?? null }
}

const nesne = (t) => (t && typeof t === 'object' && !Array.isArray(t) ? t : {})

/** Canlı teknik'e satırı uygular (yeni null → anahtar çıkar). */
export function canliUygula(teknik, satir) {
  const t = { ...nesne(teknik) }
  if (satir.yeni === null) delete t[satir.alan]
  else t[satir.alan] = satir.yeni
  return t
}

/**
 * Geri alma kararı: yazılan hâl hâlâ yerindeyse eski değere dönülür (canlıda sayı; UnoPIM'de yedekteki ölçü nesnesi); değişmişse dokunulmaz.
 * @returns {{ eylem: 'geri' } | { eylem: 'atla', neden: string }}
 */
export function geriAlKarari(simdiki, satir) {
  const yerinde = esit(simdiki, satir.yeni)
  return yerinde ? { eylem: 'geri' } : { eylem: 'atla', neden: 'değer sonradan değişmiş' }
}
