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
 * ya da { "kayitlar": [ { "tur": "model", "sku": ..., "tr": ..., "en": ... } ] }
 * ya da gerçek dosyanın biçimi: { "model": { "<SKU>": { "tr": ..., "en": ..., "aile": ..., "durum": ... } } }.
 * Bilinmeyen biçim sessizce boş harita DÖNDÜRMEZ: hata verir (fail-closed).
 */
/**
 * Model adres ayırıcısı: src/utils/modelAdresBicimi.ts MODEL_AYIRICI ile aynı (.mjs TS modülünü içe aktaramaz;
 * INV-YAYINDA-MODEL-6a açık istisnası). Biçim orada değişirse istisna testi burada kırılır.
 */
export const MODEL_DESENI = /-p-([a-z0-9][a-z0-9._-]*)\/?$/i

/** KTL-152: modelin adres soneki (ayırıcı + küçük harf sku); paket üreticisi ve yükleme kapısı bunu buradan alır. */
export const modelSoneki = (sku) => `-p-${String(sku).toLowerCase()}`

export const SLUG_DESEN = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function slugDenetle(slug, dil) {
  if (!SLUG_DESEN.test(slug)) return `${dil} slug "${slug}" desene uymuyor`
  if (slug.length > 70) return `${dil} slug ${slug.length} karakter (en çok 70)`
  // Model slug'ı serbest metindir (adres-semasi A1): ayırıcıyı içerebilir, çözüm son ayırıcıdan bölünür.
  // Ayırıcı yasağı SKU ile aile/kategori slug'ı içindir; burada uygulanırsa 7 gerçek modeli yanlış reddeder (8 Aralık 2026).
  return null
}

const ONEK = { tr: '/tr/urunler/', en: '/en/products/' }

export function modelKayitlari(veri) {
  if (veri && Array.isArray(veri.model)) return veri.model
  if (veri && Array.isArray(veri.kayitlar)) return veri.kayitlar.filter((k) => k && k.tur === 'model')
  // Gerçek Design adres.json (8 Aralık 2026, sha 3c22a69a): `model` sku anahtarlı nesne
  // { "VRT-17160": { tr, en, aile, durum, ... } }. Değerleri nesne olmayan ya da boş harita tanınmaz.
  if (veri && veri.model && typeof veri.model === 'object' && !Array.isArray(veri.model)) {
    const girdiler = Object.entries(veri.model)
    if (girdiler.length && girdiler.every(([, v]) => v && typeof v === 'object' && !Array.isArray(v))) {
      return girdiler.map(([sku, v]) => ({ sku, tr: v.tr, en: v.en }))
    }
  }
  throw new Error('adres haritası biçimi tanınmadı: "model" (dizi ya da sku anahtarlı nesne) ya da "kayitlar" dizisi yok')
}

/** Tek yoldan slug çıkarır. Dönüş: { slug } ya da { hata }. */
export function yoldanSlug(yol, dil, sku) {
  if (typeof yol !== 'string' || !yol) return { hata: `${dil} yolu yok` }
  let govde = yol
  if (yol.startsWith('/')) {
    if (!yol.startsWith(ONEK[dil])) return { hata: `${dil} yolu "${yol}" ${ONEK[dil]} ile başlamıyor` }
    govde = yol.slice(ONEK[dil].length)
  }
  // A1: SON ayırıcıdan bölünür. Slug "-p" ile bitebilir ("punto-m-100-4-p" + ayırıcı → "...-4-p-p-vrt-11641");
  // ilk eşleşmeden bölmek 12 gerçek modeli yanlış reddediyordu (8 Aralık 2026 ölçümü).
  const son = govde.lastIndexOf('-p-')
  const i = son > -1 && MODEL_DESENI.test(govde.slice(son)) ? son : -1
  if (i < 0) return { hata: `${dil} yolunda -p- ayırıcısı yok` }
  const slug = govde.slice(0, i)
  const yolSku = govde.slice(i).replace(MODEL_DESENI, '$1')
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
