#!/usr/bin/env node
/**
 * URN-188 D5 — adres tohumunu GÖLGE veritabanına yazar (`katalog_yukle`, M2). Saf satır üreticisi `adres-tohum.mjs`'tedir;
 * burada yalnız: iki KAPI, kimlik çözümü, parçalama ve "önce kuru koşu, sonra yazım".
 *
 * Kullanım (gölge zaten kuruluysa; kurarken `golge-kur.mjs --tohum`). YALNIZ Docker kipi vardır:
 *   node scripts/db/tohum/yazici.mjs --konteyner <docker-konteyneri> --ad <golge-veritabani> [--kuru] [--kiraci <uuid>]
 * ⛔ URL kipi YOKTUR (kaldırıldı): `--url` açık bir ret ve çıkış 2 verir. Sebep: libpq bağlantı adresindeki `#` ve sorgu
 * parçalarını parametre okur ve ana makineyi ezebilir; adres süzmek bu sınıfı kapatamadı (doğrulayıcı, 12 Aralık: `...@localhost/golge_x#?host=<uzak>`
 * kapıdan geçiyordu). `docker exec` bağlantısı konteynerin kendi unix soketidir: uzak ana makine kavramı yoktur.
 * Çıkış: 0 = TÜM satırlar yazıldı (ya da --kuru ile TÜM satırlar doğrulandı) · 1 = veri reddedildi (kuru koşu ya da yazım) ·
 * 2 = kapı REDDETTİ, ÖLÇÜLEMEDİ (Docker yok, konteyner ayakta değil) ya da --kuru KISMEN doğruladı. `golge-kur.mjs` sözleşmesiyle
 * aynı: 2, "atlanmış" ile aynı şey DEĞİLDİR.
 * ⚠ --kuru boş gölgede KISMİDİR: kategori, aile ve model satırları ebeveyn kimliği ister ve kuru koşu yazmadığı için kimlik
 * çıkmaz; o adımlar "atlandi" sayılır ve çıktı "KISMI: x/y satir doğrulandı" der. Kısmi doğrulama TAM doğrulama değildir:
 * çıkış 2 (ölçemedi sınıfı). 0 yalnız her satırın doğrulandığı koşuya aittir (ör. tohum bir kez yazıldıktan sonraki --kuru).
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * İKİ KAPI (ikisi de HİÇBİR SQL koşmadan önce)
 * ══════════════════════════════════════════════════════════════════════════════
 * 1. KİRACI: `p_tenant_id` yalnız varsayılan kiracı olabilir. Sebep: anon vitrin okuması `jwt_tenant_id()` ile kiracı
 *    süzer ve claim yokken varsayılan kiracıya düşer (M1); başka kiracıya yazılan satır SESSİZCE boş vitrin verir.
 * 2. BAĞLANTI: yalnız yerel gölge, Docker kipi. Veritabanı adı gölge adı olmalı (adında "golge" geçer; postgres, _supabase,
 *    şablonlar REDDEDİLİR); konteyner adı bayrak olamaz.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * ⚠ PAKET YAZICI `durum` VE `sira` YAZAMAZ (M2: panel kolonları) -> tohum satırları TASLAK doğar. Anon vitrin okuması
 * yalnız `durum = 'yayinda'` satırı görür; tohum yazıldı diye vitrin DOLMAZ. Yayına alma panel yolu ve kardeş tablolar
 * (model görseli, seri-uygulama etiketi) ister; bu dilimin işi değil.
 * ⚠ GÖLGEDE `auth.role()` claim OKUMAZ (`supabase/baselines/00_golge_onsoz.sql`: NULL dönen stub) ve M2 kapısı
 * (`katalog_yetki_coz`) `coalesce(auth.role(), '')` ister. Bu yüzden iki kapıdan SONRA, yazımdan ÖNCE `authRolSql()`
 * koşar: `request.jwt.claims` içindeki `role`ü okuyan bir yerine koyma (emsal: docs/audits/ktl141-paket-kuru-kosu-2026-12-10.md).
 * Canlıya yol AÇILMAZ: ifade `current_database()` adında "golge" geçmiyorsa İSTİSNA fırlatır ve yalnız gölge önsözünün
 * NULL stub'ını (ya da hiç tanımsız fonksiyonu) değiştirir; gerçek Supabase `auth.role()` fonksiyonuna dokunmaz. Gölgede
 * kalıcıdır (idempotent); claim verilmeyen oturumda eskisi gibi NULL döner.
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
const YAZILABILIR = new Set([
  'katalog_marka',
  'katalog_kategori',
  'katalog_kategori_baglanti',
  'katalog_ust_aile',
  'uygulama_alani',
  'katalog_aile',
  'katalog_aile_uygulama',
  'katalog_model',
  'katalog_model_gorsel',
])
/** Dışarıya açık, donmuş liste (yayın doğrulaması tablo adlarını YALNIZ buradan alır). */
export const YAZILABILIR_TABLOLAR = Object.freeze([...YAZILABILIR])
/** Atıf (ebeveyn kimliği) çözülen tablolar ve iş anahtarı kolonları. */
const ATIF_TABLOLARI = {
  katalog_marka: 'kod',
  katalog_kategori: 'kod',
  katalog_ust_aile: 'kod',
  uygulama_alani: 'kod',
  katalog_aile: 'kod',
  katalog_model: 'sku',
}
const YASAK_KOLONLAR = ['id', 'tenant_id']

