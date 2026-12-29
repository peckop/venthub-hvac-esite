// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-TEKLIF-SORUMLU-PG-1 · STS-154: `20261229124600_teklif_sorumlu.sql` DAVRANIŞI gerçek Postgres'te.
 *
 * Migration, en güncel şema tabanı üstüne OLDUĞU GİBİ uygulanır; oturum taklidi `authenticated` rolü + `request.jwt.claims` ile yapılır. Ölçülenler:
 *   - tablo (ERP yetki sistemi, erp_yetki_alan_k('teklif','gor')): admin, sales ve firma rolü (teklif gor) kendi kiracısınınkini görür; müşteri, warehouse, viewer, moderator, başka kiracı ve paketsiz kiracı GÖRMEZ; anon okuyamaz; authenticated doğrudan yazamaz (42501);
 *   - işlev (erp_yetki_alan_k('teklif','degistir')): admin, sales ve firma rolü (teklif degistir) atar/değiştirir/kaldırır; warehouse, viewer, moderator, müşteri, profilsiz, yalnız-gor firma rolü, paketsiz kiracı ve anon çağıramaz; başka kiracının teklifi P0002; başka kiracı ya da müşteri rolündeki hedef P0422;
 *   - atama `venthub_quotes.updated_at`'i DEĞİŞTİRMEZ (STS-141 "N gündür" saati); aynı kişiye tekrar atama denetim satırı yazmaz;
 *   - denetim satırı: kiracı açık, before/after yalnız user_id, e-posta ve ad yok; bileşik yabancı anahtar başka kiracının teklifine satır bırakmaz; teklif silinince satır gider; hesap silinince sorumlu boşalır;
 *   - migration ikinci kez hatasız uygulanır; geri alma betiği tabloyu ve işlevi düşürür, migration yeniden uygulanır.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Geçici veritabanı açar ve siler; adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR
 * (CI: `.github/workflows/siparis-tetik-pg.yml`, `VENTHUB_TEST_PG_ZORUNLU=1`). Geçici veritabanı adı `golge` içerir.
 * ⚠SINIRLAR: Supabase taklidi (PostgREST ve jeton kancası yok); tablo sahibi süper kullanıcı (FORCE RLS ölçülemez); tabandan eklenti ve yayın ifadeleri çıkarılır.
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-27_public_schema.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261229124600_teklif_sorumlu.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261229124600_teklif_sorumlu.geri-al.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

/** Tabandaki, çıplak Postgres'te bulunmayan eklenti ve yayın ifadeleri; sayıları sabittir (taban değişirse test AÇIKÇA düşer). */
const ATLANAN = [
  { ad: 'eklenti', desen: /^CREATE EXTENSION IF NOT EXISTS "(?:pg_cron|pg_net|pgroonga|hypopg|index_advisor|supabase_vault)"[^\n;]*;$/gm, sayi: 6 },
  { ad: 'pgroonga indeksi', desen: /^CREATE INDEX [^\n]* USING "pgroonga"[^\n]*;$/gm, sayi: 2 },
  { ad: 'yayin', desen: /^ALTER PUBLICATION "supabase_realtime"[^\n]*;$/gm, sayi: 3 },
]
/** Taban Postgres 17 dökümüdür; MAINTAIN yetkisi 16'da yoktur (öteki pg testleriyle aynı kural). */
const MAINTAIN_SURUMU = 170000
const MAINTAIN_BELIRTECI = /^((?:GRANT|REVOKE) [^\n]*?)(?:,MAINTAIN|\bMAINTAIN,)([^\n]*)$/gm

function tabanSql(surum: number = MAINTAIN_SURUMU): { sql: string; atlanan: Record<string, number> } {
  let sql = lf(YOL.taban)
  const atlanan: Record<string, number> = {}
  for (const a of ATLANAN) {
    atlanan[a.ad] = (sql.match(a.desen) ?? []).length
    sql = sql.replace(a.desen, '')
  }
  if (surum < MAINTAIN_SURUMU) sql = sql.replace(MAINTAIN_BELIRTECI, (_t, once: string, sonra: string) => `${once}${sonra}`)
  return { sql, atlanan }
}

const AUTH_TAKLIDI = `
create or replace function auth.uid() returns uuid language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub', '')::uuid
$f$;
create or replace function auth.role() returns text language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role', '')
$f$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid(), auth.role() to anon, authenticated;
`

