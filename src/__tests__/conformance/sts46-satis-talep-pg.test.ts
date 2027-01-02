// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-SATIS-TALEP-PG-1 · STS-46 PR-A: satis_talep ve erp_yetki_alan_k DAVRANIŞI gerçek Postgres'te.
 *
 * `sts46-satis-talep.test.ts` migration METNİNİ okur; bu dosya migration'ı ERP-1a üstüne OLDUĞU GİBİ uygular ve ölçer:
 *   - okuma: sistem yöneticisi ve `sales` (satış) görür; `warehouse`, `moderator`, `viewer`, `user` GÖRMEZ; firma rolünde yalnız
 *     teklif alanında "gör" yetkisi olan görür (lojistik, servis, iade yetkisi olan GÖRMEZ: erp_yetki_k('satis','gor') onlara açıktır);
 *     başka kiracının kullanıcısı göremez; profilsiz kullanıcı göremez.
 *   - anonim okuyamaz ve yazamaz; authenticated yazamaz; service_role yazar.
 *   - DB CHECK'leri: B yolu ihtiyaçsız, telefon/WhatsApp dönüşünde telefonsuz, geri aramada telefonsuz, A yolunda ürünsüz → 23514.
 *   - erp_yetki_alan_k anon'a kapalı; mevcut erp_* fonksiyonları DEĞİŞMEDİ (gövde md5 eşit).
 *   - firma_ayar teklif.talep_saklama_ay her kiracıda tohumlandı; migration ikinci kez uygulanınca hatasız; geri alma veri varken
 *     onaysız reddeder, onayla siler; yeniden uygulanır.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Geçici veritabanı açar ve siler; adres yoksa DB kolları ATLANIR ve
 * atlanmış kol YEŞİL DEĞİLDİR. CI: `.github/workflows/siparis-tetik-pg.yml`, `VENTHUB_TEST_PG_ZORUNLU=1`.
 * ⚠SINIRLAR: Supabase taklidi (auth.uid() claim okur; PostgREST ve JWT kancası yok); tablo sahibi süper kullanıcı (FORCE RLS ölçülemez);
 * tabandan yalnız tenants/user_profiles çekilir.
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-09_public_schema.sql'),
  erp1a: path.join(KOK, 'supabase/migrations/20261214083243_erp1a_yetki_ayar.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261222100000_sts46_satis_talep.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261222100000_sts46_satis_talep.geri-al.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

const T1 = '00000000-0000-4000-8000-0000000000b1'
const T2 = '00000000-0000-4000-8000-0000000000b2'
const U = {
  admin: '00000000-0000-4000-8000-0000000001a1',
  sales: '00000000-0000-4000-8000-0000000001a2',
  warehouse: '00000000-0000-4000-8000-0000000001a3',
  moderator: '00000000-0000-4000-8000-0000000001a4',
  viewer: '00000000-0000-4000-8000-0000000001a5',
  user: '00000000-0000-4000-8000-0000000001a6',
  teklifci: '00000000-0000-4000-8000-0000000001a7',
  depocu: '00000000-0000-4000-8000-0000000001a8',
  servisci: '00000000-0000-4000-8000-0000000001a9',
  digerKiraci: '00000000-0000-4000-8000-0000000001aa',
  profilsiz: '00000000-0000-4000-8000-0000000001ab',
}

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
    `insert into public.tenants (id, name) values ('${T1}', 'sts46-pg-t1'), ('${T2}', 'sts46-pg-t2');`,
  ].join('\n')
}

