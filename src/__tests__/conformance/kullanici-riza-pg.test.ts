// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-KULLANICI-RIZA-PG-1 · ALT-399: `kullanici_riza` defteri ve `riza_ver` / `riza_geri_al` / `riza_durumum` DAVRANIŞI gerçek Postgres'te.
 *
 * `kullanici-riza.test.ts` migration METNİNİ okur; bu dosya migration'ı taban şemanın (tenants, user_profiles, jwt_tenant_id) üstüne OLDUĞU GİBİ uygular ve ölçer:
 *   - müşteri YALNIZ kendi rızasını görür ve yazar (auth.uid()); başka kullanıcının ve başka kiracının kaydı dönmez; kimlik parametreyle verilemez;
 *   - oturumsuz (anon) üç işlevi de ÇAĞIRAMAZ (42501); authenticated ama kimliksiz (auth.uid() NULL) çağrı 42501 ile reddedilir (sessiz boş sonuç değil);
 *   - müşteri tabloya DOĞRUDAN hiçbir şey yapamaz (SELECT/INSERT/UPDATE/DELETE 42501); defter yalnız-ekleme: geri çekme yeni satırdır;
 *   - zaman sunucudadır (verildi_at = clock_timestamp()); geri çekme satırı geri çekilen rızanın metin sürümü ve özetini taşır;
 *   - idempotent: aynı rızayı ikinci kez vermek ya da verilmemiş rızayı geri çekmek satır eklemez; iki eşzamanlı çağrı tek satır üretir;
 *   - CHECK kısıtları (tür, kaynak, olay, metin kanıtı, özet biçimi) kendi adıyla ret verir; migration ikinci kez hatasız uygulanır; geri alma her şeyi kaldırır.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Geçici veritabanı açar ve siler; adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR.
 * ⚠SINIRLAR: Supabase taklidi (auth.uid() claim okur; PostgREST ve JWT kancası yok); tablo sahibi süper kullanıcı (FORCE RLS ölçülemez);
 * tabandan yalnız tenants/user_profiles/jwt_tenant_id çekilir; gerçek Supabase'te `anon`/`authenticated` varsayılan yetkileri baseline'daki 12 ALTER DEFAULT PRIVILEGES ile taklit edilir.
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-09_public_schema.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261224130000_kullanici_riza.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261224130000_kullanici_riza.geri-al.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

const T1 = '00000000-0000-4000-8000-0000000000d1'
const T2 = '00000000-0000-4000-8000-0000000000d2'
const U = {
  ayse: '00000000-0000-4000-8000-0000000003a1',
  mehmet: '00000000-0000-4000-8000-0000000003a2',
  es: '00000000-0000-4000-8000-0000000003a3',
  digerKiraci: '00000000-0000-4000-8000-0000000003a4',
}
const HASH_A = 'a'.repeat(64)
const HASH_B = 'b'.repeat(64)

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
    `insert into public.tenants (id, name) values ('${T1}', 'riza-pg-t1'), ('${T2}', 'riza-pg-t2');`,
  ].join('\n')
}

const TOHUM_SQL = `
insert into auth.users (id, email) select u, u::text || '@golge.invalid' from unnest(array[${Object.values(U).map((u) => `'${u}'::uuid`).join(',')}]) as u;
insert into public.user_profiles (id, role, tenant_id) values
  ('${U.ayse}', 'user', '${T1}'), ('${U.mehmet}', 'user', '${T1}'), ('${U.es}', 'user', '${T1}'), ('${U.digerKiraci}', 'user', '${T2}');
`

type Durum = { tur: string; verildi: boolean; zaman: Date; metin_surumu: string | null; kaynak: string }