const UUID_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const VERITABANI_DESENI = /^[a-z_][a-z0-9_]{0,62}$/
const KONTEYNER_DESENI = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/
const KORUMALI_VERITABANLARI = new Set(['postgres', '_supabase', 'template0', 'template1'])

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

/**
 * Hedef yalnız yerel gölge, Docker kipi: `{konteyner, veritabani}`. URL kipi KALDIRILDI: `url` anahtarı HER değerle
 * (boş dize ve undefined değerli anahtar dahil) reddedilir; kapı çıktısı (`{tur:'docker', konteyner, veritabani}`)
 * kendi kendine geri verilebilir (idempotent), bu yüzden `tur` yok sayılır.
 */
export function baglantiKapisi(hedef = {}) {
  if (Object.hasOwn(hedef, 'url')) {
    throw new KapiHatasi('baglanti kapisi: URL kipi YOK (kaldirildi: libpq `#` ve sorgu parcalariyla ana makineyi ezebilir); yalniz --konteyner ve --ad')
  }
  const { konteyner, veritabani } = hedef
  if (konteyner === undefined && veritabani === undefined) throw new KapiHatasi('baglanti kapisi: hedef yok (--konteyner ve --ad)')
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

/** Kapıdan geçmiş Docker hedefi için koşucu. Başka tür hedef yoktur (URL kipi kaldırıldı). */
export function kosucuOlustur(baglanti) {
  if (baglanti.tur !== 'docker') throw new KapiHatasi(`baglanti kapisi: koşucu yalniz docker hedefi icin: ${String(baglanti.tur)}`)
  return (sql) => calistir('docker', dockerArgumanlari(baglanti), sql, process.env)
}

// ── SQL ÜRETİMİ (kimlikler allowlist'ten, değerler yalnız doğrulanmış kiracı uuid'si ve dolar-etiketli JSON) ─────────────
/**
 * Gölgede `auth.role()` yerine koyma (B1). Gölge önsözü (supabase/baselines/00_golge_onsoz.sql) `auth.role()`ü NULL dönen
 * stub olarak tanımlar; M2 kapısı `coalesce(auth.role(), '')` ister, bu yüzden `request.jwt.claims` ayarı tek başına işe
 * yaramaz. Üç koruma, hepsi SQL İÇİNDE (koşucu yanlış hedefe bağlansa bile): (1) `current_database()` adında "golge" yoksa
 * İSTİSNA; (2) yalnız önsözün NULL stub'ı (ya da hiç tanımsız) değiştirilir, gerçek Supabase fonksiyonuna dokunulmaz;
 * (3) yalnız `auth.role()`: başka nesne yok. İki kapıdan SONRA koşar; canlıya yol açmaz.
 */
export function authRolSql() {
  return (
    `do $tohum_auth$\n` +
    `declare\n` +
    `  v_kaynak text;\n` +
    `begin\n` +
    `  if current_database() !~ 'golge' then\n` +
    `    raise exception 'tohum: auth.role() yerine koyma yalniz golge veritabaninda (su an: %)', current_database() using errcode = '42501';\n` +
    `  end if;\n` +
    `  select p.prosrc into v_kaynak from pg_proc p join pg_namespace n on n.oid = p.pronamespace\n` +
    `   where n.nspname = 'auth' and p.proname = 'role' and p.pronargs = 0;\n` +
    `  if v_kaynak is null or v_kaynak ~ 'null::text' then\n` +
    `    create or replace function auth.role() returns text language sql stable as $tohum_rol$\n` +
    `      select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'\n` +
    `    $tohum_rol$;\n` +
    `  end if;\n` +
    `end\n` +
    `$tohum_auth$;\n`
  )
}

export const kiraciSql = (kiraci) =>
  `insert into public.tenants (id, name, subdomain, is_active) values ('${kiraci}', 'Default Tenant', 'default', true) on conflict (id) do nothing;\n`

const kimlikSql = (tablo, kiraci) =>
  `select coalesce(jsonb_object_agg(t.${ATIF_TABLOLARI[tablo]}, t.id), '{}'::jsonb) from public.${tablo} t where t.tenant_id = '${kiraci}';\n`

/**
 * D6: gölge koruması SQL İÇİNDE (koşucu yanlış hedefe bağlansa bile): `current_database()` adında "golge" yoksa İSTİSNA.
 * `eylem` yalnız sabit bir ad olabilir (tırnak, dolar ve satır sonu taşıyamaz): SQL metnine gömülür.
 */
export function golgeKorumaSql(eylem) {
  if (typeof eylem !== 'string' || !/^[a-z0-9][a-z0-9 ._()-]{0,79}$/.test(eylem)) throw new KapiHatasi(`golge koruma: eylem adi gecersiz: ${JSON.stringify(String(eylem)).slice(0, 60)}`)
  return (
    `do $tohum_koruma$\n` +
    `begin\n` +
    `  if current_database() !~ 'golge' then\n` +
    `    raise exception 'tohum: % yalniz golge veritabaninda (su an: %)', '${eylem}', current_database() using errcode = '42501';\n` +
    `  end if;\n` +
    `end\n` +
    `$tohum_koruma$;\n`
  )
}

/**
 * `katalog_yukle` çağrısı. Varsayılan: PAKET yolu (service_role, `katalog_betigi`). D6 panel yolu `kaynak: 'panel'` ve
 * oturumlu yönetici claim'iyle gelir; panel SQL'inin başına gölge koruması konur (canlıya yol yok).
 * `claims` JSON metnidir ve tek tırnak taşıyamaz (SQL metnine gömülür).
 */
const yukleSql = (kiraci, tablo, yuk, kuru, { kaynak = PAKET_KAYNAGI, claims = '{"role":"service_role"}', korumali = false } = {}) =>
  (korumali ? golgeKorumaSql(`${kaynak} yolundan katalog_yukle`) : '') +
  `select set_config('request.jwt.claims', '${claims}', false);\n` +
  `select public.katalog_yukle('${kiraci}', '${tablo}', ${DOLAR_ETIKETI}${yuk}${DOLAR_ETIKETI}::jsonb, '${kaynak}', ${kuru ? 'true' : 'false'});\n`

/** Koşucu çıktısının SON dolu satırı JSON'dur (önceki satırlar `set_config` yankısı). */
export function sonJson(metin, baglam) {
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
  return adimlariYurut({ adimlar, kiraci, kosucu, baglanti, yaz, parcaBoyu, hazirlik: (k) => [authRolSql(), kiraciSql(k)] })
}

/**
 * Genel adım yürütücü (D5 paket yolu ve D6 panel yolu aynı kapıları ve aynı "önce kuru koşu" kuralını paylaşır).
 * `hazirlik(kiraci)`: iki kapıdan SONRA, ilk `katalog_yukle`den ÖNCE koşan SQL dizisi (auth yerine koyma, kiracı satırı...).
 * `yukleSecenek`: `yukleSql`e geçer (kaynak, claims, korumali); verilmezse paket yolu.
 */
export function adimlariYurut({ adimlar, kiraci, kosucu, baglanti, yaz = true, parcaBoyu = PARCA_BOYU, hazirlik, yukleSecenek }) {
  const k = kiraciKapisi(kiraci)
  baglantiKapisi(baglanti) // hedef ZORUNLU: kapı çıktısı kendi kendine geri verilebilir (docker kipinde idempotent)
  onDogrula(adimlar)
  if (yukleSecenek?.claims !== undefined && yukleSecenek.claims.includes("'")) throw new KapiHatasi('tohum: claims tek tirnak tasiyamaz (SQL metnine gomulur)')

  for (const sql of hazirlik(k)) kosucu(sql) // iki kapıdan SONRA, ilk katalog_yukle'den ÖNCE (B1)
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
    const ozet = { tablo: adim.tablo, toplam, ekle: 0, guncelle: 0, degismez: 0, hata: 0, rpcAtlandi: 0 }
    for (let i = 0; i < cozulmus.length; i += parcaBoyu) {
      const yuk = JSON.stringify(cozulmus.slice(i, i + parcaBoyu))
      if (Buffer.byteLength(yuk, 'utf8') > GOVDE_TAVANI_BAYT) throw new Error(`tohum: ${adim.tablo}: parca ${String(i)} govde tavanini asiyor; parcaBoyu kucultulmeli`)
      const kuru = sonJson(kosucu(yukleSql(k, adim.tablo, yuk, true, yukleSecenek)), `${adim.tablo} kuru kosu`)
      if (kuru.ok !== true) throw new Error(redAyrintisi(adim.tablo, kuru, 'kuru kosu'))
      let sonuc = kuru
      if (yaz) {
        sonuc = sonJson(kosucu(yukleSql(k, adim.tablo, yuk, false, yukleSecenek)), `${adim.tablo} yazim`)
        if (sonuc.ok !== true || sonuc.yazildi !== true) throw new Error(redAyrintisi(adim.tablo, sonuc, 'yazim'))
      }
      for (const alan of ['ekle', 'guncelle', 'degismez', 'hata']) ozet[alan] += Number(sonuc.ozet?.[alan] ?? 0)
      // KTL-402: katalog_isle panel kaynaklı satırı ATLAR (ozet.atlandi); "atlandi" alanı ebeveyn-yok adımı için ayrıdır, karışmasın.
      ozet.rpcAtlandi += Number(sonuc.ozet?.atlandi ?? 0)
    }
    tablolar.push(ozet)
  }
  return { tablolar, yazildi: yaz }
}

