// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * STS-67 · INV-TABLO-YETKI-DARALTMA-2 — kullanılmayan tablo yetkileri kaldırılır (teklif tabloları).
 *
 * KORUNAN DEĞİŞMEZ: `20261223170000_sts67_tablo_yetki_daraltma_teklif.sql` yalnız iki tablo düzeyi REVOKE yazar
 *   (quote_email_events: anon + authenticated için yedi yetki; venthub_quote_items: authenticated için beş yetki), SELECT'e ve
 *   venthub_quote_items KOLON grant'lerine dokunmaz, kendi doğrulama bloğunu taşır; geri alma betiği aynı kümeyi GRANT eder.
 *
 * İKİ KATMAN:
 *   1) Statik: dosya metnini okur (her pakette koşar).
 *   2) Gerçek Postgres (VENTHUB_TEST_PG_URL): geçici veritabanında önceki yetki kümesini kurar, migration'ı İKİ kez uygular,
 *      anon ve authenticated rolleriyle (set local role) SELECT'in sürdüğünü, yazma/silme/truncate'in 42501 verdiğini,
 *      kolon grant'li INSERT/UPDATE'in sürdüğünü ölçer; geri alma betiğiyle yetkilerin döndüğünü ölçer; bozuk migration kopyalarının
 *      kendi doğrulama bloğunda reddedildiğini ölçer.
 *      Bu dosya CI'da yalnız statik katmanla koşar (veritabanı adresi yok); rol kolları yerel PostgreSQL 17'de
 *      VENTHUB_TEST_PG_ZORUNLU=1 ile koşulur. MAINTAIN yetkisi PostgreSQL 17'de vardır: sunucu 17'den eskiyse bu kollar ATLANIR ve
 *      atlandığı görünür; ATLANMIŞ KOL YEŞİL DEĞİLDİR. ZORUNLU=1 iken adres yokluğu ya da 17'den eski sunucu KIRMIZIDIR.
 *
 * SINIR (yazılı): statik kısım veritabanını okumaz; uygulandıktan sonraki etki has_table_privilege ile ayrıca ölçülür.
 */

const KOK = path.resolve(__dirname, '../../..')
const AD = '20261223170000_sts67_tablo_yetki_daraltma_teklif'
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)
const MIG_DIZINI = path.join(KOK, 'supabase/migrations')

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)

/** venthub_quote_items üzerinde authenticated için kolon düzeyi INSERT/UPDATE grant'leri (korunacak küme). */
const UPDATE_KOLONLARI = ['currency', 'discount_rate', 'group_label', 'line_no', 'line_total', 'tax_rate', 'unit_price', 'valid_until']
const INSERT_KOLONLARI = ['group_label', 'line_no', 'note', 'product_id', 'product_name', 'qty', 'quote_id', 'tenant_id']