const T_A = 'e1540000-0000-4000-8000-0000000000a1'
const T_B = 'e1540000-0000-4000-8000-0000000000b1'
const T_C = 'e1540000-0000-4000-8000-0000000000c1' // satis paketi (tenant_modules) YOK
const R_DEGISTIR = 'f1540000-0000-4000-8000-00000000a001'
const R_GOR = 'f1540000-0000-4000-8000-00000000a002'
const R_IADE = 'f1540000-0000-4000-8000-00000000a003'
const R_LOJ = 'f1540000-0000-4000-8000-00000000a004'
const R_KARMA = 'f1540000-0000-4000-8000-00000000a005'
const U = {
  yoneticiA: 'c1540000-0000-4000-8000-00000000a001', // admin, kiracı A
  superA: 'c1540000-0000-4000-8000-00000000a002', // super_admin, kiracı A
  satisA: 'c1540000-0000-4000-8000-00000000a003', // sales, kiracı A (personel; yönetici DEĞİL)
  depoA: 'c1540000-0000-4000-8000-00000000a004', // warehouse, kiracı A (atanabilir personel)
  musteriA: 'c1540000-0000-4000-8000-00000000a005', // user, kiracı A (atanamaz)
  yoneticiB: 'c1540000-0000-4000-8000-00000000b001', // admin, kiracı B
  personelB: 'c1540000-0000-4000-8000-00000000b002', // sales, kiracı B (A kiracısında hedef olamaz)
  profilsiz: 'c1540000-0000-4000-8000-00000000f001', // auth.users var, user_profiles yok
  moderatorA: 'c1540000-0000-4000-8000-00000000a006', // moderator: sistem rolünde satis modülü YOK
  viewerA: 'c1540000-0000-4000-8000-00000000a007', // viewer: modül yok
  firmaDegistirA: 'c1540000-0000-4000-8000-00000000a008', // profil viewer + FİRMA rolü (teklif: g+d) → satis degistir VAR
  firmaGorA: 'c1540000-0000-4000-8000-00000000a009', // profil sales + FİRMA rolü (teklif: yalnız g) → rol sistem rolünü ezer: gor VAR, degistir YOK
  firmaIadeA: 'c1540000-0000-4000-8000-00000000a010', // profil sales + FİRMA rolü: satis modülünde YALNIZ iade ve lojistik alanı (teklif alanı YOK) → modül düzeyi kapı açardı, alan düzeyi KAPALI
  firmaLojA: 'c1540000-0000-4000-8000-00000000a011', // profil sales + FİRMA rolü: yalnız lojistik g+d → teklif alanı YOK: atayamaz, 0 satır görür
  firmaKarmaA: 'c1540000-0000-4000-8000-00000000a012', // profil sales + FİRMA rolü: teklif g + siparis d → görür (1 satır) ama atayamaz (degistir teklif alanında değil)
  yoneticiC: 'c1540000-0000-4000-8000-0000000000c1', // admin, kiracı C (satis paketi YOK)
}
const Q = {
  a1: 'd1540000-0000-4000-8000-00000000a001',
  a2: 'd1540000-0000-4000-8000-00000000a002',
  a3: 'd1540000-0000-4000-8000-00000000a003', // silme (CASCADE) sınaması
  b1: 'd1540000-0000-4000-8000-00000000b001',
  yok: 'd1540000-0000-4000-8000-00000000ffff',
}
const ESKI_ZAMAN = '2026-01-15 09:00:00+00'

