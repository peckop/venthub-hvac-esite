// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * STS-56 · INV-TABLO-YETKI-DARALTMA-1 — kullanılmayan tablo yetkileri kaldırılır.
 *
 * KORUNAN DEĞİŞMEZ: `20261223122518_sts56_tablo_yetki_daraltma.sql` yalnız iki tablo düzeyi REVOKE yazar
 *   (tenants: anon + authenticated için yedi yetki; venthub_quotes: authenticated için beş yetki), SELECT'e ve
 *   venthub_quotes KOLON grant'lerine dokunmaz, kendi doğrulama bloğunu taşır; geri alma betiği aynı kümeyi GRANT eder.
 *
 * İKİ KATMAN:
 *   1) Statik: dosya metnini okur (her pakette koşar).
 *   2) Gerçek Postgres (VENTHUB_TEST_PG_URL): geçici veritabanında önceki yetki kümesini kurar, migration'ı İKİ kez uygular,
 *      anon ve authenticated rolleriyle (set local role) SELECT'in sürdüğünü, yazma/silme/truncate'in 42501 verdiğini,
 *      kolon grant'li UPDATE'in sürdüğünü ölçer; geri alma betiğiyle yetkilerin döndüğünü ölçer.
 *      MAINTAIN yetkisi PostgreSQL 17'de vardır: sunucu 17'den eskiyse (CI'ın postgres:16 işi) bu kollar ATLANIR ve atlandığı
 *      görünür; ATLANMIŞ KOL YEŞİL DEĞİLDİR. VENTHUB_TEST_PG_ZORUNLU=1 iken adres yokluğu ya da 17'den eski sunucu KIRMIZIDIR.
 *
 * SINIR (yazılı): statik kısım veritabanını okumaz; uygulandıktan sonraki etki has_table_privilege ile ayrıca ölçülür.
 */

const KOK = path.resolve(__dirname, '../../..')
const AD = '20261223122518_sts56_tablo_yetki_daraltma'
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)
const MIG_DIZINI = path.join(KOK, 'supabase/migrations')

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)

/** venthub_quotes üzerinde authenticated için kolon düzeyi INSERT/UPDATE grant'leri (korunacak küme). */
const UPDATE_KOLONLARI = ['accept_channel', 'accepted_at', 'accepted_revision_no', 'status']
const INSERT_KOLONLARI = ['contact_email', 'contact_name', 'contact_phone', 'source', 'source_project_id', 'status', 'tenant_id', 'user_id']

const TENANTS_YETKILERI = ['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE', 'UPDATE']
const QUOTES_YETKILERI = ['DELETE', 'MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE']

type Ifade = { yetkiler: string[]; tablo: string; roller: string[] }

/**
 * `revoke|grant <yetkiler> on [table] [public.]<tablo> from|to <roller>;` ifadelerini ayrıştırır (yorumsuz metinde).
 * Tanıdığı biçimler: `on public.x`, `on table public.x`, `on "public"."x"`, şemasız `on x`. `on all tables in schema ...` biçimi
 * AYRIŞMAZ; onu `fiilSayisi` yakalar (ifade sayısı beklenenden fazla olur).
 */
