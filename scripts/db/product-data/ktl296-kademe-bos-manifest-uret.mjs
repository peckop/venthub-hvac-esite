#!/usr/bin/env node
/**
 * KTL-296 (onay 899) · Kademe paketi manifest üreticisi. Canlıyı yalnız OKUR (katalog_model, katalog_model_kademe); yazmaz.
 * Kaynak: prototip `veri/icerik/<seri>.json` (sku → seri/kod `_dizin.json`). KAPSAM: yalnız prototipte HIZ ADI olan modeller (prototip kuralı: tablo sütunları hız adlarından gelir,
 * önce `ses[kod].kademe`, yoksa `D[kod].kademeAd`; ad yoksa tablo çizilmez). Adsız modele satır, değer ya da etiket yazılmaz.
 *   hücreler: kademe sayısı eşit, adlı modelde boş ölçü hücresi · satırlar: satırsız adlı modele hız i = kademe i satırları ·
 *   doldur: yalnız-eğri modelde eğri satırı sayısı = hız sayısı ise kademe i satırına ad + değer; sayısı eşit ölçü satırında boş etiket.
 * Kullanım: node --env-file=<.env> scripts/db/product-data/ktl296-kademe-bos-manifest-uret.mjs --prototip <assets/veri/icerik klasörü> [--liste <dışarı yazılacak kapsam dışı json>]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dosyaOzeti } from './_kaynak-ozeti.mjs'
import { ONAYLI_KIRACI, degerIhlali, manifestIhlalleri } from './ktl296-kademe-bos-kurallar.mjs'
import { klasordenOku, onayliDuzeltmeIhlalleri } from './onayli-duzeltme-kapisi.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const arg = (ad) => { const i = argv.indexOf(`--${ad}`); return i >= 0 ? argv[i + 1] : null }
const PROTO = arg('prototip')
if (!PROTO) { console.error('Kullanım: --prototip <assets/veri/icerik klasörü> [--liste <json>]'); process.exit(2) }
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
        await new Promise((x) => setTimeout(x, 300)) // sayfalar arası kısa bekleme: canlıya art arda yük bindirme
        break
      } catch (e) { if (d > 4) throw e; await new Promise((x) => setTimeout(x, 1500)) }
    }
  }
}
const KOLON = { W: 'guc_w', A: 'akim_a', n: 'devir_dk', q: 'debi_m3h', p: 'basinc_pa' }
const ses = (v) => v === null || v === undefined
const dizinYolu = join(PROTO, '_dizin.json')
const dizin = JSON.parse(readFileSync(dizinYolu, 'utf8')).sku
const dosya = {}
const kullanilan = new Set([dizinYolu])
const modeller = (await oku('katalog_model?select=id,sku,durum&order=sku')).filter((m) => m.durum === 'yayinda')
const kademe = await oku('katalog_model_kademe?select=model_id,kademe_no,etiket_tr,etiket_en,guc_w,akim_a,devir_dk,debi_m3h,basinc_pa,ses_lp_dba&order=model_id,kademe_no')
const egriSatirlari = new Set((await oku('katalog_model_kademe?select=model_id,kademe_no&egri_pq=not.is.null&order=model_id,kademe_no')).map((r) => `${r.model_id}|${r.kademe_no}`))
const satirlar = new Map()
for (const k of kademe) (satirlar.get(k.model_id) ?? satirlar.set(k.model_id, []).get(k.model_id)).push(k)
const olcuAlan = ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa', 'ses_lp_dba']
const hucreler = []
const yeniSatirlar = []
const doldur = []
const kapsamDisi = { adsiz: 0, protoda_yok: 0, ters_yon: [], uzunluk_uyumsuz: [], bos_hiz: [], deger_ihlali: [], sayi_farkli: [], egri_esitsiz: [], garip_satir: [], eklenen_satirsiz: [], doldurulan_egri_satiri: [], etiket_doldurulan_olcu_satiri: 0 }
let dolu = 0

/** Prototip hız adları: `ses.kademe` (tek dilli metin) öncelikli, yoksa `D.kademeAd` ({tr,en}); EN yalnız prototipte gerçekten varsa yazılır (uydurma yok). */
function hizAdlari(f, kod, D) {
  const S = f.ses?.[kod]
  const dAd = Array.isArray(D.kademeAd) ? D.kademeAd : null
  const ham = Array.isArray(S?.kademe) ? S.kademe : dAd
  if (!ham || !ham.length) return null
  return ham.map((x, i) => {
    if (x && typeof x === 'object') return { tr: String(x.tr ?? '').trim(), en: x.en ? String(x.en).trim() : undefined }
    const tr = String(x ?? '').trim()
    const es = dAd?.[i]
    return { tr, en: es && typeof es === 'object' && String(es.tr ?? '').trim() === tr && es.en ? String(es.en).trim() : undefined }
  })
}