const OLAY_YETKILERI = ['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE', 'UPDATE']
const KALEM_YETKILERI = ['DELETE', 'MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE']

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
  { yetkiler: OLAY_YETKILERI, tablo: 'quote_email_events', roller: ['anon', 'authenticated'] },
  { yetkiler: KALEM_YETKILERI, tablo: 'venthub_quote_items', roller: ['authenticated'] },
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
  // kesme işaretli metinler (doğrulama bloğundaki hata iletileri) elenir; kolon düzeyi `grant update (c) on` da yakalanır
  if (/\bgrant\s+[^;']*?\bon\b/i.test(kod)) h.push('grant yazilmis')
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

const EVENTS_REVOKE = 'revoke insert, update, delete, truncate, trigger, references, maintain on public.quote_email_events from anon, authenticated;\n'
const ITEMS_REVOKE = 'revoke delete, truncate, trigger, references, maintain on public.venthub_quote_items from authenticated;\n'

/** Sabotaj yardımcısı: kalıp bulunmazsa HATA verir (sahte "yakalanmadı" olmasın; CRLF dönüşümü lf() ile yapılmıştır). */
const boz = (kaynak: string, eski: string, yeni: string): string => {
  expect(kaynak, `sabotaj kalibi bulunamadi: ${eski}`).toContain(eski)
  return kaynak.replace(eski, yeni)
}

describe('INV-TABLO-YETKI-DARALTMA-2 · migration (statik)', () => {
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
    // quote_email_events: her iki rol için SELECT zorunlu, yedi yetki kapalı
    expect(kod).toContain("has_table_privilege(r, 'public.quote_email_events', 'SELECT')")
    expect(kod).toContain("array['anon', 'authenticated']")
    expect(kod).toContain("array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN']")
    // venthub_quote_items tablo düzeyi
    expect(kod).toContain("has_table_privilege('authenticated', 'public.venthub_quote_items', 'SELECT')")
    expect(kod).toContain("has_table_privilege('authenticated', 'public.venthub_quote_items', p)")
    // kolon grant'leri
    const diziler = [...kod.matchAll(/foreach c in array array\[([^\]]*)\]/g)].map((m) =>
      (m[1] ?? '').split(',').map((s) => s.trim().replace(/'/g, '')),
    )
    expect(diziler).toEqual([UPDATE_KOLONLARI, INSERT_KOLONLARI])
    expect(kod).toContain("has_column_privilege('authenticated', 'public.venthub_quote_items', c, 'UPDATE')")
    expect(kod).toContain("has_column_privilege('authenticated', 'public.venthub_quote_items', c, 'INSERT')")
    // service_role değişmez
    expect(kod).toContain("has_table_privilege('service_role', 'public.quote_email_events', p)")
    expect(kod).toContain("has_table_privilege('service_role', 'public.venthub_quote_items', p)")
    // her doğrulama bir hata ile biter
    expect((kod.match(/raise exception/g) ?? []).length).toBe(7)
    // iki yedi-yetki dizisi tam (biri events döngüsünde, biri items denetiminde) ve koşullar eksilmemiş
    const YEDI = "array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN']"
    expect(kod.split(YEDI).length - 1).toBe(2)
    expect((kod.match(/if not has_table_privilege/g) ?? []).length).toBe(3)
    expect((kod.match(/if has_table_privilege/g) ?? []).length).toBe(2)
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
    // her sabotaj: [bozuk metin, beklenen ihlal iletisinden parça]. Son beş kol REVOKE sayısını 2'de TUTAR (yalnız küme sınanır).
    const sabotajlar: Record<string, [string, string]> = {
      'items REVOKE satiri silindi': [boz(MIG, ITEMS_REVOKE, ''), 'revoke sayisi 2 degil'],
      'events REVOKE satiri silindi': [boz(MIG, EVENTS_REVOKE, ''), 'revoke sayisi 2 degil'],
      'events yetki listesinden maintain dustu': [boz(MIG, 'references, maintain on public.quote_email_events', 'references on public.quote_email_events'), 'revoke ifadeleri beklenen kume degil'],
      'events rolu eksildi (yalniz anon)': [boz(MIG, 'on public.quote_email_events from anon, authenticated', 'on public.quote_email_events from anon'), 'revoke ifadeleri beklenen kume degil'],
      'items yetki listesinden truncate dustu': [boz(MIG, 'delete, truncate, trigger, references, maintain on public.venthub_quote_items', 'delete, trigger, references, maintain on public.venthub_quote_items'), 'revoke ifadeleri beklenen kume degil'],
      'fazladan on table biçiminde select revoke': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke select on table public.quote_email_events from anon;\n`), 'SELECT kaldirilmis'],
      'fazladan service_role revoke (on table)': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke delete on table public.venthub_quote_items from service_role;\n`), 'service_role/postgres kaldirilmis'],
      'fazladan tirnakli sema ve tablo revoke': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke update on "public"."quote_email_events" from service_role;\n`), 'service_role/postgres kaldirilmis'],
      'fazladan semasiz tablo revoke': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke update on quote_email_events from authenticated;\n`), 'revoke sayisi 2 degil'],
      'fazladan on all tables in schema revoke': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke select on all tables in schema public from anon;\n`), 'revoke sayisi 2 degil'],
      'fazladan kolon duzeyi revoke (unit_price)': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke update (unit_price) on public.venthub_quote_items from authenticated;\n`), 'kolon duzeyi revoke'],
      'fazladan kolon duzeyi insert revoke': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke insert (qty) on public.venthub_quote_items from authenticated;\n`), 'kolon duzeyi revoke'],
      'fazladan tablo duzeyi insert revoke (kolon grant bozulur)': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke insert, update on public.venthub_quote_items from authenticated;\n`), 'revoke sayisi 2 degil'],
      'fazladan grant': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}grant select on public.quote_email_events to anon;\n`), 'grant yazilmis'],
      'fazladan kolon duzeyi grant': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}grant update (qty) on public.venthub_quote_items to authenticated;\n`), 'grant yazilmis'],
      'fazladan politika silme': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}drop policy ornek on public.venthub_quote_items;\n`), 'politika/tetik/tablo degisikligi'],
      'fazladan RLS kapatma': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}alter table public.venthub_quote_items disable row level security;\n`), 'politika/tetik/tablo degisikligi'],
      // REVOKE sayısı 2'de kalır: yalnız küme sınanır
      'sayi 2 kalir: items delete yerine select': [boz(MIG, 'revoke delete, truncate, trigger, references, maintain on public.venthub_quote_items', 'revoke select, truncate, trigger, references, maintain on public.venthub_quote_items'), 'SELECT kaldirilmis'],
      'sayi 2 kalir: items authenticated yerine service_role': [boz(MIG, 'on public.venthub_quote_items from authenticated;', 'on public.venthub_quote_items from service_role;'), 'service_role/postgres kaldirilmis'],
      'sayi 2 kalir: items tablo adi degisti': [boz(MIG, 'maintain on public.venthub_quote_items from authenticated;', 'maintain on public.venthub_quotes from authenticated;'), 'revoke ifadeleri beklenen kume degil'],
    }
    for (const [ad, [sql, beklenen]] of Object.entries(sabotajlar)) {
      expect(sql, ad).not.toBe(MIG)
      const ihlaller = migrasyonIhlalleri(sql)
      expect(ihlaller.length, `sabotaj yakalanmadi: ${ad}`).toBeGreaterThan(0)
      expect(ihlaller.join(' | '), `sabotaj yanlis gerekceyle yakalandi: ${ad}`).toContain(beklenen)
    }
    // sayıyı 2'de tutan kollar gerçekten 2 REVOKE içerir
    for (const ad of ['sayi 2 kalir: items delete yerine select', 'sayi 2 kalir: items authenticated yerine service_role', 'sayi 2 kalir: items tablo adi degisti']) {
      expect(fiilSayisi(sabotajlar[ad]?.[0] ?? '', 'revoke'), ad).toBe(2)
    }
    // denkdeğer yazım (on table) ihlal DEĞİLDİR: ayrıştırıcı biçimi tanır
    const denk = boz(MIG, 'maintain on public.quote_email_events from', 'maintain on table public.quote_email_events from')
    expect(ifadeler(denk, 'revoke')).toEqual(BEKLENEN)
    expect(migrasyonIhlalleri(denk)).toEqual([])
    // geri alma sabotajları
    const GRANT_I = 'grant delete, truncate, trigger, references, maintain on public.venthub_quote_items to authenticated;\n'
    for (const sql of [
      boz(GERI, GRANT_I, ''),
      boz(GERI, GRANT_I, `${GRANT_I}grant select on table public.quote_email_events to anon;\n`),
      boz(GERI, GRANT_I, `${GRANT_I}revoke select on public.quote_email_events from anon;\n`),
      boz(GERI, 'to anon, authenticated', 'to authenticated'),
    ]) {
      expect(geriAlmaIhlalleri(sql).length).toBeGreaterThan(0)
    }
  })
})

