// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-SATIS-TALEP-PG-3 · STS-48: satis_talep imhası, iletişimle silme ve imha günlüğü DAVRANIŞI gerçek Postgres'te.
 *
 * `sts48-satis-talep-imha.test.ts` migration METNİNİ okur; bu dosya STS-48 migration'ını ERP-1a + STS-46 üstüne OLDUĞU GİBİ uygular ve ölçer:
 *   - imha: süresi geçen satır silinir, güncel satır kalır; parti sınırı (p_parti) ve azami parti (p_azami_parti); çok partili döngü; ikinci
 *     çağrı kalanı siler; tam bölünen sayıda boş parti sayılmaz; iki kiracı birbirinin satırına dokunmaz (her kiracı kendi saklama_bitis'i);
 *     parametre sınırları 22023; `skip locked` (ikinci bağlantı satırı tutarken imha atlar, kalan>0 yazar).
 *   - günlük: her koşum her kiracıya satır yazar (silinecek yoksa 0'larla: "çalıştı" sinyali); sayılar doğru; KİŞİSEL VERİ içermez (kolon
 *     allowlist'i + satır metninde ad/e-posta yok); kiracı başına okuma (yönetici yalnız kendi kiracısını görür, yetkisiz görmez);
 *     anon okuyamaz, authenticated yazamaz.
 *   - iletişimle silme: varsayılan KURU KİP sayar ama silmez; p_silme=true siler; e-posta büyük/küçük harf ve boşluktan, telefon biçimden
 *     (yalnız rakam) bağımsız; İKİSİ verilirse AND, biri verilirse o; ikisi de boşsa, kiracı yoksa, rakamsız telefon varsa 22023; yanlış
 *     kiracı 0 döner ve hiçbir satıra dokunmaz.
 *   - ACL: iki işlev DEFINER + sabit search_path; anon ve authenticated EXECUTE alamaz ve çağrıyı 42501 ile reddedilir; service_role çalıştırır.
 *   - pg_cron: iş adı, zamanı, komutu; migration ikinci kez uygulanınca tek kalır; pg_cron YOKKEN migration düşmez (uyarı verir).
 *   - migration idempotent; geri alma günlük doluyken onaysız reddeder, onayla kaldırır (satis_talep'e dokunmaz); yeniden uygulanır.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Geçici veritabanı açar ve siler; adres yoksa DB kolları ATLANIR ve atlanmış kol
 * YEŞİL DEĞİLDİR. CI: `.github/workflows/siparis-tetik-pg.yml`, `VENTHUB_TEST_PG_ZORUNLU=1`. Yerelde (Postgres yok) KOŞULAMAZ: yalnız CI ölçer.
 * ⚠SINIRLAR: Supabase taklidi (auth.uid() claim okur; PostgREST ve JWT kancası yok); pg_cron GERÇEK DEĞİL (taklit: aynı adla upsert, unschedule);
 * zamanlayıcının gerçekten tetiklemesi ölçülemez (canlıda cron.job + ilk koşum kaydı ölçülür); tablo sahibi süper kullanıcı (FORCE RLS ölçülemez).
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-09_public_schema.sql'),
  erp1a: path.join(KOK, 'supabase/migrations/20261214083243_erp1a_yetki_ayar.sql'),
  sts46: path.join(KOK, 'supabase/migrations/20261222100000_sts46_satis_talep.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261222140000_sts48_satis_talep_imha.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261222140000_sts48_satis_talep_imha.geri-al.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

const T1 = '00000000-0000-4000-8000-0000000000c1'
const T2 = '00000000-0000-4000-8000-0000000000c2'
const SEED_KOSUM = '00000000-0000-4000-8000-0000000000c0'
const U = {
  admin: '00000000-0000-4000-8000-0000000002a1',
  viewer: '00000000-0000-4000-8000-0000000002a2',
  digerKiraci: '00000000-0000-4000-8000-0000000002a3',
}

const GUNLUK_KOLONLARI = ['id', 'kosum_id', 'tenant_id', 'kosum_zamani', 'silinen', 'kalan', 'parti_sayisi']

function tabandanBlok(taban: string, bas: string, bitis: string): string {
  const i = taban.indexOf(bas)
  if (i < 0) throw new Error(`taban beklenen ifadeyi icermiyor: ${bas}`)
  const j = taban.indexOf(bitis, i)
  if (j < 0) throw new Error(`taban blogu kapanmiyor: ${bas}`)
  return taban.slice(i, j + bitis.length)
}

function kurulumSql(): string {
  const taban = lf(YOL.taban)
  const varsayilanYetkiler = taban
    .split('\n')
    .filter((s) => s.startsWith('ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public"'))
    .map((s) => s.replace(' FOR ROLE "postgres"', ''))
  if (varsayilanYetkiler.length !== 12) throw new Error(`taban 12 varsayilan yetki icermeli, bulunan ${varsayilanYetkiler.length}`)
  const fonksiyon = (ad: string) => tabandanBlok(taban, `CREATE OR REPLACE FUNCTION "public"."${ad}"(`, '\n$$;')
  const tablo = (ad: string) => tabandanBlok(taban, `CREATE TABLE IF NOT EXISTS "public"."${ad}" (`, '\n);')
  const ifade = (bas: string) => tabandanBlok(taban, bas, ';\n')
  return [
    lf(YOL.onsoz),
    'grant usage on schema auth, public to anon, authenticated, service_role;',
    varsayilanYetkiler.join('\n'),
    fonksiyon('set_updated_at'),
    tablo('tenants'),
    tablo('user_profiles'),
    ifade('ALTER TABLE ONLY "public"."tenants"\n    ADD CONSTRAINT "tenants_pkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_pkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_id_fkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_tenant_id_fkey"'),
    // auth taklidi: önsözün NULL stub'ı claim okuyan sürümle değişir (yalnız bu gölge veritabanında)
    `create or replace function auth.uid() returns uuid language sql stable as $f$
       select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub', '')::uuid
     $f$;`,
    // pg_cron taklidi: aynı adla çağrılırsa işi günceller (gerçek pg_cron >= 1.4); önsözde unschedule YOK (migration onu da guard'lar)
    'create unique index if not exists cron_job_ad_uq on cron.job (jobname);',
    `create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $f$
       insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
       on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $f$;`,
    'create or replace function cron.unschedule(job_name text) returns boolean language sql as $f$ with d as (delete from cron.job where jobname = job_name returning 1) select count(*) > 0 from d $f$;',
    `insert into public.tenants (id, name) values ('${T1}', 'sts48-pg-t1'), ('${T2}', 'sts48-pg-t2');`,
  ].join('\n')
}

const TOHUM_SQL = `
insert into auth.users (id, email) select u, u::text || '@golge.invalid' from unnest(array[${Object.values(U).map((u) => `'${u}'::uuid`).join(',')}]) as u;
insert into public.user_profiles (id, role, tenant_id) values
  ('${U.admin}', 'admin', '${T1}'), ('${U.viewer}', 'viewer', '${T1}'), ('${U.digerKiraci}', 'admin', '${T2}');
insert into public.satis_talep_imha_gunlugu (kosum_id, tenant_id, silinen, kalan, parti_sayisi) values
  ('${SEED_KOSUM}', '${T1}', 7, 0, 1), ('${SEED_KOSUM}', '${T2}', 3, 2, 1);
`

const lit = (v: string | null): string => (v === null ? 'null' : `'${v.replace(/'/g, "''")}'`)

/** Tek talep satırı. e-posta ya da telefondan en az biri verilmeli (CHECK). */
function talepSql(tenant: string, o: { eposta?: string | null; telefon?: string | null; gecmis?: boolean; ad?: string } = {}): string {
  const eposta = o.eposta === undefined ? 'a@b.invalid' : o.eposta
  const telefon = o.telefon === undefined ? null : o.telefon
  const bitis = o.gecmis === false ? "now() + interval '12 months'" : "now() - interval '1 day'"
  return `insert into public.satis_talep (tenant_id, tur, yol, ad, eposta, telefon, ihtiyac, urunler, kvkk_aydinlatma_surumu, kvkk_onay_zamani, saklama_bitis)
          values ('${tenant}', 'teklif', 'b', ${lit(o.ad ?? 'Ayse')}, ${lit(eposta)}, ${lit(telefon)}, 'otel mutfagi egzozu', '[]'::jsonb, 'test-1', now() - interval '30 months', ${bitis})`
}

/** n adet süresi GEÇMİŞ satır (saklama_bitis farklı: sıra belirli). */
function topluGecmis(tenant: string, n: number, ad = 'Ayse'): string {
  return `insert into public.satis_talep (tenant_id, tur, yol, ad, eposta, ihtiyac, urunler, kvkk_aydinlatma_surumu, kvkk_onay_zamani, saklama_bitis)
          select '${tenant}', 'teklif', 'b', ${lit(ad)}, 'u' || g || '@b.invalid', 'x', '[]'::jsonb, 't', now() - interval '30 months', now() - interval '1 day' - (g || ' minutes')::interval
            from generate_series(1, ${n}) g`
}

type Ozet = { silinen: number; kalan: number; parti_sayisi: number }
type GunlukSatir = { t: string; silinen: number; kalan: number; parti_sayisi: number }

describe.skipIf(!URL_)("INV-SATIS-TALEP-PG-3 · satis_talep imha ve iletişimle silme gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  let c2: Client | null = null
  const bildirimler: string[] = []
  const AD = `vh_golge_sts48_${Date.now().toString(36)}_${process.pid}`

  function urlDb(ad: string): string {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  async function kod(f: () => Promise<unknown>): Promise<string | null> {
    try {
      await f()
      return null
    } catch (e) {
      return (e as { code?: string }).code ?? 'bilinmiyor'
    }
  }

  /** Rol ve claim ile tek işlemlik çalıştırma; her zaman geri alınır (her test temiz tabandan başlar). */
  async function olarak<T>(rol: 'anon' | 'authenticated' | 'service_role', sub: string | null, f: () => Promise<T>): Promise<T> {
    await c.query('begin')
    try {
      await c.query(`set local role ${rol}`)
      if (sub !== null) await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub, role: rol })])
      return await f()
    } finally {
      await c.query('rollback')
    }
  }

  const servis = <T,>(f: () => Promise<T>): Promise<T> => olarak('service_role', null, f)

  async function imha(parti?: number, azami?: number): Promise<Ozet> {
    const r =
      parti === undefined
        ? await c.query<{ r: Ozet }>('select public.satis_talep_imha() as r')
        : await c.query<{ r: Ozet }>('select public.satis_talep_imha($1, $2) as r', [parti, azami ?? 20])
    return r.rows[0].r
  }

  async function sayi(sql = 'select count(*) as n from public.satis_talep'): Promise<number> {
    return Number((await c.query<{ n: string }>(sql)).rows[0].n)
  }

  async function gunluk(): Promise<GunlukSatir[]> {
    const r = await c.query<GunlukSatir>(
      `select tenant_id::text as t, silinen, kalan, parti_sayisi from public.satis_talep_imha_gunlugu where kosum_id <> '${SEED_KOSUM}' order by tenant_id`,
    )
    return r.rows
  }

  async function sil(tenant: string | null, eposta: string | null, telefon: string | null, silme?: boolean): Promise<number> {
    const r =
      silme === undefined
        ? await c.query<{ n: number }>('select public.satis_talep_sil_iletisim($1, $2, $3) as n', [tenant, eposta, telefon])
        : await c.query<{ n: number }>('select public.satis_talep_sil_iletisim($1, $2, $3, $4) as n', [tenant, eposta, telefon, silme])
    return r.rows[0].n
  }

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ a: string | null; b: string | null; c: boolean }>(
      "select to_regclass('public.tenants')::text as a, to_regclass('public.user_profiles')::text as b, exists (select 1 from pg_namespace where nspname = 'auth') as c",
    )
    if (k.rows[0].a || k.rows[0].b || k.rows[0].c) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor: hicbir sey yazilmadi')
    await yonetim.query(`create database "${AD}"`)
    c = new Client({ connectionString: urlDb(AD) })
    c.on('notice', (n) => bildirimler.push(n.message ?? ''))
    await c.connect()
    await c.query(kurulumSql())
    await c.query(lf(YOL.erp1a))
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(lf(YOL.sts46))
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(TOHUM_SQL)
  }, 120_000)

  afterAll(async () => {
    await c2?.end().catch(() => undefined)
    await c?.end().catch(() => undefined)
    await yonetim?.query(`drop database if exists "${AD}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  // ───────────────────────── imha ─────────────────────────

  it('süresi geçen satır silinir, güncel kalır; ad/e-posta saklama_bitis dışında okunmaz; ikinci çağrı yeni iş bulmaz', async () => {
    await servis(async () => {
      await c.query(talepSql(T1, { eposta: 'gecmis1@b.invalid' }))
      await c.query(talepSql(T1, { eposta: 'gecmis2@b.invalid' }))
      await c.query(talepSql(T1, { eposta: 'guncel@b.invalid', gecmis: false }))
      const r = await imha()
      expect(r).toEqual({ silinen: 2, kalan: 0, parti_sayisi: 1 })
      expect((await c.query<{ e: string }>('select eposta as e from public.satis_talep')).rows.map((x) => x.e)).toEqual(['guncel@b.invalid'])
      expect(await imha()).toEqual({ silinen: 0, kalan: 0, parti_sayisi: 0 })
      expect(await sayi()).toBe(1)
    })
  })

  it('parti sınırı ve çok partili döngü: 25 satır, parti 10 → 3 parti (10,10,5); azami parti dolunca kalan>0, ikinci çağrı kalanı siler', async () => {
    await servis(async () => {
      await c.query(topluGecmis(T1, 25))
      expect(await imha(10, 20)).toEqual({ silinen: 25, kalan: 0, parti_sayisi: 3 })
    })
    await servis(async () => {
      await c.query(topluGecmis(T1, 25))
      expect(await imha(10, 2)).toEqual({ silinen: 20, kalan: 5, parti_sayisi: 2 })
      expect(await sayi()).toBe(5)
      const g = await gunluk()
      expect(g.find((x) => x.t === T1)).toEqual({ t: T1, silinen: 20, kalan: 5, parti_sayisi: 2 })
      // ikinci çağrı kalanı siler (parti 5 < 10: tek parti)
      expect(await imha(10, 20)).toEqual({ silinen: 5, kalan: 0, parti_sayisi: 1 })
      expect(await sayi()).toBe(0)
    })
  })

  it('tam bölünen sayıda boş parti sayılmaz: 20 satır, parti 10 → 2 parti', async () => {
    await servis(async () => {
      await c.query(topluGecmis(T1, 20))
      expect(await imha(10, 20)).toEqual({ silinen: 20, kalan: 0, parti_sayisi: 2 })
    })
  })

  it('en eski süresi geçen satır önce gider (saklama_bitis sırası)', async () => {
    await servis(async () => {
      await c.query(topluGecmis(T1, 5)) // u5 en eski (1 gün + 5 dk), u1 en yeni
      await imha(2, 1) // tek parti, 2 satır
      const kalan = (await c.query<{ e: string }>('select eposta as e from public.satis_talep order by eposta')).rows.map((x) => x.e)
      expect(kalan).toEqual(['u1@b.invalid', 'u2@b.invalid', 'u3@b.invalid'])
    })
  })

  it('iki kiracı: her kiracı kendi süresi geçen satırlarından silinir, güncel satırlar iki kiracıda da kalır; günlük kiracı başına', async () => {
    await servis(async () => {
      await c.query(talepSql(T1, { eposta: 'a1@b.invalid' }))
      await c.query(talepSql(T1, { eposta: 'a2@b.invalid' }))
      await c.query(talepSql(T1, { eposta: 'a3@b.invalid', gecmis: false }))
      await c.query(talepSql(T2, { eposta: 'b1@b.invalid' }))
      await c.query(talepSql(T2, { eposta: 'b2@b.invalid', gecmis: false }))
      expect(await imha()).toEqual({ silinen: 3, kalan: 0, parti_sayisi: 1 })
      expect((await c.query<{ t: string; n: string }>('select tenant_id::text as t, count(*) as n from public.satis_talep group by 1 order by 1')).rows).toEqual([
        { t: T1, n: '1' },
        { t: T2, n: '1' },
      ])
      expect(await gunluk()).toEqual([
        { t: T1, silinen: 2, kalan: 0, parti_sayisi: 1 },
        { t: T2, silinen: 1, kalan: 0, parti_sayisi: 1 },
      ])
    })
  })

  it('silinecek şey olmasa da her kiracıya 0 satırı yazar ("çalıştı" sinyali); günlük KİŞİSEL VERİ taşımaz', async () => {
    await servis(async () => {
      await c.query(talepSql(T1, { eposta: 'sakla@b.invalid', ad: 'Gizli Kisi', gecmis: false }))
      expect(await imha()).toEqual({ silinen: 0, kalan: 0, parti_sayisi: 0 })
      expect(await gunluk()).toEqual([
        { t: T1, silinen: 0, kalan: 0, parti_sayisi: 0 },
        { t: T2, silinen: 0, kalan: 0, parti_sayisi: 0 },
      ])
      await c.query(talepSql(T1, { eposta: 'sil@b.invalid', ad: 'Gizli Kisi' }))
      await imha()
      // kolon allowlist'i: kişisel veri kolonu eklenemez
      const kolonlar = (await c.query<{ c: string }>("select column_name as c from information_schema.columns where table_schema = 'public' and table_name = 'satis_talep_imha_gunlugu' order by ordinal_position")).rows.map((x) => x.c)
      expect(kolonlar).toEqual(GUNLUK_KOLONLARI)
      expect(await sayi("select count(*) as n from public.satis_talep_imha_gunlugu g where g::text ~* 'gizli|b\\.invalid|otel'")).toBe(0)
    })
  })

  it('parametre sınırları: p_parti 1..1000, p_azami_parti 1..50 (22023)', async () => {
    for (const [parti, azami] of [
      [0, 20],
      [1001, 20],
      [-5, 20],
      [10, 0],
      [10, 51],
    ] as Array<[number, number]>) {
      expect(await kod(() => servis(() => imha(parti, azami))), `${parti}/${azami}`).toBe('22023')
    }
    expect(await kod(() => servis(() => c.query('select public.satis_talep_imha(null, 20)')))).toBe('22023')
    expect(await kod(() => servis(() => c.query('select public.satis_talep_imha(10, null)')))).toBe('22023')
    expect(await kod(() => servis(() => imha(1000, 50)))).toBeNull() // sınır değerleri kabul
    expect(await kod(() => servis(() => imha(1, 1)))).toBeNull()
  })

  it('skip locked: başka bağlantı satırı tutarken imha atlar (kalan>0), bırakınca siler', async () => {
    c2 = new Client({ connectionString: urlDb(AD) })
    await c2.connect()
    try {
      await c.query(talepSql(T1, { eposta: 'kilit1@b.invalid', ad: 'sts48-kilit' }))
      await c.query(talepSql(T1, { eposta: 'kilit2@b.invalid', ad: 'sts48-kilit' }))
      await c.query(talepSql(T1, { eposta: 'serbest@b.invalid', ad: 'sts48-serbest' }))
      await c2.query('begin')
      await c2.query("select id from public.satis_talep where ad = 'sts48-kilit' for update")
      const r1 = await imha()
      expect(r1).toEqual({ silinen: 1, kalan: 2, parti_sayisi: 1 }) // serbest silindi, kilitli ikisi atlandı ve KALAN sayıldı
      expect(await sayi("select count(*) as n from public.satis_talep where ad = 'sts48-kilit'")).toBe(2)
      await c2.query('rollback')
      const r2 = await imha()
      expect(r2).toEqual({ silinen: 2, kalan: 0, parti_sayisi: 1 })
    } finally {
      await c2.query('rollback').catch(() => undefined)
      await c2.end().catch(() => undefined)
      c2 = null
      await c.query("delete from public.satis_talep where ad like 'sts48-%'")
      await c.query(`delete from public.satis_talep_imha_gunlugu where kosum_id <> '${SEED_KOSUM}'`)
    }
  })

  // ───────────────────────── iletişimle silme ─────────────────────────

  it('kuru kip varsayılan: sayar, silmez; p_silme=true siler; e-posta harf/boşluktan, telefon biçimden bağımsız', async () => {
    await servis(async () => {
      await c.query(talepSql(T1, { eposta: 'Ali@B.invalid', telefon: '+90 555 111 22 33', gecmis: false }))
      expect(await sil(T1, '  ALI@b.invalid ', null)).toBe(1)
      expect(await sil(T1, 'ali@b.invalid', null, false)).toBe(1)
      expect(await sil(T1, null, '90-555-111-22-33')).toBe(1) // yalnız rakamlar
      expect(await sayi()).toBe(1) // hiçbiri silmedi
      expect(await sil(T1, 'ali@b.invalid', null, true)).toBe(1)
      expect(await sayi()).toBe(0)
    })
  })

  it('kiracı sınırı: yanlış kiracı 0 döner ve silmez; aynı e-posta başka kiracıda dokunulmaz kalır', async () => {
    await servis(async () => {
      await c.query(talepSql(T1, { eposta: 'ortak@b.invalid', gecmis: false }))
      await c.query(talepSql(T2, { eposta: 'ortak@b.invalid', gecmis: false }))
      expect(await sil(T2, 'ortak@b.invalid', null, true)).toBe(1) // yalnız T2'ninki
      expect((await c.query<{ t: string }>('select tenant_id::text as t from public.satis_talep')).rows.map((x) => x.t)).toEqual([T1])
      expect(await sil('00000000-0000-4000-8000-0000000000ff', 'ortak@b.invalid', null, true)).toBe(0) // var olmayan kiracı
      expect(await sayi()).toBe(1)
    })
  })

  it('e-posta + telefon İKİSİ verilirse AND; yalnız biri verilirse o eşleşir; e-postası olmayan satır e-posta ile eşleşmez', async () => {
    await servis(async () => {
      await c.query(talepSql(T1, { eposta: 'x@b.invalid', telefon: '5551110000', gecmis: false })) // A
      await c.query(talepSql(T1, { eposta: 'x@b.invalid', telefon: '5552220000', gecmis: false })) // B
      await c.query(talepSql(T1, { eposta: 'y@b.invalid', telefon: '5551110000', gecmis: false })) // C
      await c.query(talepSql(T1, { eposta: null, telefon: '5553330000', gecmis: false })) // D (e-postasız)
      expect(await sil(T1, 'x@b.invalid', null)).toBe(2) // A, B
      expect(await sil(T1, null, '5551110000')).toBe(2) // A, C
      expect(await sil(T1, 'x@b.invalid', '5551110000')).toBe(1) // yalnız A (AND)
      expect(await sil(T1, 'x@b.invalid', '5553330000')).toBe(0) // hiçbiri ikisini birden taşımaz
      expect(await sil(T1, 'y@b.invalid', null)).toBe(1)
      expect(await sil(T1, null, '5553330000', true)).toBe(1)
      expect(await sil(T1, 'x@b.invalid', '5551110000', true)).toBe(1) // A silindi
      expect(await sayi()).toBe(2) // A ve D silindi; B ve C kaldı
    })
  })

  it('geçersiz çağrılar 22023: kiracı yok, ikisi de boş, boşluk, rakamsız telefon (AND kuralı sessizce genişlemez)', async () => {
    const dene = (t: string | null, e: string | null, tel: string | null) => kod(() => servis(() => sil(t, e, tel)))
    expect(await dene(null, 'x@b.invalid', null)).toBe('22023')
    expect(await dene(T1, null, null)).toBe('22023')
    expect(await dene(T1, '', '')).toBe('22023')
    expect(await dene(T1, '   ', '  ')).toBe('22023')
    expect(await dene(T1, 'x@b.invalid', 'abc')).toBe('22023') // telefon verildi ama rakam yok
    expect(await dene(T1, null, 'abc')).toBe('22023')
    expect(await dene(T1, 'x@b.invalid', null)).toBeNull()
    // p_silme null → kuru kip (silmez)
    await servis(async () => {
      await c.query(talepSql(T1, { eposta: 'nul@b.invalid', gecmis: false }))
      expect((await c.query<{ n: number }>('select public.satis_talep_sil_iletisim($1, $2, null, null) as n', [T1, 'nul@b.invalid'])).rows[0].n).toBe(1)
      expect(await sayi()).toBe(1)
    })
  })

  // ───────────────────────── yetki ─────────────────────────

  it('işlevler DEFINER + sabit search_path; anon ve authenticated EXECUTE alamaz ve çağıramaz; service_role çalıştırır', async () => {
    const meta = await c.query<{ ad: string; definer: boolean; cfg: string[] | null; a: boolean; b: boolean; s: boolean }>(`
      select p.proname as ad, p.prosecdef as definer, p.proconfig as cfg,
             has_function_privilege('anon', p.oid, 'EXECUTE') as a,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') as b,
             has_function_privilege('service_role', p.oid, 'EXECUTE') as s
        from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('satis_talep_imha', 'satis_talep_sil_iletisim') order by 1`)
    expect(meta.rows).toHaveLength(2)
    for (const r of meta.rows) {
      expect(r.definer, r.ad).toBe(true)
      expect(r.cfg, r.ad).toEqual(['search_path=""'])
      expect({ a: r.a, b: r.b, s: r.s }, r.ad).toEqual({ a: false, b: false, s: true })
    }
    // PUBLIC'e de açık değil (proacl'de "=X" girdisi yok)
    expect((await c.query<{ n: string }>("select count(*) as n from pg_proc p, aclexplode(p.proacl) a where p.pronamespace = 'public'::regnamespace and p.proname in ('satis_talep_imha', 'satis_talep_sil_iletisim') and a.grantee = 0")).rows[0].n).toBe('0')
    for (const rol of ['anon', 'authenticated'] as const) {
      expect(await kod(() => olarak(rol, U.admin, () => c.query('select public.satis_talep_imha()'))), `imha ${rol}`).toBe('42501')
      expect(await kod(() => olarak(rol, U.admin, () => c.query('select public.satis_talep_sil_iletisim($1, $2, null)', [T1, 'x@b.invalid']))), `sil ${rol}`).toBe('42501')
    }
    expect(await kod(() => servis(() => imha()))).toBeNull()
  })

  it('günlük: kendi kiracısının yöneticisi yalnız kendi satırlarını görür; yetkisiz, başka kiracı ve anon görmez; istemci yazamaz', async () => {
    const goren = (sub: string) => olarak('authenticated', sub, async () => (await c.query<{ t: string }>('select tenant_id::text as t from public.satis_talep_imha_gunlugu order by 1')).rows.map((x) => x.t))
    expect(await goren(U.admin)).toEqual([T1])
    expect(await goren(U.digerKiraci)).toEqual([T2])
    expect(await goren(U.viewer)).toEqual([]) // teklif alanında gör yetkisi yok
    expect(await kod(() => olarak('anon', null, () => c.query('select 1 from public.satis_talep_imha_gunlugu')))).toBe('42501')
    for (const sql of [
      `insert into public.satis_talep_imha_gunlugu (kosum_id, tenant_id) values (gen_random_uuid(), '${T1}')`,
      'update public.satis_talep_imha_gunlugu set silinen = 0',
      'delete from public.satis_talep_imha_gunlugu',
    ]) {
      expect(await kod(() => olarak('authenticated', U.admin, () => c.query(sql))), sql).toBe('42501')
      expect(await kod(() => olarak('anon', null, () => c.query(sql))), sql).toBe('42501')
    }
    expect(await kod(() => servis(() => c.query(`insert into public.satis_talep_imha_gunlugu (kosum_id, tenant_id) values (gen_random_uuid(), '${T1}')`)))).toBeNull()
  })

  // ───────────────────────── pg_cron, idempotens, geri alma ─────────────────────────

  it('pg_cron işi: ad, zaman, komut; migration ikinci kez uygulanınca tek kalır; günlük/fonksiyon/politika sayısı sabit', async () => {
    const j = async () => (await c.query<{ n: string; schedule: string; command: string }>("select count(*) over () as n, schedule, command from cron.job where jobname = 'satis-talep-imha'")).rows
    expect(await j()).toEqual([{ n: '1', schedule: '23 3 * * *', command: 'select public.satis_talep_imha()' }])
    const govde = async (): Promise<string> =>
      (await c.query<{ h: string }>("select md5(string_agg(prosrc, '|' order by proname)) as h from pg_proc where pronamespace = 'public'::regnamespace and proname in ('satis_talep_imha', 'satis_talep_sil_iletisim')")).rows[0].h
    const once = await govde()
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await j()).length).toBe(1)
    expect(await govde()).toBe(once)
    expect(await sayi("select count(*) as n from pg_policies where tablename = 'satis_talep_imha_gunlugu'")).toBe(4)
    expect(await sayi("select count(*) as n from pg_indexes where tablename = 'satis_talep' and indexname = 'satis_talep_saklama_bitis_idx'")).toBe(1)
  })

  it('geri alma: günlük doluyken onaysız reddeder; onayla işi, iki işlevi, günlüğü kaldırır; satis_talep KALIR; yeniden uygulanır', async () => {
    expect(await sayi('select count(*) as n from public.satis_talep_imha_gunlugu')).toBeGreaterThan(0)
    expect(await kod(() => c.query(lf(YOL.geri)))).toBe('P0001')
    await c.query('rollback').catch(() => undefined)
    expect((await c.query<{ t: string }>("select to_regclass('public.satis_talep_imha_gunlugu')::text as t")).rows[0].t).toBe('satis_talep_imha_gunlugu')
    expect(await sayi("select count(*) as n from cron.job where jobname = 'satis-talep-imha'")).toBe(1) // reddedilince iş de yerinde (atomik)
    await c.query(`begin; select set_config('sts48.geri_alma_gunluk_silme_onayi', 'evet', true);`)
    await c.query(lf(YOL.geri).replace(/^begin;/m, '').replace(/^commit;\s*$/m, ''))
    await c.query('commit')
    expect((await c.query<{ t: string | null }>("select to_regclass('public.satis_talep_imha_gunlugu')::text as t")).rows[0].t).toBeNull()
    expect((await c.query<{ t: string | null }>("select to_regprocedure('public.satis_talep_imha(integer,integer)')::text as t")).rows[0].t).toBeNull()
    expect((await c.query<{ t: string | null }>("select to_regprocedure('public.satis_talep_sil_iletisim(uuid,text,text,boolean)')::text as t")).rows[0].t).toBeNull()
    expect(await sayi("select count(*) as n from cron.job where jobname = 'satis-talep-imha'")).toBe(0)
    expect((await c.query<{ t: string | null }>("select to_regclass('public.satis_talep')::text as t")).rows[0].t).toBe('satis_talep')
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await c.query<{ t: string | null }>("select to_regclass('public.satis_talep_imha_gunlugu')::text as t")).rows[0].t).toBe('satis_talep_imha_gunlugu')
    expect(await sayi("select count(*) as n from cron.job where jobname = 'satis-talep-imha'")).toBe(1)
  })

  it('pg_cron YOKKEN migration düşmez (uyarı verir) ve işlevler çalışır (CI gölge veritabanı koşulu)', async () => {
    await c.query('drop schema cron cascade')
    bildirimler.length = 0
    expect(await kod(() => c.query(lf(YOL.mig)))).toBeNull()
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(bildirimler.some((m) => m.includes('[STS-48] pg_cron YOK')), `uyari yok: ${JSON.stringify(bildirimler.slice(-4))}`).toBe(true)
    await servis(async () => {
      await c.query(talepSql(T1, { eposta: 'cronsuz@b.invalid' }))
      expect((await imha()).silinen).toBe(1)
    })
    // geri alma da cron YOKKEN düşmez
    await c.query(`begin; select set_config('sts48.geri_alma_gunluk_silme_onayi', 'evet', true);`)
    await c.query(lf(YOL.geri).replace(/^begin;/m, '').replace(/^commit;\s*$/m, ''))
    await c.query('commit')
    expect((await c.query<{ t: string | null }>("select to_regprocedure('public.satis_talep_imha(integer,integer)')::text as t")).rows[0].t).toBeNull()
  })
})

describe('INV-SATIS-TALEP-PG-3 · koşul', () => {
  it.skipIf(!ZORUNLU)('VENTHUB_TEST_PG_ZORUNLU=1 iken adres tanımlı olmalı (atlanmış kol yeşil sayılmaz)', () => {
    expect(URL_.length).toBeGreaterThan(0)
  })
})
