#!/usr/bin/env node
/**
 * KTL-320 (KTL-306 D3a ilk dilim) · FARK ÜRETİCİ: kaynak ↔ UnoPIM ↔ canlı karşılaştırır, her hücreyi sınıflar, raporlar. Veritabanlarına SALT OKUMA; tek yazdığı
 * dosyalar rapor (--cikti) ve istenirse paket (--paket-uret, KTL-342). `onayli-ozetler.json`'a dokunmaz (eklenecek satırı yalnız ekrana basar), UnoPIM'e yazmaz. Önceki iki araç (KTL-189 üçlü kontrol, KTL-192 kabul listesi) bu araçta birleşti;
 * `ktl280-yazim-sonrasi-kontrol.mjs` (eğri, seri adı, açıklama, jsonb bölümleri) ikinci dilimde buraya taşınır ve o PR'da kalkar.
 * Çekirdek: `veri-farki-kurallar.mjs` (saf, vitest'te bozma testiyle kilitli). İstisna tablosu: `veri-farki-istisna.mjs`.
 *
 * Sınıflar: A1 güvenli doldurma · A2 şüpheli boş (çelişki, elenmiş küme, sitenin alanı belli değil) · B canlı dolu-farklı · C sku yok · D yalnız canlıda ·
 * E kayıtlı istisna · UNOPIM_FARKLI / UNOPIM_BOS (UnoPIM düzeltmesi Design İçerik'e not) · ZATEN_AYNI. A1 yalnız: canlı boş, kaynakta aynı ya da yalnız birinde değer
 * (K1), çelişki yok, sitenin okuduğu alan belli, elenmiş kümede ve istisnada yok. `--elenmis` verilmezse A1 ÜRETİLMEZ.
 *
 * KAYNAK (KTL-325): varsayılan KALICI KOPYA `venthub-pdf-ingestor/icerik-kaynak/prototip` (ya da KATALOG_PROTOTIP_KOPYASI); yol elle verilmez, bulunur.
 * KAYNAK.json yoksa ya da dosya özeti diskle tutmuyorsa durur (çıkış 1); Design sürümüyle tutmayan dosyalar UYARI basılır; rapor kaynak sürümünü yazar.
 * Eski dışa aktarımlar (C:/tmp/...) KAYNAK.json taşımadığı için reddedilir. `--prototip <klasör>` yalnız başka bir kalıcı kopya için; ya da `--icerik <klasör>`
 * (SHA256.json ile kilitli Design İçerik klasörü; varsayılan KATALOG_ICERIK_KLASORU, yoksa ~/venthub-pdf-ingestor/icerik-kaynak).
 * Prototip düzeninde ses karşılaştırılmaz (ölçüm noktası yazılı değil); `katalog-2026-10-04.json` HİÇBİR ŞEKİLDE okunmaz (pim-hatti §8).
 *
 * KULLANIM: node [--env-file=<.env>] scripts/icerik-hatti/veri-farki-uret.mjs [--prototip <klasör> | --icerik <klasör>] [--unopim-json <dosya>] [--canli-json <dosya>]
 *             [--elenmis <json>] [--cikti <dosya.json>] [--siki] [--site-ses-sirasi noise_lpa_3m_db,noise_level_db_a]
 *   --unopim-json   `[{sku, values:{common:{...}}}]` dökümü; verilmezse yerel Docker UnoPIM (salt okuma sorgusu). Rapor çekim zamanını ve dosya özetini taşır.
 *   --canli-json    `[{sku, teknik:{...}}]` dökümü; verilmezse SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY ile salt okuma REST
 *   --elenmis       `{ "hucreler": ["SKU.alan", ...] }` ya da `{sku, alan}` dizisi; denetim izinde silinmiş ve elenmiş hücreler (zorunlu girdi)
 *   --bolumler      (yalnız --prototip) ktl280'den taşınan eğri + jsonb (üst aile, seri kaydı) farkı, salt okuma REST; raporun `bolumler` alanı
 *   --siki         B, UNOPIM_FARKLI ya da site okuma uyumsuzluğu varsa çıkış 1 (varsayılan: yalnız bütünlük ihlalinde 1); --olcu ile ayrıca ölçü FARKLI/SITE_BOS/kullanılmayan istisna
 *   --alanlar       KTL-354 öbür teknik alanlar: prototip föy + kart-dili (ağırlık, çap, IP, faz, gerilim, güç, sıcaklık, ATEX, filtre ...) ↔ UnoPIM ↔ canlı; alan başına
 *                   aynı/farklı/boş/ölçülemedi ve hüküm (OPS-936 mantığı: UnoPIM = prototip ve canlı farklı → paket adayı). Yalnız prototip kaynağı. Eşleme: veri-farki-alanlar.mjs
 *   --olcu          KTL-325 ölçü harfi bölümü: prototip icerik/olcu-cizimi-dizin.json ↔ canlı katalog_aile.olcu_cizimi, `veri/olcu-istisna-*.json` kayıtlı istisnalarıyla
 *                   (--olcu-istisna <dosya>, --canli-aile-json <dosya> ile değiştirilebilir); sınıflar AYNI/ISTISNA/SITE_BOS/FARKLI
 *   BOZMA=1         beklenen değerler bilerek bozulur; sınıf sayımı değişmiyorsa araç kördür: KIRMIZI (çıkış 1)
 *   --paket-uret <ad> --onay-no <1-4 hane>  (KTL-342) `paketler/<ad>.json` paketini üretir: A1 satırları (beklenen_eski null) ve "UnoPIM = prototip, canlı farklı"
 *                   satırları (beklenen_eski canlı değer). Numarayı OPS verir. Yalnız prototip kaynağı ve --elenmis ile; var olan paketin üstüne yazmaz.
 *                   (--paket-klasoru <klasör> çıktı klasörünü değiştirir; varsayılan scripts/db/product-data/paketler)
 *   --bayat-saat <n>  BAYAT DÖKÜM KAPISI: --unopim-json dosyası n saatten (varsayılan 24) eskiyse ya da tarihi gelecekteyse çıkış 2 (yalnız rapor koşusunda da).
 *                   24'ten büyük verilirse PAKET ÜRETİLMEZ, yalnız rapor. Kapı DOSYA TARİHİNE bakar; dökümü alan komut künye yazmıyor. --paket-uret --unopim-json ister.
 * ÇIKIŞ: 0 rapor üretildi · 1 kırmızı (kaynak bütünlüğü, toplam kapısı, kör bozma, --siki, paket ihlali) · 2 önkoşul (UnoPIM/canlı/elenmiş okunamadı, bayat döküm, paket bayrağı hatası).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { dosyaOzeti } from '../db/product-data/_kaynak-ozeti.mjs'
import { PAKET_AD, paketIhlalleri } from '../db/product-data/veri-paketi-kurallar.mjs'
import { KABUL_EDILEN_FARKLAR } from './veri-farki-istisna.mjs'
import { bolumOzetSatirlari, egriFarki, jsonbFarki, protoEgriSku } from './veri-farki-bolumler.mjs'
import { canliOlcuHaritasi, olcuDayanakUyarisi, olcuHucreleri, olcuIstisnaIhlalleri, olcuSiniflaTum, prototipKopyasiAdaylari, prototipKopyasiKontrol } from './veri-farki-olcu.mjs'
import { alanBozmaKorlari, alanBozmaUygula, alanKarsilastir, alanOzetle, alanToplamKontrol, atlananSayilari, beklenenHucreSayisi, foyCakismalari, foyHucreleri } from './veri-farki-alanlar.mjs'
import { akimDegerleri, alanKapsami, bozmaUygula, gosterilenDegerler, gosterilenKume, icerikDegerleri, klasorKontrol, paketKur, paketSatirlari, SITE_SES_SIRASI, siniflaTum, toplamKontrol, ucluKarsilastir, yalnizCanlida } from './veri-farki-kurallar.mjs'

const arg = (ad, varsayilan) => { const i = process.argv.indexOf(ad); return i >= 0 ? process.argv[i + 1] : varsayilan }
const ICERIK_ACIK = process.argv.includes('--icerik')
/** KTL-325: karşılaştırma kaynağı HER ZAMAN kalıcı kopya (icerik-kaynak/prototip, KAYNAK.json sürümüyle); yol elle verilmez, bulunur. --icerik verilirse eski İçerik düzeni. */
function kaliciKopyaBul() {
  const adaylar = prototipKopyasiAdaylari(process.env, homedir())
  const bulunan = adaylar.find((a) => existsSync(join(a, 'KAYNAK.json')))
  if (!bulunan) { console.error(`ÖNKOŞUL: kalıcı prototip kopyası yok (KAYNAK.json aranan yerler: ${adaylar.join(' | ')}); ingestor deposunu güncelle (icerik-kaynak/prototip)`); process.exit(2) }
  return bulunan
}
const PROTOTIP = ICERIK_ACIK ? null : arg('--prototip', null) ?? kaliciKopyaBul()
const KLASOR = arg('--icerik', process.env.KATALOG_ICERIK_KLASORU || join(homedir(), 'venthub-pdf-ingestor', 'icerik-kaynak'))
const SITE_SIRASI = arg('--site-ses-sirasi', SITE_SES_SIRASI.join(',')).split(',')
const BOZMA = Boolean(process.env.BOZMA)
const SIKI = process.argv.includes('--siki')
const onkosul = (m) => { console.error(`ÖNKOŞUL: ${m}`); process.exit(2) }
const sha = (yol) => createHash('sha256').update(readFileSync(yol)).digest('hex')
const json = (yol) => JSON.parse(readFileSync(yol, 'utf8').replace(/^\uFEFF/, ''))

