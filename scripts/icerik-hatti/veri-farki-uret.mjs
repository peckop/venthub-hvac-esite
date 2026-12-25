#!/usr/bin/env node
/**
 * KTL-320 (KTL-306 D3a ilk dilim) · FARK ÜRETİCİ: kaynak ↔ UnoPIM ↔ canlı karşılaştırır, her hücreyi sınıflar, raporlar. SALT OKUMA: hiçbir yere yazmaz,
 * paket üretmez, `onayli-ozetler.json`'a dokunmaz, UnoPIM'e yazmaz. Önceki iki araç (KTL-189 üçlü kontrol, KTL-192 kabul listesi) bu araçta birleşti;
 * `ktl280-yazim-sonrasi-kontrol.mjs` (eğri, seri adı, açıklama, jsonb bölümleri) ikinci dilimde buraya taşınır ve o PR'da kalkar.
 * Çekirdek: `veri-farki-kurallar.mjs` (saf, vitest'te bozma testiyle kilitli). İstisna tablosu: `veri-farki-istisna.mjs`.
 *
 * Sınıflar: A1 güvenli doldurma · A2 şüpheli boş (çelişki, elenmiş küme, sitenin alanı belli değil) · B canlı dolu-farklı · C sku yok · D yalnız canlıda ·
 * E kayıtlı istisna · UNOPIM_FARKLI / UNOPIM_BOS (UnoPIM düzeltmesi Design İçerik'e not) · ZATEN_AYNI. A1 yalnız: canlı boş, kaynakta aynı ya da yalnız birinde değer
 * (K1), çelişki yok, sitenin okuduğu alan belli, elenmiş kümede ve istisnada yok. `--elenmis` verilmezse A1 ÜRETİLMEZ.
 *
 * KAYNAK: `--prototip <assets klasörü>` (prototipin güncel yerel kopyası, `veri/icerik/*.json` D tabloları; OPS B1 kararı) ya da `--icerik <klasör>`
 * (SHA256.json ile kilitli Design İçerik klasörü; varsayılan KATALOG_ICERIK_KLASORU, yoksa ~/venthub-pdf-ingestor/icerik-kaynak).
 * Prototip düzeninde ses karşılaştırılmaz (ölçüm noktası yazılı değil); `katalog-2026-10-04.json` HİÇBİR ŞEKİLDE okunmaz (pim-hatti §8).
 *
 * KULLANIM: node [--env-file=<.env>] scripts/icerik-hatti/veri-farki-uret.mjs [--prototip <klasör> | --icerik <klasör>] [--unopim-json <dosya>] [--canli-json <dosya>]
 *             [--elenmis <json>] [--cikti <dosya.json>] [--siki] [--site-ses-sirasi noise_lpa_3m_db,noise_level_db_a]
 *   --unopim-json   `[{sku, values:{common:{...}}}]` dökümü; verilmezse yerel Docker UnoPIM (salt okuma sorgusu). Rapor çekim zamanını ve dosya özetini taşır.
 *   --canli-json    `[{sku, teknik:{...}}]` dökümü; verilmezse SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY ile salt okuma REST
 *   --elenmis       `{ "hucreler": ["SKU.alan", ...] }` ya da `{sku, alan}` dizisi; denetim izinde silinmiş ve elenmiş hücreler (zorunlu girdi)
 *   --bolumler      (yalnız --prototip) ktl280'den taşınan eğri + jsonb (üst aile, seri kaydı) farkı, salt okuma REST; raporun `bolumler` alanı
 *   --siki          B, UNOPIM_FARKLI ya da site okuma uyumsuzluğu varsa çıkış 1 (varsayılan: yalnız bütünlük ihlalinde 1)
 *   BOZMA=1         beklenen değerler bilerek bozulur; sınıf sayımı değişmiyorsa araç kördür: KIRMIZI (çıkış 1)
 * ÇIKIŞ: 0 rapor üretildi · 1 kırmızı (kaynak bütünlüğü, toplam kapısı, kör bozma, --siki) · 2 önkoşul (UnoPIM/canlı/elenmiş okunamadı).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { KABUL_EDILEN_FARKLAR } from './veri-farki-istisna.mjs'
import { bolumOzetSatirlari, egriFarki, jsonbFarki, protoEgriSku } from './veri-farki-bolumler.mjs'
import { bozmaUygula, gosterilenKume, icerikDegerleri, klasorKontrol, SITE_SES_SIRASI, siniflaTum, toplamKontrol, ucluKarsilastir, yalnizCanlida } from './veri-farki-kurallar.mjs'

const arg = (ad, varsayilan) => { const i = process.argv.indexOf(ad); return i >= 0 ? process.argv[i + 1] : varsayilan }
const PROTOTIP = arg('--prototip', null)
const KLASOR = arg('--icerik', process.env.KATALOG_ICERIK_KLASORU || join(homedir(), 'venthub-pdf-ingestor', 'icerik-kaynak'))
const SITE_SIRASI = arg('--site-ses-sirasi', SITE_SES_SIRASI.join(',')).split(',')
const BOZMA = Boolean(process.env.BOZMA)
const SIKI = process.argv.includes('--siki')
const onkosul = (m) => { console.error(`ÖNKOŞUL: ${m}`); process.exit(2) }
const sha = (yol) => createHash('sha256').update(readFileSync(yol)).digest('hex')
const json = (yol) => JSON.parse(readFileSync(yol, 'utf8').replace(/^\uFEFF/, ''))

// 1) Kaynak klasörü bütünlüğü ve dosya özetleri (kaynak_dosyalar: her pakete yazılacak özetlerin ön hâli, §6.9)
const kaynakDosyalar = {}
let dizinSku = {}
let dosyalar = []
const kaynakTuru = PROTOTIP ? 'prototip' : 'icerik'
if (PROTOTIP) {
  const alt = join(PROTOTIP, 'veri', 'icerik')
  if (!existsSync(alt)) { console.error(`KIRMIZI: prototip klasöründe veri/icerik yok: ${alt}`); process.exit(1) }
  const adlar = readdirSync(alt).filter((a) => a.endsWith('.json') && !a.startsWith('_')).sort()
  if (!adlar.length) { console.error('KIRMIZI: prototip veri/icerik klasöründe seri dosyası yok'); process.exit(1) }
  dosyalar = adlar.map((a) => { kaynakDosyalar[`veri/icerik/${a}`] = sha(join(alt, a)); return { dosya: a, veri: json(join(alt, a)) } })
} else {
  const klasorVar = existsSync(KLASOR)
  const ozet = klasorVar && existsSync(join(KLASOR, 'SHA256.json')) ? json(join(KLASOR, 'SHA256.json')).dosyalar ?? null : null
  const bulunan = new Map()
  if (klasorVar) {
    const tara = (altYol) => {
      for (const e of readdirSync(join(KLASOR, altYol), { withFileTypes: true })) {
        const rel = altYol ? `${altYol}/${e.name}` : e.name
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
  const dizinDosyalari = [...bulunan.keys()].filter((y) => /^veri\/seri-veri-dizin-.*\.json$/.test(y) || /^seri-veri-dizin-.*\.json$/.test(y))
  const dizin = dizinDosyalari.length ? json(join(KLASOR, dizinDosyalari.sort().at(-1))) : {}
  for (const [ad, x] of Object.entries(dizin)) if (!ad.startsWith('_') && x && typeof x === 'object' && x.veri) Object.assign((dizinSku[x.veri] ??= {}), x.sku ?? {})
  dosyalar = [...bulunan.keys()].filter((y) => /-veri-[^/]*\.json$/.test(y) && !y.includes('/')).map((y) => { kaynakDosyalar[y] = bulunan.get(y); return { dosya: y, veri: json(join(KLASOR, y)) } })
}

// 2) UnoPIM ve canlı (salt okuma)
const unopimKaynagi = { tur: null, dosya: null, sha256: null, cekim: null }
function unopimOku() {
  const dosya = arg('--unopim-json')
  if (dosya) {
    unopimKaynagi.tur = 'json'; unopimKaynagi.dosya = dosya; unopimKaynagi.sha256 = sha(dosya)
    unopimKaynagi.cekim = statSync(dosya).mtime.toISOString()
    return json(dosya).map((x) => [x.sku, x.values?.common ?? {}])
  }
  try {
    const sat = execFileSync('docker', ['exec', 'pim-unopim-unopim-pgsql-1', 'psql', '-U', 'unopim', '-d', 'unopim', '-At', '-F', '\t', '-c',
      'select p.sku, p.values::text from products p order by p.sku'], { encoding: 'utf8', maxBuffer: 1 << 29 }).split('\n').filter(Boolean)
    unopimKaynagi.tur = 'docker'; unopimKaynagi.cekim = new Date().toISOString()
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
/** Elenmiş küme: yoksa null (A1 üretilmez); verildiyse biçimi doğrulanır, bozuksa önkoşul. */
function elenmisOku() {
  const dosya = arg('--elenmis')
  if (!dosya) return null
  const j = json(dosya)
  const dizi = Array.isArray(j) ? j : j.hucreler
  if (!Array.isArray(dizi) || !dizi.length) return onkosul('--elenmis dosyası boş ya da biçimi tanınmıyor ({ "hucreler": ["SKU.alan", ...] })')
  // Dondurulmuş dosya özet taşıyorsa (sha256 = hücre listesinin JSON özeti) tutmak zorunda: elle oynanmış küme A1'i yanlış açar
  if (!Array.isArray(j) && j.sha256 && createHash('sha256').update(JSON.stringify(dizi)).digest('hex') !== j.sha256) return onkosul('--elenmis dosyasının özeti tutmuyor: dondurulmuş küme değişmiş')
  const kume = new Set(dizi.map((x) => (typeof x === 'string' ? x : `${x.sku}.${x.alan}`)))
  if ([...kume].some((x) => !/^[A-Za-z0-9-]+\.[a-z0-9_]+$/.test(x))) return onkosul('--elenmis dosyasında "SKU.alan" biçimine uymayan kayıt var')
  return kume
}

