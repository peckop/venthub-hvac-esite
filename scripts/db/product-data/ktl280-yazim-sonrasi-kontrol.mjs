#!/usr/bin/env node
/**
 * KTL-280 · Yazım sonrası kontrol: prototipte DOLU olup canlıda hâlâ BOŞ kalan teknik değer, eğri, seri adı ve açıklama (KTL-276 sayımının genişletilmişi).
 * SALT OKUR: canlıda yalnız katalog_model, katalog_aile, katalog_model_kademe okunur (200'lük sayfa, sayfalar arası bekleme, tek koşu); hiçbir şey yazılmaz.
 * 887 (ktl270), 891 (ktl275), 892 (ktl277), 893 (ktl278) yazıldıktan sonra koşulur. Çıktı iki gruptur:
 *   - GEREKÇESİZ BOŞ: prototipte dolu, canlıda boş, hiçbir listede gerekçesi yok (asıl kalan iş);
 *   - GEREKÇELİ: önceki listelerde sebebi yazılı (başka adla dolu, ses, canlı değerle çelişen, eğri çelişen/yapısal, 887 artığı sayısı);
 *   - ALARM: paketlerde olup canlıda yazılmamış hücre/eğri/ad (yazım eksik ya da geri alınmış).
 * Kullanım: node --env-file=<.env> scripts/db/product-data/ktl280-yazim-sonrasi-kontrol.mjs --prototip <assets klasörü> --rapor <rapor.json> [--egri-rapor <ktl277 rapor.json>] [--artik-csv <887 artığı csv>]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dosyaOzeti } from './_kaynak-ozeti.mjs'
import { ALANLAR, ONAYLI_KIRACI, caprazCeliski } from './ktl278-bos-kurallar.mjs'
import { jsonbOzetSatirlari, seriKaydiHesapla, ustAileHesapla } from './ktl292-jsonb-kontrol.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const bos = (v) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0)
const ALIAS = { max_static_pressure_pa: 'max_pressure_pa', rated_power_w: 'max_absorbed_power_w' }
const esit = (a, b) => JSON.stringify(a) === JSON.stringify(b) || (!bos(a) && !bos(b) && Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Number(a) === Number(b))

/**
 * Saf hesap. girdi: { protoUrun, protoAile, egriVarSku:Set, canli:{modeller,aileler,kademeli:Set(model_id)}, paketler:{teknik:Set('sku.alan'),
 *   egriSku:Set, aile:Set('kod.alan')}, egriGerekce:Set(sku), artikSayisi }
 */