// KTL-342: paket ve bayat döküm bayrakları, hiçbir şey okunmadan ÖNCE doğrulanır
const VARSAYILAN_BAYAT_SAAT = 24
const BAYAT_SAAT = process.argv.includes('--bayat-saat') ? Number(arg('--bayat-saat')) : VARSAYILAN_BAYAT_SAAT
if (!(Number.isFinite(BAYAT_SAAT) && BAYAT_SAAT > 0)) onkosul('--bayat-saat pozitif sayı olmalı')
const BURASI = dirname(fileURLToPath(import.meta.url))
const PAKET_URET = process.argv.includes('--paket-uret')
let PAKET = null
if (PAKET_URET) {
  const ad = arg('--paket-uret'); const onayNo = arg('--onay-no')
  if (!PAKET_AD.test(ad ?? '')) onkosul(`--paket-uret: paket adı geçersiz (${ad ?? 'yok'}); küçük harf, rakam ve tire, 3-61 karakter`)
  if (!/^\d{1,4}$/.test(onayNo ?? '')) onkosul('--paket-uret için --onay-no <1-4 haneli OPS iş numarası> zorunlu')
  if (ICERIK_ACIK) onkosul('--paket-uret yalnız prototip kaynağıyla çalışır (--icerik ile verilemez)')
  if (!arg('--unopim-json')) onkosul('--paket-uret için --unopim-json <döküm> zorunlu (docker okumasından paket üretilmez: UnoPIM dayanağı pakete sha ile girmeli)')
  if (!arg('--elenmis')) onkosul('--paket-uret için --elenmis zorunlu (elenmiş değer pakete geri gelmesin)')
  if (BOZMA) onkosul('BOZMA=1 ile paket üretilmez')
  const yol = join(arg('--paket-klasoru', join(BURASI, '..', 'db', 'product-data', 'paketler')), `${ad}.json`)
  if (existsSync(yol)) onkosul(`paket zaten var, üzerine yazılmaz: ${yol}`)
  PAKET = { ad, onayNo, yol }
}
const PAKET_KAPALI = PAKET && BAYAT_SAAT > VARSAYILAN_BAYAT_SAAT

