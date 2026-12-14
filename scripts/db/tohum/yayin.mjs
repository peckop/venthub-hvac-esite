#!/usr/bin/env node
/**
 * URN-188 D6 — adres tohumunu GÖLGE veritabanında PANELİN YÖNETİCİ YOLUNDAN yayına alır. Paket yolu (D5, `yazici.mjs`)
 * satırları TASLAK yazar; yayın durumu panel kolonudur (`durum`) ve M2'de tek yol `katalog_yukle(..., 'panel', ...)`dir.
 * Bu betik o yolu, gerçek bir yönetici gibi çağırır: oturumlu rol, `auth.uid()`, yönetici claim'i, kiracı claim'i ve
 * `user_profiles` satırı (M2 `katalog_yetki_coz`, panel kolu). Satırlar `adres-tohum.mjs` `yayinPlani`ndan gelir.
 *
 * Kullanım (gölge kuruluysa ve tohum yazıldıysa; kurarken `golge-kur.mjs --tohum --yayinla`). YALNIZ Docker kipi:
 *   node scripts/db/tohum/yayin.mjs --konteyner <docker-konteyneri> --ad <golge-veritabani> [--kiraci <uuid>]
 * Çıkış: 0 = tüm adımlar yayına alındı VE anon vitrin sayıları beklenenle aynı · 1 = veri reddedildi ya da anon sayısı
 * beklenenden farklı · 2 = kapı REDDETTİ ya da ÖLÇÜLEMEDİ (Docker yok). `--kuru` YOKTUR: bir adımın kuru koşusu, önceki
 * adımın yazımına bağlıdır (ebeveyn yayında olmalı); toptan kuru koşu yanlış red üretirdi. Kuru koşu adım adımdır:
 * her parça ÖNCE `p_kuru_kosu=true`, hata yoksa aynı yükle `false`.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * KAPILAR (hiçbir SQL koşmadan önce; `yazici.mjs` ile AYNI)
 * ══════════════════════════════════════════════════════════════════════════════
 * 1. KİRACI: yalnız varsayılan kiracı. 2. BAĞLANTI: yalnız yerel gölge, Docker kipi (adında "golge"; URL kipi YOK).
 * Ayrıca her SQL grubu KENDİ gölge korumasını taşır (`current_database() !~ 'golge'` -> istisna): koşucu yanlış hedefe
 * bağlansa bile canlıya yol açılmaz.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * GÖLGEDE KALICI DEĞİŞİKLİK (doğrulayıcı notu)
 * ══════════════════════════════════════════════════════════════════════════════
 * Gölge önsözü (supabase/baselines/00_golge_onsoz.sql) `auth.uid()` ve `auth.role()`ü NULL dönen saplama olarak tanımlar.
 * M2 panel kapısı ikisini de ister. Bu yüzden iki kapıdan SONRA şunlar kurulur ve gölgede KALICIDIR (idempotent):
 *   · `auth.role()` -> `request.jwt.claims.role` (`yazici.mjs authRolSql`, D5)
 *   · `auth.uid()`  -> `request.jwt.claims.sub`  (`authUidSql`, D6)
 * İkisi de yalnız önsözün NULL saplamasını (ya da hiç tanımsız fonksiyonu) değiştirir, adında "golge" geçmeyen
 * veritabanında İSTİSNA fırlatır ve gerçek Supabase gövdesine dokunmaz. Gölgede ayrıca sabit bir TEST yöneticisi vardır
 * (`auth.users` + `user_profiles`, parola ya da sır YOK; adres `.invalid`). Bu gölge YETKİ davranışı değil, panel yolunun
 * veri akışı içindir.
 *
 * ⛔ Yer tutucu değerler (kod `tohum-yer-tutucu`, ad "YER TUTUCU") yalnız gölge içindir; gerçek değerler Katalog paketinden
 * gelecek. Canlıya yazan hiçbir yüzeyde bulunamazlar (src/__tests__/conformance/tohum-yer-tutucu-kapisi.test.ts).
 */
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { adresJsonOku, tohumSatirlari, yayinPlani } from './adres-tohum.mjs'
import {
  adimlariYurut,
  authRolSql,
  golgeKorumaSql,
  KapiHatasi,
  kiraciKapisi,
  kiraciSql,
  kosucuOlustur,
  OlcemediHatasi,
  sonJson,
  tohumOnKapi,
  VARSAYILAN_KIRACI,
  YAZILABILIR_TABLOLAR,
} from './yazici.mjs'

/** Gölgedeki sabit test yöneticisi (uydurma kimlik; hiçbir gerçek hesaba ait değil). Parola ya da sır yok. */
export const YONETICI_UID = 'd6d6d6d6-0188-4188-8188-000000000d06'
const YONETICI_EPOSTA = 'yayin-yonetici@golge.invalid'
const PANEL_KAYNAGI = 'panel'
/** M2 panel sınıfı tavanı 200 satır: parça boyu bunun altında. */
const PANEL_PARCA_BOYU = 100

