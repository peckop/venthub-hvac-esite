// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-TEKLIF-CARI-BAGLAMA-PG-1 · STS-169 parça B: `20261231122000_teklif_cari_baglama.sql` DAVRANIŞI gerçek Postgres'te.
 *
 * Zincir (gerçek sırayla, OLDUĞU GİBİ): önsöz, şema tabanı, STS-154 (sorumlu tablosu), STS-166 (source 'manual'), STS-130 PR-B (elle taslak işlevi), PR-C (açanı sorumlu yazar), bu migration.
 * Oturum taklidi: `authenticated` rolü + `request.jwt.claims`. Ölçülenler:
 *   - kolonlar: dört yeni kolon NULL olabilir, mevcut (vitrin) satıra dokunulmaz; bileşik FK'lar doğrulanmış; tür CHECK'i;
 *   - cari yolu: cari, yetkili, proje, yer, tür, geçerlilik, para ve sorumlu sunucuda doğrulanıp yazılır; iletişim kopyası cariden/yetkiliden doldurulur, istemcinin contact_* değeri YOK SAYILIR;
 *   - sorumlu kuralı (OPS-1005): yönetici başkasını seçer, yönetici olmayan yalnız kendini (42501), başka kiracının kullanıcısı 22023;
 *   - kiracı ve yetki: başka kiracının cari/yetkili/proje/yer'i ile olmayan AYNI hatayı verir (sızıntı yok); pasif cari, başka cariye ait yetkili, projeye ait olmayan yer 22023; yetkisiz roller 42501; cari modülü olmayan rol cari yoluna giremez;
 *   - eski yol (cari_id yok) AYNEN çalışır; hatada hiçbir satır kalmaz; denetim satırı kişisel veri taşımaz;
 *   - cari_yetkili_ile_olustur: cari + yetkili tek işlemde, kod tetikle (C-xxxx), yarım kayıt kalmaz, yetkisizler 42501;
 *   - migration ikinci kez hatasız uygulanır; geri alma işlevi önceki gövdeye döndürür, yeni işlevi ve kolonları düşürür; migration yeniden uygulanır.
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı); adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR (`VENTHUB_TEST_PG_ZORUNLU=1`).
 * ⚠SINIRLAR: Supabase taklidi (PostgREST ve jeton kancası yok); gerçek Vault/pg_net yok; tablo sahibi süper kullanıcı (FORCE RLS ölçülemez); tohum satırları session_replication_role=replica ile yazılır.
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
  okuma: path.join(KOK, 'supabase/migrations/20261231100000_teklif_okuma_sorumlu.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261231122000_teklif_cari_baglama.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261231122000_teklif_cari_baglama.geri-al.sql'),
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

const T_A = 'e1690000-0000-4000-8000-0000000000a1'
const T_B = 'e1690000-0000-4000-8000-0000000000b1'
const T_C = 'e1690000-0000-4000-8000-0000000000c1' // satis paketi YOK
const R_EKLE = 'f1690000-0000-4000-8000-00000000a001' // firma rolü: teklif g+e (teklif alanı hem satis hem cari modülüne eşlidir: cari okuma alandan gelir)
const U = {
  yoneticiA: 'c1690000-0000-4000-8000-00000000a001',
  satisA: 'c1690000-0000-4000-8000-00000000a003',
  satisA2: 'c1690000-0000-4000-8000-00000000a004',
  depoA: 'c1690000-0000-4000-8000-00000000a005',
  musteriA: 'c1690000-0000-4000-8000-00000000a006',
  firmaEkleA: 'c1690000-0000-4000-8000-00000000a007',
  viewerA: 'c1690000-0000-4000-8000-00000000a008',
  yoneticiB: 'c1690000-0000-4000-8000-00000000b001',
  satisB: 'c1690000-0000-4000-8000-00000000b003',
  yoneticiC: 'c1690000-0000-4000-8000-0000000000c1',
  profilsiz: 'c1690000-0000-4000-8000-00000000f001',
}
const P_A1 = 'a1690000-0000-4000-8000-000000000001'
const P_B1 = 'a1690000-0000-4000-8000-0000000000b1'
const CARI_A = '71690000-0000-4000-8000-0000000000a1' // TRY, fatura_eposta dolu, birincil yetkili Y1
const CARI_EUR = '71690000-0000-4000-8000-0000000000a2' // EUR, fatura_eposta yok, birincil yetkili Y_EUR (ad yok)
const CARI_PASIF = '71690000-0000-4000-8000-0000000000a3'
const CARI_BOS = '71690000-0000-4000-8000-0000000000a4' // yetkilisi ve e-postası yok
const CARI_B = '71690000-0000-4000-8000-0000000000b1'
const CARI_CTRL = '71690000-0000-4000-8000-0000000000a5' // unvanında satır sonu (denetim karakteri) var
const Y_CTRL = '81690000-0000-4000-8000-0000000000a5' // adında satır sonu, C1 (U+0085) ve DEL var
const Y_CTRL2 = '81690000-0000-4000-8000-0000000000a6' // adı yalnız denetim karakteri
const Y1 = '81690000-0000-4000-8000-0000000000a1'
const Y2 = '81690000-0000-4000-8000-0000000000a2' // CARI_A, birincil değil, tel/eposta yok
const Y_EUR = '81690000-0000-4000-8000-0000000000a3'
const Y_BOSDOLU = '81690000-0000-4000-8000-0000000000a4' // CARI_BOS yetkilisi, yalnız ad (tel/eposta yok), birincil değil
const Y_B = '81690000-0000-4000-8000-0000000000b1'
const PRJ_A = '91690000-0000-4000-8000-0000000000a1'
const PRJ_B = '91690000-0000-4000-8000-0000000000b1'
const YER_A1 = 'b1690000-0000-4000-8000-0000000000a1' // PRJ_A'nın yeri
const YER_A2 = 'b1690000-0000-4000-8000-0000000000a2' // projesiz yer
const YER_B = 'b1690000-0000-4000-8000-0000000000b1'
const Q_VITRIN = 'd1690000-0000-4000-8000-0000000000a1'
const YOK = '00000000-0000-4000-8000-000000000999'

