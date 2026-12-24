#!/usr/bin/env node
/**
 * KTL-278 (OPS-893) · Kalan boşlar paketi manifest üreticisi. SALT OKUMA (canlıda yalnız katalog_model ve katalog_aile okunur; hiçbir şey yazılmaz).
 * Prototip `katalog-2026-10-04.json` `urun[sku].t` ↔ canlı `katalog_model.teknik` BOŞ hücreleri; `aile[kod].sAd/sAdEn` ↔ `katalog_aile.kisa_ad_tr/en` BOŞ hücreleri.
 * Pakete girenler `ktl278-bos-manifest.json`a; girmeyenler (başka adla dolu, 887/891 paketinde, ses, çelişen) `--rapor` dosyasına gerekçesiyle yazılır.
 * Kullanım: node --env-file=<.env> scripts/db/product-data/ktl278-bos-manifest-uret.mjs --kaynak <katalog-2026-10-04.json> --rapor <rapor.json>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dosyaOzeti } from './_kaynak-ozeti.mjs'
import { ALANLAR, ONAYLI_KIRACI, caprazCeliski, degerIhlali, manifestIhlalleri } from './ktl278-bos-kurallar.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const bos = (v) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '')
const argv = process.argv.slice(2)
const arg = (ad) => { const i = argv.indexOf(`--${ad}`); return i >= 0 ? argv[i + 1] : null }
const KAYNAK = arg('kaynak')
const RAPOR = arg('rapor')
if (!KAYNAK || !RAPOR) { console.error('Kullanım: --kaynak <katalog-2026-10-04.json> --rapor <rapor.json>'); process.exit(2) }
const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !anahtar) { console.error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli'); process.exit(2) }
const H = { apikey: anahtar, Authorization: `Bearer ${anahtar}` }

async function oku(tablo, secim, sira) {
  const out = []
  for (let b = 0; ; b += 500) {
    const r = await fetch(`${url}/rest/v1/${tablo}?select=${secim}&tenant_id=eq.${ONAYLI_KIRACI}&order=${sira}`, { headers: { ...H, Range: `${b}-${b + 499}` }, signal: AbortSignal.timeout(60000) })
    if (!r.ok) throw new Error(`${tablo} HTTP ${r.status}`)
    const s = await r.json()
    out.push(...s)
    if (s.length < 500) break
  }
  return out
}

const proto = JSON.parse(readFileSync(KAYNAK, 'utf8'))
const modeller = (await oku('katalog_model', 'sku,durum,teknik', 'sku')).filter((m) => m.durum === 'yayinda')
const aileler = (await oku('katalog_aile', 'kod,durum,kisa_ad_tr,kisa_ad_en', 'kod')).filter((a) => a.durum === 'yayinda')
// 887 (ktl270) ve 891 (ktl275) paketlerindeki hücreler bu pakette DEĞİL (çift yazma olmasın)
const baska = new Map()
for (const dosya of ['ktl270-prototip-teknik-manifest.json', 'ktl275-yangin-manifest.json']) {
  for (const s of JSON.parse(readFileSync(join(BURASI, dosya), 'utf8')).model_teknik) baska.set(`${s.sku}.${s.alan}`, s.deger)
}
const ALIAS = { max_static_pressure_pa: 'max_pressure_pa', rated_power_w: 'max_absorbed_power_w' }
const rapor = { alias: [], baska_paket: [], baska_paket_farkli: [], kararsiz: [], kural_disi: [], dolu_farkli: 0, aile_protoda_yok: [], aile_dolu_farkli: [] }
const yaz = []
const kaynakAd = 'prototip assets/veri/katalog-2026-10-04.json'
for (const m of modeller) {
  const u = proto.urun?.[m.sku]
  if (!u) continue
  const t = m.teknik && typeof m.teknik === 'object' ? m.teknik : {}
  for (const [k, v0] of Object.entries(u.t ?? {})) {
    if (bos(v0)) continue
    if (!bos(t[k])) { if (!(Number(t[k]) === Number(v0) || JSON.stringify(t[k]) === JSON.stringify(v0))) rapor.dolu_farkli++; continue }
    const ad = `${m.sku}.${k}`
    const al = ALIAS[k]
    if (al && !bos(t[al]) && Number(t[al]) === Number(v0)) { rapor.alias.push({ sku: m.sku, alan: k, deger: v0, canli_alan: al }); continue }
    if (baska.has(ad)) { (String(baska.get(ad)) === String(v0) ? rapor.baska_paket : rapor.baska_paket_farkli).push({ sku: m.sku, alan: k, proto: v0, baska: baska.get(ad) }); continue }
    if (k === 'noise_level_db_a') { rapor.kararsiz.push({ sku: m.sku, alan: k, deger: v0, sebep: `ses ölçüm mesafesi/koşulu belirsiz (KTL-235); canlıda noise_lpa_3m_db ${t.noise_lpa_3m_db ?? 'boş'}` }); continue }
    if (!ALANLAR[k]) { rapor.kararsiz.push({ sku: m.sku, alan: k, deger: v0, sebep: 'bu anahtar için dönüşüm kuralı yok' }); continue }
    const v = ALANLAR[k].tur === 'sayi' ? Number(v0) : String(v0)
    const ih = degerIhlali(k, v)
    if (ih) { rapor.kural_disi.push({ sku: m.sku, alan: k, deger: v0, sebep: ih }); continue }
    const c = caprazCeliski(t, k, v)
    if (c) { rapor.kararsiz.push({ sku: m.sku, alan: k, deger: v0, sebep: c }); continue }
    yaz.push({ sku: m.sku, alan: k, deger: v, kural: 'dogrudan', kaynak: `${kaynakAd} urun.${m.sku}.t.${k} (Design ürün kaydı; kaynak PDF'i okunmadı)`, alinti: `t.${k}: ${JSON.stringify(v0)}` })
  }
}
const aile = []
for (const a of aileler) {
  const p = proto.aile?.[a.kod]
  for (const [alan, pa] of [['kisa_ad_tr', 'sAd'], ['kisa_ad_en', 'sAdEn']]) {
    const pv = p?.[pa]
    if (!bos(a[alan])) { if (!bos(pv) && a[alan] !== pv) rapor.aile_dolu_farkli.push({ kod: a.kod, alan, canli: a[alan], proto: pv }); continue }
    if (bos(pv)) { rapor.aile_protoda_yok.push({ kod: a.kod, alan }); continue }
    aile.push({ kod: a.kod, alan, onceki: null, deger: pv.trim(), kaynak: `${kaynakAd} aile.${a.kod}.${pa} (Ürün seri-adı yazımı; kaynak PDF'i okunmadı)`, alinti: `${pa}: ${JSON.stringify(pv)}; canlıda şimdi boş` })
  }
}
yaz.sort((a, b) => a.sku.localeCompare(b.sku) || a.alan.localeCompare(b.alan))
aile.sort((a, b) => a.kod.localeCompare(b.kod) || a.alan.localeCompare(b.alan))
const manifest = {
  paket: 'ktl278-bos',
  kart: 'KTL-278',
  onay: 'OPS-893',
  kiraci: ONAYLI_KIRACI,
  kaynak: 'Venthub New prototip güncel kopya C:/tmp/prototip-icerik-2026-12-24/assets/veri/katalog-2026-10-04.json (urun[sku].t teknik değerler; aile[kod].sAd/sAdEn). Kaynak PDF/kaynak dizini bu pakette OKUNMADI (OPS emri: PDF\'ten veri çekilmez).',
  kaynak_dosyalar: [{ yol: KAYNAK, sha256: dosyaOzeti(KAYNAK) }],
  not: 'Yalnız canlıda BOŞ olan hücreye yazılır; dolu hücre ezilmez. 887 ve 891 paketlerindeki hücreler, başka adla zaten dolu olanlar (max_static_pressure_pa↔max_pressure_pa, rated_power_w↔max_absorbed_power_w), ses (ölçüm mesafesi belirsiz) ve canlı değerle çelişenler pakette değildir; ayrı listededir. Tüm anahtarlar canlı sözlükte vardır. UnoPIM\'e yazım yok.',
  model_teknik: yaz,
  satirlar: aile,
}
const metin = JSON.stringify(manifest, null, 1).replace(/\r?\n/g, '\n') + '\n'
const ihlal = manifestIhlalleri(manifest)
writeFileSync(join(BURASI, 'ktl278-bos-manifest.json'), metin)
writeFileSync(RAPOR, JSON.stringify(rapor, null, 1))
console.log(`model hücre ${yaz.length} (model ${new Set(yaz.map((x) => x.sku)).size}); aile satır ${aile.length} (aile ${new Set(aile.map((x) => x.kod)).size})`)
console.log(`yazılmayan: alias ${rapor.alias.length}, 887/891 aynı ${rapor.baska_paket.length} farklı ${rapor.baska_paket_farkli.length}, kararsız ${rapor.kararsiz.length}, kural dışı ${rapor.kural_disi.length}, dolu-farklı ${rapor.dolu_farkli}; aile: protoda yok ${rapor.aile_protoda_yok.length}, dolu-farklı ${rapor.aile_dolu_farkli.length}`)
console.log(ihlal.length ? `MANIFEST İHLALİ:\n  ${ihlal.join('\n  ')}` : 'manifest ihlalsiz')
