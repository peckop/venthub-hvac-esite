#!/usr/bin/env node
/**
 * KTL-141 · Katalog paketini kurar ve YEREL GÖLGE veritabanına katalog_yukle ile sırayla yükler (kuru koşu).
 * Canlıya ve UnoPIM'e YAZMAZ, ağa çıkmaz: tek hedef `docker exec <konteyner> psql`. Cetvel: pim-hatti-standard.md.
 *
 * Kullanım:
 *   node scripts/icerik-hatti/katalog-m2-golge.mjs --kaynak <design-klasoru> --unopim <urunler.json> \
 *     --cikti <klasor> [--konteyner vh-golge-ktl141] [--db golge_ktl141] [--gizli-egri VRT-1,VRT-2]
 * Gölge: node scripts/db/golge-kur.mjs --konteyner <konteyner> --ad <db> ve tenants satırı (KIRACI).
 * Çıktı: <cikti>/paket.json (atıflı satırlar), rapor.json (tablo başına özet + hatalar), rapor.md.
 * Çıkış: 0 = hata yok · 1 = hatalı ya da atlanan satır var · 2 = ölçülemedi.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import * as K from './katalog-m2-paket-kurallar.mjs'

const KIRACI = '11111111-1111-1111-1111-111111111111'
const arg = (ad, vars) => {
  const i = process.argv.indexOf(`--${ad}`)
  return i > -1 ? process.argv[i + 1] : vars
}
const KAYNAK = arg('kaynak')
const UNOPIM = arg('unopim')
const CIKTI = arg('cikti')
const KONTEYNER = arg('konteyner', 'vh-golge-ktl141')
const DB = arg('db', 'golge_ktl141')
const gizliEgri = new Set((arg('gizli-egri', '') || '').split(',').filter(Boolean))
const dur = (m) => { console.error(`ÖLÇÜLEMEDİ: ${m}`); process.exit(2) }
if (!KAYNAK || !UNOPIM || !CIKTI) dur('--kaynak, --unopim ve --cikti zorunlu')
if (!/golge/.test(KONTEYNER) || !/^golge/.test(DB)) dur('hedef yalnız gölge olabilir')

const oku = (ad) => {
  try { return JSON.parse(readFileSync(join(KAYNAK, ad), 'utf8')) } catch (e) { return dur(`${ad}: ${e.message}`) }
}
const katalog = oku('katalog-2026-10-04.json')
const adres = oku('adres.json')
const grupDosyasi = oku('katalog-grup-2026-11-24b.json')
const sozluk = oku('ozellik-sozlugu-2026-10-04.json')
const markaBilgi = oku('marka-bilgi.json')
const sss = oku('grup-sss.json')
const uyg = oku('uygulama-alani.json')
const etiket = oku('seri-uygulama-etiket.json')
const urunler = JSON.parse(readFileSync(UNOPIM, 'utf8'))

// Eğri etiketi anahtarları Design sözlüğünde yok (ALT-251): paket ekler.
const EK_OZELLIK = {
  // Aşağıdaki beş anahtar da Design sözlüğünde yok (10 Aralık kuru koşu bulgusu). `--sozluk-eksiksiz` ile paket ekler
  // (kalan hataları görmek için); bayraksız koşu sözlük açığını olduğu gibi raporlar.
  ...(process.argv.includes('--sozluk-eksiksiz') ? {
    pq_curve: { tr: 'Basınç-debi eğrisi', en: 'Pressure-flow curve', grup: 'performans', sira: 89, bicim: 'metin' },
    max_pressure_pa: { tr: 'Basınç (en çok)', en: 'Max. pressure', grup: 'performans', sira: 92, birim: 'Pa', bicim: 'say' },
    noise_lpa_3m_casing_db: { tr: 'Ses basıncı, gövde 3 m', en: 'Sound pressure, casing 3 m', grup: 'performans', sira: 93, birim: 'dB(A)', bicim: 'say' },
    thermal_efficiency_curve: { tr: 'Isıl verim eğrisi', en: 'Thermal efficiency curve', grup: 'performans', sira: 94, bicim: 'metin' },
    discharge_velocity_curve: { tr: 'Üfleme hızı eğrisi', en: 'Discharge velocity curve', grup: 'performans', sira: 95, bicim: 'metin' },
  } : {}),
  pq_curve_kaynak: { tr: 'Eğri kaynağı', en: 'Curve source', grup: 'performans', sira: 90, bicim: 'metin' },
  pq_curve_kaynak_ref: { tr: 'Eğri kaynak atfı', en: 'Curve source reference', grup: 'performans', sira: 91, bicim: 'metin' },
}

const s = K.sozlukSatirlari(sozluk, EK_OZELLIK)
const marka = K.markaSatirlari(katalog, adres, markaBilgi)
const kat = K.kategoriSatirlari(grupDosyasi, adres, katalog)
const ustAile = K.ustAileSatirlari(adres, marka)
const aile = K.aileSatirlari(katalog, adres, kat.aileKategori, oku('kart-dili-veri-2026-10-23.json'))
const aileKodlari = new Set(aile.satirlar.map((a) => a.kod))
const model = K.modelSatirlari(urunler, katalog, adres, { ...sozluk.ozellik, ...EK_OZELLIK }, gizliEgri)
const gorsel = K.gorselSatirlari(model.satirlar.map((m) => m.sku), katalog)
const kategoriKodlari = new Set([...kat.kademe1, ...kat.kademe2].map((k) => k.kod))
const sssP = K.sssSatirlari(sss, kategoriKodlari)
const u = K.uygulamaSatirlari(uyg, etiket, aileKodlari, {}, kat.aileKategori)

const ADIMLAR = [
  ['katalog_ozellik_grup', s.grup], ['katalog_ozellik', s.ozellik], ['katalog_ozellik_deger', s.deger], ['katalog_marka', marka],
  ['katalog_kategori', kat.kademe1], ['katalog_kategori', kat.kademe2], ['katalog_kategori_baglanti', kat.baglanti],
  ['katalog_ust_aile', ustAile], ['katalog_aile', aile.satirlar], ['katalog_kategori_aile_baglanti', kat.aileBaglanti],
  ['katalog_kategori_sss', sssP.satirlar], ['katalog_model', model.satirlar], ['katalog_model_gorsel', gorsel.satirlar],
  ['katalog_model_kademe', model.kademeler], ['uygulama_kumesi', u.kume], ['uygulama_alani', u.alan], ['uygulama_bolumu', u.bolum],
  ['uygulama_bolum_kalemi', u.kalem], ['katalog_aile_uygulama', u.aileUyg], ['uygulama_mahal', u.mahal], ['uygulama_mahal_parca', u.parca],
]

const atlanan = [
  ...aile.atlanan.map((x) => ({ tablo: 'katalog_aile', ...x })), ...model.atlanan.map((x) => ({ tablo: 'katalog_model', ...x })),
  ...gorsel.atlanan.map((x) => ({ tablo: 'katalog_model_gorsel', ...x })), ...sssP.atlanan.map((x) => ({ tablo: 'katalog_kategori_sss', ...x })),
  ...u.atlanan.map((x) => ({ tablo: 'uygulama', ...x })), ...kat.atlanan.map((x) => ({ tablo: 'katalog_kategori_baglanti', ...x })),
]

// --yalniz-paket: veritabanı (Docker) istemeden paket.json üretir; canlı betiğin girdisi budur.
if (process.argv.includes('--yalniz-paket')) {
  mkdirSync(CIKTI, { recursive: true })
  writeFileSync(join(CIKTI, 'paket.json'), JSON.stringify(ADIMLAR.map(([tablo, satirlar]) => ({ tablo, satirlar }))))
  const gorselli = new Set(gorsel.satirlar.map((g) => g.model_id.anahtar.join('/')))
  writeFileSync(join(CIKTI, 'atlanan.json'), JSON.stringify(atlanan, null, 1))
  const tabloBasina = atlanan.reduce((t, x) => ({ ...t, [x.tablo]: (t[x.tablo] ?? 0) + 1 }), {})
  console.log(`atlanan ${atlanan.length} ${JSON.stringify(tabloBasina)}`)
  console.log(`model ${model.satirlar.length} · görselsiz model ${model.satirlar.filter((m) => !gorselli.has(m.sku)).length} · eğri kademesi ${model.kademeler.length} · gizlenen eğri SKU ${gizliEgri.size}`)
  process.exit(0)
}

function psql(sql) {
  return execFileSync('docker', ['exec', '-i', KONTEYNER, 'psql', '-U', 'postgres', '-d', DB, '-At', '-q', '-v', 'ON_ERROR_STOP=1'], {
    input: sql, encoding: 'utf8', maxBuffer: 1 << 27,
  })
}
const dolar = (v) => `$ktl$${JSON.stringify(v)}$ktl$`

// Atıf çözümü: tablo başına iş anahtarı → id.
const KIMLIK_SQL = {
  katalog_ozellik: 'anahtar', katalog_marka: 'kod', katalog_kategori: 'kod', katalog_ust_aile: 'kod', katalog_aile: 'kod', katalog_model: 'sku',
  uygulama_kumesi: 'kod', uygulama_alani: 'kod', uygulama_mahal: 'kod',
  uygulama_bolumu: "(select a.kod from public.uygulama_alani a where a.id = t.alan_id) || '/' || t.kod",
}
const kimlik = {}
function kimlikYukle(tablo) {
  const cikti = psql(`select coalesce(jsonb_object_agg(${KIMLIK_SQL[tablo]}, t.id), '{}'::jsonb) from public.${tablo} t where t.tenant_id = '${KIRACI}';`)
  kimlik[tablo] = JSON.parse(cikti.trim())
}
function coz(satir) {
  const yeni = {}
  const eksik = []
  for (const [k, v] of Object.entries(satir)) {
    if (v && typeof v === 'object' && v.$ref) {
      if (!kimlik[v.$ref]) kimlikYukle(v.$ref)
      const id = kimlik[v.$ref][v.anahtar.join('/')]
      if (!id) eksik.push(`${k}: ${v.$ref} "${v.anahtar.join('/')}" yok`)
      yeni[k] = id || null
    } else if (v !== null) yeni[k] = v
  }
  return { yeni, eksik }
}

const rapor = []
const hatalar = []
for (const [tablo, satirlar] of ADIMLAR) {
  const hazir = []
  let atif = 0
  for (const satir of satirlar) {
    const { yeni, eksik } = coz(satir)
    const ad = satir.sku || satir.kod || satir.anahtar || Object.values(satir).map((v) => v?.anahtar?.join('/') ?? v).slice(0, 2).join(' · ')
    if (eksik.length) { atif++; hatalar.push({ tablo, anahtar: ad, hatalar: eksik }); continue }
    hazir.push({ ad, yeni })
  }
  const oz = { tablo, gelen: satirlar.length, atif_yok: atif, ekle: 0, guncelle: 0, degismez: 0, hata: 0 }
  // Hata tek satırda bile çağrının tamamını düşürür: önce önizle, temiz satırları sonra yükle.
  for (let i = 0; i < hazir.length; i += 400) {
    const parca = hazir.slice(i, i + 400)
    let temiz = parca
    // Rapor en çok 50 hatalı satır döner: temiz kalana kadar önizle, sonra yaz.
    let yaz = false
    for (let tur = 0; tur < 60 && temiz.length; tur++) {
      const sql = `select set_config('request.jwt.claims', '{"role":"service_role"}', false);\n` +
        `select public.katalog_yukle('${KIRACI}', '${tablo}', ${dolar(temiz.map((x) => x.yeni))}::jsonb, 'unopim_paketi', ${yaz ? 'false' : 'true'});`
      let r
      try { r = JSON.parse(psql(sql).trim().split('\n').pop()) } catch (e) {
        hatalar.push({ tablo, anahtar: `parça ${i}`, hatalar: [String(e.stderr || e.message).split('\n').slice(0, 3).join(' ')] })
        oz.hata += temiz.length
        temiz = []
        break
      }
      if (yaz) {
        oz.ekle += r.ozet?.ekle ?? 0; oz.guncelle += r.ozet?.guncelle ?? 0; oz.degismez += r.ozet?.degismez ?? 0
        if (r.ozet?.hata) hatalar.push({ tablo, anahtar: `parça ${i} yazım`, hatalar: [JSON.stringify(r.hatalar ?? r.satirlar ?? r).slice(0, 600)] })
        break
      }
      const kotu = new Set()
      ;(r.satirlar || []).forEach((x, n) => {
        if (x.hatalar?.length) {
          const sira = Number.isInteger(x.sira) ? x.sira - 1 : n // rapor sırası 1'den başlar
          kotu.add(sira)
          hatalar.push({ tablo, anahtar: temiz[sira]?.ad, hatalar: x.hatalar })
        }
      })
      oz.hata += kotu.size
      temiz = temiz.filter((_, n) => !kotu.has(n))
      if (!kotu.size) yaz = true
    }
  }
  delete kimlik[tablo]
  rapor.push(oz)
  console.log(JSON.stringify(oz))
}

mkdirSync(CIKTI, { recursive: true })
writeFileSync(join(CIKTI, 'paket.json'), JSON.stringify(ADIMLAR.map(([tablo, satirlar]) => ({ tablo, satirlar }))))
writeFileSync(join(CIKTI, 'rapor.json'), JSON.stringify({ rapor, hatalar, atlanan }, null, 1))
console.log(`hata satırı ${hatalar.length} · atlanan ${atlanan.length}`)
process.exit(hatalar.length || atlanan.length ? 1 : 0)
