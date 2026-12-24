#!/usr/bin/env node
/**
 * KTL-300 (OPS-904) · Eğri paketi manifest üreticisi. Canlıyı yalnız OKUR (katalog_model, katalog_model_kademe); yazmaz.
 * Kapsam: yayında olup kademe eğrisi (egri_pq) boş olan, prototipte eğrisi bulunan 83 model (`--sku-listesi`: satır başına bir SKU). Kaynak: prototip `veri/icerik/<seri>.json` (D, egri), `_dizin.json`.
 * Üç iş, hepsi yalnız EKLEME ya da BOŞ alana yazma (dolu değer ezilmez, satır silinmez):
 *   (1) egriDoldur: tek satırlı model, tek eğri → tablo noktası sınaması tutuyorsa (tablodaki debide eğrinin basıncı tablodaki basınca ±%5) eğri satırın boş egri_pq'suna;
 *       tablo debisi eğri aralığı dışındaysa uç sınaması (KTL-296/244) tutuyorsa yine yazılır. Tutmayan modeller PAKETE GİRMEZ, ayrı listede (kapsamDisi.tutmayan).
 *   (2) Nicotra (hız 1, eğri 2) ve Vario-i (hız 2, eğri 1): hızın kendi eğrisi hız satırına (egriDoldur); hıza bağlı olmayan "katalog eğrisi" ikinci eğrisi yazılmaz (kapsamDisi.yazilmayan_egri).
 *   (3) satırı hiç olmayan modele prototip adı ve değerleriyle tek satır (satirlar; KTL-296 kuralı).
 * Kullanım: node --env-file=<.env> scripts/db/product-data/ktl300-egri-manifest-uret.mjs --prototip <assets/veri/icerik klasörü> --sku-listesi <dosya> [--liste <dışarı yazılacak rapor json>]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dosyaOzeti } from './_kaynak-ozeti.mjs'
import { ONAYLI_KIRACI, degerIhlali, egriBicimiHatalari, manifestIhlalleri, noktaSinamasi, ucSinamasi } from './ktl300-egri-kurallar.mjs'
import { klasordenOku, onayliDuzeltmeIhlalleri } from './onayli-duzeltme-kapisi.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const arg = (ad) => { const i = argv.indexOf(`--${ad}`); return i >= 0 ? argv[i + 1] : null }
const PROTO = arg('prototip')
const LISTE = arg('sku-listesi')
if (!PROTO || !LISTE) { console.error('Kullanım: --prototip <assets/veri/icerik klasörü> --sku-listesi <dosya> [--liste <json>]'); process.exit(2) }
const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !anahtar) { console.error('SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli'); process.exit(2) }
const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}` }
const oku = async (q) => {
  const o = []
  for (let b = 0; ; b += 500) {
    for (let d = 0; ; d++) {
      try {
        const r = await fetch(`${url}/rest/v1/${q}&tenant_id=eq.${ONAYLI_KIRACI}`, { headers: { ...baslik, Range: `${b}-${b + 499}` } })
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        const s = await r.json(); o.push(...s)
        if (s.length < 500) return o
        await new Promise((x) => setTimeout(x, 300))
        break
      } catch (e) { if (d > 4) throw e; await new Promise((x) => setTimeout(x, 1500)) }
    }
  }
}
const skular = readFileSync(LISTE, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
const dizinYolu = join(PROTO, '_dizin.json')
const dizin = JSON.parse(readFileSync(dizinYolu, 'utf8')).sku
const kullanilan = new Set([dizinYolu])
const dosyalar = {}
const seriOku = (seri) => { const yol = join(PROTO, `${seri}.json`); kullanilan.add(yol); return (dosyalar[seri] ??= JSON.parse(readFileSync(yol, 'utf8'))) }
const modeller = new Map((await oku('katalog_model?select=id,sku,durum&order=sku')).map((m) => [m.sku, m]))
const kademe = await oku('katalog_model_kademe?select=model_id,kademe_no,etiket_tr,etiket_en,guc_w,akim_a,devir_dk,debi_m3h,basinc_pa,egri_pq,egri_pw,basinc_turu,kalite,durum&order=model_id,kademe_no')
const satirlarOf = new Map()
for (const k of kademe) if (k.durum !== 'arsiv') (satirlarOf.get(k.model_id) ?? satirlarOf.set(k.model_id, []).get(k.model_id)).push(k)
const KOLON = { W: 'guc_w', A: 'akim_a', n: 'devir_dk', q: 'debi_m3h', p: 'basinc_pa' }
const norm = (s) => String(s ?? '').trim().toLowerCase()

const egriDoldur = []
const yeniSatirlar = []
const rapor = { yazilan: [], tutmayan: [], atlanan: [], yazilmayan_egri: [] }
const kayit = (sku, seri, kod, i) => ({ tur: 'prototip', ref: `veri/icerik/${seri}.json egri["${kod}"][${i}] (sku ${sku})` })

for (const sku of skular) {
  const m = modeller.get(sku)
  const [seri, kod] = dizin[sku] ?? []
  if (!m || m.durum !== 'yayinda') { rapor.atlanan.push({ sku, neden: 'canlıda yok ya da yayında değil' }); continue }
  if (!seri) { rapor.atlanan.push({ sku, neden: 'prototip dizininde yok' }); continue }
  const j = seriOku(seri)
  const egri = j.egri?.[kod] ?? []
  const D = j.D?.[kod]
  const rows = satirlarOf.get(m.id) ?? []
  if (!egri.length) { rapor.atlanan.push({ sku, neden: 'prototipte eğri yok' }); continue }
  if (rows.some((r) => r.egri_pq)) { rapor.atlanan.push({ sku, neden: 'canlıda eğri zaten dolu (ezilmez)' }); continue }

  /* (3) satırsız model: tek satır */
  if (!rows.length) {
    if (egri.length !== 1 || !D) { rapor.atlanan.push({ sku, neden: `satırsız model; eğri sayısı ${egri.length}, D ${D ? 'var' : 'yok'}` }); continue }
    const eh = egriBicimiHatalari(egri[0].pq)
    if (eh.length) { rapor.atlanan.push({ sku, neden: `eğri biçimi: ${eh.join('; ')}` }); continue }
    const s = { sku, kademe_no: 1, etiket_tr: egri[0].ad.tr, etiket_en: egri[0].ad.en ?? egri[0].ad.tr, kaynak: kayit(sku, seri, kod, 0) }
    for (const [a, c] of Object.entries(KOLON)) if (Array.isArray(D[a]) && D[a].length && D[a][0] !== null) s[c] = D[a][0]
    const ih = Object.entries(s).filter(([a]) => Object.values(KOLON).includes(a)).map(([a, v]) => degerIhlali(a, v)).filter(Boolean)
    if (ih.length) { rapor.atlanan.push({ sku, neden: `değer kapısı: ${ih.join('; ')}` }); continue }
    const sin = s.debi_m3h && s.basinc_pa ? ucSinamasi(egri[0].pq, s.debi_m3h, s.basinc_pa) : { durum: 'tablo-yok' }
    // eğri satıra yalnız uç sınaması tutuyorsa ya da tabloda debi/basınç yoksa bağlanır; tutmayan eğri yazılmaz, satır yine eklenir
    const egriBagla = sin.durum !== 'tutmaz'
    if (egriBagla) s.egri_pq = egri[0].pq
    else rapor.tutmayan.push({ sku, seri, not: 'satır eklendi, eğri bağlanmadı (uç sınaması tutmuyor)', tablo_debi: s.debi_m3h, tablo_basinc: s.basinc_pa, uc_sinamasi: sin, prototip_cizer: true })
    yeniSatirlar.push(s)
    rapor.yazilan.push({ sku, is: 'yeni-satir', etiket: s.etiket_tr, egri_bagli: egriBagla, nokta: egri[0].pq.length, debi: s.debi_m3h ?? null, basinc: s.basinc_pa ?? null, uc_sinamasi: sin })
    continue
  }

  /* (2) hız adı ≠ eğri sayısı: Nicotra (1 hız, 2 eğri) ve Vario-i (2 hız, 1 eğri) */
  if (rows.length !== egri.length) {
    let hedef = null
    let eIdx = 0
    if (rows.length === 1 && egri.length === 2 && norm(egri[0].ad.tr).startsWith('en yüksek izinli devir')) { hedef = rows[0]; eIdx = 0 }
    else if (rows.length === 2 && egri.length === 1) {
      hedef = rows.find((r) => norm(r.etiket_tr) === norm(egri[0].ad.tr)) ?? null
    }
    if (!hedef) { rapor.atlanan.push({ sku, neden: `satır ${rows.length}, eğri ${egri.length}: hızın kendi eğrisi eşleşmedi` }); continue }
    const eh = egriBicimiHatalari(egri[eIdx].pq)
    if (eh.length) { rapor.atlanan.push({ sku, neden: `eğri biçimi: ${eh.join('; ')} (eğri adı: ${egri[eIdx].ad.tr})` }); continue }
    const sn = noktaSinamasi(egri[eIdx].pq, hedef.debi_m3h, hedef.basinc_pa)
    if (sn.durum === 'nokta-disi') { rapor.atlanan.push({ sku, neden: `tablo debisi ${hedef.debi_m3h} eğrinin debi aralığı (${egri[eIdx].pq[0][0]}..${egri[eIdx].pq.at(-1)[0]}) dışında: doğrulanamadı`, tablo_debi: Number(hedef.debi_m3h), tablo_basinc: Number(hedef.basinc_pa) }); continue }
    if (sn.durum === 'tutmaz') { rapor.tutmayan.push({ sku, seri, hiz: hedef.etiket_tr, tablo_debi: Number(hedef.debi_m3h), tablo_basinc: Number(hedef.basinc_pa), egri_p: sn.egri_p, fark_yuzde: +(sn.fark * 100).toFixed(1), prototip_cizer: true }); continue }
    egriDoldur.push({ sku, kademe_no: hedef.kademe_no, egri_pq: egri[eIdx].pq, egri_ad: egri[eIdx].ad, kaynak: kayit(sku, seri, kod, eIdx) })
    rapor.yazilan.push({ sku, is: 'egri-doldur-hiz', hiz: hedef.etiket_tr, kademe_no: hedef.kademe_no, egri_ad: egri[eIdx].ad.tr, nokta: egri[eIdx].pq.length, sinama: sn.durum === 'tablo-yok' ? 'tablo değeri yok (sınanamadı)' : sn })
    for (let i = 0; i < egri.length; i++) if (i !== eIdx) rapor.yazilmayan_egri.push({ sku, egri_ad: egri[i].ad.tr, neden: 'hıza bağlı olmayan ikinci eğri (hız sayısı eğri sayısından az); yazılırsa ölçü değeri olmayan satır doğar' })
    continue
  }

  /* (1) tek satır, tek eğri */
  if (rows.length === 1) {
    const r = rows[0]
    const pq = egri[0].pq
    const eh = egriBicimiHatalari(pq)
    if (eh.length) { rapor.atlanan.push({ sku, neden: `eğri biçimi: ${eh.join('; ')}` }); continue }
    const sn = noktaSinamasi(pq, r.debi_m3h, r.basinc_pa)
    const uc = ucSinamasi(pq, r.debi_m3h, r.basinc_pa)
    if (sn.durum === 'tutar' || uc.durum === 'tutar') {
      egriDoldur.push({ sku, kademe_no: r.kademe_no, egri_pq: pq, egri_ad: egri[0].ad, kaynak: kayit(sku, seri, kod, 0) })
      rapor.yazilan.push({ sku, is: 'egri-doldur', kademe_no: r.kademe_no, nokta: pq.length, sinama: sn.durum === 'tutar' ? sn : { durum: `nokta sınaması ${sn.durum}, uç sınaması tutar`, nokta: sn, uc } })
    } else {
      rapor.tutmayan.push({ sku, seri, tablo_debi: Number(r.debi_m3h), tablo_basinc: Number(r.basinc_pa), egri_p: sn.egri_p ?? null, fark_yuzde: sn.fark === undefined ? null : +(sn.fark * 100).toFixed(1), uc_sinamasi: uc, prototip_cizer: true })
    }
    continue
  }
  /* (1b) çok hızlı model, hız sayısı = eğri sayısı (KTL-296 kalıbı: her hız kendi eğrisi): eşleşme önce hız adıyla, yoksa sıra ile; TÜM çiftler tutmalı, biri tutmazsa model pakete girmez */
  const sirali = [...rows].sort((a, b) => a.kademe_no - b.kademe_no)
  const adla = sirali.map((r) => egri.findIndex((e) => norm(e.ad.tr) === norm(r.etiket_tr)))
  const adlaTamam = adla.every((i) => i >= 0) && new Set(adla).size === sirali.length
  const eslesme = adlaTamam ? adla : sirali.map((_, i) => i)
  const ciftler = sirali.map((r, i) => {
    const e = egri[eslesme[i]]
    const eh = egriBicimiHatalari(e.pq)
    const sn = eh.length ? { durum: 'bicim', eh } : noktaSinamasi(e.pq, r.debi_m3h, r.basinc_pa)
    const uc = eh.length ? null : ucSinamasi(e.pq, r.debi_m3h, r.basinc_pa)
    return { r, e, i: eslesme[i], sn, uc, tutar: sn.durum === 'tutar' || uc?.durum === 'tutar' }
  })
  if (ciftler.every((c) => c.tutar)) {
    for (const c of ciftler) {
      egriDoldur.push({ sku, kademe_no: c.r.kademe_no, egri_pq: c.e.pq, egri_ad: c.e.ad, kaynak: kayit(sku, seri, kod, c.i) })
      rapor.yazilan.push({ sku, is: 'egri-doldur-hiz', hiz: c.r.etiket_tr, kademe_no: c.r.kademe_no, egri_ad: c.e.ad.tr, eslesme: adlaTamam ? 'hız adı' : 'sıra', nokta: c.e.pq.length, sinama: c.sn })
    }
  } else {
    rapor.tutmayan.push({ sku, seri, eslesme: adlaTamam ? 'hız adı' : 'sıra', hizlar: ciftler.map((c) => ({ hiz: c.r.etiket_tr, tablo_debi: c.r.debi_m3h === null ? null : Number(c.r.debi_m3h), tablo_basinc: c.r.basinc_pa === null ? null : Number(c.r.basinc_pa), egri_p: c.sn.egri_p ?? null, fark_yuzde: c.sn.fark === undefined ? null : +(c.sn.fark * 100).toFixed(1), nokta_sinamasi: c.sn.durum, uc_sinamasi: c.uc })), prototip_cizer: true })
  }
}