const TOHUM = `
set session_replication_role = replica;
insert into public.tenants (id, name) values ('d3b07384-d113-495f-a558-8c38634e0000', 'varsayilan'), ('${T_A}', 'sorumlu-a'), ('${T_B}', 'sorumlu-b'), ('${T_C}', 'sorumlu-c') on conflict do nothing;
insert into auth.users (id) values ${Object.values(U).map((u) => `('${u}')`).join(', ')} on conflict do nothing;
insert into public.user_profiles (id, tenant_id, role, full_name) values
  ('${U.yoneticiA}', '${T_A}', 'admin', 'Yonetici A'), ('${U.superA}', '${T_A}', 'super_admin', 'Super A'),
  ('${U.satisA}', '${T_A}', 'sales', 'Satis A'), ('${U.depoA}', '${T_A}', 'warehouse', 'Depo A'), ('${U.musteriA}', '${T_A}', 'user', 'Musteri A'),
  ('${U.yoneticiB}', '${T_B}', 'admin', 'Yonetici B'), ('${U.personelB}', '${T_B}', 'sales', 'Personel B'),
  ('${U.moderatorA}', '${T_A}', 'moderator', 'Moderator A'), ('${U.viewerA}', '${T_A}', 'viewer', 'Viewer A'),
  ('${U.firmaDegistirA}', '${T_A}', 'viewer', 'Firma D A'), ('${U.firmaGorA}', '${T_A}', 'sales', 'Firma G A'), ('${U.firmaIadeA}', '${T_A}', 'sales', 'Firma I A'), ('${U.firmaLojA}', '${T_A}', 'sales', 'Firma L A'), ('${U.firmaKarmaA}', '${T_A}', 'sales', 'Firma K A'),
  ('${U.yoneticiC}', '${T_C}', 'admin', 'Yonetici C');
-- ERP yetki sistemi (20261214083243_erp1a_yetki_ayar.sql tohumunun aynısı): paket (satis; C kiracısında YOK) ve 7 sistem rolü (moduller/eylemler birebir).
insert into public.tenant_modules (tenant_id, modul) values ('${T_A}', 'satis'), ('${T_B}', 'satis');
insert into public.tenant_roles (tenant_id, kod, ad, sistem, moduller, eylemler)
select t.id, r.kod, r.kod, true, r.moduller, r.eylemler
  from (values ('${T_A}'::uuid), ('${T_B}'::uuid), ('${T_C}'::uuid)) as t(id)
 cross join (values
  ('super_admin', array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[], array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']::text[]),
  ('admin', array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[], array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']::text[]),
  ('moderator', array['katalog', 'magaza']::text[], array['gor', 'ekle', 'degistir']::text[]),
  ('warehouse', array['stok']::text[], array['gor', 'ekle', 'degistir', 'ayar']::text[]),
  ('sales', array['satis', 'cari', 'servis']::text[], array['gor', 'ekle', 'degistir']::text[]),
  ('viewer', '{}'::text[], array['gor']::text[]),
  ('user', '{}'::text[], '{}'::text[])
 ) as r(kod, moduller, eylemler);
-- FİRMA rolleri (kiracı A): biri teklif alanında gor+degistir, öteki yalnız gor. kullanici_rol profil rolünü ezer.
insert into public.tenant_roles (id, tenant_id, kod, ad, sistem, moduller, eylemler) values
  ('${R_DEGISTIR}', '${T_A}', 'firma_degistir', 'Firma degistir', false, '{}', array['gor']::text[]),
  ('${R_GOR}', '${T_A}', 'firma_gor', 'Firma gor', false, '{}', array['gor']::text[]),
  ('${R_IADE}', '${T_A}', 'firma_iade', 'Firma iade', false, '{}', array['gor']::text[]),
  ('${R_LOJ}', '${T_A}', 'firma_loj', 'Firma loj', false, '{}', array['gor']::text[]),
  ('${R_KARMA}', '${T_A}', 'firma_karma', 'Firma karma', false, '{}', array['gor']::text[]);
insert into public.role_permissions (tenant_id, rol_id, rol_sistem, alan, g, e, d, s) values
  ('${T_A}', '${R_DEGISTIR}', false, 'teklif', true, false, true, false),
  ('${T_A}', '${R_GOR}', false, 'teklif', true, false, false, false),
  ('${T_A}', '${R_IADE}', false, 'iade', true, true, true, false),
  ('${T_A}', '${R_IADE}', false, 'lojistik', true, true, true, false),
  ('${T_A}', '${R_LOJ}', false, 'lojistik', true, false, true, false),
  ('${T_A}', '${R_KARMA}', false, 'teklif', true, false, false, false),
  ('${T_A}', '${R_KARMA}', false, 'siparis', false, false, true, false);
insert into public.kullanici_rol (tenant_id, kullanici_id, rol_id) values
  ('${T_A}', '${U.firmaDegistirA}', '${R_DEGISTIR}'), ('${T_A}', '${U.firmaGorA}', '${R_GOR}'), ('${T_A}', '${U.firmaIadeA}', '${R_IADE}'), ('${T_A}', '${U.firmaLojA}', '${R_LOJ}'), ('${T_A}', '${U.firmaKarmaA}', '${R_KARMA}');
insert into public.venthub_quotes (id, source, status, tenant_id, contact_name, contact_email, contact_phone, created_at, updated_at) values
  ('${Q.a1}', 'pdp', 'draft', '${T_A}', 'Musteri 1', 'm1@example.invalid', '0', '${ESKI_ZAMAN}', '${ESKI_ZAMAN}'),
  ('${Q.a2}', 'pdp', 'draft', '${T_A}', 'Musteri 2', 'm2@example.invalid', '0', '${ESKI_ZAMAN}', '${ESKI_ZAMAN}'),
  ('${Q.a3}', 'pdp', 'draft', '${T_A}', 'Musteri 3', 'm3@example.invalid', '0', '${ESKI_ZAMAN}', '${ESKI_ZAMAN}'),
  ('${Q.b1}', 'pdp', 'draft', '${T_B}', 'Musteri B', 'mb@example.invalid', '0', '${ESKI_ZAMAN}', '${ESKI_ZAMAN}');
set session_replication_role = origin;
`

const claims = (sub: string, tenant: string): string => JSON.stringify({ sub, role: 'authenticated', app_metadata: { tenant_id: tenant } })

type PgHata = { kod: string; mesaj: string }

describe('INV-TEKLIF-SORUMLU-PG-1 · koşum koşulu', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — teklif sorumlusu davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var; tabandan çıkarılan ifade sayıları sabit', () => {
    for (const yol of Object.values(YOL)) expect(fs.existsSync(yol), `${yol} yok`).toBe(true)
    const { atlanan } = tabanSql()
    for (const a of ATLANAN) expect(atlanan[a.ad], `tabandan cikarilan '${a.ad}' ifade sayisi degisti`).toBe(a.sayi)
  })
})