for (const m of modeller) {
  const rows = satirlar.get(m.id) ?? []
  const olcu = rows.filter((r) => olcuAlan.some((a) => !ses(r[a])) || r.etiket_tr)
  const veriVar = rows.some((r) => ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa'].some((a) => !ses(r[a])))
  const e = dizin[m.sku]
  let D = null
  let f = null
  if (e) { const yol = join(PROTO, `${e[0]}.json`); f = (dosya[yol] ??= JSON.parse(readFileSync(yol, 'utf8'))); D = f.D?.[e[1]] ?? null; if (D) kullanilan.add(yol) }
  const nD = D ? Math.max(...Object.keys(KOLON).map((k) => (D[k] ?? []).length)) : 0
  const adlar = D && nD ? hizAdlari(f, e[1], D) : null
  if (!adlar) {
    if (!D || !nD) kapsamDisi.protoda_yok++; else kapsamDisi.adsiz++
    if (veriVar) kapsamDisi.ters_yon.push({ sku: m.sku, canli_satir: rows.length, proto: D && nD ? 'adsız' : 'kademe verisi yok' })
    continue
  }
  if (adlar.length !== nD) { kapsamDisi.uzunluk_uyumsuz.push({ sku: m.sku, ad: adlar.length, deger: nD }); continue }
  const deger = (i) => Object.fromEntries(Object.entries(KOLON).flatMap(([pk, ck]) => { const pv = (D[pk] ?? [])[i]; return ses(pv) ? [] : [[ck, Number(pv)]] }))
  const ref = (i) => `assets/veri/icerik/${e[0]}.json D["${e[1]}"] hız ${i + 1}`
  const etiket = (i) => ({ etiket_tr: adlar[i].tr, ...(adlar[i].en ? { etiket_en: adlar[i].en } : {}) })
  const ihlalMi = (i) => Object.entries(deger(i)).map(([ck, v]) => degerIhlali(ck, v)).concat(Object.entries(etiket(i)).map(([a, v]) => degerIhlali(a, v))).filter(Boolean)
  const tumHizlar = [...Array(nD).keys()]
  if (!rows.length) {
    const bosHiz = tumHizlar.filter((i) => !Object.keys(deger(i)).length)
    if (bosHiz.length) { kapsamDisi.bos_hiz.push({ sku: m.sku, hiz: bosHiz.map((i) => i + 1) }); continue }
    const ih = tumHizlar.flatMap((i) => ihlalMi(i).map((x) => `hız ${i + 1}: ${x}`))
    if (ih.length) { kapsamDisi.deger_ihlali.push({ sku: m.sku, neden: ih }); continue }
    for (const i of tumHizlar) yeniSatirlar.push({ sku: m.sku, kademe_no: i + 1, ...etiket(i), ...deger(i), kaynak: { tur: 'prototip', ref: ref(i), not: 'Design İçerik kademe verisi (hız adı + değer); kaynak PDF okunmadı' } })
    kapsamDisi.eklenen_satirsiz.push({ sku: m.sku, hiz: nD })
    continue
  }
  if (!olcu.length) {
    // Yalnız eğri satırı olan model: eğri satırı sayısı hız sayısına eşitse ve kademe_no 1..n ise kademe i satırına ad + değer; değilse listele (yazılmaz).
    const egriNo = rows.filter((r) => egriSatirlari.has(`${m.id}|${r.kademe_no}`)).map((r) => r.kademe_no).sort((x, y) => x - y)
    const esit = egriNo.length === nD && rows.length === nD && egriNo.every((n, i) => n === i + 1)
    if (!esit) { kapsamDisi.egri_esitsiz.push({ sku: m.sku, hiz: nD, egri_satir: egriNo.length, satir: rows.length, adlar: adlar.map((a) => a.tr) }); continue }
    const bosHiz = tumHizlar.filter((i) => !Object.keys(deger(i)).length)
    if (bosHiz.length) { kapsamDisi.bos_hiz.push({ sku: m.sku, hiz: bosHiz.map((i) => i + 1) }); continue }
    const ih = tumHizlar.flatMap((i) => ihlalMi(i).map((x) => `hız ${i + 1}: ${x}`))
    if (ih.length) { kapsamDisi.deger_ihlali.push({ sku: m.sku, neden: ih }); continue }
    for (const i of tumHizlar) doldur.push({ sku: m.sku, kademe_no: i + 1, alanlar: { ...etiket(i), ...deger(i) }, kaynak: `prototip ${ref(i)} (hız adı + değer; eğri satırı ile aynı kademe; kaynak PDF okunmadı)` })
    kapsamDisi.doldurulan_egri_satiri.push({ sku: m.sku, hiz: nD })
    continue
  }
  if (olcu.length !== nD) { kapsamDisi.sayi_farkli.push({ sku: m.sku, prototip: nD, canli: olcu.length }); continue }
  // Kademe sayısı eşit ölçü satırları: yalnız BOŞ ölçü hücresi ve boş etiket
  const ihE = tumHizlar.flatMap((i) => ihlalMi(i).map((x) => `hız ${i + 1}: ${x}`))
  if (ihE.length) { kapsamDisi.deger_ihlali.push({ sku: m.sku, neden: ihE }); continue }
  olcu.forEach((r, i) => {
    for (const [ck, v] of Object.entries(deger(i))) {
      if (!ses(r[ck])) { dolu++; continue }
      const pk = Object.keys(KOLON).find((k) => KOLON[k] === ck)
      hucreler.push({ sku: m.sku, kademe_no: r.kademe_no, alan: ck, deger: v, kaynak: `prototip ${ref(i)}.${pk}[${i}] (Design İçerik kademe verisi; kaynak PDF okunmadı)`, alinti: `prototip ${pk}[${i}] = ${JSON.stringify(v)} · canlı ${ck} boş` })
    }
    const bosEtiket = {}
    for (const [a, v] of Object.entries(etiket(i))) if (ses(r[a])) bosEtiket[a] = v
    if (Object.keys(bosEtiket).length) { doldur.push({ sku: m.sku, kademe_no: r.kademe_no, alanlar: bosEtiket, kaynak: `prototip ${ref(i)} (hız adı; kaynak PDF okunmadı)` }); kapsamDisi.etiket_doldurulan_olcu_satiri++ }
  })
}
const say = {}
for (const h of hucreler) say[h.alan] = (say[h.alan] ?? 0) + 1
const satirAlanlari = {}
for (const s of yeniSatirlar) for (const a of Object.values(KOLON)) if (s[a] !== undefined) satirAlanlari[a] = (satirAlanlari[a] ?? 0) + 1
const doldurAlanlari = {}
for (const d of doldur) for (const a of Object.keys(d.alanlar)) doldurAlanlari[a] = (doldurAlanlari[a] ?? 0) + 1
// kapı: hedef hücreler boş olduğundan geri çevrilecek onaylı bir yazım olamaz (eski null); yine de koşar
const olcuHedef = (sku, o) => Object.values(KOLON).filter((ck) => o[ck] !== undefined).map((ck) => ({ sku, alan: ck, eski: null, deger: o[ck] }))
const hedefler = [
  ...hucreler.map((h) => ({ sku: h.sku, alan: h.alan, eski: null, deger: h.deger })),
  ...yeniSatirlar.flatMap((s) => olcuHedef(s.sku, s)),
  ...doldur.flatMap((d) => olcuHedef(d.sku, d.alanlar)),
]
const kapi = onayliDuzeltmeIhlalleri(klasordenOku(), hedefler)
if (kapi.length) { console.error(`⛔ ONAYLI DÜZELTME KAPISI:\n  ${kapi.join('\n  ')}`); process.exit(3) }
const manifest = {
  paket: 'ktl296-kademe-bos',
  kart: 'KTL-296',
  kiraci: ONAYLI_KIRACI,
  kaynak: 'Venthub New prototip assets/veri/icerik/<seri>.json (Design İçerik kademe verisi: D dizileri, hız adları ses.kademe / D.kademeAd). UnoPIM\'de kademe düzeyi veri yoktur. Yalnız prototipte HIZ ADI olan modeller; ses_lp_dba pakette YOK (ölçüm mesafesi belirsiz). Kaynak PDF OKUNMADI.',
  kaynak_dosyalar: [...kullanilan].sort().map((yol) => ({ yol, sha256: dosyaOzeti(yol) })),
  not: 'Yalnız EKLEME ya da canlıda BOŞ alana yazma; dolu değer ezilmez, satır silinmez. (1) hucreler: kademe sayısı eşit adlı modelde boş ölçü hücresi; (2) satirlar: satırsız adlı modele hız i = kademe i satırı (etiket = prototip hız adı); (3) doldur: eğri satırı sayısı = hız sayısı olan yalnız-eğri modelde kademe i satırına ad + değer, ve kademe sayısı eşit ölçü satırında boş etiket. Adsız modele hiçbir şey yazılmaz. EN etiket yalnız prototipte varsa yazılır.',
  beklenen: { alanlar: say, model: new Set(hucreler.map((h) => h.sku)).size, satir: yeniSatirlar.length, satir_model: new Set(yeniSatirlar.map((s) => s.sku)).size, satir_alanlari: satirAlanlari, doldur: doldur.length, doldur_alanlari: doldurAlanlari },
  hucreler,
  satirlar: yeniSatirlar,
  doldur,
}
const ihlal = manifestIhlalleri(manifest)
if (ihlal.length) { console.error(`⛔ MANİFEST İHLALİ:\n  ${ihlal.slice(0, 30).join('\n  ')}`); process.exit(3) }
writeFileSync(join(BURASI, 'ktl296-kademe-bos-manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`)
if (arg('liste')) writeFileSync(arg('liste'), JSON.stringify({ kapsamDisi, doluHucreDokunulmaz: dolu }, null, 1))
const n = (k) => kapsamDisi[k].length
console.log(`manifest yazıldı: ${hucreler.length} hücre (${manifest.beklenen.model} model, ${JSON.stringify(say)}); ${yeniSatirlar.length} yeni satır (${manifest.beklenen.satir_model} satırsız adlı model, ${JSON.stringify(satirAlanlari)}); ${doldur.length} doldurulan satır (${JSON.stringify(doldurAlanlari)}; eğri satırı ${n('doldurulan_egri_satiri')} model, etiket doldurulan ölçü satırı ${kapsamDisi.etiket_doldurulan_olcu_satiri}); kapsam dışı: adsız ${kapsamDisi.adsiz}, prototipte yok ${kapsamDisi.protoda_yok}, ters yön ${n('ters_yon')}, uzunluk uyumsuz ${n('uzunluk_uyumsuz')}, boş hız ${n('bos_hiz')}, değer ihlali ${n('deger_ihlali')}, sayı farklı ${n('sayi_farkli')}, eğri eşitsiz ${n('egri_esitsiz')}; dolu hücre ${dolu}`)