const TOHUM = `
set session_replication_role = replica;
insert into public.tenants (id, name) values ('d3b07384-d113-495f-a558-8c38634e0000', 'varsayilan'), ('${T_A}', 'cari-a'), ('${T_B}', 'cari-b'), ('${T_C}', 'cari-c') on conflict do nothing;
insert into auth.users (id) values ${Object.values(U).map((u) => `('${u}')`).join(', ')} on conflict do nothing;
insert into public.user_profiles (id, tenant_id, role, full_name) values
  ('${U.yoneticiA}', '${T_A}', 'admin', 'Yonetici A'), ('${U.satisA}', '${T_A}', 'sales', 'Satis A'), ('${U.satisA2}', '${T_A}', 'sales', 'Satis A2'),
  ('${U.depoA}', '${T_A}', 'warehouse', 'Depo A'), ('${U.musteriA}', '${T_A}', 'user', 'Musteri A'), ('${U.firmaEkleA}', '${T_A}', 'viewer', 'Firma E A'), ('${U.viewerA}', '${T_A}', 'viewer', 'Viewer A'),
  ('${U.yoneticiB}', '${T_B}', 'admin', 'Yonetici B'), ('${U.satisB}', '${T_B}', 'sales', 'Satis B'), ('${U.yoneticiC}', '${T_C}', 'admin', 'Yonetici C');
insert into public.tenant_modules (tenant_id, modul) values ('${T_A}', 'satis'), ('${T_A}', 'cari'), ('${T_B}', 'satis');
insert into public.tenant_roles (tenant_id, kod, ad, sistem, moduller, eylemler)
select t.id, r.kod, r.kod, true, r.moduller, r.eylemler
  from (values ('${T_A}'::uuid), ('${T_B}'::uuid), ('${T_C}'::uuid)) as t(id)
 cross join (values
  ('admin', array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[], array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']::text[]),
  ('warehouse', array['stok']::text[], array['gor', 'ekle', 'degistir', 'ayar']::text[]),
  ('sales', array['satis', 'cari', 'servis']::text[], array['gor', 'ekle', 'degistir']::text[]),
  ('viewer', '{}'::text[], array['gor']::text[]),
  ('user', '{}'::text[], '{}'::text[])
 ) as r(kod, moduller, eylemler);
insert into public.tenant_roles (id, tenant_id, kod, ad, sistem, moduller, eylemler) values ('${R_EKLE}', '${T_A}', 'firma_ekle', 'Firma ekle', false, '{}', array['gor']::text[]);
insert into public.role_permissions (tenant_id, rol_id, rol_sistem, alan, g, e, d, s) values ('${T_A}', '${R_EKLE}', false, 'teklif', true, true, false, false);
insert into public.kullanici_rol (tenant_id, kullanici_id, rol_id) values ('${T_A}', '${U.firmaEkleA}', '${R_EKLE}');
insert into public.products (id, name, brand, sku, tenant_id) values ('${P_A1}', 'Gercek Urun Adi A1', 'Marka', 'SKU-A1', '${T_A}'), ('${P_B1}', 'Gercek Urun Adi B1', 'Marka', 'SKU-B1', '${T_B}');
insert into public.cari (id, tenant_id, kod, unvan, para, fatura_eposta, pasif) values
  ('${CARI_A}', '${T_A}', 'C-0001', 'Alfa Havalandirma AS', 'TRY', 'fatura@example.invalid', false),
  ('${CARI_EUR}', '${T_A}', 'C-0002', 'Beta Export Ltd', 'EUR', null, false),
  ('${CARI_PASIF}', '${T_A}', 'C-0003', 'Pasif Cari', 'TRY', null, true),
  ('${CARI_BOS}', '${T_A}', 'C-0004', 'Bos Cari', 'TRY', null, false),
  ('${CARI_B}', '${T_B}', 'C-0001', 'Baska Kiraci Cari', 'TRY', null, false),
  ('${CARI_CTRL}', '${T_A}', 'C-0005', 'Kontrol' || chr(10) || 'Cari', 'TRY', null, false);
insert into public.cari_yetkili (id, tenant_id, cari_id, ad, unvan, tel, eposta, birincil) values
  ('${Y1}', '${T_A}', '${CARI_A}', 'Ayse Yetkili', 'Satinalma', '0532 111 22 33', 'ayse.yetkili@example.invalid', true),
  ('${Y2}', '${T_A}', '${CARI_A}', 'Veli Yetkili', null, null, null, false),
  ('${Y_EUR}', '${T_A}', '${CARI_EUR}', null, 'Satinalma Muduru', null, 'satinalma@example.invalid', true),
  ('${Y_BOSDOLU}', '${T_A}', '${CARI_BOS}', 'Yalniz Ad', null, null, null, false),
  ('${Y_B}', '${T_B}', '${CARI_B}', 'Baska Yetkili', null, '0532 999 88 77', 'b@example.invalid', true),
  ('${Y_CTRL}', '${T_A}', '${CARI_CTRL}', 'Ali' || chr(10) || 'Veli' || chr(133) || chr(127), null, null, null, false),
  ('${Y_CTRL2}', '${T_A}', '${CARI_CTRL}', chr(10) || chr(133), null, null, null, false);
insert into public.erp_sayac (tenant_id, tur, son) values ('${T_A}', 'cari', 5), ('${T_B}', 'cari', 1);
insert into public.proje (id, tenant_id, kod, ad) values ('${PRJ_A}', '${T_A}', 'P-0001', 'Proje A'), ('${PRJ_B}', '${T_B}', 'P-0001', 'Proje B');
insert into public.yer (id, tenant_id, kod, ad) values ('${YER_A1}', '${T_A}', 'Y-0001', 'Yer A1'), ('${YER_A2}', '${T_A}', 'Y-0002', 'Yer A2'), ('${YER_B}', '${T_B}', 'Y-0001', 'Yer B');
insert into public.proje_yer (tenant_id, proje_id, yer_id) values ('${T_A}', '${PRJ_A}', '${YER_A1}');
insert into public.venthub_quotes (id, source, status, tenant_id, contact_name, contact_email, contact_phone, user_id) values ('${Q_VITRIN}', 'pdp', 'requested', '${T_A}', 'Vitrin Musteri', 'v@example.invalid', '0500', null);
set session_replication_role = origin;
`

const claims = (sub: string, tenant: string): string => JSON.stringify({ sub, role: 'authenticated', app_metadata: { tenant_id: tenant } })

type PgHata = { kod: string; mesaj: string }
type Nesne = Record<string, unknown>
const KALEM = (extra: Nesne = {}): Nesne => ({ product_id: P_A1, qty: 2, unit_price: 100, tax_rate: 20, ...extra })
const CARI_BASLIK = (extra: Nesne = {}): Nesne => ({ cari_id: CARI_A, ...extra })
const ESKI_BASLIK = (extra: Nesne = {}): Nesne => ({ contact_name: 'Ayse Musteri', contact_email: 'ayse@example.invalid', contact_phone: '0532 000 00 00', ...extra })