function ifadeler(sql: string, fiil: 'revoke' | 'grant'): Ifade[] {
  const yon = fiil === 'revoke' ? 'from' : 'to'
  const kalip = new RegExp(
    `\\b${fiil}\\s+([\\w,\\s]+?)\\s+on\\s+(?:table\\s+)?(?:"?public"?\\s*\\.\\s*)?"?(\\w+)"?\\s+${yon}\\s+([\\w",\\s]+?);`,
    'gi',
  )
  return [...kodMetni(sql).matchAll(kalip)].map((m) => ({
    yetkiler: (m[1] ?? '').split(',').map((s) => s.trim().toUpperCase()).sort(),
    tablo: (m[2] ?? '').toLowerCase(),
    roller: (m[3] ?? '').split(',').map((s) => s.trim().replace(/"/g, '').toLowerCase()).sort(),
  }))
}

/** Yorumsuz metinde fiilin (revoke/grant) kaç kez geçtiği: ayrıştırılamayan biçimler de burada görünür. */
const fiilSayisi = (sql: string, fiil: 'revoke' | 'grant'): number => (kodMetni(sql).match(new RegExp(`\\b${fiil}\\b`, 'gi')) ?? []).length

const BEKLENEN: Ifade[] = [
  { yetkiler: TENANTS_YETKILERI, tablo: 'tenants', roller: ['anon', 'authenticated'] },
  { yetkiler: QUOTES_YETKILERI, tablo: 'venthub_quotes', roller: ['authenticated'] },
]

/** Migration metninin kurallara aykırılıkları (boş liste = temiz). */
function migrasyonIhlalleri(sql: string): string[] {
  const h: string[] = []
  const kod = kodMetni(sql)
  if (fiilSayisi(sql, 'revoke') !== 2) h.push(`revoke sayisi 2 degil: ${fiilSayisi(sql, 'revoke')}`)
  if (JSON.stringify(ifadeler(sql, 'revoke')) !== JSON.stringify(BEKLENEN)) h.push('revoke ifadeleri beklenen kume degil')
  for (const i of ifadeler(sql, 'revoke')) {
    if (i.yetkiler.includes('SELECT')) h.push(`${i.tablo}: SELECT kaldirilmis`)
    if (i.roller.includes('service_role') || i.roller.includes('postgres')) h.push(`${i.tablo}: service_role/postgres kaldirilmis`)
  }
  if (/\brevoke\b[^;]*\([^)]*\)[^;]*\bon\b/i.test(kod)) h.push('kolon duzeyi revoke')
  if (/\bgrant\s+[\w,\s]+\s+on\b/i.test(kod)) h.push('grant yazilmis')
  if (/\b(create|alter|drop)\s+(or\s+replace\s+)?(policy|trigger|function|table)\b/i.test(kod)) h.push('politika/tetik/tablo degisikligi')
  return h
}

/** Geri alma betiğinin kurallara aykırılıkları (boş liste = temiz). */
function geriAlmaIhlalleri(sql: string): string[] {
  const h: string[] = []
  if (fiilSayisi(sql, 'grant') !== 2) h.push(`grant sayisi 2 degil: ${fiilSayisi(sql, 'grant')}`)
  if (JSON.stringify(ifadeler(sql, 'grant')) !== JSON.stringify(BEKLENEN)) h.push('grant ifadeleri beklenen kume degil')
  if (fiilSayisi(sql, 'revoke') !== 0) h.push('geri almada revoke var')
  return h
}

describe('INV-TABLO-YETKI-DARALTMA-1 · migration (statik)', () => {
  it('geri alma dosyası aynı damgayla var; damga 14 hane ve tek migration', () => {
    expect(fs.existsSync(GERI_ALMA), 'geri alma dosyasi yok').toBe(true)
    const damga = AD.split('_')[0] ?? ''
    expect(damga).toMatch(/^\d{14}$/)
    expect(fs.readdirSync(MIG_DIZINI).filter((a) => a.startsWith(`${damga}_`))).toEqual([`${AD}.sql`])
  })

  it('kalıp: zaman aşımları işlemden önce, tek begin/commit', () => {
    const kod = kodMetni(MIG)
    expect(kod).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((kod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
  })

  it('yorumsuz metinde `revoke` TAM 2 kez; doğru yetki kümesi, tablo ve roller', () => {
    expect(fiilSayisi(MIG, 'revoke')).toBe(2)
    expect(ifadeler(MIG, 'revoke')).toEqual(BEKLENEN)
  })

  it('SELECT, GRANT, kolon düzeyi REVOKE ve service_role REVOKE edilmez; politika ve tetik değişmez', () => {
    expect(migrasyonIhlalleri(MIG)).toEqual([])
  })

  it('doğrulama bloğu: SELECT kalır, kaldırılanlar kapalı, kolon grant listesi ölçülen listeyle AYNI', () => {
    const kod = kodMetni(MIG)
    expect(kod).toMatch(/do \$\$/)
    // tenants: her iki rol için SELECT zorunlu, yedi yetki kapalı
    expect(kod).toContain("has_table_privilege(r, 'public.tenants', 'SELECT')")
    expect(kod).toContain("array['anon', 'authenticated']")
    expect(kod).toContain("array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN']")
    // venthub_quotes tablo düzeyi
    expect(kod).toContain("has_table_privilege('authenticated', 'public.venthub_quotes', 'SELECT')")
    expect(kod).toContain("has_table_privilege('authenticated', 'public.venthub_quotes', p)")
    // kolon grant'leri
    const diziler = [...kod.matchAll(/foreach c in array array\[([^\]]*)\]/g)].map((m) =>
      (m[1] ?? '').split(',').map((s) => s.trim().replace(/'/g, '')),
    )
    expect(diziler).toEqual([UPDATE_KOLONLARI, INSERT_KOLONLARI])
    expect(kod).toContain("has_column_privilege('authenticated', 'public.venthub_quotes', c, 'UPDATE')")
    expect(kod).toContain("has_column_privilege('authenticated', 'public.venthub_quotes', c, 'INSERT')")
    // service_role değişmez
    expect(kod).toContain("has_table_privilege('service_role', 'public.tenants', p)")
    // her doğrulama bir hata ile biter
    expect((kod.match(/raise exception/g) ?? []).length).toBe(7)
  })

  it('geri alma: aynı kümeyi aynı rollere GRANT eder, REVOKE yazmaz, "yalnız acil geri dönüş" notu var', () => {
    expect(fiilSayisi(GERI, 'grant')).toBe(2)
    expect(ifadeler(GERI, 'grant')).toEqual(BEKLENEN)
    expect(geriAlmaIhlalleri(GERI)).toEqual([])
    expect(GERI).toMatch(/YALNIZ ACİL GERİ DÖNÜŞ/)
    const kod = kodMetni(GERI)
    expect(kod).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
  })

  it('kendi kendini doğrular: sabotajlı kopyalar kırmızı verir (her sabotajın UYGULANDIĞI da doğrulanır)', () => {
    const boz = (kaynak: string, eski: string, yeni: string): string => {
      expect(kaynak, `sabotaj kalibi bulunamadi: ${eski}`).toContain(eski)
      return kaynak.replace(eski, yeni)
    }
    const QUOTES = 'revoke delete, truncate, trigger, references, maintain on public.venthub_quotes from authenticated;\n'
    const sabotajlar: Record<string, string> = {
      'quotes REVOKE satiri silindi': boz(MIG, QUOTES, ''),
      'tenants yetki listesinden maintain dustu': boz(MIG, 'references, maintain on public.tenants', 'references on public.tenants'),
      'tenants rolu eksildi (yalniz anon)': boz(MIG, 'on public.tenants from anon, authenticated', 'on public.tenants from anon'),
      'fazladan on table biçiminde select revoke': boz(MIG, QUOTES, `${QUOTES}revoke select on table public.tenants from anon;\n`),
      'fazladan service_role revoke (on table)': boz(MIG, QUOTES, `${QUOTES}revoke delete on table public.venthub_quotes from service_role;\n`),
      'fazladan tirnakli sema ve tablo revoke': boz(MIG, QUOTES, `${QUOTES}revoke update on "public"."tenants" from service_role;\n`),
      'fazladan semasiz tablo revoke': boz(MIG, QUOTES, `${QUOTES}revoke update on tenants from authenticated;\n`),
      'fazladan on all tables in schema revoke': boz(MIG, QUOTES, `${QUOTES}revoke select on all tables in schema public from anon;\n`),
      'fazladan kolon duzeyi revoke': boz(MIG, QUOTES, `${QUOTES}revoke update (status) on public.venthub_quotes from authenticated;\n`),
      'fazladan grant': boz(MIG, QUOTES, `${QUOTES}grant select on public.tenants to anon;\n`),
    }
    for (const [ad, sql] of Object.entries(sabotajlar)) {
      expect(sql, ad).not.toBe(MIG)
      expect(migrasyonIhlalleri(sql).length, `sabotaj yakalanmadi: ${ad}`).toBeGreaterThan(0)
    }
    // denkdeğer yazım (on table) ihlal DEĞİLDİR: ayrıştırıcı biçimi tanır
    const denk = boz(MIG, 'maintain on public.tenants from', 'maintain on table public.tenants from')
    expect(ifadeler(denk, 'revoke')).toEqual(BEKLENEN)
    expect(migrasyonIhlalleri(denk)).toEqual([])
    // geri alma sabotajları
    const GRANT_Q = 'grant delete, truncate, trigger, references, maintain on public.venthub_quotes to authenticated;\n'
    for (const sql of [
      boz(GERI, GRANT_Q, ''),
      boz(GERI, GRANT_Q, `${GRANT_Q}grant select on table public.tenants to anon;\n`),
      boz(GERI, GRANT_Q, `${GRANT_Q}revoke select on public.tenants from anon;\n`),
      boz(GERI, 'to anon, authenticated', 'to authenticated'),
    ]) {
      expect(geriAlmaIhlalleri(sql).length).toBeGreaterThan(0)
    }
  })
})

// ───────────────────────────── gerçek Postgres ─────────────────────────────

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

describe('INV-TABLO-YETKI-DARALTMA-1 · zorunlu kip', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok: STS-56 rol davranisi OLCULEMEDI').not.toBe('')
  })
})

describe.skipIf(!URL_)("INV-TABLO-YETKI-DARALTMA-1 · gerçek Postgres'te rol bazlı davranış", () => {
  const son = `${Date.now().toString(36)}_${process.pid}`
  const DB = `vh_golge_sts56_${son}`
  let yonetim: Client
  let c: Client
  let surum17 = false

  const urlDb = (ad: string): string => {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  /** Tablo yetkisi sorgusu (postgres bağlantısından; rol adı açık). */
  const yetki = async (rol: string, tablo: string, p: string): Promise<boolean> => {
    const r = await c.query<{ v: boolean }>('select has_table_privilege($1, $2, $3) as v', [rol, tablo, p])
    return r.rows[0]?.v === true
  }

  /** `begin; set local role <rol>; <sorgu>; rollback` — hata kodunu ya da satır sayısını döner. */
  const rolIle = async (rol: 'anon' | 'authenticated', sorgu: string): Promise<{ kod: string | null; satir: number | null }> => {
    await c.query('begin')
    try {
      await c.query(`set local role ${rol}`)
      const r = await c.query(sorgu)
      return { kod: null, satir: r.rowCount }
    } catch (e) {
      return { kod: (e as { code?: string }).code ?? 'bilinmiyor', satir: null }
    } finally {
      await c.query('rollback')
    }
  }

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ s: number; t: string | null }>(
      "select current_setting('server_version_num')::int as s, to_regclass('public.tenants')::text as t",
    )
    if (k.rows[0]?.t) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor (tenants var): hicbir sey yazilmadi')
    surum17 = (k.rows[0]?.s ?? 0) >= 170000
    if (!surum17) {
      // Zorunlu kipte 17'den eski sunucu "temiz" sayılmaz: MAINTAIN yetkisi 17'de başlar, davranış ÖLÇÜLEMEDİ.
      if (ZORUNLU) throw new Error(`VENTHUB_TEST_PG_ZORUNLU=1 ama sunucu PostgreSQL 17'den eski (${k.rows[0]?.s}): STS-56 rol davranisi OLCULEMEDI`)
      return
    }
    await yonetim.query(`create database "${DB}"`)
    c = new Client({ connectionString: urlDb(DB) })
    await c.connect()
    await c.query(`
      do $$ begin
        if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
        if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
      end $$;
      create table public.tenants (id uuid primary key default gen_random_uuid(), name text not null);
      create table public.venthub_quotes (
        id uuid primary key default gen_random_uuid(), tenant_id uuid, user_id uuid, status text,
        accept_channel text, accepted_at timestamptz, accepted_revision_no int,
        contact_email text, contact_name text, contact_phone text, source text, source_project_id uuid, total_amount numeric
      );
      insert into public.tenants (name) values ('ornek');
      insert into public.venthub_quotes (status) values ('quoted');
      grant usage on schema public to anon, authenticated, service_role;
      -- önceki yetki kümesi
      grant all on public.tenants to anon, authenticated, service_role;
      grant select, delete, truncate, trigger, references, maintain on public.venthub_quotes to authenticated;
      grant all on public.venthub_quotes to service_role;
      grant select (id, status, total_amount) on public.venthub_quotes to authenticated;
      grant update (${UPDATE_KOLONLARI.join(', ')}) on public.venthub_quotes to authenticated;
      grant insert (${INSERT_KOLONLARI.join(', ')}) on public.venthub_quotes to authenticated;
    `)
  }, 120_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    if (yonetim) {
      await yonetim.query(`drop database if exists "${DB}" with (force)`).catch(() => undefined)
      await yonetim.end().catch(() => undefined)
    }
  }, 120_000)

  it('ÖNCE (önceki yetki kümesi): tenants yazma yetkileri ve quotes DELETE/TRUNCATE tanımlı; kolon grant var', async (ctx) => {
    if (!surum17) ctx.skip()
    for (const rol of ['anon', 'authenticated']) {
      for (const p of TENANTS_YETKILERI) expect(await yetki(rol, 'public.tenants', p), `${rol} ${p}`).toBe(true)
    }
    for (const p of QUOTES_YETKILERI) expect(await yetki('authenticated', 'public.venthub_quotes', p), p).toBe(true)
  })

  it('migration OLDUĞU GİBİ uygulanır; İKİNCİ uygulama da hatasız (idempotent)', async (ctx) => {
    if (!surum17) ctx.skip()
    await c.query(MIG)
    await c.query(MIG)
  })

  it('SONRA: anon ve authenticated tenants SELECT çalışır; yazma ve truncate 42501', async (ctx) => {
    if (!surum17) ctx.skip()
    for (const rol of ['anon', 'authenticated'] as const) {
      expect(await rolIle(rol, 'select count(*) from public.tenants'), `${rol} select`).toEqual({ kod: null, satir: 1 })
      expect((await rolIle(rol, "insert into public.tenants (name) values ('x')")).kod, `${rol} insert`).toBe('42501')
      expect((await rolIle(rol, "update public.tenants set name = 'y'")).kod, `${rol} update`).toBe('42501')
      expect((await rolIle(rol, 'delete from public.tenants')).kod, `${rol} delete`).toBe('42501')
      expect((await rolIle(rol, 'truncate public.tenants')).kod, `${rol} truncate`).toBe('42501')
      for (const p of TENANTS_YETKILERI) expect(await yetki(rol, 'public.tenants', p), `${rol} ${p}`).toBe(false)
      expect(await yetki(rol, 'public.tenants', 'SELECT')).toBe(true)
    }
  })

  it('SONRA: authenticated venthub_quotes — SELECT ve kolon grant\'li UPDATE/INSERT sürer; DELETE/TRUNCATE 42501', async (ctx) => {
    if (!surum17) ctx.skip()
    expect(await rolIle('authenticated', 'select id, status from public.venthub_quotes')).toEqual({ kod: null, satir: 1 })
    expect(await rolIle('authenticated', "update public.venthub_quotes set status = 'rejected'")).toEqual({ kod: null, satir: 1 })
    expect(await rolIle('authenticated', "insert into public.venthub_quotes (status, source) values ('requested', 'site')")).toEqual({ kod: null, satir: 1 })
    expect((await rolIle('authenticated', 'update public.venthub_quotes set total_amount = 1')).kod, 'grant dışı kolon').toBe('42501')
    expect((await rolIle('authenticated', 'delete from public.venthub_quotes')).kod).toBe('42501')
    expect((await rolIle('authenticated', 'truncate public.venthub_quotes')).kod).toBe('42501')
    for (const p of QUOTES_YETKILERI) expect(await yetki('authenticated', 'public.venthub_quotes', p), p).toBe(false)
    expect(await yetki('authenticated', 'public.venthub_quotes', 'SELECT')).toBe(true)
    for (const kol of UPDATE_KOLONLARI) {
      const r = await c.query<{ v: boolean }>("select has_column_privilege('authenticated', 'public.venthub_quotes', $1, 'UPDATE') as v", [kol])
      expect(r.rows[0]?.v, kol).toBe(true)
    }
  })

  it('service_role değişmedi', async (ctx) => {
    if (!surum17) ctx.skip()
    for (const t of ['public.tenants', 'public.venthub_quotes']) {
      for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) expect(await yetki('service_role', t, p), `${t} ${p}`).toBe(true)
    }
  })

  it('geri alma betiği yetkileri döndürür', async (ctx) => {
    if (!surum17) ctx.skip()
    await c.query(GERI)
    for (const rol of ['anon', 'authenticated']) {
      for (const p of TENANTS_YETKILERI) expect(await yetki(rol, 'public.tenants', p), `${rol} ${p}`).toBe(true)
    }
    for (const p of QUOTES_YETKILERI) expect(await yetki('authenticated', 'public.venthub_quotes', p), p).toBe(true)
  })

  it('geri alma sonrası migration yeniden uygulanır (tersinir)', async (ctx) => {
    if (!surum17) ctx.skip()
    await c.query(MIG)
    expect(await yetki('anon', 'public.tenants', 'INSERT')).toBe(false)
  })
})
