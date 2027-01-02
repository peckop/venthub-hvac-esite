/**
 * KTL-247 (OPS-861 boşaltma) — Vort Quadro Evo modellerinde (ktl240-kurallar kopyası, VRT sku) DOLU alanın düzeltilmesi: SAF kurallar (ağ yok, dosya yok).
 * İki hedef: canlı `katalog_model.teknik` (düz sayı) ve UnoPIM `values.common` (ölçü nesnesi). Her satır "eski değer KİLİTLİ"dir:
 * alan yalnız manifestte yazılı ESKİ değerdeyse değiştirilir (ya da `yeni: null` ise çıkarılır); başka bir değerdeyse HİÇBİR ŞEY yazılmaz.
 * Yazıcı `ktl240-motor.mjs`, ince çağıranlar `ktl240-yaz.mjs` ve `ktl242-yaz.mjs`, veri `ktl240-manifest.json` ve `ktl242-manifest.json`.
 */
import { bosMu, sayiOku, unopimOlcu } from './ktl236-kurallar.mjs'

export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const SKU = /^VRT-\d{5}$/
export const HEDEFLER = ['canli', 'unopim']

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
    if (typeof s?.eski !== 'number' || !Number.isFinite(s.eski) || s.eski <= 0) h.push(`${ad}: eski değer pozitif sayı olmalı (kilit)`)
    if (s?.yeni !== null && (typeof s?.yeni !== 'number' || !Number.isFinite(s.yeni) || s.yeni <= 0)) h.push(`${ad}: yeni değer pozitif sayı ya da null (boşalt) olmalı`)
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
 * @param {{ eski: number, yeni: number | null }} satir
 */
export function hedefKarari(onceki, satir) {
  if (satir.yeni === null) {
    if (bosMu(onceki)) return { durum: 'zaten-yeni', onceki: onceki ?? null }
  } else if (sayiOku(onceki) === satir.yeni) return { durum: 'zaten-yeni', onceki }
  if (!bosMu(onceki) && sayiOku(onceki) === satir.eski) return { durum: 'yazilacak', onceki }
  return { durum: 'beklenmeyen', onceki: onceki ?? null }
}

const nesne = (t) => (t && typeof t === 'object' && !Array.isArray(t) ? t : {})

/** Canlı teknik'e satırı uygular (yeni null → anahtar çıkar). */
export function canliUygula(teknik, satir) {
  const t = { ...nesne(teknik) }
  if (satir.yeni === null) delete t[satir.alan]
  else t[satir.alan] = satir.yeni
  return t
}

/** UnoPIM values.common'a satırı uygular; yeni değer `unopimOlcu` ile (donor şekli kopyalanır). */
export function unopimUygula(common, satir, donor = null) {
  const c = { ...nesne(common) }
  if (satir.yeni === null) delete c[satir.alan]
  else c[satir.alan] = unopimOlcu(satir.alan, satir.yeni, donor)
  return c
}

/**
 * Geri alma kararı: yazılan hâl hâlâ yerindeyse eski değere dönülür (canlıda sayı; UnoPIM'de yedekteki ölçü nesnesi); değişmişse dokunulmaz.
 * @returns {{ eylem: 'geri' } | { eylem: 'atla', neden: string }}
 */
export function geriAlKarari(simdiki, satir) {
  const yerinde = satir.yeni === null ? bosMu(simdiki) : sayiOku(simdiki) === satir.yeni
  return yerinde ? { eylem: 'geri' } : { eylem: 'atla', neden: 'değer sonradan değişmiş' }
}
