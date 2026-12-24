// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-SATIS-TALEP-IZIN-PG-1 · STS-81: satis_talep pazarlama izni kolonları DAVRANIŞI gerçek Postgres'te.
 *
 * `sts81-satis-talep-pazarlama-izni.test.ts` migration METNİNİ okur; bu dosya STS-46 migration'ını ERP-1a üstüne uygular, bir satır
 * yazar, sonra STS-81 migration'ını uygular ve ölçer:
 *   - mevcut satır default false ile geçerli kalır (zaman ve sürüm null); iki kısıt doğrulanmış.
 *   - CHECK: izin false + zaman dolu, izin false + sürüm dolu, izin true + sürüm boş, izin true + zaman boş, geçersiz sürüm biçimi → 23514;
 *     izin true + ikisi dolu ve izin false + ikisi null kabul.
 *   - yazma yasağı bozulmadı: anon ve authenticated yeni kolonlara da yazamaz (42501); service_role yazar.
 *   - migration ikinci kez uygulanınca hatasız ve kısıt sayısı değişmez.
 *   - geri alma: izinli satır varken onaysız reddeder (veri yerinde); onayla kolon ve kısıtları kaldırır; yeniden uygulanır.
 *     İzinli satır yokken onaysız da çalışır.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Geçici veritabanı açar ve siler; adres yoksa DB kolları ATLANIR ve
 * atlanmış kol YEŞİL DEĞİLDİR. CI: `.github/workflows/siparis-tetik-pg.yml`, `VENTHUB_TEST_PG_ZORUNLU=1`.
 * ⚠SINIRLAR: Supabase taklidi (auth.uid() claim okur; PostgREST ve JWT kancası yok); tablo sahibi süper kullanıcı (FORCE RLS ölçülemez);
 * tabandan yalnız tenants/user_profiles çekilir; hesap_talepler migration'ı (kullanici_id) uygulanmaz, bu işle ilgisizdir.
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-09_public_schema.sql'),
  erp1a: path.join(KOK, 'supabase/migrations/20261214083243_erp1a_yetki_ayar.sql'),
  sts46: path.join(KOK, 'supabase/migrations/20261222100000_sts46_satis_talep.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261224150000_sts81_satis_talep_pazarlama_izni.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261224150000_sts81_satis_talep_pazarlama_izni.geri-al.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

const T1 = '00000000-0000-4000-8000-0000000000c1'
const ADMIN = '00000000-0000-4000-8000-0000000002a1'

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
    `insert into public.tenants (id, name) values ('${T1}', 'sts81-pg-t1');`,
  ].join('\n')
}

const TOHUM_SQL = `
insert into auth.users (id, email) values ('${ADMIN}', '${ADMIN}@golge.invalid');
insert into public.user_profiles (id, role, tenant_id) values ('${ADMIN}', 'admin', '${T1}');
`

/** Zorunlu alanları dolu geçerli bir talep; `alanlar`/`degerler` ek kolonlardır. */
const EKLE = (alanlar = '', degerler = '') =>
  `insert into public.satis_talep (tenant_id, tur, yol, ad, eposta, ihtiyac, kvkk_aydinlatma_surumu, kvkk_onay_zamani, saklama_bitis${alanlar ? ', ' + alanlar : ''})
   values ('${T1}', 'teklif', 'b', 'Ayse', 'a@b.invalid', 'otel mutfagi egzozu', 'test-1', now(), now() + interval '24 months'${degerler ? ', ' + degerler : ''})`

