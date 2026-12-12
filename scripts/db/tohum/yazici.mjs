#!/usr/bin/env node
/**
 * URN-188 D5 — adres tohumunu GÖLGE veritabanına yazar (`katalog_yukle`, M2). Saf satır üreticisi `adres-tohum.mjs`'tedir;
 * burada yalnız: iki KAPI, kimlik çözümü, parçalama ve "önce kuru koşu, sonra yazım".
 *
 * Kullanım (gölge zaten kuruluysa; kurarken `golge-kur.mjs --tohum`):
 *   node scripts/db/tohum/yazici.mjs --konteyner <docker-konteyneri> --ad <golge-veritabani> [--kuru] [--kiraci <uuid>]
 *   node scripts/db/tohum/yazici.mjs --url <yerel-baglanti-adresi> [--kuru]     (psql gerekir)
 * Çıkış: 0 = yazıldı (ya da --kuru ile doğrulandı) · 1 = veri reddedildi (kuru koşu ya da yazım) · 2 = kapı REDDETTİ ya da ÖLÇÜLEMEDİ
 * (Docker/psql yok, konteyner ayakta değil). `golge-kur.mjs` sözleşmesiyle aynı: 2, "atlanmış" ile aynı şey DEĞİLDİR.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * İKİ KAPI (ikisi de HİÇBİR SQL koşmadan önce)
 * ══════════════════════════════════════════════════════════════════════════════
 * 1. KİRACI: `p_tenant_id` yalnız varsayılan kiracı olabilir. Sebep: anon vitrin okuması `jwt_tenant_id()` ile kiracı
 *    süzer ve claim yokken varsayılan kiracıya düşer (M1); başka kiracıya yazılan satır SESSİZCE boş vitrin verir.
 * 2. BAĞLANTI: yalnız yerel gölge. URL ise ana makine döngü adresi (localhost, 127.0.0.1, [::1], *.localhost) olmalı;
 *    libpq'nin ana makineyi ezen sorgu parametreleri (host, hostaddr, service...) ve çoklu ana makine reddedilir.
 *    Veritabanı adı gölge adı olmalı (adında "golge" geçer; postgres, _supabase, şablonlar REDDEDİLİR). Docker kipinde
 *    konteyner adı bayrak olamaz. supabase.co, havuz uç noktası ve prod ref ayrıca adıyla reddedilir (allowlist zaten yeterli;
 *    ileti nedeni açık yazsın diye).
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * ⚠ PAKET YAZICI `durum` VE `sira` YAZAMAZ (M2: panel kolonları) -> tohum satırları TASLAK doğar. Anon vitrin okuması
 * yalnız `durum = 'yayinda'` satırı görür; tohum yazıldı diye vitrin DOLMAZ. Yayına alma panel yolu ve kardeş tablolar
 * (model görseli, seri-uygulama etiketi) ister; bu dilimin işi değil.
 * ⚠ `service_role` claim'i oturum ayarıyla (`request.jwt.claims`) verilir: bu SADECE gölgede anlamlıdır; kapı 2 bunu
 *   canlıya karşı kullanılamaz kılar.
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { adresJsonOku, tohumSatirlari } from './adres-tohum.mjs'

export const VARSAYILAN_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
/** M2 `katalog_yetki_coz` kapalı listesindeki PAKET kaynaklarından biri (service_role ister). */
const PAKET_KAYNAGI = 'katalog_betigi'
/** M2 satır tavanı paket sınıfında 500, gövde tavanı 4 MB: ikisinin altında kalacak parça boyu. */
const PARCA_BOYU = 400
const GOVDE_TAVANI_BAYT = 4 * 1024 * 1024 - 64 * 1024
const DOLAR_ETIKETI = '$tohum$'

/** Yazılabilir tablolar: SQL kimliği YALNIZ bu listeden gelir (kimlikler parametrelenemez). */
const YAZILABILIR = new Set(['katalog_marka', 'katalog_kategori', 'katalog_kategori_baglanti', 'katalog_ust_aile', 'katalog_aile', 'katalog_model'])
/** Atıf (ebeveyn kimliği) çözülen tablolar ve iş anahtarı kolonları. */
const ATIF_TABLOLARI = { katalog_marka: 'kod', katalog_kategori: 'kod', katalog_ust_aile: 'kod', katalog_aile: 'kod' }
const YASAK_KOLONLAR = ['id', 'tenant_id']