// 1) Kaynak klasörü bütünlüğü ve dosya özetleri (kaynak_dosyalar: her pakete yazılacak özetlerin ön hâli, §6.9)
const kaynakDosyalar = {}
let dizinSku = {}
let dosyalar = []
const kaynakTuru = PROTOTIP ? 'prototip' : 'icerik'
let kopya = { surum: null, uyari: [], tutmayan: [] }
if (PROTOTIP) {
  // KAYNAK.json özeti: kopya sürümlü mü, dosyalar diskte özetle tutuyor mu; ihlalde durulur, Design sürümüyle tutmayan dosya uyarı olur
  const kaynakJson = existsSync(join(PROTOTIP, 'KAYNAK.json')) ? json(join(PROTOTIP, 'KAYNAK.json')) : null
  const ozetler = new Map()
  for (const yol of Object.keys(kaynakJson?.dosyalar ?? {})) if (existsSync(join(PROTOTIP, yol))) ozetler.set(yol, sha(join(PROTOTIP, yol)))
  const k = prototipKopyasiKontrol(kaynakJson, ozetler)
  if (k.ihlal.length) { for (const i of k.ihlal) console.error(`KIRMIZI: ${i}`); console.error(`Prototip klasörü: ${PROTOTIP}`); process.exit(1) }
  kopya = k
  for (const u of k.uyari) console.error(`UYARI: ${u}`)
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
    const zaman = statSync(dosya).mtime
    unopimKaynagi.cekim = zaman.toISOString()
    // BAYAT DÖKÜM KAPISI: eski döküm, sonradan düzeltilmiş değeri "UnoPIM de aynı" gibi gösterir. Kapı DOSYA TARİHİNE bakar (dökümü alan komut künye yazmıyor):
    // kopyalanan ya da dokunulan eski döküm yeni görünür. Gelecek tarihli dosya da güvenilmez.
    const yas = Date.now() - zaman.getTime()
    if (yas < 0) onkosul(`UnoPIM dökümünün dosya tarihi gelecekte: ${dosya} tarihi ${zaman.toISOString()}; saat ya da dosya tarihi yanlış, yeni döküm al`)
    if (yas > BAYAT_SAAT * 3600_000) onkosul(`UnoPIM dökümü bayat: ${dosya} tarihi ${zaman.toISOString()}, eşik ${BAYAT_SAAT} saat; yeni döküm al`)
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
  const teknikDegerler = json(join(veriKlasoru, foy)); const kartDili = json(join(veriKlasoru, kart))
  return { teknikDegerler, kartDili, dosyalar: [`veri/${foy}`, `veri/${kart}`] }
}
const proto = gosterilenOku()
const gosterilen = proto ? gosterilenKume(proto.teknikDegerler, proto.kartDili) : null
// KTL-342: akım seri tablosunda değil, föy ve kart-dili satırında; gerilimiyle birlikte okunur
if (proto) satirlar = [...satirlar, ...akimDegerleri(proto.teknikDegerler, proto.kartDili, { foy: proto.dosyalar[0], kart: proto.dosyalar[1] })]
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