const unopim = new Map(unopimOku())
const canli = new Map(await canliOku())
const elenmis = elenmisOku()

// 3) İçerik/prototip değerleri → sınıflama
const bilinen = new Set([...unopim.keys(), ...canli.keys()])
let { satirlar, atlanan } = icerikDegerleri(dosyalar, dizinSku, bilinen)
// Prototipin gösterdiği hücreler (föy + kart-dili satırı; D tablosu gösterim kaynağı değil). Prototip kaynağında dosyalar ŞART: yoksa A1 yanlış açılır.
function gosterilenOku() {
  if (!PROTOTIP) return null
  const veriKlasoru = join(PROTOTIP, 'veri')
  const sonDosya = (onek) => readdirSync(veriKlasoru).filter((a) => a.startsWith(onek) && a.endsWith('.json')).sort().pop()
  const foy = sonDosya('teknik-degerler-'); const kart = sonDosya('kart-dili-modeller-')
  if (!foy || !kart) return onkosul(`prototip veri klasöründe teknik-degerler-*.json ve kart-dili-modeller-*.json gerekli (A1 "prototipte gösterilen" kararı bunlardan çıkar): ${veriKlasoru}`)
  kaynakDosyalar[`veri/${foy}`] = sha(join(veriKlasoru, foy)); kaynakDosyalar[`veri/${kart}`] = sha(join(veriKlasoru, kart))
  return gosterilenKume(json(join(veriKlasoru, foy)), json(join(veriKlasoru, kart)))
}
const gosterilen = gosterilenOku()
const calistir = (s) => siniflaTum(ucluKarsilastir(s, unopim, canli, { siteSesSirasi: SITE_SIRASI, kabul: KABUL_EDILEN_FARKLAR }), { elenmis, gosterilen })
const temiz = calistir(satirlar)
const sonuc = BOZMA ? calistir(bozmaUygula(satirlar)) : temiz
const d = yalnizCanlida(satirlar, canli)
const siteUyumsuz = temiz.satirlar.filter((r) => r.siteUyumlu === false).length
const toplamIhlali = toplamKontrol(temiz.sayim, satirlar.length)

