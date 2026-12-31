// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-TEKLIF-MANUAL-TASLAK-PG-1 · STS-130 PR-B: `20261230160000_teklif_manual_taslak.sql` (quote_manual_taslak_olustur + 'manual' kaynakta ileti engeli) DAVRANIŞI gerçek Postgres'te.
 *
 * Zincir (gerçek sırayla, OLDUĞU GİBİ): önsöz, şema tabanı, STS-154 (sorumlu tablosu), STS-166 (#4144: source 'manual' + quote_toplu_sil), bu migration. Oturum taklidi `authenticated` rolü + `request.jwt.claims`. Ölçülenler:
 *   - kapı (erp_yetki_alan_k('teklif','ekle')): admin, super_admin, sales ve teklif alanında ekle işaretli firma rolü açar; warehouse, viewer, moderator, müşteri, profilsiz, yalnız g+d firma rolü, paketsiz kiracı, oturumsuz ve anon açamaz (42501);
 *   - açılan teklif: source manual, status draft, numarasız, user_id NULL, kiracı CANLI profilden, kalem adı DB'deki ürün adı (istemcinin yolladığı ad yok sayılır), line_total NULL;
 *   - kiracı sızıntısı: başka kiracının ürünü ile olmayan ürün AYNI hatayı verir ve HİÇBİR satır (başlık dahil) kalmaz; sahte jeton kiracısı etkisiz;
 *   - girdi sınırları (kalem 0/51, qty, fiyat, oranlar, ad, e-posta, telefon, para birimi, not, tipler) 22023; sınır değerleri geçer; atomiklik (ikinci kalem bozuksa başlık da kalmaz);
 *   - denetim satırı yazılır, kişisel veri taşımaz; PUBLIC/anon/service_role EXECUTE yok; DEFINER, search_path boş;
 *   - #4144'ün quote_toplu_sil işleviyle silinebilir (numarasız, bağsız, e-posta defteri satırı yok);
 *   - İLETİ ENGELİ: pg_net ve Vault GÖLGEDE taklit edilir (çağrıyı SAYAN taklit); manual satır tetiği ateşletmez, pdp/cart/project satırı ateşletir; tetik tanımında WHEN yalnız manual'ı dışlar;
 *     işlev gövdesindeki süzgeç tetik DIŞINDA da çağrıyı keser; Edge işleyicisi manual'da ileti/damga yazmadan 200 döner (kaynak sıralaması metinden ölçülür);
 *   - migration ikinci kez hatasız uygulanır; geri alma işlevi düşürür, tetik ve gövde eski hâline döner (manual yeniden ateşler); migration yeniden uygulanır.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Geçici veritabanı açar ve siler; adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR (CI: `*-pg.test.ts` yol süzgeci, `VENTHUB_TEST_PG_ZORUNLU=1`). Geçici veritabanı adı `golge` içerir.
 * ⚠SINIRLAR: Supabase taklidi (PostgREST ve jeton kancası yok); gerçek Vault/pg_net yok (taklit: çağrı sayacı); tablo sahibi süper kullanıcı (FORCE RLS ölçülemez); tohum satırları session_replication_role=replica ile yazılır.
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-27_public_schema.sql'),
  sorumlu: path.join(KOK, 'supabase/migrations/20261229124600_teklif_sorumlu.sql'),
  topluSil: path.join(KOK, 'supabase/migrations/20261230150000_teklif_toplu_sil.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261230160000_teklif_manual_taslak.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261230160000_teklif_manual_taslak.geri-al.sql'),
  edge: path.join(KOK, 'supabase/functions/quote-notification-webhook/index.ts'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

/** Tabandaki, çıplak Postgres'te bulunmayan eklenti ve yayın ifadeleri; sayıları sabittir (taban değişirse test AÇIKÇA düşer). */
const ATLANAN = [
  { ad: 'eklenti', desen: /^CREATE EXTENSION IF NOT EXISTS "(?:pg_cron|pg_net|pgroonga|hypopg|index_advisor|supabase_vault)"[^\n;]*;$/gm, sayi: 6 },
  { ad: 'pgroonga indeksi', desen: /^CREATE INDEX [^\n]* USING "pgroonga"[^\n]*;$/gm, sayi: 2 },
  { ad: 'yayin', desen: /^ALTER PUBLICATION "supabase_realtime"[^\n]*;$/gm, sayi: 3 },
]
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

/** pg_net ve Vault taklidi: tetik işlevi gerçek gövdesiyle koşar, ağ çağrısı yerine SAYILIR (net.cagri). */
const AG_TAKLIDI = `
create table net.cagri (id bigserial primary key, govde jsonb, at timestamptz default now());
create or replace function net.http_post(
  url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
  headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000
) returns bigint language plpgsql as $f$
begin
  insert into net.cagri (govde) values (body);
  return 0;
end
$f$;
create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;
insert into vault.secrets (name, secret) values ('quote_webhook_secret', 'taklit-sir'), ('quote_webhook_url', 'https://ornek.invalid/quote');
`

const T_A = 'e1300000-0000-4000-8000-0000000000a1'
const T_B = 'e1300000-0000-4000-8000-0000000000b1'
const T_C = 'e1300000-0000-4000-8000-0000000000c1' // satis paketi (tenant_modules) YOK
const R_EKLE = 'f1300000-0000-4000-8000-00000000a001' // firma rolü: teklif g+e
const R_DEG = 'f1300000-0000-4000-8000-00000000a002' // firma rolü: teklif g+d (ekle YOK)
const U = {
  yoneticiA: 'c1300000-0000-4000-8000-00000000a001',
  superA: 'c1300000-0000-4000-8000-00000000a002',
  satisA: 'c1300000-0000-4000-8000-00000000a003',
  depoA: 'c1300000-0000-4000-8000-00000000a004',
  musteriA: 'c1300000-0000-4000-8000-00000000a005',
  moderatorA: 'c1300000-0000-4000-8000-00000000a006',
  viewerA: 'c1300000-0000-4000-8000-00000000a007',
  firmaEkleA: 'c1300000-0000-4000-8000-00000000a008', // profil viewer + firma rolü teklif g+e: açar
  firmaDegA: 'c1300000-0000-4000-8000-00000000a009', // profil sales + firma rolü teklif g+d: açamaz
  yoneticiB: 'c1300000-0000-4000-8000-00000000b001',
  yoneticiC: 'c1300000-0000-4000-8000-0000000000c1', // paketsiz kiracı
  profilsiz: 'c1300000-0000-4000-8000-00000000f001',
}
const P_A1 = 'a1300000-0000-4000-8000-000000000001'
const P_A2 = 'a1300000-0000-4000-8000-000000000002'
const P_B1 = 'a1300000-0000-4000-8000-0000000000b1'
const P_ARS = 'a1300000-0000-4000-8000-0000000000a5'
const P_SIL = 'a1300000-0000-4000-8000-0000000000d1'
const P_TAS = 'a1300000-0000-4000-8000-0000000000d2'
const P_YOK ='a1300000-0000-4000-8000-0000000000ff'

const TOHUM = `
set session_replication_role = replica;
insert into public.tenants (id, name) values ('d3b07384-d113-495f-a558-8c38634e0000', 'varsayilan'), ('${T_A}', 'taslak-a'), ('${T_B}', 'taslak-b'), ('${T_C}', 'taslak-c') on conflict do nothing;
insert into auth.users (id) values ${Object.values(U).map((u) => `('${u}')`).join(', ')} on conflict do nothing;
insert into public.user_profiles (id, tenant_id, role, full_name) values
  ('${U.yoneticiA}', '${T_A}', 'admin', 'Yonetici A'), ('${U.superA}', '${T_A}', 'super_admin', 'Super A'),
  ('${U.satisA}', '${T_A}', 'sales', 'Satis A'), ('${U.depoA}', '${T_A}', 'warehouse', 'Depo A'), ('${U.musteriA}', '${T_A}', 'user', 'Musteri A'),
  ('${U.moderatorA}', '${T_A}', 'moderator', 'Moderator A'), ('${U.viewerA}', '${T_A}', 'viewer', 'Viewer A'),
  ('${U.firmaEkleA}', '${T_A}', 'viewer', 'Firma E A'), ('${U.firmaDegA}', '${T_A}', 'sales', 'Firma D A'),
  ('${U.yoneticiB}', '${T_B}', 'admin', 'Yonetici B'), ('${U.yoneticiC}', '${T_C}', 'admin', 'Yonetici C');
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
insert into public.tenant_roles (id, tenant_id, kod, ad, sistem, moduller, eylemler) values
  ('${R_EKLE}', '${T_A}', 'firma_ekle', 'Firma ekle', false, '{}', array['gor']::text[]),
  ('${R_DEG}', '${T_A}', 'firma_deg', 'Firma deg', false, '{}', array['gor']::text[]);
insert into public.role_permissions (tenant_id, rol_id, rol_sistem, alan, g, e, d, s) values
  ('${T_A}', '${R_EKLE}', false, 'teklif', true, true, false, false),
  ('${T_A}', '${R_DEG}', false, 'teklif', true, false, true, false);
insert into public.kullanici_rol (tenant_id, kullanici_id, rol_id) values
  ('${T_A}', '${U.firmaEkleA}', '${R_EKLE}'), ('${T_A}', '${U.firmaDegA}', '${R_DEG}');
insert into public.products (id, name, brand, sku, tenant_id) values
  ('${P_A1}', 'Gercek Urun Adi A1', 'Marka', 'SKU-A1', '${T_A}'),
  ('${P_A2}', 'Gercek Urun Adi A2', 'Marka', 'SKU-A2', '${T_A}'),
  ('${P_B1}', 'Baska Kiraci Urunu', 'Marka', 'SKU-B1', '${T_B}');
insert into public.products (id, name, brand, sku, tenant_id, status, deleted_at) values
  ('${P_ARS}', 'Arsivli Urun', 'Marka', 'SKU-ARS', '${T_A}', 'archived', null),
  ('${P_SIL}', 'Silinmis Urun', 'Marka', 'SKU-SIL', '${T_A}', 'active', now()),
  ('${P_TAS}', 'Taslak Urun', 'Marka', 'SKU-TAS', '${T_A}', 'draft', null);
set session_replication_role = origin;
`

let EK_CLAIM: Record<string, unknown> = {}
const claims = (sub: string, tenant: string): string => JSON.stringify({ sub, role: 'authenticated', app_metadata: { tenant_id: tenant }, ...EK_CLAIM })

type PgHata = { kod: string; mesaj: string }
type Kalem = Record<string, unknown>
type Baslik = Record<string, unknown>

const KALEM = (extra: Kalem = {}): Kalem => ({ product_id: P_A1, qty: 2, unit_price: 100, tax_rate: 20, ...extra })
const BASLIK = (extra: Baslik = {}): Baslik => ({ contact_name: 'Ayse Musteri', contact_email: 'ayse@example.invalid', contact_phone: '0532 000 00 00', ...extra })

describe('INV-TEKLIF-MANUAL-TASLAK-PG-1 · koşum koşulu', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — elle teklif taslagi davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var; tabandan çıkarılan ifade sayıları sabit', () => {
    for (const yol of Object.values(YOL)) expect(fs.existsSync(yol), `${yol} yok`).toBe(true)
    const { atlanan } = tabanSql()
    for (const a of ATLANAN) expect(atlanan[a.ad], `tabandan cikarilan '${a.ad}' ifade sayisi degisti`).toBe(a.sayi)
  })

  it('migration damgası #4144 migration damgasından büyük ve 14 hane; başlık STS-130 şartını ve geri alma sırasını yazar', () => {
    const ad = path.basename(YOL.mig)
    expect(ad).toMatch(/^\d{14}_/)
    expect(ad.slice(0, 14) > '20261230150000').toBe(true)
    const m = lf(YOL.mig)
    for (const parca of ['QuoteSource', 'tkl.kaynak-', 'eski admin sözlüğü', 'PR-C', 'GERİ ALMA SIRASI', 'MIGRATION İÇERİR']) expect(m, `baslikta '${parca}' yok`).toContain(parca)
    expect(m.toLowerCase()).toMatch(/geri\p{M}? alma/u)
  })
})