describe('INV-TEKLIF-CARI-BAGLAMA-PG-1 · koşum koşulu', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — cari baglama davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var; tabandan çıkarılan ifade sayıları sabit', () => {
    for (const yol of Object.values(YOL)) expect(fs.existsSync(yol), `${yol} yok`).toBe(true)
    const { atlanan } = tabanSql()
    for (const a of ATLANAN) expect(atlanan[a.ad], `tabandan cikarilan '${a.ad}' ifade sayisi degisti`).toBe(a.sayi)
  })

  it('migration damgası 14 hane ve 20261231100000 damgasından büyük; başlık MIGRATION İÇERİR ve geri alma betiğini yazar; geri alma betiği var', () => {
    const ad = path.basename(YOL.mig)
    expect(ad).toMatch(/^\d{14}_/)
    expect(ad.slice(0, 14) > '20261231100000').toBe(true)
    const m = lf(YOL.mig)
    expect(m).toContain('MIGRATION İÇERİR')
    expect(m).toContain('scripts/db/geri-alma/20261231122000_teklif_cari_baglama.geri-al.sql')
    expect(m.toLowerCase()).toMatch(/geri\p{M}? alma/u)
    expect(m).toContain("revoke all on function public.quote_manual_taslak_olustur(jsonb, jsonb) from public, anon, service_role;")
    expect(m).toContain("revoke all on function public.cari_yetkili_ile_olustur(jsonb, jsonb) from public, anon, service_role;")
    expect(m).toContain("grant execute on function public.cari_yetkili_ile_olustur(jsonb, jsonb) to authenticated;")
    // kısıtlar NOT VALID eklenir, VALIDATE ayrı ifadedir (INV-MIGRATION-3)
    expect(m).toContain('not valid')
    expect(m).toContain('validate constraint venthub_quotes_teklif_turu_ck')
  })
})