// 4) KTL-325 ölçü harfi bölümü (--olcu): prototip icerik/olcu-cizimi-dizin.json ↔ canlı katalog_aile.olcu_cizimi, kayıtlı istisna listesiyle
/** Canlı katalog_model SKU kümesi (salt okuma). --canli-aile-json ile çevrimdışı koşuda null: CANLIDA_YOK sınıfı kapalı kalır. */
async function canliModelSku(aileDosya) {
  if (aileDosya) return null
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL; const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  const kiraci = process.env.KATALOG_KIRACI_ID || 'd3b07384-d113-495f-a558-8c38634e0000'
  const sku = new Set()
  for (let sayfa = 0; ; sayfa++) {
    const r = await fetch(`${url}/rest/v1/katalog_model?select=sku&tenant_id=eq.${encodeURIComponent(kiraci)}&order=sku&limit=1000&offset=${sayfa * 1000}`, { headers: { apikey: anahtar, Authorization: `Bearer ${anahtar}` } })
    if (!r.ok) return onkosul(`canlı katalog_model okuma başarısız: ${r.status}`)
    const satirlar = await r.json()
    for (const x of satirlar) sku.add(x.sku)
    if (satirlar.length < 1000) break
  }
  return sku
}

async function olcuBolumu() {
  if (!PROTOTIP) return onkosul('--olcu yalnız kalıcı prototip kopyasıyla çalışır (--icerik ile verilemez)')
  const dizinYolu = join(PROTOTIP, 'icerik', 'olcu-cizimi-dizin.json')
  if (!existsSync(dizinYolu)) return onkosul(`prototipte ölçü dizini yok: ${dizinYolu}`)
  const istisnaYolu = arg('--olcu-istisna', join(dirname(fileURLToPath(import.meta.url)), 'veri', 'olcu-istisna-2026-12-25.json'))
  const istisna = json(istisnaYolu).kayitlar ?? []
  const ihlal = olcuIstisnaIhlalleri(istisna)
  if (ihlal.length) { for (const i of ihlal.slice(0, 20)) console.error(`KIRMIZI: ${i}`); process.exit(1) }
  let aileler
  const aileDosya = arg('--canli-aile-json')
  if (aileDosya) aileler = json(aileDosya)
  else {
    const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL; const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !anahtar) return onkosul('--olcu için SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY (ya da --canli-aile-json) gerekli')
    const kiraci = process.env.KATALOG_KIRACI_ID || 'd3b07384-d113-495f-a558-8c38634e0000'
    const r = await fetch(`${url}/rest/v1/katalog_aile?select=kod,olcu_cizimi&tenant_id=eq.${encodeURIComponent(kiraci)}&limit=1000`, { headers: { apikey: anahtar, Authorization: `Bearer ${anahtar}` } })
    if (!r.ok) return onkosul(`canlı katalog_aile okuma başarısız: ${r.status}`)
    aileler = await r.json()
  }
  const hucreler = olcuHucreleri(json(dizinYolu))
  const canliSku = await canliModelSku(aileDosya)
  const sonucOlcu = olcuSiniflaTum(hucreler, canliOlcuHaritasi(aileler), istisna, canliSku)
  const kullanilan = sonucOlcu.satirlar.filter((s) => s.sinif === 'ISTISNA').length
  const uyari = olcuDayanakUyarisi(kopya.tutmayan, hucreler.length)
  if (uyari) console.error(`UYARI: ${uyari.metin}`)
  const sat = (sinif) => sonucOlcu.satirlar.filter((s) => s.sinif === sinif).map(({ seri, sku, harf, prototip, site }) => ({ seri, sku, harf, prototip, site }))
  const canlidaYokModel = [...new Set(sonucOlcu.satirlar.filter((s) => s.sinif === 'CANLIDA_YOK').map((s) => s.sku))].sort()
  return { hucre: hucreler.length, sayim: sonucOlcu.sayim, istisnaKayit: istisna.length, istisnaKullanilmayan: istisna.length - kullanilan, dayanakUyarisi: uyari, FARKLI: sat('FARKLI'), SITE_BOS: sat('SITE_BOS'), canlidaYokModel }
}
const olcu = process.argv.includes('--olcu') ? await olcuBolumu() : null

