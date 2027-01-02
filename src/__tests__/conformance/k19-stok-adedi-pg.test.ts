// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client, type QueryResult } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-K19-STOK-PG-1 · K19 Adım A (ALT-301) kapısının DAVRANIŞI gerçek Postgres'te koşar.
 *
 * ⭐NİÇİN VAR: `k19-stok-adedi-migration.test.ts` migration METNİNİ okur ("gövde M2 ile aynı, tek satır farkı"); hiçbir veritabanında "panel stok_adedi
 * yazınca reddedilir", "stok_hareket etiketi başka kolona yazamaz", "service_role TRUNCATE edemez" demez. Bu dosya M1 ve M2'yi, ardından K19 migration'ını
 * (supabase/migrations/20261214114500_k19_stok_adedi_panel_kapali.sql) OLDUĞU GİBİ uygular ve `scripts/db/checks/k19_stok_adedi.sql` gölge betiğini koşturur
 * (rol × etiket × kolon matrisi; "IHLAL 0").
 *
 * ÖLÇÜLENLER (hepsi geçici veritabanlarında):
 *   1) Ortam sadakati: Supabase varsayılan yetkileri tabandan çekilip uygulanır (yoksa "anon çağıramaz / tabloya yazamaz" kapıları boş geçerdi). Canary: yetkiler gerçekten var.
 *   2) Migration ÖNCESİ durum (M1 + M2): stok_adedi hâlâ panel kolonu ve service_role TRUNCATE yetkili; betik migration yokken REDDEDER ve adında "golge"
 *      geçmeyen veritabanında REDDEDER (boş yeşil vermez).
 *   3) BEFORE-PROOF: betiğin migration ön koşulu bilerek kapatılıp M2-only veritabanında koşturulur: kapatılan hata gerçekten var (panel stok_adedi yazabiliyor, etiket
 *      tanınmıyor, TRUNCATE geçiyor) ve betik onu KIRMIZI görür.
 *   4) Migration uygulanır: betik HER satır OK ("IHLAL 0"), tanımlı her sıra numarası sonuç üretti, OZET sayıyı doğruladı, betik hiçbir kalıcı iz bırakmadı.
 *   5) İdempotency: migration İKİNCİ kez uygulanır, hatasız, fonksiyon gövdeleri + ACL + tetik + tablo yetkisi özeti DEĞİŞMEZ; betik yeniden koşar.
 *   6) Sürüklenme kapısı: M2 gövdesi dışında bir gövdeyle karşılaşan migration DÜŞER ve gövdeyi ezmez.
 *   7) Ölçü duyarlılığı: bilerek bozulmuş migration kopyaları ya betikte IHLAL verir (kapı gövdesi zayıflatılmış) ya da migration'ın kendi bekçisi uygulamayı ATOMİK düşürür.
 *
 * NEREDEN GELİR: M1 ve M2 ve K19 migration'ı OLDUĞU GİBİ uygulanır. Dayandıkları ön-durum (set_updated_at, jwt_tenant_id, is_admin_user, denetim_izi_yaz, tenants,
 * user_profiles, admin_audit_log, Supabase varsayılan yetkileri) elle yazılmaz: `supabase/baselines/2026-12-09_public_schema.sql` dosyasından ifade ifade ÇEKİLİR;
 * çekilemezse test AÇIKÇA düşer. admin_audit_log taban dosyasında M2'nin eklediği `cagiran_kaynak` kolonunu zaten taşır; M2 öncesi ön-durumu için o kolon çıkarılır
 * (M2 kolonu kendisi ekler). Önsöz `supabase/baselines/00_golge_onsoz.sql` olduğu gibi uygulanır (roller, auth şeması, NULL döndüren auth.uid() saplaması; betik
 * kendi işleminde onu claim okuyan sürümle değiştirir ve işlem sonunda GERİ ALIR).
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` bir Postgres sunucusunu gösterir. Test URL'deki veritabanına YAZMAZ (orada tenants / user_profiles / auth şeması varsa hiçbir şey
 * yazmadan düşer); bir şablon ve ondan türetilen GEÇİCİ veritabanları açar (adlarında "golge" geçer: betik bunu ister) ve `drop database ... with (force)` ile siler.
 * CREATEDB ve süper kullanıcı yetkisi gerekir (betik `session_replication_role = replica` kurar). CI: `.github/workflows/siparis-tetik-pg.yml` (dördüncü adım),
 * `VENTHUB_TEST_PG_ZORUNLU=1`. Normal pakette (adres yok) DB kolları ATLANIR ve atlandığı görünür; ATLANMIŞ KOL YEŞİL DEĞİLDİR. Yerelde:
 *   VENTHUB_TEST_PG_URL=postgres://postgres:postgres@localhost:5432/postgres VENTHUB_TEST_PG_ZORUNLU=1 \
 *     pnpm exec vitest run src/__tests__/conformance/k19-stok-adedi-pg.test.ts
 *
 * ⚠SINIRLAR (ölçmediği): (1) Supabase taklidi: auth.uid()/auth.role() claim okur ama PostgREST, GoTrue ve erişim jetonu kancası yoktur; "PostgREST istemcisi GUC
 * ayarlayamaz" cümlesi bu testte ÖLÇÜLMEZ (istemci yolu: tablo yetkisi yok + katalog_yukle kapalı listesi ölçülür, betik K3/K4/K6). (2) Adım B'nin stok_hareket tetiği henüz
 * yok; kapı onun için hazırlanır ve betik etiketi elle kurarak (B'nin yapacağı gibi) sınar. (3) Eşzamanlı yazım ölçülmez. (4) Canlı ACL: merge sonrası migration'ın
 * kendi bekçisi ve canlı salt-okuma sorgusu ölçer. (5) Sunucu sürümü: CI postgres:16, canlı 17.6; yerelde başka sürüm koşabilir. (6) Tabandan yalnız bu zincirin dayandığı
 * nesneler çekilir; diğer 300+ tablo yoktur (kasıtlı: ön-durum küçük ve incelenebilir).
 */

const KOK = path.resolve(__dirname, '../../..')
const MIGRASYON = path.join(KOK, 'supabase/migrations/20261214114500_k19_stok_adedi_panel_kapali.sql')
const M1 = path.join(KOK, 'supabase/migrations/20261208090000_katalog_tablolari_m1.sql')
const M2 = path.join(KOK, 'supabase/migrations/20261208120000_katalog_yukle_m2.sql')
const BETIK = path.join(KOK, 'scripts/db/checks/k19_stok_adedi.sql')
const ONSOZ = path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql')
const TABAN = path.join(KOK, 'supabase/baselines/2026-12-09_public_schema.sql')

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

type Satir = { sira: number; etiket: string; beklenen: string | null; gozlenen: string | null; sonuc: string }

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

// ───────────────────────────── taban ifadelerini çekme ─────────────────────────────

function tabandanBlok(taban: string, bas: string, bitis: string): string {
  const i = taban.indexOf(bas)
  if (i < 0) throw new Error(`taban beklenen ifadeyi icermiyor: ${bas}`)
  const j = taban.indexOf(bitis, i)
  if (j < 0) throw new Error(`taban blogu kapanmiyor: ${bas}`)
  return taban.slice(i, j + bitis.length)
}

/** Fonksiyon bloğu: gövde sınırlayıcısı (`$$`, `$_$`, `$f$` ...) başlıktan okunur; sabit `$$` varsaymak komşu fonksiyonları da yutar. */
function fonksiyonBlok(taban: string, ad: string): string {
  const bas = `CREATE OR REPLACE FUNCTION "public"."${ad}"(`
  const i = taban.indexOf(bas)
  if (i < 0) throw new Error(`taban beklenen fonksiyonu icermiyor: ${ad}`)
  const etiket = /\bAS (\$[A-Za-z_]*\$)\n/.exec(taban.slice(i, i + 800))?.[1]
  if (!etiket) throw new Error(`fonksiyon govde sinirlayicisi okunamadi: ${ad}`)
  return tabandanBlok(taban, bas, `\n${etiket};`)
}

/**
 * Ön-durum kurulumu (M1, M2 ve K19 BURADA YOK): önsöz + Supabase varsayılan yetkileri + M1/M2'nin dayandığı taban nesneleri.
 * Sıra önemli: varsayılan yetkiler tablolardan ve fonksiyonlardan ÖNCE gelir (sonradan yaratılan nesnelere uygulanır).
 */
function kurulumSql(): string {
  const taban = lf(TABAN)
  const varsayilanYetkiler = taban
    .split('\n')
    .filter((s) => s.startsWith('ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public"'))
    // Bağlanan rol postgres olmayabilir: rol adı düşürülür, yetkiler bağlanan rolün yarattığı nesnelere uygulanır.
    .map((s) => s.replace(' FOR ROLE "postgres"', ''))
  if (varsayilanYetkiler.length !== 12) {
    throw new Error(`taban 12 varsayilan yetki ifadesi icermeli (sequences, functions, tables x 4 rol), bulunan ${varsayilanYetkiler.length}`)
  }
  const tablo = (ad: string) => tabandanBlok(taban, `CREATE TABLE IF NOT EXISTS "public"."${ad}" (`, '\n);')
  const ifade = (bas: string) => tabandanBlok(taban, bas, ';\n')
  // M2 öncesi ön-durum: cagiran_kaynak kolonunu M2 kendisi ekler.
  const kolonlu = tablo('admin_audit_log')
  const cagiranSatiri = ',\n    "cagiran_kaynak" "text"\n'
  if (kolonlu.split(cagiranSatiri).length !== 2) throw new Error('taban admin_audit_log cagiran_kaynak satirini beklenen bicimde icermiyor')
  return [
    lf(ONSOZ),
    'grant usage on schema auth, public to anon, authenticated, service_role;',
    varsayilanYetkiler.join('\n'),
    fonksiyonBlok(taban, 'set_updated_at'),
    fonksiyonBlok(taban, 'jwt_tenant_id'),
    fonksiyonBlok(taban, 'is_admin_user'),
    // M2 bu gövdeyi ezer (create or replace); tetikler kurulurken fonksiyonun VAR olması gerekir (prod'da 20260929'dan beri vardır).
    fonksiyonBlok(taban, 'denetim_izi_yaz'),
    tablo('tenants'),
    tablo('user_profiles'),
    kolonlu.replace(cagiranSatiri, '\n'),
    ifade('ALTER TABLE ONLY "public"."tenants"\n    ADD CONSTRAINT "tenants_pkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_pkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_id_fkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_tenant_id_fkey"'),
    ifade('ALTER TABLE ONLY "public"."admin_audit_log"\n    ADD CONSTRAINT "admin_audit_log_pkey"'),
    ifade('ALTER TABLE ONLY "public"."admin_audit_log"\n    ADD CONSTRAINT "admin_audit_log_tenant_id_fkey"'),
  ].join('\n')
}

/** Betikte tanımlı sıra numaraları: `(<3-4 hane>, '<etiket>'` biçimi (satır başlarında). */
function tanimliSiralar(): number[] {
  return [...lf(BETIK).matchAll(/^\s+\((\d{3,4}), '/gm)].map((m) => Number(m[1]))
}

// ───────────────────────────── yardımcılar ─────────────────────────────

type PgHata = { kod: string; mesaj: string }
async function yakala(f: () => Promise<unknown>): Promise<PgHata | null> {
  try {
    await f()
    return null
  } catch (e) {
    const x = e as { code?: string; message?: string }
    return { kod: x.code ?? 'bilinmiyor', mesaj: x.message ?? String(e) }
  }
}

/** Sabotaj hedefi metinde TAM `adet` kez geçmeli (geçmiyorsa sabotaj sessizce hiçbir şey bozmaz: test düşer). */
function boz(metin: string, hedef: string, yerine: string, adet = 1): string {
  const parcalar = metin.split(hedef)
  if (parcalar.length - 1 !== adet) {
    throw new Error(`sabotaj hedefi ${adet} kez bekleniyordu, ${parcalar.length - 1} kez bulundu: ${hedef.slice(0, 80)}`)
  }
  return parcalar.join(yerine)
}

/** Betik sonuç tablosu: çok ifadeli sorgunun yalnız `sonuc` kolonlu sonucu. Hata olursa açık işlemi geri alır ve hatayı yeniden fırlatır. */
async function betikKos(c: Client, metin: string = lf(BETIK)): Promise<Satir[]> {
  let ham: unknown
  try {
    ham = await c.query(metin)
  } catch (e) {
    await c.query('rollback').catch(() => undefined)
    throw e
  }
  const parcalar = (Array.isArray(ham) ? ham : [ham]) as QueryResult<Satir>[]
  const sonuclu = parcalar.filter((p) => (p.fields ?? []).some((f) => f.name === 'sonuc'))
  if (sonuclu.length === 0) throw new Error('betik sonuc tablosu dondurmedi')
  return sonuclu[sonuclu.length - 1].rows.map((r) => ({ ...r, sira: Number(r.sira) }))
}

/** OK olmayan her satır (IHLAL ya da beklenmeyen değer) okunur biçimde. */
function ihlaller(satirlar: Satir[]): string[] {
  return satirlar.filter((s) => s.sonuc !== 'OK').map((s) => `${s.sira} ${s.etiket} | beklenen=${s.beklenen} | gozlenen=${s.gozlenen} | ${s.sonuc}`)
}

function ihlalSiralari(satirlar: Satir[]): number[] {
  return satirlar.filter((s) => s.sonuc !== 'OK' && s.sira !== 9999).map((s) => s.sira)
}

async function migrasyonUygula(c: Client, metin: string): Promise<void> {
  try {
    await c.query(metin)
  } catch (e) {
    await c.query('rollback').catch(() => undefined)
    throw e
  }
  await c.query('reset statement_timeout; reset lock_timeout')
}

/** Durum özeti: iki uygulama arasında DEĞİŞMEMESİ gereken her şey (gövde, ACL, tetik, tablo yetkisi, kolon açıklaması, satır sayısı). */
async function durumOzeti(c: Client): Promise<Record<string, string>> {
  const r = await c.query<{ ad: string; ozet: string }>(`
    select 'fonksiyon' as ad, count(*)::text || ':' || coalesce(md5(string_agg(p.oid::regprocedure::text || '/' || md5(p.prosrc) || '/' || coalesce(p.proacl::text, 'null') || '/' || p.prosecdef::text || '/' || coalesce(p.proconfig::text, ''), '|' order by p.oid::regprocedure::text)), '') as ozet
      from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'katalog\\_%' or p.proname in ('denetim_izi_yaz', 'admin_audit_log_cagiran_kapisi'))
    union all select 'tetik', count(*)::text || ':' || coalesce(md5(string_agg(pg_get_triggerdef(g.oid), '|' order by g.tgname)), '')
      from pg_trigger g where g.tgrelid = 'public.katalog_model_stok'::regclass and not g.tgisinternal
    union all select 'tablo_acl', coalesce(c.relacl::text, 'null') from pg_class c where c.oid = 'public.katalog_model_stok'::regclass
    union all select 'kolon_aciklama', coalesce(col_description('public.katalog_model_stok'::regclass, a.attnum), '')
      from pg_attribute a where a.attrelid = 'public.katalog_model_stok'::regclass and a.attname = 'stok_adedi'
    union all select 'satir', count(*)::text from public.katalog_model_stok
  `)
  return Object.fromEntries(r.rows.map((x) => [x.ad, x.ozet]))
}

// ───────────────────────────── koşum koşulu ve DB gerektirmeyen kapılar ─────────────────────────────

describe('INV-K19-STOK-PG-1 · koşum koşulu ve DB gerektirmeyen kapılar', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — K19 davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var ve taban ifadeleri veritabanı olmadan çekilebiliyor', () => {
    for (const yol of [MIGRASYON, M1, M2, BETIK, ONSOZ, TABAN]) expect(fs.existsSync(yol), `${path.relative(KOK, yol)} tasindi ya da silindi`).toBe(true)
    const sql = kurulumSql()
    for (const parca of [
      'CREATE OR REPLACE FUNCTION "public"."set_updated_at"(',
      'CREATE OR REPLACE FUNCTION "public"."jwt_tenant_id"(',
      'CREATE OR REPLACE FUNCTION "public"."is_admin_user"(',
      'CREATE OR REPLACE FUNCTION "public"."denetim_izi_yaz"(',
      'CREATE TABLE IF NOT EXISTS "public"."tenants" (',
      'CREATE TABLE IF NOT EXISTS "public"."user_profiles" (',
      'CREATE TABLE IF NOT EXISTS "public"."admin_audit_log" (',
      'ADD CONSTRAINT "admin_audit_log_pkey"',
      'ADD CONSTRAINT "user_profiles_tenant_id_fkey"',
      'ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";',
      'ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";',
    ]) {
      expect(sql, `kurulum SQL'inde yok: ${parca}`).toContain(parca)
    }
    expect(sql, 'M2 oncesi on-durumda cagiran_kaynak kolonu OLMAMALI (M2 ekler)').not.toContain('"cagiran_kaynak" "text"')
    // Varsayılan yetkiler nesnelerden ÖNCE: sonradan gelirse tablolara uygulanmaz ve ACL kapıları boş geçer.
    expect(sql.indexOf('ALTER DEFAULT PRIVILEGES'), 'varsayilan yetkiler tablolardan once gelmeli').toBeLessThan(sql.indexOf('CREATE TABLE IF NOT EXISTS "public"."tenants"'))
    // Çekilen fonksiyon blokları komşu fonksiyonu yutmaz (gövde sınırlayıcısı etiketli): her blokta tek CREATE FUNCTION.
    for (const ad of ['set_updated_at', 'jwt_tenant_id', 'is_admin_user', 'denetim_izi_yaz']) {
      expect((fonksiyonBlok(lf(TABAN), ad).match(/CREATE OR REPLACE FUNCTION/g) ?? []).length, `${ad} blogu komsu fonksiyonu yutmus`).toBe(1)
    }
  })

  it('gölge betiği tek işlemdir: begin ile açılır, rollback ile biter, ASLA commit etmez, "golge" adı korumasını taşır', () => {
    const govde = lf(BETIK).replace(/--.*$/gm, '')
    expect((govde.match(/^\s*begin\s*;/gm) ?? []).length, 'tek begin').toBe(1)
    expect(govde.trim().endsWith('rollback;'), 'betik rollback ile bitmeli').toBe(true)
    expect(govde, 'betik commit edemez (canliya kalici yazar)').not.toMatch(/^\s*commit\s*;/m)
    expect(govde).toContain("current_database() !~ 'golge'")
  })

  it('betikte tanımlı sıra numaraları tekil ve en az 80 satır (sessiz küçülme yok)', () => {
    const siralar = tanimliSiralar()
    expect(new Set(siralar).size, 'tekrar eden sira numarasi var').toBe(siralar.length)
    expect(siralar.length).toBeGreaterThanOrEqual(80)
  })

  it('betik kişisel veri yazmaz: auth.users yalnız id, e-posta biçimi yok (depo döküm kapısı)', () => {
    const metin = lf(BETIK)
    expect(metin).toMatch(/insert into auth\.users \(id\) /)
    expect(metin, 'e-posta biciminde metin').not.toMatch(/[\w.-]+@[\w-]+\.[a-z]{2,}/i)
  })
})