// KTL-321: ktl280'in eğri + jsonb bölümleri (salt okuma, yalnız prototip kaynağında). Seri adı/açıklama bölümleri taşınmadı (güncel kaynağı yok).
let bolumler = null
if (process.argv.includes('--bolumler')) {
  if (!PROTOTIP) onkosul('--bolumler yalnız --prototip kaynağıyla çalışır')
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL; const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) onkosul('--bolumler için SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const kiraci = process.env.KATALOG_KIRACI_ID || 'd3b07384-d113-495f-a558-8c38634e0000'
  const rest = async (tablo, secim, sira, ek = '') => {
    const cikis = []
    for (let b = 0; ; b += 200) {
      const r = await fetch(`${url}/rest/v1/${tablo}?select=${secim}&tenant_id=eq.${kiraci}${ek}&order=${sira}`, { headers: { apikey: anahtar, Authorization: `Bearer ${anahtar}`, Range: `${b}-${b + 199}` }, signal: AbortSignal.timeout(60000) })
      if (r.status === 429) { await new Promise((s) => setTimeout(s, 2000)); b -= 200; continue }
      if (!r.ok) return onkosul(`${tablo} okuma başarısız: ${r.status}`)
      const s = await r.json(); cikis.push(...s)
      if (s.length < 200) break
      await new Promise((s2) => setTimeout(s2, 250))
    }
    return cikis
  }
  const modeller = await rest('katalog_model', 'id,sku,durum', 'sku')
  const kademeli = new Set((await rest('katalog_model_kademe', 'model_id', 'model_id,kademe_no', '&egri_pq=not.is.null')).map((x) => x.model_id))
  const ustSatir = await rest('katalog_ust_aile', 'kod,icerik', 'kod')
  const seriSatir = await rest('katalog_aile', 'kod,seri_kaydi', 'kod')
  const egri = egriFarki({ protoEgri: protoEgriSku(PROTOTIP), modeller, kademeliModelId: kademeli })
  bolumler = { egri, jsonb: jsonbFarki({ protoKlasor: PROTOTIP, ustSatir, seriSatir }) }
}

