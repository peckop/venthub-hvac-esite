#!/usr/bin/env node
/**
 * İÇERİK ↔ UNOPIM ↔ CANLI ÜÇLÜ KONTROL (KTL-189; kural: docs/standards/pim-hatti-standard.md §8). SALT OKUMA: hiçbir yere yazmaz.
 * Çekirdek: `icerik-uclu-kurallar.mjs` (saf, vitest'te bozma testiyle kilitli).
 *
 * DEĞER KAYNAĞI yalnız İçerik klasörüdür: `<klasör>/SHA256.json` ({ "dosyalar": { "<göreli yol>": "<sha256>" } }) ile kilitli
 * `*-veri-*.json` dosyaları ve `veri/seri-veri-dizin-*.json`. Klasör yoksa, özet listesi yoksa ya da bir dosya özetini tutmuyorsa KIRMIZI.
 * Eski özet dosyası (katalog-2026-10-04.json), veritabanı dökümleri ve 2020 baskıları değer kaynağı olamaz.
 *
 * KULLANIM: node [--env-file=<.env>] scripts/icerik-hatti/icerik-uclu-kontrol.mjs [--icerik <klasör>] [--unopim-json <dosya>] [--canli-json <dosya>]
 *             [--cikti <dosya.json>] [--site-ses-sirasi noise_level_db_a,noise_lpa_3m_db]
 *   --icerik        varsayılan: KATALOG_ICERIK_KLASORU ortam değişkeni, yoksa ~/venthub-pdf-ingestor/icerik-kaynak
 *   --unopim-json   `[{sku, values:{common:{...}}}]` dökümü; verilmezse yerel Docker UnoPIM (salt okuma sorgusu)
 *   --canli-json    `[{sku, teknik:{...}}]` dökümü; verilmezse SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY ile salt okuma REST
 *   BOZMA=1         beklenen İçerik değerleri bilerek bozulur; kontrol bunu yakalamıyorsa KIRMIZI (çıkış 1)
 * ÇIKIŞ: 0 tamam · 1 kırmızı (klasör/özet ihlali, değer farkı, site okuma uyumsuzluğu ya da kör bozma testi) · 2 önkoşul (UnoPIM/canlı okunamadı).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { KABUL_EDILEN_FARKLAR } from './icerik-uclu-kabul.mjs'
import { bozmaUygula, icerikDegerleri, klasorKontrol, ozetle, SITE_SES_SIRASI, ucluKarsilastir } from './icerik-uclu-kurallar.mjs'

const arg = (ad, varsayilan) => { const i = process.argv.indexOf(ad); return i >= 0 ? process.argv[i + 1] : varsayilan }
const KLASOR = arg('--icerik', process.env.KATALOG_ICERIK_KLASORU || join(homedir(), 'venthub-pdf-ingestor', 'icerik-kaynak'))
const SITE_SIRASI = arg('--site-ses-sirasi', SITE_SES_SIRASI.join(',')).split(',')
const BOZMA = Boolean(process.env.BOZMA)
const onkosul = (m) => { console.error(`ÖNKOŞUL: ${m}`); process.exit(2) }
const sha = (yol) => createHash('sha256').update(readFileSync(yol)).digest('hex')
const json = (yol) => JSON.parse(readFileSync(yol, 'utf8').replace(/^\uFEFF/, ''))

// 1) İçerik klasörü bütünlüğü
const klasorVar = existsSync(KLASOR)
const ozet = klasorVar && existsSync(join(KLASOR, 'SHA256.json')) ? json(join(KLASOR, 'SHA256.json')).dosyalar ?? null : null
const bulunan = new Map()
if (klasorVar) {
  const tara = (alt) => {
    for (const e of readdirSync(join(KLASOR, alt), { withFileTypes: true })) {
      const rel = alt ? `${alt}/${e.name}` : e.name
      if (e.isDirectory()) tara(rel)
      else if (e.name.endsWith('.json') && e.name !== 'SHA256.json') bulunan.set(rel, sha(join(KLASOR, rel)))
    }
  }
  tara('')
  for (const yol of Object.keys(ozet ?? {})) if (!bulunan.has(yol) && existsSync(join(KLASOR, yol))) bulunan.set(yol, sha(join(KLASOR, yol)))
}
const klasorIhlali = klasorKontrol({ klasorVar, ozet, dosyalar: bulunan })
if (klasorIhlali.length) {
  for (const i of klasorIhlali) console.error(`KIRMIZI: ${i}`)
  console.error(`İçerik klasörü: ${KLASOR}`)
  process.exit(1)
}

// 2) UnoPIM ve canlı (salt okuma)
function unopimOku() {
  const dosya = arg('--unopim-json')
  if (dosya) return json(dosya).map((x) => [x.sku, x.values?.common ?? {}])
  try {
    const sat = execFileSync('docker', ['exec', 'pim-unopim-unopim-pgsql-1', 'psql', '-U', 'unopim', '-d', 'unopim', '-At', '-F', '\t', '-c',
      'select p.sku, p.values::text from products p order by p.sku'], { encoding: 'utf8', maxBuffer: 1 << 29 }).split('\n').filter(Boolean)
    return sat.map((l) => { const [sku, v] = l.split('\t'); return [sku, JSON.parse(v).common ?? {}] })
  } catch (e) { return onkosul(`UnoPIM veritabanına erişilemedi (Docker açık mı? ya da --unopim-json ver): ${String(e.message).slice(0, 160)}`) }
}
async function canliOku() {
  const dosya = arg('--canli-json')
  if (dosya) return json(dosya).map((x) => [x.sku, x.teknik ?? {}])
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL; const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) return onkosul('canlı okuma için SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY (ya da --canli-json) gerekli')
  const kiraci = process.env.KATALOG_KIRACI_ID || 'd3b07384-d113-495f-a558-8c38634e0000'
  const cikti = []
  for (let off = 0; ; off += 1000) {
    const r = await fetch(`${url}/rest/v1/katalog_model?select=sku,teknik&tenant_id=eq.${encodeURIComponent(kiraci)}&order=sku&limit=1000&offset=${off}`, { headers: { apikey: anahtar, Authorization: `Bearer ${anahtar}` } })
    if (!r.ok) return onkosul(`canlı okuma başarısız: ${r.status}`)
    const s = await r.json(); cikti.push(...s.map((x) => [x.sku, x.teknik ?? {}]))
    if (s.length < 1000) break
  }
  return cikti
}
const unopim = new Map(unopimOku())
const canli = new Map(await canliOku())

// 3) İçerik değerleri
const dizinDosyalari = [...bulunan.keys()].filter((y) => /^veri\/seri-veri-dizin-.*\.json$/.test(y) || /^seri-veri-dizin-.*\.json$/.test(y))
const dizin = dizinDosyalari.length ? json(join(KLASOR, dizinDosyalari.sort().at(-1))) : {}
const dizinSku = {}
for (const [ad, x] of Object.entries(dizin)) if (!ad.startsWith('_') && x && typeof x === 'object' && x.veri) Object.assign((dizinSku[x.veri] ??= {}), x.sku ?? {})
const dosyalar = [...bulunan.keys()].filter((y) => /-veri-[^/]*\.json$/.test(y) && !y.includes('/')).map((y) => ({ dosya: y, veri: json(join(KLASOR, y)) }))
const bilinen = new Set([...unopim.keys(), ...canli.keys()])
let { satirlar, atlanan } = icerikDegerleri(dosyalar, dizinSku, bilinen)
const temiz = ozetle(ucluKarsilastir(satirlar, unopim, canli, { siteSesSirasi: SITE_SIRASI, kabul: KABUL_EDILEN_FARKLAR }))
if (BOZMA) satirlar = bozmaUygula(satirlar)
const sonuc = ucluKarsilastir(satirlar, unopim, canli, { siteSesSirasi: SITE_SIRASI, kabul: KABUL_EDILEN_FARKLAR })
const o = ozetle(sonuc)

const cikti = { tarih: new Date().toISOString(), icerikKlasoru: KLASOR, icerikDosya: dosyalar.length, atlanan, ozet: { toplam: o.toplam, kabulEdilen: o.kabul, sayim: o.sayim, kirmizi: o.kirmizi, siteUyumsuz: o.siteUyumsuz }, kirmizi: o.kirmiziSatirlar.slice(0, 500), siteUyumsuz: o.siteUyumsuzSatirlar.slice(0, 500) }
if (arg('--cikti')) writeFileSync(arg('--cikti'), JSON.stringify(cikti, null, 1))
console.log(JSON.stringify({ icerikDosya: dosyalar.length, atlanan: { ...atlanan, dNesnesiYok: atlanan.dNesnesiYok.length }, ozet: cikti.ozet }))

if (BOZMA) {
  const kor = o.kirmizi <= temiz.kirmizi
  if (kor) { console.error('BOZMA TESTİ KÖR: bozulan İçerik değerleri yakalanmadı'); process.exit(1) }
  console.log('bozma testi: bozulan değerler yakalandı')
  process.exit(0)
}
if (o.kirmizi || o.siteUyumsuz) {
  console.error(`KIRMIZI: ${o.kirmizi} değer farkı, ${o.siteUyumsuz} site okuma uyumsuzluğu (ses). Ayrıntı: --cikti ile dosyaya yazılır.`)
  process.exit(1)
}
console.log('YEŞİL: İçerik, UnoPIM ve canlı aynı; site okuma sırası uyumlu')