describe.skipIf(!URL_)("INV-SATIS-TALEP-IZIN-PG-1 · satis_talep pazarlama izni gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const AD = `vh_golge_sts81_${Date.now().toString(36)}_${process.pid}`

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

  /** Rol ve claim ile tek işlemlik çalıştırma; her zaman geri alınır. */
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

  const servisEkle = (alanlar: string, degerler: string) => kod(() => olarak('service_role', null, () => c.query(EKLE(alanlar, degerler))))
  const kolonlar = async (): Promise<string[]> =>
    (await c.query<{ k: string }>("select column_name as k from information_schema.columns where table_schema = 'public' and table_name = 'satis_talep' and column_name like 'pazarlama_izni%' order by 1")).rows.map((r) => r.k)

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ a: string | null; b: string | null; c: boolean }>(
      "select to_regclass('public.tenants')::text as a, to_regclass('public.user_profiles')::text as b, exists (select 1 from pg_namespace where nspname = 'auth') as c",
    )
    if (k.rows[0].a || k.rows[0].b || k.rows[0].c) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor: hicbir sey yazilmadi')
    await yonetim.query(`create database "${AD}"`)
    c = new Client({ connectionString: urlDb(AD) })
    await c.connect()
    await c.query(kurulumSql())
    await c.query(lf(YOL.erp1a))
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(lf(YOL.sts46))
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(TOHUM_SQL)
    // MEVCUT satır: STS-81 migration'ından ÖNCE yazılır (süper kullanıcı RLS'i atlar)
    await c.query(EKLE())
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
  }, 120_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    await yonetim?.query(`drop database if exists "${AD}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  it('üç kolon doğru tip, boşluk ve varsayılanla eklendi', async () => {
    const r = await c.query<{ column_name: string; data_type: string; is_nullable: string; column_default: string | null }>(
      "select column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema = 'public' and table_name = 'satis_talep' and column_name like 'pazarlama_izni%' order by column_name",
    )
    expect(r.rows).toEqual([
      { column_name: 'pazarlama_izni', data_type: 'boolean', is_nullable: 'NO', column_default: 'false' },
      { column_name: 'pazarlama_izni_at', data_type: 'timestamp with time zone', is_nullable: 'YES', column_default: null },
      { column_name: 'pazarlama_izni_metin_surumu', data_type: 'text', is_nullable: 'YES', column_default: null },
    ])
  })

  it('mevcut satır default false ile geçerli kalır; iki kısıt doğrulanmış', async () => {
    const r = await c.query<{ n: string; izin: boolean; at: string | null; surum: string | null }>(
      'select count(*) over () as n, pazarlama_izni as izin, pazarlama_izni_at::text as at, pazarlama_izni_metin_surumu as surum from public.satis_talep',
    )
    expect(r.rows).toHaveLength(1)
    expect(r.rows[0]).toMatchObject({ n: '1', izin: false, at: null, surum: null })
    const k = await c.query<{ conname: string; convalidated: boolean }>(
      "select conname, convalidated from pg_constraint where conrelid = 'public.satis_talep'::regclass and conname like 'satis_talep_pazarlama_izni%' order by 1",
    )
    expect(k.rows).toEqual([
      { conname: 'satis_talep_pazarlama_izni_kanit_ck', convalidated: true },
      { conname: 'satis_talep_pazarlama_izni_surum_ck', convalidated: true },
    ])
  })

  it('izni verilmemiş yeni talepte kolonlar yazılmadan geçer (default false, zaman ve sürüm null)', async () => {
    expect(await servisEkle('', '')).toBeNull()
  })

  it('DB CHECK: izin-kanıt tutarsızlığı ve geçersiz sürüm biçimi 23514; tutarlı değerler kabul', async () => {
    // izin false iken zaman ya da sürüm dolu
    expect(await servisEkle('pazarlama_izni_at', 'now()')).toBe('23514')
    expect(await servisEkle('pazarlama_izni_metin_surumu', "'2026-12-24'")).toBe('23514')
    expect(await servisEkle('pazarlama_izni, pazarlama_izni_at, pazarlama_izni_metin_surumu', "false, now(), '2026-12-24'")).toBe('23514')
    // izin true iken zaman ya da sürüm boş
    expect(await servisEkle('pazarlama_izni', 'true')).toBe('23514')
    expect(await servisEkle('pazarlama_izni, pazarlama_izni_at', 'true, now()')).toBe('23514')
    expect(await servisEkle('pazarlama_izni, pazarlama_izni_metin_surumu', "true, '2026-12-24'")).toBe('23514')
    // geçersiz sürüm biçimi (izin true ve zaman dolu olsa da)
    for (const surum of ['v1', '2026-12-4', '2026/12/24', '20261224', '2026-12-24x', 'x2026-12-24', '2026-12-24\n', '']) {
      const sql = EKLE('pazarlama_izni, pazarlama_izni_at, pazarlama_izni_metin_surumu', `true, now(), $1`)
      const kodu = await kod(() => olarak('service_role', null, () => c.query(sql, [surum])))
      expect(kodu, JSON.stringify(surum)).toBe('23514')
    }
    // NULL izin: kolon NOT NULL
    expect(await servisEkle('pazarlama_izni', 'null')).toBe('23502')
    // tutarlı değerler
    expect(await servisEkle('pazarlama_izni, pazarlama_izni_at, pazarlama_izni_metin_surumu', "true, now(), '2026-12-24'")).toBeNull()
    expect(await servisEkle('pazarlama_izni, pazarlama_izni_at, pazarlama_izni_metin_surumu', 'false, null, null')).toBeNull()
  })

  it('yazma yasağı bozulmadı: anon ve authenticated yeni kolonlara da yazamaz ve anon okuyamaz', async () => {
    const izinli = EKLE('pazarlama_izni, pazarlama_izni_at, pazarlama_izni_metin_surumu', "true, now(), '2026-12-24'")
    expect(await kod(() => olarak('anon', null, () => c.query(izinli)))).toBe('42501')
    expect(await kod(() => olarak('authenticated', ADMIN, () => c.query(izinli)))).toBe('42501')
    expect(await kod(() => olarak('authenticated', ADMIN, () => c.query('update public.satis_talep set pazarlama_izni = false')))).toBe('42501')
    expect(await kod(() => olarak('anon', null, () => c.query('select pazarlama_izni from public.satis_talep')))).toBe('42501')
    // dört politika ve tablo düzeyi yetki aynen duruyor
    expect((await c.query("select count(*) as n from pg_policies where tablename = 'satis_talep'")).rows[0].n).toBe('4')
    // RLS açık kalmalı (politika sayısı RLS kapalıyken de 4 kalır)
    expect((await c.query("select relrowsecurity from pg_class where oid = 'public.satis_talep'::regclass")).rows[0].relrowsecurity).toBe(true)
    const g = await c.query<{ a: boolean; i: boolean }>(
      "select has_table_privilege('anon', 'public.satis_talep', 'SELECT') as a, has_table_privilege('authenticated', 'public.satis_talep', 'INSERT') as i",
    )
    expect(g.rows[0]).toEqual({ a: false, i: false })
  })

  it('migration ikinci kez uygulanınca hatasız; kısıt ve kolon sayısı değişmez', async () => {
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(await kolonlar()).toHaveLength(3)
    expect((await c.query("select count(*) as n from pg_constraint where conrelid = 'public.satis_talep'::regclass and conname like 'satis_talep_pazarlama_izni%'")).rows[0].n).toBe('2')
  })

  it('geri alma: izinli satır varken onaysız reddeder (veri yerinde); onayla kaldırır; yeniden uygulanır', async () => {
    const izinli = async (): Promise<number> => Number((await c.query<{ n: string }>('select count(*) as n from public.satis_talep where pazarlama_izni')).rows[0].n)
    // kalıcı izinli satır (süper kullanıcı; önceki testlerin yazımları geri alınır)
    await c.query(EKLE('pazarlama_izni, pazarlama_izni_at, pazarlama_izni_metin_surumu', "true, now(), '2026-12-24'"))
    expect(await izinli()).toBe(1)
    expect(await kod(() => c.query(lf(YOL.geri)))).toBe('P0001')
    await c.query('rollback').catch(() => undefined)
    expect(await kolonlar()).toHaveLength(3)
    expect(await izinli()).toBe(1)

    await c.query(`begin; select set_config('sts81.geri_alma_veri_silme_onayi', 'evet', true);`)
    await c.query(lf(YOL.geri).replace(/^begin;/m, '').replace(/^commit;\s*$/m, ''))
    await c.query('commit')
    expect(await kolonlar()).toEqual([])
    expect((await c.query("select count(*) as n from pg_constraint where conname like 'satis_talep_pazarlama_izni%'")).rows[0].n).toBe('0')
    // tablo ve STS-46 yetki modeli yerinde
    expect((await c.query("select to_regclass('public.satis_talep')::text as t")).rows[0].t).toBe('satis_talep')
    expect((await c.query("select count(*) as n from pg_policies where tablename = 'satis_talep'")).rows[0].n).toBe('4')

    // yeniden uygulanır; izinli satır yoksa geri alma onaysız da çalışır
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(await kolonlar()).toHaveLength(3)
    expect(await izinli()).toBe(0)
    await c.query(lf(YOL.geri))
    expect(await kolonlar()).toEqual([])
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(await kolonlar()).toHaveLength(3)
  })
})

describe('INV-SATIS-TALEP-IZIN-PG-1 · koşul', () => {
  it.skipIf(!ZORUNLU)('VENTHUB_TEST_PG_ZORUNLU=1 iken adres tanımlı olmalı (atlanmış kol yeşil sayılmaz)', () => {
    expect(URL_.length).toBeGreaterThan(0)
  })
})
