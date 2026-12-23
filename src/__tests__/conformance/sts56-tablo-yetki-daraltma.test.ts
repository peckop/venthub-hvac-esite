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
 *   2) Gerçek Postgres (VENTHUB_TEST_PG_URL): geçici veritabanında canlı yetki durumunu kurar, migration'ı İKİ kez uygular,
 *      anon ve authenticated rolleriyle (set local role) SELECT'in sürdüğünü, yazma/silme/truncate'in 42501 verdiğini,
 *      kolon grant'li UPDATE'in sürdüğünü ölçer; geri alma betiğiyle yetkilerin döndüğünü ölçer.
 *      MAINTAIN yetkisi PostgreSQL 17'de vardır: sunucu 17'den eskiyse (CI'ın postgres:16 işi) bu kollar ATLANIR ve atlandığı
 *      görünür; ATLANMIŞ KOL YEŞİL DEĞİLDİR.
 *
 * SINIR (yazılı): statik kısım canlı veritabanını okumaz; canlıdaki etki migration uygulandıktan sonra has_table_privilege ile ölçülür.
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

/** Canlıdan ölçülen (23 Aralık, yalnız SELECT) venthub_quotes kolon grant'leri; authenticated. */
const UPDATE_KOLONLARI = ['accept_channel', 'accepted_at', 'accepted_revision_no', 'status']
const INSERT_KOLONLARI = ['contact_email', 'contact_name', 'contact_phone', 'source', 'source_project_id', 'status', 'tenant_id', 'user_id']

const TENANTS_YETKILERI = ['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE', 'UPDATE']
const QUOTES_YETKILERI = ['DELETE', 'MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE']

type Ifade = { yetkiler: string[]; tablo: string; roller: string[] }

/** `revoke|grant <yetkiler> on public.<tablo> from|to <roller>;` ifadelerini ayrıştırır (yorumsuz metinde). */
function ifadeler(sql: string, fiil: 'revoke' | 'grant'): Ifade[] {
  const yon = fiil === 'revoke' ? 'from' : 'to'
  const kalip = new RegExp(`\\b${fiil}\\s+([\\w,\\s]+?)\\s+on\\s+public\\.(\\w+)\\s+${yon}\\s+([\\w,\\s]+?);`, 'gi')
  return [...kodMetni(sql).matchAll(kalip)].map((m) => ({
    yetkiler: (m[1] ?? '').split(',').map((s) => s.trim().toUpperCase()).sort(),
    tablo: m[2] ?? '',
    roller: (m[3] ?? '').split(',').map((s) => s.trim()).sort(),
  }))
}

const BEKLENEN: Ifade[] = [
  { yetkiler: TENANTS_YETKILERI, tablo: 'tenants', roller: ['anon', 'authenticated'] },
  { yetkiler: QUOTES_YETKILERI, tablo: 'venthub_quotes', roller: ['authenticated'] },
]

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

  it('tam iki REVOKE: doğru yetki kümesi, doğru tablo, doğru roller', () => {
    expect(ifadeler(MIG, 'revoke')).toEqual(BEKLENEN)
  })

  it('SELECT, GRANT, kolon düzeyi REVOKE ve service_role REVOKE edilmez; politika ve tetik değişmez', () => {
    const kod = kodMetni(MIG)
    for (const i of ifadeler(MIG, 'revoke')) {
      expect(i.yetkiler).not.toContain('SELECT')
      expect(i.roller).not.toContain('service_role')
      expect(i.roller).not.toContain('postgres')
    }
    // kolon düzeyi biçim: revoke update (kolon) on ...
    expect(kod).not.toMatch(/\brevoke\b[^;]*\([^)]*\)[^;]*\bon\b/i)
    expect(kod).not.toMatch(/\bgrant\s+[\w,\s]+\s+on\b/i)
    expect(kod).not.toMatch(/\b(create|alter|drop)\s+(or\s+replace\s+)?(policy|trigger|function|table)\b/i)
  })

  it('doğrulama bloğu: SELECT kalır, kaldırılanlar kapalı, kolon grant listesi canlı ölçümle AYNI', () => {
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
    expect(ifadeler(GERI, 'grant')).toEqual(BEKLENEN)
    expect(kodMetni(GERI)).not.toMatch(/\brevoke\b/i)
    expect(GERI).toMatch(/YALNIZ ACİL GERİ DÖNÜŞ/)
    const kod = kodMetni(GERI)
    expect(kod).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
  })

  it('kendi kendini doğrular: ayrıştırıcı bir REVOKE satırı eksilince farkı GÖRÜR', () => {
    const eksik = MIG.replace(/^revoke delete, truncate[^\n]*\n/m, '')
    expect(eksik).not.toBe(MIG)
    expect(ifadeler(eksik, 'revoke')).toEqual([BEKLENEN[0]])
    const eksikYetki = MIG.replace('insert, update, delete, truncate, trigger, references, maintain on public.tenants', 'insert, update, delete, truncate, trigger, references on public.tenants')
    expect(eksikYetki).not.toBe(MIG)
    expect(ifadeler(eksikYetki, 'revoke')[0]?.yetkiler).not.toEqual(TENANTS_YETKILERI)
  })
})

// ───────────────────────────── gerçek Postgres ─────────────────────────────

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()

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
    if (!surum17) return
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
      -- canlı durum (23 Aralık ölçümü)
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

  it('ÖNCE (canlı durum): tenants yazma yetkileri ve quotes DELETE/TRUNCATE açık; kolon grant var', async (ctx) => {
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
