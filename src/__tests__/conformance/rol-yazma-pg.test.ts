// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-ROL-YAZMA-PG-1 · ALT-445: `20261225170000_rol_yazma_sertlestirme.sql` DAVRANIŞI gerçek Postgres'te.
 *
 * `rol-yazma-sertlestirme-migration.test.ts` migration METNİNİ okur; bu dosya migration'ı en güncel şema tabanı üstüne OLDUĞU GİBİ uygular ve
 * `scripts/db/alt445-golge-sinama.sql` betiğini (30 sınama) koşturur:
 *   - yönetici kararı canlı profilden verilir (jeton claim'i karar vermez); oturumsuz yönetici değil, service_role yönetici;
 *   - yönetici rol atayabilir; super_admin satırına dokunamaz; son super_admin düşmez ve silinmez; kendi rolünü yalnız super_admin değiştirir;
 *   - user_profiles üzerinde istemci rolleri (anon, authenticated) INSERT/UPDATE/DELETE yapamaz, okuyabilir; service_role'de TRUNCATE yok;
 *   - politikalarda çıplak is_admin_user() kalmadı, silme koruması tetik olarak bağlı ve işlevine istemci rolleri erişemez.
 * Ayrıca: migration ikinci kez hatasız uygulanır (sınama yine yeşil); geri alma betiği önceki durumu BİREBİR döndürür (işlev gövdeleri,
 * politikalar, tablo yetkileri, tetikler) ve migration yeniden uygulanır (sınama yine yeşil).
 *
 * `enforce_role_change`, `is_admin_user`, `is_admin_claim`, `set_user_admin_role` işlevlerinin SON tanımı bu dosyada ölçülür;
 * Kasım 2026 tabanını kuran `yetki-davranis-pg.test.ts` bu migration'ı uygulayamaz (yeni tabloları ve `panel_yonetici_kiracisi` işlevini ister)
 * ve onu "başka testte ölçülür" eşlemesiyle bu dosyaya bağlar.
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
  taban: path.join(KOK, 'supabase/baselines/2026-12-25_public_schema.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261225170000_rol_yazma_sertlestirme.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261225170000_rol_yazma_sertlestirme.geri-al.sql'),
  sinama: path.join(KOK, 'scripts/db/alt445-golge-sinama.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

/** Tabandaki, çıplak Postgres'te bulunmayan eklenti ve yayın ifadeleri; sayıları sabittir (taban değişirse test AÇIKÇA düşer). */
const ATLANAN = [
  { ad: 'eklenti', desen: /^CREATE EXTENSION IF NOT EXISTS "(?:pg_cron|pg_net|pgroonga|hypopg|index_advisor|supabase_vault)"[^\n;]*;$/gm, sayi: 6 },
  { ad: 'pgroonga indeksi', desen: /^CREATE INDEX [^\n]* USING "pgroonga"[^\n]*;$/gm, sayi: 2 },
  { ad: 'yayin', desen: /^ALTER PUBLICATION "supabase_realtime"[^\n]*;$/gm, sayi: 3 },
]

/**
 * Taban Postgres 17 dökümüdür. MAINTAIN yetkisi (GRANT ... MAINTAIN ...) yalnız 17 ve üstünde vardır; 16'da "unrecognized privilege type"
 * ile düşer. Sunucu sürümü 17 altındaysa yalnız GRANT/REVOKE satırlarındaki MAINTAIN belirteci çıkarılır (17'de olduğu gibi uygulanır ve ölçülür).
 */
const MAINTAIN_SURUMU = 170000
const MAINTAIN_BELIRTECI = /^((?:GRANT|REVOKE) [^\n]*?)(?:,MAINTAIN|\bMAINTAIN,)([^\n]*)$/gm

function tabanSql(surum: number = MAINTAIN_SURUMU): { sql: string; atlanan: Record<string, number>; maintainCikarilan: number } {
  let sql = lf(YOL.taban)
  const atlanan: Record<string, number> = {}
  for (const a of ATLANAN) {
    atlanan[a.ad] = (sql.match(a.desen) ?? []).length
    sql = sql.replace(a.desen, '')
  }
  let maintainCikarilan = 0
  if (surum < MAINTAIN_SURUMU) {
    sql = sql.replace(MAINTAIN_BELIRTECI, (_t, once: string, sonra: string) => {
      maintainCikarilan += 1
      return `${once}${sonra}`
    })
  }
  return { sql, atlanan, maintainCikarilan }
}

/** Claim okuyan auth taklidi: önsözün NULL saplamaları yalnız bu gölge veritabanında değişir. */
const AUTH_TAKLIDI = `
create or replace function auth.uid() returns uuid language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub', '')::uuid
$f$;
create or replace function auth.role() returns text language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role', '')
$f$;
`

/** psql meta komutlarını (\set ...) ayıklar; kalan betik tek sorgu olarak pg istemcisiyle koşar. */
function sinamaSql(): string {
  return lf(YOL.sinama)
    .split('\n')
    .filter((s) => !s.startsWith('\\'))
    .join('\n')
}

/** Geri alma karşılaştırması için durum parmak izi: işlev gövdeleri, politikalar, tablo yetkileri, tetikler. */
const PARMAK_IZI_SQL = `
select 'islev:' || p.proname as anahtar, md5(pg_get_functiondef(p.oid)) as deger
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('is_admin_user', 'is_admin_claim', 'enforce_role_change', 'set_user_admin_role')
union all
select 'politika:' || c.relname || '.' || p.polname, md5(coalesce(pg_get_expr(p.polqual, p.polrelid), '') || '|' || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), ''))
  from pg_policy p join pg_class c on c.oid = p.polrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public'
union all
select 'yetki:user_profiles', coalesce(string_agg(g.grantee || '/' || g.privilege_type, ',' order by g.grantee, g.privilege_type), '')
  from information_schema.role_table_grants g where g.table_schema = 'public' and g.table_name = 'user_profiles'
union all
select 'tetik:user_profiles', coalesce(string_agg(t.tgname, ',' order by t.tgname), '')
  from pg_trigger t where t.tgrelid = 'public.user_profiles'::regclass and not t.tgisinternal
order by 1`

describe('INV-ROL-YAZMA-PG-1 · koşum koşulu', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — rol yazma davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var; tabandan çıkarılan ifade sayıları sabit; sınama betiği yalnız gölge veritabanında koşar', () => {
    for (const yol of Object.values(YOL)) expect(fs.existsSync(yol), `${yol} yok`).toBe(true)
    const { atlanan } = tabanSql()
    for (const a of ATLANAN) expect(atlanan[a.ad], `tabandan cikarilan '${a.ad}' ifade sayisi degisti`).toBe(a.sayi)
    expect(lf(YOL.sinama)).toContain("current_database() not like '%golge%'")
    expect(sinamaSql()).not.toMatch(/^\\/m)
  })

  it('MAINTAIN yetkisi yalnız Postgres 17 altında tabandan çıkarılır (16 tanımaz), 17+ olduğu gibi uygulanır', () => {
    const on7 = tabanSql(170004)
    expect(on7.maintainCikarilan).toBe(0)
    expect(on7.sql).toMatch(/MAINTAIN/)
    const on6 = tabanSql(160009)
    expect(on6.maintainCikarilan).toBeGreaterThan(0)
    expect(on6.sql, 'GRANT satırlarında MAINTAIN kalmamalı').not.toMatch(/^(?:GRANT|REVOKE) [^\n]*\bMAINTAIN\b/m)
    // Çıkarma yalnız belirteçtir: diğer yetkiler yerinde (satır sayısı değişmez).
    expect(on6.sql.split('\n')).toHaveLength(on7.sql.split('\n').length)
  })
})

