/**
 * OPS-869 SEAT teknik alanlar (canlı katalog_model.teknik + UnoPIM values.common): SEAT broşürü Kasım 2024'ten (seat-brochure-2024-11.pdf, üreticinin son baskısı) boş/yanlış güç, akım, ağırlık;
 * canlıda boş voltage_v ve voltage_alt_v aynı baskı satırından. Akım, yazılacak/canlıdaki voltage_v ile AYNI gerilimin değeridir. SEA-51253300 akımı boşaltılır.
 * SAF kurallar (ops866-kurallar kopyası). Her satır "eski değer KİLİTLİ": alan yalnız manifestte yazılı ESKİ değerdeyse değiştirilir; `eski: null` satırı alanın BOŞ olmasını ister
 * (yalnız boş alana yazım); `yeni: null` alanı boşaltır (geri almada eski değer döner); başka bir değerdeyse HİÇBİR ŞEY yazılmaz.
 */
import { bosMu, sayiOku } from './ktl236-kurallar.mjs'

/** UnoPIM ölçü şablonları (canlı UnoPIM'deki mevcut şekil): taban değer = (değer + ofset) / bolen. */
const OLCU = {
  weight_kg: { birim: 'KILOGRAM', aile: 'Weight', tabanBirim: 'KILOGRAM', bolen: 1, ofset: 0, sembol: 'kg' },
  max_absorbed_power_w: { birim: 'WATT', aile: 'Power', tabanBirim: 'WATT', bolen: 1, ofset: 0, sembol: 'W' },
  absorbed_current_a: { birim: 'AMPERE', aile: 'Intensity', tabanBirim: 'AMPERE', bolen: 1, ofset: 0, sembol: 'A' },
  voltage_v: { birim: 'VOLT', aile: 'Voltage', tabanBirim: 'VOLT', bolen: 1, ofset: 0, sembol: 'V' },
  voltage_alt_v: { birim: 'VOLT', aile: 'Voltage', tabanBirim: 'VOLT', bolen: 1, ofset: 0, sembol: 'V' },
}
export const UNOPIM_ALANLARI = Object.keys(OLCU)
export function unopimOlcu(alan, deger, donor = null) {
  const o = OLCU[alan]
  if (!o) throw new Error(`bilinmeyen alan: ${alan}`)
  const d = donor && typeof donor === 'object' ? donor : {}
  return { unit: d.unit ?? o.birim, amount: deger.toFixed(4), family: d.family ?? o.aile, base_data: ((deger + o.ofset) / o.bolen).toFixed(6), base_unit: d.base_unit ?? o.tabanBirim, symbol: d.symbol ?? o.sembol }
}

export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const SKU = /^SEA-\d{8}$/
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
    if (s?.eski === null) { if (typeof s?.yeni !== 'number') h.push(`${ad}: boş alan doldurmada yeni değer sayı olmalı`) } else if (typeof s?.eski !== 'number' || !Number.isFinite(s.eski) || s.eski <= 0) h.push(`${ad}: eski değer pozitif sayı ya da null (boş alana yazım) olmalı`)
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
 * @param {{ eski: number | null, yeni: number | null }} satir
 */
export function hedefKarari(onceki, satir) {
  if (satir.eski === null) {
    if (typeof satir.yeni === 'number' && sayiOku(onceki) === satir.yeni) return { durum: 'zaten-yeni', onceki }
    return bosMu(onceki) ? { durum: 'yazilacak', onceki: onceki ?? null } : { durum: 'beklenmeyen', onceki: onceki ?? null }
  }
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