const UUID_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const VERITABANI_DESENI = /^[a-z_][a-z0-9_]{0,62}$/
const KONTEYNER_DESENI = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/
const KORUMALI_VERITABANLARI = new Set(['postgres', '_supabase', 'template0', 'template1'])
const YEREL_ANA_MAKINELER = new Set(['localhost', '127.0.0.1', '[::1]'])
const IZINLI_SORGU = new Set(['sslmode', 'connect_timeout', 'application_name'])

export class KapiHatasi extends Error {
  constructor(mesaj) {
    super(mesaj)
    this.name = 'KapiHatasi'
  }
}

/** Altyapı ölçülemedi (Docker/psql yok, konteyner ayakta değil): veri hatası DEĞİL. */
export class OlcemediHatasi extends Error {
  constructor(mesaj) {
    super(mesaj)
    this.name = 'OlcemediHatasi'
  }
}

// ── KAPI 1: KİRACI ───────────────────────────────────────────────────────────
export function kiraciKapisi(kiraci) {
  const k = typeof kiraci === 'string' ? kiraci.trim().toLowerCase() : ''
  if (!UUID_DESENI.test(k)) throw new KapiHatasi(`kiraci kapisi: gecerli bir uuid degil: ${JSON.stringify(String(kiraci)).slice(0, 60)}`)
  if (k !== VARSAYILAN_KIRACI) {
    throw new KapiHatasi(
      `kiraci kapisi: ${k} varsayilan kiraci degil (${VARSAYILAN_KIRACI}). Anon vitrin yalniz varsayilan kiraciyi gorur; baska kiraciya yazmak sessiz bos vitrin verir.`,
    )
  }
  return k
}

// ── KAPI 2: BAĞLANTI ─────────────────────────────────────────────────────────
function golgeAdiKapisi(ad) {
  if (typeof ad !== 'string' || !VERITABANI_DESENI.test(ad)) {
    throw new KapiHatasi(`baglanti kapisi: veritabani adi [a-z0-9_] ve en cok 63 karakter olmali: ${JSON.stringify(String(ad)).slice(0, 80)}`)
  }
  if (KORUMALI_VERITABANLARI.has(ad)) throw new KapiHatasi(`baglanti kapisi: "${ad}" kume altyapisi, golge degil`)
  if (!ad.includes('golge')) throw new KapiHatasi(`baglanti kapisi: "${ad}" golge adi degil (adinda "golge" gecmeli)`)
  return ad
}

