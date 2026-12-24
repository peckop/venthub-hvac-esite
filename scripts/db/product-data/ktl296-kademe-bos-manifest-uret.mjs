#!/usr/bin/env node
/**
 * KTL-296 (onay 899) · Kademe boş hücre paketi manifest üreticisi. Canlıyı yalnız OKUR (katalog_model, katalog_model_kademe); yazmaz.
 * Kaynak: prototip `veri/icerik/<seri>.json` D[kod] dizileri (sku → seri/kod `_dizin.json`). Yalnız satır sayısı prototip kademe sayısıyla eşit olan modellerin
 * BOŞ hücreleri paketlenir. Satırı olmayan, yalnız eğri satırı olan ve sayısı farklı modeller pakete girmez (ayrı karar).
 * Kullanım: node --env-file=<.env> scripts/db/product-data/ktl296-kademe-bos-manifest-uret.mjs --prototip <assets/veri/icerik klasörü> [--liste <dışarı yazılacak kapsam dışı json>]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dosyaOzeti } from './_kaynak-ozeti.mjs'
import { EGRI_ETIKET, ILK_OLCU_KADEME_NO, ONAYLI_KIRACI, degerIhlali, hizEtiketi, manifestIhlalleri } from './ktl296-kademe-bos-kurallar.mjs'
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
const satirlar = new Map()
for (const k of kademe) (satirlar.get(k.model_id) ?? satirlar.set(k.model_id, []).get(k.model_id)).push(k)
const olcuAlan = ['guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa', 'ses_lp_dba']
const hucreler = []
const kapsamDisi = { satirsiz_eklendi: [], yalniz_egri_eklendi: [], yalniz_egri_garip: [], deger_ihlali: [], hepsi_bos: [], bos_satir_atlandi: [], sayi_farkli: [], protoda_yok: 0 }
const yeniSatirlar = []
const egriEtiketleri = []
let dolu = 0
for (const m of modeller) {
  const e = dizin[m.sku]
  if (!e) { kapsamDisi.protoda_yok++; continue }
  const yol = join(PROTO, `${e[0]}.json`)
  const f = (dosya[yol] ??= JSON.parse(readFileSync(yol, 'utf8')))
  const D = f.D?.[e[1]]
  const nD = D ? Math.max(...Object.keys(KOLON).map((k) => (D[k] ?? []).length)) : 0
  if (!nD) { kapsamDisi.protoda_yok++; continue }
  kullanilan.add(yol)
  const rows = satirlar.get(m.id) ?? []
  const olcu = rows.filter((r) => olcuAlan.some((a) => !ses(r[a])) || r.etiket_tr)
  if (!olcu.length) {
    // Satırsız ya da yalnız eğri satırı (kademe_no 1) olan model: ölçü satırları 2'den eklenir (kademe_no 1 eğriye ayrılır). Başka biçim kapsam dışıdır.
    if (rows.length > 1 || (rows.length === 1 && rows[0].kademe_no !== 1)) { kapsamDisi.yalniz_egri_garip.push({ sku: m.sku, satir: rows.map((r) => r.kademe_no) }); continue }
    const yeni = []
    let bosSatir = 0
    const ihlalli = []
    for (let i = 0; i < nD; i++) {
      const s = { sku: m.sku, kademe_no: ILK_OLCU_KADEME_NO + i, etiket_tr: hizEtiketi(i + 1).tr, etiket_en: hizEtiketi(i + 1).en, kaynak: { tur: 'prototip', ref: `assets/veri/icerik/${e[0]}.json D["${e[1]}"] sıra ${i + 1}`, not: 'Design İçerik kademe verisi; kaynak PDF okunmadı' } }
      for (const [pk, ck] of Object.entries(KOLON)) {
        const pv = (D[pk] ?? [])[i]
        if (!ses(pv)) { s[ck] = Number(pv); const ih = degerIhlali(ck, s[ck]); if (ih) ihlalli.push(`${ck}[${i}] ${ih}`) }
      }
      if (!Object.keys(KOLON).some((pk) => !ses((D[pk] ?? [])[i]))) { bosSatir++; continue }
      yeni.push(s)
    }
    if (ihlalli.length) { kapsamDisi.deger_ihlali.push({ sku: m.sku, neden: ihlalli }); continue }
    if (!yeni.length) { kapsamDisi.hepsi_bos.push(m.sku); continue }
    if (bosSatir) kapsamDisi.bos_satir_atlandi.push({ sku: m.sku, adet: bosSatir })
    yeniSatirlar.push(...yeni)
    if (rows.length) egriEtiketleri.push({ sku: m.sku, kademe_no: 1, etiket_tr: EGRI_ETIKET.tr, etiket_en: EGRI_ETIKET.en })
    kapsamDisi[rows.length ? 'yalniz_egri_eklendi' : 'satirsiz_eklendi'].push({ sku: m.sku, satir: yeni.length })
    continue
  }
  if (olcu.length !== nD) { kapsamDisi.sayi_farkli.push({ sku: m.sku, prototip: nD, canli: olcu.length }); continue }
  olcu.forEach((r, i) => {
    for (const [pk, ck] of Object.entries(KOLON)) {
      const pv = (D[pk] ?? [])[i]
      if (ses(pv)) continue
      if (!ses(r[ck])) { dolu++; continue }
      hucreler.push({
        sku: m.sku, kademe_no: r.kademe_no, alan: ck, deger: Number(pv),
        kaynak: `prototip assets/veri/icerik/${e[0]}.json D["${e[1]}"].${pk}[${i}] (Design İçerik kademe verisi; kaynak PDF okunmadı)`,
        alinti: `prototip ${pk}[${i}] = ${JSON.stringify(pv)} · canlı ${ck} boş`,
      })
    }
  })
}
const say = {}
for (const h of hucreler) say[h.alan] = (say[h.alan] ?? 0) + 1
// kapı: hedef hücreler boş olduğundan geri çevrilecek onaylı bir yazım olamaz (eski null); yine de koşar
const satirAlanlari = {}
for (const s of yeniSatirlar) for (const ck of Object.values(KOLON)) if (s[ck] !== undefined) satirAlanlari[ck] = (satirAlanlari[ck] ?? 0) + 1
const hedefler = [
  ...hucreler.map((h) => ({ sku: h.sku, alan: h.alan, eski: null, deger: h.deger })),
  ...yeniSatirlar.flatMap((s) => Object.values(KOLON).filter((ck) => s[ck] !== undefined).map((ck) => ({ sku: s.sku, alan: ck, eski: null, deger: s[ck] }))),
]
const kapi = onayliDuzeltmeIhlalleri(klasordenOku(), hedefler)
if (kapi.length) { console.error(`⛔ ONAYLI DÜZELTME KAPISI:\n  ${kapi.join('\n  ')}`); process.exit(3) }
const manifest = {
  paket: 'ktl296-kademe-bos',
  kart: 'KTL-296',
  kiraci: ONAYLI_KIRACI,
  kaynak: 'Venthub New prototip assets/veri/icerik/<seri>.json (Design İçerik kademe verisi: D dizileri). UnoPIM\'de kademe düzeyi veri yoktur. Yalnız BOŞ hücre; ses_lp_dba pakette YOK (ölçüm mesafesi belirsiz). Kaynak PDF OKUNMADI.',
  kaynak_dosyalar: [...kullanilan].sort().map((yol) => ({ yol, sha256: dosyaOzeti(yol) })),
  not: 'Üç iş, hepsi yalnız EKLEME ya da BOŞ hücre: (1) hucreler: var olan satırın BOŞ hücresi; (2) satirlar: satırsız ya da yalnız eğri satırı olan modele yeni ölçü satırı (kademe_no 1 eğriye ayrılır, ölçü 2\'den); (3) egri_etiketleri: yalnız eğri satırının boş etiketi. Dolu değer ezilmez, satır silinmez; kademe sayısı farklı modeller, Lp ve ses değerleri pakette yok. Eğriden değer türetilmedi.',
  beklenen: { alanlar: say, model: new Set(hucreler.map((h) => h.sku)).size, satir: yeniSatirlar.length, satir_model: new Set(yeniSatirlar.map((s) => s.sku)).size, satir_alanlari: satirAlanlari, egri_etiket: egriEtiketleri.length },
  hucreler,
  satirlar: yeniSatirlar,
  egri_etiketleri: egriEtiketleri,
}
const ihlal = manifestIhlalleri(manifest)
if (ihlal.length) { console.error(`⛔ MANİFEST İHLALİ:\n  ${ihlal.join('\n  ')}`); process.exit(3) }
writeFileSync(join(BURASI, 'ktl296-kademe-bos-manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`)
if (arg('liste')) writeFileSync(arg('liste'), JSON.stringify({ kapsamDisi, doluHucreDokunulmaz: dolu }, null, 1))
console.log(`manifest yazıldı: ${hucreler.length} hücre (${manifest.beklenen.model} model, ${JSON.stringify(say)}); ${yeniSatirlar.length} yeni satır (${manifest.beklenen.satir_model} model: satırsız ${kapsamDisi.satirsiz_eklendi.length}, yalnız eğri ${kapsamDisi.yalniz_egri_eklendi.length}; ${JSON.stringify(satirAlanlari)}); ${egriEtiketleri.length} eğri etiketi; kapsam dışı: sayı farklı ${kapsamDisi.sayi_farkli.length}, garip eğri ${kapsamDisi.yalniz_egri_garip.length}, değer ihlali ${kapsamDisi.deger_ihlali.length}, hepsi boş ${kapsamDisi.hepsi_bos.length}, prototipte yok ${kapsamDisi.protoda_yok}; dolu hücre ${dolu}`)