describe.skipIf(!URL_)("INV-KULLANICI-RIZA-PG-1 · kullanici_riza ve rıza işlevleri gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const AD = `vh_golge_kullanici_riza_${Date.now().toString(36)}_${process.pid}`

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

  /** Rol ve claim ile tek işlemlik çalıştırma (istemci `k`, verilmezse ortak bağlantı); `kalici` doğruysa işlem onaylanır, değilse geri alınır. */
  async function olarak<T>(
    rol: 'anon' | 'authenticated',
    sub: string | null,
    kiraci: string | null,
    f: (k: Client) => Promise<T>,
    secenek: { k?: Client; kalici?: boolean } = {},
  ): Promise<T> {
    const k = secenek.k ?? c
    await k.query('begin')
    let tamam = false
    try {
      await k.query(`set local role ${rol}`)
      if (sub !== null) {
        const claims = { sub, role: rol, ...(kiraci === null ? {} : { app_metadata: { tenant_id: kiraci } }) }
        await k.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)])
      }
      const sonuc = await f(k)
      tamam = true
      return sonuc
    } finally {
      await k.query(tamam && secenek.kalici === true ? 'commit' : 'rollback')
    }
  }

  const ver = (sub: string | null, kiraci: string | null = T1, tur = 'sepet_hatirlatma', surum = 'v1', hash = HASH_A, kaynak = 'hesap', secenek: { k?: Client; kalici?: boolean } = {}) =>
    olarak('authenticated', sub, kiraci, async (k) => (await k.query<Durum>('select * from public.riza_ver($1, $2, $3, $4)', [tur, surum, hash, kaynak])).rows, secenek)
  const geriAl = (sub: string | null, kiraci: string | null = T1, tur = 'sepet_hatirlatma', secenek: { k?: Client; kalici?: boolean } = {}) =>
    olarak('authenticated', sub, kiraci, async (k) => (await k.query<Durum>('select * from public.riza_geri_al($1)', [tur])).rows, secenek)
  const durum = (sub: string | null, kiraci: string | null = T1) =>
    olarak('authenticated', sub, kiraci, async (k) => (await k.query<Durum>('select * from public.riza_durumum()')).rows)

  /** Süper kullanıcı olarak defterin ham hâli (RLS ve yetki atlanır). */
  const defter = async (kullanici: string) =>
    (
      await c.query<{ id: string; tur: string; verildi_at: Date | null; geri_alindi_at: Date | null; metin_surumu: string | null; metin_hash: string | null; kaynak: string; tenant_id: string }>(
        'select id, tur, verildi_at, geri_alindi_at, metin_surumu, metin_hash, kaynak, tenant_id from public.kullanici_riza where user_id = $1 order by id',
        [kullanici],
      )
    ).rows
  const temizle = async (kullanici: string) => void (await c.query('delete from public.kullanici_riza where user_id = $1', [kullanici]))

  async function migrasyon(): Promise<void> {
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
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
    await migrasyon()
    await c.query(TOHUM_SQL)
  }, 120_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    await yonetim?.query(`drop database if exists "${AD}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  it('rıza verme: güncel durum "verildi"; zaman SUNUCU clock_timestamp() değeridir (çağrıdan önce ve sonra okunan sunucu saatinin arasında); defterde tek satır, kanıt alanları dolu', async () => {
    const sonuc = await olarak('authenticated', U.ayse, T1, async (k) => {
      const once = (await k.query<{ n: Date }>('select clock_timestamp() as n')).rows[0]?.n
      const r = await k.query<Durum>('select * from public.riza_ver($1, $2, $3, $4)', ['sepet_hatirlatma', 'sepet-v1', HASH_A, 'hesap'])
      const sonra = (await k.query<{ n: Date }>('select clock_timestamp() as n')).rows[0]?.n
      return { satirlar: r.rows, once, sonra }
    }, { kalici: true })
    expect(sonuc.satirlar).toHaveLength(1)
    expect(sonuc.satirlar[0]).toMatchObject({ tur: 'sepet_hatirlatma', verildi: true, metin_surumu: 'sepet-v1', kaynak: 'hesap' })
    // sunucu saati: çağrıdan önceki ve sonraki okuma arasında (işlem başlangıcı now() DEĞİL, kilit sonrası clock_timestamp())
    expect(sonuc.satirlar[0]?.zaman.getTime()).toBeGreaterThanOrEqual(sonuc.once?.getTime() ?? Infinity)
    expect(sonuc.satirlar[0]?.zaman.getTime()).toBeLessThanOrEqual(sonuc.sonra?.getTime() ?? 0)
    const d = await defter(U.ayse)
    expect(d).toHaveLength(1)
    expect(d[0]).toMatchObject({ tur: 'sepet_hatirlatma', geri_alindi_at: null, metin_surumu: 'sepet-v1', metin_hash: HASH_A, kaynak: 'hesap', tenant_id: T1 })
    expect(d[0]?.verildi_at).toBeInstanceOf(Date)
    expect((await durum(U.ayse)).map((s) => [s.tur, s.verildi])).toEqual([['sepet_hatirlatma', true]])
  })

  it('izolasyon: başka kullanıcının ve başka kiracının kaydı dönmez; kaydı olmayan kullanıcı BOŞ liste alır', async () => {
    expect(await durum(U.mehmet)).toEqual([])
    expect(await durum(U.digerKiraci, T2)).toEqual([])
    // Ayşe'nin kaydı T1'dedir: claim T2 iken görünmez
    expect(await durum(U.ayse, T2)).toEqual([])
    expect(await durum(U.ayse, T1)).toHaveLength(1)
    // Mehmet kendi rızasını verince Ayşe'ninkiyle karışmaz
    await ver(U.mehmet, T1, 'sepet_hatirlatma', 'sepet-v1', HASH_B, 'hesap', { kalici: true })
    expect((await durum(U.mehmet)).map((s) => s.verildi)).toEqual([true])
    expect((await defter(U.mehmet))[0]?.metin_hash).toBe(HASH_B)
    expect((await defter(U.ayse))[0]?.metin_hash).toBe(HASH_A)
    await temizle(U.mehmet)
  })

  it('başkasının kaydı YAZMA kararını etkilemez: Mehmet "verildi" iken Ayşe rızasını verebilir; kaydı olmayan Ayşe geri çekince satır eklenmez ve Mehmet\'in kaydı DEĞİŞMEZ', async () => {
    await temizle(U.ayse)
    await temizle(U.mehmet)
    await ver(U.mehmet, T1, 'sepet_hatirlatma', 'sepet-v1', HASH_B, 'hesap', { kalici: true })
    // Ayşe'nin kaydı yok: geri çekme boş döner, deftere Ayşe adına satır girmez (Mehmet'in rıza kanıtı kopyalanmaz)
    expect(await geriAl(U.ayse, T1, 'sepet_hatirlatma', { kalici: true })).toEqual([])
    expect(await defter(U.ayse)).toHaveLength(0)
    // Ayşe rızasını verir: Mehmet'in "verildi" durumu onun yazımını ENGELLEMEZ ve kanıt Ayşe'nin kendi gönderdiğidir
    const r = await ver(U.ayse, T1, 'sepet_hatirlatma', 'sepet-v2', HASH_A, 'hesap', { kalici: true })
    expect(r[0]).toMatchObject({ verildi: true, metin_surumu: 'sepet-v2' })
    expect((await defter(U.ayse)).map((d) => d.metin_hash)).toEqual([HASH_A])
    // Ayşe geri çekince yalnız Ayşe'nin durumu değişir
    await geriAl(U.ayse, T1, 'sepet_hatirlatma', { kalici: true })
    expect((await durum(U.ayse)).map((x) => x.verildi)).toEqual([false])
    expect((await durum(U.mehmet)).map((x) => x.verildi)).toEqual([true])
    expect(await defter(U.mehmet)).toHaveLength(1)
    await temizle(U.ayse)
    await temizle(U.mehmet)
  })

  it('anon üç işlevi de ÇAĞIRAMAZ (42501); kimliksiz authenticated çağrı sessiz boş değil 42501 ile reddedilir', async () => {
    for (const sorgu of ["select * from public.riza_ver('sepet_hatirlatma', 'v1', '" + HASH_A + "', 'hesap')", "select * from public.riza_geri_al('sepet_hatirlatma')", 'select * from public.riza_durumum()']) {
      expect(await kod(() => olarak('anon', U.ayse, T1, (k) => k.query(sorgu))), `anon: ${sorgu}`).toBe('42501')
    }
    // authenticated rolü ama claim yok (auth.uid() NULL): yazan işlevler reddeder
    expect(await kod(() => olarak('authenticated', null, null, (k) => k.query("select * from public.riza_ver('sepet_hatirlatma', 'v1', '" + HASH_A + "', 'hesap')")))).toBe('42501')
    expect(await kod(() => olarak('authenticated', null, null, (k) => k.query("select * from public.riza_geri_al('sepet_hatirlatma')")))).toBe('42501')
    // okuma işlevi kimliksizken satır döndürmez (hata değil: auth.uid() NULL hiçbir satırla eşleşmez)
    expect(await olarak('authenticated', null, null, async (k) => (await k.query('select * from public.riza_durumum()')).rows)).toEqual([])
    // hiçbiri deftere satır eklemedi
    expect(Number((await c.query<{ n: string }>('select count(*) as n from public.kullanici_riza where user_id <> $1', [U.ayse])).rows[0]?.n)).toBe(0)
  })

  it('kimlik parametreyle verilemez: hiçbir işlev kullanıcı/kimlik alan bir parametre taşımaz; fazladan argümanlı çağrı 42883', async () => {
    const r = await c.query<{ proname: string; args: string; adlar: string[] | null }>(
      `select proname, pg_get_function_identity_arguments(oid) as args, proargnames as adlar from pg_proc
        where pronamespace = 'public'::regnamespace and proname in ('riza_ver', 'riza_geri_al', 'riza_durumum') order by proname`,
    )
    expect(r.rows.map((x) => [x.proname, x.args])).toEqual([
      ['riza_durumum', ''],
      ['riza_geri_al', 'p_tur text'],
      ['riza_ver', 'p_tur text, p_metin_surumu text, p_metin_hash text, p_kaynak text'],
    ])
    // OUT kolonları (tur, verildi, ...) da dahil: kullanıcı ya da kimlik adlı bir parametre yok
    expect(r.rows.flatMap((x) => x.adlar ?? []).filter((a) => /user|kullanici|uid|kimlik/i.test(a))).toEqual([])
    expect(await kod(() => olarak('authenticated', U.mehmet, T1, (k) => k.query('select * from public.riza_durumum($1::uuid)', [U.ayse])))).toBe('42883')
    expect(await kod(() => olarak('authenticated', U.mehmet, T1, (k) => k.query('select * from public.riza_geri_al($1, $2::uuid)', ['sepet_hatirlatma', U.ayse])))).toBe('42883')
  })

  it('geri çekme YENİ satırdır: verdi → geri çekti → yine verdi geçmişi korunur; durum her adımda doğru; geri çekme satırı rıza kanıtını taşır', async () => {
    await temizle(U.ayse)
    await ver(U.ayse, T1, 'sepet_hatirlatma', 'sepet-v1', HASH_A, 'hesap', { kalici: true })
    const geri = await geriAl(U.ayse, T1, 'sepet_hatirlatma', { kalici: true })
    expect(geri).toHaveLength(1)
    expect(geri[0]).toMatchObject({ tur: 'sepet_hatirlatma', verildi: false, metin_surumu: 'sepet-v1', kaynak: 'hesap' })
    expect((await durum(U.ayse)).map((s) => s.verildi)).toEqual([false])
    let d = await defter(U.ayse)
    expect(d).toHaveLength(2)
    expect(d[0]).toMatchObject({ geri_alindi_at: null, metin_hash: HASH_A })
    expect(d[1]).toMatchObject({ verildi_at: null, metin_surumu: 'sepet-v1', metin_hash: HASH_A, kaynak: 'hesap' })
    expect(d[1]?.geri_alindi_at).toBeInstanceOf(Date)
    // ilk satır DOKUNULMAZ kaldı (güncellenmedi)
    expect(d[0]?.verildi_at).toBeInstanceOf(Date)
    // yeniden verme: üçüncü satır, yeni metin sürümü
    await ver(U.ayse, T1, 'sepet_hatirlatma', 'sepet-v2', HASH_B, 'odeme', { kalici: true })
    expect((await durum(U.ayse)).map((s) => [s.verildi, s.metin_surumu, s.kaynak])).toEqual([[true, 'sepet-v2', 'odeme']])
    d = await defter(U.ayse)
    expect(d.map((s) => [s.verildi_at !== null, s.geri_alindi_at !== null])).toEqual([[true, false], [false, true], [true, false]])
    await temizle(U.ayse)
  })

  it('idempotent: rızayı ikinci kez vermek ve verilmemiş/zaten geri çekilmiş rızayı geri çekmek satır EKLEMEZ; kaydı olmayan geri çekme boş döner', async () => {
    await temizle(U.ayse)
    expect(await geriAl(U.ayse, T1, 'sepet_hatirlatma', { kalici: true })).toEqual([])
    expect(await defter(U.ayse)).toHaveLength(0)
    await ver(U.ayse, T1, 'sepet_hatirlatma', 'sepet-v1', HASH_A, 'hesap', { kalici: true })
    const ikinci = await ver(U.ayse, T1, 'sepet_hatirlatma', 'sepet-v9', HASH_B, 'odeme', { kalici: true })
    expect(await defter(U.ayse)).toHaveLength(1)
    // mevcut kayıt korunur: ikinci çağrının sürümü yazılmaz, dönen satır güncel (ilk) kayıttır
    expect(ikinci[0]).toMatchObject({ verildi: true, metin_surumu: 'sepet-v1', kaynak: 'hesap' })
    await geriAl(U.ayse, T1, 'sepet_hatirlatma', { kalici: true })
    await geriAl(U.ayse, T1, 'sepet_hatirlatma', { kalici: true })
    expect(await defter(U.ayse)).toHaveLength(2)
    // başka türdeki rıza ayrı izlenir
    // ödeme adımı AYRI TÜR DEĞİL: odeme_rizasi türü yoktur (22023), aynı rıza kaynak=odeme ile yazılır
    expect(await kod(() => ver(U.ayse, T1, 'odeme_rizasi', 'odeme-v1', HASH_B, 'odeme'))).toBe('22023')
    expect((await durum(U.ayse)).map((s) => [s.tur, s.verildi])).toEqual([['sepet_hatirlatma', false]])
    await temizle(U.ayse)
  })

  it('eşzamanlı iki rıza verme tek satır üretir (danışma kilidi); iki bağlantı ayrı işlemde', async () => {
    await temizle(U.es)
    const a = new Client({ connectionString: urlDb(AD) })
    const b = new Client({ connectionString: urlDb(AD) })
    await Promise.all([a.connect(), b.connect()])
    try {
      const [ra, rb] = await Promise.all([
        ver(U.es, T1, 'sepet_hatirlatma', 'sepet-v1', HASH_A, 'hesap', { k: a, kalici: true }),
        ver(U.es, T1, 'sepet_hatirlatma', 'sepet-v1', HASH_A, 'hesap', { k: b, kalici: true }),
      ])
      expect(ra[0]?.verildi).toBe(true)
      expect(rb[0]?.verildi).toBe(true)
      expect(await defter(U.es)).toHaveLength(1)
      const [ga, gb] = await Promise.all([geriAl(U.es, T1, 'sepet_hatirlatma', { k: a, kalici: true }), geriAl(U.es, T1, 'sepet_hatirlatma', { k: b, kalici: true })])
      expect(ga[0]?.verildi).toBe(false)
      expect(gb[0]?.verildi).toBe(false)
      expect(await defter(U.es)).toHaveLength(2)
    } finally {
      await a.end().catch(() => undefined)
      await b.end().catch(() => undefined)
      await temizle(U.es)
    }
  })

  it('geçersiz girdi 22023 ile reddedilir ve defter değişmez: tür, kaynak, sürüm, özet biçimi; NULL değerler', async () => {
    const dene = (tur: string | null, surum: string | null, hash: string | null, kaynak: string | null) =>
      kod(() => olarak('authenticated', U.ayse, T1, (k) => k.query('select * from public.riza_ver($1, $2, $3, $4)', [tur, surum, hash, kaynak])))
    expect(await dene('bilinmeyen', 'v1', HASH_A, 'hesap')).toBe('22023')
    expect(await dene('odeme_rizasi', 'v1', HASH_A, 'odeme')).toBe('22023')
    expect(await dene('odeme_rizasi', 'v1', HASH_A, 'hesap')).toBe('22023')
    expect(await dene(null, 'v1', HASH_A, 'hesap')).toBe('22023')
    expect(await dene('sepet_hatirlatma', 'v1', HASH_A, 'eposta')).toBe('22023')
    expect(await dene('sepet_hatirlatma', 'v1', HASH_A, null)).toBe('22023')
    expect(await dene('sepet_hatirlatma', '', HASH_A, 'hesap')).toBe('22023')
    expect(await dene('sepet_hatirlatma', 'x'.repeat(61), HASH_A, 'hesap')).toBe('22023')
    expect(await dene('sepet_hatirlatma', null, HASH_A, 'hesap')).toBe('22023')
    expect(await dene('sepet_hatirlatma', 'v1', 'A'.repeat(64), 'hesap')).toBe('22023')
    expect(await dene('sepet_hatirlatma', 'v1', 'a'.repeat(63), 'hesap')).toBe('22023')
    expect(await dene('sepet_hatirlatma', 'v1', null, 'hesap')).toBe('22023')
    expect(await kod(() => olarak('authenticated', U.ayse, T1, (k) => k.query("select * from public.riza_geri_al('bilinmeyen')")))).toBe('22023')
    expect(await kod(() => olarak('authenticated', U.ayse, T1, (k) => k.query("select * from public.riza_geri_al('odeme_rizasi')")))).toBe('22023')
    expect(await defter(U.ayse)).toHaveLength(0)
  })

  it('müşteri tabloya DOĞRUDAN erişemez: SELECT, INSERT, UPDATE, DELETE hepsi 42501; defter yalnız-ekleme (UPDATE/DELETE yolu yok)', async () => {
    await ver(U.ayse, T1, 'sepet_hatirlatma', 'sepet-v1', HASH_A, 'hesap', { kalici: true })
    const dogrudan = (sql: string, rol: 'anon' | 'authenticated') => kod(() => olarak(rol, U.ayse, T1, (k) => k.query(sql)))
    for (const rol of ['authenticated', 'anon'] as const) {
      expect(await dogrudan('select count(*) from public.kullanici_riza', rol), `${rol} select`).toBe('42501')
      expect(await dogrudan(`insert into public.kullanici_riza (user_id, tur, verildi_at, metin_surumu, metin_hash, kaynak) values ('${U.ayse}', 'sepet_hatirlatma', now(), 'v', '${HASH_A}', 'hesap')`, rol), `${rol} insert`).toBe('42501')
      expect(await dogrudan("update public.kullanici_riza set kaynak = 'odeme'", rol), `${rol} update`).toBe('42501')
      expect(await dogrudan('delete from public.kullanici_riza', rol), `${rol} delete`).toBe('42501')
    }
    const y = await c.query<{ rol: string; yetki: boolean }>(
      `select r as rol, has_table_privilege(r, 'public.kullanici_riza', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') as yetki from unnest(array['anon', 'authenticated']) r`,
    )
    expect(y.rows).toEqual([{ rol: 'anon', yetki: false }, { rol: 'authenticated', yetki: false }])
    expect((await c.query<{ rls: boolean; politika: string }>("select relrowsecurity as rls, (select count(*) from pg_policies where tablename = 'kullanici_riza')::text as politika from pg_class where oid = 'public.kullanici_riza'::regclass")).rows[0]).toEqual({ rls: true, politika: '0' })
    expect(await defter(U.ayse)).toHaveLength(1)
    await temizle(U.ayse)
  })

  it('service_role tabloya YALNIZ OKUR: INSERT/UPDATE/DELETE/TRUNCATE 42501 (doğrudan yazım yolu yok), SELECT açık; yazım yalnız DEFINER işlevlerdedir', async () => {
    const y = await c.query<{ ekle: boolean; guncelle: boolean; sil: boolean; kes: boolean; oku: boolean }>(
      `select has_table_privilege('service_role', 'public.kullanici_riza', 'INSERT') as ekle, has_table_privilege('service_role', 'public.kullanici_riza', 'UPDATE') as guncelle,
              has_table_privilege('service_role', 'public.kullanici_riza', 'DELETE') as sil, has_table_privilege('service_role', 'public.kullanici_riza', 'TRUNCATE') as kes,
              has_table_privilege('service_role', 'public.kullanici_riza', 'SELECT') as oku`,
    )
    expect(y.rows[0]).toEqual({ ekle: false, guncelle: false, sil: false, kes: false, oku: true })
    const dogrudan = (sql: string) => kod(() => olarak('service_role' as never, U.ayse, T1, (k) => k.query(sql)))
    expect(await dogrudan(`insert into public.kullanici_riza (user_id, tur, verildi_at, metin_surumu, metin_hash, kaynak) values ('${U.ayse}', 'sepet_hatirlatma', now(), 'v', '${HASH_A}', 'hesap')`)).toBe('42501')
    expect(await dogrudan("update public.kullanici_riza set kaynak = 'odeme'")).toBe('42501')
    expect(await dogrudan('delete from public.kullanici_riza')).toBe('42501')
    expect(await dogrudan('truncate public.kullanici_riza')).toBe('42501')
    expect(await dogrudan('select count(*) from public.kullanici_riza')).toBeNull()
  })

  it('ACL: üç işlevde PUBLIC ve anon KAPALI, authenticated AÇIK; hepsi DEFINER ve search_path sabit', async () => {
    const r = await c.query<{ imza: string; anon: boolean; auth: boolean; public_acik: boolean; definer: boolean; yol: string[] | null }>(
      `select s as imza,
              has_function_privilege('anon', s::regprocedure, 'EXECUTE') as anon,
              has_function_privilege('authenticated', s::regprocedure, 'EXECUTE') as auth,
              exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = s::regprocedure and a.grantee = 0) as public_acik,
              (select prosecdef from pg_proc where oid = s::regprocedure) as definer,
              (select proconfig from pg_proc where oid = s::regprocedure) as yol
         from unnest(array['public.riza_ver(text,text,text,text)', 'public.riza_geri_al(text)', 'public.riza_durumum()']) s order by s`,
    )
    expect(r.rows.map((x) => ({ ...x, imza: undefined }))).toEqual(
      ['a', 'b', 'c'].map(() => ({ imza: undefined, anon: false, auth: true, public_acik: false, definer: true, yol: ['search_path=pg_catalog, public'] })),
    )
  })

  it('CHECK kısıtları kendi adıyla ret verir (süper kullanıcıyla bile): tür, kaynak, olay (ikisi dolu / ikisi boş), metin kanıtı, özet biçimi', async () => {
    const ekle = async (alanlar: string, degerler: string): Promise<string | null> => {
      try {
        await c.query('begin')
        await c.query(`insert into public.kullanici_riza (tenant_id, user_id, ${alanlar}) values ('${T1}', '${U.ayse}', ${degerler})`)
        return null
      } catch (e) {
        return (e as { constraint?: string }).constraint ?? 'kisitsiz-hata'
      } finally {
        await c.query('rollback')
      }
    }
    const tam = `'sepet_hatirlatma', now(), 'v1', '${HASH_A}', 'hesap'`
    const kolonlar = 'tur, verildi_at, metin_surumu, metin_hash, kaynak'
    expect(await ekle(kolonlar, tam)).toBeNull()
    expect(await ekle(kolonlar, `'abonelik', now(), 'v1', '${HASH_A}', 'hesap'`)).toBe('kullanici_riza_tur_ck')
    expect(await ekle(kolonlar, `'odeme_rizasi', now(), 'v1', '${HASH_A}', 'odeme'`)).toBe('kullanici_riza_tur_ck')
    expect(await ekle(kolonlar, `'sepet_hatirlatma', now(), 'v1', '${HASH_A}', 'odeme'`)).toBeNull()
    expect(await ekle(kolonlar, `'sepet_hatirlatma', now(), 'v1', '${HASH_A}', 'eposta'`)).toBe('kullanici_riza_kaynak_ck')
    expect(await ekle('tur, verildi_at, geri_alindi_at, metin_surumu, metin_hash, kaynak', `'sepet_hatirlatma', now(), now(), 'v1', '${HASH_A}', 'hesap'`)).toBe('kullanici_riza_olay_ck')
    expect(await ekle('tur, metin_surumu, metin_hash, kaynak', `'sepet_hatirlatma', 'v1', '${HASH_A}', 'hesap'`)).toBe('kullanici_riza_olay_ck')
    expect(await ekle('tur, verildi_at, kaynak', `'sepet_hatirlatma', now(), 'hesap'`)).toBe('kullanici_riza_metin_ck')
    expect(await ekle(kolonlar, `'sepet_hatirlatma', now(), 'v1', 'xyz', 'hesap'`)).toBe('kullanici_riza_hash_ck')
    expect(await ekle(kolonlar, `'sepet_hatirlatma', now(), '', '${HASH_A}', 'hesap'`)).toBe('kullanici_riza_surum_ck')
    // geri çekme satırı metin kanıtı OLMADAN da geçerlidir (kanıt geri çekilen rızadadır)
    expect(await ekle('tur, geri_alindi_at, kaynak', `'sepet_hatirlatma', now(), 'hesap'`)).toBeNull()
  })

  it('migration ikinci kez hatasız uygulanır (idempotent) ve veriyi bozmaz', async () => {
    await ver(U.ayse, T1, 'sepet_hatirlatma', 'sepet-v1', HASH_A, 'hesap', { kalici: true })
    await migrasyon()
    expect((await durum(U.ayse)).map((s) => s.verildi)).toEqual([true])
    expect(await defter(U.ayse)).toHaveLength(1)
    await temizle(U.ayse)
  })

  it('geri alma: işlevler ve tablo kalkar; yeniden uygulanır ve defter temiz başlar', async () => {
    await c.query(lf(YOL.geri))
    const sonra = await c.query<{ t: string | null; a: string | null; b: string | null; d: string | null }>(
      `select to_regclass('public.kullanici_riza')::text as t, to_regprocedure('public.riza_ver(text,text,text,text)')::text as a,
              to_regprocedure('public.riza_geri_al(text)')::text as b, to_regprocedure('public.riza_durumum()')::text as d`,
    )
    expect(sonra.rows[0]).toEqual({ t: null, a: null, b: null, d: null })
    await migrasyon()
    expect(await durum(U.ayse)).toEqual([])
    expect(Number((await c.query<{ n: string }>('select count(*) as n from public.kullanici_riza')).rows[0]?.n)).toBe(0)
  })
})
