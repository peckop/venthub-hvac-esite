#!/usr/bin/env node
/**
 * OPS-882 (KTL-264) manifest üretici: SALT OKUMA (canlıyı yalnız okur, hiçbir şey yazmaz).
 * Prototip `veri/icerik/<seri>.json` eğrilerini canlı model tablo değerleri ve UnoPIM dökümüyle kıyaslar (kurallar: ops882-egri-kurallar.mjs),
 * geçenleri `ops882-egri-manifest.json`a, geçmeyenleri sebebiyle `--rapor` dosyasına yazar.
 *
 * Kullanım: node --env-file=<.env> scripts/db/product-data/ops882-egri-manifest-uret.mjs --veri <veri/icerik dizini> --uno <unopim dökümü.json> --rapor <rapor.json>
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { modelHukmu, tabloDegerleri, unoEgrisi } from './ops882-egri-kurallar.mjs'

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
  const dizinHam = readFileSync(join(veri, '_dizin.json'), 'utf8')
  const dizin = JSON.parse(dizinHam).sku
  const unoHam = JSON.parse(readFileSync(unoYolu, 'utf8'))
  const unoHarita = new Map(unoHam.map((x) => [x.sku, x.values?.common?.pq_curve]))
  const haric = JSON.parse(readFileSync(join(BURASI, 'ops882-egri-haric.json'), 'utf8'))
  const dosya = {}
  const al = (a) => (dosya[a] ??= JSON.parse(readFileSync(join(veri, `${a}.json`), 'utf8')))

  const manifest = { kiraci: KIRACI, kaynak: { dizin_sha256: createHash('sha256').update(dizinHam.replace(/\r\n/g, '\n')).digest('hex'), ref: 'Venthub New prototip dışa aktarımı (24 Aralık 2026): veri/icerik' }, beklenen_satir: 0, modeller: {} }
  const rapor = { yazilacak: [], yazilmayan: [], notlar: { basinc_kiyaslanamadi: [], unopim_dogruladi: [], unopim_pq_ayristirilamadi: [] } }
  for (const m of modeller.filter((x) => x.durum === 'yayinda')) {
    if (kademeli.has(m.id)) continue // eğrisi ya da kademe satırı olan model bu işin dışında
    const d = dizin[m.sku]
    if (!d) continue
    if (haric[m.sku]) { rapor.yazilmayan.push({ sku: m.sku, aile: aile.get(m.aile_id), dosya: d[0], anahtar: d[1], sebep: `bağımsız çürütme: ${haric[m.sku]}`, etiketler: [] }); continue }
    const e = al(d[0]).egri?.[d[1]]
    const egriler = (Array.isArray(e) ? e : e ? [e] : []).filter((x) => Array.isArray(x.pq) && x.pq.length >= 2)
    if (!egriler.length) continue
    const girdi = egriler.map((x) => ({ tr: x.ad?.tr ?? null, en: x.ad?.en ?? null, pq: x.pq }))
    const unoHam1 = unoHarita.get(m.sku)
    const uno = unoEgrisi(unoHam1)
    if (unoHam1 && !uno) rapor.notlar.unopim_pq_ayristirilamadi.push(m.sku)
    const h = modelHukmu(girdi, m.teknik, uno)
    const kayit = { sku: m.sku, aile: aile.get(m.aile_id), dosya: d[0], anahtar: d[1] }
    if (h.karar !== 'yaz') { rapor.yazilmayan.push({ ...kayit, sebep: h.sebep, etiketler: girdi.map((g) => g.tr) }); continue }
    if (h.notlar.some((n) => n.startsWith('basınç kıyaslanamadı'))) rapor.notlar.basinc_kiyaslanamadi.push(m.sku)
    if (h.notlar.some((n) => n.startsWith('UnoPIM'))) rapor.notlar.unopim_dogruladi.push(m.sku)
    const tablo = Object.fromEntries(TABLO_ALANLARI.filter((k) => m.teknik?.[k] !== undefined && m.teknik?.[k] !== null).map((k) => [k, m.teknik[k]]))
    const kademeler = {}
    girdi.forEach((g, i) => { kademeler[String(i + 1)] = { etiket_tr: g.tr, etiket_en: g.en, pq: g.pq } })
    manifest.modeller[m.sku] = { dosya: d[0], anahtar: d[1], tablo, uno: uno ?? null, notlar: h.notlar, kademeler }
    manifest.beklenen_satir += girdi.length
    rapor.yazilacak.push({ ...kayit, kademe: girdi.length, notlar: h.notlar })
  }
  void tabloDegerleri
  writeFileSync(join(BURASI, 'ops882-egri-manifest.json'), JSON.stringify(manifest, null, 1) + '\n')
  writeFileSync(raporYolu, JSON.stringify(rapor, null, 1))
  const sebepSay = {}
  for (const y of rapor.yazilmayan) { const k = y.sebep.replace(/\(.*$/, '').trim(); sebepSay[k] = (sebepSay[k] ?? 0) + 1 }
  console.log(`yazılacak model ${rapor.yazilacak.length} (kademe satırı ${manifest.beklenen_satir}); yazılmayan ${rapor.yazilmayan.length}`)
  console.log(`yazılmayan sebep dağılımı: ${JSON.stringify(sebepSay)}`)
  console.log(`notlar: basınç kıyaslanamadı ${rapor.notlar.basinc_kiyaslanamadi.length}, UnoPIM doğruladı ${rapor.notlar.unopim_dogruladi.length}, UnoPIM pq ayrıştırılamadı ${rapor.notlar.unopim_pq_ayristirilamadi.length}`)
}

main().catch((e) => { console.error(e.message); process.exit(1) })
