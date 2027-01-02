/**
 * KTL-321 · ktl280'in eğri ve jsonb bölümleri (salt okuma) fark üreticiye taşındı. Seri adı, açıklama ve model kısa açıklaması bölümleri TAŞINMADI:
 * güncel prototipte karşılıkları yok (yalnız yasak katalog-2026-10-04.json), karar OPS'ta (KTL-321 ölçüm notu). Bu dosya `katalog-2026-10-04.json` OKUMAZ.
 * Kaynaklar: veri/icerik/_dizin.json + seri dosyaları (eğri), icerik/aile/*.en.json ve icerik/seri-kaydi-*.json (jsonb); hariç listeleri
 * scripts/db/product-data/ops879/880/881-haric.json. Çekirdek: ktl292-jsonb-kontrol.mjs (ustAileHesapla, seriKaydiHesapla; KTL-292 testli).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { jsonbOzetSatirlari, ozetMetinHesapla, seriKaydiHesapla, ustAileHesapla } from '../db/product-data/ktl292-jsonb-kontrol.mjs'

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

const NIC_NEDEN = 'KTL-300 (OPS-904) tablo noktası sınaması yapılamadı: canlı kademe satırında debi ve basınç boş; eğri yazılmadı. Design düzeltmesi KTL-286 bölüm 10'
const NIC_ADH_NEDEN = 'KTL-300 (OPS-904) uç sınaması tutmadı: tablo noktası eğrinin debi aralığı dışında; eğri yazılmadı. Design düzeltmesi KTL-286 bölüm 10'
const NOTUS_NEDEN = 'KTL-300 (OPS-904) nokta sınaması tutmadı: iki hız, tablo noktası eğriyle %55 ile %134 ayrışıyor; eğri yazılmadı. Design düzeltmesi KTL-286 bölüm 10'
const CMS_NEDEN = 'KTL-300 (OPS-904) sınaması tutmadı (%34 ve %41 ayrışma); kademe satırı eklendi, eğri bağlanmadı. Design düzeltmesi KTL-286 bölüm 10'
const VORTICEL_NEDEN = 'KTL-300 (OPS-904) uç sınaması tutmadı: eğri sıfır basınçla biter, tablo noktası başka; kademe satırı eklendi, eğri bağlanmadı. Design düzeltmesi KTL-286 bölüm 10'
/** Bilinçli bekleyen eğrisiz modeller (OPS 25 Aralık, KTL-321): sonraki koşu bunları yeni bulgu saymaz. Her kayıtta kart ve sebep zorunlu (testle kilitli). */
/** @type {Record<string, {kart: string, neden: string}>} */
export const KABUL_EGRI_EKSIK = {
  'NIC-11935': { kart: 'KTL-300', neden: NIC_NEDEN },
  'NIC-11938': { kart: 'KTL-300', neden: `${NIC_NEDEN}; iki eğride eksi debili noktalar var` },
  'NIC-11962': { kart: 'KTL-300', neden: NIC_NEDEN },
  'NIC-11969': { kart: 'KTL-300', neden: NIC_NEDEN },
  'NIC-11942': { kart: 'KTL-300', neden: NIC_ADH_NEDEN },
  'NIC-11943': { kart: 'KTL-300', neden: NIC_ADH_NEDEN },
  'VRT-11177': { kart: 'KTL-300', neden: NOTUS_NEDEN },
  'VRT-11903': { kart: 'KTL-300', neden: NOTUS_NEDEN },
  'VRT-30141': { kart: 'KTL-300', neden: CMS_NEDEN },
  'VRT-30149': { kart: 'KTL-300', neden: CMS_NEDEN },
  'VRT-41154': { kart: 'KTL-300', neden: VORTICEL_NEDEN },
  'VRT-41459': { kart: 'KTL-300', neden: VORTICEL_NEDEN },
}

/**
 * Saf hesap. modeller: canlı `[{id, sku, durum}]`; kademeliModelId: P-Q eğrisi (`egri_pq`) olan kademe satırının model_id kümesi.
 * @returns {{protoda_var: number, canlida_var: number, eksik: string[], kabul: {sku: string, kart: string, neden: string}[]}}
 *   eksik = yayında, prototipte eğrisi olup canlıda kademe eğrisi olmayan ve kayıtlı sebebi OLMAYAN sku (yeni bulgu); kabul = sebebi kayıtlı olanlar
 */
export function egriFarki({ protoEgri, modeller, kademeliModelId, kabulListesi = KABUL_EGRI_EKSIK }) {
  const r = { protoda_var: 0, canlida_var: 0, eksik: [], kabul: [] }
  for (const m of modeller.filter((x) => x.durum === 'yayinda')) {
    if (!protoEgri.has(m.sku)) continue
    r.protoda_var++
    if (kademeliModelId.has(m.id)) r.canlida_var++
    else if (kabulListesi[m.sku]) r.kabul.push({ sku: m.sku, ...kabulListesi[m.sku] })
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

/** KTL-333: prototip icerik/aile/<dosya>.tr|en.json içindeki `ozet` bölümleri → { seriKodu: {tr:{metin,sinir}, en:{metin,sinir}} }. `_` ve `katalog` önekli dosyalar okunmaz. */
export function protoOzetMetin(protoKlasor) {
  const klasor = join(protoKlasor, 'icerik', 'aile')
  const sonuc = {}
  for (const f of readdirSync(klasor).filter((x) => /\.(tr|en)\.json$/.test(x) && !/^(_|katalog)/.test(x))) {
    const dil = f.endsWith('.tr.json') ? 'tr' : 'en'
    let j
    try { j = json(join(klasor, f)) } catch { continue }
    for (const [seri, o] of Object.entries(j.ozet ?? {})) {
      sonuc[seri] ??= {}
      sonuc[seri][dil] = { metin: o?.metin ?? null, sinir: o?.sinir ?? null }
    }
  }
  return sonuc
}

export function jsonbFarki({ protoKlasor, ustSatir, seriSatir }) {
  const { protoAile, protoSeri } = protoJsonb(protoKlasor, ustSatir.map((x) => x.kod))
  const { haricUst, haricSeri, haricGiris } = haricListeleri()
  return {
    ozet: ozetMetinHesapla({ protoOzet: protoOzetMetin(protoKlasor), canliAile: Object.fromEntries(seriSatir.map((x) => [x.kod, x.seri_kaydi])) }),
    ust: ustAileHesapla({ protoAile, canliUst: Object.fromEntries(ustSatir.map((x) => [x.kod, x.icerik])), haricUst, haricGiris }),
    seri: seriKaydiHesapla({ protoSeri, canliSeri: Object.fromEntries(seriSatir.filter((x) => x.seri_kaydi).map((x) => [x.kod, x.seri_kaydi])), haricSeri }),
  }
}

export function bolumOzetSatirlari({ egri, jsonb }) {
  return [
    `EĞRİ  prototipte eğrisi olan ${egri.protoda_var} yayında model, canlıda eğrili ${egri.canlida_var}, canlıda eğrisi OLMAYAN: sebebi kayıtlı ${egri.kabul.length}, YENİ BULGU ${egri.eksik.length}`,
    ...jsonbOzetSatirlari(jsonb.ust, jsonb.seri, jsonb.ozet),
  ]
}