/**
 * Gölgede `auth.uid()` yerine koyma. Gölge önsözü `auth.uid()`i NULL dönen saplama olarak tanımlar; M2 panel kapısı
 * `auth.uid() is null` ise reddeder. Üç koruma, hepsi SQL İÇİNDE (`authRolSql` ile aynı desen): (1) `current_database()` adında
 * "golge" yoksa İSTİSNA; (2) yalnız önsözün NULL saplaması (ya da tanımsız fonksiyon) değiştirilir, gerçek Supabase
 * gövdesine dokunulmaz; (3) yalnız `auth.uid()`: başka nesne yok. Boş claim NULL döner: kimlik kendiliğinden açılmaz.
 */
export function authUidSql() {
  return (
    `do $tohum_uid$\n` +
    `declare\n` +
    `  v_kaynak text;\n` +
    `begin\n` +
    `  if current_database() !~ 'golge' then\n` +
    `    raise exception 'tohum: auth.uid() yerine koyma yalniz golge veritabaninda (su an: %)', current_database() using errcode = '42501';\n` +
    `  end if;\n` +
    `  select p.prosrc into v_kaynak from pg_proc p join pg_namespace n on n.oid = p.pronamespace\n` +
    `   where n.nspname = 'auth' and p.proname = 'uid' and p.pronargs = 0;\n` +
    `  if v_kaynak is null or v_kaynak ~ 'null::uuid' then\n` +
    `    create or replace function auth.uid() returns uuid language sql stable as $tohum_kimlik$\n` +
    `      select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid\n` +
    `    $tohum_kimlik$;\n` +
    `  end if;\n` +
    `end\n` +
    `$tohum_uid$;\n`
  )
}

/**
 * Test yöneticisi: `auth.users` (id, email) + `user_profiles` (id, role, tenant_id). M2 panel kapısı profil satırını
 * (id = auth.uid(), rol admin, kiracı) veritabanı gerçeği olarak arar. `enforce_role_change` ayrıcalıklı rolün oturumsuz
 * bağlamda yalnız service_role ile atanmasını ister: aynı SQL grubunda service_role claim'i ayarlanır (yerine koyulmuş
 * `auth.role()` bunu okur). Gölge koruması ilk satırdadır.
 */
export function yoneticiKimligiSql(kiraci) {
  const k = kiraciKapisi(kiraci)
  return (
    golgeKorumaSql('yonetici kimligi yazimi') +
    `select set_config('request.jwt.claims', '{"role":"service_role"}', false);\n` +
    `insert into auth.users (id, email) values ('${YONETICI_UID}', '${YONETICI_EPOSTA}') on conflict (id) do nothing;\n` +
    `insert into public.user_profiles (id, role, tenant_id) values ('${YONETICI_UID}', 'admin', '${k}') ` +
    `on conflict (id) do update set role = excluded.role, tenant_id = excluded.tenant_id;\n`
  )
}

/** Panel çağrısının claim'i (JSON metni; SQL metnine gömülür, tek tırnak taşımaz). */
export function panelClaims(kiraci) {
  const k = kiraciKapisi(kiraci)
  return JSON.stringify({ role: 'authenticated', sub: YONETICI_UID, app_metadata: { tenant_id: k, user_role: 'admin' } })
}

function sayimIfadesi(tablolar) {
  for (const t of tablolar) {
    if (!YAZILABILIR_TABLOLAR.includes(t)) throw new Error(`yayin: sayim tablosu izinli degil: ${JSON.stringify(String(t)).slice(0, 60)}`)
  }
  return `select jsonb_build_object(${tablolar.map((t) => `'${t}', (select count(*) from public.${t})`).join(', ')})::text;\n`
}

/**
 * Anon vitrin sayımı: `anon` rolü, BOŞ claim. RLS okuması çocuğun VE ebeveyninin yayında olmasını ister (M2 §10); bu yüzden
 * sayı, "yayında" etiketinden değil gerçek vitrin görünürlüğünden gelir. Tablo adları YALNIZ izinli listeden.
 */
export function anonSayimSql(tablolar) {
  return (
    golgeKorumaSql('anon sayimi') +
    `begin;\nset local role anon;\nselect set_config('request.jwt.claims', '{}', true);\n${sayimIfadesi(tablolar)}commit;\n`
  )
}

/** Yazılan toplam satır sayımı (rol yok: tüm durumlar). */
export function toplamSayimSql(tablolar) {
  return golgeKorumaSql('toplam sayimi') + sayimIfadesi(tablolar)
}