// ───────────────────────────── gerçek Postgres ─────────────────────────────

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

describe('INV-TABLO-YETKI-DARALTMA-2 · zorunlu kip', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok: STS-67 rol davranisi OLCULEMEDI').not.toBe('')
  })
})

describe.skipIf(!URL_)("INV-TABLO-YETKI-DARALTMA-2 · gerçek Postgres'te rol bazlı davranış", () => {
  const son = `${Date.now().toString(36)}_${process.pid}`
  const DB = `vh_golge_sts67_${son}`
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

  const kolonYetki = async (rol: string, tablo: string, kol: string, p: 'INSERT' | 'UPDATE'): Promise<boolean> => {
    const r = await c.query<{ v: boolean }>('select has_column_privilege($1, $2, $3, $4) as v', [rol, tablo, kol, p])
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

  /** Bozuk migration kopyasını uygular; beklenen: doğrulama bloğu hata verir ve işlem geri alınır. Hata mesajını döner ('' = kabul edildi). */
  const reddedilir = async (sql: string): Promise<string> => {
    try {
      await c.query(sql)
    } catch (e) {
      await c.query('rollback')
      return (e as Error).message
    }
    return ''
  }

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ s: number; t: string | null }>(
      "select current_setting('server_version_num')::int as s, to_regclass('public.venthub_quote_items')::text as t",
    )
    if (k.rows[0]?.t) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor (venthub_quote_items var): hicbir sey yazilmadi')
    surum17 = (k.rows[0]?.s ?? 0) >= 170000
    if (!surum17) {
      // Zorunlu kipte 17'den eski sunucu "temiz" sayılmaz: MAINTAIN yetkisi 17'de başlar, davranış ÖLÇÜLEMEDİ.
      if (ZORUNLU) throw new Error(`VENTHUB_TEST_PG_ZORUNLU=1 ama sunucu PostgreSQL 17'den eski (${k.rows[0]?.s}): STS-67 rol davranisi OLCULEMEDI`)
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
      create table public.quote_email_events (
        id uuid primary key default gen_random_uuid(), quote_id uuid, event text, status text, email_to text,
        subject text, provider text, provider_message_id text, error text, created_at timestamptz default now()
      );
      create table public.venthub_quote_items (
        id uuid primary key default gen_random_uuid(), quote_id uuid, tenant_id uuid, line_no int, group_label text,
        product_id uuid, product_name text, qty numeric, note text, unit_price numeric, currency text,
        discount_rate numeric, tax_rate numeric, line_total numeric, valid_until date,
        created_at timestamptz default now(), updated_at timestamptz default now()
      );
      insert into public.quote_email_events (event, status) values ('sent', 'ok');
      insert into public.venthub_quote_items (line_no, product_name, qty) values (1, 'ornek', 2);
      grant usage on schema public to anon, authenticated, service_role;
      -- önceki yetki kümesi (canlı ölçüm)
      grant all on public.quote_email_events to anon, authenticated, service_role;
      grant select, delete, truncate, trigger, references, maintain on public.venthub_quote_items to authenticated;
      grant all on public.venthub_quote_items to service_role;
      grant update (${UPDATE_KOLONLARI.join(', ')}) on public.venthub_quote_items to authenticated;
      grant insert (${INSERT_KOLONLARI.join(', ')}) on public.venthub_quote_items to authenticated;
    `)
  }, 120_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    if (yonetim) {
      await yonetim.query(`drop database if exists "${DB}" with (force)`).catch(() => undefined)
      await yonetim.end().catch(() => undefined)
    }
  }, 120_000)

  it('ÖNCE (önceki yetki kümesi): events yazma yetkileri ve items DELETE/TRUNCATE tanımlı; kolon grant var', async (ctx) => {
    if (!surum17) ctx.skip()
    for (const rol of ['anon', 'authenticated']) {
      for (const p of OLAY_YETKILERI) expect(await yetki(rol, 'public.quote_email_events', p), `${rol} ${p}`).toBe(true)
    }
    for (const p of KALEM_YETKILERI) expect(await yetki('authenticated', 'public.venthub_quote_items', p), p).toBe(true)
    for (const kol of UPDATE_KOLONLARI) expect(await kolonYetki('authenticated', 'public.venthub_quote_items', kol, 'UPDATE'), kol).toBe(true)
    for (const kol of INSERT_KOLONLARI) expect(await kolonYetki('authenticated', 'public.venthub_quote_items', kol, 'INSERT'), kol).toBe(true)
  })

  it('bozuk migration kopyaları KENDİ doğrulama bloğunda reddedilir ve işlem geri alınır (durum değişmez)', async (ctx) => {
    if (!surum17) ctx.skip()
    // her kol: [bozuk metin, doğrulama bloğunun vermesi beklenen hata iletisinden parça]
    const bozuklar: Record<string, [string, string]> = {
      'items REVOKE satiri yok': [boz(MIG, ITEMS_REVOKE, ''), 'venthub_quote_items DELETE hala authenticated'],
      'events REVOKE satiri yok': [boz(MIG, EVENTS_REVOKE, ''), 'quote_email_events INSERT hala anon'],
      'events rolu eksik (yalniz anon)': [boz(MIG, 'on public.quote_email_events from anon, authenticated', 'on public.quote_email_events from anon'), 'quote_email_events INSERT hala authenticated'],
      'fazladan kolon revoke (unit_price UPDATE)': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke update (unit_price) on public.venthub_quote_items from authenticated;\n`), 'venthub_quote_items.unit_price UPDATE kolon grant kayboldu'],
      'fazladan kolon revoke (qty INSERT)': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke insert (qty) on public.venthub_quote_items from authenticated;\n`), 'venthub_quote_items.qty INSERT kolon grant kayboldu'],
      'fazladan select revoke (events anon)': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke select on public.quote_email_events from anon;\n`), 'quote_email_events SELECT anon icin kayboldu'],
      'fazladan service_role revoke': [boz(MIG, ITEMS_REVOKE, `${ITEMS_REVOKE}revoke delete on public.venthub_quote_items from service_role;\n`), 'service_role DELETE yetkisi degisti'],
    }
    for (const [ad, [sql, beklenen]] of Object.entries(bozuklar)) {
      const hata = await reddedilir(sql)
      expect(hata, `bozuk migration KABUL EDILDI: ${ad}`).not.toBe('')
      expect(hata, `yanlis gerekceyle reddedildi: ${ad}`).toContain(beklenen)
    }
    // hiçbiri uygulanmadı: ön durum aynen
    for (const p of OLAY_YETKILERI) expect(await yetki('anon', 'public.quote_email_events', p), p).toBe(true)
    for (const p of KALEM_YETKILERI) expect(await yetki('authenticated', 'public.venthub_quote_items', p), p).toBe(true)
    expect(await kolonYetki('authenticated', 'public.venthub_quote_items', 'unit_price', 'UPDATE')).toBe(true)
    expect(await kolonYetki('authenticated', 'public.venthub_quote_items', 'qty', 'INSERT')).toBe(true)
  })

  it('migration OLDUĞU GİBİ uygulanır; İKİNCİ uygulama da hatasız (idempotent)', async (ctx) => {
    if (!surum17) ctx.skip()
    await c.query(MIG)
    await c.query(MIG)
  })

  it('SONRA: anon ve authenticated quote_email_events SELECT çalışır; yazma ve truncate 42501', async (ctx) => {
    if (!surum17) ctx.skip()
    for (const rol of ['anon', 'authenticated'] as const) {
      expect(await rolIle(rol, 'select count(*) from public.quote_email_events'), `${rol} select`).toEqual({ kod: null, satir: 1 })
      expect((await rolIle(rol, "insert into public.quote_email_events (event) values ('x')")).kod, `${rol} insert`).toBe('42501')
      expect((await rolIle(rol, "update public.quote_email_events set status = 'y'")).kod, `${rol} update`).toBe('42501')
      expect((await rolIle(rol, 'delete from public.quote_email_events')).kod, `${rol} delete`).toBe('42501')
      expect((await rolIle(rol, 'truncate public.quote_email_events')).kod, `${rol} truncate`).toBe('42501')
      for (const p of OLAY_YETKILERI) expect(await yetki(rol, 'public.quote_email_events', p), `${rol} ${p}`).toBe(false)
      expect(await yetki(rol, 'public.quote_email_events', 'SELECT')).toBe(true)
    }
  })

  it("SONRA: authenticated venthub_quote_items — SELECT ve kolon grant'li INSERT/UPDATE sürer; DELETE/TRUNCATE 42501", async (ctx) => {
    if (!surum17) ctx.skip()
    expect(await rolIle('authenticated', 'select id, qty from public.venthub_quote_items')).toEqual({ kod: null, satir: 1 })
    expect(await rolIle('authenticated', "update public.venthub_quote_items set unit_price = 10, currency = 'TRY', valid_until = '2027-01-01'")).toEqual({ kod: null, satir: 1 })
    expect(await rolIle('authenticated', "insert into public.venthub_quote_items (line_no, product_name, qty) values (2, 'yeni', 1)")).toEqual({ kod: null, satir: 1 })
    expect((await rolIle('authenticated', 'update public.venthub_quote_items set qty = 5')).kod, 'grant dışı kolon').toBe('42501')
    expect((await rolIle('authenticated', 'delete from public.venthub_quote_items')).kod).toBe('42501')
    expect((await rolIle('authenticated', 'truncate public.venthub_quote_items')).kod).toBe('42501')
    for (const p of KALEM_YETKILERI) expect(await yetki('authenticated', 'public.venthub_quote_items', p), p).toBe(false)
    expect(await yetki('authenticated', 'public.venthub_quote_items', 'SELECT')).toBe(true)
    for (const kol of UPDATE_KOLONLARI) expect(await kolonYetki('authenticated', 'public.venthub_quote_items', kol, 'UPDATE'), kol).toBe(true)
    for (const kol of INSERT_KOLONLARI) expect(await kolonYetki('authenticated', 'public.venthub_quote_items', kol, 'INSERT'), kol).toBe(true)
  })

  it('anon venthub_quote_items üzerinde hiçbir yetki kazanmadı; service_role değişmedi', async (ctx) => {
    if (!surum17) ctx.skip()
    for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) expect(await yetki('anon', 'public.venthub_quote_items', p), `anon ${p}`).toBe(false)
    for (const t of ['public.quote_email_events', 'public.venthub_quote_items']) {
      for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) expect(await yetki('service_role', t, p), `${t} ${p}`).toBe(true)
    }
  })

  it('geri alma betiği yetkileri döndürür', async (ctx) => {
    if (!surum17) ctx.skip()
    await c.query(GERI)
    for (const rol of ['anon', 'authenticated']) {
      for (const p of OLAY_YETKILERI) expect(await yetki(rol, 'public.quote_email_events', p), `${rol} ${p}`).toBe(true)
    }
    for (const p of KALEM_YETKILERI) expect(await yetki('authenticated', 'public.venthub_quote_items', p), p).toBe(true)
  })

  it('geri alma sonrası migration yeniden uygulanır (tersinir)', async (ctx) => {
    if (!surum17) ctx.skip()
    await c.query(MIG)
    expect(await yetki('anon', 'public.quote_email_events', 'INSERT')).toBe(false)
    expect(await yetki('authenticated', 'public.venthub_quote_items', 'DELETE')).toBe(false)
  })
})
