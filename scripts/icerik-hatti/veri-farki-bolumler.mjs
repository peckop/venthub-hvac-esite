/**
 * KTL-321 · ktl280'in eğri ve jsonb bölümleri (salt okuma) fark üreticiye taşındı. Seri adı, açıklama ve model kısa açıklaması bölümleri TAŞINMADI:
 * güncel prototipte karşılıkları yok (yalnız yasak katalog-2026-10-04.json), karar OPS'ta (KTL-321 ölçüm notu). Bu dosya `katalog-2026-10-04.json` OKUMAZ.
 * Kaynaklar: veri/icerik/_dizin.json + seri dosyaları (eğri), icerik/aile/*.en.json ve icerik/seri-kaydi-*.json (jsonb); hariç listeleri
 * scripts/db/product-data/ops879/880/881-haric.json. Çekirdek: ktl292-jsonb-kontrol.mjs (ustAileHesapla, seriKaydiHesapla; KTL-292 testli).
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { jsonbOzetSatirlari, seriKaydiHesapla, ustAileHesapla } from '../db/product-data/ktl292-jsonb-kontrol.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const HARIC = join(BURASI, '..', 'db', 'product-data')
const json = (yol) => JSON.parse(readFileSync(yol, 'utf8').replace(/^\uFEFF/, ''))
const varMi = (e) => (Array.isArray(e) ? e.length > 0 : e != null && typeof e === 'object' && Object.keys(e).length > 0)

/** Prototipte eğrisi olan sku kümesi: `_dizin.json` sku → [seri dosyası, anahtar]; eğri seri dosyasının `egri[anahtar]` alanındadır. */
export function protoEgriSku(protoKlasor) {
  const dizin = json(join(protoKlasor, 'veri', 'icerik', '_dizin.json')).sku
  const dosyalar = new Map()
  const kume = new Set()
  for (const [sku, [dosya, anahtar]] of Object.entries(dizin)) {
    if (!dosyalar.has(dosya)) dosyalar.set(dosya, json(join(protoKlasor, 'veri', 'icerik', `${dosya}.json`)))
    if (varMi(dosyalar.get(dosya)?.egri?.[anahtar])) kume.add(sku)
  }
  return kume
}

/**
 * Saf hesap. modeller: canlı `[{id, sku, durum}]`; kademeliModelId: P-Q eğrisi (`egri_pq`) olan kademe satırının model_id kümesi.
 * @returns {{protoda_var: number, canlida_var: number, eksik: string[]}} eksik = yayında, prototipte eğrisi olup canlıda kademe eğrisi olmayan sku
 */
export function egriFarki({ protoEgri, modeller, kademeliModelId }) {
  const r = { protoda_var: 0, canlida_var: 0, eksik: [] }
  for (const m of modeller.filter((x) => x.durum === 'yayinda')) {
    if (!protoEgri.has(m.sku)) continue
    r.protoda_var++
    if (kademeliModelId.has(m.id)) r.canlida_var++
    else r.eksik.push(m.sku)
  }
  return r
}

/** jsonb karşılaştırması için prototip girdileri: üst aile (aile.en.json) ve tek serili ailelerin seri kaydı. Dosyası olmayan karşılaştırılmaz. */
export function protoJsonb(protoKlasor, ustKodlar) {
  const protoAile = {}
  for (const kod of ustKodlar) { try { protoAile[kod] = json(join(protoKlasor, 'icerik', 'aile', `${kod}.en.json`)) } catch { /* dosya yok */ } }
  const protoSeri = {}
  for (const [kod, , , seriler] of json(join(protoKlasor, 'icerik', 'aile', '_aileler.json'))) {
    if (seriler.length !== 1) continue
    const [f, id] = seriler[0]
    for (const ad of [`seri-kaydi-${id}.json`, `seri-kaydi-${f}.json`, `seri-kaydi-${f.replace(/^vortice-/, '')}.json`, `seri-kaydi-${kod}.json`]) {
      try { protoSeri[f] = Object.values(json(join(protoKlasor, 'icerik', ad)))[0]; break } catch { /* sıradaki ad */ }
    }
  }
  return { protoAile, protoSeri }
}

/** Hariç listeleri (KTL-261/262/260 gerekçeleri); depodaki dondurulmuş dosyalar. */
export function haricListeleri() {
  const oku = (d) => json(join(HARIC, d))
  return {
    haricUst: Object.fromEntries(Object.entries(oku('ops880-haric.json').aile).map(([k, v]) => [k, v.oge])),
    haricSeri: Object.fromEntries(Object.entries(oku('ops879-haric.json').seri).map(([k, v]) => [k, v.oge])),
    haricGiris: oku('ops881-haric.json').giris,
  }
}

export function jsonbFarki({ protoKlasor, ustSatir, seriSatir }) {
  const { protoAile, protoSeri } = protoJsonb(protoKlasor, ustSatir.map((x) => x.kod))
  const { haricUst, haricSeri, haricGiris } = haricListeleri()
  return {
    ust: ustAileHesapla({ protoAile, canliUst: Object.fromEntries(ustSatir.map((x) => [x.kod, x.icerik])), haricUst, haricGiris }),
    seri: seriKaydiHesapla({ protoSeri, canliSeri: Object.fromEntries(seriSatir.filter((x) => x.seri_kaydi).map((x) => [x.kod, x.seri_kaydi])), haricSeri }),
  }
}

export function bolumOzetSatirlari({ egri, jsonb }) {
  return [
    `EĞRİ  prototipte eğrisi olan ${egri.protoda_var} yayında model, canlıda eğrili ${egri.canlida_var}, canlıda eğrisi OLMAYAN ${egri.eksik.length}`,
    ...jsonbOzetSatirlari(jsonb.ust, jsonb.seri),
  ]
}
