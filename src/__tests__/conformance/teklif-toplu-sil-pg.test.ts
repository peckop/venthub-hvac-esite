// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-TEKLIF-TOPLU-SIL-PG-1 · STS-166: `20261230150000_teklif_toplu_sil.sql` (quote_toplu_sil) DAVRANIŞI gerçek Postgres'te.
 *
 * Migration, şema tabanı + STS-154 migration'ı (sorumlu tablosu: CASCADE ölçülsün) üstüne OLDUĞU GİBİ uygulanır; oturum taklidi `authenticated` rolü + `request.jwt.claims` ile yapılır. Ölçülenler:
 *   - kapı (erp_yetki_alan_k('teklif','sil')): admin, super_admin ve teklif alanında sil işaretli firma rolü siler; sales, warehouse, viewer, moderator, müşteri, profilsiz, yalnız-g+d firma rolü,
 *     paketsiz kiracı ve anon çağıramaz (42501) ve HİÇBİR satır silinmez;
 *   - silinebilir = kiracıda + draft + numarasız + bağsız; kalemler ve sorumlu satırı CASCADE ile gider;
 *   - silinemeyen sebepleri: bulunamadi (başka kiracı ile olmayan kimlik AYNI çıktıyı verir), durum_uygun_degil (requested, quoted), numarali, bagli (dokuz bağ türü ayrı ayrı);
 *   - girdi: NULL / boş / yalnız-NULL dizi 22023, 101 kimlik 54000, 100 kimlik geçer, yinelenen kimlik teke iner, NULL elemanlar atılır;
 *   - karma kümede kısmi sonuç (silinen + silinemeyen sayıları, id'ler); denetim satırı sayısı = silinen sayısı, AYNI işlemde (geri alınırsa ne silme ne denetim kalır), kişisel veri yok;
 *   - yarış: başka bağlantı teklifi kilitleyip numara verirken silme kilidi bekler ve yayımlanan teklifi SİLMEZ ('numarali');
 *   - işlev DEFINER, search_path boş, PUBLIC/anon/service_role EXECUTE yok; migration ikinci kez hatasız uygulanır; geri alma işlevi düşürür ve migration yeniden uygulanır.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Geçici veritabanı açar ve siler; adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR
 * (CI: `.github/workflows/siparis-tetik-pg.yml`: `*-pg.test.ts` yol süzgeci + içerikle keşfedilen kalan sınavlar adımı, `VENTHUB_TEST_PG_ZORUNLU=1`). Geçici veritabanı adı `golge` içerir.
 * ⚠SINIRLAR: Supabase taklidi (PostgREST ve jeton kancası yok); tablo sahibi süper kullanıcı (FORCE RLS ölçülemez); tohum satırları session_replication_role=replica ile yazılır (FK/tetik atlanır).
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-27_public_schema.sql'),
  sorumlu: path.join(KOK, 'supabase/migrations/20261229124600_teklif_sorumlu.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261230150000_teklif_toplu_sil.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261230150000_teklif_toplu_sil.geri-al.sql'),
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

const T_A = 'e1660000-0000-4000-8000-0000000000a1'
const T_B = 'e1660000-0000-4000-8000-0000000000b1'
const T_C = 'e1660000-0000-4000-8000-0000000000c1' // satis paketi (tenant_modules) YOK
const R_SIL = 'f1660000-0000-4000-8000-00000000a001' // firma rolü: teklif g+s
const R_DEG = 'f1660000-0000-4000-8000-00000000a002' // firma rolü: teklif g+d (sil YOK)
const U = {
  yoneticiA: 'c1660000-0000-4000-8000-00000000a001', // admin A
  superA: 'c1660000-0000-4000-8000-00000000a002', // super_admin A
  satisA: 'c1660000-0000-4000-8000-00000000a003', // sales A: atar ama SİLEMEZ
  depoA: 'c1660000-0000-4000-8000-00000000a004', // warehouse A
  musteriA: 'c1660000-0000-4000-8000-00000000a005', // user A
  moderatorA: 'c1660000-0000-4000-8000-00000000a006',
  viewerA: 'c1660000-0000-4000-8000-00000000a007',
  firmaSilA: 'c1660000-0000-4000-8000-00000000a008', // profil viewer + firma rolü teklif g+s: siler
  firmaDegA: 'c1660000-0000-4000-8000-00000000a009', // profil sales + firma rolü teklif g+d: silemez
  adminFirmaA: 'c1660000-0000-4000-8000-00000000a010', // profil ADMIN + firma rolü teklif g+d (s yok): firma rolü sistem rolünü ezer, silemez
  yoneticiB: 'c1660000-0000-4000-8000-00000000b001', // admin B
  yoneticiC: 'c1660000-0000-4000-8000-0000000000c1', // admin C (paketsiz)
  profilsiz: 'c1660000-0000-4000-8000-00000000f001', // auth.users var, profil yok
}
const uid = (n: number, sinif = 'a'): string => `d1660000-0000-4000-8000-${sinif}${String(n).padStart(11, '0')}`
const ESKI_ZAMAN = '2026-01-15 09:00:00+00'
const HEX = 'a'.repeat(64)

const TOHUM = `
set session_replication_role = replica;
insert into public.tenants (id, name) values ('d3b07384-d113-495f-a558-8c38634e0000', 'varsayilan'), ('${T_A}', 'sil-a'), ('${T_B}', 'sil-b'), ('${T_C}', 'sil-c') on conflict do nothing;
insert into auth.users (id) values ${Object.values(U).map((u) => `('${u}')`).join(', ')} on conflict do nothing;
insert into public.user_profiles (id, tenant_id, role, full_name) values
  ('${U.yoneticiA}', '${T_A}', 'admin', 'Yonetici A'), ('${U.superA}', '${T_A}', 'super_admin', 'Super A'),
  ('${U.satisA}', '${T_A}', 'sales', 'Satis A'), ('${U.depoA}', '${T_A}', 'warehouse', 'Depo A'), ('${U.musteriA}', '${T_A}', 'user', 'Musteri A'),
  ('${U.moderatorA}', '${T_A}', 'moderator', 'Moderator A'), ('${U.viewerA}', '${T_A}', 'viewer', 'Viewer A'),
  ('${U.firmaSilA}', '${T_A}', 'viewer', 'Firma S A'), ('${U.firmaDegA}', '${T_A}', 'sales', 'Firma D A'), ('${U.adminFirmaA}', '${T_A}', 'admin', 'Admin Firma A'),
  ('${U.yoneticiB}', '${T_B}', 'admin', 'Yonetici B'), ('${U.yoneticiC}', '${T_C}', 'admin', 'Yonetici C');
-- ERP yetki sistemi (20261214083243_erp1a_yetki_ayar.sql tohumunun aynısı): paket (satis; C kiracısında YOK) ve 7 sistem rolü.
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
  ('${R_SIL}', '${T_A}', 'firma_sil', 'Firma sil', false, '{}', array['gor']::text[]),
  ('${R_DEG}', '${T_A}', 'firma_deg', 'Firma deg', false, '{}', array['gor']::text[]);
insert into public.role_permissions (tenant_id, rol_id, rol_sistem, alan, g, e, d, s) values
  ('${T_A}', '${R_SIL}', false, 'teklif', true, false, false, true),
  ('${T_A}', '${R_DEG}', false, 'teklif', true, false, true, false);
insert into public.kullanici_rol (tenant_id, kullanici_id, rol_id) values
  ('${T_A}', '${U.firmaSilA}', '${R_SIL}'), ('${T_A}', '${U.firmaDegA}', '${R_DEG}'), ('${T_A}', '${U.adminFirmaA}', '${R_DEG}');
set session_replication_role = origin;
`

/** Sahte/bayat jeton kolları için ek claim'ler (ör. user_metadata.role); yalnız ilgili testte kurulur ve `finally` ile sıfırlanır. */
let EK_CLAIM: Record<string, unknown> = {}
const claims = (sub: string, tenant: string): string => JSON.stringify({ sub, role: 'authenticated', app_metadata: { tenant_id: tenant }, ...EK_CLAIM })

type PgHata = { kod: string; mesaj: string }
type Sonuc = { silinen: number; silinemeyen: number; silinen_idler: string[]; silinemeyenler: Array<{ id: string; sebep: string }> }
type Tohum = { id: string; tenant?: string; status?: string; no?: string | null; amended?: string; root?: string; superseded?: string; order?: string; source?: string; reqSent?: boolean; pubSent?: boolean; userId?: string }

describe('INV-TEKLIF-TOPLU-SIL-PG-1 · koşum koşulu', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — toplu teklif silme davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var; tabandan çıkarılan ifade sayıları sabit', () => {
    for (const yol of Object.values(YOL)) expect(fs.existsSync(yol), `${yol} yok`).toBe(true)
    const { atlanan } = tabanSql()
    for (const a of ATLANAN) expect(atlanan[a.ad], `tabandan cikarilan '${a.ad}' ifade sayisi degisti`).toBe(a.sayi)
  })
})