const TOHUM_SQL = `
insert into auth.users (id, email) select u, u::text || '@golge.invalid' from unnest(array[${Object.values(U).map((u) => `'${u}'::uuid`).join(',')}]) as u;
insert into public.user_profiles (id, role, tenant_id) values
  ('${U.admin}', 'admin', '${T1}'), ('${U.sales}', 'sales', '${T1}'), ('${U.warehouse}', 'warehouse', '${T1}'),
  ('${U.moderator}', 'moderator', '${T1}'), ('${U.viewer}', 'viewer', '${T1}'), ('${U.user}', 'user', '${T1}'),
  ('${U.teklifci}', 'viewer', '${T1}'), ('${U.depocu}', 'viewer', '${T1}'), ('${U.servisci}', 'viewer', '${T1}'),
  ('${U.digerKiraci}', 'admin', '${T2}');
insert into public.tenant_roles (tenant_id, kod, ad, sistem) values
  ('${T1}', 'teklifci', 'teklifci', false), ('${T1}', 'depocu', 'depocu', false), ('${T1}', 'servisci', 'servisci', false);
insert into public.role_permissions (tenant_id, rol_id, rol_sistem, alan, g)
  select '${T1}', r.id, false, x.alan, true from public.tenant_roles r
  join (values ('teklifci','teklif'), ('depocu','lojistik'), ('servisci','servis'), ('servisci','iade')) as x(kod, alan) on x.kod = r.kod
  where r.tenant_id = '${T1}';
insert into public.kullanici_rol (tenant_id, kullanici_id, rol_id)
  select '${T1}', u.id, r.id from (values ('${U.teklifci}'::uuid, 'teklifci'), ('${U.depocu}'::uuid, 'depocu'), ('${U.servisci}'::uuid, 'servisci')) as u(id, kod)
  join public.tenant_roles r on r.tenant_id = '${T1}' and r.kod = u.kod;
`

const ORNEK = (tenant: string, ek = '') =>
  `insert into public.satis_talep (tenant_id, tur, yol, ad, eposta, ihtiyac, urunler, kvkk_aydinlatma_surumu, kvkk_onay_zamani, saklama_bitis ${ek.split('|')[0] ?? ''})
   values ('${tenant}', 'teklif', 'b', 'Ayse', 'a@b.invalid', 'otel mutfagi egzozu', '[]', 'test-1', now(), now() + interval '24 months' ${ek.split('|')[1] ?? ''})`