describe.skipIf(!URL_)("INV-TEKLIF-SORUMLU-PG-1 · teklif sorumlusu gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const AD = `vh_golge_teklif_sorumlu_${Date.now().toString(36)}_${process.pid}`

  const urlDb = (ad: string): string => {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  /** `authenticated` rolü + jeton claim'iyle tek işlem. `kalici`: commit (işlev yazımı), aksi hâlde geri alınır. */
  async function olarak<T>(sub: string, tenant: string, f: () => Promise<T>, kalici = false): Promise<T> {
    await c.query('begin')
    try {
      await c.query('set local role authenticated')
      await c.query("select set_config('request.jwt.claims', $1, true)", [claims(sub, tenant)])
      const s = await f()
      await c.query(kalici ? 'commit' : 'rollback')
      return s
    } catch (e) {
      await c.query('rollback').catch(() => undefined)
      throw e
    }
  }

  async function anonOlarak<T>(f: () => Promise<T>): Promise<T> {
    await c.query('begin')
    try {
      await c.query('set local role anon')
      const s = await f()
      await c.query('rollback')
      return s
    } catch (e) {
      await c.query('rollback').catch(() => undefined)
      throw e
    }
  }

  async function hata(f: () => Promise<unknown>): Promise<PgHata | null> {
    try {
      await f()
      return null
    } catch (e) {
      const x = e as { code?: string; message?: string }
      return { kod: x.code ?? 'bilinmiyor', mesaj: x.message ?? String(e) }
    }
  }

  type Sonuc = { quote_id: string; user_id: string | null; degisti: boolean }
  /** Atama işlevini yönetici oturumuyla çağırır (kalıcı). */
  const ata = (sub: string, tenant: string, teklif: string | null, hedef: string | null): Promise<Sonuc> =>
    olarak(
      sub,
      tenant,
      async () => (await c.query<{ s: Sonuc }>('select public.quote_sorumlu_ata($1::uuid, $2::uuid) as s', [teklif, hedef])).rows[0]?.s as Sonuc,
      true,
    )

  const atamaSatiri = async (teklif: string): Promise<{ user_id: string | null; tenant_id: string; atayan: string | null } | undefined> =>
    (await c.query<{ user_id: string | null; tenant_id: string; atayan: string | null }>('select user_id, tenant_id, atayan from public.venthub_quote_assignments where quote_id = $1', [teklif])).rows[0]

  const guncelleme = async (teklif: string): Promise<string> =>
    (await c.query<{ u: string }>('select updated_at::text as u from public.venthub_quotes where id = $1', [teklif])).rows[0]?.u ?? ''

  const denetimler = async (teklif: string): Promise<Array<{ action: string; before: unknown; after: unknown; comment: string | null; tenant_id: string; actor: string | null; cagiran_kaynak: string | null }>> =>
    (
      await c.query(
        "select action, before, after, comment, tenant_id, actor, cagiran_kaynak from public.admin_audit_log where table_name = 'venthub_quote_assignments' and row_pk = $1 order by at, id",
        [teklif],
      )
    ).rows

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ a: string | null; b: string | null; c: boolean }>(
      "select to_regclass('public.tenants')::text as a, to_regclass('public.user_profiles')::text as b, exists (select 1 from pg_namespace where nspname = 'auth') as c",
    )
    if (k.rows[0].a || k.rows[0].b || k.rows[0].c) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor: hicbir sey yazilmadi')
    await yonetim.query(`create database "${AD}"`)
    const kur = new Client({ connectionString: urlDb(AD) })
    await kur.connect()
    try {
      await kur.query(lf(YOL.onsoz))
      const surum = Number((await kur.query<{ v: string }>("select current_setting('server_version_num') as v")).rows[0].v)
      if (!Number.isFinite(surum)) throw new Error('sunucu surumu okunamadi (fail-closed)')
      await kur.query(tabanSql(surum).sql)
      await kur.query(AUTH_TAKLIDI)
    } finally {
      await kur.end()
    }
    // Taban oturumu search_path'i boşaltır; tohum, migration ve sınama temiz bir oturumda koşar.
    c = new Client({ connectionString: urlDb(AD) })
    await c.connect()
    await c.query(TOHUM)
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
  }, 240_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    await yonetim?.query(`drop database if exists "${AD}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  it('geçici veritabanı adı "golge" içerir', () => {
    expect(AD).toContain('golge')
  })

  it('yapı: RLS açık; tek politika SELECT ve authenticated; authenticated yalnız SELECT, anon hiçbir şey; tenant_id DEFAULT yok; bileşik yabancı anahtar var', async () => {
    const t = await c.query<{ rls: boolean; forced: boolean }>("select relrowsecurity as rls, relforcerowsecurity as forced from pg_class where oid = 'public.venthub_quote_assignments'::regclass")
    expect(t.rows[0]?.rls).toBe(true)
    const p = await c.query<{ cmd: string; roles: string[] }>("select cmd, roles::text[] as roles from pg_policies where schemaname = 'public' and tablename = 'venthub_quote_assignments'")
    expect(p.rows).toEqual([{ cmd: 'SELECT', roles: ['authenticated'] }])
    const g = await c.query<{ a_sel: boolean; a_ins: boolean; a_upd: boolean; a_del: boolean; n_sel: boolean; n_ins: boolean }>(
      `select has_table_privilege('authenticated', 'public.venthub_quote_assignments', 'select') as a_sel,
              has_table_privilege('authenticated', 'public.venthub_quote_assignments', 'insert') as a_ins,
              has_table_privilege('authenticated', 'public.venthub_quote_assignments', 'update') as a_upd,
              has_table_privilege('authenticated', 'public.venthub_quote_assignments', 'delete') as a_del,
              has_table_privilege('anon', 'public.venthub_quote_assignments', 'select') as n_sel,
              has_table_privilege('anon', 'public.venthub_quote_assignments', 'insert') as n_ins`,
    )
    expect(g.rows[0]).toEqual({ a_sel: true, a_ins: false, a_upd: false, a_del: false, n_sel: false, n_ins: false })
    // service_role yazamaz ("yazma yalnız RPC"), okuyabilir; indeksler var.
    const sr = await c.query<{ sel: boolean; ins: boolean; upd: boolean; del: boolean; trn: boolean }>(
      `select has_table_privilege('service_role', 'public.venthub_quote_assignments', 'select') as sel,
              has_table_privilege('service_role', 'public.venthub_quote_assignments', 'insert') as ins,
              has_table_privilege('service_role', 'public.venthub_quote_assignments', 'update') as upd,
              has_table_privilege('service_role', 'public.venthub_quote_assignments', 'delete') as del,
              has_table_privilege('service_role', 'public.venthub_quote_assignments', 'truncate') as trn`,
    )
    expect(sr.rows[0]).toEqual({ sel: true, ins: false, upd: false, del: false, trn: false })
    const ix = await c.query<{ ad: string }>("select indexname as ad from pg_indexes where schemaname = 'public' and tablename = 'venthub_quote_assignments' order by 1")
    expect(ix.rows.map((r) => r.ad)).toEqual(['venthub_quote_assignments_atayan_idx', 'venthub_quote_assignments_pkey', 'venthub_quote_assignments_user_idx'])
    const d = await c.query<{ def: string | null }>("select column_default as def from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quote_assignments' and column_name = 'tenant_id'")
    expect(d.rows[0]?.def).toBeNull()
    const f = await c.query<{ ad: string }>("select conname as ad from pg_constraint where conrelid = 'public.venthub_quote_assignments'::regclass and contype = 'f' order by 1")
    expect(f.rows.map((r) => r.ad)).toEqual(['venthub_quote_assignments_atayan_fkey', 'venthub_quote_assignments_teklif_fk', 'venthub_quote_assignments_user_id_fkey'])
  })

  it('işlev yetkisi: PUBLIC ve anon çalıştıramaz, authenticated çalıştırır; SECURITY DEFINER, search_path boş', async () => {
    const r = await c.query<{ anon: boolean; auth: boolean; srv: boolean; pub: boolean; definer: boolean; ayar: string[] | null }>(
      `select has_function_privilege('anon', 'public.quote_sorumlu_ata(uuid, uuid)', 'execute') as anon,
              has_function_privilege('service_role', 'public.quote_sorumlu_ata(uuid, uuid)', 'execute') as srv,
              has_function_privilege('authenticated', 'public.quote_sorumlu_ata(uuid, uuid)', 'execute') as auth,
              exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = 'public.quote_sorumlu_ata(uuid, uuid)'::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as pub,
              p.prosecdef as definer, p.proconfig as ayar
         from pg_proc p where p.oid = 'public.quote_sorumlu_ata(uuid, uuid)'::regprocedure`,
    )
    expect(r.rows[0]).toEqual({ anon: false, auth: true, srv: false, pub: false, definer: true, ayar: ['search_path=""'] })
  })

  it('yönetici atar: satır kiracıyı ve atayanı yazar; teklifin updated_at DEĞİŞMEZ; denetim satırı yalnız user_id taşır', async () => {
    const once = await guncelleme(Q.a1)
    const s = await ata(U.yoneticiA, T_A, Q.a1, U.depoA)
    expect(s).toEqual({ quote_id: Q.a1, user_id: U.depoA, degisti: true })
    expect(await atamaSatiri(Q.a1)).toEqual({ user_id: U.depoA, tenant_id: T_A, atayan: U.yoneticiA })
    expect(await guncelleme(Q.a1)).toBe(once)
    const d = await denetimler(Q.a1)
    expect(d).toHaveLength(1)
    expect(d[0]).toMatchObject({ action: 'quote_assign', before: { user_id: null }, after: { user_id: U.depoA }, comment: 'teklif sorumlusu', tenant_id: T_A, actor: U.yoneticiA, cagiran_kaynak: null })
    const ham = JSON.stringify(d[0])
    expect(ham).not.toMatch(/@|full_name|email|Depo A/)
  })

  it('aynı kişiye tekrar atama değişiklik değildir: degisti false, ikinci denetim satırı yok, atandi_at ilerlemez', async () => {
    const once = (await c.query<{ t: string }>('select atandi_at::text as t from public.venthub_quote_assignments where quote_id = $1', [Q.a1])).rows[0]?.t
    const s = await ata(U.yoneticiA, T_A, Q.a1, U.depoA)
    expect(s.degisti).toBe(false)
    expect(await denetimler(Q.a1)).toHaveLength(1)
    expect((await c.query<{ t: string }>('select atandi_at::text as t from public.venthub_quote_assignments where quote_id = $1', [Q.a1])).rows[0]?.t).toBe(once)
  })

  it('değiştirme (super_admin, başka kişi): before eski sorumluyu taşır; kaldırma (NULL) satırı siler ve quote_unassign yazar', async () => {
    expect((await ata(U.superA, T_A, Q.a1, U.satisA)).degisti).toBe(true)
    expect(await atamaSatiri(Q.a1)).toMatchObject({ user_id: U.satisA, atayan: U.superA })
    const kaldir = await ata(U.yoneticiA, T_A, Q.a1, null)
    expect(kaldir).toEqual({ quote_id: Q.a1, user_id: null, degisti: true })
    expect(await atamaSatiri(Q.a1)).toBeUndefined()
    const d = await denetimler(Q.a1)
    expect(d.map((x) => x.action)).toEqual(['quote_assign', 'quote_assign', 'quote_unassign'])
    expect(d[1]).toMatchObject({ before: { user_id: U.depoA }, after: { user_id: U.satisA } })
    expect(d[2]).toMatchObject({ before: { user_id: U.satisA }, after: { user_id: null } })
    // Atama yokken tekrar kaldırmak değişiklik değildir.
    expect((await ata(U.yoneticiA, T_A, Q.a1, null)).degisti).toBe(false)
    expect(await denetimler(Q.a1)).toHaveLength(3)
  })

  it('kapı (ERP teklif alanı degistir): sales ve FİRMA rolü (teklif degistir) atar; warehouse, viewer, moderator, müşteri, profilsiz, yalnız-gor firma rolü, yalnız iade/lojistik alanlı firma rolü ve paketsiz kiracının yöneticisi 42501; hiçbiri satır ya da denetim bırakmaz', async () => {
    for (const sub of [U.depoA, U.viewerA, U.moderatorA, U.musteriA, U.profilsiz, U.firmaGorA, U.firmaIadeA, U.firmaLojA, U.firmaKarmaA]) {
      const h = await hata(() => ata(sub, T_A, Q.a2, U.depoA))
      expect(h?.kod, `${sub} atayabildi`).toBe('42501')
    }
    expect((await hata(() => ata(U.yoneticiC, T_C, Q.a2, U.depoA)))?.kod, 'paketsiz kiracı').toBe('42501')
    expect(await atamaSatiri(Q.a2)).toBeUndefined()
    expect(await denetimler(Q.a2)).toHaveLength(0)
    // Geçenler: sales (sistem rolü) ve firma rolü; denetimde atayan kendisidir.
    expect((await ata(U.satisA, T_A, Q.a2, U.depoA)).degisti).toBe(true)
    expect(await atamaSatiri(Q.a2)).toMatchObject({ user_id: U.depoA, atayan: U.satisA, tenant_id: T_A })
    expect((await ata(U.firmaDegistirA, T_A, Q.a2, U.satisA)).degisti).toBe(true)
    expect(await atamaSatiri(Q.a2)).toMatchObject({ user_id: U.satisA, atayan: U.firmaDegistirA })
    expect((await denetimler(Q.a2)).map((x) => x.actor)).toEqual([U.satisA, U.firmaDegistirA])
    // Temizlik: sonraki sınamalar Q.a2'yi boş varsayar.
    expect((await ata(U.yoneticiA, T_A, Q.a2, null)).degisti).toBe(true)
    await c.query("delete from public.admin_audit_log where table_name = 'venthub_quote_assignments' and row_pk = $1", [Q.a2])
  })

  it('kapı: anon çalıştıramaz (42501); jeton kiracısı yanlışsa canlı profil karar verir (sales A, B jetonuyla yine A teklifini atar, B teklifi P0002)', async () => {
    expect((await ata(U.satisA, T_B, Q.a2, U.depoA)).degisti).toBe(true)
    expect((await hata(() => ata(U.satisA, T_B, Q.b1, U.depoA)))?.kod).toBe('P0002')
    expect((await ata(U.yoneticiA, T_A, Q.a2, null)).degisti).toBe(true)
    await c.query("delete from public.admin_audit_log where table_name = 'venthub_quote_assignments' and row_pk = $1", [Q.a2])
    const anon = await hata(() => anonOlarak(() => c.query('select public.quote_sorumlu_ata($1::uuid, $2::uuid)', [Q.a2, U.depoA])))
    expect(anon?.kod).toBe('42501')
    expect(await atamaSatiri(Q.a2)).toBeUndefined()
    expect(await denetimler(Q.a2)).toHaveLength(0)
  })

  it('kiracı sınırı: başka kiracının yöneticisi A teklifini göremez (P0002); hedef başka kiracıdan (P0422); hedef müşteri rolünde (P0422); olmayan hedef ve teklif', async () => {
    expect((await hata(() => ata(U.yoneticiB, T_B, Q.a2, U.personelB)))?.kod).toBe('P0002')
    expect((await hata(() => ata(U.yoneticiA, T_A, Q.b1, U.depoA)))?.kod).toBe('P0002')
    expect((await hata(() => ata(U.yoneticiA, T_A, Q.a2, U.personelB)))?.kod).toBe('P0422')
    expect((await hata(() => ata(U.yoneticiA, T_A, Q.a2, U.musteriA)))?.kod).toBe('P0422')
    expect((await hata(() => ata(U.yoneticiA, T_A, Q.a2, U.profilsiz)))?.kod).toBe('P0422')
    expect((await hata(() => ata(U.yoneticiA, T_A, Q.a2, 'c1540000-0000-4000-8000-00000000ffff')))?.kod).toBe('P0422')
    expect((await hata(() => ata(U.yoneticiA, T_A, Q.yok, U.depoA)))?.kod).toBe('P0002')
    expect((await hata(() => ata(U.yoneticiA, T_A, null, U.depoA)))?.kod).toBe('22023')
    expect(await atamaSatiri(Q.a2)).toBeUndefined()
    expect(await atamaSatiri(Q.b1)).toBeUndefined()
    expect(await denetimler(Q.a2)).toHaveLength(0)
  })

  it('okuma (RLS, ERP teklif alanı gor): admin, super_admin, sales ve firma rolü (teklif gor) kendi kiracısının satırını görür; müşteri, warehouse, viewer, moderator, profilsiz, başka kiracı ve paketsiz kiracı 0 satır; anon okuyamaz', async () => {
    await ata(U.yoneticiA, T_A, Q.a2, U.depoA)
    await ata(U.yoneticiB, T_B, Q.b1, U.personelB) // B kiracısında da bir satır var: A kullanıcısı B jetonuyla onu görmemeli
    const say = (sub: string, tenant: string): Promise<number> => olarak(sub, tenant, async () => (await c.query('select quote_id from public.venthub_quote_assignments')).rowCount ?? -1)
    expect(await say(U.yoneticiA, T_A)).toBe(1)
    expect(await say(U.superA, T_A)).toBe(1)
    expect(await say(U.satisA, T_A)).toBe(1)
    expect(await say(U.firmaDegistirA, T_A)).toBe(1)
    expect(await say(U.firmaGorA, T_A)).toBe(1)
    expect(await say(U.firmaKarmaA, T_A)).toBe(1) // teklif g var (siparis d teklif alanına geçmez)
    for (const sub of [U.musteriA, U.depoA, U.viewerA, U.moderatorA, U.profilsiz, U.firmaIadeA, U.firmaLojA]) expect(await say(sub, T_A), sub).toBe(0)
    expect(await say(U.yoneticiB, T_B)).toBe(1) // kendi kiracısınınkini görür, A'nınkini görmez
    expect(await say(U.personelB, T_B)).toBe(1)
    expect(await say(U.yoneticiC, T_C)).toBe(0)
    // Jeton başka kiracıyı söylese bile canlı profil karar verir (A kullanıcıları, kiracı B jetonuyla): 0 satır.
    expect(await say(U.yoneticiA, T_B)).toBe(0)
    expect(await say(U.satisA, T_B)).toBe(0)
    await c.query('delete from public.venthub_quote_assignments where quote_id = $1', [Q.b1])
    expect((await hata(() => anonOlarak(() => c.query('select * from public.venthub_quote_assignments'))))?.kod).toBe('42501')
  })

  it('doğrudan yazma kapalı: yönetici bile INSERT, UPDATE, DELETE yapamaz (42501); satır değişmez', async () => {
    for (const sql of [
      `insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id) values ('${Q.a3}', '${T_A}', '${U.depoA}')`,
      `update public.venthub_quote_assignments set user_id = '${U.satisA}' where quote_id = '${Q.a2}'`,
      `delete from public.venthub_quote_assignments where quote_id = '${Q.a2}'`,
    ]) {
      expect((await hata(() => olarak(U.yoneticiA, T_A, () => c.query(sql))))?.kod, sql).toBe('42501')
    }
    expect(await atamaSatiri(Q.a2)).toMatchObject({ user_id: U.depoA })
    expect(await atamaSatiri(Q.a3)).toBeUndefined()
  })

  it('bileşik yabancı anahtar: başka kiracı adına satır yazılamaz (23503); teklif silinince satır da gider; hesap silinince sorumlu boşalır (SET NULL)', async () => {
    expect((await hata(() => c.query(`insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id) values ('${Q.a3}', '${T_B}', '${U.depoA}')`)))?.kod).toBe('23503')
    await ata(U.yoneticiA, T_A, Q.a3, U.depoA)
    expect(await atamaSatiri(Q.a3)).toBeDefined()
    await c.query('delete from public.venthub_quotes where id = $1', [Q.a3])
    expect(await atamaSatiri(Q.a3)).toBeUndefined()

    await c.query(`insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id, atayan) values ('${Q.a1}', '${T_A}', '${U.profilsiz}', '${U.profilsiz}')`)
    await c.query('delete from auth.users where id = $1', [U.profilsiz])
    expect(await atamaSatiri(Q.a1)).toEqual({ user_id: null, tenant_id: T_A, atayan: null })
    // Artık-satır (user_id NULL) 'sorumlu yok' sayılır: kaldırma değişiklik değildir, satır silinmez; yeniden atama onu ezer.
    expect((await ata(U.yoneticiA, T_A, Q.a1, null)).degisti).toBe(false)
    expect(await atamaSatiri(Q.a1)).toBeDefined()
    await c.query('delete from public.venthub_quote_assignments where quote_id = $1', [Q.a1])
  })

  it('migration ikinci kez hatasız uygulanır (idempotent): tablo, politika ve veri aynı kalır', async () => {
    const once = (await c.query('select quote_id, user_id from public.venthub_quote_assignments order by quote_id')).rows
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await c.query('select quote_id, user_id from public.venthub_quote_assignments order by quote_id')).rows).toEqual(once)
    expect((await c.query("select count(*)::int as n from pg_policies where tablename = 'venthub_quote_assignments'")).rows[0]).toEqual({ n: 1 })
    expect((await ata(U.yoneticiA, T_A, Q.a2, U.depoA)).degisti).toBe(false)
  })

  it('geri alma: işlev ve tablo düşer (denetim satırları kalır); migration yeniden uygulanır ve atama yine çalışır', async () => {
    const denetimOnce = (await c.query("select count(*)::int as n from public.admin_audit_log where table_name = 'venthub_quote_assignments'")).rows[0]
    // Tablo DOLU ve onay ayarı yok: geri alma DURUR (P0001), tablo ve satırlar yerinde kalır.
    const satirOnce = (await c.query('select count(*)::int as n from public.venthub_quote_assignments')).rows[0]
    expect(satirOnce?.n).toBeGreaterThan(0)
    const durdu = await hata(() => c.query(lf(YOL.geri)))
    expect(durdu?.kod).toBe('P0001')
    expect(durdu?.mesaj).toContain('veri silme onayi yok')
    await c.query('rollback').catch(() => undefined)
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await c.query('select count(*)::int as n from public.venthub_quote_assignments')).rows[0]).toEqual(satirOnce)
    // Onay "evet" değilse (örn. "hayir") yine durur.
    const yanlisOnay = await hata(() => c.query(lf(YOL.geri).replace(/^begin;$/m, "begin;\nselect set_config('sts154.geri_alma_veri_silme_onayi', 'hayir', true);")))
    expect(yanlisOnay?.kod).toBe('P0001')
    await c.query('rollback').catch(() => undefined)
    await c.query('reset statement_timeout; reset lock_timeout')
    // Onay (begin'den sonra, aynı işlemde) verilince düşer.
    await c.query(lf(YOL.geri).replace(/^begin;$/m, "begin;\nselect set_config('sts154.geri_alma_veri_silme_onayi', 'evet', true);"))
    await c.query('reset statement_timeout; reset lock_timeout')
    const var_ = await c.query<{ t: string | null; f: string | null }>("select to_regclass('public.venthub_quote_assignments')::text as t, to_regprocedure('public.quote_sorumlu_ata(uuid, uuid)')::text as f")
    expect(var_.rows[0]).toEqual({ t: null, f: null })
    expect((await c.query("select count(*)::int as n from public.admin_audit_log where table_name = 'venthub_quote_assignments'")).rows[0]).toEqual(denetimOnce)
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await ata(U.yoneticiA, T_A, Q.a2, U.satisA)).degisti).toBe(true)
  })

  it('geri alma BOŞ tabloda onay ayarı OLMADAN çalışır; ardından migration yeniden uygulanır', async () => {
    await c.query('delete from public.venthub_quote_assignments')
    await c.query(lf(YOL.geri))
    await c.query('reset statement_timeout; reset lock_timeout')
    const var_ = await c.query<{ t: string | null; f: string | null }>("select to_regclass('public.venthub_quote_assignments')::text as t, to_regprocedure('public.quote_sorumlu_ata(uuid, uuid)')::text as f")
    expect(var_.rows[0]).toEqual({ t: null, f: null })
    // Tablo hiç yokken de (ikinci koşum) hatasız geçer.
    await c.query(lf(YOL.geri))
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await ata(U.yoneticiA, T_A, Q.a2, U.satisA)).degisti).toBe(true)
  })
})