describe.skipIf(!URL_)("INV-TEKLIF-TOPLU-SIL-PG-1 · toplu teklif silme gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  let c2: Client
  const AD = `vh_golge_teklif_toplu_sil_${Date.now().toString(36)}_${process.pid}`
  let sayac = 100

  const urlDb = (ad: string): string => {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  /** `authenticated` rolü + jeton claim'iyle tek işlem. `kalici`: commit, aksi hâlde geri alınır. */
  async function olarak<T>(sub: string, tenant: string, f: () => Promise<T>, kalici = false, baglanti: Client = c): Promise<T> {
    await baglanti.query('begin')
    try {
      await baglanti.query('set local role authenticated')
      await baglanti.query("select set_config('request.jwt.claims', $1, true)", [claims(sub, tenant)])
      const s = await f()
      await baglanti.query(kalici ? 'commit' : 'rollback')
      return s
    } catch (e) {
      await baglanti.query('rollback').catch(() => undefined)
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

  const sil = (sub: string, tenant: string, ids: Array<string | null> | null, kalici = true, baglanti: Client = c): Promise<Sonuc> =>
    olarak(sub, tenant, async () => (await baglanti.query<{ s: Sonuc }>('select public.quote_toplu_sil($1::uuid[]) as s', [ids])).rows[0]?.s as Sonuc, kalici, baglanti)

  /** Tohum teklifleri (FK/tetik atlanır). Varsayılan: kiracı A, draft, numarasız, bağsız. */
  async function tohumla(satirlar: Tohum[]): Promise<void> {
    await c.query('set session_replication_role = replica')
    try {
      for (const t of satirlar) {
        await c.query(
          `insert into public.venthub_quotes (id, source, status, tenant_id, contact_name, contact_email, contact_phone, created_at, updated_at, quote_no, amended_from, root_quote_id, superseded_by, converted_order_id, user_id, request_email_sent_at, published_email_sent_at)
           values ($1, $10, $2, $3, 'Musteri Adi', 'musteri@example.invalid', '0532', $4, $4, $5, $6, $7, $8, $9, $11, $12, $13)`,
          [t.id, t.status ?? 'draft', t.tenant ?? T_A, ESKI_ZAMAN, t.no ?? null, t.amended ?? null, t.root ?? null, t.superseded ?? null, t.order ?? null, t.source ?? 'manual', t.userId ?? null, t.reqSent ? ESKI_ZAMAN : null, t.pubSent ? ESKI_ZAMAN : null],
        )
      }
    } finally {
      await c.query('set session_replication_role = origin')
    }
  }
  /** Tek bir bağsız taslak üretir ve kimliğini döner. */
  async function taslak(): Promise<string> {
    const id = uid(sayac++)
    await tohumla([{ id }])
    return id
  }
  /** Ham INSERT (tetik/FK atlanır; CHECK ve NOT NULL YÜRÜR): kısıt sınamaları için. */
  async function hamEkle(id: string, kaynak: string | null, durum = 'requested'): Promise<void> {
    await c.query('set session_replication_role = replica')
    try {
      await c.query("insert into public.venthub_quotes (id, source, status, tenant_id, contact_name, contact_email, contact_phone) values ($1, $2, $3, $4, 'x', 'x@example.invalid', '0')", [id, kaynak, durum, T_A])
    } finally {
      await c.query('set session_replication_role = origin')
    }
  }
  const var_ = async (id: string): Promise<boolean> => (await c.query('select 1 from public.venthub_quotes where id = $1', [id])).rowCount === 1
  const kalemSayisi = async (id: string): Promise<number> => (await c.query<{ n: number }>('select count(*)::int as n from public.venthub_quote_items where quote_id = $1', [id])).rows[0]?.n ?? -1
  const denetimler = async (id: string): Promise<Array<{ action: string; before: unknown; after: unknown; comment: string | null; tenant_id: string; actor: string | null; cagiran_kaynak: string | null; table_name: string }>> =>
    (await c.query("select action, before, after, comment, tenant_id, actor, cagiran_kaynak, table_name from public.admin_audit_log where row_pk = $1 and action = 'quote_delete' order by at, id", [id])).rows
  const toplamDenetim = async (): Promise<number> => (await c.query<{ n: number }>("select count(*)::int as n from public.admin_audit_log where action = 'quote_delete'")).rows[0]?.n ?? -1
  const sebepler = (s: Sonuc): Record<string, string> => Object.fromEntries(s.silinemeyenler.map((x) => [x.id, x.sebep]))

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
    c2 = new Client({ connectionString: urlDb(AD) })
    await c2.connect()
    await c.query(TOHUM)
    await c.query(lf(YOL.sorumlu))
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    // Golge'de vault/net yok: talep bildirim tetiği (webhook) kapatılır; RLS INSERT sınamaları gerçek tetik zincirinde koşabilsin.
    await c.query('alter table public.venthub_quotes disable trigger trg_notify_quote_request_created')
  }, 240_000)

  afterAll(async () => {
    await c2?.end().catch(() => undefined)
    await c?.end().catch(() => undefined)
    await yonetim?.query(`drop database if exists "${AD}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  it('geçici veritabanı adı "golge" içerir', () => {
    expect(AD).toContain('golge')
  })

  it('işlev yetkisi: PUBLIC, anon ve service_role çalıştıramaz, authenticated çalıştırır; SECURITY DEFINER, search_path boş', async () => {
    const r = await c.query<{ anon: boolean; auth: boolean; srv: boolean; pub: boolean; definer: boolean; ayar: string[] | null }>(
      `select has_function_privilege('anon', 'public.quote_toplu_sil(uuid[])', 'execute') as anon,
              has_function_privilege('service_role', 'public.quote_toplu_sil(uuid[])', 'execute') as srv,
              has_function_privilege('authenticated', 'public.quote_toplu_sil(uuid[])', 'execute') as auth,
              exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = 'public.quote_toplu_sil(uuid[])'::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as pub,
              p.prosecdef as definer, p.proconfig as ayar
         from pg_proc p where p.oid = 'public.quote_toplu_sil(uuid[])'::regprocedure`,
    )
    expect(r.rows[0]).toEqual({ anon: false, auth: true, srv: false, pub: false, definer: true, ayar: ['search_path=""'] })
  })

  it('anon çağıramaz (42501: permission denied), hiçbir satır silinmez', async () => {
    const id = await taslak()
    const h = await hata(() => anonOlarak(() => c.query('select public.quote_toplu_sil($1::uuid[])', [[id]])))
    expect(h?.kod).toBe('42501')
    expect(await var_(id)).toBe(true)
  })

  it('yönetici siler: taslak + numarasız + bağsız teklif gider; kalemler ve sorumlu satırı CASCADE ile gider; denetim satırı yalnız {status} taşır', async () => {
    const id = await taslak()
    await c.query('set session_replication_role = replica')
    await c.query(`insert into public.venthub_quote_items (quote_id, product_id, product_name, qty, tenant_id) values ($1, $2, 'Urun', 1, '${T_A}'), ($1, $3, 'Urun 2', 2, '${T_A}')`, [id, uid(1, 'b'), uid(2, 'b')])
    await c.query('set session_replication_role = origin')
    await c.query(`insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id, atayan) values ($1, '${T_A}', '${U.depoA}', '${U.yoneticiA}')`, [id])
    expect(await kalemSayisi(id)).toBe(2)
    const once = await toplamDenetim()
    const s = await sil(U.yoneticiA, T_A, [id])
    expect(s).toEqual({ silinen: 1, silinemeyen: 0, silinen_idler: [id], silinemeyenler: [] })
    expect(await var_(id)).toBe(false)
    expect(await kalemSayisi(id)).toBe(0)
    expect((await c.query('select 1 from public.venthub_quote_assignments where quote_id = $1', [id])).rowCount).toBe(0)
    const d = await denetimler(id)
    expect(d).toHaveLength(1)
    expect(d[0]?.before).toEqual({ status: 'draft', source: 'manual', user_id_dolu: false })
    expect(d[0]).toMatchObject({ table_name: 'venthub_quotes', action: 'quote_delete', after: null, comment: 'teklif toplu silme', tenant_id: T_A, actor: U.yoneticiA, cagiran_kaynak: null })
    const ham = JSON.stringify(d[0])
    for (const yasak of ['Musteri Adi', 'musteri@example.invalid', '0532']) expect(ham, `denetim satirinda kisisel veri: ${yasak}`).not.toContain(yasak)
    expect(await toplamDenetim()).toBe(once + 1)
  })

  it('kapı: admin, super_admin ve teklif alanında SİL işaretli firma rolü siler', async () => {
    for (const kimlik of [U.superA, U.firmaSilA]) {
      const id = await taslak()
      expect((await sil(kimlik, T_A, [id])).silinen, `${kimlik} silemedi`).toBe(1)
      expect(await var_(id)).toBe(false)
    }
  })

  it('kapı: sales, warehouse, viewer, moderator, müşteri, profilsiz, yalnız g+d firma rolü ve paketsiz kiracı 42501 alır; hiçbir satır silinmez, denetim yazılmaz', async () => {
    const id = await taslak()
    const once = await toplamDenetim()
    const kimlikler: Array<[string, string, string]> = [
      ['sales', U.satisA, T_A],
      ['warehouse', U.depoA, T_A],
      ['viewer', U.viewerA, T_A],
      ['moderator', U.moderatorA, T_A],
      ['musteri', U.musteriA, T_A],
      ['profilsiz', U.profilsiz, T_A],
      ['firma g+d (sil yok)', U.firmaDegA, T_A],
      ['profil admin ama firma rolu s yok (firma rolu sistem rolunu ezer)', U.adminFirmaA, T_A],
      ['paketsiz kiraci admin', U.yoneticiC, T_C],
    ]
    for (const [ad, sub, tenant] of kimlikler) {
      const h = await hata(() => sil(sub, tenant, [id]))
      expect(h?.kod, `${ad}: 42501 beklenirdi (${h?.mesaj ?? 'hata yok'})`).toBe('42501')
    }
    // Oturumsuz (jwt yok): auth.uid() NULL.
    const oturumsuz = await hata(async () => {
      await c.query('begin')
      try {
        await c.query('set local role authenticated')
        await c.query('select public.quote_toplu_sil($1::uuid[])', [[id]])
      } finally {
        await c.query('rollback')
      }
    })
    expect(oturumsuz?.kod).toBe('42501')
    expect(await var_(id)).toBe(true)
    expect(await toplamDenetim()).toBe(once)
  })

  it('başka kiracının teklifi ve hiç var olmayan kimlik AYNI "bulunamadi" çıktısını verir (kiracı sızıntısı yok); başka kiracının teklifi silinmez', async () => {
    const b = uid(1, 'c')
    await tohumla([{ id: b, tenant: T_B }])
    const yok = uid(2, 'c')
    const s = await sil(U.yoneticiA, T_A, [b, yok])
    expect(s.silinen).toBe(0)
    expect(s.silinemeyen).toBe(2)
    expect(sebepler(s)).toEqual({ [b]: 'bulunamadi', [yok]: 'bulunamadi' })
    expect(await var_(b)).toBe(true)
    // Çıktı biçimi iki durumda da aynı alanlardır: yalnız id ve sebep.
    for (const x of s.silinemeyenler) expect(Object.keys(x).sort()).toEqual(['id', 'sebep'])
    // Kiracı B yöneticisi kendi teklifini siler, A'nın taslağını silemez.
    const a = await taslak()
    const sb = await sil(U.yoneticiB, T_B, [b, a])
    expect(sb.silinen_idler).toEqual([b])
    expect(sebepler(sb)).toEqual({ [a]: 'bulunamadi' })
    expect(await var_(a)).toBe(true)
  })

  it('sahte/bayat jeton: profili A, jeton kiracısı B olan yönetici B kiracısının teklifini SİLEMEZ (kiracı canlı profilden); kendi kiracısınınkini siler', async () => {
    const b = uid(1, '8')
    const a = await taslak()
    await tohumla([{ id: b, tenant: T_B }])
    const s = await sil(U.yoneticiA, T_B, [b, a]) // jeton: B, profil: A
    expect(s.silinen_idler).toEqual([a])
    expect(sebepler(s)).toEqual({ [b]: 'bulunamadi' })
    expect(await var_(b)).toBe(true)
    // Tersi: profili B, jeton A: A'nın taslağını silemez.
    const a2 = await taslak()
    const s2 = await sil(U.yoneticiB, T_A, [a2])
    expect(s2.silinen).toBe(0)
    expect(sebepler(s2)).toEqual({ [a2]: 'bulunamadi' })
    expect(await var_(a2)).toBe(true)
    await c.query('delete from public.venthub_quotes where id = $1', [b])
  })

  it('sahte jeton: user_metadata.role = admin taşıyan müşteri (ve app_metadata ham rol iddiası) 42501 alır; hiçbir şey silinmez', async () => {
    const id = await taslak()
    EK_CLAIM = { user_metadata: { role: 'admin', tenant_id: T_A }, app_metadata: { tenant_id: T_A, role: 'admin' } }
    try {
      expect((await hata(() => sil(U.musteriA, T_A, [id])))?.kod).toBe('42501')
      expect((await hata(() => sil(U.profilsiz, T_A, [id])))?.kod).toBe('42501')
      // Panel profili olan ama sil yetkisi olmayan personel de ham claim ile yükselemez (kiracısı çözülür, kapı canlı yetkiden).
      expect((await hata(() => sil(U.satisA, T_A, [id])))?.kod).toBe('42501')
      expect((await hata(() => sil(U.viewerA, T_A, [id])))?.kod).toBe('42501')
    } finally {
      EK_CLAIM = {}
    }
    expect(await var_(id)).toBe(true)
  })

  it('kaynak beyaz listesi: müşteri talebi kaynakları (pdp, cart, project) taslağa dönse de SİLİNMEZ ("musteri_talebi"), e-posta satırı olsun ya da olmasın; requested da aynı sebebi alır', async () => {
    const kimlikler: string[] = []
    let n = 0
    for (const kaynak of ['pdp', 'cart', 'project']) {
      for (const eposta of [false, true]) {
        for (const durum of ['draft', 'requested']) {
          const id = uid(500 + n++, '7')
          await tohumla([{ id, source: kaynak, status: durum }])
          if (eposta) {
            await c.query('set session_replication_role = replica')
            await c.query('insert into public.quote_email_events (quote_id, status) values ($1, $2)', [id, 'sent'])
            await c.query('set session_replication_role = origin')
          }
          kimlikler.push(id)
        }
      }
    }
    const s = await sil(U.yoneticiA, T_A, kimlikler)
    expect(s.silinen).toBe(0)
    for (const id of kimlikler) {
      expect(sebepler(s)[id]).toBe('musteri_talebi')
      expect(await var_(id)).toBe(true)
    }
  })

  it("kaynak beyaz listesi: source = 'manual' taslak (e-posta satırı yok) silinir; manual + e-posta olayı 'bagli' (sıkı hâl); manual + requested durum_uygun_degil", async () => {
    const temiz = uid(1, '6')
    const epostali = uid(2, '6')
    const talep = uid(3, '6')
    await tohumla([{ id: temiz, source: 'manual' }, { id: epostali, source: 'manual' }, { id: talep, source: 'manual', status: 'requested' }])
    await c.query('set session_replication_role = replica')
    await c.query("insert into public.quote_email_events (quote_id, status) values ($1, 'sent')", [epostali])
    await c.query('set session_replication_role = origin')
    const s = await sil(U.yoneticiA, T_A, [temiz, epostali, talep])
    expect(s.silinen_idler).toEqual([temiz])
    expect(sebepler(s)).toEqual({ [epostali]: 'bagli', [talep]: 'durum_uygun_degil' })
  })

  it("source kısıtı: 'manual' kabul edilir; bilinmeyen değer ve NULL reddedilir (23514 / 23502)", async () => {
    const ekle = (id: string, kaynak: string | null): Promise<void> => hamEkle(id, kaynak, 'draft')
    const ok = uid(1, '5')
    expect(await hata(() => ekle(ok, 'manual'))).toBeNull()
    expect((await hata(() => ekle(uid(2, '5'), 'x')))?.kod).toBe('23514')
    expect((await hata(() => ekle(uid(3, '5'), 'MANUAL')))?.kod).toBe('23514')
    expect((await hata(() => ekle(uid(4, '5'), null)))?.kod).toBe('23502')
    await c.query('delete from public.venthub_quotes where id = $1', [ok])
  })

  it("RLS: müşteri 'manual' kaynağı DOĞRUDAN INSERT ile de create_quote_with_items ile de yazamaz (42501); pdp, cart, project yazar; yönetici manual taslağı yazabilir", async () => {
    const urun = 'a1660000-0000-4000-8000-0000000000aa'
    const dogrudan = (kaynak: string): Promise<unknown> =>
      c.query("insert into public.venthub_quotes (tenant_id, user_id, contact_name, contact_email, contact_phone, source) values ($1, $2, 'x', 'x@example.invalid', '0', $3)", [T_A, U.musteriA, kaynak])
    const rpc = (kaynak: string): Promise<unknown> =>
      c.query('select public.create_quote_with_items($1::jsonb, $2::jsonb)', [
        JSON.stringify({ contact_name: 'x', contact_email: 'x@example.invalid', contact_phone: '0', source: kaynak }),
        JSON.stringify([{ product_id: urun, product_name: 'u', qty: 1 }]),
      ])
    // Müşteri: manual reddedilir.
    expect((await hata(() => olarak(U.musteriA, T_A, () => dogrudan('manual'))))?.kod).toBe('42501')
    expect((await hata(() => olarak(U.musteriA, T_A, () => rpc('manual'))))?.kod, 'create_quote_with_items manual kabul etti').toBe('42501')
    // Müşteri: site kaynakları başlık satırında RLS'yi GEÇER (RPC'de sonraki hata ürün FK'sıdır, RLS değil).
    for (const kaynak of ['pdp', 'cart', 'project']) {
      expect(await hata(() => olarak(U.musteriA, T_A, () => dogrudan(kaynak))), `${kaynak} dogrudan reddedildi`).toBeNull()
      const h = await hata(() => olarak(U.musteriA, T_A, () => rpc(kaynak)))
      expect(h?.kod, `${kaynak} rpc: RLS reddi degil, urun FK hatasi beklenirdi (${h?.mesaj})`).toBe('23503')
    }
    // Yönetici: draft + manual yazabilir (admin kolu aynen).
    const yonetici = (kaynak: string): Promise<unknown> =>
      c.query("insert into public.venthub_quotes (tenant_id, status, contact_name, contact_email, contact_phone, source) values ($1, 'draft', 'x', 'x@example.invalid', '0', $2)", [T_A, kaynak])
    expect(await hata(() => olarak(U.yoneticiA, T_A, () => yonetici('manual')))).toBeNull()
    expect(await hata(() => olarak(U.yoneticiA, T_A, () => yonetici('pdp')))).toBeNull()
    // Yönetici başka kiracıya yazamaz (kiracı kapısı aynen).
    expect((await hata(() => olarak(U.yoneticiA, T_B, () => yonetici('manual'))))?.kod).toBe('42501')
  })

  it('ileti damgası (request_email_sent_at / published_email_sent_at) dolu manual taslak "bagli" sayılır; defter satırı olmasa da', async () => {
    const a = uid(1, '3')
    const b = uid(2, '3')
    await tohumla([{ id: a, reqSent: true }, { id: b, pubSent: true }])
    const s = await sil(U.yoneticiA, T_A, [a, b])
    expect(s.silinen).toBe(0)
    expect(sebepler(s)).toEqual({ [a]: 'bagli', [b]: 'bagli' })
  })

  it('denetim: hesaba bağlı elle taslakta before.user_id_dolu = true (kimlik değil, yalnız boolean)', async () => {
    const id = uid(1, '2')
    await tohumla([{ id, userId: U.musteriA }])
    expect((await sil(U.yoneticiA, T_A, [id])).silinen_idler).toEqual([id])
    const d = await denetimler(id)
    expect(d[0]?.before).toEqual({ status: 'draft', source: 'manual', user_id_dolu: true })
    expect(JSON.stringify(d[0])).not.toContain(U.musteriA)
  })

  it('sıra: silinen_idler ve silinemeyenler id sırasındadır (tohum ve çağrı sırası ters olsa da)', async () => {
    const x1 = uid(1, '4')
    const x2 = uid(2, '4')
    const x3 = uid(3, '4')
    await tohumla([{ id: x3 }, { id: x2 }, { id: x1 }]) // yığın sırası ters
    // Dizin taraması id sırasında sonuç verip ORDER BY eksikliğini örter: sıralı tarama zorlanır (yığın sırası = ters).
    await c.query('set enable_indexscan = off; set enable_bitmapscan = off; set enable_indexonlyscan = off')
    try {
      const s = await sil(U.yoneticiA, T_A, [x2, x3, x1])
      expect(s.silinen_idler).toEqual([x1, x2, x3])
    } finally {
      await c.query('reset enable_indexscan; reset enable_bitmapscan; reset enable_indexonlyscan')
    }
  })

  it('girdi sınırı HAM eleman sayısına uygulanır: aynı kimlik 101 kez 54000 verir (tekilleştirilmiş sayıya değil)', async () => {
    const id = await taslak()
    const h = await hata(() => sil(U.yoneticiA, T_A, Array.from({ length: 101 }, () => id)))
    expect(h?.kod).toBe('54000')
    expect(await var_(id)).toBe(true)
  })

  it('kilit gücü: eşzamanlı bağlantı bu taslağı gösteren bir revizyon eklerken silme BEKLER ve commit sonrası "bagli" der (FOR NO KEY UPDATE olsaydı FK ihlaliyle çağrı düşerdi)', async () => {
    const hedef = await taslak()
    const cocuk = uid(1, '1')
    await c2.query('begin')
    await c2.query("insert into public.venthub_quotes (id, source, status, tenant_id, contact_name, contact_email, contact_phone, amended_from) values ($1, 'manual', 'draft', $2, 'x', 'x@example.invalid', '0', $3)", [cocuk, T_A, hedef])
    let bitti = false
    const silme = sil(U.yoneticiA, T_A, [hedef]).then((s) => {
      bitti = true
      return s
    })
    await new Promise((r) => setTimeout(r, 700))
    expect(bitti, 'silme eszamanli FK eklemeyi beklemedi').toBe(false)
    await c2.query('commit')
    const s = await silme
    expect(s.silinen).toBe(0)
    expect(sebepler(s)[hedef]).toBe('bagli')
    expect(await var_(hedef)).toBe(true)
  }, 30_000)

  it('durum: requested (müşteri talebi) ve quoted silinmez ("durum_uygun_degil"); numaralı taslak "numarali"; durum numaradan önce raporlanır', async () => {
    const talep = uid(10, 'd')
    const quoted = uid(11, 'd')
    const numarali = uid(12, 'd')
    const hem = uid(13, 'd') // requested + numaralı: durum sebebi önce
    await tohumla([
      { id: talep, status: 'requested' },
      { id: quoted, status: 'quoted', no: 'TK-20261230-0001' },
      { id: numarali, status: 'draft', no: 'TK-20261230-0002' },
      { id: hem, status: 'requested', no: 'TK-20261230-0003' },
    ])
    const s = await sil(U.yoneticiA, T_A, [talep, quoted, numarali, hem])
    expect(s.silinen).toBe(0)
    expect(sebepler(s)).toEqual({ [talep]: 'durum_uygun_degil', [quoted]: 'durum_uygun_degil', [numarali]: 'numarali', [hem]: 'durum_uygun_degil' })
    for (const id of [talep, quoted, numarali, hem]) expect(await var_(id)).toBe(true)
    // Diğer durumlar da silinmez.
    for (const [i, durum] of ['accepted', 'rejected', 'expired', 'cancelled', 'superseded'].entries()) {
      const id = uid(20 + i, 'd')
      await tohumla([{ id, status: durum }])
      expect(sebepler(await sil(U.yoneticiA, T_A, [id]))[id], durum).toBe('durum_uygun_degil')
      expect(await var_(id)).toBe(true)
    }
  })

  it('bağ: dokuz bağ türünün her biri taslağı "bagli" yapar ve silmez (amended_from, root_quote_id, superseded_by, converted_order_id, gelen revizyon/kök/devralan, kabul kanıtı, belirteç, e-posta olayı)', async () => {
    // GELEN bağlar: her biri için AYRI hedef (kendisi hiçbir dışa bağ taşımaz) ve onu gösteren AYRI çocuk; migration'daki üç gelen koşuldan biri silinirse yalnız o hedef silinir.
    const gelen = { amended_from: uid(1, 'e'), root_quote_id: uid(2, 'e'), superseded_by: uid(3, 'e') }
    const bagli: Record<string, string> = {}
    const ekle = (ad: string, t: Omit<Tohum, 'id'>): Tohum => {
      const id = uid(100 + Object.keys(bagli).length, 'e')
      bagli[ad] = id
      return { id, ...t }
    }
    await tohumla([
      { id: gelen.amended_from },
      { id: gelen.root_quote_id },
      { id: gelen.superseded_by },
      ekle('amended_from', { amended: uid(900, 'e') }),
      ekle('root_quote_id', { root: uid(901, 'e') }),
      ekle('superseded_by', { superseded: uid(902, 'e') }),
      ekle('converted_order_id', { order: 'a1660000-0000-4000-8000-000000000001' }),
      ekle('cocuk_amended_from', { amended: gelen.amended_from }),
      ekle('cocuk_root_quote_id', { root: gelen.root_quote_id }),
      ekle('cocuk_superseded_by', { superseded: gelen.superseded_by }),
    ])
    // Kabul kanıtı, belirteç ve e-posta olayı taşıyan taslaklar.
    const kanit = ekle('kabul_kaniti', {})
    const belirtec = ekle('kabul_belirteci', {})
    const eposta = ekle('email_events', {})
    await tohumla([kanit, belirtec, eposta])
    const bel = 'b1660000-0000-4000-8000-000000000001'
    await c.query('set session_replication_role = replica')
    await c.query(`insert into public.teklif_kabul_belirteci (id, tenant_id, quote_id, revision_no, belirtec_ozeti, son_kullanma) values ('${bel}', '${T_A}', '${bagli.kabul_belirteci}', 1, '${HEX}', now() + interval '1 day')`)
    await c.query(
      `insert into public.teklif_kabul_kaniti (tenant_id, quote_id, revision_no, eylem, belirtec_id, istek_ip, kod_ozeti, kod_kanali, gonderilen_adres, kalem_ozeti, toplam_kdv_haric, para_birimi)
       values ('${T_A}', '${bagli.kabul_kaniti}', 1, 'istek', '${bel}', '127.0.0.1', '${HEX}', 'eposta', 'a@example.invalid', '${HEX}', 1, 'TRY')`,
    )
    await c.query(`insert into public.quote_email_events (quote_id, status) values ('${bagli.email_events}', 'sent')`)
    await c.query('set session_replication_role = origin')

    const hedefler = [...Object.values(bagli), ...Object.values(gelen)]
    const s = await sil(U.yoneticiA, T_A, hedefler)
    expect(s.silinen).toBe(0)
    for (const [ad, id] of Object.entries(bagli)) {
      expect(sebepler(s)[id], `${ad} bagi taslagi korumadi`).toBe('bagli')
      expect(await var_(id), `${ad}: teklif silindi`).toBe(true)
    }
    for (const [ad, id] of Object.entries(gelen)) {
      expect(sebepler(s)[id], `gelen ${ad} bagi taslagi korumadi`).toBe('bagli')
      expect(await var_(id), `gelen ${ad}: teklif silindi`).toBe(true)
    }
  })

  it('bağ: kendi kökü olan teklif (root_quote_id = id) bağlı SAYILMAZ; yalnız kendini gösteren bağ silmeyi engellemez', async () => {
    const id = uid(1, 'f')
    await tohumla([{ id, root: id }])
    const s = await sil(U.yoneticiA, T_A, [id])
    expect(s.silinen_idler).toEqual([id])
    expect(await var_(id)).toBe(false)
  })

  it('girdi: NULL, boş ve yalnız-NULL dizi 22023; 101 kimlik 54000; 100 kimlik geçer; yinelenen kimlik teke iner; NULL elemanlar atılır', async () => {
    const id = await taslak()
    expect((await hata(() => sil(U.yoneticiA, T_A, null)))?.kod).toBe('22023')
    expect((await hata(() => sil(U.yoneticiA, T_A, [])))?.kod).toBe('22023')
    expect((await hata(() => sil(U.yoneticiA, T_A, [null, null])))?.kod).toBe('22023')
    const yuzBir = Array.from({ length: 101 }, (_, i) => uid(1000 + i, 'a'))
    const h = await hata(() => sil(U.yoneticiA, T_A, yuzBir))
    expect(h?.kod).toBe('54000')
    expect(await var_(id)).toBe(true)
    const yuz = Array.from({ length: 100 }, (_, i) => uid(2000 + i, 'a'))
    const s100 = await sil(U.yoneticiA, T_A, yuz)
    expect(s100).toMatchObject({ silinen: 0, silinemeyen: 100 })
    // Yinelenen kimlik: tek silme, tek denetim satırı, sonuçta tek kayıt.
    const once = await toplamDenetim()
    const s = await sil(U.yoneticiA, T_A, [id, null, id, id])
    expect(s).toEqual({ silinen: 1, silinemeyen: 0, silinen_idler: [id], silinemeyenler: [] })
    expect(await toplamDenetim()).toBe(once + 1)
    // Olmayan kimlik yinelenirse sonuçta TEK "bulunamadi" kaydı olur (temizlik bulunamayan kolunda da çalışır).
    const yok = uid(3000, 'a')
    const sy = await sil(U.yoneticiA, T_A, [yok, yok, null, yok])
    expect(sy).toEqual({ silinen: 0, silinemeyen: 1, silinen_idler: [], silinemeyenler: [{ id: yok, sebep: 'bulunamadi' }] })
    // Silinmiş kimliği yeniden göndermek hata değil, "bulunamadi".
    expect(sebepler(await sil(U.yoneticiA, T_A, [id]))[id]).toBe('bulunamadi')
  })

  it('karma küme: kısmi sonuç; silinen ve silinemeyen sayıları, id sırası, denetim sayısı = silinen sayısı', async () => {
    const s1 = await taslak()
    const s2 = await taslak()
    const n1 = uid(1, '9')
    const r1 = uid(2, '9')
    const b1 = uid(3, '9')
    const yok = uid(4, '9')
    await tohumla([{ id: n1, no: 'TK-20261230-0100' }, { id: r1, status: 'requested' }, { id: b1, amended: n1 }])
    const once = await toplamDenetim()
    const s = await sil(U.yoneticiA, T_A, [yok, b1, r1, n1, s2, s1])
    expect(s.silinen).toBe(2)
    expect(s.silinemeyen).toBe(4)
    expect(s.silinen_idler).toEqual([s1, s2].sort())
    // n1 hem numaralı hem içe bağlı (b1 onu gösterir): sebep önceliği numarali; b1 dışa bağlı (amended_from).
    expect(sebepler(s)).toEqual({ [n1]: 'numarali', [r1]: 'durum_uygun_degil', [b1]: 'bagli', [yok]: 'bulunamadi' })
    expect(await toplamDenetim()).toBe(once + 2)
    expect(await var_(s1)).toBe(false)
    expect(await var_(s2)).toBe(false)
    for (const id of [n1, r1, b1]) expect(await var_(id)).toBe(true)
  })

  it('denetim AYNI işlemde: işlem geri alınırsa ne silme ne denetim satırı kalır', async () => {
    const id = await taslak()
    const once = await toplamDenetim()
    const s = await sil(U.yoneticiA, T_A, [id], false)
    expect(s.silinen).toBe(1)
    expect(await var_(id)).toBe(true)
    expect(await toplamDenetim()).toBe(once)
    // İşlem içinde ikinci bir hata (silmeden sonra) tümünü geri alır.
    const h = await hata(() =>
      olarak(U.yoneticiA, T_A, async () => {
        await c.query('select public.quote_toplu_sil($1::uuid[])', [[id]])
        await c.query('select 1/0')
      }, true),
    )
    expect(h?.kod).toBe('22012')
    expect(await var_(id)).toBe(true)
    expect(await toplamDenetim()).toBe(once)
  })

  it('yarış: başka bağlantı teklifi kilitleyip numara verirken silme kilidi BEKLER ve yayımlanan teklifi SİLMEZ ("numarali")', async () => {
    const id = await taslak()
    await c2.query('begin')
    await c2.query('select id from public.venthub_quotes where id = $1 for update', [id])
    let bitti = false
    const silme = sil(U.yoneticiA, T_A, [id]).then((s) => {
      bitti = true
      return s
    })
    await new Promise((r) => setTimeout(r, 700))
    expect(bitti, 'silme kilidi beklemedi: yaris korumasi yok').toBe(false)
    await c2.query("update public.venthub_quotes set quote_no = 'TK-20261230-9999' where id = $1", [id])
    await c2.query('commit')
    const s = await silme
    expect(s.silinen).toBe(0)
    expect(sebepler(s)[id]).toBe('numarali')
    expect(await var_(id)).toBe(true)
  }, 30_000)

  it('migration ikinci kez hatasız uygulanır (idempotent); işlev yine çalışır', async () => {
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    const id = await taslak()
    expect((await sil(U.yoneticiA, T_A, [id])).silinen).toBe(1)
  })

  it('geri alma: source = manual satır VARSA DURUR (P0001), işlev ve kısıt yerinde kalır', async () => {
    expect((await c.query<{ n: number }>("select count(*)::int as n from public.venthub_quotes where source = 'manual'")).rows[0]?.n).toBeGreaterThan(0)
    const h = await hata(() => c.query(lf(YOL.geri)))
    expect(h?.kod).toBe('P0001')
    expect(h?.mesaj).toContain("source = 'manual'")
    await c.query('rollback').catch(() => undefined)
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await c.query<{ f: string | null }>("select to_regprocedure('public.quote_toplu_sil(uuid[])')::text as f")).rows[0]?.f).not.toBeNull()
    expect(await hata(() => hamEkle('d1660000-0000-4000-8000-0000000d0001', 'manual'))).toBeNull()
    await c.query("delete from public.venthub_quotes where id = 'd1660000-0000-4000-8000-0000000d0001'")
  })

  it('geri alma: işlev düşer, kısıt eski kümeye (pdp, cart, project) döner; ikinci koşum hatasız; migration yeniden uygulanır ve silme yine çalışır', async () => {
    // manual satırlar bilerek kaynağı düzeltilerek (pdp) geri alma önkoşulu sağlanır; satır sayısı değişmez.
    await c.query("update public.venthub_quotes set source = 'pdp' where source = 'manual'")
    const teklifOnce = (await c.query<{ n: number }>('select count(*)::int as n from public.venthub_quotes')).rows[0]
    const denetimOnce = await toplamDenetim()
    await c.query(lf(YOL.geri))
    await c.query('reset statement_timeout; reset lock_timeout')
    const eskiKisit = await hata(() => hamEkle('d1660000-0000-4000-8000-0000000d0002', 'manual'))
    expect(eskiKisit?.kod, 'geri alma kisiti eski kumeye dondurmedi').toBe('23514')
    const politika = async (): Promise<string> => (await c.query<{ w: string }>("select with_check as w from pg_policies where tablename = 'venthub_quotes' and policyname = 'quotes_insert'")).rows[0]?.w ?? ''
    expect(await politika(), 'geri alma quotes_insert politikasini eski hale dondurmedi').not.toContain("'project'")
    expect((await c.query<{ f: string | null }>("select to_regprocedure('public.quote_toplu_sil(uuid[])')::text as f")).rows[0]).toEqual({ f: null })
    expect((await c.query<{ n: number }>('select count(*)::int as n from public.venthub_quotes')).rows[0]).toEqual(teklifOnce)
    expect(await toplamDenetim()).toBe(denetimOnce)
    await c.query(lf(YOL.geri))
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(await politika(), 'migration politikayi yeniden kurmadi').toContain("'project'")
    const id = await taslak()
    expect((await sil(U.yoneticiA, T_A, [id])).silinen).toBe(1)
  })
})