// KTL-354: müşterinin ürün sayfasında gördüğü öbür teknik alanlar (föy + kart-dili ↔ UnoPIM ↔ canlı); alan başına aynı / farklı / boş / ölçülemedi. Yazım yok.
const ALAN_SATIR_SINIRI = 5000
function alanBolumu() {
  if (!proto) return onkosul('--alanlar yalnız kalıcı prototip kopyasıyla çalışır (--icerik ile verilemez)')
  const hucreler = foyHucreleri(proto.teknikDegerler, proto.kartDili)
  const alanSatirlari = alanKarsilastir(hucreler, unopim, canli)
  const ozet = alanOzetle(alanSatirlari)
  // toplam kapısı ham dosyadan BAĞIMSIZ sayılan hücre sayısıyla da karşılaştırılır (foyHucreleri'nin kendi çıktısıyla değil)
  const beklenen = beklenenHucreSayisi(proto.teknikDegerler, proto.kartDili)
  const ihlal = alanToplamKontrol(ozet, hucreler.length, beklenen)
  // BOZMA: alan başına; temizde "aynı" olan her alan bozulunca aynı kaybetmeli (tek-parça sayım karşılaştırması bir alanın körlüğünü saklardı)
  if (BOZMA) for (const a of alanBozmaKorlari(ozet, alanOzetle(alanKarsilastir(alanBozmaUygula(hucreler), unopim, canli)))) ihlal.push(`BOZMA TESTİ KÖR (alanlar): ${a} bozulunca "aynı" sayısı azalmadı`)
  const hukumSayim = {}
  for (const s of alanSatirlari) hukumSayim[s.hukum] = (hukumSayim[s.hukum] ?? 0) + 1
  // listede yalnız "aynı olmayan" değil, "aynı ama farklı alan / kısmi" satırlar da bulunur (müşteri başka değer görüyor olabilir)
  const listelenecek = alanSatirlari.filter((s) => s.durum !== 'ayni' || s.farkliAlan || s.kismi)
  return {
    hucre: hucreler.length, beklenenHucre: beklenen, ozet, hukumSayim, ihlal,
    foyKartCakisma: foyCakismalari(proto.teknikDegerler, proto.kartDili), atlanan: atlananSayilari(proto.teknikDegerler, proto.kartDili),
    satirlar: listelenecek.slice(0, ALAN_SATIR_SINIRI), satirToplam: listelenecek.length, kirpildi: listelenecek.length > ALAN_SATIR_SINIRI,
  }
}
const alanlar = process.argv.includes('--alanlar') ? alanBolumu() : null

