// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-HESAP-TALEPLER-PG-1 · ALT-392: `hesap_taleplerim()` DAVRANIŞI gerçek Postgres'te.
 *
 * `hesap-talepler.test.ts` migration METNİNİ okur; bu dosya migration'ı STS-46 üstüne OLDUĞU GİBİ uygular ve ölçer:
 *   - müşteri YALNIZ kendi talebini görür (kullanici_id = auth.uid()); başka kullanıcının, başka kiracının ve sahipsiz (NULL) talepler dönmez;
 *   - oturumsuz (anon) çağıramaz; parametre YOKTUR (kimlik gövdeden verilemez);
 *   - sonuç kolonları SABİTTİR (kişisel veri ve iç alan çıkmaz); tablo politikası ve grant'leri DEĞİŞMEDİ (müşteri tabloyu doğrudan okuyamaz);
 *   - ürün sayısı ve adedi bozuk JSON'a dayanıklıdır; liste en çok 100 satırdır ve `toplam` gerçek sayıdır;
 *   - migration ikinci kez hatasız uygulanır; geri alma kolonu, indeksi ve fonksiyonu kaldırır, yeniden uygulanır.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Geçici veritabanı açar ve siler; adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR
 * (CI: `.github/workflows/siparis-tetik-pg.yml`, `VENTHUB_TEST_PG_ZORUNLU=1`).
 * ⚠SINIRLAR: Supabase taklidi (auth.uid() claim okur; PostgREST ve JWT kancası yok); tablo sahibi süper kullanıcı (FORCE RLS ölçülemez);
 * tabandan yalnız tenants/user_profiles/jwt_tenant_id çekilir. Migration'ın CONCURRENTLY kolu işlem dışı koşar: dosya üç parçaya bölünüp ayrı sorgularla uygulanır.
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-09_public_schema.sql'),
  erp1a: path.join(KOK, 'supabase/migrations/20261214083243_erp1a_yetki_ayar.sql'),
  sts46: path.join(KOK, 'supabase/migrations/20261222100000_sts46_satis_talep.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261224120000_hesap_talepler.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261224120000_hesap_talepler.geri-al.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

const T1 = '00000000-0000-4000-8000-0000000000c1'
const T2 = '00000000-0000-4000-8000-0000000000c2'
const U = {
  ayse: '00000000-0000-4000-8000-0000000002a1',
  mehmet: '00000000-0000-4000-8000-0000000002a2',
  bos: '00000000-0000-4000-8000-0000000002a3',
  digerKiraci: '00000000-0000-4000-8000-0000000002a4',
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
    fonksiyon('jwt_tenant_id'),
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
    `insert into public.tenants (id, name) values ('${T1}', 'hesap-talepler-pg-t1'), ('${T2}', 'hesap-talepler-pg-t2');`,
  ].join('\n')
}

const TOHUM_SQL = `
insert into auth.users (id, email) select u, u::text || '@golge.invalid' from unnest(array[${Object.values(U).map((u) => `'${u}'::uuid`).join(',')}]) as u;
insert into public.user_profiles (id, role, tenant_id) values
  ('${U.ayse}', 'user', '${T1}'), ('${U.mehmet}', 'user', '${T1}'), ('${U.bos}', 'user', '${T1}'), ('${U.digerKiraci}', 'user', '${T2}');
`

/** Migration dosyası üç parçadır (A kolon, B indeks CONCURRENTLY, C işlem): CONCURRENTLY işlem bloğunda koşamaz, parçalar ayrı sorgulanır. */
function migrasyonParcalari(): string[] {
  const sql = lf(YOL.mig)
  const [onsoz, geri] = sql.split(/^-- B\) /m)
  const [b, c] = (geri ?? '').split(/^-- C\) /m)
  if (onsoz === undefined || b === undefined || c === undefined) throw new Error('migration A/B/C parcalarina bolunemedi')
  const [bDo, bIndeks] = b.split(/^create index concurrently/m)
  if (bDo === undefined || bIndeks === undefined) throw new Error('B parcasi DO ve CREATE INDEX CONCURRENTLY olarak bolunemedi')
  return [`-- A) ${onsoz.replace(/^[\s\S]*?-- A\) /, '')}`, `-- B) ${bDo}`, `create index concurrently${bIndeks}`, `-- C) ${c}`]
}

