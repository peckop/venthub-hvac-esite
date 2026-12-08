/**
 * KTL-129 · Design adres haritası (Venthub New `assets/veri/adres.json`) → model slug haritası.
 *
 * Çıktı `unopim-donustur.mjs --adres` girdisidir: { sku: { slug_tr, slug_en } }.
 * Kural kaynağı: adres-semasi-standard.md §1A (model adresi `/tr/urunler/<slug>-p-<sku>` ↔
 * `/en/products/<slug>-p-<sku>`) ve A1 (yol son `-p-`'den bölünür, sağ taraf SKU, harf duyarsız).
 *
 * ⚠ÖRNEK YAPI: adres.json'un güncel kopyası henüz elimizde değil (OPS Design İçerik'ten alacak). Okuyucu
 * şu biçimi bekler; gerçek dosya gelince yalnız `modelKayitlari` eşlenir, kurallar değişmez:
 *   { "model": [ { "sku": "VRT-1", "tr": "/tr/urunler/kanal-fani-p-vrt-1", "en": "/en/products/duct-fan-p-vrt-1" } ] }
 * ya da { "kayitlar": [ { "tur": "model", "sku": ..., "tr": ..., "en": ... } ] }.
 * Bilinmeyen biçim sessizce boş harita DÖNDÜRMEZ: hata verir (fail-closed).
 */
import { slugDenetle } from './unopim-donustur-kurallar.mjs'

const ONEK = { tr: '/tr/urunler/', en: '/en/products/' }

export function modelKayitlari(veri) {
  if (veri && Array.isArray(veri.model)) return veri.model
  if (veri && Array.isArray(veri.kayitlar)) return veri.kayitlar.filter((k) => k && k.tur === 'model')
  throw new Error('adres haritası biçimi tanınmadı: "model" ya da "kayitlar" dizisi yok')
}

/** Tek yoldan slug çıkarır. Dönüş: { slug } ya da { hata }. */
export function yoldanSlug(yol, dil, sku) {
  if (typeof yol !== 'string' || !yol) return { hata: `${dil} yolu yok` }
  let govde = yol
  if (yol.startsWith('/')) {
    if (!yol.startsWith(ONEK[dil])) return { hata: `${dil} yolu "${yol}" ${ONEK[dil]} ile başlamıyor` }
    govde = yol.slice(ONEK[dil].length)
  }
  const i = govde.lastIndexOf('-p-')
  if (i < 0) return { hata: `${dil} yolunda -p- ayırıcısı yok` }
  const slug = govde.slice(0, i)
  const yolSku = govde.slice(i + 3)
  if (yolSku.toLowerCase() !== String(sku).toLowerCase()) return { hata: `${dil} yolundaki sku "${yolSku}" ≠ "${sku}"` }
  const sorun = slugDenetle(slug, dil)
  if (sorun) return { hata: sorun }
  return { slug }
}

export function adresHaritasi(veri) {
  const harita = {}
  const hatalar = []
  for (const k of modelKayitlari(veri)) {
    const sku = k && k.sku
    if (!sku) { hatalar.push({ sku: null, ayrinti: 'sku yok' }); continue }
    if (harita[sku]) { hatalar.push({ sku, ayrinti: 'sku iki kez' }); continue }
    const tr = yoldanSlug(k.tr, 'tr', sku)
    const en = yoldanSlug(k.en, 'en', sku)
    if (tr.hata || en.hata) {
      for (const h of [tr.hata, en.hata].filter(Boolean)) hatalar.push({ sku, ayrinti: h })
      continue
    }
    harita[sku] = { slug_tr: tr.slug, slug_en: en.slug }
  }
  return { harita, hatalar }
}