// KTL-342: paket adayları ve "elle bakılacak" (yalnız prototip kaynağında; paket yalnız --paket-uret ile yazılır)
const adaylar = proto ? paketSatirlari(temiz.satirlar, { canli, elenmis, gosterilen: gosterilenDegerler(proto.teknikDegerler, proto.kartDili) }) : null
const kapsam = alanKapsami({ unopim, canli, teknikDegerler: proto?.teknikDegerler, kartDili: proto?.kartDili, dosyalar })

const liste = (sinif, sinir = 2000) => temiz.satirlar.filter((r) => r.sinif === sinif).slice(0, sinir).map(({ dosya, kod, sku, alan, nokta, icerik, unopim: u, canli: c, sebep, siteAlan, siteDeger, baskaAlan }) => ({ dosya, kod, sku, alan, nokta, icerik, unopim: u, canli: c, sebep, siteAlan, siteDeger, baskaAlan }))
const cikti = {
  tarih: new Date().toISOString(),
  kaynak: { tur: kaynakTuru, klasor: PROTOTIP ?? KLASOR, dosya: dosyalar.length, surum: kopya.surum, surumle_tutmayan: kopya.tutmayan, kaynak_dosyalar: kaynakDosyalar },
  olcu,
  alanlar,
  unopim: { ...unopimKaynagi, sku: unopim.size },
  canli: { sku: canli.size },
  elenmis: elenmis ? { hucre: elenmis.size } : null,
  atlanan: { ...atlanan, dNesnesiYok: atlanan.dNesnesiYok.length },
  bolumler,
  ...kapsam,
  paket_adayi: adaylar?.satirlar.length ?? null,
  elle_bakilacak: adaylar?.elle.slice(0, 2000) ?? null,
  ozet: { kaynakSatir: satirlar.length, sayim: temiz.sayim, yalnizCanlida: d.length, siteUyumsuz, toplamIhlali },
  A1: liste('A1'), A2: liste('A2'), GOSTERILMIYOR: liste('GOSTERILMIYOR'), B: liste('B'), C: liste('C'), E: liste('E'), UNOPIM_FARKLI: liste('UNOPIM_FARKLI'), UNOPIM_BOS: liste('UNOPIM_BOS'), D: d.slice(0, 500),
}
if (arg('--cikti')) writeFileSync(arg('--cikti'), JSON.stringify(cikti, null, 1))
console.log(JSON.stringify({ kaynak: kaynakTuru, surum: kopya.surum, dosya: dosyalar.length, atlanan: cikti.atlanan, ozet: cikti.ozet, elenmis: cikti.elenmis, olcu: olcu ? { hucre: olcu.hucre, sayim: olcu.sayim, istisnaKullanilmayan: olcu.istisnaKullanilmayan } : null }))
if (bolumler) for (const s of bolumOzetSatirlari(bolumler)) console.log(s)
if (alanlar) {
  console.log(`alanlar (KTL-354): ${alanlar.hucre} hücre (bağımsız sayım ${alanlar.beklenenHucre}), ${Object.keys(alanlar.ozet).length} alan; hüküm: ${JSON.stringify(alanlar.hukumSayim)}`)
  console.log(`alanlar: föy ile kart-dili çakışması ${alanlar.foyKartCakisma.length} hücre; atlanan: ${JSON.stringify(alanlar.atlanan)}; listede ${alanlar.satirlar.length}/${alanlar.satirToplam}${alanlar.kirpildi ? ' (KIRPILDI, tam liste için sınırı yükselt)' : ''}`)
}
if (!elenmis) console.log('UYARI: --elenmis verilmedi: A1 üretilmedi, canlı boş satırlar A2 olarak listelendi')