describe.skipIf(!URL_)("INV-TEKLIF-CARI-BAGLAMA-PG-1 · cari bağlama gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  let oncekiGovde = ''
  const AD = `vh_golge_teklif_cari_baglama_${Date.now().toString(36)}_${process.pid}`

  const urlDb = (ad: string): string => {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  async function olarak<T>(sub: string, tenant: string, f: () => Promise<T>): Promise<T> {
    await c.query('begin')
    try {
      await c.query('set local role authenticated')
      await c.query("select set_config('request.jwt.claims', $1, true)", [claims(sub, tenant)])
      const s = await f()
      await c.query('commit')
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

  const ac = (sub: string, tenant: string, baslik: unknown, kalemler: unknown = [KALEM()]): Promise<string> =>
    olarak(sub, tenant, async () => (await c.query<{ id: string }>('select public.quote_manual_taslak_olustur($1::jsonb, $2::jsonb) as id', [JSON.stringify(baslik), JSON.stringify(kalemler)])).rows[0]?.id as string)
  const cariOlustur = (sub: string, tenant: string, cari: unknown, yetkili: unknown): Promise<Nesne> =>
    olarak(sub, tenant, async () => (await c.query<{ r: Nesne }>('select public.cari_yetkili_ile_olustur($1::jsonb, $2::jsonb) as r', [JSON.stringify(cari), yetkili === undefined ? null : JSON.stringify(yetkili)])).rows[0]?.r as Nesne)
  const say = async (tablo: string): Promise<number> => (await c.query<{ n: number }>(`select count(*)::int as n from public.${tablo}`)).rows[0]?.n ?? -1
  const teklif = async (id: string): Promise<Nesne> => (await c.query<Nesne>('select * from public.venthub_quotes where id = $1', [id])).rows[0] as Nesne
  const sorumlu = async (id: string): Promise<Nesne | undefined> => (await c.query<Nesne>('select user_id, atayan from public.venthub_quote_assignments where quote_id = $1', [id])).rows[0]
  const tabloSayilari = async (): Promise<number[]> => [await say('venthub_quotes'), await say('venthub_quote_items'), await say('venthub_quote_assignments'), await say('admin_audit_log')]
  const govde = async (f: string): Promise<string> => (await c.query<{ d: string }>('select pg_get_functiondef($1::regprocedure) as d', [f])).rows[0]?.d ?? ''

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
    await c.query(lf(YOL.okuma))
    oncekiGovde = await govde('public.quote_manual_taslak_olustur(jsonb, jsonb)')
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

  it('kolonlar: dördü NULL olabilir; FK ve CHECK doğrulanmış; mevcut vitrin satırına dokunulmadı', async () => {
    const kol = await c.query<{ column_name: string; is_nullable: string }>(
      "select column_name, is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quotes' and column_name in ('cari_id', 'yetkili_id', 'yer_id', 'teklif_turu') order by column_name",
    )
    expect(kol.rows).toEqual([
      { column_name: 'cari_id', is_nullable: 'YES' },
      { column_name: 'teklif_turu', is_nullable: 'YES' },
      { column_name: 'yer_id', is_nullable: 'YES' },
      { column_name: 'yetkili_id', is_nullable: 'YES' },
    ])
    const kis = await c.query<{ conname: string; convalidated: boolean }>(
      "select conname, convalidated from pg_constraint where conrelid = 'public.venthub_quotes'::regclass and conname in ('venthub_quotes_cari_fk', 'venthub_quotes_yetkili_fk', 'venthub_quotes_yer_fk', 'venthub_quotes_teklif_turu_ck', 'venthub_quotes_yetkili_cari_ck', 'venthub_quotes_contact_email_ck') order by conname",
    )
    expect(kis.rows.map((r) => r.conname)).toEqual(['venthub_quotes_cari_fk', 'venthub_quotes_contact_email_ck', 'venthub_quotes_teklif_turu_ck', 'venthub_quotes_yer_fk', 'venthub_quotes_yetkili_cari_ck', 'venthub_quotes_yetkili_fk'])
    const eposta = await c.query<{ is_nullable: string }>("select is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quotes' and column_name = 'contact_email'")
    expect(eposta.rows[0]?.is_nullable).toBe('YES')
    expect(kis.rows.every((r) => r.convalidated)).toBe(true)
    const v = await teklif(Q_VITRIN)
    expect([v.cari_id, v.yetkili_id, v.yer_id]).toEqual([null, null, null])
    expect(v.contact_name).toBe('Vitrin Musteri')
    // yeni kolonlara istemci yazma grant'ı YOK
    const g = await c.query<{ n: number }>(
      "select count(*)::int as n from information_schema.column_privileges where table_schema = 'public' and table_name = 'venthub_quotes' and grantee = 'authenticated' and column_name in ('cari_id', 'yetkili_id', 'yer_id', 'teklif_turu') and privilege_type in ('INSERT', 'UPDATE')",
    )
    expect(g.rows[0]?.n).toBe(0)
  })

  it('işlev yetkisi: iki işlev de PUBLIC, anon ve service_role çalıştıramaz, authenticated çalıştırır; SECURITY DEFINER, search_path boş', async () => {
    for (const f of ['public.quote_manual_taslak_olustur(jsonb, jsonb)', 'public.cari_yetkili_ile_olustur(jsonb, jsonb)']) {
      const r = await c.query<{ anon: boolean; auth: boolean; srv: boolean; pub: boolean; definer: boolean; ayar: string[] | null }>(
        `select has_function_privilege('anon', '${f}', 'execute') as anon,
                has_function_privilege('service_role', '${f}', 'execute') as srv,
                has_function_privilege('authenticated', '${f}', 'execute') as auth,
                exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = '${f}'::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as pub,
                p.prosecdef as definer, p.proconfig as ayar
           from pg_proc p where p.oid = '${f}'::regprocedure`,
      )
      expect(r.rows[0], f).toEqual({ anon: false, auth: true, srv: false, pub: false, definer: true, ayar: ['search_path=""'] })
    }
  })

  it('anon iki işlevi de çağıramaz (42501)', async () => {
    const h1 = await hata(() => anonOlarak(() => c.query('select public.quote_manual_taslak_olustur($1::jsonb, $2::jsonb)', [JSON.stringify(CARI_BASLIK()), JSON.stringify([KALEM()])])))
    const h2 = await hata(() => anonOlarak(() => c.query('select public.cari_yetkili_ile_olustur($1::jsonb, null)', [JSON.stringify({ unvan: 'X' })])))
    expect([h1?.kod, h2?.kod]).toEqual(['42501', '42501'])
  })

  it('cari yolu: yönetici tüm alanlarla açar; cari/yetkili/proje/yer/tür/geçerlilik/para yazılır; iletişim yetkiliden gelir; kalem adı DB’den; açan sorumlu', async () => {
    const id = await ac(U.yoneticiA, T_A, CARI_BASLIK({ yetkili_id: Y1, proje_id: PRJ_A, yer_id: YER_A1, teklif_turu: 'kesif', gecerlilik_gun: 10, currency: 'USD' }))
    const q = await teklif(id)
    expect(q).toMatchObject({
      source: 'manual', status: 'draft', user_id: null, quote_no: null, tenant_id: T_A, cari_id: CARI_A, yetkili_id: Y1, yer_id: YER_A1, sales_project_id: PRJ_A,
      teklif_turu: 'kesif', currency: 'USD', contact_name: 'Ayse Yetkili', contact_email: 'ayse.yetkili@example.invalid', contact_phone: '0532 111 22 33',
    })
    const gec = await c.query<{ ok: boolean }>("select (valid_until between now() + interval '9 days 23 hours' and now() + interval '10 days 1 hour') as ok from public.venthub_quotes where id = $1", [id])
    expect(gec.rows[0]?.ok).toBe(true)
    expect(await sorumlu(id)).toEqual({ user_id: U.yoneticiA, atayan: U.yoneticiA })
    const kalem = await c.query<{ product_name: string; currency: string; line_total: string | null }>('select product_name, currency, line_total from public.venthub_quote_items where quote_id = $1', [id])
    expect(kalem.rows).toEqual([{ product_name: 'Gercek Urun Adi A1', currency: 'USD', line_total: null }])
  })

  it('istemcinin contact_name/email/phone değeri YOK SAYILIR (sunucu cariden/yetkiliden doldurur)', async () => {
    const id = await ac(U.satisA, T_A, CARI_BASLIK({ yetkili_id: Y1, contact_name: 'Sahte Ad', contact_email: 'sahte@example.invalid', contact_phone: '0000' }))
    const q = await teklif(id)
    expect([q.contact_name, q.contact_email, q.contact_phone]).toEqual(['Ayse Yetkili', 'ayse.yetkili@example.invalid', '0532 111 22 33'])
  })

  it('varsayılanlar: yetkili verilmezse birincil, tür satis, gün 30, para = cari para birimi; sorumlu = açan', async () => {
    const id = await ac(U.satisA, T_A, CARI_BASLIK())
    const q = await teklif(id)
    expect(q).toMatchObject({ yetkili_id: Y1, teklif_turu: 'satis', currency: 'TRY', sales_project_id: null, yer_id: null })
    const gec = await c.query<{ ok: boolean }>("select (valid_until between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour') as ok from public.venthub_quotes where id = $1", [id])
    expect(gec.rows[0]?.ok).toBe(true)
    expect(await sorumlu(id)).toEqual({ user_id: U.satisA, atayan: U.satisA })
    const eur = await teklif(await ac(U.satisA, T_A, CARI_BASLIK({ cari_id: CARI_EUR })))
    expect(eur).toMatchObject({ currency: 'EUR', yetkili_id: Y_EUR })
  })

  it('iletişim yedekleri: yetkili adı yoksa cari unvanı; yetkili e-postası yoksa cari fatura e-postası; hiçbiri yoksa sabit yedek; yetkili telefonu yoksa sabit', async () => {
    // Y2: ad var, tel/eposta yok; cari fatura_eposta dolu
    const a = await teklif(await ac(U.satisA, T_A, CARI_BASLIK({ yetkili_id: Y2 })))
    expect([a.contact_name, a.contact_email, a.contact_phone]).toEqual(['Veli Yetkili', 'fatura@example.invalid', 'Belirtilmedi'])
    // Y_EUR: ad yok → cari unvanı; eposta yetkiliden
    const b = await teklif(await ac(U.satisA, T_A, CARI_BASLIK({ cari_id: CARI_EUR })))
    expect([b.contact_name, b.contact_email, b.contact_phone]).toEqual(['Beta Export Ltd', 'satinalma@example.invalid', 'Belirtilmedi'])
    // CARI_BOS: yetkili verilmedi ve birincil yok → cari unvanı + sabitler
    const d = await teklif(await ac(U.satisA, T_A, CARI_BASLIK({ cari_id: CARI_BOS })))
    expect([d.contact_name, d.contact_email, d.contact_phone, d.yetkili_id]).toEqual(['Bos Cari', null, 'Belirtilmedi', null])
    // Y_BOSDOLU: yalnız ad; cari e-postası da yok → sabit e-posta
    const e = await teklif(await ac(U.satisA, T_A, CARI_BASLIK({ cari_id: CARI_BOS, yetkili_id: Y_BOSDOLU })))
    expect([e.contact_name, e.contact_email]).toEqual(['Yalniz Ad', null])
  })

  it('sorumlu kuralı (OPS-1005): yönetici başkasını seçer; yönetici olmayan yalnız kendini; başka kiracının/personel olmayanın seçimi 22023', async () => {
    const id = await ac(U.yoneticiA, T_A, CARI_BASLIK({ sorumlu_id: U.satisA2 }))
    expect(await sorumlu(id)).toEqual({ user_id: U.satisA2, atayan: U.yoneticiA })
    const kendi = await ac(U.satisA, T_A, CARI_BASLIK({ sorumlu_id: U.satisA }))
    expect(await sorumlu(kendi)).toEqual({ user_id: U.satisA, atayan: U.satisA })
    const once = await tabloSayilari()
    const baska = await hata(() => ac(U.satisA, T_A, CARI_BASLIK({ sorumlu_id: U.satisA2 })))
    expect(baska?.kod).toBe('42501')
    const yoneticiyi = await hata(() => ac(U.satisA, T_A, CARI_BASLIK({ sorumlu_id: U.yoneticiA })))
    expect(yoneticiyi?.kod).toBe('42501')
    const yabanci = await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK({ sorumlu_id: U.satisB })))
    const musteri = await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK({ sorumlu_id: U.musteriA })))
    const yok = await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK({ sorumlu_id: YOK })))
    expect([yabanci?.kod, musteri?.kod, yok?.kod]).toEqual(['22023', '22023', '22023'])
    expect(yabanci?.mesaj).toBe(yok?.mesaj)
    expect(await tabloSayilari()).toEqual(once)
  })

  it('kiracı sızıntısı yok: başka kiracının cari/yetkili/proje/yer kimliği ile olmayan kimlik AYNI hatayı verir; hiçbir satır kalmaz', async () => {
    const once = await tabloSayilari()
    const durumlar: Array<[string, Nesne, Nesne]> = [
      ['cari', CARI_BASLIK({ cari_id: CARI_B }), CARI_BASLIK({ cari_id: YOK })],
      ['yetkili', CARI_BASLIK({ yetkili_id: Y_B }), CARI_BASLIK({ yetkili_id: YOK })],
      ['proje', CARI_BASLIK({ proje_id: PRJ_B }), CARI_BASLIK({ proje_id: YOK })],
      ['yer', CARI_BASLIK({ yer_id: YER_B }), CARI_BASLIK({ yer_id: YOK })],
    ]
    for (const [ad, yabanci, olmayan] of durumlar) {
      const h1 = await hata(() => ac(U.yoneticiA, T_A, yabanci))
      const h2 = await hata(() => ac(U.yoneticiA, T_A, olmayan))
      expect(h1?.kod, ad).toBe('22023')
      expect(h1?.mesaj, `${ad}: yabanci ve olmayan kimlik ayni mesaji vermeli`).toBe(h2?.mesaj)
    }
    // sahte jeton kiracısı etkisiz: kiracı canlı profilden (yönetici A, jeton B diyor) → A'nın carisi çalışır, B'ninki reddedilir
    const sahte = await hata(() => ac(U.yoneticiA, T_B, CARI_BASLIK({ cari_id: CARI_B })))
    expect(sahte?.kod).toBe('22023')
    expect(await tabloSayilari()).toEqual(once)
  })

  it('pasif cari, başka cariye ait yetkili, projeye ait olmayan yer reddedilir (22023); projeli yer ve projesiz yer geçer', async () => {
    const once = await tabloSayilari()
    expect((await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK({ cari_id: CARI_PASIF }))))?.kod).toBe('22023')
    expect((await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK({ cari_id: CARI_EUR, yetkili_id: Y1 }))))?.kod).toBe('22023')
    expect((await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK({ proje_id: PRJ_A, yer_id: YER_A2 }))))?.kod).toBe('22023')
    expect(await tabloSayilari()).toEqual(once)
    expect((await teklif(await ac(U.yoneticiA, T_A, CARI_BASLIK({ proje_id: PRJ_A, yer_id: YER_A1 })))).yer_id).toBe(YER_A1)
    expect((await teklif(await ac(U.yoneticiA, T_A, CARI_BASLIK({ yer_id: YER_A2 })))).yer_id).toBe(YER_A2)
  })

  it('girdi sınırları 22023: tür, geçerlilik günü, para birimi, uuid biçimleri; sınır değerleri geçer; hiçbir satır kalmaz', async () => {
    const once = await tabloSayilari()
    const kotu: Array<[string, Nesne]> = [
      ['tur bilinmiyor', CARI_BASLIK({ teklif_turu: 'ihale' })],
      ['tur sayi', CARI_BASLIK({ teklif_turu: 1 })],
      ['gun 0', CARI_BASLIK({ gecerlilik_gun: 0 })],
      ['gun 366', CARI_BASLIK({ gecerlilik_gun: 366 })],
      ['gun ondalik', CARI_BASLIK({ gecerlilik_gun: 1.5 })],
      ['gun metin', CARI_BASLIK({ gecerlilik_gun: '30' })],
      ['para GBP', CARI_BASLIK({ currency: 'GBP' })],
      ['para kucuk harf', CARI_BASLIK({ currency: 'try' })],
      ['cari uuid degil', { cari_id: 'abc' }],
      ['cari sayi', { cari_id: 5 }],
      ['yetkili uuid degil', CARI_BASLIK({ yetkili_id: 'abc' })],
      ['proje uuid degil', CARI_BASLIK({ proje_id: 'abc' })],
      ['yer uuid degil', CARI_BASLIK({ yer_id: 'abc' })],
      ['sorumlu uuid degil', CARI_BASLIK({ sorumlu_id: 'abc' })],
    ]
    for (const [ad, b] of kotu) expect((await hata(() => ac(U.yoneticiA, T_A, b)))?.kod, ad).toBe('22023')
    expect(await tabloSayilari()).toEqual(once)
    for (const gun of [1, 365]) expect((await teklif(await ac(U.yoneticiA, T_A, CARI_BASLIK({ gecerlilik_gun: gun })))).teklif_turu).toBe('satis')
    for (const tur of ['satis', 'servis', 'bakim', 'kesif']) expect((await teklif(await ac(U.yoneticiA, T_A, CARI_BASLIK({ teklif_turu: tur })))).teklif_turu).toBe(tur)
    for (const para of ['TRY', 'USD', 'EUR']) expect((await teklif(await ac(U.yoneticiA, T_A, CARI_BASLIK({ currency: para })))).currency).toBe(para)
  })

  it('kapı: depo, müşteri, profilsiz, paketsiz kiracı 42501; cari paketi olmayan kiracı cari yoluna giremez ama eski yolu açar', async () => {
    const once = await tabloSayilari()
    for (const [sub, kiraci] of [[U.depoA, T_A], [U.musteriA, T_A], [U.viewerA, T_A], [U.profilsiz, T_A], [U.yoneticiC, T_C]] as const) {
      expect((await hata(() => ac(sub, kiraci, CARI_BASLIK())))?.kod, sub).toBe('42501')
    }
    // satış paketi var, cari paketi YOK (T_B): teklif açma kapısı geçer ama cari yoluna ve yeni cari işlevine girilemez; eski yol açık
    expect((await hata(() => ac(U.yoneticiB, T_B, CARI_BASLIK({ cari_id: CARI_B }))))?.kod).toBe('42501')
    expect((await hata(() => cariOlustur(U.yoneticiB, T_B, { unvan: 'X' }, undefined)))?.kod).toBe('42501')
    expect(await tabloSayilari()).toEqual(once)
    expect((await teklif(await ac(U.yoneticiB, T_B, ESKI_BASLIK(), [KALEM({ product_id: P_B1 })]))).cari_id).toBeNull()
    // teklif alanında ekle işaretli firma rolü cari yoluna GİREBİLİR (teklif alanı hem satış hem cari modülüne eşlidir: cari okuma yetkisi alandan gelir)
    expect((await teklif(await ac(U.firmaEkleA, T_A, CARI_BASLIK()))).cari_id).toBe(CARI_A)
  })

  it('ESKİ YOL korunur: cari_id yok ya da null ise contact_* zorunlu ve aynen yazılır; yeni kolonlar boş; geçerlilik NULL; sorumlu açan', async () => {
    for (const b of [ESKI_BASLIK(), ESKI_BASLIK({ cari_id: null })]) {
      const id = await ac(U.satisA, T_A, b)
      const q = await teklif(id)
      expect(q).toMatchObject({ contact_name: 'Ayse Musteri', contact_email: 'ayse@example.invalid', contact_phone: '0532 000 00 00', currency: 'TRY', cari_id: null, yetkili_id: null, yer_id: null, sales_project_id: null, valid_until: null, teklif_turu: 'satis' })
      expect(await sorumlu(id)).toEqual({ user_id: U.satisA, atayan: U.satisA })
    }
    const once = await tabloSayilari()
    expect((await hata(() => ac(U.satisA, T_A, { contact_name: 'Yalniz Ad' })))?.kod).toBe('22023')
    expect((await hata(() => ac(U.satisA, T_A, ESKI_BASLIK({ currency: 'try' }))))?.kod).toBe('22023')
    expect(await tabloSayilari()).toEqual(once)
    // eski yol 3 harfli herhangi büyük harf para birimini hâlâ kabul eder (davranış değişmedi)
    expect((await teklif(await ac(U.satisA, T_A, ESKI_BASLIK({ currency: 'GBP' })))).currency).toBe('GBP')
  })

  it('atomiklik: ikinci kalem bozuksa başlık, sorumlu ve kalem satırı kalmaz; kalem kuralları cari yolunda da geçerli', async () => {
    const once = await tabloSayilari()
    expect((await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK(), [KALEM(), KALEM({ qty: 0 })])))?.kod).toBe('22023')
    expect((await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK(), [KALEM({ discount_rate: 5 })])))?.kod).toBe('22023')
    expect((await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK(), [KALEM({ product_id: YOK })])))?.kod).toBe('22023')
    expect((await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK(), [])))?.kod).toBe('22023')
    expect(await tabloSayilari()).toEqual(once)
  })

  it('denetim satırı: cari_baglandi ve tür yazılır; ad, e-posta, telefon, cari/yetkili kimliği YAZILMAZ', async () => {
    const id = await ac(U.yoneticiA, T_A, CARI_BASLIK({ yetkili_id: Y1, teklif_turu: 'bakim' }))
    const r = await c.query<{ after: Nesne }>("select after from public.admin_audit_log where row_pk = $1 and action = 'quote_manual_create'", [id])
    expect(r.rows).toHaveLength(1)
    const after = r.rows[0]?.after ?? {}
    expect(after).toMatchObject({ cari_baglandi: true, teklif_turu: 'bakim', source: 'manual', kalem_sayisi: 1, sorumlu_yazildi: true })
    const ham = JSON.stringify(after)
    for (const yasak of ['Ayse', 'example.invalid', '0532', 'Alfa', CARI_A, Y1]) expect(ham, `denetim satirinda '${yasak}'`).not.toContain(yasak)
  })

  it('FK’ler: cari silinemez; yer silinemez; yetkili silinince yalnız yetkili_id NULL olur (kiracı kolonu kalır)', async () => {
    const id = await ac(U.yoneticiA, T_A, CARI_BASLIK({ cari_id: CARI_BOS, yetkili_id: Y_BOSDOLU, yer_id: YER_A2 }))
    expect((await hata(() => c.query('delete from public.cari where id = $1', [CARI_BOS])))?.kod).toBe('23503')
    expect((await hata(() => c.query('delete from public.yer where id = $1', [YER_A2])))?.kod).toBe('23503')
    await c.query('delete from public.cari_yetkili where id = $1', [Y_BOSDOLU])
    const q = await teklif(id)
    expect([q.yetkili_id, q.tenant_id, q.cari_id]).toEqual([null, T_A, CARI_BOS])
    // bileşik FK kiracıyı da zorlar: başka kiracının carisi doğrudan (işlevsiz) yazılamaz
    expect((await hata(() => c.query('update public.venthub_quotes set cari_id = $1 where id = $2', [CARI_B, id])))?.kod).toBe('23503')
    expect((await hata(() => c.query("update public.venthub_quotes set teklif_turu = 'x' where id = $1", [id])))?.kod).toBe('23514')
  })

  it('cari_yetkili_ile_olustur: cari + yetkili tek işlemde; kod tetikten (C-xxxx); cari_finans tohumu; istemcinin kod/kiracı değeri yok sayılır', async () => {
    const r = await cariOlustur(U.satisA, T_A, { unvan: '  Yeni Cari AS  ', tur: 'sahis', vergi_dairesi: 'Merkez', vergi_no: '1234567890', fatura_eposta: 'muhasebe@example.invalid', para: 'USD', kod: 'C-9999', tenant_id: T_B }, { ad: 'Mehmet Yetkili', unvan: 'Mudur', tel: '0532 123 45 67', eposta: 'mehmet@example.invalid' })
    expect(r.kod).toMatch(/^C-\d{4,9}$/)
    expect(r.kod).not.toBe('C-9999')
    const cari = (await c.query<Nesne>('select * from public.cari where id = $1', [r.cari_id])).rows[0] as Nesne
    expect(cari).toMatchObject({ tenant_id: T_A, unvan: 'Yeni Cari AS', tur: 'sahis', vergi_dairesi: 'Merkez', vergi_no: '1234567890', fatura_eposta: 'muhasebe@example.invalid', para: 'USD', pasif: false })
    const y = (await c.query<Nesne>('select * from public.cari_yetkili where id = $1', [r.yetkili_id])).rows[0] as Nesne
    expect(y).toMatchObject({ tenant_id: T_A, cari_id: r.cari_id, ad: 'Mehmet Yetkili', birincil: true, eposta: 'mehmet@example.invalid' })
    expect((await c.query<{ n: number }>('select count(*)::int as n from public.cari_finans where cari_id = $1', [r.cari_id])).rows[0]?.n).toBe(1)
    // yeni cari teklifte kullanılabilir (uçtan uca)
    const q = await teklif(await ac(U.satisA, T_A, CARI_BASLIK({ cari_id: r.cari_id as string })))
    expect([q.cari_id, q.contact_name, q.currency]).toEqual([r.cari_id, 'Mehmet Yetkili', 'USD'])
  })

  it('cari_yetkili_ile_olustur: yetkilisiz ve yönetici ile çalışır; ardışık kodlar farklıdır', async () => {
    const a = await cariOlustur(U.yoneticiA, T_A, { unvan: 'Yetkilisiz Cari' }, undefined)
    const b = await cariOlustur(U.yoneticiA, T_A, { unvan: 'Yetkilisiz Cari 2' }, undefined)
    expect(a.yetkili_id).toBeNull()
    expect(a.kod).not.toBe(b.kod)
    expect((await c.query<{ n: number }>('select count(*)::int as n from public.cari_yetkili where cari_id = $1', [a.cari_id])).rows[0]?.n).toBe(0)
  })

  it('cari_yetkili_ile_olustur: geçersiz girdi 22023 ve YARIM KAYIT KALMAZ (cari de yazılmaz); yetkisizler 42501', async () => {
    const cariOnce = await say('cari')
    const yetkiliOnce = await say('cari_yetkili')
    const kotu: Array<[string, unknown, unknown]> = [
      ['unvan yok', {}, undefined],
      ['unvan bos', { unvan: '   ' }, undefined],
      ['unvan 201', { unvan: 'x'.repeat(201) }, undefined],
      ['tur gecersiz', { unvan: 'X', tur: 'kamu' }, undefined],
      ['vergi_no 9 hane', { unvan: 'X', vergi_no: '123456789' }, undefined],
      ['para GBP', { unvan: 'X', para: 'GBP' }, undefined],
      ['fatura_eposta bozuk', { unvan: 'X', fatura_eposta: 'bozuk' }, undefined],
      ['cari dizi', [], undefined],
      ['yetkili bos nesne', { unvan: 'X' }, {}],
      ['yetkili tel kisa', { unvan: 'X' }, { ad: 'A', tel: '123' }],
      ['yetkili eposta bozuk', { unvan: 'X' }, { ad: 'A', eposta: 'bozuk' }],
      ['yetkili metin degil', { unvan: 'X' }, { ad: 5 }],
      ['yetkili dizi', { unvan: 'X' }, []],
    ]
    for (const [ad, cari, yetkili] of kotu) expect((await hata(() => cariOlustur(U.satisA, T_A, cari, yetkili)))?.kod, ad).toBe('22023')
    for (const [sub, kiraci] of [[U.depoA, T_A], [U.musteriA, T_A], [U.viewerA, T_A], [U.profilsiz, T_A], [U.yoneticiC, T_C]] as const) {
      expect((await hata(() => cariOlustur(sub, kiraci, { unvan: 'X' }, undefined)))?.kod, sub).toBe('42501')
    }
    expect(await say('cari')).toBe(cariOnce)
    expect(await say('cari_yetkili')).toBe(yetkiliOnce)
  })

  it('denetim karakterleri (C0, DEL, C1) iletişim adında boşluğa çevrilir; yalnız denetim karakterinden oluşan yetkili adı cari unvanına düşer', async () => {
    const a = await teklif(await ac(U.yoneticiA, T_A, CARI_BASLIK({ cari_id: CARI_CTRL, yetkili_id: Y_CTRL })))
    expect(a.contact_name).toBe('Ali Veli')
    const b = await teklif(await ac(U.yoneticiA, T_A, CARI_BASLIK({ cari_id: CARI_CTRL, yetkili_id: Y_CTRL2 })))
    expect(b.contact_name).toBe('Kontrol Cari')
    for (const q of [a, b]) {
      const kodlar = Array.from(String(q.contact_name), (ch) => ch.charCodeAt(0))
      expect(kodlar.some((k) => k < 32 || (k >= 127 && k <= 159))).toBe(false)
    }
  })

  it('e-posta NULL güvenliği: elle teklif e-postasız yazılır; talep kaynaklı satır e-postasız YAZILAMAZ (23514); yetkili carisiz YAZILAMAZ (23514)', async () => {
    const id = await ac(U.yoneticiA, T_A, CARI_BASLIK({ cari_id: CARI_BOS }))
    expect((await teklif(id)).contact_email).toBeNull()
    for (const kaynak of ['pdp', 'cart', 'project']) {
      const h = await hata(() => c.query("insert into public.venthub_quotes (source, status, tenant_id, contact_name, contact_email, contact_phone) values ($1, 'requested', $2, 'x', null, '0')", [kaynak, T_A]))
      expect(h?.kod, kaynak).toBe('23514')
    }
    const eski = await ac(U.satisA, T_A, ESKI_BASLIK())
    expect((await hata(() => c.query('update public.venthub_quotes set yetkili_id = $1 where id = $2', [Y1, eski])))?.kod).toBe('23514')
    // eski yol e-postayı ZORUNLU tutmaya devam eder
    expect((await hata(() => ac(U.satisA, T_A, { contact_name: 'Ad', contact_phone: '0532 000 00 00' })))?.kod).toBe('22023')
  })

  it('e-postasız teklif: yayım ÇALIŞIR (dönüş sözleşmesi aynı), kabul kodu istemi adres_yok ile reddedilir ve gönderim sayacı DEĞİŞMEZ; e-postalı teklifte aynı istem tamam döner', async () => {
    const OZET_BOS = 'a'.repeat(64)
    const OZET_DOLU = 'b'.repeat(64)
    const KOD = 'c'.repeat(64)
    const bos = await ac(U.yoneticiA, T_A, CARI_BASLIK({ cari_id: CARI_BOS }))
    const dolu = await ac(U.yoneticiA, T_A, CARI_BASLIK({ cari_id: CARI_A }))
    for (const id of [bos, dolu]) {
      await olarak(U.yoneticiA, T_A, () => c.query("select public.admin_publish_quote($1::uuid, now() + interval '30 days', 'TRY')", [id]))
      const q = await teklif(id)
      expect(q.status).toBe('quoted')
      expect(q.quote_no).toMatch(/\S/)
    }
    expect((await teklif(bos)).contact_email).toBeNull()
    await c.query('set session_replication_role = replica')
    await c.query("insert into public.teklif_kabul_belirteci (tenant_id, quote_id, revision_no, belirtec_ozeti, son_kullanma) values ($1, $2, 1, $3, now() + interval '1 day'), ($1, $4, 1, $5, now() + interval '1 day')", [T_A, bos, OZET_BOS, dolu, OZET_DOLU])
    await c.query('set session_replication_role = origin')
    const sayac = async (ozet: string): Promise<Nesne> => (await c.query<Nesne>('select gonderim_sayisi, son_gonderim from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [ozet])).rows[0] as Nesne
    const r1 = await c.query<{ sonuc: string; adres: string | null }>("select * from public.teklif_kabul_kod_ver($1::uuid, $2, 'kabul', $3, 'eposta')", [T_A, OZET_BOS, KOD])
    expect(r1.rows[0]).toEqual({ sonuc: 'adres_yok', adres: null })
    expect(await sayac(OZET_BOS)).toEqual({ gonderim_sayisi: 0, son_gonderim: null })
    expect((await c.query<{ n: number }>('select count(*)::int as n from public.teklif_kabul_kod where belirtec_id in (select id from public.teklif_kabul_belirteci where belirtec_ozeti = $1)', [OZET_BOS])).rows[0]?.n).toBe(0)
    const r2 = await c.query<{ sonuc: string; adres: string | null }>("select * from public.teklif_kabul_kod_ver($1::uuid, $2, 'kabul', $3, 'eposta')", [T_A, OZET_DOLU, KOD])
    expect(r2.rows[0]?.sonuc).toBe('tamam')
    expect((await sayac(OZET_DOLU)).gonderim_sayisi).toBe(1)
  })

  it('migration ikinci kez hatasız uygulanır (veri ve davranış değişmez)', async () => {
    const once = await tabloSayilari()
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(await tabloSayilari()).toEqual(once)
    expect((await teklif(await ac(U.yoneticiA, T_A, CARI_BASLIK()))).cari_id).toBe(CARI_A)
  })

  it('geri alma: e-postasız teklif varken DURUR (hiçbir şey değişmez); sonra yeni işlev, dört kolon ve kısıtlar düşer, NOT NULL döner; elle teklif işlevi önceki gövdeye döner; migration yeniden uygulanır', async () => {
    const bos = (await c.query<{ n: number }>('select count(*)::int as n from public.venthub_quotes where contact_email is null')).rows[0]?.n ?? 0
    expect(bos).toBeGreaterThan(0)
    const durdu = await hata(() => c.query(lf(YOL.geri)))
    await c.query('rollback').catch(() => undefined)
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(durdu?.kod).toBe('P0001')
    expect((await c.query<{ n: number }>("select count(*)::int as n from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quotes' and column_name = 'cari_id'")).rows[0]?.n).toBe(1)
    // e-postasız satırlar (işletme kararıyla) kaldırılır; sonra geri alma geçer
    await c.query('delete from public.venthub_quotes where contact_email is null')
    await c.query(lf(YOL.geri))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await c.query<{ is_nullable: string }>("select is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quotes' and column_name = 'contact_email'")).rows[0]?.is_nullable).toBe('NO')
    expect((await c.query<{ n: number }>("select count(*)::int as n from pg_constraint where conrelid = 'public.venthub_quotes'::regclass and conname in ('venthub_quotes_yetkili_cari_ck', 'venthub_quotes_contact_email_ck')")).rows[0]?.n).toBe(0)
    const kol = await c.query<{ n: number }>("select count(*)::int as n from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quotes' and column_name in ('cari_id', 'yetkili_id', 'yer_id', 'teklif_turu')")
    expect(kol.rows[0]?.n).toBe(0)
    expect((await c.query<{ r: string | null }>("select to_regprocedure('public.cari_yetkili_ile_olustur(jsonb, jsonb)')::text as r")).rows[0]?.r).toBeNull()
    expect(await govde('public.quote_manual_taslak_olustur(jsonb, jsonb)')).toBe(oncekiGovde)
    // önceki gövdede cari yolu yok: cari_id'li başlık contact_name eksikliğinden 22023 verir; eski yol çalışır
    expect((await hata(() => ac(U.yoneticiA, T_A, CARI_BASLIK())))?.kod).toBe('22023')
    expect(await ac(U.satisA, T_A, ESKI_BASLIK())).toMatch(/^[0-9a-f-]{36}$/)
    // yetkiler geri alma sonrasında da kapalı/açık doğru
    const g = await c.query<{ anon: boolean; auth: boolean }>("select has_function_privilege('anon', 'public.quote_manual_taslak_olustur(jsonb, jsonb)', 'execute') as anon, has_function_privilege('authenticated', 'public.quote_manual_taslak_olustur(jsonb, jsonb)', 'execute') as auth")
    expect(g.rows[0]).toEqual({ anon: false, auth: true })
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await teklif(await ac(U.yoneticiA, T_A, CARI_BASLIK()))).cari_id).toBe(CARI_A)
  })
})
