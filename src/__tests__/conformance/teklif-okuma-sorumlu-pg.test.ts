// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-TEKLIF-OKUMA-SORUMLU-PG-1 · STS-130 PR-C: `20261231100000_teklif_okuma_sorumlu.sql` DAVRANIŞI gerçek Postgres'te.
 *
 * Zincir (gerçek sırayla, OLDUĞU GİBİ): önsöz, şema tabanı, STS-154 (sorumlu tablosu), STS-166 (source 'manual'), STS-130 PR-B (elle taslak işlevi), bu migration.
 * Oturum taklidi: `authenticated` rolü + `request.jwt.claims`. Ölçülenler (satır düzeyi görünürlük, rol başına):
 *   - satış rolü elle açtığı taslağı ve kalemlerini OKUR; aynı kiracıdaki başka satış rolü, başkasının sorumlu olduğu teklifi OKUMAZ (prototip: satışçı yalnız kendi teklifini görür);
 *   - yönetici (mevcut kol) kiracının tüm tekliflerini okur; müşteri başkasının teklifini, başka kiracı hiçbirini, oturumsuz/anon hiçbirini okumaz;
 *   - teklif alanında 'gör' yetkisi OLMAYAN rol (depo), sorumlu yazılmış olsa bile OKUMAZ; paketsiz kiracı okumaz; sahte jeton kiracısı etkisiz;
 *   - sorumluluk el değiştirince (quote_sorumlu_ata) eski sorumlu kaybeder, yeni sorumlu kazanır;
 *   - elle açılan taslak açanı sorumlu yazar (atayan = açan), denetim satırında 'sorumlu_yazildi'; açma işlevinin bozuk girdide yarım satır bırakmadığı korunur;
 *   - yetki işlevi satır başına değil bir kez değerlendirilir (plan: InitPlan);
 *   - migration ikinci kez hatasız uygulanır; geri alma politikaları düşürür ve açanı sorumlu yazmayan eski işlev gövdesine döner.
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı); adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR (`VENTHUB_TEST_PG_ZORUNLU=1`).
 * ⚠SINIRLAR: Supabase taklidi (PostgREST ve jeton kancası yok); gerçek Vault/pg_net yok; tablo sahibi süper kullanıcı (FORCE RLS ölçülemez).
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-27_public_schema.sql'),
  sorumlu: path.join(KOK, 'supabase/migrations/20261229124600_teklif_sorumlu.sql'),
  topluSil: path.join(KOK, 'supabase/migrations/20261230150000_teklif_toplu_sil.sql'),
  manuel: path.join(KOK, 'supabase/migrations/20261230160000_teklif_manual_taslak.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261231100000_teklif_okuma_sorumlu.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261231100000_teklif_okuma_sorumlu.geri-al.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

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

/** pg_net ve Vault taklidi (PR-B zinciri için gerekli; bu testte ağ çağrısı ölçülmez). */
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

const T_A = 'e1310000-0000-4000-8000-0000000000a1'
const T_B = 'e1310000-0000-4000-8000-0000000000b1'
const T_C = 'e1310000-0000-4000-8000-0000000000c1' // satis paketi YOK
const U = {
  yoneticiA: 'c1310000-0000-4000-8000-00000000a001',
  satisA: 'c1310000-0000-4000-8000-00000000a003',
  satisA2: 'c1310000-0000-4000-8000-00000000a004',
  depoA: 'c1310000-0000-4000-8000-00000000a005',
  musteriA: 'c1310000-0000-4000-8000-00000000a006',
  yoneticiB: 'c1310000-0000-4000-8000-00000000b001',
  satisB: 'c1310000-0000-4000-8000-00000000b003',
  satisC: 'c1310000-0000-4000-8000-0000000000c3', // paketsiz kiracı
}
const P_A1 = 'a1310000-0000-4000-8000-000000000001'
const P_B1 = 'a1310000-0000-4000-8000-0000000000b1'

const TOHUM = `
set session_replication_role = replica;
insert into public.tenants (id, name) values ('d3b07384-d113-495f-a558-8c38634e0000', 'varsayilan'), ('${T_A}', 'okuma-a'), ('${T_B}', 'okuma-b'), ('${T_C}', 'okuma-c') on conflict do nothing;
insert into auth.users (id) values ${Object.values(U).map((u) => `('${u}')`).join(', ')} on conflict do nothing;
insert into public.user_profiles (id, tenant_id, role, full_name) values
  ('${U.yoneticiA}', '${T_A}', 'admin', 'Yonetici A'), ('${U.satisA}', '${T_A}', 'sales', 'Satis A'), ('${U.satisA2}', '${T_A}', 'sales', 'Satis A2'),
  ('${U.depoA}', '${T_A}', 'warehouse', 'Depo A'), ('${U.musteriA}', '${T_A}', 'user', 'Musteri A'),
  ('${U.yoneticiB}', '${T_B}', 'admin', 'Yonetici B'), ('${U.satisB}', '${T_B}', 'sales', 'Satis B'), ('${U.satisC}', '${T_C}', 'sales', 'Satis C');
insert into public.tenant_modules (tenant_id, modul) values ('${T_A}', 'satis'), ('${T_B}', 'satis');
insert into public.tenant_roles (tenant_id, kod, ad, sistem, moduller, eylemler)
select t.id, r.kod, r.kod, true, r.moduller, r.eylemler
  from (values ('${T_A}'::uuid), ('${T_B}'::uuid), ('${T_C}'::uuid)) as t(id)
 cross join (values
  ('admin', array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[], array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']::text[]),
  ('warehouse', array['stok']::text[], array['gor', 'ekle', 'degistir', 'ayar']::text[]),
  ('sales', array['satis', 'cari', 'servis']::text[], array['gor', 'ekle', 'degistir']::text[]),
  ('user', '{}'::text[], '{}'::text[])
 ) as r(kod, moduller, eylemler);
insert into public.products (id, name, brand, sku, tenant_id) values ('${P_A1}', 'Gercek Urun Adi A1', 'Marka', 'SKU-A1', '${T_A}'), ('${P_B1}', 'Gercek Urun Adi B1', 'Marka', 'SKU-B1', '${T_B}');
set session_replication_role = origin;
`

const claims = (sub: string, tenant: string): string => JSON.stringify({ sub, role: 'authenticated', app_metadata: { tenant_id: tenant } })
const BASLIK = { contact_name: 'Ayse Musteri', contact_email: 'ayse@example.invalid', contact_phone: '0532 000 00 00' }
const KALEM = { product_id: P_A1, qty: 2, unit_price: 100, tax_rate: 20 }

describe('INV-TEKLIF-OKUMA-SORUMLU-PG-1 · koşum koşulu', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — okuma politikasi davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var; tabandan çıkarılan ifade sayıları sabit; migration damgası PR-B damgasından büyük', () => {
    for (const yol of Object.values(YOL)) expect(fs.existsSync(yol), `${yol} yok`).toBe(true)
    const { atlanan } = tabanSql()
    for (const a of ATLANAN) expect(atlanan[a.ad], `tabandan cikarilan '${a.ad}' ifade sayisi degisti`).toBe(a.sayi)
    expect(path.basename(YOL.mig).slice(0, 14) > '20261230160000').toBe(true)
  })
})