/**
 * adres.json -> satırlar -> kapılar -> yaz. `golge-kur.mjs --tohum` ve CLI bunu çağırır. `kosucu` yalnız sınama içindir
 * (sahte veritabanı); verilmezse kapıdan geçen Docker hedefi için gerçek koşucu kurulur.
 */
export function tohumuGolgeyeYaz({ kok = process.cwd(), kiraci = VARSAYILAN_KIRACI, yaz = true, kosucu, ...hedef }) {
  const { kiraci: k, baglanti } = tohumOnKapi({ kiraci, ...hedef })
  const uretim = tohumSatirlari(adresJsonOku(kok))
  const sonuc = tohumuYaz({ adimlar: uretim.adimlar, kiraci: k, kosucu: kosucu ?? kosucuOlustur(baglanti), baglanti, yaz })
  return { ...sonuc, rapor: uretim.rapor }
}

/**
 * Doğrulama kapsamı: kaç satır gerçekten doğrulandı/yazıldı, kaç satır ATLANDI (ebeveyn kimliği olmadığı için kuru koşuda
 * doğrulanamadı). `tam` = atlanan yok. Kısmi doğrulama TAM doğrulama değildir.
 */
export function kapsam({ tablolar }) {
  const toplam = tablolar.reduce((t, x) => t + x.toplam, 0)
  const atlanan = tablolar.filter((x) => x.atlandi).reduce((t, x) => t + x.toplam, 0)
  const rpc = rpcAtlananSayisi({ tablolar })
  return { toplam, dogrulanan: toplam - atlanan - rpc, atlanan, tam: atlanan === 0 && rpc === 0 }
}

