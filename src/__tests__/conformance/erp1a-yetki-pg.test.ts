// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client, type QueryResult } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-ERP1A-PG-1 · ERP-1a (ALT-276) yetki ve ayar şemasının DAVRANIŞI gerçek Postgres'te koşar.
 *
 * ⭐NİÇİN VAR: `erp1a-yetki-ayar.test.ts` migration METNİNİ okur ("politikada kiracı süzgeci yazılı"); hiçbir veritabanında
 * "panelsiz kullanıcı hiçbir şey göremez", "depo para birimini değiştiremez", "migration ikinci kez uygulanınca hatasız" demez.
 * Bu dosya migration'ı OLDUĞU GİBİ, taban + önsöz üstüne uygular ve `scripts/db/checks/erp1a_yetki.sql` gölge betiğini (K1-K11,
 * 280 sonuç satırı) koşturur. Betik daha önce hiçbir Postgres'te koşmamıştı (gölge sınaması bellek yüzünden yapılamıyordu); bu dosya
 * ona CI'da `postgres:16` üstünde ilk gerçek koşumu verir.
 *
 * ÖLÇÜLENLER (hepsi geçici veritabanlarında):
 *   1) Ortam sadakati: Supabase'in varsayılan yetkileri (ALTER DEFAULT PRIVILEGES: anon/authenticated/service_role her yeni tablo ve
 *      fonksiyonda yetkili) tabandan çekilip uygulanır. Bu olmadan "anon erp_yetki_k çağıramaz" kapıları boş yere geçerdi (düz Postgres'te
 *      yeni fonksiyona yalnız PUBLIC EXECUTE düşer, anon/authenticated'a özel yetki gelmezdi). Canary: yetkiler gerçekten var mı.
 *   2) Betiğin kendi korumaları: migration yokken REDDEDER, adında "golge" geçmeyen veritabanında REDDEDER (betik boş yeşil vermez).
 *   3) Migration uygulanır: tohum sayıları (kiracı × 8 rol, × 9 modül, × 2 firma_ayar), gorunum değerleri tenants.styles/config'ten
 *      sorguyla kopyalanır (üç logo yazımı, uzunluk koruması), kısıt doğrulanmış, yedi tabloda RLS açık ve FORCE kapalı, abonelik_plani boş.
 *   4) Gölge betiği: HER satır OK ("IHLAL 0"), betikte tanımlı her sıra numarası bir sonuç satırı üretti, OZET satırı sayıyı doğruladı.
 *   5) İdempotency: migration İKİNCİ kez uygulanır, hatasız, tohum + politika + kısıt + fonksiyon ACL özeti DEĞİŞMEZ; betik yeniden
 *      koşar ve aynı satırlar yeniden OK.
 *   6) Ölçü duyarlılığı (before-proof): bilerek bozulmuş migration kopyaları ayrı veritabanlarında uygulanır ve ya betik IHLAL verir
 *      (panelsiz kapısı kapalı, paket kapısı ters, depo para birimi yazabiliyor) ya da migration'ın do $guard$ nöbetçisi uygulamayı
 *      ATOMİK olarak düşürür (anon EXECUTE kalmış, tohum rolü eksik, FORCE RLS açık).
 *
 * NEREDEN GELİR: migration OLDUĞU GİBİ uygulanır. Dayandığı ön-durum (set_updated_at, tenants, user_profiles, anahtarlar, Supabase
 * varsayılan yetkileri) elle yazılmaz: `supabase/baselines/2026-12-09_public_schema.sql` dosyasından ifade ifade ÇEKİLİR; çekilemezse
 * test AÇIKÇA düşer. Önsöz `supabase/baselines/00_golge_onsoz.sql` olduğu gibi uygulanır (roller, auth şeması, NULL döndüren auth.uid()
 * saplaması; betik kendi işleminde onu claim okuyan sürümle değiştirir ve işlem sonunda GERİ ALIR).
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` bir Postgres sunucusunu gösterir. Test URL'deki veritabanına YAZMAZ (orada tenants / user_profiles / auth
 * şeması varsa hiçbir şey yazmadan düşer); bir şablon ve ondan türetilen GEÇİCİ veritabanları açar (adlarında "golge" geçer: betik
 * bunu ister) ve `drop database ... with (force)` ile siler. CREATEDB ve süper kullanıcı yetkisi gerekir (betik
 * `session_replication_role = replica` kurar; CI'daki `postgres` süper kullanıcısında vardır). CI: `.github/workflows/siparis-tetik-pg.yml`
 * (üçüncü adım), `VENTHUB_TEST_PG_ZORUNLU=1`. Normal pakette (adres yok) DB kolları ATLANIR ve atlandığı görünür; ATLANMIŞ KOL YEŞİL
 * DEĞİLDİR. Yerelde:
 *   VENTHUB_TEST_PG_URL=postgres://postgres:postgres@localhost:5432/postgres VENTHUB_TEST_PG_ZORUNLU=1 \
 *     pnpm exec vitest run src/__tests__/conformance/erp1a-yetki-pg.test.ts
 *
 * ⚠SINIRLAR (ölçmediği): (1) Supabase taklidi: auth.uid() claim okur ama PostgREST, GoTrue ve erişim jetonu kancası yoktur.
 * (2) Tabloların sahibi süper kullanıcıdır: süper kullanıcı FORCE RLS'i de atlar, yani "FORCE açılırsa karar fonksiyonları kendi
 * tablosunu okuyamaz" DAVRANIŞI burada ölçülemez; yalnız katalog durumu (nöbetçinin saydığı) ölçülür. (3) Eşzamanlı sayaç çağrısı
 * tek oturumda ardışık denenir. (4) Canlı tenants.styles/config biçimi: fixture değerleri; canlıyı migration sonundaki "Merge ÖNCESİ
 * ölçüm" sorgusu ölçer. (5) CI sunucusu postgres:16'dır; yerelde başka sürüm koşabilir. (6) Tabandan yalnız ERP-1a'nın dayandığı
 * nesneler çekilir; diğer 300+ tablo yoktur (kasıtlı: ön-durum küçük ve incelenebilir).
 */

const KOK = path.resolve(__dirname, '../../..')
const MIGRASYON = path.join(KOK, 'supabase/migrations/20261214083243_erp1a_yetki_ayar.sql')
const BETIK = path.join(KOK, 'scripts/db/checks/erp1a_yetki.sql')
const ONSOZ = path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql')
const TABAN = path.join(KOK, 'supabase/baselines/2026-12-09_public_schema.sql')

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KIRACI = {
  t1: '00000000-0000-4000-8000-0000000000a1',
  t2: '00000000-0000-4000-8000-0000000000a2',
  t3: '00000000-0000-4000-8000-0000000000a3',
}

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

/**
 * Ön-durum kurulumu (migration BURADA YOK): önsöz + Supabase varsayılan yetkileri + ERP-1a'nın dayandığı taban nesneleri.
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
  const fonksiyon = (ad: string) => tabandanBlok(taban, `CREATE OR REPLACE FUNCTION "public"."${ad}"(`, '\n$$;')
  const tablo = (ad: string) => tabandanBlok(taban, `CREATE TABLE IF NOT EXISTS "public"."${ad}" (`, '\n);')
  const ifade = (bas: string) => tabandanBlok(taban, bas, ';\n')
  return [
    lf(ONSOZ),
    'grant usage on schema auth, public to anon, authenticated, service_role;',
    varsayilanYetkiler.join('\n'),
    fonksiyon('set_updated_at'),
    tablo('tenants'),
    tablo('user_profiles'),
    ifade('ALTER TABLE ONLY "public"."tenants"\n    ADD CONSTRAINT "tenants_pkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_pkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_id_fkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_tenant_id_fkey"'),
  ].join('\n')
}

/**
 * Migration ÖNCESİ kiracılar (canlıda kiracılar migration'dan önce vardır): tohumun neyi kopyaladığı bunlarla ölçülür.
 *   t1: boşluklu birincil renk (btrim), ikincil renk, logo config.brand_logo_url
 *   t2: yalnız config.brandLogoUrl (ikinci yazım)
 *   t3: styles.logoUrl (üçüncü yazım) + 100 karakterlik renk (uzunluk koruması: anahtar düşer)
 */
const KIRACI_SQL = `
insert into public.tenants (id, name, styles, config) values
  ('${KIRACI.t1}', 'erp1a-pg-t1', '{"primaryColor":" #112233 ","secondaryColor":"#445566"}'::jsonb, '{"brand_logo_url":"https://ornek.invalid/t1.png"}'::jsonb),
  ('${KIRACI.t2}', 'erp1a-pg-t2', '{}'::jsonb, '{"brandLogoUrl":"https://ornek.invalid/t2.png"}'::jsonb),
  ('${KIRACI.t3}', 'erp1a-pg-t3', jsonb_build_object('primaryColor', repeat('x', 100), 'logoUrl', 'https://ornek.invalid/t3.png'), '{}'::jsonb);
`

const BEKLENEN_AYAR: Record<string, Record<string, unknown>> = {
  [`${KIRACI.t1}:gorunum`]: { birincil_renk: '#112233', ikincil_renk: '#445566', logo_yolu: 'https://ornek.invalid/t1.png' },
  [`${KIRACI.t2}:gorunum`]: { logo_yolu: 'https://ornek.invalid/t2.png' },
  [`${KIRACI.t3}:gorunum`]: { logo_yolu: 'https://ornek.invalid/t3.png' },
  [`${KIRACI.t1}:genel`]: { varsayilan_dil: 'tr', para_birimi: 'TRY' },
  [`${KIRACI.t2}:genel`]: { varsayilan_dil: 'tr', para_birimi: 'TRY' },
  [`${KIRACI.t3}:genel`]: { varsayilan_dil: 'tr', para_birimi: 'TRY' },
}

/** Betikte tanımlı sıra numaraları: `(<3-4 hane>, '<etiket>'` biçimi (betik dosyasında 280 tekil satır; satır başlarında). */
function tanimliSiralar(): number[] {
  return [...lf(BETIK).matchAll(/\((\d{3,4}), '/g)].map((m) => Number(m[1]))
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
async function betikKos(c: Client): Promise<Satir[]> {
  let ham: unknown
  try {
    ham = await c.query(lf(BETIK))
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

async function migrasyonUygula(c: Client, metin: string): Promise<void> {
  try {
    await c.query(metin)
  } catch (e) {
    await c.query('rollback').catch(() => undefined)
    throw e
  }
  await c.query('reset statement_timeout; reset lock_timeout')
}

/** Durum özeti: iki uygulama arasında DEĞİŞMEMESİ gereken her şey (satır içeriği, politika, kısıt, fonksiyon ACL'i). */
async function durumOzeti(c: Client): Promise<Record<string, string>> {
  const r = await c.query<{ ad: string; ozet: string }>(`
    select 'tenant_roles' as ad, count(*)::text || ':' || coalesce(md5(string_agg(t::text, '|' order by t::text)), '') as ozet from public.tenant_roles t
    union all select 'tenant_modules', count(*)::text || ':' || coalesce(md5(string_agg(t::text, '|' order by t::text)), '') from public.tenant_modules t
    union all select 'firma_ayar', count(*)::text || ':' || coalesce(md5(string_agg(t::text, '|' order by t::text)), '') from public.firma_ayar t
    union all select 'politika', count(*)::text || ':' || coalesce(md5(string_agg(tablename || '/' || policyname || '/' || permissive || '/' || cmd || '/' || coalesce(qual, '') || '/' || coalesce(with_check, ''), '|' order by tablename, policyname)), '')
      from pg_policies where schemaname = 'public' and tablename in ('erp_sayac', 'tenant_roles', 'role_permissions', 'kullanici_rol', 'tenant_modules', 'firma_ayar', 'kullanici_tercih')
    union all select 'kisit', count(*)::text || ':' || coalesce(md5(string_agg(conrelid::regclass::text || '/' || conname || '/' || pg_get_constraintdef(oid) || '/' || convalidated::text, '|' order by conrelid::regclass::text, conname)), '')
      from pg_constraint where connamespace = 'public'::regnamespace and conrelid in ('public.erp_sayac'::regclass, 'public.tenant_roles'::regclass, 'public.role_permissions'::regclass, 'public.kullanici_rol'::regclass, 'public.tenant_modules'::regclass, 'public.firma_ayar'::regclass, 'public.kullanici_tercih'::regclass)
    union all select 'fonksiyon_acl', count(*)::text || ':' || coalesce(md5(string_agg(p.oid::regprocedure::text || '/' || coalesce(p.proacl::text, 'null'), '|' order by p.oid::regprocedure::text)), '')
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'erp\\_%'
  `)
  return Object.fromEntries(r.rows.map((x) => [x.ad, x.ozet]))
}

// ───────────────────────────── koşum koşulu ve DB gerektirmeyen kapılar ─────────────────────────────

describe('INV-ERP1A-PG-1 · koşum koşulu ve DB gerektirmeyen kapılar', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — ERP-1a davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var ve taban ifadeleri veritabanı olmadan çekilebiliyor', () => {
    for (const yol of [MIGRASYON, BETIK, ONSOZ, TABAN]) expect(fs.existsSync(yol), `${path.relative(KOK, yol)} tasindi ya da silindi`).toBe(true)
    const sql = kurulumSql()
    for (const parca of [
      'CREATE OR REPLACE FUNCTION "public"."set_updated_at"(',
      'CREATE TABLE IF NOT EXISTS "public"."tenants" (',
      'CREATE TABLE IF NOT EXISTS "public"."user_profiles" (',
      'ADD CONSTRAINT "tenants_pkey"',
      'ADD CONSTRAINT "user_profiles_pkey"',
      'ADD CONSTRAINT "user_profiles_id_fkey"',
      'ADD CONSTRAINT "user_profiles_tenant_id_fkey"',
      'ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";',
      'ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";',
    ]) {
      expect(sql, `kurulum SQL'inde yok: ${parca}`).toContain(parca)
    }
    // Varsayılan yetkiler nesnelerden ÖNCE: sonradan gelirse tenants/set_updated_at'e uygulanmaz ve ACL kapıları boş geçer.
    expect(sql.indexOf('ALTER DEFAULT PRIVILEGES'), 'varsayilan yetkiler tablolardan once gelmeli').toBeLessThan(sql.indexOf('CREATE TABLE IF NOT EXISTS "public"."tenants"'))
  })

  it('gölge betiği tek işlemdir: begin ile açılır, rollback ile biter, ASLA commit etmez, "golge" adı korumasını taşır', () => {
    const govde = lf(BETIK).replace(/--.*$/gm, '')
    expect((govde.match(/^\s*begin\s*;/gm) ?? []).length, 'tek begin').toBe(1)
    expect(govde.trim().endsWith('rollback;'), 'betik rollback ile bitmeli').toBe(true)
    expect(govde, 'betik commit edemez (canliya kalici yazar)').not.toMatch(/^\s*commit\s*;/m)
    expect(govde).toContain("current_database() !~ 'golge'")
  })

  it('betikte tanımlı sıra numaraları tekil ve en az 250 satır (sessiz küçülme yok)', () => {
    const siralar = tanimliSiralar()
    expect(new Set(siralar).size, 'tekrar eden sira numarasi var').toBe(siralar.length)
    expect(siralar.length).toBeGreaterThanOrEqual(250)
  })
})