export function kontrolHesapla({ protoUrun, protoAile, egriVarSku, egriC = new Map(), canli, paketler, egriGerekce = new Set(), artikSayisi = null }) {
  const r = {
    teknik: { gerekcesiz: [], alias: [], ses: [], celisen: [], dolu_farkli: 0, alarm: [], artik_887: artikSayisi },
    egri: { protoda_var: 0, canlida_var: 0, gerekcesiz: [], gerekceli: [], alarm: [], sematik_c: { pq3: [], hiz: [], diger: [] } },
    seri_adi: { gerekcesiz: [], alarm: [], dolu_farkli: [] },
    aciklama: { model: { gerekcesiz: [], dolu_farkli: 0 }, aile: { gerekcesiz: [], dolu_farkli: 0 } },
  }
  const yayinda = canli.modeller.filter((m) => m.durum === 'yayinda')
  for (const m of yayinda) {
    const u = protoUrun?.[m.sku]
    if (!u) continue
    const t = m.teknik && typeof m.teknik === 'object' ? m.teknik : {}
    for (const [k, v0] of Object.entries(u.t ?? {})) {
      if (bos(v0)) continue
      const ad = `${m.sku}.${k}`
      if (!bos(t[k])) { if (!esit(t[k], v0)) r.teknik.dolu_farkli++; continue }
      if (paketler.teknik.has(ad)) { r.teknik.alarm.push({ sku: m.sku, alan: k, proto: v0, sebep: 'paketlerde var ama canlıda yazılmamış' }); continue }
      const al = ALIAS[k]
      if (al && !bos(t[al]) && esit(t[al], v0)) { r.teknik.alias.push({ sku: m.sku, alan: k, proto: v0, canli_alan: al }); continue }
      if (k === 'noise_level_db_a') { r.teknik.ses.push({ sku: m.sku, alan: k, proto: v0 }); continue }
      if (ALANLAR[k]) {
        const v = ALANLAR[k].tur === 'sayi' ? Number(v0) : String(v0)
        const c = caprazCeliski(t, k, v)
        if (c) { r.teknik.celisen.push({ sku: m.sku, alan: k, proto: v0, sebep: c }); continue }
      }
      r.teknik.gerekcesiz.push({ sku: m.sku, alan: k, proto: v0 })
    }
    // paketlerdeki hücre (prototip t dışı kaynak olabilir) canlıda yoksa alarm
    for (const ad of paketler.teknik) {
      if (!ad.startsWith(`${m.sku}.`)) continue
      const alan = ad.slice(m.sku.length + 1)
      if (bos(t[alan]) && !r.teknik.alarm.some((x) => x.sku === m.sku && x.alan === alan)) r.teknik.alarm.push({ sku: m.sku, alan, sebep: 'paketlerde var ama canlıda yazılmamış' })
    }
    // eğri
    if (egriVarSku.has(m.sku)) {
      r.egri.protoda_var++
      if (canli.kademeli.has(m.id)) r.egri.canlida_var++
      else if (paketler.egriSku.has(m.sku)) r.egri.alarm.push({ sku: m.sku, sebep: 'KTL-277 paketinde ama canlıda eğri yok' })
      else if (egriGerekce.has(m.sku)) r.egri.gerekceli.push({ sku: m.sku, sebep: 'KTL-277 listesinde (çelişen/yapısal)' })
      else r.egri.gerekcesiz.push({ sku: m.sku })
    } else if (canli.kademeli.has(m.id)) r.egri.canlida_var++
    else if (egriC.has(m.sku)) r.egri.sematik_c[egriC.get(m.sku)].push(m.sku)
    // model kısa açıklama
    for (const [alan, pa] of [['kisa_aciklama_tr', 'tr'], ['kisa_aciklama_en', 'en']]) {
      const pv = u.b?.[pa]
      if (bos(pv)) continue
      if (!bos(m[alan])) { if (m[alan] !== pv) r.aciklama.model.dolu_farkli++; continue }
      r.aciklama.model.gerekcesiz.push({ sku: m.sku, alan })
    }
  }
  for (const a of canli.aileler.filter((x) => x.durum === 'yayinda')) {
    const p = protoAile?.[a.kod]
    if (!p) continue
    for (const [alan, pa] of [['kisa_ad_tr', 'sAd'], ['kisa_ad_en', 'sAdEn']]) {
      const pv = p[pa]
      if (bos(pv)) continue
      if (!bos(a[alan])) { if (a[alan] !== pv) r.seri_adi.dolu_farkli.push({ kod: a.kod, alan, canli: a[alan], proto: pv }); continue }
      if (paketler.aile.has(`${a.kod}.${alan}`)) r.seri_adi.alarm.push({ kod: a.kod, alan, proto: pv, sebep: 'paketlerde var ama canlıda yazılmamış' })
      else r.seri_adi.gerekcesiz.push({ kod: a.kod, alan, proto: pv })
    }
    for (const [alan, pa] of [['aciklama_tr', 'ac'], ['aciklama_en', 'ace']]) {
      const pv = p[pa]
      if (bos(pv)) continue
      if (!bos(a[alan])) { if (a[alan] !== pv) r.aciklama.aile.dolu_farkli++; continue }
      r.aciklama.aile.gerekcesiz.push({ kod: a.kod, alan })
    }
  }
  return r
}

export function ozetSatirlari(r) {
  const alarm = r.teknik.alarm.length + r.egri.alarm.length + r.seri_adi.alarm.length
  return [
    `TEKNİK DEĞER  gerekçesiz boş ${r.teknik.gerekcesiz.length} · gerekçeli: başka adla dolu ${r.teknik.alias.length}, ses ${r.teknik.ses.length}, canlı değerle çelişen ${r.teknik.celisen.length}, 887 artığı ${r.teknik.artik_887 ?? 'ölçülmedi'} · dolu-farklı (dokunulmaz) ${r.teknik.dolu_farkli} · ALARM ${r.teknik.alarm.length}`,
    `EĞRİ          prototipte olan ${r.egri.protoda_var} model, canlıda eğrili ${r.egri.canlida_var}; gerekçesiz boş ${r.egri.gerekcesiz.length} · gerekçeli: KTL-277 çelişen/yapısal ${r.egri.gerekceli.length}, yalnız urun.c 3 noktalı şematik etiketsiz ${r.egri.sematik_c.pq3.length}, yalnız hız profili ${r.egri.sematik_c.hiz.length}, diğer ${r.egri.sematik_c.diger.length} · ALARM ${r.egri.alarm.length}`,
    `SERİ ADI      gerekçesiz boş ${r.seri_adi.gerekcesiz.length} · dolu-farklı ${r.seri_adi.dolu_farkli.length} · ALARM ${r.seri_adi.alarm.length}`,
    `AÇIKLAMA      model kısa açıklama gerekçesiz boş ${r.aciklama.model.gerekcesiz.length} (dolu-farklı ${r.aciklama.model.dolu_farkli}) · aile açıklama gerekçesiz boş ${r.aciklama.aile.gerekcesiz.length} (dolu-farklı ${r.aciklama.aile.dolu_farkli})`,
    alarm ? `⛔ ALARM ${alarm}: paketlerde olup canlıda olmayan değer var (yazım eksik ya da geri alınmış)` : 'ALARM yok: paketlerdeki her değer canlıda',
  ]
}

