// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-IADE-NO-PG-1 · ALT-458: `20261225190000_iade_numarasi.sql` DAVRANIŞI gerçek Postgres'te.
 *
 * Migration, en güncel şema tabanı üstüne (önceden TOHUMLANMIŞ iadelerle) OLDUĞU GİBİ uygulanır ve `scripts/db/alt458-golge-sinama.sql`
 * betiği (32 sınama) koşar: geriye dönük numaralama oluşturulma sırasıyla ve kiracı başına; backfill `updated_at`'i bozmaz; yeni iade sıradaki numarayı alır ve
 * istemcinin gönderdiği değer ezilir; müşteri (sayaç tablosuna erişimi olmadan) numara basabilir; numara değişmez; geri alınan iadenin numarası atlanmaz;
 * 99999 taşmada adıyla durur; UNIQUE ve CHECK tek başına tutar; yönetici okuma işlevleri numarayı kiracı kapısıyla döner; yetki ve yapı.
 * Ayrıca: migration ikinci kez hatasız uygulanır; geri alma betiği önceki durumu BİREBİR döndürür ve migration yeniden uygulanınca numaralar AYNI çıkar.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Geçici veritabanı açar ve siler; adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR
 * (CI: `.github/workflows/siparis-tetik-pg.yml`, `VENTHUB_TEST_PG_ZORUNLU=1`). Geçici veritabanı adı `golge` içerir (sınama betiği bunu arar).
 * ⚠SINIRLAR: Supabase taklidi (auth.uid() ve auth.role() `request.jwt.claims` okur; PostgREST ve jeton kancası yok); tablo sahibi süper kullanıcı
 * (FORCE RLS ölçülemez); tabandan eklenti ve yayın ifadeleri çıkarılır (pg_cron, pg_net, pgroonga, hypopg, index_advisor, supabase_vault, realtime yayını).
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-26_public_schema.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261225190000_iade_numarasi.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261225190000_iade_numarasi.geri-al.sql'),
  sinama: path.join(KOK, 'scripts/db/alt458-golge-sinama.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

/** Tabandaki, çıplak Postgres'te bulunmayan eklenti ve yayın ifadeleri; sayıları sabittir (taban değişirse test AÇIKÇA düşer). */
const ATLANAN = [
  { ad: 'eklenti', desen: /^CREATE EXTENSION IF NOT EXISTS "(?:pg_cron|pg_net|pgroonga|hypopg|index_advisor|supabase_vault)"[^\n;]*;$/gm, sayi: 6 },
  { ad: 'pgroonga indeksi', desen: /^CREATE INDEX [^\n]* USING "pgroonga"[^\n]*;$/gm, sayi: 2 },
  { ad: 'yayin', desen: /^ALTER PUBLICATION "supabase_realtime"[^\n]*;$/gm, sayi: 3 },
]

/** Taban Postgres 17 dökümüdür; MAINTAIN yetkisi 16'da yoktur (`rol-yazma-pg.test.ts` ile aynı kural). */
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

/** Claim okuyan auth taklidi: önsözün NULL saplamaları yalnız bu gölge veritabanında değişir. */
const AUTH_TAKLIDI = `
create or replace function auth.uid() returns uuid language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub', '')::uuid
$f$;
create or replace function auth.role() returns text language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role', '')
$f$;
-- Gerçek Supabase'te istemci rolleri auth şemasını ve bu iki işlevi kullanabilir (RLS politikaları auth.uid() çağırır).
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid(), auth.role() to anon, authenticated;
`

/** Migration ÖNCESİ tohum (kolon yok): A kiracısı üç iade (oluşturulma sırası a2 < a3 < a1), B kiracısı bir iade; updated_at sabit. */
const TOHUM = `
set session_replication_role = replica;
insert into public.tenants (id, name) values
  ('e4580000-0000-4000-8000-0000000000a1', 'sinama-iade-a'), ('e4580000-0000-4000-8000-0000000000b1', 'sinama-iade-b') on conflict do nothing;
insert into auth.users (id) values
  ('c4580000-0000-4000-8000-000000000001'), ('c4580000-0000-4000-8000-000000000002'),
  ('c4580000-0000-4000-8000-000000000003'), ('c4580000-0000-4000-8000-000000000004') on conflict do nothing;
insert into public.user_profiles (id, tenant_id, role) values
  ('c4580000-0000-4000-8000-000000000001', 'e4580000-0000-4000-8000-0000000000a1', 'user'),
  ('c4580000-0000-4000-8000-000000000002', 'e4580000-0000-4000-8000-0000000000a1', 'admin'),
  ('c4580000-0000-4000-8000-000000000003', 'e4580000-0000-4000-8000-0000000000b1', 'user'),
  ('c4580000-0000-4000-8000-000000000004', 'e4580000-0000-4000-8000-0000000000b1', 'admin');
insert into public.venthub_orders (id, order_number, user_id, shipping_address, billing_address, tenant_id) values
  ('b4580000-0000-4000-8000-0000000000a1', 'VH-SINAMA-A', 'c4580000-0000-4000-8000-000000000001', '{}', '{}', 'e4580000-0000-4000-8000-0000000000a1'),
  ('b4580000-0000-4000-8000-0000000000b1', 'VH-SINAMA-B', 'c4580000-0000-4000-8000-000000000003', '{}', '{}', 'e4580000-0000-4000-8000-0000000000b1');
insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id, created_at, requested_at, updated_at) values
  ('d4580000-0000-4000-8000-00000000a001', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'tohum',
   'e4580000-0000-4000-8000-0000000000a1', '2026-01-03 09:00+00', '2026-01-03 09:00+00', '2026-02-01 10:00+00'),
  ('d4580000-0000-4000-8000-00000000a002', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'tohum',
   'e4580000-0000-4000-8000-0000000000a1', '2026-01-01 09:00+00', '2026-01-01 09:00+00', '2026-02-01 10:00+00'),
  ('d4580000-0000-4000-8000-00000000a003', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'tohum',
   'e4580000-0000-4000-8000-0000000000a1', '2026-01-02 09:00+00', '2026-01-02 09:00+00', '2026-02-01 10:00+00'),
  ('d4580000-0000-4000-8000-00000000b001', 'c4580000-0000-4000-8000-000000000003', 'b4580000-0000-4000-8000-0000000000b1', 'requested', 'tohum',
   'e4580000-0000-4000-8000-0000000000b1', '2026-01-05 09:00+00', '2026-01-05 09:00+00', '2026-02-01 10:00+00');
set session_replication_role = origin;
`

/** psql meta komutlarını (\set ...) ayıklar; kalan betik tek sorgu olarak pg istemcisiyle koşar. */
function sinamaSql(): string {
  return lf(YOL.sinama)
    .split('\n')
    .filter((s) => !s.startsWith('\\'))
    .join('\n')
}

/** Geri alma karşılaştırması: iki işlevin gövdesi, tablo kolonları, tetikler, kolon yetkileri, sayaç tablosu. */
const PARMAK_IZI_SQL = `
select 'islev:' || p.proname as anahtar, md5(pg_get_functiondef(p.oid)) as deger
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('admin_iade_listesi', 'admin_iade_detay', 'iade_no_damgala')
union all
select 'kolonlar:venthub_returns', string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || a.attnotnull, ',' order by a.attnum)
  from pg_attribute a where a.attrelid = 'public.venthub_returns'::regclass and a.attnum > 0 and not a.attisdropped
union all
select 'tetikler:venthub_returns', string_agg(t.tgname, ',' order by t.tgname)
  from pg_trigger t where t.tgrelid = 'public.venthub_returns'::regclass and not t.tgisinternal
union all
select 'kisitlar:venthub_returns', string_agg(c.conname, ',' order by c.conname)
  from pg_constraint c where c.conrelid = 'public.venthub_returns'::regclass
union all
select 'kolon-yetkisi:venthub_returns', coalesce(string_agg(g.grantee || '/' || g.column_name || '/' || g.privilege_type, ',' order by g.grantee, g.column_name, g.privilege_type), '')
  from information_schema.column_privileges g where g.table_schema = 'public' and g.table_name = 'venthub_returns' and g.grantee in ('anon', 'authenticated')
union all
select 'sayac-tablosu', coalesce(to_regclass('public.iade_numara_sayaclari')::text, 'yok')
order by 1`

describe('INV-IADE-NO-PG-1 · koşum koşulu', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — iade numarasi davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var; tabandan çıkarılan ifade sayıları sabit; sınama betiği yalnız gölge veritabanında koşar', () => {
    for (const yol of Object.values(YOL)) expect(fs.existsSync(yol), `${yol} yok`).toBe(true)
    const { atlanan } = tabanSql()
    for (const a of ATLANAN) expect(atlanan[a.ad], `tabandan cikarilan '${a.ad}' ifade sayisi degisti`).toBe(a.sayi)
    expect(lf(YOL.sinama)).toContain("current_database() not like '%golge%'")
    expect(sinamaSql()).not.toMatch(/^\\/m)
  })
})