const URUN = (adet: string) => `{"sku":"X-${adet}","adet":${adet}}`

describe.skipIf(!URL_)("INV-HESAP-TALEPLER-PG-1 · hesap_taleplerim() gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const AD = `vh_golge_hesap_talepler_${Date.now().toString(36)}_${process.pid}`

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
  async function olarak<T>(rol: 'anon' | 'authenticated', sub: string | null, kiraci: string | null, f: () => Promise<T>): Promise<T> {
    await c.query('begin')
    try {
      await c.query(`set local role ${rol}`)
      if (sub !== null) {
        const claims = { sub, role: rol, ...(kiraci === null ? {} : { app_metadata: { tenant_id: kiraci } }) }
        await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)])
      }
      return await f()
    } finally {
      await c.query('rollback')
    }
  }

  type Satir = { id: string; tur: string; durum: string; created_at: Date; urun_sayisi: number; urun_adedi: number; toplam: number }
  const liste = (sub: string | null, kiraci: string | null = T1): Promise<Satir[]> =>
    olarak('authenticated', sub, kiraci, async () => (await c.query<Satir>('select * from public.hesap_taleplerim()')).rows)

  /** Süper kullanıcı olarak talep ekler (RLS atlanır; gerçek yazıcı PR-B'nin Edge ucudur). */
  async function talepEkle(kiraci: string, kullanici: string | null, ek: { tur?: string; durum?: string; urunler?: string; zaman?: string } = {}): Promise<string> {
    const r = await c.query<{ id: string }>(
      `insert into public.satis_talep (tenant_id, kullanici_id, tur, yol, durum, ad, eposta, telefon, ihtiyac, urunler, kvkk_aydinlatma_surumu, kvkk_onay_zamani, saklama_bitis, created_at)
       values ($1, $2, $3, 'b', $4, 'Ad Soyad', 'kisi@ornek.invalid', '5550000000', 'gizli ihtiyac metni', $5::jsonb, 'test-1', now(), now() + interval '24 months', coalesce($6::timestamptz, now()))
       returning id`,
      [kiraci, kullanici, ek.tur ?? 'teklif', ek.durum ?? 'alindi', ek.urunler ?? '[]', ek.zaman ?? null],
    )
    return r.rows[0]?.id ?? ''
  }

  let ayse1 = ''
  let ayse2 = ''
  let mehmet1 = ''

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
    for (const parca of migrasyonParcalari()) await c.query(parca)
    await c.query('reset statement_timeout; reset lock_timeout')
    await c.query(TOHUM_SQL)
    // Ayşe: iki talep (biri ürünlü, biri ihtiyaç metinli), Mehmet: bir talep; sahipsiz (NULL) ve başka kiracıdaki talepler
    ayse1 = await talepEkle(T1, U.ayse, { durum: 'teklif_gonderildi', urunler: `[${URUN('2')},${URUN('3')}]`, zaman: '2026-12-20T10:00:00Z' })
    ayse2 = await talepEkle(T1, U.ayse, { tur: 'geri-arama', zaman: '2026-12-22T10:00:00Z' })
    mehmet1 = await talepEkle(T1, U.mehmet, { urunler: `[${URUN('5')}]` })
    await talepEkle(T1, null)
    await talepEkle(T2, U.ayse)
    await talepEkle(T2, U.digerKiraci)
  }, 120_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    await yonetim?.query(`drop database if exists "${AD}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  it('müşteri YALNIZ kendi taleplerini görür, en yeni önce; ürün sayısı ve adedi hesaplanır; toplam gerçek sayıdır', async () => {
    const satirlar = await liste(U.ayse)
    expect(satirlar.map((s) => s.id)).toEqual([ayse2, ayse1])
    expect(satirlar.map((s) => ({ tur: s.tur, durum: s.durum, sayi: s.urun_sayisi, adet: s.urun_adedi, toplam: s.toplam }))).toEqual([
      { tur: 'geri-arama', durum: 'alindi', sayi: 0, adet: 0, toplam: 2 },
      { tur: 'teklif', durum: 'teklif_gonderildi', sayi: 2, adet: 5, toplam: 2 },
    ])
    expect((await liste(U.mehmet)).map((s) => s.id)).toEqual([mehmet1])
  })

  it('başka kullanıcının, başka kiracının ve sahipsiz (NULL) talepleri dönmez; talebi olmayan boş liste alır', async () => {
    expect(await liste(U.bos)).toEqual([])
    expect(await liste(U.digerKiraci)).toEqual([])
    // Ayşe'nin T2'deki talebi: kiracı claim'i T1 iken görünmez; claim T2 iken yalnız o kiracının kendi talebi görünür
    expect(await liste(U.ayse, T1)).toHaveLength(2)
    expect(await liste(U.ayse, T2)).toHaveLength(1)
    const sahipsiz = await c.query<{ n: string }>('select count(*) as n from public.satis_talep where kullanici_id is null')
    expect(Number(sahipsiz.rows[0]?.n)).toBe(1)
  })

  it('oturumsuz çağrı: claim yok → boş liste; anon rolü fonksiyonu ÇAĞIRAMAZ (42501)', async () => {
    expect(await liste(null)).toEqual([])
    const anon = await kod(() => olarak('anon', U.ayse, T1, () => c.query('select * from public.hesap_taleplerim()')))
    expect(anon).toBe('42501')
  })

  it('kimlik parametreyle verilemez: kullanıcı kimliği alan bir çağrı biçimi YOKTUR (42883)', async () => {
    const e = await kod(() => olarak('authenticated', U.mehmet, T1, () => c.query('select * from public.hesap_taleplerim($1::uuid)', [U.ayse])))
    expect(e).toBe('42883')
    const yetkiler = await c.query<{ n: string }>("select count(*) as n from pg_proc where proname = 'hesap_taleplerim' and pronargs <> 0")
    expect(Number(yetkiler.rows[0]?.n)).toBe(0)
  })

  it('çıktı kolonları SABİTTİR: kişisel veri ve iç alanlar yok', async () => {
    const satirlar = await liste(U.ayse)
    expect(Object.keys(satirlar[0] ?? {}).sort()).toEqual(['created_at', 'durum', 'id', 'toplam', 'tur', 'urun_adedi', 'urun_sayisi'])
    const yasak = ['eposta', 'telefon', 'ad', 'firma', 'ek_not', 'ihtiyac', 'urunler', 'red_nedeni', 'bildirim_durumu', 'saklama_bitis', 'kvkk_aydinlatma_surumu', 'kvkk_onay_zamani', 'tenant_id', 'kullanici_id']
    expect(Object.keys(satirlar[0] ?? {}).filter((k) => yasak.includes(k))).toEqual([])
    expect(JSON.stringify(satirlar)).not.toContain('gizli ihtiyac metni')
    expect(JSON.stringify(satirlar)).not.toContain('kisi@ornek.invalid')
  })

  it('tablo politikası ve grant değişmedi: müşteri tabloyu DOĞRUDAN okuyamaz (RLS: panel rolü ister), RPC tek yoldur', async () => {
    const dogrudan = await olarak('authenticated', U.ayse, T1, async () => (await c.query<{ n: string }>('select count(*) as n from public.satis_talep')).rows[0]?.n)
    expect(Number(dogrudan)).toBe(0)
    const yetki = await c.query<{ s: boolean; i: boolean; u: boolean; d: boolean }>(
      `select has_table_privilege('authenticated', 'public.satis_talep', 'SELECT') as s, has_table_privilege('authenticated', 'public.satis_talep', 'INSERT') as i,
              has_table_privilege('authenticated', 'public.satis_talep', 'UPDATE') as u, has_table_privilege('authenticated', 'public.satis_talep', 'DELETE') as d`,
    )
    expect(yetki.rows[0]).toEqual({ s: true, i: false, u: false, d: false })
    expect((await c.query<{ s: boolean }>("select has_table_privilege('anon', 'public.satis_talep', 'SELECT') as s")).rows[0]?.s).toBe(false)
    // yeni kolona müşteri yazamaz
    expect(await kod(() => olarak('authenticated', U.ayse, T1, () => c.query("update public.satis_talep set kullanici_id = '" + U.mehmet + "'")))).toBe('42501')
  })

  it('ACL: PUBLIC ve anon KAPALI, authenticated AÇIK; fonksiyon DEFINER ve search_path sabit', async () => {
    const r = await c.query<{ anon: boolean; auth: boolean; public_acik: boolean; definer: boolean; yol: string[] | null }>(
      `select has_function_privilege('anon', 'public.hesap_taleplerim()', 'EXECUTE') as anon,
              has_function_privilege('authenticated', 'public.hesap_taleplerim()', 'EXECUTE') as auth,
              exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = 'public.hesap_taleplerim()'::regprocedure and a.grantee = 0) as public_acik,
              (select prosecdef from pg_proc where oid = 'public.hesap_taleplerim()'::regprocedure) as definer,
              (select proconfig from pg_proc where oid = 'public.hesap_taleplerim()'::regprocedure) as yol`,
    )
    expect(r.rows[0]).toEqual({ anon: false, auth: true, public_acik: false, definer: true, yol: ['search_path=pg_catalog, public'] })
  })

  it('bozuk ürün JSON\'u: sayısal olmayan, ondalıklı, çok büyük adet ve nesne olmayan öğe toplamı bozmaz', async () => {
    const id = await talepEkle(T1, U.bos, { urunler: `[{"adet":"x"},{"adet":3},{"adet":2.5},"metin",null,{"adet":1000000},{"sku":"yok"},{"adet":"7"}]` })
    const satirlar = await liste(U.bos)
    expect(satirlar.map((s) => ({ id: s.id, sayi: s.urun_sayisi, adet: s.urun_adedi }))).toEqual([{ id, sayi: 8, adet: 10 }])
    await c.query('delete from public.satis_talep where id = $1', [id])
  })

  it('liste en çok 100 satırdır, en yeni önce; toplam GERÇEK sayıdır', async () => {
    await c.query(
      `insert into public.satis_talep (tenant_id, kullanici_id, tur, yol, ad, eposta, ihtiyac, urunler, kvkk_aydinlatma_surumu, kvkk_onay_zamani, saklama_bitis, created_at)
       select $1, $2, 'teklif', 'b', 'Ad', 'a@b.invalid', 'x', '[]', 'test-1', now(), now() + interval '24 months', timestamptz '2026-01-01' + (g || ' minutes')::interval
         from generate_series(1, 105) g`,
      [T1, U.bos],
    )
    const satirlar = await liste(U.bos)
    expect(satirlar).toHaveLength(100)
    expect(new Set(satirlar.map((s) => s.toplam))).toEqual(new Set([105]))
    expect(satirlar[0]?.created_at.getTime()).toBeGreaterThan(satirlar[99]?.created_at.getTime() ?? 0)
    await c.query('delete from public.satis_talep where kullanici_id = $1', [U.bos])
  })

  it('migration ikinci kez hatasız uygulanır (idempotent) ve indeks geçerlidir', async () => {
    for (const parca of migrasyonParcalari()) await c.query(parca)
    await c.query('reset statement_timeout; reset lock_timeout')
    expect((await liste(U.ayse)).length).toBe(2)
    const i = await c.query<{ indisvalid: boolean; kismi: boolean }>(
      "select indisvalid, indpred is not null as kismi from pg_index where indexrelid = 'public.satis_talep_kullanici_zaman_idx'::regclass",
    )
    expect(i.rows[0]).toEqual({ indisvalid: true, kismi: true })
  })

  it('geri alma: fonksiyon, indeks ve kolon kalkar; talep satırları KALIR; yeniden uygulanır', async () => {
    const once = Number((await c.query<{ n: string }>('select count(*) as n from public.satis_talep')).rows[0]?.n)
    await c.query(lf(YOL.geri))
    const sonra = await c.query<{ f: string | null; i: string | null; k: number }>(
      `select to_regprocedure('public.hesap_taleplerim()')::text as f, to_regclass('public.satis_talep_kullanici_zaman_idx')::text as i,
              (select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'satis_talep' and column_name = 'kullanici_id') as k`,
    )
    expect(sonra.rows[0]).toEqual({ f: null, i: null, k: 0 })
    expect(Number((await c.query<{ n: string }>('select count(*) as n from public.satis_talep')).rows[0]?.n)).toBe(once)
    for (const parca of migrasyonParcalari()) await c.query(parca)
    await c.query('reset statement_timeout; reset lock_timeout')
    const yeniden = await c.query<{ f: string | null }>("select to_regprocedure('public.hesap_taleplerim()')::text as f")
    expect(yeniden.rows[0]?.f).toBe('hesap_taleplerim()')
  })
})