function urlKapisi(url) {
  let u
  try {
    u = new URL(url)
  } catch {
    throw new KapiHatasi('baglanti kapisi: URL ayristirilamadi')
  }
  if (u.protocol !== 'postgres:' && u.protocol !== 'postgresql:') throw new KapiHatasi(`baglanti kapisi: sema postgres/postgresql degil: ${u.protocol}`)
  const ana = u.hostname.toLowerCase()
  if (/supabase\.(co|com|net|in)$/.test(ana) || /pooler/.test(ana) || /^db\.[a-z]{20}\./.test(ana)) {
    throw new KapiHatasi(`baglanti kapisi: CANLI Supabase ana makinesi reddedildi: ${ana}`)
  }
  if (!YEREL_ANA_MAKINELER.has(ana) && !ana.endsWith('.localhost')) {
    throw new KapiHatasi(`baglanti kapisi: ana makine yerel degil: ${JSON.stringify(ana).slice(0, 80)}`)
  }
  for (const anahtar of u.searchParams.keys()) {
    if (!IZINLI_SORGU.has(anahtar)) throw new KapiHatasi(`baglanti kapisi: sorgu parametresi izinli degil (ana makineyi ezebilir): ${anahtar}`)
  }
  let ad
  try {
    ad = decodeURIComponent(u.pathname.replace(/^\//, ''))
  } catch {
    throw new KapiHatasi('baglanti kapisi: veritabani adi cozulemedi')
  }
  return { tur: 'url', url: u.href, veritabani: golgeAdiKapisi(ad) }
}

/** Hedef yalnız yerel gölge olabilir. `{url}` ya da `{konteyner, veritabani}`; ikisi birden belirsizdir. */
export function baglantiKapisi({ url, konteyner, veritabani } = {}) {
  if (url !== undefined && (konteyner !== undefined || veritabani !== undefined)) {
    throw new KapiHatasi('baglanti kapisi: url ile konteyner/veritabani birlikte verilemez')
  }
  if (url !== undefined) return urlKapisi(url)
  if (konteyner === undefined && veritabani === undefined) throw new KapiHatasi('baglanti kapisi: hedef yok (--konteyner ve --ad ya da --url)')
  if (typeof konteyner !== 'string' || !KONTEYNER_DESENI.test(konteyner)) {
    throw new KapiHatasi(`baglanti kapisi: konteyner adi gecersiz: ${JSON.stringify(String(konteyner)).slice(0, 80)}`)
  }
  return { tur: 'docker', konteyner, veritabani: golgeAdiKapisi(veritabani) }
}

/** İki kapı birlikte; hiçbir SQL koşmaz. */
export function tohumOnKapi({ kiraci = VARSAYILAN_KIRACI, ...baglanti }) {
  return { kiraci: kiraciKapisi(kiraci), baglanti: baglantiKapisi(baglanti) }
}

// ── KOŞUCULAR (SQL metni -> stdout; zaman uyumlu) ────────────────────────────
const ALTYAPI_YOK = /failed to connect to the docker API|Cannot connect to the Docker daemon|No such container|is not running|could not connect to server|Connection refused|connection to server .* failed|psql: error: connection/i

/** stderr altyapı kaynaklı mı (ölçülemedi) yoksa SQL/veri hatası mı? Saf; sınanır. */
export function olcemediMi(stderr) {
  return ALTYAPI_YOK.test(String(stderr ?? ''))
}

function calistir(komut, args, sql, env) {
  const r = spawnSync(komut, args, { input: sql, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 900_000, env })
  if (r.error) throw new OlcemediHatasi(`${komut} calistirilamadi: ${r.error.message}`)
  if (r.status !== 0) {
    const hata = String(r.stderr ?? '').trim().slice(0, 600)
    throw olcemediMi(hata) ? new OlcemediHatasi(`${komut} baglanamadi: ${hata}`) : new Error(`${komut} cikis ${String(r.status)}: ${hata}`)
  }
  return r.stdout ?? ''
}

export function dockerArgumanlari({ konteyner, veritabani }) {
  return ['exec', '-i', konteyner, 'psql', '-U', 'postgres', '-d', veritabani, '-v', 'ON_ERROR_STOP=1', '-At', '-q']
}

/** libpq'nin ana makineyi dışarıdan değiştirebilen ortam değişkenleri temizlenir (URL kipinde). */
export function temizPsqlOrtami(env) {
  const kopya = { ...env }
  for (const ad of ['PGHOST', 'PGHOSTADDR', 'PGSERVICE', 'PGSERVICEFILE', 'PGPASSFILE']) delete kopya[ad]
  return kopya
}

export function urlArgumanlari(url) {
  return ['--dbname', url, '-v', 'ON_ERROR_STOP=1', '-At', '-q']
}

export function kosucuOlustur(baglanti) {
  if (baglanti.tur === 'docker') return (sql) => calistir('docker', dockerArgumanlari(baglanti), sql, process.env)
  return (sql) => calistir('psql', urlArgumanlari(baglanti.url), sql, temizPsqlOrtami(process.env))
}

// ── SQL ÜRETİMİ (kimlikler allowlist'ten, değerler yalnız doğrulanmış kiracı uuid'si ve dolar-etiketli JSON) ─────────────
const kiraciSql = (kiraci) =>
  `insert into public.tenants (id, name, subdomain, is_active) values ('${kiraci}', 'Default Tenant', 'default', true) on conflict (id) do nothing;\n`

const kimlikSql = (tablo, kiraci) =>
  `select coalesce(jsonb_object_agg(t.${ATIF_TABLOLARI[tablo]}, t.id), '{}'::jsonb) from public.${tablo} t where t.tenant_id = '${kiraci}';\n`

const yukleSql = (kiraci, tablo, yuk, kuru) =>
  `select set_config('request.jwt.claims', '{"role":"service_role"}', false);\n` +
  `select public.katalog_yukle('${kiraci}', '${tablo}', ${DOLAR_ETIKETI}${yuk}${DOLAR_ETIKETI}::jsonb, '${PAKET_KAYNAGI}', ${kuru ? 'true' : 'false'});\n`

/** Koşucu çıktısının SON dolu satırı JSON'dur (önceki satırlar `set_config` yankısı). */
function sonJson(metin, baglam) {
  const satirlar = String(metin).split('\n').map((s) => s.trim()).filter(Boolean)
  const son = satirlar.at(-1) ?? ''
  try {
    return JSON.parse(son)
  } catch {
    throw new Error(`tohum: ${baglam}: koşucu ciktisi JSON degil: ${JSON.stringify(son.slice(0, 120))}`)
  }
}

function atifVarMi(deger) {
  return deger !== null && typeof deger === 'object' && Object.hasOwn(deger, '$ref')
}

/** Hiçbir SQL koşmadan: tablo allowlist'i, atıf tabloları, yasak kolonlar, dolar etiketi. */
function onDogrula(adimlar) {
  if (!Array.isArray(adimlar) || adimlar.length === 0) throw new Error('tohum: adim yok')
  for (const adim of adimlar) {
    if (!YAZILABILIR.has(adim.tablo)) throw new Error(`tohum: tablo izinli degil: ${JSON.stringify(String(adim.tablo)).slice(0, 60)}`)
    if (!Array.isArray(adim.satirlar)) throw new Error(`tohum: ${adim.tablo}: satirlar dizi degil`)
    if (JSON.stringify(adim.satirlar).includes(DOLAR_ETIKETI)) throw new Error(`tohum: ${adim.tablo}: satir ${DOLAR_ETIKETI} etiketi tasiyor (SQL enjeksiyonu)`)
    for (const satir of adim.satirlar) {
      for (const kolon of YASAK_KOLONLAR) {
        if (Object.hasOwn(satir, kolon)) throw new Error(`tohum: ${adim.tablo}: satir ${kolon} tasiyor (sistem kolonu; kiraci yalniz parametreden gelir)`)
      }
      for (const deger of Object.values(satir)) {
        if (atifVarMi(deger) && !Object.hasOwn(ATIF_TABLOLARI, deger.$ref)) throw new Error(`tohum: ${adim.tablo}: atif tablosu izinli degil: ${String(deger.$ref)}`)
      }
    }
  }
}

function atiflariCoz(satirlar, kimlik) {
  const eksik = []
  const cozulmus = satirlar.map((satir) => {
    const yeni = {}
    for (const [kolon, deger] of Object.entries(satir)) {
      if (!atifVarMi(deger)) {
        yeni[kolon] = deger
        continue
      }
      const anahtar = Array.isArray(deger.anahtar) && deger.anahtar.length === 1 ? deger.anahtar[0] : null
      const id = anahtar === null ? undefined : kimlik[deger.$ref]?.[anahtar]
      if (typeof id === 'string' && UUID_DESENI.test(id)) yeni[kolon] = id
      else eksik.push(`${kolon} -> ${deger.$ref}:${String(anahtar)}`)
    }
    return yeni
  })
  return { cozulmus, eksik }
}

function redAyrintisi(tablo, rapor, evre) {
  const kotu = (rapor.satirlar ?? []).filter((s) => Array.isArray(s.hatalar) && s.hatalar.length > 0).slice(0, 5)
  const ayrinti = kotu.map((s) => `satir ${String(s.sira)} ${JSON.stringify(s.anahtar)}: ${s.hatalar.join('; ')}`).join(' | ')
  return `tohum: ${tablo} ${evre} REDDETTI (hata ${String(rapor.ozet?.hata ?? '?')}/${String(rapor.ozet?.toplam ?? '?')}): ${ayrinti || 'ayrinti yok'}`
}

/**
 * Adımları sırayla yazar. Her parça için ÖNCE `p_kuru_kosu=true`, hata yoksa `false` (aynı yük). Hata varsa o tablo ve
 * sonrası için yazım çağrısı YAPILMAZ. `yaz:false` yalnız doğrular (ebeveyni DB'de olmayan adımlar "atlandi" raporlanır).
 */
export function tohumuYaz({ adimlar, kiraci, kosucu, baglanti, yaz = true, parcaBoyu = PARCA_BOYU }) {
  const k = kiraciKapisi(kiraci)
  if (baglanti !== undefined) baglantiKapisi(baglanti)
  onDogrula(adimlar)

  kosucu(kiraciSql(k))
  const tablolar = []
  for (const adim of adimlar) {
    const toplam = adim.satirlar.length
    const kimlik = {}
    const atifTablolari = new Set(adim.satirlar.flatMap((s) => Object.values(s).filter(atifVarMi).map((d) => d.$ref)))
    for (const t of atifTablolari) kimlik[t] = sonJson(kosucu(kimlikSql(t, k)), `${t} kimlikleri`)
    const { cozulmus, eksik } = atiflariCoz(adim.satirlar, kimlik)
    if (eksik.length > 0) {
      const neden = `ebeveyn kimligi veritabaninda yok (${eksik.length} atif, ilk: ${eksik[0]})`
      if (yaz) throw new Error(`tohum: ${adim.tablo}: ${neden}. FK sirasi ya da onceki adim bozuk.`)
      tablolar.push({ tablo: adim.tablo, toplam, ekle: 0, guncelle: 0, degismez: 0, hata: 0, atlandi: neden })
      continue
    }
    const ozet = { tablo: adim.tablo, toplam, ekle: 0, guncelle: 0, degismez: 0, hata: 0 }
    for (let i = 0; i < cozulmus.length; i += parcaBoyu) {
      const yuk = JSON.stringify(cozulmus.slice(i, i + parcaBoyu))
      if (Buffer.byteLength(yuk, 'utf8') > GOVDE_TAVANI_BAYT) throw new Error(`tohum: ${adim.tablo}: parca ${String(i)} govde tavanini asiyor; parcaBoyu kucultulmeli`)
      const kuru = sonJson(kosucu(yukleSql(k, adim.tablo, yuk, true)), `${adim.tablo} kuru kosu`)
      if (kuru.ok !== true) throw new Error(redAyrintisi(adim.tablo, kuru, 'kuru kosu'))
      let sonuc = kuru
      if (yaz) {
        sonuc = sonJson(kosucu(yukleSql(k, adim.tablo, yuk, false)), `${adim.tablo} yazim`)
        if (sonuc.ok !== true || sonuc.yazildi !== true) throw new Error(redAyrintisi(adim.tablo, sonuc, 'yazim'))
      }
      for (const alan of ['ekle', 'guncelle', 'degismez', 'hata']) ozet[alan] += Number(sonuc.ozet?.[alan] ?? 0)
    }
    tablolar.push(ozet)
  }
  return { tablolar, yazildi: yaz }
}

/** adres.json -> satırlar -> kapılar -> yaz. `golge-kur.mjs --tohum` ve CLI bunu çağırır. */
export function tohumuGolgeyeYaz({ kok = process.cwd(), kiraci = VARSAYILAN_KIRACI, yaz = true, ...hedef }) {
  const { kiraci: k, baglanti } = tohumOnKapi({ kiraci, ...hedef })
  const uretim = tohumSatirlari(adresJsonOku(kok))
  const sonuc = tohumuYaz({ adimlar: uretim.adimlar, kiraci: k, kosucu: kosucuOlustur(baglanti), baglanti, yaz })
  return { ...sonuc, rapor: uretim.rapor }
}

/** Okunur özet satırları (konsol). */
export function ozetSatirlari({ tablolar, yazildi, rapor }) {
  const satirlar = tablolar.map((t) =>
    t.atlandi
      ? `  ${t.tablo}: ${t.toplam} satir ATLANDI (${t.atlandi})`
      : `  ${t.tablo}: ${t.toplam} satir · ekle ${t.ekle} · guncelle ${t.guncelle} · degismez ${t.degismez} · hata ${t.hata}`,
  )
  const y = rapor.yerTutucu
  satirlar.push(
    `  YER TUTUCU: marka.ad ${y.markaAd.length} (kod) · kategori.ad_tr ${y.kategoriAd.length} (kod) · seri.ad_tr ${y.aileAd} (kod) · model.ad_tr ${y.modelAd} (sku) · seri.kategori -> ${y.kategoriSatiri ?? '-'} ${y.aileKategori.length} seri`,
  )
  for (const a of rapor.atlanan) satirlar.push(`  URETILEMEDI: ${a.tablo} ${a.anahtar} — ${a.neden}`)
  satirlar.push(yazildi ? '  ⚠ satirlar TASLAK doner (durum/sira panel kolonu): anon vitrin okumaz' : '  kuru kosu: hicbir satir yazilmadi')
  return satirlar
}

// ── CLI ──────────────────────────────────────────────────────────────────────
function main(argv) {
  const arg = (ad) => {
    const i = argv.findIndex((x) => x === `--${ad}` || x.startsWith(`--${ad}=`))
    if (i === -1) return undefined
    return argv[i].includes('=') ? argv[i].split('=').slice(1).join('=') : argv[i + 1]
  }
  const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
  const hedef = arg('url') !== undefined ? { url: arg('url') } : { konteyner: arg('konteyner'), veritabani: arg('ad') }
  try {
    const sonuc = tohumuGolgeyeYaz({ kok, kiraci: arg('kiraci') ?? VARSAYILAN_KIRACI, yaz: !argv.includes('--kuru'), ...hedef })
    console.log(`adres-tohum: ${sonuc.yazildi ? 'YAZILDI' : 'KURU KOSU TAMAM'}`)
    for (const s of ozetSatirlari(sonuc)) console.log(s)
    process.exit(0)
  } catch (e) {
    const mesaj = e instanceof Error ? e.message : String(e)
    if (e instanceof KapiHatasi) {
      console.error(`adres-tohum: REDDEDILDI — ${mesaj}`)
      process.exit(2)
    }
    if (e instanceof OlcemediHatasi) {
      console.error(`adres-tohum: OLCEMEDI — ${mesaj}`)
      process.exit(2)
    }
    console.error(`adres-tohum: IHLAL — ${mesaj}`)
    process.exit(1)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2))