// ───────────────────────────── gerçek Postgres ─────────────────────────────

describe.skipIf(!URL_)("INV-ERP1A-PG-1 · ERP-1a migration + gölge betiği gerçek Postgres'te", () => {
  let yonetim: Client
  let ana: Client
  const acilanlar: string[] = []
  const istemciler: Client[] = []
  const son = `${Date.now().toString(36)}_${process.pid}`
  const SABLON = `vh_golge_erp1a_sablon_${son}`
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
      await s.query(KIRACI_SQL)
    } finally {
      await s.end()
    }
    ana = await klonla(`vh_golge_erp1a_ana_${son}`)
  }, 120_000)

  afterAll(async () => {
    for (const c of istemciler) await c.end().catch(() => undefined)
    for (const ad of acilanlar.slice().reverse()) await yonetim?.query(`drop database if exists "${ad}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  }, 120_000)

  describe('ortam ve betiğin kendi korumaları (migration ÖNCESİ)', () => {
    it('ortam sadakati: Supabase varsayılan yetkileri uygulanmış (anon yeni fonksiyon ve tabloda yetkili)', async () => {
      const r = await ana.query<{ fonk: boolean; tablo: boolean; tablo_yaz: boolean; migration_yok: boolean }>(`
        select has_function_privilege('anon', 'public.set_updated_at()', 'execute') as fonk,
               has_table_privilege('anon', 'public.tenants', 'select') as tablo,
               has_table_privilege('authenticated', 'public.tenants', 'insert') as tablo_yaz,
               to_regclass('public.erp_sayac') is null as migration_yok
      `)
      expect(r.rows[0]).toEqual({ fonk: true, tablo: true, tablo_yaz: true, migration_yok: true })
    })

    it('betik migration uygulanmamışken REDDEDER (boş yeşil yok)', async () => {
      const hata = await yakala(() => betikKos(ana))
      expect(hata, 'betik migration olmadan GECTI').not.toBeNull()
      expect(hata?.mesaj).toContain('once 20261214083243_erp1a_yetki_ayar.sql golgede uygulanmali')
    })

    it('betik adında "golge" geçmeyen veritabanında REDDEDER', async () => {
      const c = await klonla(`vh_erp1a_adsiz_${son}`) // ad bilerek "golge" içermez
      const hata = await yakala(() => betikKos(c))
      expect(hata, 'betik golge olmayan veritabaninda GECTI').not.toBeNull()
      expect(hata?.kod).toBe('42501')
      expect(hata?.mesaj).toContain('yalniz golge veritabaninda kosar')
    })
  })

  describe('migration + gölge betiği', () => {
    it('migration uygulanır: tohum sayıları, gorunum/genel değerleri, kısıt, RLS durumu, ACL, abonelik_plani', async () => {
      await migrasyonUygula(ana, lf(MIGRASYON))
      ilkOzet = await durumOzeti(ana) // ikinci uygulamayla karşılaştırılacak taban (betik rollback'li: durumu değiştirmez)

      const sayim = await ana.query<{ roller: string; moduller: string; ayar: string }>(`
        select (select count(*) from public.tenant_roles where sistem)::text as roller,
               (select count(*) from public.tenant_modules)::text as moduller,
               (select count(*) from public.firma_ayar where alan in ('gorunum', 'genel'))::text as ayar
      `)
      expect(sayim.rows[0], '3 kiracı: 3×8 rol, 3×9 modül, 3×2 firma_ayar').toEqual({ roller: '24', moduller: '27', ayar: '6' })

      const ayarlar = await ana.query<{ tenant_id: string; alan: string; deger: Record<string, unknown> }>(
        "select tenant_id, alan, deger from public.firma_ayar where alan in ('gorunum', 'genel') order by tenant_id, alan",
      )
      expect(Object.fromEntries(ayarlar.rows.map((r) => [`${r.tenant_id}:${r.alan}`, r.deger]))).toEqual(BEKLENEN_AYAR)

      const firmaAyarEylemi = await ana.query<{ kod: string }>(
        "select kod from public.tenant_roles where tenant_id = $1 and sistem and eylemler @> array['firma_ayar']::text[] order by kod",
        [KIRACI.t1],
      )
      expect(firmaAyarEylemi.rows.map((r) => r.kod), 'firma_ayar eylemi yalnız super_admin ve admin').toEqual(['admin', 'super_admin'])

      const rls = await ana.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
        "select relname, relrowsecurity, relforcerowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname in ('erp_sayac', 'tenant_roles', 'role_permissions', 'kullanici_rol', 'tenant_modules', 'firma_ayar', 'kullanici_tercih') order by relname",
      )
      expect(rls.rows).toHaveLength(7)
      expect(rls.rows.every((x) => x.relrowsecurity && !x.relforcerowsecurity), 'yedi tabloda RLS acik ve FORCE kapali').toBe(true)

      const diger = await ana.query<{ dogrulanmis: boolean; anon_k: boolean; auth_k: boolean; auth_sayac: boolean; abonelik: string; plan_dolu: string }>(`
        select (select convalidated from pg_constraint where conname = 'firma_ayar_deger_bicim_ck' and conrelid = 'public.firma_ayar'::regclass) as dogrulanmis,
               has_function_privilege('anon', 'public.erp_yetki_k(text,text)', 'execute') as anon_k,
               has_function_privilege('authenticated', 'public.erp_yetki_k(text,text)', 'execute') as auth_k,
               has_function_privilege('authenticated', 'public.erp_sayac_al(uuid,text)', 'execute') as auth_sayac,
               (select data_type || ',' || is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'tenants' and column_name = 'abonelik_plani') as abonelik,
               (select count(abonelik_plani) from public.tenants)::text as plan_dolu
      `)
      expect(diger.rows[0]).toEqual({ dogrulanmis: true, anon_k: false, auth_k: true, auth_sayac: false, abonelik: 'text,YES', plan_dolu: '0' })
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

    it('betik geri aldı: kalıcı hiçbir fixture kalmadı (tenants yalnız migration öncesi üç kiracı)', async () => {
      const r = await ana.query<{ kiraci: string; profil: string; auth_kullanici: string; kimlik_tablosu: boolean }>(`
        select (select count(*) from public.tenants)::text as kiraci,
               (select count(*) from public.user_profiles)::text as profil,
               (select count(*) from auth.users)::text as auth_kullanici,
               to_regclass('pg_temp.kimlik') is not null as kimlik_tablosu
      `)
      expect(r.rows[0]).toEqual({ kiraci: '3', profil: '0', auth_kullanici: '0', kimlik_tablosu: false })
      const stub = await ana.query<{ uid: string | null }>('select auth.uid()::text as uid')
      expect(stub.rows[0].uid, 'auth.uid() onsozun NULL saplamasina donmeli (betik degisikligi geri alindi)').toBeNull()
    })

    it('migration İKİNCİ kez uygulanır: hatasız; tohum, politika, kısıt ve fonksiyon ACL özeti DEĞİŞMEZ', async () => {
      await migrasyonUygula(ana, lf(MIGRASYON))
      expect(await durumOzeti(ana)).toEqual(ilkOzet)
    }, 60_000)

    it('betik ikinci uygulamadan sonra yeniden koşar: aynı satırlar, hepsi OK', async () => {
      const satirlar = await betikKos(ana)
      expect(ihlaller(satirlar), 'ikinci uygulama sonrasi OK olmayan satirlar').toEqual([])
      expect(satirlar.map((s) => `${s.sira}:${s.sonuc}`)).toEqual(ilkSiralar)
    }, 120_000)
  })

  describe('ölçü duyarlılığı: bilerek bozulmuş migration kopyaları KIRMIZI verir', () => {
    const BETIK_SABOTAJLARI: [string, (m: string) => string][] = [
      ["panelsiz kapısı kapalı (user rolü 'and false' ile geçer)", (m) => boz(m, "or v_profil_rol = 'user' then", "or (v_profil_rol = 'user' and false) then")],
      ['paket kapısı ters (not exists → exists)', (m) => boz(m, 'p_modul is not null and not exists (', 'p_modul is not null and exists (')],
      [
        'depo para birimini değiştirebilir (genel dalları stok ayar eylemine döner)',
        (m) => boz(m, "when 'genel' then (select public.erp_eylem_k('firma_ayar'))", "when 'genel' then (select public.erp_yetki_k('stok', 'ayar'))", 3),
      ],
    ]
    BETIK_SABOTAJLARI.forEach(([ad, bozucu], i) => {
      it(`SABOTAJ (gölge betiği görür): ${ad} → en az bir IHLAL satırı`, async () => {
        const c = await klonla(`vh_golge_erp1a_sb${i}_${son}`)
        await migrasyonUygula(c, bozucu(lf(MIGRASYON)))
        const satirlar = await betikKos(c)
        const kotu = ihlaller(satirlar)
        expect(kotu.length, 'sabotajli migration betikten TEMIZ gecti: betik bu bozulmayi gormuyor').toBeGreaterThan(0)
      }, 120_000)
    })

    const NOBETCI_SABOTAJLARI: [string, (m: string) => string, string][] = [
      [
        'anon erp_yetki_k EXECUTE yetkisi geri alınmamış',
        (m) => boz(m, 'revoke all on function public.erp_yetki_k(text, text) from public, anon, authenticated;', '-- (sabotaj) revoke yok'),
        'erp1a guard: anon erp_yetki_k EXECUTE yetkisine sahip',
      ],
      [
        'viewer sistem rolü tohumdan düşmüş',
        (m) => boz(m, "  ('viewer', '{}'::text[], array['gor']::text[]),\n", ''),
        'erp1a guard: sistem rolü sayısı 21 (beklenen 24)',
      ],
      [
        'tenant_roles FORCE RLS açık',
        (m) => boz(m, 'do $guard$\ndeclare', 'alter table public.tenant_roles force row level security;\ndo $guard$\ndeclare'),
        'erp1a guard: RLS açık ve FORCE kapalı tablo sayısı 6 (beklenen 7)',
      ],
    ]
    NOBETCI_SABOTAJLARI.forEach(([ad, bozucu, beklenenIleti], i) => {
      it(`SABOTAJ (nöbetçi düşürür): ${ad} → migration reddedilir ve HİÇBİR ŞEY kalıcı olmaz`, async () => {
        const c = await klonla(`vh_golge_erp1a_nb${i}_${son}`)
        const hata = await yakala(() => c.query(bozucu(lf(MIGRASYON))))
        await c.query('rollback').catch(() => undefined)
        expect(hata, 'sabotajli migration UYGULANDI: nobetci gormedi').not.toBeNull()
        expect(hata?.mesaj).toContain(beklenenIleti)
        const kalan = await c.query<{ t: string | null }>("select to_regclass('public.erp_sayac')::text as t")
        expect(kalan.rows[0].t, 'migration atomik degil: nesneler kalmis').toBeNull()
      }, 60_000)
    })
  })
})