/** Anon sayısı beklenenle aynı mı? Sapma varsa fırlatır: sessiz geçilmez. */
function anonDogrula({ kosucu, beklenen }) {
  const tablolar = [...YAZILABILIR_TABLOLAR]
  const toplam = sonJson(kosucu(toplamSayimSql(tablolar)), 'toplam sayim')
  const anon = sonJson(kosucu(anonSayimSql(tablolar)), 'anon sayim')
  const sapma = tablolar
    .filter((t) => anon[t] !== (beklenen[t] ?? 0))
    .map((t) => ({ tablo: t, beklenen: beklenen[t] ?? 0, gorunen: anon[t] }))
  if (sapma.length > 0) {
    throw new Error(`yayin: anon vitrin sayimi beklenenden farkli: ${sapma.map((s) => `${s.tablo} beklenen ${s.beklenen} gorunen ${String(s.gorunen)}`).join(' | ')}`)
  }
  return { toplam, anon, beklenen, sapma }
}

/**
 * adres.json -> paket satırları -> yayın planı -> kapılar -> panel yolundan yayına al -> anon doğrulama.
 * Paket tohumu (`golge-kur --tohum`) ÖNCEDEN yazılmış olmalıdır: panel yeni satır yaratamaz. `kosucu` yalnız sınama içindir.
 */
export function yayinaAlGolgede({ kok = process.cwd(), kiraci = VARSAYILAN_KIRACI, kosucu, ...hedef }) {
  const { kiraci: k, baglanti } = tohumOnKapi({ kiraci, ...hedef })
  const uretim = tohumSatirlari(adresJsonOku(kok))
  const plan = yayinPlani(uretim)
  const calistir = kosucu ?? kosucuOlustur(baglanti)
  const sonuc = adimlariYurut({
    adimlar: plan.adimlar,
    kiraci: k,
    kosucu: calistir,
    baglanti,
    yaz: true,
    parcaBoyu: PANEL_PARCA_BOYU,
    hazirlik: (kk) => [authRolSql(), authUidSql(), kiraciSql(kk), yoneticiKimligiSql(kk)],
    yukleSecenek: { kaynak: PANEL_KAYNAGI, claims: panelClaims(k), korumali: true },
  })
  const anon = anonDogrula({ kosucu: calistir, beklenen: plan.sayim })
  return { ...sonuc, plan: { sayim: plan.sayim, atlanan: plan.atlanan }, anon, rapor: uretim.rapor }
}

const topla = (nesne) => Object.values(nesne).reduce((t, n) => t + Number(n), 0)

/** Başlık satırı. */
export function yayinBaslikSatiri(sonuc) {
  return `YAYINA ALINDI (${topla(sonuc.plan.sayim)} satir panel yolundan; anon vitrin ${topla(sonuc.anon.anon)} satir gorur, beklenen ${topla(sonuc.anon.beklenen)})`
}

/** Çıkış kodu: 0 yalnız anon sayıları beklenenle aynıysa (sapma zaten fırlatır). */
export function yayinCikisKodu(sonuc) {
  return sonuc.anon.sapma.length === 0 ? 0 : 1
}

/** Okunur özet: tablo tablo yayın, atlanan dal (sayıyla) ve anon doğrulama. */
export function yayinOzetSatirlari(sonuc) {
  const satirlar = sonuc.tablolar.map(
    (t) => `  ${t.tablo}: ${t.toplam} satir · ekle ${t.ekle} · guncelle ${t.guncelle} · degismez ${t.degismez} · hata ${t.hata}`,
  )
  for (const a of sonuc.plan.atlanan) satirlar.push(`  TASLAK KALDI: ${a.tablo} ${a.adet} satir — ${a.neden}`)
  for (const t of YAZILABILIR_TABLOLAR) {
    satirlar.push(`  ANON ${t}: yazilan ${String(sonuc.anon.toplam[t])} · vitrinde ${String(sonuc.anon.anon[t])} · beklenen ${String(sonuc.anon.beklenen[t] ?? 0)}`)
  }
  satirlar.push('  ⚠ golgede auth.role() ve auth.uid() KALICI olarak claim okur; test yoneticisi (auth.users + user_profiles) eklendi')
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
    const sonuc = yayinaAlGolgede({ kok, kiraci: arg('kiraci') ?? VARSAYILAN_KIRACI, ...hedef })
    console.log(`adres-yayin: ${yayinBaslikSatiri(sonuc)}`)
    for (const s of yayinOzetSatirlari(sonuc)) console.log(s)
    process.exit(yayinCikisKodu(sonuc))
  } catch (e) {
    const mesaj = e instanceof Error ? e.message : String(e)
    if (e instanceof KapiHatasi) {
      console.error(`adres-yayin: REDDEDILDI — ${mesaj}`)
      process.exit(2)
    }
    if (e instanceof OlcemediHatasi) {
      console.error(`adres-yayin: OLCEMEDI — ${mesaj}`)
      process.exit(2)
    }
    console.error(`adres-yayin: IHLAL — ${mesaj}`)
    process.exit(1)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2))