/** KTL-402: katalog_isle'nin panel kaynaklı satırı ATLADIĞI sayı (ebeveyn-yok "atlandi"sından ayrı). */
export function rpcAtlananSayisi({ tablolar }) {
  return tablolar.reduce((t, x) => t + Number(x.rpcAtlandi ?? 0), 0)
}

/** Başlık satırı: YAZILDI · KURU KOSU TAMAM (x/x) · KURU KOSU KISMI (x/y). Çıkış kodu: tam ise 0, kısmi ise 2. */
export function baslikSatiri(sonuc) {
  const { toplam, dogrulanan, atlanan, tam } = kapsam(sonuc)
  const rpcAtlanan = rpcAtlananSayisi(sonuc)
  if (sonuc.yazildi) return rpcAtlanan ? `YAZILDI KISMI (${dogrulanan}/${toplam} satir; ${rpcAtlanan} satir ATLANDI: panel kaynakli satir ezilmedi)` : `YAZILDI (${dogrulanan}/${toplam} satir)`
  if (rpcAtlanan && !atlanan) return `KURU KOSU KISMI: ${dogrulanan}/${toplam} satir, ${rpcAtlanan} satir ATLANACAK (panel kaynakli satir ezilmez)`
  return tam
    ? `KURU KOSU TAMAM: ${dogrulanan}/${toplam} satir dogrulandi`
    : `KURU KOSU KISMI: ${dogrulanan}/${toplam} satir dogrulandi, ${atlanan} satir ATLANDI (ebeveyn kimligi veritabaninda yok; tam dogrulama icin once yazim)`
}