// ───────────────────────────── gerçek Postgres ─────────────────────────────

describe.skipIf(!URL_)("INV-K19-STOK-PG-1 · K19 migration + gölge betiği gerçek Postgres'te", () => {
  let yonetim: Client
  let ana: Client
  const acilanlar: string[] = []
  const istemciler: Client[] = []
  const son = `${Date.now().toString(36)}_${process.pid}`
  const SABLON = `vh_golge_k19_sablon_${son}`
  let ilkSiralar: string[] = []
  let ilkOzet: Record<string, string> = {}

  function urlDb(ad: string): string {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  /** Şablondan geçici veritabanı: şablon bağlantısı henüz kapanmadıysa (55006) kısa aralıklarla yeniden dener. */
  async function klonla(ad: string): Promise<Client> {
    for (let deneme = 0; ; deneme += 1) {
      const hata = await yakala(() => yonetim.query(`create database "${ad}" template "${SABLON}"`))
      if (!hata) break
      if (hata.kod !== '55006' || deneme >= 40) throw new Error(`${ad} acilamadi: ${hata.mesaj}`)
      await new Promise((r) => setTimeout(r, 250))
    }
    acilanlar.push(ad)
    const c = new Client({ connectionString: urlDb(ad) })
    await c.connect()
    istemciler.push(c)
    return c
  }

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ a: string | null; b: string | null; c: boolean }>(
      "select to_regclass('public.tenants')::text as a, to_regclass('public.user_profiles')::text as b, exists (select 1 from pg_namespace where nspname = 'auth') as c",
    )
    const { a, b, c } = k.rows[0]
    if (a || b || c) {
      throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor (tenants / user_profiles / auth var): hicbir sey yazilmadi')
    }
    await yonetim.query(`create database "${SABLON}"`)
    acilanlar.push(SABLON)
    const s = new Client({ connectionString: urlDb(SABLON) })
    await s.connect()
    try {
      await s.query(kurulumSql())
      // Prod sırası: M1, M2 (K19'dan ÖNCE canlıdadır). Şablon = "K19 öncesi canlı" durumu.
      await migrasyonUygula(s, lf(M1))
      await migrasyonUygula(s, lf(M2))
    } finally {
      await s.end()
    }
    ana = await klonla(`vh_golge_k19_ana_${son}`)
  }, 180_000)

  afterAll(async () => {
    for (const c of istemciler) await c.end().catch(() => undefined)
    for (const ad of acilanlar.slice().reverse()) await yonetim?.query(`drop database if exists "${ad}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  }, 120_000)

  describe('ortam, K19 ÖNCESİ durum ve betiğin kendi korumaları (migration ÖNCESİ)', () => {
    it('ortam sadakati: Supabase varsayılan yetkileri uygulanmış; stok tablosunda yalnız service_role yetkili (canlı ile aynı)', async () => {
      const r = await ana.query<{ fonk: boolean; tablo: boolean; stok_anon: boolean; stok_auth: boolean; stok_srv_trunc: boolean }>(`
        select has_function_privilege('anon', 'public.set_updated_at()', 'execute') as fonk,
               has_table_privilege('anon', 'public.tenants', 'select') as tablo,
               has_table_privilege('anon', 'public.katalog_model_stok', 'select, insert, update, delete, truncate') as stok_anon,
               has_table_privilege('authenticated', 'public.katalog_model_stok', 'select, insert, update, delete, truncate') as stok_auth,
               has_table_privilege('service_role', 'public.katalog_model_stok', 'truncate') as stok_srv_trunc
      `)
      expect(r.rows[0], 'varsayilan yetkiler, M1 revoke ve service_role ALL tabloda canli durumu vermeli').toEqual({
        fonk: true,
        tablo: true,
        stok_anon: false,
        stok_auth: false,
        stok_srv_trunc: true,
      })
    })

    it('K19 ÖNCESİ (before-proof zemini): stok_adedi panel kolonu, denetim tetiği argümansız, dört etiketli kapı yok', async () => {
      const r = await ana.query<{ y: string; tetik: string; kapi: boolean }>(`
        select (public.katalog_tablo_kurali('katalog_model_stok') -> 'y')::text as y,
               (select pg_get_triggerdef(oid) from pg_trigger where tgrelid = 'public.katalog_model_stok'::regclass and tgname = 'denetim_izi_katalog_model_stok') as tetik,
               (select prosrc like '%stok_hareket%' from pg_proc where oid = 'public.katalog_dogrulama_tetik()'::regprocedure) as kapi
      `)
      expect(r.rows[0].y).toBe('["stok_adedi", "dusuk_stok_esigi", "depo_yeri", "barkod"]')
      expect(r.rows[0].tetik).toContain("denetim_izi_yaz()")
      expect(r.rows[0].kapi).toBe(false)
    })

    it('betik migration uygulanmamışken REDDEDER (boş yeşil yok)', async () => {
      const hata = await yakala(() => betikKos(ana))
      expect(hata, 'betik migration olmadan GECTI').not.toBeNull()
      expect(hata?.mesaj).toContain('once 20261214114500_k19_stok_adedi_panel_kapali.sql golgede uygulanmali')
    })

    it('betik adında "golge" geçmeyen veritabanında REDDEDER', async () => {
      const c = await klonla(`vh_k19_adsiz_${son}`) // ad bilerek "golge" içermez
      const hata = await yakala(() => betikKos(c))
      expect(hata, 'betik golge olmayan veritabaninda GECTI').not.toBeNull()
      expect(hata?.kod).toBe('42501')
      expect(hata?.mesaj).toContain('yalniz golge veritabaninda kosar')
    })

    it('BEFORE-PROOF: ön koşulu kapatılmış betik M2-only veritabanında KIRMIZI verir (panel stok_adedi yazabiliyor, etiket tanınmıyor, TRUNCATE geçiyor)', async () => {
      const c = await klonla(`vh_golge_k19_once_${son}`)
      const kapiyiAc = boz(lf(BETIK), "     or not (public.katalog_tablo_kurali('katalog_model_stok') -> 'kimse' ? 'stok_adedi') then", '     or false then')
      const satirlar = await betikKos(c, kapiyiAc)
      const sira = ihlalSiralari(satirlar)
      // 203/209/210/212: panel stok_adedi'ni yazabiliyor; 501: stok_hareket etiketi tanınmıyor; 601: service_role TRUNCATE geçiyor; 707: denetim tetiği argümansız.
      for (const beklenen of [102, 203, 209, 210, 212, 501, 502, 512, 601, 603, 707]) {
        expect(sira, `K19 ONCESI veritabaninda ${beklenen} numarali kol IHLAL vermeli (hata gercekten vardi)`).toContain(beklenen)
      }
      expect(sira.length, 'K19 oncesi durumda cok sayida IHLAL beklenir').toBeGreaterThanOrEqual(30)
      // Şablon (M2) üzerinde betiğin geri aldığı: hiçbir kalıcı satır kalmadı.
      const kalan = await c.query<{ n: string }>('select count(*)::text as n from public.katalog_model_stok')
      expect(kalan.rows[0].n).toBe('0')
    }, 120_000)
  })

  describe('migration + gölge betiği', () => {
    it('migration uygulanır: kural, kapı, tetik, tablo yetkisi ve ACL beklenen durumda', async () => {
      await migrasyonUygula(ana, lf(MIGRASYON))
      ilkOzet = await durumOzeti(ana) // ikinci uygulamayla karşılaştırılacak taban (betik rollback'li: durumu değiştirmez)

      const r = await ana.query<{
        y: string
        kimse: string
        p: string
        tetik: boolean
        kapi: boolean
        yetki_coz: boolean
        srv_trunc: boolean
        srv_diger: boolean
        istemci: boolean
        fonk_anon: boolean
        fonk_srv: boolean
      }>(`
        select (public.katalog_tablo_kurali('katalog_model_stok') -> 'y')::text as y,
               (public.katalog_tablo_kurali('katalog_model_stok') -> 'kimse')::text as kimse,
               (public.katalog_tablo_kurali('katalog_model_stok') -> 'p')::text as p,
               (select pg_get_triggerdef(oid) like '%denetim_izi_yaz(''atla:stok_adedi'')%' from pg_trigger where tgrelid = 'public.katalog_model_stok'::regclass and tgname = 'denetim_izi_katalog_model_stok') as tetik,
               (select prosrc like '%''stok_hareket''%' from pg_proc where oid = 'public.katalog_dogrulama_tetik()'::regprocedure) as kapi,
               (select prosrc like '%stok_hareket%' from pg_proc where oid = 'public.katalog_yetki_coz(uuid,text)'::regprocedure) as yetki_coz,
               has_table_privilege('service_role', 'public.katalog_model_stok', 'truncate') as srv_trunc,
               has_table_privilege('service_role', 'public.katalog_model_stok', 'select, insert, update, delete') as srv_diger,
               has_table_privilege('anon', 'public.katalog_model_stok', 'select, insert, update, delete, truncate, references, trigger')
                 or has_table_privilege('authenticated', 'public.katalog_model_stok', 'select, insert, update, delete, truncate, references, trigger') as istemci,
               has_function_privilege('anon', 'public.katalog_dogrulama_tetik()', 'execute') or has_function_privilege('authenticated', 'public.katalog_tablo_kurali(text)', 'execute') as fonk_anon,
               has_function_privilege('service_role', 'public.katalog_dogrulama_tetik()', 'execute') or has_function_privilege('service_role', 'public.katalog_tablo_kurali(text)', 'execute') as fonk_srv
      `)
      expect(r.rows[0]).toEqual({
        y: '["dusuk_stok_esigi", "depo_yeri", "barkod"]',
        kimse: '["stok_adedi"]',
        p: '[]',
        tetik: true,
        kapi: true,
        yetki_coz: false,
        srv_trunc: false,
        srv_diger: true,
        istemci: false,
        fonk_anon: false,
        fonk_srv: false,
      })
    }, 60_000)

    it('gölge betiği: IHLAL satırı 0, tanımlı her sıra bir sonuç üretti, OZET sayıyı doğruladı', async () => {
      const satirlar = await betikKos(ana)
      expect(ihlaller(satirlar), 'OK olmayan betik satirlari').toEqual([])
      const tanimli = tanimliSiralar().sort((x, y) => x - y)
      const uretilen = satirlar.filter((s) => s.sira !== 9999).map((s) => s.sira).sort((x, y) => x - y)
      expect(uretilen, 'betikte tanimli sira ile uretilen sira kumesi ayni olmali').toEqual(tanimli)
      const ozet = satirlar.find((s) => s.sira === 9999)
      expect(ozet?.etiket).toBe('OZET')
      expect(ozet?.beklenen).toBe(`${tanimli.length} kol`)
      expect(ozet?.gozlenen).toBe(`${tanimli.length} OK / 0 IHLAL`)
      ilkSiralar = satirlar.map((s) => `${s.sira}:${s.sonuc}`)
    }, 120_000)

    it('betik geri aldı: kalıcı hiçbir fixture kalmadı (stok, denetim, kiracı, kullanıcı, auth taklidi)', async () => {
      const r = await ana.query<{ stok: string; denetim: string; kiraci: string; profil: string; auth_kullanici: string; kimlik_tablosu: boolean; etiket: string | null }>(`
        select (select count(*) from public.katalog_model_stok)::text as stok,
               (select count(*) from public.admin_audit_log where table_name like 'katalog\\_%')::text as denetim,
               (select count(*) from public.tenants)::text as kiraci,
               (select count(*) from public.user_profiles)::text as profil,
               (select count(*) from auth.users)::text as auth_kullanici,
               to_regclass('pg_temp.kimlik') is not null as kimlik_tablosu,
               nullif(current_setting('katalog.cagiran', true), '') as etiket
      `)
      expect(r.rows[0]).toEqual({ stok: '0', denetim: '0', kiraci: '0', profil: '0', auth_kullanici: '0', kimlik_tablosu: false, etiket: null })
      const stub = await ana.query<{ uid: string | null; rol: string | null }>('select auth.uid()::text as uid, auth.role() as rol')
      expect(stub.rows[0], 'auth.uid() ve auth.role() onsozun NULL saplamasina donmeli (betik degisikligi geri alindi)').toEqual({ uid: null, rol: null })
    })

    it('migration İKİNCİ kez uygulanır: hatasız; gövde, ACL, tetik ve tablo yetkisi özeti DEĞİŞMEZ', async () => {
      await migrasyonUygula(ana, lf(MIGRASYON))
      expect(await durumOzeti(ana)).toEqual(ilkOzet)
    }, 60_000)

    it('betik ikinci uygulamadan sonra yeniden koşar: aynı satırlar, hepsi OK', async () => {
      const satirlar = await betikKos(ana)
      expect(ihlaller(satirlar), 'ikinci uygulama sonrasi OK olmayan satirlar').toEqual([])
      expect(satirlar.map((s) => `${s.sira}:${s.sonuc}`)).toEqual(ilkSiralar)
    }, 120_000)
  })

  describe('sürüklenme kapısı: M2 dışı gövde ezilmez', () => {
    it('katalog_tablo_kurali başka bir gövdeye çevrilmişse migration DÜŞER ve o gövde yerinde kalır', async () => {
      const c = await klonla(`vh_golge_k19_surukle_${son}`)
      await c.query(
        "create or replace function public.katalog_tablo_kurali(p_tablo text) returns jsonb language sql immutable set search_path = '' as $f$ select null::jsonb $f$",
      )
      const hata = await yakala(() => c.query(lf(MIGRASYON)))
      await c.query('rollback').catch(() => undefined)
      expect(hata, 'surukleme tespit edilmedi: migration baskasinin govdesini ezdi').not.toBeNull()
      expect(hata?.mesaj).toContain('K19 ön-guard')
      expect(hata?.mesaj).toContain('katalog_tablo_kurali(text) gövdesi M2 gövdesi değil')
      const kalan = await c.query<{ govde: string; kapi: boolean; trunc: boolean }>(`
        select (select prosrc from pg_proc where oid = 'public.katalog_tablo_kurali(text)'::regprocedure) as govde,
               (select prosrc like '%stok_hareket%' from pg_proc where oid = 'public.katalog_dogrulama_tetik()'::regprocedure) as kapi,
               has_table_privilege('service_role', 'public.katalog_model_stok', 'truncate') as trunc
      `)
      expect(kalan.rows[0].govde).toContain('select null::jsonb')
      expect(kalan.rows[0].kapi, 'dusen migration kapiyi yine de degistirdi (atomik degil)').toBe(false)
      expect(kalan.rows[0].trunc, 'dusen migration TRUNCATE yetkisini yine de aldi (atomik degil)').toBe(true)
    }, 60_000)
  })

  describe('ölçü duyarlılığı: bilerek bozulmuş migration kopyaları KIRMIZI verir', () => {
    const BETIK_SABOTAJLARI: [string, (m: string) => string, number[]][] = [
      [
        'stok_hareket kapısı kolon denetimini yapmıyor (UPDATE karşılaştırması tersine döner)',
        (m) => boz(m, ") is distinct from (to_jsonb(old) - 'stok_adedi' - 'updated_at') then", ") is not distinct from (to_jsonb(old) - 'stok_adedi' - 'updated_at') then"),
        // 504 BİLİNÇLİ YOK: tersine dönmüş denetimde 503 (zaten dusuk_stok_esigi'ni 2 yapar) sonrası 504 "değişmeyen" bir UPDATE olur ve ters kapıdan yine reddedilir;
        // kol sırası durum taşır, ayırt edici olanlar 503, 505-509.
        [503, 505, 506, 507, 508, 509],
      ],
      ['stok_hareket kapısı başka tabloyu da kabul ediyor (tablo denetimi kapatılır)', (m) => boz(m, "if tg_table_name <> 'katalog_model_stok' then", 'if false then'), [518, 519, 520]],
      [
        'stok_hareket INSERT dalı dolu kolonları kabul ediyor (INSERT denetimi kapatılır)',
        (m) => boz(m, 'elsif exists (select 1 from jsonb_each(to_jsonb(new)', 'elsif false and exists (select 1 from jsonb_each(to_jsonb(new)'),
        [513, 514, 515],
      ],
      [
        'dördüncü etiket kapı dizisinden düşmüş (stok_hareket tanınmıyor)',
        (m) => boz(m, "array['panel', 'katalog_betigi', 'unopim_paketi', 'stok_hareket']", "array['panel', 'katalog_betigi', 'unopim_paketi']"),
        [501, 502, 512, 516],
      ],
    ]
    BETIK_SABOTAJLARI.forEach(([ad, bozucu, beklenenSiralar], i) => {
      it(`SABOTAJ (gölge betiği görür): ${ad} → beklenen kollar IHLAL`, async () => {
        const c = await klonla(`vh_golge_k19_sb${i}_${son}`)
        await migrasyonUygula(c, bozucu(lf(MIGRASYON)))
        const sira = ihlalSiralari(await betikKos(c))
        expect(sira.length, 'sabotajli migration betikten TEMIZ gecti: betik bu bozulmayi gormuyor').toBeGreaterThan(0)
        for (const b of beklenenSiralar) expect(sira, `${b} numarali kol bu bozulmayi gormeli`).toContain(b)
      }, 120_000)
    })

    const NOBETCI_SABOTAJLARI: [string, (m: string) => string, string][] = [
      [
        'service_role TRUNCATE geri alınmamış',
        (m) => boz(m, 'revoke truncate on public.katalog_model_stok from service_role;', '-- (sabotaj) revoke yok'),
        'K19 guard: service_role hâlâ TRUNCATE yetkili',
      ],
      [
        'service_role ALL daraltılmış (INSERT de alınmış)',
        (m) => boz(m, 'revoke truncate on public.katalog_model_stok from service_role;', 'revoke truncate, insert on public.katalog_model_stok from service_role;'),
        'K19 guard: service_role ALL daraltıldı',
      ],
      [
        'denetim tetiği atla:stok_adedi taşımıyor',
        (m) => boz(m, "for each row execute function public.denetim_izi_yaz('atla:stok_adedi');", 'for each row execute function public.denetim_izi_yaz();'),
        'K19 guard: denetim tetiği atla:stok_adedi taşımıyor',
      ],
      [
        'stok_adedi hâlâ panel kolonu',
        (m) => boz(m, "('katalog_model_stok', 'model_id', '', 'dusuk_stok_esigi,depo_yeri,barkod', 'stok_adedi'),", "('katalog_model_stok', 'model_id', '', 'stok_adedi,dusuk_stok_esigi,depo_yeri,barkod', ''),"),
        'K19 guard: stok_adedi yalnız kimse kümesinde olmalı',
      ],
      [
        'anon stok tablosunu okuyabiliyor',
        (m) => boz(m, 'revoke truncate on public.katalog_model_stok from service_role;', 'revoke truncate on public.katalog_model_stok from service_role;\ngrant select on public.katalog_model_stok to anon;'),
        'K19 guard: anon ya da authenticated katalog_model_stok üzerinde yetki taşıyor',
      ],
      [
        'kapı fonksiyonu PUBLIC için açık',
        (m) => boz(m, 'revoke all on function public.katalog_dogrulama_tetik() from public, anon, authenticated, service_role;', 'grant execute on function public.katalog_dogrulama_tetik() to public;'),
        'K19 guard: katalog_tablo_kurali ya da katalog_dogrulama_tetik bir istemci rolüne açık',
      ],
    ]
    NOBETCI_SABOTAJLARI.forEach(([ad, bozucu, beklenenIleti], i) => {
      it(`SABOTAJ (nöbetçi düşürür): ${ad} → migration reddedilir ve HİÇBİR ŞEY kalıcı olmaz`, async () => {
        const c = await klonla(`vh_golge_k19_nb${i}_${son}`)
        const hata = await yakala(() => c.query(bozucu(lf(MIGRASYON))))
        await c.query('rollback').catch(() => undefined)
        expect(hata, 'sabotajli migration UYGULANDI: nobetci gormedi').not.toBeNull()
        expect(hata?.mesaj).toContain(beklenenIleti)
        const kalan = await c.query<{ y: string; trunc: boolean; kapi: boolean }>(`
          select (public.katalog_tablo_kurali('katalog_model_stok') -> 'y')::text as y,
                 has_table_privilege('service_role', 'public.katalog_model_stok', 'truncate') as trunc,
                 (select prosrc like '%stok_hareket%' from pg_proc where oid = 'public.katalog_dogrulama_tetik()'::regprocedure) as kapi
        `)
        expect(kalan.rows[0], 'migration atomik degil: K19 degisikliklerinden bir kismi kalmis').toEqual({ y: '["stok_adedi", "dusuk_stok_esigi", "depo_yeri", "barkod"]', trunc: true, kapi: false })
      }, 60_000)
    })
  })
})
