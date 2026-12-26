// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-GUVENLIK-M2-PG-1 · ALT-469 (M2) satınalma kiracı denetiminin DAVRANIŞI gerçek Postgres'te koşar.
 *
 * ⭐NİÇİN VAR: `guvenlik-m2-migration.test.ts` migration METNİNİ okur. Kolon grant'i, politika alt sorguları, DEFAULT'lar ve
 * SECURITY DEFINER işlevin birlikte çalıştığını yalnız bir veritabanı söyler. Bu dosya migration'ı taban üstüne OLDUĞU GİBİ
 * uygular ve `authenticated` rolü ile jeton claim'iyle (taban `auth.uid()` taklidi) şu üç davranışı ölçer:
 *   1) geçerli kalem ekleme geçer; yasak kolon (qty_received, tenant_id) yazan ekleme ve her UPDATE `42501` alır;
 *      başka kiracının ürünüyle kalem ekleme politika tarafından reddedilir;
 *   2) çapraz kiracı ürünlü irsaliye kabulü reddedilir, stok değişmez, irsaliye başlığı yazılmaz; geçerli kabul çalışır;
 *   3) before-proof: aynı iki sınama migration ÖNCESİ tabanda AÇIK çıkar (kabul geçer ve yabancı ürünün stoku artar,
 *      qty_received PATCH'i geçer); geri alma dosyası eski durumu geri getirir.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` bir Postgres sunucusunu gösterir; test URL'deki veritabanına YAZMAZ, adında "golge" geçen geçici
 * veritabanı açıp siler (CREATEDB ve süper kullanıcı gerekir). CI: `.github/workflows/siparis-tetik-pg.yml`,
 * `VENTHUB_TEST_PG_ZORUNLU=1`. Adres yoksa DB kolları ATLANIR ve atlandığı görünür; ATLANMIŞ KOL YEŞİL DEĞİLDİR.
 *
 * ⚠SINIRLAR: Supabase taklidi (PostgREST ve jeton kancası yok; `auth.uid()` ve `auth.role()` claim okur); tablo sahibi süper
 * kullanıcı (FORCE RLS ölçülemez); tabandan eklenti ve yayın ifadeleri çıkarılır; taban Postgres 17 dökümüdür, MAINTAIN yetkisi
 * 16'da yoktur (CI sunucusu postgres:16) ve bu yüzden ayıklanır.
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-27_public_schema.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261226120000_guvenlik_m2_satinalma_kiraci.sql'),
  m1: path.join(KOK, 'supabase/migrations/20261226110000_guvenlik_m1_yetki_politika.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261226120000_guvenlik_m2_satinalma_kiraci.geri-al.sql'),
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
-- Ürün tetikleri (tazeleme kuyruğu, webhook) kasa görünümünü okur; gölgede kasa boştur (anahtar yok = tetik sessiz geçer).
create or replace view vault.decrypted_secrets as select null::text as name, null::text as decrypted_secret where false;
`

const T_A = 'e4690000-0000-4000-8000-0000000000a1'
const T_B = 'e4690000-0000-4000-8000-0000000000b1'
const U_A = 'c4690000-0000-4000-8000-0000000000a1'
const U_B = 'c4690000-0000-4000-8000-0000000000b1'
const P_A = 'a4690000-0000-4000-8000-0000000000a1'
const P_B = 'a4690000-0000-4000-8000-0000000000b1'
const SUP_A = '54690000-0000-4000-8000-0000000000a1'
const PO = {
  once: 'b4690000-0000-4000-8000-000000000001', // migration ÖNCESİ çapraz kiracı kabul sınaması
  sonra: 'b4690000-0000-4000-8000-000000000002', // migration SONRASI çapraz kiracı kabul sınaması
  gecerli: 'b4690000-0000-4000-8000-000000000003', // geçerli kabul
  ekle: 'b4690000-0000-4000-8000-000000000004', // kalem ekleme sınamaları (kalemi yok)
  geri: 'b4690000-0000-4000-8000-000000000005', // geri alma sonrası çapraz kiracı kabul
}
const KALEM = {
  once: 'd4690000-0000-4000-8000-000000000001',
  sonra: 'd4690000-0000-4000-8000-000000000002',
  gecerli: 'd4690000-0000-4000-8000-000000000003',
  geri: 'd4690000-0000-4000-8000-000000000005',
}

const TOHUM = `
set session_replication_role = replica;
insert into public.tenants (id, name) values ('d3b07384-d113-495f-a558-8c38634e0000', 'varsayilan'), ('${T_A}', 'm2-pg-a'), ('${T_B}', 'm2-pg-b') on conflict do nothing;
insert into auth.users (id) values ('${U_A}'), ('${U_B}') on conflict do nothing;
insert into public.user_profiles (id, tenant_id, role) values ('${U_A}', '${T_A}', 'admin'), ('${U_B}', '${T_B}', 'admin');
insert into public.products (id, name, brand, sku, tenant_id) values
  ('${P_A}', 'm2-urun-a', 'm2', 'M2-A', '${T_A}'), ('${P_B}', 'm2-urun-b', 'm2', 'M2-B', '${T_B}');
insert into public.suppliers (id, tenant_id, name) values ('${SUP_A}', '${T_A}', 'm2-tedarikci-a');
insert into public.purchase_orders (id, tenant_id, supplier_id, status, currency) values
  ('${PO.once}', '${T_A}', '${SUP_A}', 'ordered', 'TRY'), ('${PO.sonra}', '${T_A}', '${SUP_A}', 'ordered', 'TRY'),
  ('${PO.gecerli}', '${T_A}', '${SUP_A}', 'ordered', 'TRY'), ('${PO.ekle}', '${T_A}', '${SUP_A}', 'ordered', 'TRY'),
  ('${PO.geri}', '${T_A}', '${SUP_A}', 'ordered', 'TRY');
-- Çapraz kiracı kalemler: sipariş ve kalem A kiracısında, ürün B kiracısında (kalem insert politikası migration sonrası bunu bırakmaz; tohum onu atlar).
insert into public.purchase_order_items (id, tenant_id, po_id, product_id, qty_ordered, unit_cost, currency) values
  ('${KALEM.once}', '${T_A}', '${PO.once}', '${P_B}', 5, 10, 'TRY'),
  ('${KALEM.sonra}', '${T_A}', '${PO.sonra}', '${P_B}', 5, 10, 'TRY'),
  ('${KALEM.gecerli}', '${T_A}', '${PO.gecerli}', '${P_A}', 5, 10, 'TRY'),
  ('${KALEM.geri}', '${T_A}', '${PO.geri}', '${P_B}', 5, 10, 'TRY');
set session_replication_role = origin;
`

const claims = (sub: string, tenant: string): string =>
  JSON.stringify({ sub, role: 'authenticated', app_metadata: { tenant_id: tenant } })

type PgHata = { kod: string; mesaj: string }

describe('INV-GUVENLIK-M2-PG-1 · koşum koşulu', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — M2 davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var; tabandan çıkarılan ifade sayıları sabit', () => {
    for (const yol of Object.values(YOL)) expect(fs.existsSync(yol), `${yol} yok`).toBe(true)
    const { atlanan } = tabanSql()
    for (const a of ATLANAN) expect(atlanan[a.ad], `tabandan cikarilan '${a.ad}' ifade sayisi degisti`).toBe(a.sayi)
  })
})

describe.skipIf(!URL_)("INV-GUVENLIK-M2-PG-1 · satınalma kiracı denetimi gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const AD = `vh_golge_m2_${Date.now().toString(36)}_${process.pid}`

  const urlDb = (ad: string): string => {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  /** `authenticated` rolü + jeton claim'iyle tek işlem; bitince geri alınır (işlev çağrısı için `kalici`: commit). */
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

  async function hata(f: () => Promise<unknown>): Promise<PgHata | null> {
    try {
      await f()
      return null
    } catch (e) {
      const x = e as { code?: string; message?: string }
      return { kod: x.code ?? 'bilinmiyor', mesaj: x.message ?? String(e) }
    }
  }

  type Kabul = { success: boolean; error?: string; processed_count?: number }
  const kabul = (po: string, belge: string, urun: string, qty: number): Promise<Kabul> =>
    olarak(
      U_A,
      T_A,
      async () => {
        const r = await c.query<{ s: Kabul }>('select public.process_goods_receipt($1::uuid, $2, $3::jsonb, null) as s', [
          po,
          belge,
          JSON.stringify([{ product_id: urun, qty, unit_cost: 10 }]),
        ])
        return r.rows[0].s
      },
      true,
    )

  const stok = async (urun: string): Promise<number> =>
    Number((await c.query<{ s: string }>('select coalesce(stock_qty, 0)::text as s from public.products where id = $1', [urun])).rows[0].s)
  const irsaliye = async (po: string): Promise<number> =>
    Number((await c.query<{ n: string }>('select count(*)::text as n from public.goods_receipts where po_id = $1', [po])).rows[0].n)

  const yeniKalem = (po: string, urun: string, ekKolon = ''): string =>
    `insert into public.purchase_order_items (po_id, product_id, qty_ordered, unit_cost, currency, tax_rate${ekKolon ? `, ${ekKolon.split('=')[0]}` : ''}) values ('${po}', '${urun}', 3, 7, 'TRY', 0${ekKolon ? `, ${ekKolon.split('=')[1]}` : ''})`

  // migration ÖNCESİ ölçümler (before-proof)
  const once: { stok0: number; stok1: number; sonuc: Kabul | null; patch: number } = { stok0: 0, stok1: 0, sonuc: null, patch: 0 }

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

    // before-proof: migration öncesi çapraz kiracı kabul GEÇER (yabancı ürünün stoku artar) ve qty_received PATCH'i geçer.
    once.patch = await olarak(U_A, T_A, async () => (await c.query('update public.purchase_order_items set qty_received = qty_received where id = $1', [KALEM.gecerli])).rowCount ?? 0)

    // M1 canlıda M2'den ÖNCE uygulandı (istemci UPDATE'ini o kapattı): M2'nin önündeki durum M1 sonrasıdır.
    await c.query(lf(YOL.m1))
    await c.query('reset statement_timeout; reset lock_timeout')
    once.stok0 = await stok(P_B)
    once.sonuc = await kabul(PO.once, 'IRS-ONCE', P_B, 2)
    once.stok1 = await stok(P_B)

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

  it('before-proof: taban + M1 sonrası (M2 öncesi) çapraz kiracı kabul geçer ve yabancı ürünün stoku artar; M1 öncesi tabanda qty_received PATCH geçiyordu', () => {
    expect(once.sonuc?.success, 'tabanda kabul basarili olmaliydi (acik)').toBe(true)
    expect(once.stok1 - once.stok0).toBe(2)
    expect(once.patch).toBe(1)
  })

  it('geçerli kalem ekleme geçer (altı sipariş kolonu, DEFAULT kolonlar kolon yetkisi istemez)', async () => {
    const e = await olarak(U_A, T_A, async () => hata(() => c.query(yeniKalem(PO.ekle, P_A))))
    expect(e, 'gecerli kalem ekleme reddedilmemeli').toBeNull()
  })

  it('yasak kolon yazan kalem ekleme 42501 alır: qty_received ve tenant_id', async () => {
    for (const ek of ['qty_received=1', `tenant_id='${T_B}'`]) {
      const e = await olarak(U_A, T_A, async () => hata(() => c.query(yeniKalem(PO.ekle, P_A, ek))))
      expect(e?.kod, `${ek} -> ${e?.mesaj}`).toBe('42501')
      expect(e?.mesaj).toMatch(/permission denied/i)
    }
  })

  it('başka kiracının ürünüyle kalem ekleme politika tarafından reddedilir (42501, row-level security)', async () => {
    const e = await olarak(U_A, T_A, async () => hata(() => c.query(yeniKalem(PO.ekle, P_B))))
    expect(e?.kod).toBe('42501')
    expect(e?.mesaj).toMatch(/row-level security/i)
  })

  it('istemci UPDATE kapalı: qty_received, product_id ve tenant_id PATCH 42501 alır', async () => {
    for (const set of ['qty_received = 1', `product_id = '${P_B}'`, `tenant_id = '${T_B}'`]) {
      const e = await olarak(U_A, T_A, async () =>
        hata(() => c.query(`update public.purchase_order_items set ${set} where id = $1`, [KALEM.gecerli])),
      )
      expect(e?.kod, `${set} -> ${e?.mesaj}`).toBe('42501')
      expect(e?.mesaj).toMatch(/permission denied/i)
    }
  })

  it('çapraz kiracı ürünlü irsaliye kabulü reddedilir: stok değişmez, irsaliye başlığı yazılmaz', async () => {
    const s0 = await stok(P_B)
    const sonuc = await kabul(PO.sonra, 'IRS-SONRA', P_B, 2)
    expect(sonuc.success).toBe(false)
    expect(sonuc.error).toMatch(/product not in PO tenant/)
    expect(await stok(P_B)).toBe(s0)
    expect(await irsaliye(PO.sonra)).toBe(0)
  })

  it('geçerli kabul çalışır: stok artar, kalem teslim alındı, irsaliye yazılır', async () => {
    const s0 = await stok(P_A)
    const sonuc = await kabul(PO.gecerli, 'IRS-GECERLI', P_A, 5)
    expect(sonuc.success, sonuc.error).toBe(true)
    expect(await stok(P_A)).toBe(s0 + 5)
    expect(await irsaliye(PO.gecerli)).toBe(1)
    const h = await c.query<{ tenant_id: string }>('select tenant_id from public.inventory_movements where goods_receipt_id = (select id from public.goods_receipts where po_id = $1)', [PO.gecerli])
    expect(h.rows.map((r) => r.tenant_id)).toEqual([T_A])
    const k = await c.query<{ qty_received: number }>('select qty_received from public.purchase_order_items where id = $1', [KALEM.gecerli])
    expect(k.rows[0].qty_received).toBe(5)
  })

  it('geri alma: eski işlev döner (çapraz kiracı kabul yeniden geçer), M1 ile kapanan UPDATE açılmaz; migration yeniden uygulanınca kapı geri gelir', async () => {
    await c.query(lf(YOL.geri))
    await c.query('reset statement_timeout; reset lock_timeout')
    const s0 = await stok(P_B)
    const sonuc = await kabul(PO.geri, 'IRS-GERI', P_B, 2)
    expect(sonuc.success, 'geri alma sonrasi eski davranis (acik) donmeli').toBe(true)
    expect(await stok(P_B)).toBe(s0 + 2)
    // M1 UPDATE'i kapattı: M2 geri alması onu YENİDEN AÇMAZ.
    const patch = await olarak(U_A, T_A, async () =>
      hata(() => c.query('update public.purchase_order_items set qty_received = 1 where id = $1', [KALEM.gecerli])),
    )
    expect(patch?.kod).toBe('42501')

    // yeniden uygulama (idempotent): kapılar geri gelir
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    const e = await olarak(U_A, T_A, async () =>
      hata(() => c.query('update public.purchase_order_items set qty_received = 1 where id = $1', [KALEM.gecerli])),
    )
    expect(e?.kod).toBe('42501')
  }, 120_000)
})
