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
import { ONAYLI_KIRACI, degerIhlali, egriBicimiHatalari, manifestIhlalleri, monotonIhlali, yonModeliMi } from './ktl296-kademe-bos-kurallar.mjs'
import { sinamaKarari } from './ktl244-egri-kurallar.mjs'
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
const egriOkunan = await oku('katalog_model_kademe?select=model_id,kademe_no,egri_pq,egri_pw,basinc_turu,kalite,kaynak&egri_pq=not.is.null&order=model_id,kademe_no')
const egriSatirlari = new Set(egriOkunan.map((r) => `${r.model_id}|${r.kademe_no}`))
const egriCanli = new Map(egriOkunan.map((r) => [`${r.model_id}|${r.kademe_no}`, r]))
const satirlar = new Map()
for (const k of kademe) (satirlar.get(k.model_id) ?? satirlar.set(k.model_id, []).get(k.model_id)).push(k)
const olcuAlan = ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa', 'ses_lp_dba']
const hucreler = []
const yeniSatirlar = []
const doldur = []
const egriTasi = []
const yazan = new Set() // pakete en az bir değer/satır yazdıran modeller (monotonluk listesi yalnız bunlar için sayılır)
const monotonTum = []
const kapsamDisi = { adsiz: 0, protoda_yok: 0, ters_yon: [], uzunluk_uyumsuz: [], bos_hiz: [], deger_ihlali: [], sayi_farkli: [], egri_esitsiz: [], garip_satir: [], eklenen_satirsiz: [], doldurulan_egri_satiri: [], etiket_doldurulan_olcu_satiri: 0, monoton_ihlali: [], egri_baglanamadi: [], egri_bicim: [], egri_sira: [], egri_sinama: [], egri_yazilmayan: [], egri_hiz_eslenen: [] }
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
  // Monotonluk kapısı (OPS 899 karar B): hız adı düşükten yükseğe giderken güç ya da debi azalıyorsa o kolon hiç yazılmaz, listelenir (yön adlı modeller: istisna).
  const atla = new Set()
  const monotonKayit = []
  if (!yonModeliMi(adlar)) {
    for (const [pk, ck] of [['W', 'guc_w'], ['q', 'debi_m3h']]) {
      const ih = monotonIhlali(Array.from({ length: nD }, (_, i) => ((D[pk] ?? [])[i] == null ? null : Number(D[pk][i]))))
      if (ih) { atla.add(ck); monotonKayit.push({ sku: m.sku, alan: ck, hizAdlari: adlar.map((x) => x.tr), prototip: D[pk], ...ih }) }
    }
  }
  monotonTum.push(...monotonKayit)
  const deger = (i) => Object.fromEntries(Object.entries(KOLON).flatMap(([pk, ck]) => { const pv = (D[pk] ?? [])[i]; return ses(pv) || atla.has(ck) ? [] : [[ck, Number(pv)]] }))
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
    yazan.add(m.sku)
    continue
  }
  if (!olcu.length) {
    // Yalnız eğri satırı olan model: eğri satırı sayısı hız sayısına eşitse ve kademe_no 1..n ise kademe i satırına ad + değer; değilse listele (yazılmaz).
    const egriNo = rows.filter((r) => egriSatirlari.has(`${m.id}|${r.kademe_no}`)).map((r) => r.kademe_no).sort((x, y) => x - y)
    const esit = egriNo.length === nD && rows.length === nD && egriNo.every((n, i) => n === i + 1)
    if (!esit) {
      // KARAR B (OPS 899): tek eğri satırı olan çok hızlı modelde her hızın kendi eğrisi (prototip egri[]) kendi satırına; canlıdaki tek eğri hangi hızın eğrisiyse o hızın satırında kalır/oraya taşınır.
      if (!(rows.length === 1 && egriNo.length === 1 && egriNo[0] === 1 && nD >= 2)) { kapsamDisi.egri_esitsiz.push({ sku: m.sku, hiz: nD, egri_satir: egriNo.length, satir: rows.length, adlar: adlar.map((a) => a.tr), neden: 'tek eğri satırı kademe 1 biçiminde değil' }); continue }
      const E = Array.isArray(f.egri?.[e[1]]) ? f.egri[e[1]] : []
      const dis = (liste, ek) => { kapsamDisi[liste].push({ sku: m.sku, hiz: nD, egri: E.length, adlar: adlar.map((a) => a.tr), ...ek }) }
      if (!E.length) { dis('egri_baglanamadi', { neden: 'prototipte eğri yok' }); continue }
      // hız i ↔ eğri: eğri sayısı hız sayısına eşitse sırayla; değilse hız adı eğri adıyla aynı ya da "<hız adı> (…)" ile başlıyorsa
      const hizEgri = adlar.map((a, i) => (E.length === nD ? i : E.findIndex((g) => g.ad?.tr === a.tr || String(g.ad?.tr ?? '').startsWith(`${a.tr} (`))))
      const kullanilanEgri = hizEgri.filter((k) => k >= 0)
      if (new Set(kullanilanEgri).size !== kullanilanEgri.length) { dis('egri_baglanamadi', { neden: 'iki hız aynı eğriye bağlanıyor', hizEgri }); continue }
      if (E.length === nD) {
        const uclar = E.map((g) => g.pq?.[g.pq.length - 1]?.[0])
        if (uclar.some((u, i) => i && !(u >= uclar[i - 1]))) { dis('egri_sira', { neden: 'eğri serbest üfleme debisi hız sırasıyla artmıyor', uclar }); continue }
      }
      const canliEgri = egriCanli.get(`${m.id}|1`)
      const k0 = E.findIndex((g) => JSON.stringify(g.pq) === JSON.stringify(canliEgri.egri_pq))
      const kUc = k0 >= 0 ? [k0] : E.flatMap((g, k) => (g.pq?.length && Math.abs(g.pq.at(-1)[0] - canliEgri.egri_pq.at(-1)[0]) <= 0.02 * canliEgri.egri_pq.at(-1)[0] && Math.abs(g.pq[0][1] - canliEgri.egri_pq[0][1]) <= 0.02 * canliEgri.egri_pq[0][1] ? [k] : []))
      const hizLive = kUc.length === 1 ? hizEgri.indexOf(kUc[0]) : -1
      if (hizLive < 0) { dis('egri_baglanamadi', { neden: kUc.length === 1 ? 'canlı eğri hiçbir hızın eğrisi değil (eğri adı hız adıyla eşleşmiyor)' : 'canlı eğri prototip eğrilerinden hiçbiriyle eşleşmiyor', canli_uc: [canliEgri.egri_pq[0][1], canliEgri.egri_pq.at(-1)[0]], prototip_egri_adlari: E.map((g) => g.ad?.tr) }); continue }
      if (!(canliEgri.egri_pw == null && canliEgri.basinc_turu == null && canliEgri.kalite == null)) { dis('egri_baglanamadi', { neden: 'canlı eğrinin eşlik alanları dolu' }); continue }
      const bosHizE = tumHizlar.filter((i) => !Object.keys(deger(i)).length)
      if (bosHizE.length) { kapsamDisi.bos_hiz.push({ sku: m.sku, hiz: bosHizE.map((i) => i + 1) }); continue }
      const ihE2 = tumHizlar.flatMap((i) => ihlalMi(i).map((x) => `hız ${i + 1}: ${x}`))
      if (ihE2.length) { kapsamDisi.deger_ihlali.push({ sku: m.sku, neden: ihE2 }); continue }
      // eğri biçimi (en az 8 nokta, artan debi, birimler) yazılacak her eğri için
      const adayEgri = (i) => (i === hizLive ? canliEgri.egri_pq : hizEgri[i] >= 0 ? E[hizEgri[i]].pq : null)
      const biEh = tumHizlar.flatMap((i) => (adayEgri(i) ? egriBicimiHatalari(adayEgri(i)).map((x) => `hız ${i + 1}: ${x}`) : []))
      if (biEh.length) { dis('egri_bicim', { neden: biEh }); continue }
      const kayitSinama = tumHizlar.flatMap((i) => (i === hizLive || hizEgri[i] < 0 ? [] : [{ hiz: i + 1, karar: sinamaKarari(E[hizEgri[i]].pq, D.q?.[i], D.p?.[i]) }]))
      // OPS kararı (899, karar B son): tablo sınamasından kalan ('kaldi') ya da ölçülemeyen yeni eğri YAZILMAZ (satırın eğrisi boş kalır); hız satırı, adı ve tablo değerleri pakette kalır.
      // Canlıdaki eğri sınamaya girmez: kendi hızının satırına taşınır. 'gecti' ve 'gecti-okuma-payi' yazılır.
      const yazilmaz = (i) => i !== hizLive && !['gecti', 'gecti-okuma-payi'].includes(kayitSinama.find((k) => k.hiz === i + 1)?.karar)
      const yazilacakEgri = (i) => (adayEgri(i) && !yazilmaz(i) ? adayEgri(i) : null)
      for (const i of tumHizlar) if (hizEgri[i] >= 0 && yazilmaz(i)) {
        const q = E[hizEgri[i]].pq
        kapsamDisi.egri_yazilmayan.push({ sku: m.sku, hiz: i + 1, hizAdi: adlar[i].tr, karar: kayitSinama.find((k) => k.hiz === i + 1)?.karar, tablo_debi: D.q?.[i] ?? null, tablo_basinc: D.p?.[i] ?? null, egri_son_debi: q.at(-1)[0], egri_ilk_basinc: q[0][1], egri_basinc_turu: E[hizEgri[i]].basinc_turu ?? null, egri_ref: `assets/veri/icerik/${e[0]}.json egri["${e[1]}"][${hizEgri[i]}]` })
      }
      // İsteğe bağlı sıkı mod (varsayılan KAPALI, OPS karar B: sayfa prototip gibi olacak): KTL-244 tablo sınaması geçmeyen eğrisi olan model dışarıda kalır.
      if (argv.includes('--sinama-kapisi') && kayitSinama.some((k) => k.karar === 'kaldi')) { dis('egri_sinama', { neden: 'eğri tablo sınamasını geçmedi (KTL-244 kuralı)', sinama: kayitSinama }); continue }
      const kaynakProto = (i) => ({ tur: 'prototip', ref: ref(i), not: 'Design İçerik kademe verisi (hız adı + değer + eğri); kaynak PDF okunmadı' })
      const egriRef = (i) => `assets/veri/icerik/${e[0]}.json egri["${e[1]}"][${hizEgri[i]}]`
      yazan.add(m.sku)
      // kademe 1 (canlıda var olan satır): etiket + değer BOŞ hücrelere; eğri satırı ya yerinde kalır (hız 1'in eğrisi) ya hız 1'in kendi eğrisiyle/boş kalır ve canlı eğri kendi hızına taşınır
      doldur.push({ sku: m.sku, kademe_no: 1, alanlar: { ...etiket(0), ...deger(0) }, kaynak: `prototip ${ref(0)} (hız adı + değer; kaynak PDF okunmadı)` })
      if (hizLive !== 0) {
        const yeni = yazilacakEgri(0)
        egriTasi.push({ sku: m.sku, kimden: 1, kime: hizLive + 1, ...(yeni ? { yeni_egri_pq: yeni, yeni_egri_ref: egriRef(0) } : {}), kaynak: kaynakProto(0) })
      }
      for (const i of tumHizlar.slice(1)) {
        const egriPq = yazilacakEgri(i)
        const s = { sku: m.sku, kademe_no: i + 1, ...etiket(i), ...deger(i), ...(egriPq ? { egri_pq: egriPq } : {}), kaynak: i === hizLive ? { ...kaynakProto(i), not: 'Design İçerik kademe verisi (hız adı + değer); eğri canlıdaki eğridir (taşındı, ezilmedi)' } : { ...kaynakProto(i), ...(egriPq ? { egri_ref: egriRef(i) } : {}) } }
        if (i === hizLive) s.egri_kaynak = canliEgri.kaynak
        yeniSatirlar.push(s)
      }
      kapsamDisi.egri_hiz_eslenen.push({ sku: m.sku, hiz: nD, egri: E.length, canli_egri_hizi: hizLive + 1, eslesme: hizEgri.map((k) => (k >= 0 ? E[k].ad?.tr : null)), sinama: kayitSinama, tasi: hizLive !== 0, hiz1_yeni_egri: hizLive !== 0 && !!yazilacakEgri(0) })
      continue
    }
    const bosHiz = tumHizlar.filter((i) => !Object.keys(deger(i)).length)
    if (bosHiz.length) { kapsamDisi.bos_hiz.push({ sku: m.sku, hiz: bosHiz.map((i) => i + 1) }); continue }
    const ih = tumHizlar.flatMap((i) => ihlalMi(i).map((x) => `hız ${i + 1}: ${x}`))
    if (ih.length) { kapsamDisi.deger_ihlali.push({ sku: m.sku, neden: ih }); continue }
    for (const i of tumHizlar) doldur.push({ sku: m.sku, kademe_no: i + 1, alanlar: { ...etiket(i), ...deger(i) }, kaynak: `prototip ${ref(i)} (hız adı + değer; eğri satırı ile aynı kademe; kaynak PDF okunmadı)` })
    kapsamDisi.doldurulan_egri_satiri.push({ sku: m.sku, hiz: nD })
    yazan.add(m.sku)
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
      yazan.add(m.sku)
      hucreler.push({ sku: m.sku, kademe_no: r.kademe_no, alan: ck, deger: v, kaynak: `prototip ${ref(i)}.${pk}[${i}] (Design İçerik kademe verisi; kaynak PDF okunmadı)`, alinti: `prototip ${pk}[${i}] = ${JSON.stringify(v)} · canlı ${ck} boş` })
    }
    const bosEtiket = {}
    for (const [a, v] of Object.entries(etiket(i))) if (ses(r[a])) bosEtiket[a] = v
    if (Object.keys(bosEtiket).length) { yazan.add(m.sku); doldur.push({ sku: m.sku, kademe_no: r.kademe_no, alanlar: bosEtiket, kaynak: `prototip ${ref(i)} (hız adı; kaynak PDF okunmadı)` }); kapsamDisi.etiket_doldurulan_olcu_satiri++ }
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
  not: 'Yalnız EKLEME ya da canlıda BOŞ alana yazma; dolu değer ezilmez, satır silinmez. (1) hucreler: kademe sayısı eşit adlı modelde boş ölçü hücresi; (2) satirlar: satırsız adlı modele hız i = kademe i satırı (etiket = prototip hız adı); (3) doldur: eğri satırı sayısı = hız sayısı olan yalnız-eğri modelde kademe i satırına ad + değer, ve kademe sayısı eşit ölçü satırında boş etiket; (4) KARAR B: tek eğri satırlı çok hızlı modelde her hızın kendi eğrisi (prototip egri[]) kendi satırına; canlıdaki tek eğri hangi hızın eğrisiyse o hızın satırında kalır ya da oraya TAŞINIR (egriTasi: kimden satırı eğrisini bırakır, kime satırı aynı eğriyi ve eski kaynağını alır; ezilme yok). Hız adı düşükten yükseğe giderken güç ya da debi azalıyorsa o kolon yazılmaz (monotonluk kapısı; emiş/egzoz yönü adlı modeller istisna). Adsız modele hiçbir şey yazılmaz. EN etiket yalnız prototipte varsa yazılır.',
  beklenen: { alanlar: say, model: new Set(hucreler.map((h) => h.sku)).size, satir: yeniSatirlar.length, satir_model: new Set(yeniSatirlar.map((s) => s.sku)).size, satir_alanlari: satirAlanlari, doldur: doldur.length, doldur_alanlari: doldurAlanlari, egri_satir: yeniSatirlar.filter((s) => s.egri_pq).length, egri_tasi: egriTasi.length, egri_kimden: egriTasi.filter((t) => t.yeni_egri_pq).length, egri_model: kapsamDisi.egri_hiz_eslenen.length },
  hucreler,
  satirlar: yeniSatirlar,
  doldur,
  egriTasi,
}
kapsamDisi.monoton_ihlali = monotonTum.filter((x) => yazan.has(x.sku))
const ihlal = manifestIhlalleri(manifest)
if (ihlal.length) { console.error(`⛔ MANİFEST İHLALİ:\n  ${ihlal.slice(0, 30).join('\n  ')}`); process.exit(3) }
writeFileSync(join(BURASI, 'ktl296-kademe-bos-manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`)
if (arg('liste')) writeFileSync(arg('liste'), JSON.stringify({ kapsamDisi, doluHucreDokunulmaz: dolu }, null, 1))
const n = (k) => kapsamDisi[k].length
console.log(`KARAR B: eğri-hız eşlenen ${n('egri_hiz_eslenen')} model (eğrili yeni satır ${manifest.beklenen.egri_satir}, taşınan eğri ${manifest.beklenen.egri_tasi}, kademe 1'e yeni eğri ${manifest.beklenen.egri_kimden}); dışarıda: bağlanamadı ${n('egri_baglanamadi')}, eğri biçimi ${n('egri_bicim')}, eğri sırası ${n('egri_sira')}; monotonluk kapısı (pakete girecek modellerde) ${n('monoton_ihlali')}`)
console.log(`manifest yazıldı: ${hucreler.length} hücre (${manifest.beklenen.model} model, ${JSON.stringify(say)}); ${yeniSatirlar.length} yeni satır (${manifest.beklenen.satir_model} satırsız adlı model, ${JSON.stringify(satirAlanlari)}); ${doldur.length} doldurulan satır (${JSON.stringify(doldurAlanlari)}; eğri satırı ${n('doldurulan_egri_satiri')} model, etiket doldurulan ölçü satırı ${kapsamDisi.etiket_doldurulan_olcu_satiri}); kapsam dışı: adsız ${kapsamDisi.adsiz}, prototipte yok ${kapsamDisi.protoda_yok}, ters yön ${n('ters_yon')}, uzunluk uyumsuz ${n('uzunluk_uyumsuz')}, boş hız ${n('bos_hiz')}, değer ihlali ${n('deger_ihlali')}, sayı farklı ${n('sayi_farkli')}, eğri eşitsiz ${n('egri_esitsiz')}; dolu hücre ${dolu}`)
