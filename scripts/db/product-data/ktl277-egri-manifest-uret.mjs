#!/usr/bin/env node
/**
 * KTL-277 (OPS-892) manifest üretici: SALT OKUMA (canlıyı yalnız okur, hiçbir şey yazmaz).
 * 882'nin üreticisinin türevi: prototip `veri/icerik/<seri>.json` eğrilerini canlı model tablo değerleri ve UnoPIM dökümüyle kıyaslar (kurallar: ktl277-egri-kurallar.mjs),
 * ÇELİŞMEYENLERİ `ktl277-egri-manifest.json`a, çelişenleri (model, iki değer) `--rapor` dosyasına yazar. Girdi dosyalarının sha256'sı manifestte `kaynak_dosyalar` olarak taşınır (§6.9).
 *
 * Kullanım: node --env-file=<.env> scripts/db/product-data/ktl277-egri-manifest-uret.mjs --veri <veri/icerik dizini> --uno <unopim dökümü.json> --rapor <rapor.json>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dosyaOzeti } from './_kaynak-ozeti.mjs'
import { modelHukmu, tabloDegerleri, unoEgrisi } from './ktl277-egri-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const TABLO_ALANLARI = ['max_delivery_m3h', 'max_static_pressure_pa', 'max_pressure_pa', 'max_total_pressure_pa', 'nominal_delivery_m3h', 'nominal_static_pressure_pa', 'rpm_max']

function arg(ad) {
  const i = process.argv.indexOf(`--${ad}`)
  if (i < 0 || !process.argv[i + 1]) throw new Error(`--${ad} gerekli`)
  return process.argv[i + 1]
}

async function main() {
  const veri = arg('veri')
  const unoYolu = arg('uno')
  const raporYolu = arg('rapor')
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const H = { apikey: anahtar, Authorization: `Bearer ${anahtar}` }
  const hepsi = async (t, s) => {
    const out = []
    for (let f = 0; ; f += 1000) {
      const r = await fetch(`${url}/rest/v1/${t}?select=${s}&tenant_id=eq.${KIRACI}&order=id`, { headers: { ...H, Range: `${f}-${f + 999}` }, signal: AbortSignal.timeout(30000) })
      const j = await r.json()
      if (!r.ok) throw new Error(`${t}: HTTP ${r.status}`)
      out.push(...j)
      if (j.length < 1000) break
    }
    return out
  }
  const modeller = await hepsi('katalog_model', 'id,sku,aile_id,durum,teknik')
  const kademe = await hepsi('katalog_model_kademe', 'model_id,kademe_no,egri_pq')
  const aile = new Map((await hepsi('katalog_aile', 'id,kod')).map((a) => [a.id, a.kod]))
  const kademeli = new Set(kademe.map((k) => k.model_id))
  const dizinYolu = join(veri, '_dizin.json')
  const dizin = JSON.parse(readFileSync(dizinYolu, 'utf8')).sku
  const unoHarita = new Map(JSON.parse(readFileSync(unoYolu, 'utf8')).map((x) => [x.sku, x.values?.common?.pq_curve]))
  const dosya = {}
  const kullanilan = new Set([dizinYolu.replace(/\\/g, '/'), unoYolu.replace(/\\/g, '/')])
  const al = (a) => { kullanilan.add(join(veri, `${a}.json`).replace(/\\/g, '/')); return (dosya[a] ??= JSON.parse(readFileSync(join(veri, `${a}.json`), 'utf8'))) }

  const manifest = { kiraci: KIRACI, kaynak: 'Venthub New prototip güncel kopya (24 Aralık 2026): veri/icerik/<seri>.json egri[<anahtar>]; UnoPIM tam döküm 23 Aralık. Kaynak PDF okunmadı.', kaynak_dosyalar: [], beklenen_satir: 0, modeller: {} }
  const rapor = { yazilacak: [], celisen: [], yapisal: [], notlar: { turetilmis: [], tabloYok: [], basinc_kiyaslanamadi: [], unopim_dogruladi: [] } }
  for (const m of modeller.filter((x) => x.durum === 'yayinda')) {
    if (kademeli.has(m.id)) continue
    const d = dizin[m.sku]
    if (!d) continue
    const e = al(d[0]).egri?.[d[1]]
    const egriler = (Array.isArray(e) ? e : e ? [e] : []).filter((x) => Array.isArray(x.pq) && x.pq.length >= 2)
    if (!egriler.length) continue
    const girdi = egriler.map((x) => ({ tr: x.ad?.tr ?? null, en: x.ad?.en ?? null, pq: x.pq }))
    const uno = unoEgrisi(unoHarita.get(m.sku))
    const h = modelHukmu(girdi, m.teknik, uno)
    const kayit = { sku: m.sku, aile: aile.get(m.aile_id), dosya: d[0], anahtar: d[1] }
    if (h.karar !== 'yaz') { (h.celiski ? rapor.celisen : rapor.yapisal).push({ ...kayit, sebep: h.sebep, celiski: h.celiski, etiketler: girdi.map((g) => g.tr) }); continue }
    if (h.turetilmis) rapor.notlar.turetilmis.push(m.sku)
    if (h.notlar.some((n) => n.startsWith('tabloda ve UnoPIM'))) rapor.notlar.tabloYok.push(m.sku)
    if (h.notlar.some((n) => n.startsWith('basınç kıyaslanamadı'))) rapor.notlar.basinc_kiyaslanamadi.push(m.sku)
    if (h.notlar.some((n) => n.startsWith('UnoPIM'))) rapor.notlar.unopim_dogruladi.push(m.sku)
    const tablo = Object.fromEntries(TABLO_ALANLARI.filter((k) => m.teknik?.[k] !== undefined && m.teknik?.[k] !== null).map((k) => [k, m.teknik[k]]))
    const kademeler = {}
    girdi.forEach((g, i) => { kademeler[String(i + 1)] = { etiket_tr: g.tr, etiket_en: g.en, pq: g.pq } })
    manifest.modeller[m.sku] = { dosya: d[0], anahtar: d[1], tablo, uno: uno ?? null, turetilmis: h.turetilmis, notlar: h.notlar, kademeler }
    manifest.beklenen_satir += girdi.length
    rapor.yazilacak.push({ ...kayit, kademe: girdi.length, turetilmis: h.turetilmis, notlar: h.notlar })
  }
  void tabloDegerleri
  manifest.kaynak_dosyalar = [...kullanilan].sort().map((yol) => ({ yol, sha256: dosyaOzeti(yol) }))
  writeFileSync(join(BURASI, 'ktl277-egri-manifest.json'), JSON.stringify(manifest, null, 1) + '\n')
  writeFileSync(raporYolu, JSON.stringify(rapor, null, 1))
  console.log(`yazılacak model ${rapor.yazilacak.length} (kademe satırı ${manifest.beklenen_satir}; türetilmiş ${rapor.notlar.turetilmis.length}, tablo/UnoPIM yok ${rapor.notlar.tabloYok.length}); çelişen ${rapor.celisen.length}; yapısal ret ${rapor.yapisal.length}; kaynak dosya ${manifest.kaynak_dosyalar.length}`)
}

main().catch((e) => { console.error(e.message); process.exit(1) })