async function main() {
  const argv = process.argv.slice(2)
  const arg = (ad) => { const i = argv.indexOf(`--${ad}`); return i >= 0 ? argv[i + 1] : null }
  const PROTO = arg('prototip')
  const RAPOR = arg('rapor')
  if (!PROTO || !RAPOR) { console.error('Kullanım: --prototip <assets klasörü> --rapor <rapor.json> [--egri-rapor <ktl277 rapor.json>] [--artik-csv <csv>]'); return 2 }
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) { console.error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli'); return 2 }
  const H = { apikey: anahtar, Authorization: `Bearer ${anahtar}` }
  const bekle = (ms) => new Promise((s) => setTimeout(s, ms))
  const oku = async (tablo, secim, sira, ek = '') => {
    const out = []
    for (let b = 0; ; b += 200) {
      const r = await fetch(`${url}/rest/v1/${tablo}?select=${secim}&tenant_id=eq.${ONAYLI_KIRACI}${ek}&order=${sira}`, { headers: { ...H, Range: `${b}-${b + 199}` }, signal: AbortSignal.timeout(60000) })
      if (r.status === 429) { await bekle(2000); b -= 200; continue }
      if (!r.ok) throw new Error(`${tablo} HTTP ${r.status}`)
      const s = await r.json()
      out.push(...s)
      if (s.length < 200) break
      await bekle(250)
    }
    return out
  }
  const katalog = JSON.parse(readFileSync(join(PROTO, 'veri', 'katalog-2026-10-04.json'), 'utf8'))
  const dizin = JSON.parse(readFileSync(join(PROTO, 'veri', 'icerik', '_dizin.json'), 'utf8')).sku
  const egriVarSku = new Set()
  const seriDosyalari = new Map()
  for (const [sku, [dosya, ak]] of Object.entries(dizin)) {
    if (!seriDosyalari.has(dosya)) seriDosyalari.set(dosya, JSON.parse(readFileSync(join(PROTO, 'veri', 'icerik', `${dosya}.json`), 'utf8')))
    const e = seriDosyalari.get(dosya)?.egri?.[ak]
    if (Array.isArray(e) ? e.length : e && Object.keys(e).length) egriVarSku.add(sku)
  }
  // urun.c: 3 noktalı şematik eğri ({pq}, etiketsiz) ya da yalnız hız profili ({hiz}); gerçek (İçerik) eğrisi olmayan modelde yazılmaz (882/892 kuralı: kısa ve etiketsiz eğri yazılmaz)
  const egriC = new Map()
  for (const [sku, u] of Object.entries(katalog.urun)) {
    if (u.c && !egriVarSku.has(sku)) egriC.set(sku, Array.isArray(u.c.pq) && u.c.pq.length ? (u.c.pq.length <= 3 ? 'pq3' : 'diger') : u.c.hiz ? 'hiz' : 'diger')
  }
  const modeller = await oku('katalog_model', 'id,sku,durum,teknik,kisa_aciklama_tr,kisa_aciklama_en', 'sku')
  const aileler = await oku('katalog_aile', 'kod,durum,kisa_ad_tr,kisa_ad_en,aciklama_tr,aciklama_en', 'kod')
  const kademeli = new Set((await oku('katalog_model_kademe', 'model_id,kademe_no', 'model_id,kademe_no', '&egri_pq=not.is.null')).map((x) => x.model_id))
  const paket = (dosya) => JSON.parse(readFileSync(join(BURASI, dosya), 'utf8'))
  const teknik = new Set()
  for (const d of ['ktl270-prototip-teknik-manifest.json', 'ktl275-yangin-manifest.json', 'ktl278-bos-manifest.json']) for (const s of paket(d).model_teknik) teknik.add(`${s.sku}.${s.alan}`)
  const aile = new Set()
  for (const d of ['ktl271-seri-adi-manifest.json', 'ktl278-bos-manifest.json']) for (const s of paket(d).satirlar ?? []) aile.add(`${s.kod}.${s.alan}`)
  const egriSku = new Set(Object.keys(paket('ktl277-egri-manifest.json').modeller))
  let egriGerekce = new Set()
  if (arg('egri-rapor')) { const e = JSON.parse(readFileSync(arg('egri-rapor'), 'utf8')); egriGerekce = new Set([...(e.celisen ?? []), ...(e.yapisal ?? [])].map((x) => x.sku)) }
  let artikSayisi = null
  if (arg('artik-csv')) artikSayisi = readFileSync(arg('artik-csv'), 'utf8').split(/\r?\n/).filter(Boolean).length - 1
  const r = kontrolHesapla({ protoUrun: katalog.urun, protoAile: katalog.aile, egriVarSku, egriC, canli: { modeller, aileler, kademeli }, paketler: { teknik, egriSku, aile }, egriGerekce, artikSayisi })
  // KTL-292: iki jsonb sütunu (katalog_ust_aile.icerik, katalog_aile.seri_kaydi); KTL-280 bunlara bakmıyordu
  const ustSatir = await oku('katalog_ust_aile', 'kod,icerik', 'kod')
  const seriSatir = await oku('katalog_aile', 'kod,seri_kaydi', 'kod')
  const aileListe = JSON.parse(readFileSync(join(PROTO, 'icerik', 'aile', '_aileler.json'), 'utf8'))
  const protoAile = {}
  for (const u of ustSatir) { try { protoAile[u.kod] = JSON.parse(readFileSync(join(PROTO, 'icerik', 'aile', `${u.kod}.en.json`), 'utf8')) } catch { /* prototipte dosya yok: karşılaştırılmaz */ } }
  const protoSeri = {}
  for (const [kod, , , seriler] of aileListe) {
    if (seriler.length !== 1) continue
    const [f, id] = seriler[0]
    const dosya = [`seri-kaydi-${id}.json`, `seri-kaydi-${f}.json`, `seri-kaydi-${f.replace(/^vortice-/, '')}.json`, `seri-kaydi-${kod}.json`].find((x) => { try { readFileSync(join(PROTO, 'icerik', x)); return true } catch { return false } })
    if (dosya) protoSeri[f] = Object.values(JSON.parse(readFileSync(join(PROTO, 'icerik', dosya), 'utf8')))[0]
  }
  const haric = (d) => JSON.parse(readFileSync(join(BURASI, d), 'utf8'))
  const haricUst = Object.fromEntries(Object.entries(haric('ops880-haric.json').aile).map(([k, v]) => [k, v.oge]))
  const haricSeri = Object.fromEntries(Object.entries(haric('ops879-haric.json').seri).map(([k, v]) => [k, v.oge]))
  const jsonbUst = ustAileHesapla({ protoAile, canliUst: Object.fromEntries(ustSatir.map((x) => [x.kod, x.icerik])), haricUst, haricGiris: haric('ops881-haric.json').giris })
  const jsonbSeri = seriKaydiHesapla({ protoSeri, canliSeri: Object.fromEntries(seriSatir.filter((x) => x.seri_kaydi).map((x) => [x.kod, x.seri_kaydi])), haricSeri })
  const cikti = { uretim: new Date().toISOString(), kaynak_dosya: { yol: join(PROTO, 'veri', 'katalog-2026-10-04.json'), sha256: dosyaOzeti(join(PROTO, 'veri', 'katalog-2026-10-04.json')) }, canli: { yayindaki_model: modeller.filter((m) => m.durum === 'yayinda').length, yayindaki_aile: aileler.filter((a) => a.durum === 'yayinda').length }, sonuc: r, jsonb: { ust_aile: jsonbUst, seri_kaydi: jsonbSeri } }
  writeFileSync(RAPOR, JSON.stringify(cikti, null, 1))
  for (const s of ozetSatirlari(r)) console.log(s)
  for (const s of jsonbOzetSatirlari(jsonbUst, jsonbSeri)) console.log(s)
  console.log(`Ayrıntı (model/anahtar listeleri): ${RAPOR}`)
  return r.teknik.alarm.length + r.egri.alarm.length + r.seri_adi.alarm.length ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then((k) => process.exit(k), (e) => { console.error(e.message); process.exit(e.kod ?? 1) })
}