const satirAlanlari = {}
for (const s of yeniSatirlar) for (const a of Object.values(KOLON)) if (s[a] !== undefined) satirAlanlari[a] = (satirAlanlari[a] ?? 0) + 1
const hedefler = yeniSatirlar.flatMap((s) => Object.values(KOLON).filter((c) => s[c] !== undefined).map((c) => ({ sku: s.sku, alan: c, eski: null, deger: s[c] })))
const kapi = onayliDuzeltmeIhlalleri(klasordenOku(), hedefler)
if (kapi.length) { console.error(`⛔ ONAYLI DÜZELTME KAPISI:\n  ${kapi.join('\n  ')}`); process.exit(3) }
const manifest = {
  paket: 'ktl300-egri',
  kart: 'KTL-300',
  kiraci: ONAYLI_KIRACI,
  kaynak: 'Venthub New prototip assets/veri/icerik/<seri>.json (Design İçerik: egri[kod] eğriler [debi m³/h, basınç Pa], D[kod] hız değerleri). UnoPIM\'de kademe düzeyi veri yoktur. Yalnız EKLEME ya da canlıda BOŞ egri_pq hücresine yazma.',
  kaynak_dosyalar: [...kullanilan].sort().map((yol) => ({ yol, sha256: dosyaOzeti(yol) })),
  not: 'egriDoldur: canlıda var olan kademe satırının boş egri_pq hücresi (satırın başka kolonu değişmez). satirlar: kademe satırı hiç olmayan modele prototip adı ve değerleriyle tek satır (KTL-296 kuralı). Tablo noktası sınaması tutmayan modeller pakette DEĞİL (kapsamDisi.tutmayan).',
  beklenen: { satir: yeniSatirlar.length, satir_model: new Set(yeniSatirlar.map((s) => s.sku)).size, satir_alanlari: satirAlanlari, egri_satir: yeniSatirlar.filter((s) => s.egri_pq).length, egri_doldur: egriDoldur.length, egri_doldur_model: new Set(egriDoldur.map((e) => e.sku)).size },
  kapsam_sku: skular,
  satirlar: yeniSatirlar,
  egriDoldur,
}
const ihlal = manifestIhlalleri(manifest)
if (ihlal.length) { console.error(`⛔ MANİFEST İHLALİ:\n  ${ihlal.slice(0, 30).join('\n  ')}`); process.exit(3) }
writeFileSync(join(BURASI, 'ktl300-egri-manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`)
if (arg('liste')) writeFileSync(arg('liste'), JSON.stringify(rapor, null, 1))
console.log(`manifest yazıldı: ${egriDoldur.length} eğri doldurma (${manifest.beklenen.egri_doldur_model} model), ${yeniSatirlar.length} yeni satır; tutmayan ${rapor.tutmayan.length}, atlanan ${rapor.atlanan.length}, yazılmayan ikinci eğri ${rapor.yazilmayan_egri.length}; kapsam ${skular.length} model`)
