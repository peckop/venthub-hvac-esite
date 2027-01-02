'use strict'
/**
 * KTL-341 — KÖPRÜ KİMLİK KAPISI VE ADRES DONDURMA (saf: ağ yok, docker yok, dosya yok, bağımlılık yok).
 * `unopim-kopru.cjs` UnoPIM ürünlerini yerel önizlemeye yazmadan önce buradan geçirir.
 * Cetvel: `docs/standards/pim-hatti-standard.md` §4 (kimlik `sku`; adres paketten değişmez), §6 koşul 5.
 */

// Kalıp `scripts/db/product-data/veri-paketi-kurallar.mjs` → TABLOLAR.katalog_model.anahtarBicimi ile AYNIDIR
// (orası ESM, burası CommonJS). İkisinin ayrışmadığını `__tests__/kopru-kimlik-kapisi.test.ts` ölçer.
const SKU_BICIMI = /^[A-Z]{3}-[A-Za-z0-9-]+$/

// Köprü satırının taşıyabileceği alanların TAMAMI. Adres alanı bilerek yok: köprü adres taşımaz.
const IZINLI_ALANLAR = Object.freeze(['sku', 'aile', 'ad', 'technical_specs', 'unopim_guncelleme'])

/**
 * Saf: UnoPIM ürün listesi → { gecen, atlanan: [{ sku, sebep }] }. Sıra korunur.
 * Sebep: 'sku-yok' | 'sku-bicimi' | 'sku-yinelenen' (ilk geçen kalır, sonrakiler atlanır).
 */
function kimlikKapisi(urunler) {
  const gecen = []
  const atlanan = []
  const gorulen = new Set()
  for (const u of urunler) {
    const sku = u?.sku
    let sebep = null
    if (sku === undefined || sku === null || String(sku).trim() === '') sebep = 'sku-yok'
    else if (typeof sku !== 'string' || !SKU_BICIMI.test(sku)) sebep = 'sku-bicimi'
    else if (gorulen.has(sku)) sebep = 'sku-yinelenen'
    if (sebep) {
      atlanan.push({ sku: sku ?? null, sebep })
      continue
    }
    gorulen.add(sku)
    gecen.push(u)
  }
  return { gecen, atlanan }
}

/** Saf: köprü satırı izinli alan dışında bir şey (özellikle adres alanı) taşıyorsa FIRLATIR; yoksa satırı döner. */
function satirKapisi(satir) {
  const fazla = Object.keys(satir).filter((k) => !IZINLI_ALANLAR.includes(k))
  if (fazla.length) throw new Error(`kopru satirinda izinsiz alan (${satir.sku}): ${fazla.join(', ')}`)
  return satir
}

module.exports = { SKU_BICIMI, IZINLI_ALANLAR, kimlikKapisi, satirKapisi }