/**
 * Çıkış kodu: 0 yalnız TÜM satırlar yazıldı ya da doğrulandı ise. Kısmi kuru koşu 2'dir ("ölçemedi" sınıfı; golge-kur.mjs
 * sözleşmesi: 2, "atlanmış" ile aynı şey DEĞİLDİR): çıkış 0 görüp "tohum doğrulandı" sanmak yanlış güvence verirdi.
 */
export function cikisKodu(sonuc) {
  return kapsam(sonuc).tam ? 0 : 2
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
  satirlar.push(
    yazildi
      ? '  ⚠ satirlar TASLAK doner (durum/sira panel kolonu): anon vitrin okumaz'
      : '  kuru kosu: KATALOG satiri yazilmadi. Golgede EKLENEN: tenants kiraci satiri (idempotent) ve auth.role() yerine koyma (yalniz onsoz stub\'i varsa)',
  )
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
  // `--url` (her biçimiyle) kapıya olduğu gibi iletilir: kapı URL kipini açıkça REDDEDER (çıkış 2).
  const urlVar = argv.some((x) => x === '--url' || x.startsWith('--url='))
  const hedef = urlVar ? { url: arg('url') } : { konteyner: arg('konteyner'), veritabani: arg('ad') }
  try {
    const sonuc = tohumuGolgeyeYaz({ kok, kiraci: arg('kiraci') ?? VARSAYILAN_KIRACI, yaz: !argv.includes('--kuru'), ...hedef })
    console.log(`adres-tohum: ${baslikSatiri(sonuc)}`)
    for (const s of ozetSatirlari(sonuc)) console.log(s)
    process.exit(cikisKodu(sonuc))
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