describe.skipIf(!URL_)("INV-IADE-NO-PG-1 · iade numarası gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const AD = `vh_golge_iade_no_${Date.now().toString(36)}_${process.pid}`

  function urlDb(ad: string): string {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  type Sonuc = { ad: string; sonuc: string }
  async function sinamaKos(): Promise<Sonuc[]> {
    type SonucKumesi = { fields?: Array<{ name: string }>; rows?: unknown[] }
    const r: SonucKumesi | SonucKumesi[] = await c.query(sinamaSql())
    const sonuclar: SonucKumesi[] = Array.isArray(r) ? r : [r]
    const tablo = sonuclar.find(
      (x: SonucKumesi) => x.fields?.some((f: { name: string }) => f.name === 'ad') && x.fields?.some((f: { name: string }) => f.name === 'sonuc'),
    )
    return (tablo?.rows ?? []) as Sonuc[]
  }

  async function parmakIzi(): Promise<Record<string, string>> {
    const r = await c.query<{ anahtar: string; deger: string }>(PARMAK_IZI_SQL)
    return Object.fromEntries(r.rows.map((s) => [s.anahtar, s.deger]))
  }

  async function numaralar(): Promise<Record<string, string>> {
    const r = await c.query<{ id: string; iade_no: string }>('select id, iade_no from public.venthub_returns order by id')
    return Object.fromEntries(r.rows.map((s) => [s.id, s.iade_no]))
  }

  let oncesi: Record<string, string> = {}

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
    oncesi = await parmakIzi()
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
  }, 240_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    await yonetim?.query(`drop database if exists "${AD}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  it('geçici veritabanı adı "golge" içerir (sınama betiğinin kendi denetimi)', () => {
    expect(AD).toContain('golge')
  })

  it('sınama betiği: 32 sınamanın hepsi PASS (B, I, U, K, S, O, C, R, G grupları)', async () => {
    const satirlar = await sinamaKos()
    expect(satirlar.filter((s) => s.sonuc !== 'PASS'), 'basarisiz sinamalar').toEqual([])
    expect(satirlar).toHaveLength(32)
    expect([...new Set(satirlar.map((s) => s.ad.charAt(0)))].sort()).toEqual(["B", "C", "G", "I", "K", "O", "R", "S", "U"])
  }, 120_000)

  it('migration önceki durumu DEĞİŞTİRİR: iki işlev, kolonlar, tetikler, kısıtlar, kolon yetkisi, sayaç tablosu', async () => {
    const sonrasi = await parmakIzi()
    for (const anahtar of [
      'islev:admin_iade_listesi', 'islev:admin_iade_detay', 'kolonlar:venthub_returns', 'tetikler:venthub_returns', 'kisitlar:venthub_returns',
      'kolon-yetkisi:venthub_returns', 'sayac-tablosu',
    ]) {
      expect(sonrasi[anahtar], `${anahtar} migration ile degismeli`).not.toBe(oncesi[anahtar])
    }
    expect(sonrasi['islev:iade_no_damgala']).toBeDefined()
    expect(oncesi['islev:iade_no_damgala']).toBeUndefined()
  })

  it('migration ikinci kez hatasız uygulanır (idempotent): numaralar ve parmak izi AYNI, sınama yine yeşildir', async () => {
    const once = await parmakIzi()
    const numaraOnce = await numaralar()
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(await parmakIzi()).toEqual(once)
    expect(await numaralar()).toEqual(numaraOnce)
    const satirlar = await sinamaKos()
    expect(satirlar.filter((s) => s.sonuc !== 'PASS')).toEqual([])
    expect(satirlar).toHaveLength(32)
  }, 120_000)

  it('geri alma: önceki durum BİREBİR döner; migration yeniden uygulanınca numaralar AYNI çıkar ve sınama yeşildir', async () => {
    const numaraOnce = await numaralar()
    const sertlesmis = await parmakIzi()
    await c.query(lf(YOL.geri))
    await c.query('reset statement_timeout; reset lock_timeout')
    const geriAlinmis = await parmakIzi()
    // iade_no_damgala geri almada düşer: anahtar `oncesi`nde hiç yoktu, geri alınmışta da olmamalı.
    const fark = Object.keys({ ...oncesi, ...geriAlinmis }).filter((k) => oncesi[k] !== geriAlinmis[k])
    expect(fark, 'geri alma sonrasi onceki durumdan ayrilan nesneler').toEqual([])

    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(await parmakIzi()).toEqual(sertlesmis)
    expect(await numaralar()).toEqual(numaraOnce)
    const satirlar = await sinamaKos()
    expect(satirlar.filter((s) => s.sonuc !== 'PASS')).toEqual([])
    expect(satirlar).toHaveLength(32)
  }, 120_000)
})