describe.skipIf(!URL_)('INV-SATIS-TALEP-PG-1 · satis_talep ve erp_yetki_alan_k gerçek Postgres\'te', () => {
  let yonetim: Client
  let c: Client
  const AD = `vh_golge_sts46_${Date.now().toString(36)}_${process.pid}`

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

  async function yetkiVar(sub: string | null, alan = 'teklif', eylem = 'gor'): Promise<boolean> {
    return olarak('authenticated', sub, async () => (await c.query<{ k: boolean }>('select public.erp_yetki_alan_k($1, $2) as k', [alan, eylem])).rows[0].k)
  }

  async function gorulen(sub: string): Promise<number> {
    return olarak('authenticated', sub, async () => Number((await c.query<{ n: string }>('select count(*) as n from public.satis_talep')).rows[0].n))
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
    await c.connect()
    await c.query(kurulumSql())
    await c.query(lf(YOL.erp1a))
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(TOHUM_SQL)
    // her kiracıda bir talep (süper kullanıcı RLS'i atlar)
    await c.query(ORNEK(T1))
    await c.query(ORNEK(T2))
  }, 120_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    await yonetim?.query(`drop database if exists "${AD}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  it('sistem rolleri: admin ve sales (satış) görür; warehouse, moderator, viewer, user görmez', async () => {
    expect(await yetkiVar(U.admin)).toBe(true)
    expect(await yetkiVar(U.sales)).toBe(true)
    for (const sub of [U.warehouse, U.moderator, U.viewer, U.user]) expect(await yetkiVar(sub), sub).toBe(false)
  })

  it('firma rolleri: yalnız teklif alanında gör yetkisi olan görür; lojistik, servis ve iade yetkisi olan görmez', async () => {
    expect(await yetkiVar(U.teklifci)).toBe(true)
    expect(await yetkiVar(U.depocu)).toBe(false)
    expect(await yetkiVar(U.servisci)).toBe(false)
    // erp_yetki_k modül kararı depo ve servise 'satis' modülünü AÇAR; alan kararı bunu ayırır (bu testin varlık nedeni)
    const modul = await olarak('authenticated', U.depocu, async () => (await c.query<{ k: boolean }>("select public.erp_yetki_k('satis', 'gor') as k")).rows[0].k)
    expect(modul).toBe(true)
  })

  it('fail-closed: oturum yok, profilsiz kullanıcı, bilinmeyen alan ve eylem', async () => {
    expect(await yetkiVar(null)).toBe(false)
    expect(await yetkiVar(U.profilsiz)).toBe(false)
    expect(await yetkiVar(U.admin, 'bilinmeyen_alan')).toBe(false)
    expect(await yetkiVar(U.admin, 'teklif', 'maliyet')).toBe(false)
  })

  it('satır görünürlüğü: kendi kiracısının satırını görür, başkasınınkini görmez; yetkisizler 0 satır görür', async () => {
    expect(await gorulen(U.admin)).toBe(1)
    expect(await gorulen(U.teklifci)).toBe(1)
    expect(await gorulen(U.digerKiraci)).toBe(1) // t2 yöneticisi YALNIZ t2 satırını görür (t1'inkini değil)
    const t2 = await olarak('authenticated', U.digerKiraci, async () => (await c.query<{ t: string }>('select tenant_id::text as t from public.satis_talep')).rows.map((r) => r.t))
    expect(t2).toEqual([T2])
    for (const sub of [U.warehouse, U.moderator, U.viewer, U.user, U.depocu, U.servisci, U.profilsiz]) expect(await gorulen(sub), sub).toBe(0)
  })

  it('anonim okuyamaz ve yazamaz; authenticated yazamaz; service_role yazar', async () => {
    expect(await kod(() => olarak('anon', null, () => c.query('select 1 from public.satis_talep')))).toBe('42501')
    expect(await kod(() => olarak('anon', null, () => c.query(ORNEK(T1))))).toBe('42501')
    for (const sql of [ORNEK(T1), 'update public.satis_talep set durum = \'kapandi\'', 'delete from public.satis_talep']) {
      expect(await kod(() => olarak('authenticated', U.admin, () => c.query(sql))), sql).toBe('42501')
    }
    expect(await kod(() => olarak('service_role', null, () => c.query(ORNEK(T1))))).toBeNull()
  })

  it('DB CHECK: B yolu ihtiyaçsız, telefon/WhatsApp dönüşü telefonsuz, geri arama telefonsuz, A yolu ürünsüz reddedilir', async () => {
    const ekle = (sql: string) => kod(() => olarak('service_role', null, () => c.query(sql)))
    const govde = (alanlar: string, degerler: string) =>
      `insert into public.satis_talep (tenant_id, ad, kvkk_aydinlatma_surumu, kvkk_onay_zamani, saklama_bitis, ${alanlar}) values ('${T1}', 'Ayse', 't', now(), now() + interval '1 month', ${degerler})`
    expect(await ekle(govde('tur, yol, eposta', "'teklif', 'b', 'a@b.invalid'"))).toBe('23514') // ihtiyaç yok
    expect(await ekle(govde('tur, yol, eposta, ihtiyac, donus_kanallari', "'teklif', 'b', 'a@b.invalid', 'x', array['telefon']"))).toBe('23514')
    expect(await ekle(govde('tur, eposta', "'geri-arama', 'a@b.invalid'"))).toBe('23514')
    expect(await ekle(govde('tur, yol, eposta', "'teklif', 'a', 'a@b.invalid'"))).toBe('23514') // ürün yok
    expect(await ekle(govde('tur, yol, telefon', "'teklif', 'b', '5550000000'"))).toBe('23514') // b + ihtiyaç yok (telefon tek başına yetmez)
    expect(await ekle(govde('tur, yol, telefon, ihtiyac, donus_kanallari', "'teklif', 'b', '5550000000', 'x', array['telefon']"))).toBeNull()
    expect(await ekle(govde('tur, yol, eposta, urunler', `'teklif', 'a', 'a@b.invalid', '[{"sku":"X","adet":1}]'::jsonb`))).toBeNull()
    expect(await ekle(govde('tur, telefon', "'geri-arama', '5550000000'"))).toBeNull()
    expect(await ekle(govde('tur, yol, ihtiyac', "'teklif', 'b', 'x'"))).toBe('23514') // ne e-posta ne telefon
    // güvenlik okuması bulguları: biçimsiz telefon, boşluk-ad, red nedeni/durum bağı, 120 aydan uzun saklama
    expect(await ekle(govde('tur, telefon', "'geri-arama', 'x'"))).toBe('23514')
    expect(await ekle(govde('tur, yol, eposta, ihtiyac', "'teklif', 'b', 'a@b.invalid', 'x'").replace("'Ayse'", "'   '"))).toBe('23514')
    expect(await ekle(govde('tur, yol, eposta, ihtiyac, red_nedeni', "'teklif', 'b', 'a@b.invalid', 'x', 'fiyat'"))).toBe('23514') // durum alindi iken red nedeni
    expect(await ekle(govde('tur, yol, eposta, ihtiyac, durum', "'teklif', 'b', 'a@b.invalid', 'x', 'reddedildi'"))).toBe('23514') // nedensiz red
    expect(await ekle(govde('tur, yol, eposta, ihtiyac, durum, red_nedeni', "'teklif', 'b', 'a@b.invalid', 'x', 'reddedildi', 'fiyat'"))).toBeNull()
    expect(
      await ekle(govde('tur, yol, eposta, ihtiyac', "'teklif', 'b', 'a@b.invalid', 'x'").replace("now() + interval '1 month'", "now() + interval '121 months'")),
    ).toBe('23514')
  })

  it('erp_yetki_alan_k anon\'a kapalı, authenticated\'a açık; mevcut erp_* fonksiyonları değişmedi', async () => {
    const acl = await c.query<{ a: boolean; b: boolean; d: boolean }>(
      "select has_function_privilege('anon', 'public.erp_yetki_alan_k(text,text)', 'EXECUTE') as a, has_function_privilege('authenticated', 'public.erp_yetki_alan_k(text,text)', 'EXECUTE') as b, (select prosecdef from pg_proc where oid = 'public.erp_yetki_alan_k(text,text)'::regprocedure) as d",
    )
    expect(acl.rows[0]).toEqual({ a: false, b: true, d: true })
    const md5 = async (): Promise<string> =>
      (await c.query<{ h: string }>("select md5(string_agg(prosrc, '|' order by proname)) as h from pg_proc where pronamespace = 'public'::regnamespace and proname in ('erp_yetki_ic', 'erp_yetki_k', 'erp_eylem_k', 'erp_sayac_al', 'erp_kiracim', 'erp_alan_modul_mu')")).rows[0].h
    const once = await md5()
    await c.query(lf(YOL.mig))
    expect(await md5()).toBe(once)
  })

  it('saklama süresi ayarı her kiracıda 24 olarak tohumlandı; migration ikinci kez hatasız', async () => {
    const r = await c.query<{ t: string; a: string }>("select tenant_id::text as t, deger ->> 'talep_saklama_ay' as a from public.firma_ayar where alan = 'teklif' order by 1")
    expect(r.rows.map((x) => x.a)).toEqual(['24', '24'])
    await c.query(lf(YOL.mig))
    expect((await c.query("select count(*) as n from pg_policies where tablename = 'satis_talep'")).rows[0].n).toBe('4')
  })

  it('geri alma: veri varken onaysız reddeder; onayla siler; yeniden uygulanır', async () => {
    const reddet = await kod(() => c.query(lf(YOL.geri)))
    expect(reddet).toBe('P0001')
    await c.query('rollback').catch(() => undefined)
    expect((await c.query("select to_regclass('public.satis_talep')::text as t")).rows[0].t).toBe('satis_talep')
    await c.query(`begin; select set_config('sts46.geri_alma_veri_silme_onayi', 'evet', true);`)
    await c.query(lf(YOL.geri).replace(/^begin;/m, '').replace(/^commit;\s*$/m, ''))
    await c.query('commit')
    expect((await c.query("select to_regclass('public.satis_talep')::text as t")).rows[0].t).toBeNull()
    expect((await c.query("select to_regprocedure('public.erp_yetki_alan_k(text,text)')::text as t")).rows[0].t).toBeNull()
    await c.query(lf(YOL.mig))
    expect((await c.query("select to_regclass('public.satis_talep')::text as t")).rows[0].t).toBe('satis_talep')
  })
})

describe('INV-SATIS-TALEP-PG-1 · koşul', () => {
  it.skipIf(!ZORUNLU)('VENTHUB_TEST_PG_ZORUNLU=1 iken adres tanımlı olmalı (atlanmış kol yeşil sayılmaz)', () => {
    expect(URL_.length).toBeGreaterThan(0)
  })
})