describe.skipIf(!URL_)("INV-TEKLIF-OKUMA-SORUMLU-PG-1 · okuma politikası gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const AD = `vh_golge_teklif_okuma_sorumlu_${Date.now().toString(36)}_${process.pid}`

  const urlDb = (ad: string): string => {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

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

  const ac = (sub: string, tenant: string): Promise<string> =>
    olarak(sub, tenant, async () => (await c.query<{ id: string }>('select public.quote_manual_taslak_olustur($1::jsonb, $2::jsonb) as id', [JSON.stringify(BASLIK), JSON.stringify([{ ...KALEM, product_id: tenant === T_B ? P_B1 : P_A1 }])])).rows[0]?.id as string, true)
  const gorulen = (sub: string, tenant: string): Promise<string[]> =>
    olarak(sub, tenant, async () => (await c.query<{ id: string }>('select id from public.venthub_quotes order by id')).rows.map((r) => r.id))
  const gorulenKalem = (sub: string, tenant: string): Promise<number> =>
    olarak(sub, tenant, async () => (await c.query<{ n: number }>('select count(*)::int as n from public.venthub_quote_items')).rows[0]?.n ?? -1)

  let teklifA: string // satisA açtı
  let teklifA2: string // satisA2 açtı
  let teklifMusteri: string // müşteri teklifi (user_id = musteriA, sorumlusu yok)
  let teklifB: string // B kiracısı, satisB açtı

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
    await c.query(lf(YOL.manuel))
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')

    teklifA = await ac(U.satisA, T_A)
    teklifA2 = await ac(U.satisA2, T_A)
    teklifB = await ac(U.satisB, T_B)
    teklifMusteri = (
      await c.query<{ id: string }>(
        "insert into public.venthub_quotes (source, status, tenant_id, contact_name, contact_email, contact_phone, user_id) values ('pdp', 'requested', $1, 'Musteri', 'm@example.invalid', '0', $2) returning id",
        [T_A, U.musteriA],
      )
    ).rows[0]?.id as string
    await c.query("insert into public.venthub_quote_items (quote_id, tenant_id, product_id, product_name, qty, line_no) values ($1, $2, $3, 'x', 1, 1)", [teklifMusteri, T_A, P_A1])
  }, 240_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    await yonetim?.query(`drop database if exists "${AD}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  it('geçici veritabanı adı "golge" içerir', () => {
    expect(AD).toContain('golge')
  })

  it('elle açılan taslak açanı sorumlu yazar (atayan = açan, kiracı canlı profilden) ve denetim satırı sorumlu_yazildi taşır', async () => {
    const a = await c.query<{ user_id: string; atayan: string; tenant_id: string }>('select user_id, atayan, tenant_id from public.venthub_quote_assignments where quote_id = $1', [teklifA])
    expect(a.rows).toEqual([{ user_id: U.satisA, atayan: U.satisA, tenant_id: T_A }])
    const d = await c.query<{ after: { sorumlu_yazildi?: boolean } }>("select after from public.admin_audit_log where row_pk = $1 and action = 'quote_manual_create'", [teklifA])
    expect(d.rows[0]?.after.sorumlu_yazildi).toBe(true)
  })

  it('satış rolü KENDİ taslağını ve kalemlerini okur; aynı kiracıdaki başka satış rolünün teklifini ve müşteri teklifini OKUMAZ', async () => {
    expect(await gorulen(U.satisA, T_A)).toEqual([teklifA])
    expect(await gorulen(U.satisA2, T_A)).toEqual([teklifA2])
    expect(await gorulenKalem(U.satisA, T_A)).toBe(1)
  })

  it('yönetici kiracının tüm tekliflerini okur (mevcut kol bozulmadı); başka kiracının hiçbirini okumaz', async () => {
    expect((await gorulen(U.yoneticiA, T_A)).sort()).toEqual([teklifA, teklifA2, teklifMusteri].sort())
    expect(await gorulen(U.yoneticiB, T_B)).toEqual([teklifB])
  })

  it('müşteri yalnız kendi teklifini okur (başkasının taslağını okumaz)', async () => {
    expect(await gorulen(U.musteriA, T_A)).toEqual([teklifMusteri])
  })

  it('teklif alanında gör yetkisi OLMAYAN rol (depo), kendisine sorumlu yazılmış olsa bile okumaz', async () => {
    await c.query('insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id, atayan) values ($1, $2, $3, $3) on conflict (quote_id) do update set user_id = excluded.user_id', [teklifMusteri, T_A, U.depoA])
    expect(await gorulen(U.depoA, T_A)).toEqual([])
    await c.query('delete from public.venthub_quote_assignments where quote_id = $1', [teklifMusteri])
  })

  it('paketsiz kiracıdaki satış, sahte jeton kiracısı ve anon okuyamaz', async () => {
    await c.query('insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id, atayan) values ($1, $2, $3, $3) on conflict (quote_id) do update set user_id = excluded.user_id', [teklifA2, T_A, U.satisC])
    expect(await gorulen(U.satisC, T_C)).toEqual([])
    // jeton kiracısı B, profil kiracısı A: iki kiracı koşulu ayrışınca kapı kapanır.
    expect(await gorulen(U.satisA, T_B)).toEqual([])
    await c.query('update public.venthub_quote_assignments set user_id = $2 where quote_id = $1', [teklifA2, U.satisA2])
    await c.query('begin')
    try {
      await c.query('set local role anon')
      await expect(c.query('select id from public.venthub_quotes')).rejects.toMatchObject({ code: '42501' })
    } finally {
      await c.query('rollback')
    }
  })

  it('sorumluluk el değiştirince eski sorumlu kaybeder, yeni sorumlu kazanır (quote_sorumlu_ata)', async () => {
    await olarak(U.yoneticiA, T_A, async () => { await c.query('select public.quote_sorumlu_ata($1::uuid, $2::uuid)', [teklifA, U.satisA2]) }, true)
    expect(await gorulen(U.satisA, T_A)).toEqual([])
    expect((await gorulen(U.satisA2, T_A)).sort()).toEqual([teklifA, teklifA2].sort())
  })

  const ata = (sub: string, teklif: string, hedef: string | null): Promise<void> =>
    olarak(sub, T_A, async () => { await c.query('select public.quote_sorumlu_ata($1::uuid, $2::uuid)', [teklif, hedef]) }, true)
  const hataKodu = async (f: () => Promise<unknown>): Promise<string | null> => {
    try {
      await f()
      return null
    } catch (e) {
      return (e as { code?: string }).code ?? 'bilinmiyor'
    }
  }

  it('B1: satış rolü başkasının (ya da sahipsiz) teklifini atama işleviyle KENDİNE alamaz (42501); okuma da açılmaz', async () => {
    // durum: teklifA ve teklifA2 sorumlusu satisA2; teklifMusteri sahipsiz.
    expect(await hataKodu(() => ata(U.satisA, teklifA, U.satisA))).toBe('42501')
    expect(await hataKodu(() => ata(U.satisA, teklifA2, U.satisA))).toBe('42501')
    expect(await hataKodu(() => ata(U.satisA, teklifMusteri, U.satisA))).toBe('42501')
    // başkasının teklifini üçüncü kişiye atamak ya da sorumluyu kaldırmak da aynı sınıra takılır
    expect(await hataKodu(() => ata(U.satisA, teklifA2, null))).toBe('42501')
    expect(await gorulen(U.satisA, T_A)).toEqual([])
  })

  it('mevcut sorumlu teklifini devredebilir; devredilen okur, devreden kaybeder; yönetici sahipsiz teklife atar', async () => {
    await ata(U.satisA2, teklifA, U.satisA)
    expect(await gorulen(U.satisA, T_A)).toEqual([teklifA])
    expect(await gorulen(U.satisA2, T_A)).toEqual([teklifA2])
    await ata(U.yoneticiA, teklifA, U.satisA2)
    await ata(U.yoneticiA, teklifMusteri, U.satisA)
    expect(await gorulen(U.satisA, T_A)).toEqual([teklifMusteri])
    await ata(U.yoneticiA, teklifMusteri, null)
  })

  it('yetki işlevi satır başına değil bir kez değerlendirilir (plan InitPlan; işlev çağrısı SubPlan içinde satır başına YOK)', async () => {
    const plan = await olarak(U.satisA2, T_A, async () => (await c.query<{ 'QUERY PLAN': string }>('explain select id from public.venthub_quotes')).rows.map((r) => r['QUERY PLAN']).join('\n'))
    expect(plan).toMatch(/InitPlan/)
    expect(plan).not.toMatch(/Seq Scan[^\n]*\n[^\n]*Filter:[^\n]*erp_yetki_alan_k\(/)
  })

  it('migration ikinci kez hatasız uygulanır; geri alma politikaları düşürür ve işlevi açanı sorumlu yazmayan eski gövdeye döndürür', async () => {
    await c.query(lf(YOL.mig))
    const p = async (): Promise<string[]> => (await c.query<{ policyname: string }>("select policyname from pg_policies where schemaname = 'public' and policyname like '%_select_sorumlu' order by 1")).rows.map((r) => r.policyname)
    expect(await p()).toEqual(['quote_items_select_sorumlu', 'quotes_select_sorumlu'])
    await c.query(lf(YOL.geri))
    expect(await p()).toEqual([])
    const govde = (await c.query<{ d: string }>("select pg_get_functiondef('public.quote_manual_taslak_olustur(jsonb,jsonb)'::regprocedure) as d")).rows[0]?.d ?? ''
    expect(govde).not.toContain('venthub_quote_assignments')
    expect(await gorulen(U.satisA2, T_A)).toEqual([])
    // geri alınan atama işlevi STS-154 davranışına döner: satış rolü sahipsiz teklife sorumlu atayabilir.
    await ata(U.satisA, teklifMusteri, U.satisA)
    await ata(U.yoneticiA, teklifMusteri, null)
    await c.query(lf(YOL.mig))
    expect(await p()).toEqual(['quote_items_select_sorumlu', 'quotes_select_sorumlu'])
  })
})