describe('INV-TEKLIF-MANUAL-TASLAK-PG-1 · Edge işleyicisi manual kaynakta ileti yazmaz (kaynak sıralaması)', () => {
  const src = lf(YOL.edge)
  const kapi = src.indexOf("quote.source === 'manual'")

  it("kayıt okunduktan sonra, idempotency/alıcı/ileti öncesinde source === 'manual' ise 200 ile döner", () => {
    expect(kapi, "manual suzgeci yok").toBeGreaterThan(0)
    expect(kapi, 'suzgec kayit okunmadan once').toBeGreaterThan(src.indexOf("from('venthub_quotes')"))
    for (const sonra of ['request_email_sent_at)', 'const to =', 'quote_email_events', '.insert(', '.update(', 'fetch(']) {
      const i = src.indexOf(sonra)
      expect(i === -1 || i > kapi, `'${sonra}' suzgecten ONCE (ileti/damga yazilabilir)`).toBe(true)
    }
    const blok = src.slice(kapi, src.indexOf('\n    }\n', kapi))
    expect(blok).toContain('200')
    expect(blok).not.toMatch(/\.insert\(|\.update\(|fetch\(|sendEmail|resend/i)
  })
})

describe.skipIf(!URL_)("INV-TEKLIF-MANUAL-TASLAK-PG-1 · elle teklif taslağı gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const AD = `vh_golge_teklif_manual_taslak_${Date.now().toString(36)}_${process.pid}`

  const urlDb = (ad: string): string => {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  async function olarak<T>(sub: string, tenant: string, f: () => Promise<T>, kalici = true): Promise<T> {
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

  const ac = (sub: string, tenant: string, baslik: unknown, kalemler: unknown, kalici = true): Promise<string> =>
    olarak(sub, tenant, async () => (await c.query<{ id: string }>('select public.quote_manual_taslak_olustur($1::jsonb, $2::jsonb) as id', [JSON.stringify(baslik), JSON.stringify(kalemler)])).rows[0]?.id as string, kalici)
  const acHam = (sub: string, tenant: string, baslikJson: string | null, kalemJson: string | null): Promise<string> =>
    olarak(sub, tenant, async () => (await c.query<{ id: string }>('select public.quote_manual_taslak_olustur($1::jsonb, $2::jsonb) as id', [baslikJson, kalemJson])).rows[0]?.id as string)
  const say = async (tablo: string): Promise<number> => (await c.query<{ n: number }>(`select count(*)::int as n from public.${tablo}`)).rows[0]?.n ?? -1
  const cagriSayisi = async (): Promise<number> => (await c.query<{ n: number }>('select count(*)::int as n from net.cagri')).rows[0]?.n ?? -1
  const denetimler = async (id: string): Promise<Array<Record<string, unknown>>> =>
    (await c.query("select action, before, after, comment, tenant_id, actor, table_name, cagiran_kaynak from public.admin_audit_log where row_pk = $1 and action = 'quote_manual_create'", [id])).rows
  /** pdp/cart/project satırını GERÇEK tetik zincirinde ekler (replica yok: tetik ateşlenir). */
  async function talepEkle(kaynak: string): Promise<string> {
    const r = await c.query<{ id: string }>(
      "insert into public.venthub_quotes (source, status, tenant_id, contact_name, contact_email, contact_phone, user_id) values ($1, 'requested', $2, 'x', 'x@example.invalid', '0', null) returning id",
      [kaynak, T_A],
    )
    return r.rows[0]?.id as string
  }
  const trigTanim = async (): Promise<string> => (await c.query<{ d: string }>("select pg_get_triggerdef(t.oid) as d from pg_trigger t where t.tgname = 'trg_notify_quote_request_created' and not t.tgisinternal")).rows[0]?.d ?? ''
  const fonkGovde = async (): Promise<string> => (await c.query<{ d: string }>("select pg_get_functiondef('public.notify_quote_request_created()'::regprocedure) as d")).rows[0]?.d ?? ''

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
    c = new Client({ connectionString: urlDb(AD) })
    await c.connect()
    await c.query(TOHUM)
    await c.query(AG_TAKLIDI)
    await c.query(lf(YOL.sorumlu))
    await c.query(lf(YOL.topluSil))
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

  it('işlev yetkisi: PUBLIC, anon ve service_role çalıştıramaz, authenticated çalıştırır; SECURITY DEFINER, search_path boş', async () => {
    const f = "public.quote_manual_taslak_olustur(jsonb, jsonb)"
    const r = await c.query<{ anon: boolean; auth: boolean; srv: boolean; pub: boolean; definer: boolean; ayar: string[] | null }>(
      `select has_function_privilege('anon', '${f}', 'execute') as anon,
              has_function_privilege('service_role', '${f}', 'execute') as srv,
              has_function_privilege('authenticated', '${f}', 'execute') as auth,
              exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = '${f}'::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as pub,
              p.prosecdef as definer, p.proconfig as ayar
         from pg_proc p where p.oid = '${f}'::regprocedure`,
    )
    expect(r.rows[0]).toEqual({ anon: false, auth: true, srv: false, pub: false, definer: true, ayar: ['search_path=""'] })
  })

  it('anon çağıramaz (42501: permission denied); satır yazılmaz', async () => {
    const once = await say('venthub_quotes')
    const h = await hata(() => anonOlarak(() => c.query('select public.quote_manual_taslak_olustur($1::jsonb, $2::jsonb)', [JSON.stringify(BASLIK()), JSON.stringify([KALEM()])])))
    expect(h?.kod).toBe('42501')
    expect(await say('venthub_quotes')).toBe(once)
  })

  it('yönetici açar: manual + draft + numarasız + user_id NULL; kiracı profilden; kalem adı ürünün CANLI adı (istemci adı yok sayılır); line_total NULL; para birimi belge ve kalemde aynı', async () => {
    const id = await ac(U.yoneticiA, T_A, BASLIK({ currency: 'EUR' }), [
      KALEM({ product_name: 'Istemcinin Uydurdugu Ad', qty: 3, unit_price: 12.5, tax_rate: 10, discount_rate: 0, note: '  sahada teslim  ' }),
      KALEM({ product_id: P_A2, qty: 1 }),
    ])
    const q = (await c.query('select source, status, quote_no, user_id, tenant_id, currency, contact_name, contact_email, contact_phone, revision_no, total_amount, sent_at, request_email_sent_at, published_email_sent_at from public.venthub_quotes where id = $1', [id])).rows[0]
    expect(q).toMatchObject({ source: 'manual', status: 'draft', quote_no: null, user_id: null, tenant_id: T_A, currency: 'EUR', contact_name: 'Ayse Musteri', contact_email: 'ayse@example.invalid', contact_phone: '0532 000 00 00', revision_no: 1, total_amount: null, sent_at: null, request_email_sent_at: null, published_email_sent_at: null })
    const k = (await c.query('select product_id, product_name, qty, unit_price, tax_rate, discount_rate, note, currency, line_total, line_no, tenant_id from public.venthub_quote_items where quote_id = $1 order by line_no', [id])).rows
    expect(k).toHaveLength(2)
    expect(k[0]).toMatchObject({ product_id: P_A1, product_name: 'Gercek Urun Adi A1', qty: 3, unit_price: '12.50', tax_rate: '10.00', discount_rate: '0.00', note: 'sahada teslim', currency: 'EUR', line_total: null, line_no: 1, tenant_id: T_A })
    expect(k[1]).toMatchObject({ product_id: P_A2, product_name: 'Gercek Urun Adi A2', qty: 1, unit_price: '100.00', line_no: 2, tenant_id: T_A })
  })

  it('varsayılanlar: para birimi TRY, ad kırpılır, fiyatsız kalem geçer; sınır değerleri geçer (qty 1 ve 9999, KDV 0 ve 100, ad 200, e-posta 254, telefon 40, not 500, 50 kalem, toplam sınırın tam altında)', async () => {
    const id = await ac(U.yoneticiA, T_A, { contact_name: '  Ad Soyad  ', contact_email: 'a@b.co', contact_phone: ' 0532 ' }, [KALEM({ unit_price: undefined, tax_rate: undefined })])
    const q = (await c.query('select currency, contact_name, contact_email, contact_phone from public.venthub_quotes where id = $1', [id])).rows[0]
    expect(q).toEqual({ currency: 'TRY', contact_name: 'Ad Soyad', contact_email: 'a@b.co', contact_phone: '0532' })
    const k = (await c.query('select unit_price, tax_rate, discount_rate, note, currency from public.venthub_quote_items where quote_id = $1', [id])).rows[0]
    expect(k).toEqual({ unit_price: null, tax_rate: null, discount_rate: null, note: null, currency: 'TRY' })

    const eposta254 = `${'a'.repeat(244)}@ornek.com` // 254
    expect(eposta254).toHaveLength(254)
    const uc = await ac(U.yoneticiA, T_A, BASLIK({ contact_name: 'n'.repeat(200), contact_email: eposta254, contact_phone: '5'.repeat(40) }), [
      KALEM({ qty: 1, unit_price: 0, tax_rate: 0, discount_rate: 0 }),
      KALEM({ qty: 9999, unit_price: 1000000, tax_rate: 100, discount_rate: 0, note: 'x'.repeat(500) }),
    ])
    // Toplam tam sınırda: tek kalem qty 1 × 9999999999.99 geçer.
    await ac(U.yoneticiA, T_A, BASLIK(), [KALEM({ qty: 1, unit_price: 9999999999.99 })])
    expect(await say('venthub_quote_items')).toBeGreaterThan(0)
    expect((await c.query('select count(*)::int as n from public.venthub_quote_items where quote_id = $1', [uc])).rows[0]?.n).toBe(2)
    const elli = await ac(U.yoneticiA, T_A, BASLIK(), Array.from({ length: 50 }, () => KALEM()))
    expect((await c.query('select count(*)::int as n from public.venthub_quote_items where quote_id = $1', [elli])).rows[0]?.n).toBe(50)
  })

  it('kapı: admin, super_admin, sales ve teklif alanında EKLE işaretli firma rolü açar', async () => {
    for (const kimlik of [U.superA, U.satisA, U.firmaEkleA]) {
      const id = await ac(kimlik, T_A, BASLIK(), [KALEM()])
      expect((await c.query('select source, status from public.venthub_quotes where id = $1', [id])).rows[0], `${kimlik} acamadi`).toEqual({ source: 'manual', status: 'draft' })
    }
  })

  it('kapı: warehouse, viewer, moderator, müşteri, profilsiz, yalnız g+d firma rolü, paketsiz kiracı ve oturumsuz 42501 alır; hiçbir satır ve denetim yazılmaz', async () => {
    const once = [await say('venthub_quotes'), await say('venthub_quote_items'), await say('admin_audit_log')]
    const kimlikler: Array<[string, string, string]> = [
      ['warehouse', U.depoA, T_A],
      ['viewer', U.viewerA, T_A],
      ['moderator', U.moderatorA, T_A],
      ['musteri', U.musteriA, T_A],
      ['profilsiz', U.profilsiz, T_A],
      ['firma g+d (ekle yok)', U.firmaDegA, T_A],
      ['paketsiz kiraci admin', U.yoneticiC, T_C],
    ]
    for (const [ad, sub, tenant] of kimlikler) {
      const h = await hata(() => ac(sub, tenant, BASLIK(), [KALEM()]))
      expect(h?.kod, `${ad}: 42501 beklenirdi (${h?.mesaj ?? 'hata yok'})`).toBe('42501')
    }
    const oturumsuz = await hata(async () => {
      await c.query('begin')
      try {
        await c.query('set local role authenticated')
        await c.query('select public.quote_manual_taslak_olustur($1::jsonb, $2::jsonb)', [JSON.stringify(BASLIK()), JSON.stringify([KALEM()])])
      } finally {
        await c.query('rollback')
      }
    })
    expect(oturumsuz?.kod).toBe('42501')
    expect([await say('venthub_quotes'), await say('venthub_quote_items'), await say('admin_audit_log')]).toEqual(once)
  })

  it('sahte jeton: user_metadata.role = admin taşıyan müşteri ve ham rol iddiası 42501 alır', async () => {
    EK_CLAIM = { user_metadata: { role: 'admin', tenant_id: T_A }, app_metadata: { tenant_id: T_A, role: 'admin' } }
    try {
      for (const sub of [U.musteriA, U.profilsiz, U.viewerA]) expect((await hata(() => ac(sub, T_A, BASLIK(), [KALEM()])))?.kod).toBe('42501')
    } finally {
      EK_CLAIM = {}
    }
  })

  it('kiracı CANLI profilden: jeton B, profil A ise teklif A kiracısında açılır; profil B yöneticisi A ürününü kullanamaz', async () => {
    const id = await ac(U.yoneticiA, T_B, BASLIK(), [KALEM()]) // jeton B, profil A
    expect((await c.query('select tenant_id from public.venthub_quotes where id = $1', [id])).rows[0]?.tenant_id).toBe(T_A)
    expect((await c.query('select distinct tenant_id from public.venthub_quote_items where quote_id = $1', [id])).rows).toEqual([{ tenant_id: T_A }])
    const once = await say('venthub_quotes')
    const h = await hata(() => ac(U.yoneticiB, T_A, BASLIK(), [KALEM({ product_id: P_A1 })])) // jeton A, profil B
    expect(h?.kod).toBe('22023')
    expect(await say('venthub_quotes')).toBe(once)
  })

  it('ürün durumu: arşivli ve silinmiş ürün başka kiracı/olmayan ürünle AYNI hatayı verir; draft ürün KABUL edilir ve adı canlıdan gelir', async () => {
    const yok = await hata(() => ac(U.yoneticiA, T_A, BASLIK(), [KALEM({ product_id: P_YOK })]))
    for (const p of [P_ARS, P_SIL]) expect(await hata(() => ac(U.yoneticiA, T_A, BASLIK(), [KALEM({ product_id: p })]))).toEqual(yok)
    const id = await ac(U.yoneticiA, T_A, BASLIK(), [KALEM({ product_id: P_TAS })])
    expect((await c.query('select product_name from public.venthub_quote_items where quote_id = $1', [id])).rows[0]?.product_name).toBe('Taslak Urun')
  })

  it('ürün kiracı denetimi: başka kiracının ürünü ile olmayan ürün AYNI hatayı verir (sızıntı yok); başlık dahil hiçbir satır kalmaz', async () => {
    const once = [await say('venthub_quotes'), await say('venthub_quote_items'), await say('admin_audit_log')]
    const baska = await hata(() => ac(U.yoneticiA, T_A, BASLIK(), [KALEM(), KALEM({ product_id: P_B1 })]))
    const yok = await hata(() => ac(U.yoneticiA, T_A, BASLIK(), [KALEM(), KALEM({ product_id: P_YOK })]))
    expect(baska).toEqual(yok)
    expect(baska?.kod).toBe('22023')
    expect(baska?.mesaj).not.toContain(P_B1)
    expect([await say('venthub_quotes'), await say('venthub_quote_items'), await say('admin_audit_log')]).toEqual(once)
    // B kiracısı kendi ürünüyle açabilir.
    const b = await ac(U.yoneticiB, T_B, BASLIK(), [KALEM({ product_id: P_B1 })])
    expect((await c.query('select product_name from public.venthub_quote_items where quote_id = $1', [b])).rows[0]?.product_name).toBe('Baska Kiraci Urunu')
  })

  const KOTU_KALEMLER: Array<[string, unknown]> = [
    ['0 kalem', []],
    ['51 kalem', Array.from({ length: 51 }, () => KALEM())],
    ['kalemler nesne', { a: 1 }],
    ['kalem nesne degil', [5]],
    ['product_id yok', [{ qty: 1 }]],
    ['product_id uuid degil', [KALEM({ product_id: 'abc' })]],
    ['product_id sayi', [KALEM({ product_id: 5 })]],
    ['qty 0', [KALEM({ qty: 0 })]],
    ['qty 10000', [KALEM({ qty: 10000 })]],
    ['qty negatif', [KALEM({ qty: -1 })]],
    ['qty ondalik', [KALEM({ qty: 1.5 })]],
    ['qty metin', [KALEM({ qty: '2' })]],
    ['qty yok', [{ product_id: P_A1 }]],
    ['fiyat negatif', [KALEM({ unit_price: -0.01 })]],
    ['fiyat 3 ondalik', [KALEM({ unit_price: 1.234 })]],
    ['fiyat tasma', [KALEM({ unit_price: 10000000000 })]],
    ['fiyat metin', [KALEM({ unit_price: '5' })]],
    ['tax 101', [KALEM({ tax_rate: 101 })]],
    ['tax negatif', [KALEM({ tax_rate: -1 })]],
    ['indirim 101', [KALEM({ discount_rate: 101 })]],
    ['indirim negatif', [KALEM({ discount_rate: -5 })]],
    ['indirim 5 (yayim iskontoyu reddeder)', [KALEM({ discount_rate: 5 })]],
    ['indirim 0.01', [KALEM({ discount_rate: 0.01 })]],
    ['toplam sinirini asar (iki kalem)', [KALEM({ qty: 9999, unit_price: 1000000 }), KALEM({ qty: 9999, unit_price: 1000000 })]],
    ['tek kalem toplam tasar', [KALEM({ qty: 2, unit_price: 9999999999.99 })]],
    ['not yalniz bosluk', [KALEM({ note: '   ' })]],
    ['not yalniz satir sonu', [KALEM({ note: '\n' })]],
    ['not yalniz sekme ve satir sonu', [KALEM({ note: ' \t\n ' })]],
    ['urun arsivli', [KALEM({ product_id: P_ARS })]],
    ['urun silinmis (deleted_at dolu)', [KALEM({ product_id: P_SIL })]],
    ['not 501', [KALEM({ note: 'x'.repeat(501) })]],
    ['not sayi', [KALEM({ note: 5 })]],
  ]
  it.each(KOTU_KALEMLER)('girdi: %s → 22023, hiçbir satır kalmaz', async (_ad, kalemler) => {
    const once = [await say('venthub_quotes'), await say('venthub_quote_items')]
    expect((await hata(() => ac(U.yoneticiA, T_A, BASLIK(), kalemler)))?.kod).toBe('22023')
    expect([await say('venthub_quotes'), await say('venthub_quote_items')]).toEqual(once)
  })

  const KOTU_BASLIKLAR: Array<[string, unknown]> = [
    ['contact_name yok', { contact_email: 'a@b.co' }],
    ['contact_name bos', BASLIK({ contact_name: '' })],
    ['contact_name bosluk', BASLIK({ contact_name: '   ' })],
    ['contact_name satir sonu', BASLIK({ contact_name: '\n' })],
    ['contact_name sekme', BASLIK({ contact_name: '\t' })],
    ['contact_name icinde satir sonu', BASLIK({ contact_name: 'Ayse\nMusteri' })],
    ['contact_name bosluk ve satir sonu', BASLIK({ contact_name: ' \n\t ' })],
    ['e-posta yok', { contact_name: 'A', contact_phone: '0532' }],
    ['e-posta null', BASLIK({ contact_email: null })],
    ['e-posta bos', BASLIK({ contact_email: '' })],
    ['e-posta bosluk', BASLIK({ contact_email: '   ' })],
    ['telefon yok', { contact_name: 'A', contact_email: 'a@b.co' }],
    ['telefon null', BASLIK({ contact_phone: null })],
    ['telefon bos', BASLIK({ contact_phone: '' })],
    ['telefon bosluk', BASLIK({ contact_phone: '   ' })],
    ['telefon satir sonu', BASLIK({ contact_phone: '\n' })],
    ['telefon sekme', BASLIK({ contact_phone: '\t' })],
    ['telefon icinde satir sonu', BASLIK({ contact_phone: '0532\n000' })],
    ['contact_name 201', BASLIK({ contact_name: 'n'.repeat(201) })],
    ['contact_name sayi', BASLIK({ contact_name: 5 })],
    ['contact_name null', BASLIK({ contact_name: null })],
    ['e-posta bicim', BASLIK({ contact_email: 'abc' })],
    ['e-posta bosluklu', BASLIK({ contact_email: 'a b@c.co' })],
    ['e-posta 255', BASLIK({ contact_email: `${'a'.repeat(245)}@ornek.com` })],
    ['e-posta sayi', BASLIK({ contact_email: 5 })],
    ['telefon 41', BASLIK({ contact_phone: '5'.repeat(41) })],
    ['telefon sayi', BASLIK({ contact_phone: 5 })],
    ['para kucuk harf', BASLIK({ currency: 'try' })],
    ['para 4 harf', BASLIK({ currency: 'TRYY' })],
    ['para sayi', BASLIK({ currency: 1 })],
    ['baslik dizi', [1]],
    ['baslik metin', 'x'],
  ]
  it.each(KOTU_BASLIKLAR)('girdi: başlık %s → 22023, hiçbir satır kalmaz', async (_ad, baslik) => {
    const once = [await say('venthub_quotes'), await say('venthub_quote_items')]
    expect((await hata(() => ac(U.yoneticiA, T_A, baslik, [KALEM()])))?.kod).toBe('22023')
    expect([await say('venthub_quotes'), await say('venthub_quote_items')]).toEqual(once)
  })

  it('girdi: NULL başlık ve NULL kalem listesi (SQL null) 22023', async () => {
    expect((await hata(() => acHam(U.yoneticiA, T_A, null, JSON.stringify([KALEM()]))))?.kod).toBe('22023')
    expect((await hata(() => acHam(U.yoneticiA, T_A, JSON.stringify(BASLIK()), null)))?.kod).toBe('22023')
    expect((await hata(() => acHam(U.yoneticiA, T_A, JSON.stringify(BASLIK()), 'null')))?.kod).toBe('22023')
  })

  it('atomiklik: ikinci kalem bozuksa ilk kalem ve başlık da kalmaz; denetim satırı da yazılmaz', async () => {
    const once = [await say('venthub_quotes'), await say('venthub_quote_items'), await say('admin_audit_log')]
    expect((await hata(() => ac(U.yoneticiA, T_A, BASLIK(), [KALEM(), KALEM({ qty: 0 })])))?.kod).toBe('22023')
    expect([await say('venthub_quotes'), await say('venthub_quote_items'), await say('admin_audit_log')]).toEqual(once)
  })

  it('denetim: her çağrıda aynı işlemde bir satır; before NULL, after {kalem_sayisi, source, para}; kişisel veri yok; işlem geri alınırsa denetim de kalmaz', async () => {
    const id = await ac(U.yoneticiA, T_A, BASLIK({ contact_name: 'Gizli Kisi Adi', contact_email: 'gizli@ornek.invalid', contact_phone: '05550001122', currency: 'USD' }), [KALEM({ note: 'gizli not' }), KALEM()])
    const d = await denetimler(id)
    expect(d).toHaveLength(1)
    expect(d[0]).toMatchObject({ table_name: 'venthub_quotes', action: 'quote_manual_create', before: null, after: { kalem_sayisi: 2, source: 'manual', para: 'USD' }, tenant_id: T_A, actor: U.yoneticiA, cagiran_kaynak: null })
    const ham = JSON.stringify(d[0])
    for (const yasak of ['Gizli Kisi Adi', 'gizli@ornek.invalid', '05550001122', 'gizli not', 'Gercek Urun']) expect(ham, `denetim satirinda kisisel veri: ${yasak}`).not.toContain(yasak)
    const once = await say('admin_audit_log')
    const geri = await ac(U.yoneticiA, T_A, BASLIK(), [KALEM()], false)
    expect(await say('admin_audit_log')).toBe(once)
    expect((await c.query('select 1 from public.venthub_quotes where id = $1', [geri])).rowCount).toBe(0)
  })

  it("quote_toplu_sil (#4144) ile silinebilir: numarasız, bağsız, e-posta defteri satırı yok; kalemler CASCADE ile gider; ikisi birlikte çalışır", async () => {
    const id = await ac(U.yoneticiA, T_A, BASLIK(), [KALEM(), KALEM({ product_id: P_A2 })])
    expect((await c.query('select count(*)::int as n from public.quote_email_events where quote_id = $1', [id])).rows[0]?.n).toBe(0)
    const s = await olarak(U.yoneticiA, T_A, async () => (await c.query<{ s: { silinen: number; silinemeyen: number; silinen_idler: string[] } }>('select public.quote_toplu_sil($1::uuid[]) as s', [[id]])).rows[0]?.s)
    expect(s).toMatchObject({ silinen: 1, silinemeyen: 0, silinen_idler: [id] })
    expect((await c.query('select 1 from public.venthub_quotes where id = $1', [id])).rowCount).toBe(0)
    expect((await c.query('select 1 from public.venthub_quote_items where quote_id = $1', [id])).rowCount).toBe(0)
  })

  it('İLETİ ENGELİ: tetik tanımı AFTER INSERT FOR EACH ROW, aynı işlev, WHEN yalnız manual kaynağı dışlar', async () => {
    const d = await trigTanim()
    expect(d).toMatch(/AFTER INSERT ON public\.venthub_quotes FOR EACH ROW/)
    expect(d).toMatch(/WHEN \(\(?new\.source IS DISTINCT FROM 'manual'(::text)?\)?\)/)
    expect(d).toContain('EXECUTE FUNCTION notify_quote_request_created()')
    expect(await fonkGovde()).toContain("if new.source = 'manual' then")
  })

  it('İLETİ ENGELİ: işlevle açılan manual taslak tetiği ATEŞLEMEZ (ağ çağrısı sayısı değişmez); pdp, cart ve project talebi ateşler', async () => {
    const once = await cagriSayisi()
    await ac(U.yoneticiA, T_A, BASLIK(), [KALEM()])
    expect(await cagriSayisi(), 'manual taslak ag cagrisi uretti').toBe(once)
    let beklenen = once
    for (const kaynak of ['pdp', 'cart', 'project']) {
      await talepEkle(kaynak)
      beklenen += 1
      expect(await cagriSayisi(), `${kaynak} talebi tetigi atesleyemedi (davranis degisti)`).toBe(beklenen)
    }
    const son = (await c.query<{ govde: { record: { source: string } } }>('select govde from net.cagri order by id desc limit 1')).rows[0]?.govde
    expect(son?.record.source).toBe('project')
  })

  it('İLETİ ENGELİ: manual satır doğrudan (süper kullanıcı) eklense de tetik çağrı üretmez', async () => {
    const once = await cagriSayisi()
    await c.query("insert into public.venthub_quotes (source, status, tenant_id, contact_name, contact_email, contact_phone) values ('manual', 'draft', $1, 'x', 'x@example.invalid', '0')", [T_A])
    expect(await cagriSayisi()).toBe(once)
  })

  it('İLETİ ENGELİ (savunma derinliği): tetik WHEN koşulu OLMASA bile işlev gövdesi manual için ağ çağrısı yapmaz; pdp için yapar', async () => {
    await c.query('begin')
    try {
      await c.query('create trigger trg_sinav_whensiz after insert on public.venthub_quotes for each row execute function public.notify_quote_request_created()')
      const once = await cagriSayisi()
      await c.query("insert into public.venthub_quotes (source, status, tenant_id, contact_name, contact_email, contact_phone) values ('manual', 'draft', $1, 'x', 'x@example.invalid', '0')", [T_A])
      expect(await cagriSayisi(), 'WHEN yokken manual ag cagrisi uretti').toBe(once)
      await c.query("insert into public.venthub_quotes (source, status, tenant_id, contact_name, contact_email, contact_phone) values ('pdp', 'requested', $1, 'x', 'x@example.invalid', '0')", [T_A])
      // WHEN'siz ikinci tetik + asıl tetik: pdp satırı iki tetikten ikisini de ateşler.
      expect(await cagriSayisi()).toBe(once + 2)
    } finally {
      await c.query('rollback')
    }
  })

  it('migration ikinci kez hatasız uygulanır (idempotent); işlev ve tetik yine çalışır', async () => {
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    const once = await cagriSayisi()
    const id = await ac(U.yoneticiA, T_A, BASLIK(), [KALEM()])
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await cagriSayisi()).toBe(once)
    expect((await c.query("select count(*)::int as n from pg_trigger where tgname = 'trg_notify_quote_request_created' and not tgisinternal")).rows[0]?.n).toBe(1)
  })

  it('geri alma: işlev düşer, tetik WHEN\'siz eski tanıma ve gövde süzgeçsiz hâle döner (manual yeniden ateşler); açılmış manual taslaklar kalır; migration yeniden uygulanır', async () => {
    const manualOnce = (await c.query<{ n: number }>("select count(*)::int as n from public.venthub_quotes where source = 'manual'")).rows[0]?.n
    await c.query(lf(YOL.geri))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await c.query<{ f: string | null }>("select to_regprocedure('public.quote_manual_taslak_olustur(jsonb, jsonb)')::text as f")).rows[0]).toEqual({ f: null })
    expect(await trigTanim()).not.toContain('WHEN')
    expect(await fonkGovde()).not.toContain("'manual'")
    expect((await c.query<{ n: number }>("select count(*)::int as n from public.venthub_quotes where source = 'manual'")).rows[0]?.n).toBe(manualOnce)
    const once = await cagriSayisi()
    await c.query("insert into public.venthub_quotes (source, status, tenant_id, contact_name, contact_email, contact_phone) values ('manual', 'draft', $1, 'x', 'x@example.invalid', '0')", [T_A])
    expect(await cagriSayisi(), 'geri alma sonrasi manual tetigi ateslemedi (eski davranis degil)').toBe(once + 1)
    await c.query(lf(YOL.geri)) // ikinci koşum hatasız
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(await trigTanim()).toMatch(/WHEN/)
    const bir = await cagriSayisi()
    const id = await ac(U.yoneticiA, T_A, BASLIK(), [KALEM()])
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await cagriSayisi()).toBe(bir)
  })
})