const liste = (sinif, sinir = 2000) => temiz.satirlar.filter((r) => r.sinif === sinif).slice(0, sinir).map(({ dosya, kod, sku, alan, nokta, icerik, unopim: u, canli: c, sebep, siteAlan, siteDeger, baskaAlan }) => ({ dosya, kod, sku, alan, nokta, icerik, unopim: u, canli: c, sebep, siteAlan, siteDeger, baskaAlan }))
const cikti = {
  tarih: new Date().toISOString(),
  kaynak: { tur: kaynakTuru, klasor: PROTOTIP ?? KLASOR, dosya: dosyalar.length, kaynak_dosyalar: kaynakDosyalar },
  unopim: { ...unopimKaynagi, sku: unopim.size },
  canli: { sku: canli.size },
  elenmis: elenmis ? { hucre: elenmis.size } : null,
  atlanan: { ...atlanan, dNesnesiYok: atlanan.dNesnesiYok.length },
  bolumler,
  ozet: { kaynakSatir: satirlar.length, sayim: temiz.sayim, yalnizCanlida: d.length, siteUyumsuz, toplamIhlali },
  A1: liste('A1'), A2: liste('A2'), GOSTERILMIYOR: liste('GOSTERILMIYOR'), B: liste('B'), C: liste('C'), E: liste('E'), UNOPIM_FARKLI: liste('UNOPIM_FARKLI'), UNOPIM_BOS: liste('UNOPIM_BOS'), D: d.slice(0, 500),
}
if (arg('--cikti')) writeFileSync(arg('--cikti'), JSON.stringify(cikti, null, 1))
console.log(JSON.stringify({ kaynak: kaynakTuru, dosya: dosyalar.length, atlanan: cikti.atlanan, ozet: cikti.ozet, elenmis: cikti.elenmis }))
if (bolumler) for (const s of bolumOzetSatirlari(bolumler)) console.log(s)
if (!elenmis) console.log('UYARI: --elenmis verilmedi: A1 üretilmedi, canlı boş satırlar A2 olarak listelendi')

if (toplamIhlali.length) { console.error(`KIRMIZI: toplam kapısı: ${toplamIhlali.join('; ')}`); process.exit(1) }
if (BOZMA) {
  const kor = JSON.stringify(sonuc.sayim) === JSON.stringify(temiz.sayim)
  if (kor) { console.error('BOZMA TESTİ KÖR: bozulan kaynak değerleri sınıf sayımını değiştirmedi'); process.exit(1) }
  console.log('bozma testi: bozulan değerler yakalandı (sınıf sayımı değişti)')
  process.exit(0)
}
if (SIKI && (temiz.sayim.B || temiz.sayim.UNOPIM_FARKLI || siteUyumsuz)) {
  console.error(`KIRMIZI (--siki): ${temiz.sayim.B} dolu-farklı (B), ${temiz.sayim.UNOPIM_FARKLI} UnoPIM farklı, ${siteUyumsuz} site okuma uyumsuzluğu`)
  process.exit(1)
}
console.log('RAPOR TAMAM (salt okuma; hiçbir şey yazılmadı)')