if (alanlar?.ihlal.length) { for (const i of alanlar.ihlal) console.error(`KIRMIZI: alan kapısı: ${i}`); process.exit(1) }
if (toplamIhlali.length) { console.error(`KIRMIZI: toplam kapısı: ${toplamIhlali.join('; ')}`); process.exit(1) }
if (BOZMA) {
  const kor = JSON.stringify(sonuc.sayim) === JSON.stringify(temiz.sayim)
  if (kor) { console.error('BOZMA TESTİ KÖR: bozulan kaynak değerleri sınıf sayımını değiştirmedi'); process.exit(1) }
  console.log('bozma testi: bozulan değerler yakalandı (sınıf sayımı değişti)')
  process.exit(0)
}
console.log(`karşılaştırılan alanlar: ${kapsam.karsilastirilan_alanlar.join(', ')}; karşılaştırılmayan (canlı ${kapsam.karsilastirilmayan_alanlar.canli.length}, UnoPIM ${kapsam.karsilastirilmayan_alanlar.unopim.length}, prototip ${kapsam.karsilastirilmayan_alanlar.prototip.length}) raporda`)
if (adaylar) console.log(`paket adayı: ${adaylar.satirlar.length} satır, elle bakılacak: ${adaylar.elle.length}`)

// KTL-342: paket üretimi (yazım yok; dosya ve ekran çıktısı)
if (PAKET_KAPALI) console.log(`PAKET ÜRETİLMEDİ: --bayat-saat ${BAYAT_SAAT} varsayılan ${VARSAYILAN_BAYAT_SAAT} saatten gevşek; paket bayrakları kabul edilmez, yalnız rapor verildi`)
else if (PAKET && !adaylar.satirlar.length) console.log('PAKET ÜRETİLMEDİ: pakete girecek satır yok (elle bakılacak listesi raporda)')
else if (PAKET) {
  const tamYol = (d) => (d.startsWith('veri/') ? join(PROTOTIP, d) : join(PROTOTIP, 'veri', 'icerik', d))
  const kaynaklar = [...new Set([...adaylar.dosyalar, ...proto.dosyalar])].sort().map(tamYol)
  kaynaklar.push(resolve(unopimKaynagi.dosya))
  const paket = paketKur({
    ad: PAKET.ad,
    onayNo: PAKET.onayNo,
    aciklama: `veri-farki-uret.mjs ile üretildi (KTL-342): prototip ${kopya.surum}, UnoPIM döküm dosyası tarihi ${unopimKaynagi.cekim} (dosya tarihi; içerik tarihi bilinmiyor).${adaylar.satirlar.filter((s) => s.beklenen_eski === null).length} boş hücre doldurma, ${adaylar.satirlar.filter((s) => s.beklenen_eski !== null).length} dolu değer düzeltmesi (UnoPIM = prototip). Elle bakılacak ${adaylar.elle.length} satır pakette değil. UnoPIM'e yazım yok.`,
    kaynakDosyalar: kaynaklar.map((yol) => ({ yol: yol.replace(/\\/g, '/'), sha256: dosyaOzeti(yol) })),
    satirlar: adaylar.satirlar,
  })
  const ihlal = paketIhlalleri(paket)
  console.log(`paket ihlali: ${ihlal.length}`)
  if (ihlal.length) { for (const i of ihlal.slice(0, 20)) console.error(`KIRMIZI: ${i}`); process.exit(1) }
  mkdirSync(dirname(PAKET.yol), { recursive: true })
  writeFileSync(PAKET.yol, `${JSON.stringify(paket, null, 2)}\n`, { flag: 'wx' })
  console.log(`paket yazıldı: ${PAKET.yol} (${paket.satirlar.length} satır, ${paket.beklenen_hedef} hedef)`)
  // Depo herkese açık: ev dizini altındaki mutlak yol kullanıcı adını taşır. Paket değiştirilmez (yazıcının özet kapısı bozulmasın), yalnız uyarılır ve sayılır.
  const evAltinda = paket.kaynak_dosyalar.filter((k) => { const g = relative(homedir(), k.yol); return !g.startsWith('..') && !isAbsolute(g) }).length
  if (evAltinda) console.log(`UYARI: ${evAltinda} kaynak dosya yolu ev dizini altında: paket depoya konmadan önce kaynak dosyalar C:/tmp/<sabit> altına kopyalanıp yollar değiştirilmeli; kullanıcı adı sızar`)
  if (arg('--cikti')) writeFileSync(arg('--cikti'), JSON.stringify({ ...cikti, paket: { yol: PAKET.yol, satir: paket.satirlar.length, hedef: paket.beklenen_hedef, ev_dizini_altinda_kaynak_yolu: evAltinda } }, null, 1))
  console.log(`kuru koşu için: node --env-file=<.env> scripts/db/product-data/veri-paketi-yaz.mjs --paket ${PAKET.ad} --cikti <dizin>`)
  console.log(`onayli-ozetler.json için eklenecek satır (bu araç EKLEMEZ): "${PAKET.onayNo}": "${dosyaOzeti(PAKET.yol)}"`) // LF normalleştirmeli özet: yazıcının paketOzeti ile aynı (testli)
}
if (SIKI && (temiz.sayim.B || temiz.sayim.UNOPIM_FARKLI || siteUyumsuz)) {
  console.error(`KIRMIZI (--siki): ${temiz.sayim.B} dolu-farklı (B), ${temiz.sayim.UNOPIM_FARKLI} UnoPIM farklı, ${siteUyumsuz} site okuma uyumsuzluğu`)
  process.exit(1)
}
if (SIKI && olcu && (olcu.sayim.FARKLI || olcu.sayim.SITE_BOS || olcu.istisnaKullanilmayan)) {
  console.error(`KIRMIZI (--siki, ölçü): ${olcu.sayim.FARKLI} farklı, ${olcu.sayim.SITE_BOS} sitede boş, ${olcu.istisnaKullanilmayan} kullanılmayan istisna kaydı`)
  process.exit(1)
}
console.log('RAPOR TAMAM (veritabanlarına yazım yok)')