describe.skipIf(!URL_)("INV-ROL-YAZMA-PG-1 · rol yazma sertleştirmesi gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const AD = `vh_golge_rol_yazma_${Date.now().toString(36)}_${process.pid}`

  function urlDb(ad: string): string {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  type Sonuc = { ad: string; sonuc: string }
  /** Betiği koşturur; son SELECT'in satırlarını döner (çok ifadeli sorguda sonuç dizisi gelir). */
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
    // Taban oturumu search_path'i boşaltır; migration ve sınama temiz bir oturumda koşar.
    c = new Client({ connectionString: urlDb(AD) })
    await c.connect()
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

  it('sınama betiği: 30 sınamanın hepsi PASS (A, R, S, W, P grupları)', async () => {
    const satirlar = await sinamaKos()
    expect(satirlar.filter((s) => s.sonuc !== 'PASS'), 'basarisiz sinamalar').toEqual([])
    expect(satirlar).toHaveLength(30)
    const gruplar = new Set(satirlar.map((s) => s.ad.charAt(0)))
    expect([...gruplar].sort()).toEqual(['A', 'P', 'R', 'S', 'W'])
  }, 120_000)

  it('migration önceki durumu DEĞİŞTİRİR (parmak izi farklı): işlevler, politikalar, yetkiler ve tetikler', async () => {
    const sonrasi = await parmakIzi()
    for (const anahtar of ['islev:is_admin_user', 'islev:is_admin_claim', 'islev:enforce_role_change', 'islev:set_user_admin_role', 'yetki:user_profiles', 'tetik:user_profiles']) {
      expect(sonrasi[anahtar], `${anahtar} migration ile degismeli`).not.toBe(oncesi[anahtar])
    }
    expect(sonrasi['tetik:user_profiles']).toContain('trg_user_profiles_silme_korumasi')
  })

  it('migration ikinci kez hatasız uygulanır (idempotent) ve sınama yine yeşildir', async () => {
    const once = await parmakIzi()
    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(await parmakIzi()).toEqual(once)
    const satirlar = await sinamaKos()
    expect(satirlar.filter((s) => s.sonuc !== 'PASS')).toEqual([])
    expect(satirlar).toHaveLength(30)
  }, 120_000)

  it('geri alma: önceki durum BİREBİR döner (işlev gövdeleri, politikalar, yetkiler, tetikler); yeniden uygulanır ve sınama yeşildir', async () => {
    const sertlesmis = await parmakIzi()
    await c.query(lf(YOL.geri))
    await c.query('reset statement_timeout; reset lock_timeout')
    const geriAlinmis = await parmakIzi()
    const fark = Object.keys({ ...oncesi, ...geriAlinmis }).filter((k) => oncesi[k] !== geriAlinmis[k])
    expect(fark, 'geri alma sonrasi onceki durumdan ayrilan nesneler').toEqual([])
    const silme = await c.query<{ f: string | null }>("select to_regprocedure('public.user_profiles_silme_korumasi()')::text as f")
    expect(silme.rows[0]?.f).toBeNull()

    await c.query(lf(YOL.mig))
    await c.query('reset statement_timeout; reset lock_timeout')
    expect(await parmakIzi()).toEqual(sertlesmis)
    const satirlar = await sinamaKos()
    expect(satirlar.filter((s) => s.sonuc !== 'PASS')).toEqual([])
    expect(satirlar).toHaveLength(30)
  }, 120_000)
})
