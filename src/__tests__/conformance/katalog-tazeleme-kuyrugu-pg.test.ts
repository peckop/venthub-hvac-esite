// @vitest-environment node
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-KATALOG-TAZELEME-PG-1 · ALT-313 P3 (OPS-752) katalog tazeleme KUYRUĞUNUN DAVRANIŞI gerçek Postgres'te koşar.
 *
 * ⭐NİÇİN VAR: migration (supabase/migrations/20261216110000_katalog_tazeleme_kuyrugu.sql) bir tetik + kuyruk + pg_cron boşaltıcısıdır ve
 * hata yolunun tamamı SESSİZ kayıptır (sayfa bayat kalır, hiçbir test görmez). Metin okuyan test "tetik yazılı" der; "100 tek satırlık UPDATE
 * tekil anahtar kadar satır üretir", "uçuştaki satıra gelen yazma silinmez", "500 dönen parça satırı silmez" demez. Bu dosya migration'ı OLDUĞU GİBİ
 * uygular, 24 + 4 fixture tablosunda tetikleri koşturur, boşaltıcıyı gerçek `pg_net` YERİNE test içi `net`/`vault`/`cron` taklidiyle sürer
 * (ortak önsöz DEĞİŞMEZ; taklit bu dosyadadır) ve ~25 bilerek bozulmuş migration kopyasının kırmızı verdiğini ölçer.
 *
 * ÖLÇÜLENLER (hepsi geçici veritabanlarında; adlarında "golge" geçer):
 *   1) Tetik: INSERT/UPDATE tekil anahtarda birleşir (surum artar, ilk eski görüntü kalır), değişmeyen UPDATE (yalnız updated_at) kuyruğa GİRMEZ,
 *      24 tablonun hepsi kuyruğa yazar, muaf tablolar (fiyat, fiyat_listesi, model_stok, site_settings) yazmaz, DELETE yalnız katalog_kategori_sss.
 *      FAIL-CLOSED: kuyruk yazımı patlarsa katalog yazımı da geri alınır.
 *   2) Kapı: kuyruk geneli 60 sn sessizlik ya da 10 dk azami bekleme; 100 tek satırlık UPDATE = tekil anahtar kadar satır; 1306 satır = sınırlı parça
 *      (≤ 100 olay, ≤ 200 KB, tur başına ≤ 10 parça), her satır tam bir kez.
 *   3) Zarf: imza Node'da bağımsız hesaplanan HMAC-SHA256 ile eşit (SQL-Node çapraz vektör), her denemede yeni event_id, uç sözleşmesine uygun şekil.
 *   4) Sınıflama: tazelendi/ilgisiz silinir; eslesme-yok, 401, 5xx, zaman aşımı, yanıtsız, bozuk yanıt, etiket_sayisi 0 GEÇİCİ; kayit-yok ve kiraci-yok
 *      KALICI; zehirli tavan yaşa bağlı; Vault URL yoksa satır zehirlenmez.
 *   5) ENG-1: uçuştaki satıra gelen yazma, eski yanıtın onayıyla silinmez ve yeniden gönderilir.
 *   6) İki bağlantılı: `for update skip locked` (ikinci boşaltıcı beklemez, çift göndermez).
 *   7) ACL: tablo ve dört fonksiyon anon/authenticated/service_role'a kapalı; RLS açık, politika yok.
 *   8) Ortam guard'ı: pg_cron/pg_net/vault yokken migration düşmez ve boşaltıcı hata vermeden döner; migration ikinci kez uygulanır; geri alma dosyası.
 *   9) Ölçü duyarlılığı (before-proof): bozulmuş migration kopyalarında ilgili senaryo KIRMIZI verir.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` bir Postgres sunucusunu gösterir (CREATEDB + süper kullanıcı). Test URL'deki veritabanına YAZMAZ; şablon ve geçici
 * veritabanları açar, `drop database ... with (force)` ile siler. CI: `.github/workflows/siparis-tetik-pg.yml` (altıncı adım),
 * `VENTHUB_TEST_PG_ZORUNLU=1`. Normal pakette (adres yok) DB kolları ATLANIR ve atlandığı görünür; ATLANMIŞ KOL YEŞİL DEĞİLDİR. Yerelde:
 *   VENTHUB_TEST_PG_URL=postgres://postgres:postgres@localhost:5432/postgres VENTHUB_TEST_PG_ZORUNLU=1 \
 *     pnpm exec vitest run src/__tests__/conformance/katalog-tazeleme-kuyrugu-pg.test.ts
 *
 * ⚠SINIRLAR (ölçmediği): (1) Gerçek pg_net/pg_cron/Vault yoktur: istek yalnız kaydedilir, yanıtı test yazar; pg_net'in gerçek iş parçacığı, TTL'i,
 * sürüm farkı ve Vault şifrelemesi ölçülmez. (2) Tablolar fixture'dır (id uuid + tenant_id uuid + updated_at + durum + ad + teknik); gerçek 24 tablonun
 * kolon kümesi, kısıtları ve mevcut BEFORE tetikleri ölçülmez (yalnız taban dökümünde id/tenant_id uuid olduğu DB'siz kolda doğrulanır). (3) Uç tarafı
 * (isle.ts) bu testte koşmaz: yanıt şekli sözleşmeden elle üretilir; uç davranışı apps/site testlerindedir (INV-YENI-SITE-TAZELEME-8/9).
 * (4) CI postgres:16'dır; yerel koşu başka sürümde olabilir (pg_input_is_valid PG16+ ister).
 */

const KOK = path.resolve(__dirname, '../../..')
const GOREL = {
  mig: 'supabase/migrations/20261216110000_katalog_tazeleme_kuyrugu.sql',
  geri: 'scripts/db/geri-alma/20261216110000_katalog_tazeleme_kuyrugu.geri-al.sql',
  onsoz: 'supabase/baselines/00_golge_onsoz.sql',
  taban: 'supabase/baselines/2026-12-09_public_schema.sql',
}
const YOL = Object.fromEntries(Object.entries(GOREL).map(([k, v]) => [k, path.join(KOK, v)])) as Record<keyof typeof GOREL, string>

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const js = (x: unknown): string => JSON.stringify(x)

/** Migration'daki (ve geri almadaki) tetik tablo listesi: `v_tablolar constant text[] := array[...]`. */
function tabloListesi(sql: string): string[] {
  const m = /v_tablolar\s+constant\s+text\[\]\s*:=\s*array\[([\s\S]*?)\]/.exec(sql)
  if (!m) throw new Error('v_tablolar listesi bulunamadi')
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1])
}

const MUAF = ['katalog_model_fiyat', 'katalog_fiyat_listesi', 'katalog_model_stok'] as const
const DORT_FONKSIYON = [
  'katalog_tazeleme_kuyrukla()',
  'katalog_tazeleme_bosalt()',
  'katalog_tazeleme_durum()',
  'katalog_tazeleme_yeniden_silahlandir()',
] as const

/** Sabotaj hedefi metinde TAM `adet` kez geçmeli (geçmiyorsa sabotaj sessizce hiçbir şey bozmaz: test düşer). */
function boz(metin: string, hedef: string, yerine: string, adet = 1): string {
  const parcalar = metin.split(hedef)
  if (parcalar.length - 1 !== adet) {
    throw new Error(`sabotaj hedefi ${adet} kez bekleniyordu, ${parcalar.length - 1} kez bulundu: ${hedef.slice(0, 90)}`)
  }
  return parcalar.join(yerine)
}

// ───────────────────────────── DB'siz kapılar ─────────────────────────────

describe('INV-KATALOG-TAZELEME-PG-1 · koşum koşulu ve DB gerektirmeyen kapılar', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — katalog tazeleme kuyrugu davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var', () => {
    for (const [ad, yol] of Object.entries(YOL)) expect(fs.existsSync(yol), `${ad}: ${path.relative(KOK, yol)} tasindi ya da silindi`).toBe(true)
  })

  it('migration: 14 haneli damga, tek işlem, dört fonksiyon DEFINER + sabit search_path + açık REVOKE, tablo REVOKE + RLS', () => {
    const ad = path.basename(YOL.mig)
    expect(ad).toMatch(/^\d{14}_katalog_tazeleme_kuyrugu\.sql$/)
    const m = lf(YOL.mig)
    expect(m.match(/^begin;$/gm)?.length, 'tek begin').toBe(1)
    expect(m.match(/^commit;$/gm)?.length, 'tek commit').toBe(1)
    for (const f of DORT_FONKSIYON) {
      const ad2 = f.replace('()', '')
      const bas = m.indexOf(`create or replace function public.${f}`)
      expect(bas, `${f} tanimi yok`).toBeGreaterThan(-1)
      const baslik = m.slice(bas, m.indexOf('as $f$', bas))
      expect(baslik, `${f} SECURITY DEFINER degil`).toMatch(/security definer/)
      expect(baslik, `${f} search_path sabit degil`).toMatch(/set search_path to 'pg_catalog', 'public'/)
      expect(m, `${f} icin acik REVOKE yok (anon, authenticated, service_role)`).toContain(`revoke all on function public.${ad2}() from public, anon, authenticated, service_role;`)
    }
    expect(m).toContain('revoke all on table public.katalog_tazeleme_kuyrugu from public, anon, authenticated;')
    expect(m).toContain('revoke all on sequence public.katalog_tazeleme_kuyrugu_id_seq from public, anon, authenticated;')
    expect(m).toContain('alter table public.katalog_tazeleme_kuyrugu enable row level security;')
    expect(m, 'anahtar tenant_id icermeli').toContain('unique (tenant_id, tablo, kayit_id)')
    expect(m, 'cron guard: pg_cron yokken migration dusmemeli').toContain("to_regprocedure('cron.schedule(text,text,text)') is not null")
  })

  it('tetik fonksiyonu EXCEPTION içermez (fail-closed) ve bütün sırlar Vault adıyla okunur (düz metin sır yok)', () => {
    const m = lf(YOL.mig)
    const bas = m.indexOf('create or replace function public.katalog_tazeleme_kuyrukla()')
    const govde = m.slice(bas, m.indexOf('$f$;', m.indexOf('as $f$', bas) + 6))
    expect(govde.toLowerCase(), 'tetik fonksiyonunda exception blogu var: kuyruk hatasi katalog yazimini durduramaz (fail-open)').not.toContain('exception')
    expect(m).toContain("ds.name = 'supabase_webhook_secret'")
    expect(m).toContain("ds.name = 'yeni_site_webhook_url'")
  })

  it('tetik listesi: 24 tekil tablo, site_settings ve muaflar yok, geri alma listesiyle AYNI', () => {
    const m = tabloListesi(lf(YOL.mig))
    const g = tabloListesi(lf(YOL.geri))
    expect(m.length).toBe(24)
    expect(new Set(m).size, 'tekrar eden tablo').toBe(24)
    expect(m).not.toContain('site_settings')
    for (const t of MUAF) expect(m, `muaf tablo listede: ${t}`).not.toContain(t)
    expect(g, 'geri alma listesi migration listesiyle ayni degil').toEqual(m)
  })

  it('taban dökümünde 24 tablonun hepsi `id uuid` ve `tenant_id uuid` taşır (tetik fonksiyonu yalnız bu ikisini okur)', () => {
    const taban = lf(YOL.taban)
    for (const t of tabloListesi(lf(YOL.mig))) {
      const bas = taban.indexOf(`CREATE TABLE IF NOT EXISTS "public"."${t}" (`)
      expect(bas, `taban dokumunde yok: ${t}`).toBeGreaterThan(-1)
      const blok = taban.slice(bas, taban.indexOf('\n);', bas))
      expect(blok, `${t}: id uuid yok`).toMatch(/"id" "uuid"/)
      expect(blok, `${t}: tenant_id uuid NOT NULL yok`).toMatch(/"tenant_id" "uuid" NOT NULL/)
    }
  })

  it('bozulma hedefleri kataloğu: her sabotaj hedefi migration metninde TAM beklenen kez geçer (veritabanı gerekmez)', () => {
    const m = lf(YOL.mig)
    for (const s of SABOTAJLAR) {
      expect(() => s.boz(m), `sabotaj uygulanamiyor: ${s.ad}`).not.toThrow()
      expect(s.boz(m), `sabotaj metni DEGISTIRMIYOR: ${s.ad}`).not.toBe(m)
    }
    expect(new Set(SABOTAJLAR.map((s) => s.ad)).size, 'sabotaj adlari tekil olmali').toBe(SABOTAJLAR.length)
    expect(SABOTAJLAR.length).toBeGreaterThanOrEqual(25)
  })
})

// ───────────────────────────── ortam kurulumu (veritabanı) ─────────────────────────────

/** Tabloların üçü fixture'da farklı biçimdedir; geri kalanı genel biçim. */
function genelTablo(t: string): string {
  return [
    `create table public.${t} (id uuid primary key default gen_random_uuid(), tenant_id uuid not null, durum text not null default 'taslak', ad text,`,
    `  teknik jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());`,
    `create trigger ${t}_updated_at_tg before update on public.${t} for each row execute function public.fx_set_updated_at();`,
  ].join('\n')
}

/**
 * Şablon veritabanı: önsöz (DEĞİŞMEZ) + Supabase varsayılan yetkileri + net/vault/cron TAKLİDİ (bu dosyaya özel; önsözün saplamalarının üstüne yazılır)
 * + fixture tablolar. Migration BURADA YOK.
 */
function kurulumSql(): string {
  const taban = lf(YOL.taban)
  const varsayilanYetkiler = taban
    .split('\n')
    .filter((s) => s.startsWith('ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public"'))
    .map((s) => s.replace(' FOR ROLE "postgres"', ''))
  if (varsayilanYetkiler.length !== 12) throw new Error(`taban 12 varsayilan yetki ifadesi icermeli, bulunan ${varsayilanYetkiler.length}`)
  const tablolar = [...tabloListesi(lf(YOL.mig)), 'katalog_model_fiyat', 'katalog_fiyat_listesi']
  return [
    lf(YOL.onsoz),
    'grant usage on schema auth, public to anon, authenticated, service_role;',
    varsayilanYetkiler.join('\n'),
    // pg_net taklidi: istek kaydedilir (gerçek ağ yok), yanıtı test yazar.
    'create table net.istek_kaydi (id bigserial primary key, url text, body jsonb, headers jsonb, timeout_ms integer);',
    'drop function net.http_post(text, jsonb, jsonb, jsonb, integer);',
    `create function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
       headers jsonb default '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds integer default 5000) returns bigint language plpgsql as $$
       declare v bigint; begin
         insert into net.istek_kaydi(url, body, headers, timeout_ms) values (url, body, headers, timeout_milliseconds) returning id into v; return v;
       end $$;`,
    'create table net._http_response (id bigint primary key, status_code integer, content_type text, headers jsonb, content text, timed_out boolean, error_msg text, created timestamptz default now());',
    // Vault: önsözdeki vault.secrets düz metin tablodur; okuma görünümü gerçek Vault'unkiyle aynı adlı kolonları taşır.
    'create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;',
    // pg_cron taklidi: aynı adla çağrılırsa işi günceller (gerçek pg_cron >= 1.4 davranışı).
    'create unique index cron_job_ad_uq on cron.job (jobname);',
    `create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$
       insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
       on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;`,
    'create or replace function cron.unschedule(job_name text) returns boolean language sql as $$ with d as (delete from cron.job where jobname = job_name returning 1) select count(*) > 0 from d $$;',
    // fixture tabloları
    `create function public.fx_set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at := clock_timestamp(); return new; end $$;`,
    ...tablolar.map(genelTablo),
    'create table public.katalog_model_stok (model_id uuid primary key default gen_random_uuid(), tenant_id uuid not null, stok_adedi integer);',
    'create table public.site_settings (key text primary key, value text);',
  ].join('\n')
}

type Satir = {
  id: string
  tablo: string
  kayit_id: string
  tenant_id: string
  surum: number
  durum: string
  deneme: number
  eski_var: boolean
  yeni_var: boolean
  istek_id: string | null
  gonderilen_surum: number | null
  son_hata: string | null
  bekleme_sn: number | null
}

type Govde = { event_id: string; type: string; events: Array<Record<string, unknown>> }
type Istek = { id: number; url: string; govde: Govde; metin: string; headers: Record<string, string>; timeout_ms: number }
type BosaltSonuc = {
  durum: string
  kapi?: boolean
  onaylanan?: number
  gecici?: number
  kalici?: number
  zehirli?: number
  bekleyen_yanit?: number
  net_sifir?: number
  gonderilen_parca?: number
  gonderilen_olay?: number
}

const TUM_GENEL = [...tabloListesi(lf(YOL.mig)), 'katalog_model_fiyat', 'katalog_fiyat_listesi']
const SIR = crypto.randomBytes(24).toString('hex')
const ADRES = 'https://yeni.test.invalid/api/webhook/supabase'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

function kontrol(ihlal: string[], kosul: boolean, mesaj: string): void {
  if (!kosul) ihlal.push(mesaj)
}

async function sifirla(c: Client): Promise<void> {
  await c.query('alter table public.katalog_tazeleme_kuyrugu drop constraint if exists fx_zorla')
  await c.query('truncate public.katalog_tazeleme_kuyrugu restart identity')
  await c.query('truncate net.istek_kaydi restart identity')
  await c.query('truncate net._http_response')
  await c.query(`truncate ${[...TUM_GENEL, 'katalog_model_stok', 'site_settings'].map((t) => `public.${t}`).join(', ')}`)
  await c.query('delete from vault.secrets')
  await c.query("insert into vault.secrets (name, secret) values ('supabase_webhook_secret', $1), ('yeni_site_webhook_url', $2)", [SIR, ADRES])
}

async function ekle(c: Client, tablo: string, adet = 1, opsiyon: { tenant?: string; teknikBayt?: number } = {}): Promise<string[]> {
  const kiraci = opsiyon.tenant ?? crypto.randomUUID()
  const r = await c.query<{ id: string }>(
    `insert into public.${tablo} (tenant_id, ad, teknik) select $1::uuid, 'x' || g, jsonb_build_object('d', repeat('x', $3::int)) from generate_series(1, $2::int) g returning id`,
    [kiraci, adet, opsiyon.teknikBayt ?? 0],
  )
  return r.rows.map((x) => x.id)
}

async function kuyruk(c: Client): Promise<Satir[]> {
  const r = await c.query<Satir>(`
    select id::text, tablo, kayit_id::text, tenant_id::text, surum::int, durum, deneme, (eski_kayit is not null) as eski_var, (yeni_kayit is not null) as yeni_var,
           istek_id::text, gonderilen_surum::int, son_hata,
           case when sonraki_deneme_zamani is null then null else extract(epoch from sonraki_deneme_zamani - clock_timestamp())::float end as bekleme_sn
      from public.katalog_tazeleme_kuyrugu order by id`)
  return r.rows
}

/** Sessizlik ve azami kapıları için: kuyruktaki tüm satırları `sn` saniye eskitir. */
async function yasland(c: Client, sn: number): Promise<void> {
  await c.query("update public.katalog_tazeleme_kuyrugu set son_zaman = son_zaman - make_interval(secs => $1), ilk_zaman = ilk_zaman - make_interval(secs => $1)", [sn])
}

async function bosalt(c: Client): Promise<BosaltSonuc> {
  const r = await c.query<{ r: BosaltSonuc }>('select public.katalog_tazeleme_bosalt() as r')
  return r.rows[0].r
}

async function istekler(c: Client): Promise<Istek[]> {
  const r = await c.query<{ id: number; url: string; body: Govde; metin: string; headers: Record<string, string>; timeout_ms: number }>(
    'select id::int, url, body, body::text as metin, headers, timeout_ms from net.istek_kaydi order by id',
  )
  return r.rows.map((x) => ({ id: x.id, url: x.url, govde: x.body, metin: x.metin, headers: x.headers, timeout_ms: x.timeout_ms }))
}

interface Yanit {
  kod: number | null
  sonuclar?: Array<{ ref: string; surum: number; sonuc: string; etiket_sayisi: number }>
  ham?: string
  zamanAsimi?: boolean
}

async function yanitla(c: Client, istekId: number, y: Yanit): Promise<void> {
  const icerik = y.ham ?? (y.sonuclar ? JSON.stringify({ revalidated: true, sonuclar: y.sonuclar, etiket_sayisi_toplam: 1 }) : null)
  // Ayni istege ikinci yanit gercekte olmaz; sabotajli kopyada yeniden deneme olmayinca senaryo ayni istegi tekrar yanitlar: yutulur, senaryo ISTISNA yerine asil ihlali raporlasin
  await c.query('insert into net._http_response (id, status_code, content, timed_out, error_msg) values ($1, $2, $3, $4, $5) on conflict (id) do update set status_code = excluded.status_code, content = excluded.content, timed_out = excluded.timed_out, error_msg = excluded.error_msg', [
    istekId,
    y.kod,
    icerik,
    y.zamanAsimi ?? false,
    y.zamanAsimi ? 'Timeout was reached' : null,
  ])
}

function tamYanit(i: Istek, sonuc = 'tazelendi', etiket = 3): Yanit {
  return {
    kod: 200,
    sonuclar: i.govde.events.map((e) => ({ ref: String(e.ref), surum: Number(e.surum), sonuc, etiket_sayisi: etiket })),
  }
}

/** Uç sözleşmesi (apps/site/lib/tazeleme/isle.ts BATCH): zarf ve iç olay şekli. İhlal listesi döner. */
function zarfIhlalleri(i: Istek): string[] {
  const ih: string[] = []
  const g = i.govde
  kontrol(ih, js(Object.keys(g).sort()) === js(['event_id', 'events', 'type']), `zarf anahtarlari: ${js(Object.keys(g))}`)
  kontrol(ih, UUID_RE.test(String(g.event_id)), `event_id uuid degil: ${String(g.event_id)}`)
  kontrol(ih, g.type === 'BATCH', `type BATCH degil: ${String(g.type)}`)
  kontrol(ih, Array.isArray(g.events) && g.events.length >= 1 && g.events.length <= 500, `olay sayisi 1..500 disi: ${g.events?.length}`)
  for (const e of g.events ?? []) {
    kontrol(ih, typeof e.ref === 'string' && e.ref.length >= 1 && e.ref.length <= 128, `ref metin degil: ${js(e.ref)}`)
    kontrol(ih, typeof e.surum === 'number', `surum sayi degil: ${js(e.surum)}`)
    kontrol(ih, ['INSERT', 'UPDATE', 'DELETE'].includes(String(e.type)), `olay turu gecersiz: ${String(e.type)}`)
    kontrol(ih, typeof e.table === 'string' && e.table.length >= 1 && e.table.length <= 128, `tablo gecersiz: ${js(e.table)}`)
    kontrol(ih, e.schema === 'public', `schema public degil: ${js(e.schema)}`)
    kontrol(ih, e.record === null || typeof e.record === 'object', 'record nesne/null degil')
    kontrol(ih, e.old_record === null || typeof e.old_record === 'object', 'old_record nesne/null degil')
    kontrol(ih, !(e.record === null && e.old_record === null), 'record ve old_record birlikte null')
    const tutarli = e.type === 'INSERT' ? e.old_record === null && e.record !== null : e.type === 'DELETE' ? e.record === null && e.old_record !== null : e.record !== null && e.old_record !== null
    kontrol(ih, tutarli, `olay turu ${String(e.type)} ile record/old_record tutarsiz`)
  }
  return ih
}

/** Parça sınırları: ≤ 100 olay ve ≤ 200 KB (gövde metni, ucun gördüğü bayt). */
function parcaIhlalleri(i: Istek): string[] {
  const ih: string[] = []
  const bayt = Buffer.byteLength(i.metin, 'utf8')
  kontrol(ih, i.govde.events.length <= 100, `parcada ${i.govde.events.length} olay (en cok 100)`)
  kontrol(ih, bayt <= 204800, `parca govdesi ${bayt} bayt (en cok 204800)`)
  return ih
}

// ───────────────────────────── senaryolar ─────────────────────────────
// Her senaryo ihlal listesi döner; temiz migration'da boş, bozulmuş kopyada beklenen sebeple dolu olmalıdır.

type Senaryo = (c: Client) => Promise<string[]>

const senaryoBirlesme: Senaryo = async (c) => {
  const ih: string[] = []
  await sifirla(c)
  const [id] = await ekle(c, 'katalog_aile')
  let k = await kuyruk(c)
  kontrol(ih, k.length === 1 && k[0].surum === 1 && !k[0].eski_var && k[0].yeni_var && k[0].durum === 'bekliyor', `INSERT: tek satir, surum 1, eski yok, yeni var beklendi: ${js(k)}`)
  await c.query("update public.katalog_aile set ad = 'b' where id = $1", [id])
  await c.query("update public.katalog_aile set ad = 'c' where id = $1", [id])
  k = await kuyruk(c)
  kontrol(ih, k.length === 1 && k[0].surum === 3, `INSERT + 2 UPDATE tek satirda birlesmeli (surum 3): ${js(k)}`)
  kontrol(ih, k.length === 1 && !k[0].eski_var, 'INSERT sonrasi UPDATE olay turunu INSERT tutmali (eski gorunum yok)')
  const son = await c.query<{ ad: string }>("select yeni_kayit ->> 'ad' as ad from public.katalog_tazeleme_kuyrugu")
  kontrol(ih, son.rows[0]?.ad === 'c', `yeni_kayit son goruntu olmali (c): ${js(son.rows)}`)
  // UPDATE: ilk eski görüntü kalır
  await c.query('truncate public.katalog_tazeleme_kuyrugu')
  await c.query("update public.katalog_aile set ad = 'd' where id = $1", [id])
  await c.query("update public.katalog_aile set ad = 'e' where id = $1", [id])
  const g = await c.query<{ eski: string; yeni: string }>("select eski_kayit ->> 'ad' as eski, yeni_kayit ->> 'ad' as yeni from public.katalog_tazeleme_kuyrugu")
  kontrol(ih, g.rows.length === 1 && g.rows[0].eski === 'c' && g.rows[0].yeni === 'e', `UPDATE: ilk eski goruntu (c) kalmali, yeni son (e): ${js(g.rows)}`)
  return ih
}

const senaryoDegismeyenUpdate: Senaryo = async (c) => {
  const ih: string[] = []
  await sifirla(c)
  const [id] = await ekle(c, 'katalog_aile')
  await c.query('truncate public.katalog_tazeleme_kuyrugu')
  await c.query('update public.katalog_aile set ad = ad where id = $1', [id]) // updated_at damgasi oynar, baska bir sey degismez
  kontrol(ih, (await kuyruk(c)).length === 0, 'degismeyen UPDATE (yalniz updated_at) kuyruga girmemeli')
  await c.query("update public.katalog_aile set ad = 'z' where id = $1", [id])
  await c.query("update public.katalog_aile set ad = 'z' where id = $1", [id])
  const k = await kuyruk(c)
  kontrol(ih, k.length === 1 && k[0].surum === 1, `gercek degisiklik 1 kez, ayni degerle ikinci UPDATE sayilmamali (surum 1): ${js(k)}`)
  return ih
}

const senaryoYuzTekSatir: Senaryo = async (c) => {
  const ih: string[] = []
  await sifirla(c)
  const ids = await ekle(c, 'katalog_aile', 100)
  await c.query('truncate public.katalog_tazeleme_kuyrugu')
  // katalog_isle gibi: satir satir AYRI UPDATE ifadeleri, iki tur
  await c.query(`do $$ declare r record; begin
      for r in select id from public.katalog_aile loop update public.katalog_aile set ad = 'tur1' where id = r.id; end loop;
      for r in select id from public.katalog_aile loop update public.katalog_aile set ad = 'tur2' where id = r.id; end loop;
    end $$`)
  const k = await kuyruk(c)
  kontrol(ih, ids.length === 100 && k.length === 100, `100 tek satirlik UPDATE x2 = 100 kuyruk satiri beklendi, bulunan ${k.length}`)
  kontrol(ih, k.every((x) => x.surum === 2), 'her satir surum 2 (iki yazim birlesti) olmali')
  return ih
}

const senaryoMatris: Senaryo = async (c) => {
  const ih: string[] = []
  await sifirla(c)
  const tablolar = tabloListesi(lf(YOL.mig))
  for (const t of tablolar) {
    await c.query('truncate public.katalog_tazeleme_kuyrugu')
    const [id] = await ekle(c, t)
    let k = await kuyruk(c)
    kontrol(ih, k.length === 1 && k[0].tablo === t && k[0].kayit_id === id && !k[0].eski_var, `${t}: INSERT kuyruga girmedi ya da bozuk: ${js(k)}`)
    await c.query(`update public.${t} set ad = 'degisti' where id = $1`, [id])
    k = await kuyruk(c)
    kontrol(ih, k.length === 1 && k[0].surum === 2, `${t}: UPDATE ayni satirda birlesmeli (surum 2): ${js(k)}`)
    // silme: yalniz katalog_kategori_sss'te tetik var (gercek tablolarda silmeyi katalog_silme_engeli reddeder)
    await c.query('truncate public.katalog_tazeleme_kuyrugu')
    await c.query(`delete from public.${t} where id = $1`, [id])
    k = await kuyruk(c)
    if (t === 'katalog_kategori_sss') {
      kontrol(ih, k.length === 1 && k[0].eski_var && !k[0].yeni_var, `katalog_kategori_sss: DELETE eski goruntuyle kuyruga girmeli: ${js(k)}`)
    } else {
      kontrol(ih, k.length === 0, `${t}: DELETE tetigi olmamali (silmeyi katalog_silme_engeli reddeder), kuyruk: ${js(k)}`)
    }
  }
  // muaf tablolar ve site_settings: kuyruga HIC yazmaz
  await c.query('truncate public.katalog_tazeleme_kuyrugu')
  for (const t of MUAF) {
    if (t === 'katalog_model_stok') {
      await c.query('insert into public.katalog_model_stok (tenant_id, stok_adedi) values (gen_random_uuid(), 1)')
      await c.query('update public.katalog_model_stok set stok_adedi = 2')
    } else {
      const [id] = await ekle(c, t)
      await c.query(`update public.${t} set ad = 'degisti' where id = $1`, [id])
    }
  }
  await c.query("insert into public.site_settings (key, value) values ('satis_kipi', 'a')")
  await c.query("update public.site_settings set value = 'b'")
  kontrol(ih, (await kuyruk(c)).length === 0, 'muaf tablolar ve site_settings kuyruga yazmamali')
  const sayim = await c.query<{ n: string }>("select count(*) as n from pg_trigger where tgname like 'katalog_tazeleme_kuyrugu_%' and not tgisinternal")
  kontrol(ih, Number(sayim.rows[0].n) === 49, `tetik sayisi 49 (24x2 + sss DELETE) beklendi: ${sayim.rows[0].n}`)
  const w = await c.query<{ n: string }>(
    "select count(*) as n from pg_trigger where tgname = 'katalog_tazeleme_kuyrugu_guncelle_tg' and not tgisinternal and pg_get_triggerdef(oid) like '%IS DISTINCT FROM%updated_at%'",
  )
  kontrol(ih, Number(w.rows[0].n) === 24, `24 UPDATE tetiginin 24'unde updated_at haric WHEN kosulu olmali: ${w.rows[0].n}`)
  return ih
}

const senaryoKiraci: Senaryo = async (c) => {
  const ih: string[] = []
  await sifirla(c)
  const a = crypto.randomUUID()
  const b = crypto.randomUUID()
  const [idA] = await ekle(c, 'katalog_marka', 1, { tenant: a })
  const [idB] = await ekle(c, 'katalog_marka', 1, { tenant: b })
  const k = await kuyruk(c)
  kontrol(ih, k.length === 2 && k.find((x) => x.kayit_id === idA)?.tenant_id === a && k.find((x) => x.kayit_id === idB)?.tenant_id === b, `kuyruk satiri kendi kiracisini tasimali: ${js(k)}`)
  // Anahtar kiracılıdır: aynı (tablo, kayit_id) iki kiracı için birlikte bulunabilmeli (tenant'sız anahtar bir kiracının güncellemesini ötekinin üstüne yazardı).
  try {
    await c.query("insert into public.katalog_tazeleme_kuyrugu (tenant_id, tablo, kayit_id) values ($1, 'x_tablo', $3), ($2, 'x_tablo', $3)", [a, b, crypto.randomUUID()])
  } catch (e) {
    ih.push(`iki kiracinin ayni (tablo, kayit_id)'si birlikte kuyruga giremedi: ${(e as Error).message}`)
  }
  return ih
}

const senaryoFailClosed: Senaryo = async (c) => {
  const ih: string[] = []
  await sifirla(c)
  await c.query("alter table public.katalog_tazeleme_kuyrugu add constraint fx_zorla check (tablo <> 'katalog_aile')")
  let hata: string | null = null
  try {
    await c.query("insert into public.katalog_aile (tenant_id, ad) values (gen_random_uuid(), 'x')")
  } catch (e) {
    hata = (e as Error).message
  }
  const n = await c.query<{ n: string }>('select count(*) as n from public.katalog_aile')
  kontrol(ih, hata !== null, 'kuyruk yazimi patladiginda katalog yazimi BASARILI oldu: fail-open (sessiz kayip)')
  kontrol(ih, Number(n.rows[0].n) === 0, `kuyruk hatasi katalog yazimini geri almali, satir sayisi ${n.rows[0].n}`)
  await c.query('alter table public.katalog_tazeleme_kuyrugu drop constraint fx_zorla')
  return ih
}

const senaryoKapi: Senaryo = async (c) => {
  const ih: string[] = []
  await sifirla(c)
  await ekle(c, 'katalog_aile', 3)
  let s = await bosalt(c)
  kontrol(ih, s.gonderilen_olay === 0 && (await istekler(c)).length === 0, `taze yazimdan hemen sonra gonderim OLMAMALI: ${js(s)}`)
  await c.query("update public.katalog_tazeleme_kuyrugu set son_zaman = clock_timestamp() - interval '59 seconds'")
  s = await bosalt(c)
  kontrol(ih, s.gonderilen_olay === 0, `59 sn sessizlik yetmez: ${js(s)}`)
  // kuyruk geneli: bir satir eski, biri taze → kapi KAPALI
  await ekle(c, 'katalog_aile', 1)
  await c.query("update public.katalog_tazeleme_kuyrugu set son_zaman = clock_timestamp() - interval '5 minutes' where id <= 3")
  s = await bosalt(c)
  kontrol(ih, s.gonderilen_olay === 0, `kuyruk GENELI sessiz degilken (bir satir taze) gonderim olmamali: ${js(s)}`)
  await c.query("update public.katalog_tazeleme_kuyrugu set son_zaman = clock_timestamp() - interval '61 seconds'")
  s = await bosalt(c)
  kontrol(ih, s.gonderilen_olay === 4 && s.gonderilen_parca === 1 && (await istekler(c)).length === 1, `61 sn sessizlikten sonra tek parcada 4 olay gitmeli: ${js(s)}`)
  // azami bekleme: taze yazim akisi surerken de gonderim olur
  await sifirla(c)
  await ekle(c, 'katalog_aile', 2)
  await c.query("update public.katalog_tazeleme_kuyrugu set ilk_zaman = clock_timestamp() - interval '9 minutes'")
  s = await bosalt(c)
  kontrol(ih, s.gonderilen_olay === 0, `9 dk bekleme (sessizlik yok) henuz azami degil: ${js(s)}`)
  await c.query("update public.katalog_tazeleme_kuyrugu set ilk_zaman = clock_timestamp() - interval '11 minutes'")
  s = await bosalt(c)
  kontrol(ih, s.gonderilen_olay === 2, `10 dk azami bekleme asilinca sessizlik olmasa da gonderilmeli: ${js(s)}`)
  return ih
}

const senaryoParcalar: Senaryo = async (c) => {
  const ih: string[] = []
  // (a) 1306 kucuk satir: olay sayisi sinirini ölçer
  await sifirla(c)
  await ekle(c, 'katalog_model', 1306)
  await c.query('truncate public.katalog_tazeleme_kuyrugu')
  await c.query("update public.katalog_model set ad = 'y'")
  let k = await kuyruk(c)
  kontrol(ih, k.length === 1306, `1306 satirlik toplu yazim 1306 kuyruk satiri uretmeli: ${k.length}`)
  await yasland(c, 120)
  let s = await bosalt(c)
  kontrol(ih, (s.gonderilen_parca ?? 99) <= 10, `tur basina en cok 10 parca: ${js(s)}`)
  const gorulen = new Map<string, number>()
  let tur = 0
  let toplamParca = 0
  for (; tur < 40; tur += 1) {
    const ist = await istekler(c)
    for (const i of ist) {
      for (const x of parcaIhlalleri(i)) ih.push(`tur ${tur} istek ${i.id}: ${x}`)
      for (const x of zarfIhlalleri(i).slice(0, 3)) ih.push(`tur ${tur} istek ${i.id}: ${x}`)
      for (const e of i.govde.events) gorulen.set(String(e.ref), (gorulen.get(String(e.ref)) ?? 0) + 1)
      toplamParca += 1
      await yanitla(c, i.id, tamYanit(i))
    }
    if (tur === 0) {
      kontrol(ih, ist.length === s.gonderilen_parca && ist.length >= 2, `ilk turda ${s.gonderilen_parca} parca beklendi, kayitli ${ist.length}`)
      kontrol(ih, ist.every((i) => i.govde.events.length <= 100), 'ilk tur: parca basina en cok 100 olay')
    }
    await c.query('truncate net.istek_kaydi')
    s = await bosalt(c)
    k = await kuyruk(c)
    if (k.length === 0) break
    if (s.gonderilen_olay === 0 && !k.some((x) => x.durum === 'gonderildi')) break
  }
  kontrol(ih, k.length === 0, `1306 satir turlar icinde bosalmali, kalan ${k.length}`)
  kontrol(ih, gorulen.size === 1306 && [...gorulen.values()].every((n) => n === 1), `her satir TAM bir kez gonderilmeli: farkli ${gorulen.size}, tekrar ${[...gorulen.values()].filter((n) => n !== 1).length}`)
  kontrol(ih, toplamParca >= 14, `1306 olay en az 14 parca ister (100/parca): ${toplamParca}`)

  // (b) buyuk satirlar: bayt sinirini ölçer (300 satir x ~16 KB olay)
  await sifirla(c)
  await ekle(c, 'katalog_model', 300, { teknikBayt: 8000 })
  await c.query('truncate public.katalog_tazeleme_kuyrugu')
  await c.query("update public.katalog_model set ad = 'y'")
  await yasland(c, 120)
  s = await bosalt(c)
  const ist = await istekler(c)
  kontrol(ih, ist.length >= 2 && ist.length <= 10, `tur basina en cok 10 parca (buyuk satirlar birden cok parcaya bolunmeli, <=10): ${ist.length}`)
  for (const i of ist) for (const x of parcaIhlalleri(i)) ih.push(`buyuk satir istek ${i.id}: ${x}`)
  kontrol(ih, ist.reduce((t, i) => t + i.govde.events.length, 0) === s.gonderilen_olay, 'gonderilen_olay kayitli olaylarla eslesmeli')
  return ih
}

const senaryoBuyukOlay: Senaryo = async (c) => {
  const ih: string[] = []
  await sifirla(c)
  // (a) eski + yeni goruntu ~260 KB sigmaz ama yeni goruntu tek basina sigar: eski goruntu dusurulerek gider (denetim O-3, guvenli dusus)
  const [orta] = await ekle(c, 'katalog_model', 1, { teknikBayt: 130000 })
  // (b) yeni goruntu tek basina ~250 KB: hicbir bicimde sigmaz, KALICI
  const [dev] = await ekle(c, 'katalog_model', 1, { teknikBayt: 250000 })
  await ekle(c, 'katalog_model', 2)
  await c.query('truncate public.katalog_tazeleme_kuyrugu')
  await c.query("update public.katalog_model set ad = 'y'")
  await yasland(c, 120)
  const s = await bosalt(c)
  const k = await kuyruk(c)
  const devSatir = k.find((x) => x.kayit_id === dev)
  const ortaSatir = k.find((x) => x.kayit_id === orta)
  kontrol(ih, devSatir?.durum === 'kalici_hata' && devSatir?.son_hata === 'olay-cok-buyuk', `parcaya sigmayan olay KALICI olay-cok-buyuk olmali: ${js(devSatir)}`)
  kontrol(ih, ortaSatir?.durum === 'gonderildi', `eski goruntu dusurulerek sigan UPDATE gonderilmeli: ${js(ortaSatir)}`)
  const ist = await istekler(c)
  const ortaOlay = ist.flatMap((i) => i.govde.events).find((e) => e.ref === ortaSatir?.id)
  kontrol(ih, ortaOlay?.type === 'UPDATE' && ortaOlay?.old_record === null && ortaOlay?.record !== null, `eski goruntu dusurulerek giden olay UPDATE, old_record null, record dolu olmali: ${js(ortaOlay && { type: ortaOlay.type, eski: ortaOlay.old_record === null })}`)
  kontrol(ih, s.gonderilen_olay === 3, `diger iki olay ve eski goruntusu dusurulen olay gonderilmeli (3): ${js(s)}`)
  for (const i of ist) for (const x of parcaIhlalleri(i)) ih.push(x)
  return ih
}

const senaryoImza: Senaryo = async (c) => {
  const ih: string[] = []
  await sifirla(c)
  await ekle(c, 'katalog_aile', 2)
  await yasland(c, 120)
  const once = Math.floor(Date.now() / 1000)
  await bosalt(c)
  const [i1] = await istekler(c)
  kontrol(ih, i1 !== undefined, 'istek kaydedilmedi')
  if (!i1) return ih
  for (const x of zarfIhlalleri(i1)) ih.push(x)
  kontrol(ih, i1.url === ADRES, `hedef adres Vault'tan gelmeli: ${i1.url}`)
  kontrol(ih, i1.timeout_ms === 20000, `zaman asimi 20 sn olmali: ${i1.timeout_ms}`)
  const z = i1.headers['x-webhook-timestamp']
  kontrol(ih, /^\d{10}$/.test(String(z)) && Math.abs(Number(z) - once) <= 15, `zaman damgasi saniye cinsinden simdiki zaman olmali: ${String(z)}`)
  // SQL-Node ÇAPRAZ VEKTÖR: imza, Node'un bağımsız hesapladığı HMAC-SHA256(zaman + '.' + ham gövde) ile eşit olmalı
  const beklenen = crypto.createHmac('sha256', SIR).update(`${String(z)}.${i1.metin}`).digest('hex')
  kontrol(ih, i1.headers['x-webhook-signature'] === beklenen, 'imza Node HMAC-SHA256(sir, zaman.govde) ile ESIT DEGIL (SQL-Node capraz vektor)')
  kontrol(ih, i1.headers['Content-Type'] === 'application/json', 'Content-Type application/json olmali')
  // her denemede YENİ event_id: 500 al, bekleme süresini geçir, yeniden gönder
  await yanitla(c, i1.id, { kod: 500 })
  await bosalt(c)
  await c.query("update public.katalog_tazeleme_kuyrugu set sonraki_deneme_zamani = clock_timestamp() - interval '1 second'")
  await bosalt(c)
  const ist = await istekler(c)
  kontrol(ih, ist.length === 2, `yeniden deneme ikinci bir istek uretmeli: ${ist.length}`)
  if (ist.length === 2) {
    kontrol(ih, ist[0].govde.event_id !== ist[1].govde.event_id, 'her denemede YENI event_id olmali (ayni event_id kalici tekrar korumasinda 401 olur)')
    kontrol(ih, ist[0].headers['x-webhook-signature'] !== ist[1].headers['x-webhook-signature'], 'her denemede imza farkli olmali')
    const b2 = crypto.createHmac('sha256', SIR).update(`${ist[1].headers['x-webhook-timestamp']}.${ist[1].metin}`).digest('hex')
    kontrol(ih, ist[1].headers['x-webhook-signature'] === b2, 'ikinci denemenin imzasi da Node HMAC ile esit olmali')
  }
  return ih
}

/** Bir turda `n` satırı kuyruğa alır, eskitir, gönderir; (satırlar, istek) döner. */
async function gonder(c: Client, n: number, tablo = 'katalog_aile'): Promise<{ ids: string[]; istek: Istek }> {
  await sifirla(c)
  const ids = await ekle(c, tablo, n)
  await yasland(c, 120)
  await bosalt(c)
  const [istek] = await istekler(c)
  return { ids, istek }
}

const senaryoSiniflar: Senaryo = async (c) => {
  const ih: string[] = []
  const by = async (): Promise<Map<string, Satir>> => new Map((await kuyruk(c)).map((x) => [x.id, x]))

  // A) karma sonuc siniflari tek yanitta
  {
    const { istek } = await gonder(c, 6)
    const refler = istek.govde.events.map((e) => String(e.ref))
    const siniflar: Array<[string, number]> = [['tazelendi', 3], ['ilgisiz', 0], ['eslesme-yok', 0], ['kayit-yok', 0], ['kiraci-yok', 0], ['tazelendi', 0]]
    await yanitla(c, istek.id, {
      kod: 200,
      sonuclar: istek.govde.events.map((e, i) => ({ ref: String(e.ref), surum: Number(e.surum), sonuc: siniflar[i][0], etiket_sayisi: siniflar[i][1] })),
    })
    await bosalt(c)
    const k = await by()
    kontrol(ih, !k.has(refler[0]), 'tazelendi (etiket>0) satiri SILINMELI')
    kontrol(ih, !k.has(refler[1]), 'ilgisiz satiri SILINMELI')
    const g = (i: number) => k.get(refler[i])
    kontrol(ih, g(2)?.durum === 'gecici_hata' && g(2)?.son_hata === 'eslesme-yok' && g(2)?.deneme === 1, `eslesme-yok GECICI olmali: ${js(g(2))}`)
    kontrol(ih, g(3)?.durum === 'kalici_hata' && g(3)?.son_hata === 'kayit-yok', `kayit-yok KALICI olmali: ${js(g(3))}`)
    kontrol(ih, g(4)?.durum === 'kalici_hata' && g(4)?.son_hata === 'kiraci-yok', `kiraci-yok KALICI olmali: ${js(g(4))}`)
    kontrol(ih, g(5)?.durum === 'gecici_hata' && g(5)?.son_hata === 'etiket-yok', `tazelendi ama etiket_sayisi 0 (revalidated:false) basari SAYILMAMALI, satir kalmali: ${js(g(5))}`)
    kontrol(ih, (g(2)?.bekleme_sn ?? 0) > 20 && (g(2)?.bekleme_sn ?? 0) <= 32, `ilk gecici hata ~30 sn beklemeli: ${g(2)?.bekleme_sn}`)
  }
  // B..) tam yanit hatalari: her biri tum parcayi gecici yapmali, hicbir satir silinmemeli
  const hatalar: Array<[string, Yanit, string]> = [
    ['500', { kod: 500 }, 'http-500'],
    ['401', { kod: 401, ham: '{"error":"Unauthorized"}' }, 'http-401'],
    ['zaman asimi', { kod: null, zamanAsimi: true }, 'zaman-asimi'],
    ['200 ama JSON degil', { kod: 200, ham: 'oops' }, 'yanit-bozuk'],
    ['200 ama sonuclar yok', { kod: 200, ham: '{"revalidated":false}' }, 'yanit-bozuk'],
    ['200 ama satir yanitta yok', { kod: 200, sonuclar: [{ ref: '99999', surum: 1, sonuc: 'tazelendi', etiket_sayisi: 2 }] }, 'yanitta-yok'],
    ['bos sonuclar dizisi', { kod: 200, sonuclar: [] }, 'yanit-bozuk'],
  ]
  for (const [ad, y, neden] of hatalar) {
    const { ids, istek } = await gonder(c, 3)
    await yanitla(c, istek.id, y)
    await bosalt(c)
    const k = await kuyruk(c)
    kontrol(ih, k.length === 3, `${ad}: hicbir satir SILINMEMELI (${k.length}/3 kaldi)`)
    kontrol(ih, k.every((x) => x.durum === 'gecici_hata' && x.son_hata === neden && x.deneme === 1 && ids.includes(x.kayit_id)), `${ad}: satirlar gecici_hata/${neden} olmali: ${js(k.map((x) => [x.durum, x.son_hata]))}`)
  }
  {
    const { istek } = await gonder(c, 2)
    await yanitla(c, istek.id, {
      kod: 200,
      sonuclar: istek.govde.events.map((e) => ({ ref: String(e.ref), surum: Number(e.surum), sonuc: 'garip', etiket_sayisi: 3 })),
    })
    await bosalt(c)
    const k = await kuyruk(c)
    kontrol(ih, k.length === 2 && k.every((x) => x.durum === 'gecici_hata' && x.son_hata === 'bilinmeyen-sonuc'), `bilinmeyen sonuc sinifi GECICI olmali: ${js(k)}`)
  }
  // E) yanitsiz: 2 dk icinde bekler, sonra gecici
  {
    await gonder(c, 2)
    await bosalt(c)
    let k = await kuyruk(c)
    kontrol(ih, k.length === 2 && k.every((x) => x.durum === 'gonderildi'), `yanit henuz yokken (2 dk icinde) satirlar gonderildi kalmali (silinmemeli): ${js(k.map((x) => x.durum))}`)
    await c.query("update public.katalog_tazeleme_kuyrugu set gonderim_zamani = clock_timestamp() - interval '3 minutes'")
    await bosalt(c)
    k = await kuyruk(c)
    kontrol(ih, k.length === 2 && k.every((x) => x.durum === 'gecici_hata' && x.son_hata === 'yanit-yok'), `2 dk sonra yanitsiz satir GECICI olmali: ${js(k.map((x) => [x.durum, x.son_hata]))}`)
  }
  // F) gecici hata beklemesi: sure dolmadan yeniden gonderilmez, dolunca YENI istekle gider; bekleme artar
  {
    const { istek } = await gonder(c, 1)
    await yanitla(c, istek.id, { kod: 500 })
    await bosalt(c)
    const sayi1 = (await istekler(c)).length
    await bosalt(c)
    kontrol(ih, (await istekler(c)).length === sayi1, 'bekleme suresi dolmadan yeniden gonderim OLMAMALI')
    await c.query("update public.katalog_tazeleme_kuyrugu set sonraki_deneme_zamani = clock_timestamp() - interval '1 second'")
    await bosalt(c)
    const ist = await istekler(c)
    kontrol(ih, ist.length === sayi1 + 1, 'sure dolunca yeniden gonderilmeli')
    await yanitla(c, ist[ist.length - 1].id, { kod: 500 })
    await bosalt(c)
    const k = await kuyruk(c)
    kontrol(ih, k[0]?.deneme === 2 && (k[0]?.bekleme_sn ?? 0) > 50 && (k[0]?.bekleme_sn ?? 0) <= 62, `ikinci hata ~60 sn beklemeli (30 sn x 2^deneme): ${js(k[0])}`)
  }
  return ih
}

const senaryoUcusta: Senaryo = async (c) => {
  const ih: string[] = []
  // ENG-1: gönderilmiş satıra gelen yeni yazma eski yanıtın onayıyla silinmez
  const { ids, istek } = await gonder(c, 1)
  await c.query("update public.katalog_aile set ad = 'ucusta-yeni' where id = $1", [ids[0]])
  let k = await kuyruk(c)
  kontrol(ih, k.length === 1 && k[0].surum === 2 && k[0].durum === 'bekliyor', `ucustaki satira yazma: surum 2 ve bekliyor olmali: ${js(k)}`)
  await yanitla(c, istek.id, tamYanit(istek))
  await bosalt(c)
  k = await kuyruk(c)
  kontrol(ih, k.length === 1 && k[0].surum === 2 && k[0].durum === 'bekliyor', `eski yanitin onayi YENI yazmayi SILMEMELI (kayip guncelleme): ${js(k)}`)
  // satır yeniden gönderilir (yeni surum, yeni istek) ve bu kez onaylanır
  await yasland(c, 120)
  await bosalt(c)
  const ist = await istekler(c)
  kontrol(ih, ist.length === 2 && Number(ist[1].govde.events[0]?.surum) === 2, `ucustaki satir YENI surumle yeniden gonderilmeli: ${js(ist.map((x) => x.govde.events.map((e) => e.surum)))}`)
  if (ist.length === 2) {
    await yanitla(c, ist[1].id, tamYanit(ist[1]))
    await bosalt(c)
    kontrol(ih, (await kuyruk(c)).length === 0, 'son surum onaylaninca satir silinmeli')
  }
  return ih
}

const senaryoInsertDeleteUcusta: Senaryo = async (c) => {
  const ih: string[] = []
  // (1) hiç gönderilmeden eklenip silinen: net sıfır, istek yok
  await sifirla(c)
  const [s1] = await ekle(c, 'katalog_kategori_sss')
  await c.query('delete from public.katalog_kategori_sss where id = $1', [s1])
  let k = await kuyruk(c)
  kontrol(ih, k.length === 1 && !k[0].eski_var && !k[0].yeni_var, `INSERT+DELETE (gonderilmemis) net sifir olmali: ${js(k)}`)
  await yasland(c, 120)
  const s = await bosalt(c)
  kontrol(ih, s.net_sifir === 1 && s.gonderilen_olay === 0 && (await kuyruk(c)).length === 0 && (await istekler(c)).length === 0, `net sifir satir gonderilmeden silinmeli: ${js(s)}`)
  // (2) INSERT gönderildi (uçuşta, işlenmiş olabilir), sonra DELETE: DELETE olayı gönderilen görüntüyü eski olarak taşımalı
  const { ids } = await gonder(c, 1, 'katalog_kategori_sss')
  await c.query('delete from public.katalog_kategori_sss where id = $1', [ids[0]])
  k = await kuyruk(c)
  kontrol(ih, k.length === 1 && k[0].eski_var && !k[0].yeni_var && k[0].durum === 'bekliyor', `gonderilmis INSERT'in DELETE'i eski goruntuyle (DELETE) beklemeli: ${js(k)}`)
  await yasland(c, 120)
  await bosalt(c)
  const ist = await istekler(c)
  const e = ist[ist.length - 1]?.govde.events[0]
  kontrol(ih, ist.length === 2 && e?.type === 'DELETE' && e?.record === null && e?.old_record !== null, `ikinci istekte DELETE olayi old_record ile gitmeli: ${js(e)}`)
  return ih
}

const senaryoZehirli: Senaryo = async (c) => {
  const ih: string[] = []
  // (a) 25 saatlik satır: geçici hata KALICI (zehirli) olur; 23 saatlik satır geçici kalır
  const { istek } = await gonder(c, 2)
  await c.query("update public.katalog_tazeleme_kuyrugu set ilk_zaman = clock_timestamp() - interval '25 hours' where id = (select min(id) from public.katalog_tazeleme_kuyrugu)")
  await c.query("update public.katalog_tazeleme_kuyrugu set ilk_zaman = clock_timestamp() - interval '23 hours' where id = (select max(id) from public.katalog_tazeleme_kuyrugu)")
  await yanitla(c, istek.id, { kod: 500 })
  await bosalt(c)
  let k = await kuyruk(c)
  kontrol(ih, k[0]?.durum === 'kalici_hata' && k[0]?.son_hata === 'zehirli-yas:http-500', `25 saatlik surekli hata ZEHIRLI olmali: ${js(k[0])}`)
  kontrol(ih, k[1]?.durum === 'gecici_hata', `23 saatlik satir hala gecici olmali: ${js(k[1])}`)
  // (b) yeniden silahlandir
  const r = await c.query<{ n: number }>('select public.katalog_tazeleme_yeniden_silahlandir() as n')
  k = await kuyruk(c)
  kontrol(ih, r.rows[0].n === 1 && k[0]?.durum === 'bekliyor' && k[0]?.deneme === 0 && k[0]?.son_hata === null, `yeniden silahlandir kalici satiri bekliyor yapmali: ${js([r.rows[0], k[0]])}`)
  // (c) Vault URL yok: satır zehirlenmez, deneme sayılmaz, istek atılmaz
  await sifirla(c)
  await ekle(c, 'katalog_aile', 2)
  await yasland(c, 120)
  await c.query("update public.katalog_tazeleme_kuyrugu set ilk_zaman = clock_timestamp() - interval '25 hours'")
  await c.query("delete from vault.secrets where name = 'yeni_site_webhook_url'")
  const s = await bosalt(c)
  k = await kuyruk(c)
  kontrol(ih, s.durum === 'sir-ya-da-url-yok', `Vault URL yokken durum sir-ya-da-url-yok olmali: ${js(s)}`)
  kontrol(ih, k.length === 2 && k.every((x) => x.durum === 'bekliyor' && x.deneme === 0 && x.son_hata === null), `Vault URL yokken satirlar ZEHIRLENMEMELI / deneme sayilmamali: ${js(k)}`)
  kontrol(ih, (await istekler(c)).length === 0, 'Vault URL yokken istek atilmamali')
  // sır yok da aynı
  await c.query("insert into vault.secrets (name, secret) values ('yeni_site_webhook_url', $1)", [ADRES])
  await c.query("delete from vault.secrets where name = 'supabase_webhook_secret'")
  const s2 = await bosalt(c)
  kontrol(ih, s2.durum === 'sir-ya-da-url-yok' && (await istekler(c)).length === 0, `Vault sirri yokken gonderim olmamali: ${js(s2)}`)
  return ih
}

const senaryoYeniYazimTazeZaman: Senaryo = async (c) => {
  const ih: string[] = []
  // Denetim O-1: kalıcı hataya düşmüş (24 saatten eski) satıra gelen yeni katalog yazımı YENİ olaydır.
  const { ids, istek } = await gonder(c, 1)
  await c.query("update public.katalog_tazeleme_kuyrugu set ilk_zaman = clock_timestamp() - interval '25 hours'")
  await yanitla(c, istek.id, { kod: 500 })
  await bosalt(c)
  let k = await kuyruk(c)
  kontrol(ih, k[0]?.durum === 'kalici_hata', `hazirlik: 25 saatlik satir zehirli olmali: ${js(k[0])}`)
  await c.query("update public.katalog_aile set ad = 'yeni' where id = $1", [ids[0]])
  // (a) yeni olay 60 sn sessizlik kapısına tabi: eski ilk_zaman kuyruk geneli 10 dk azami kapıyı hemen AÇMAMALI
  await bosalt(c)
  kontrol(ih, (await istekler(c)).length === 1, 'O-1: yeni yazim eski ilk_zaman yuzunden hemen gonderilmemeli (azami kapi erken acildi)')
  // (b) tek geçici hata yeni olayı zehirlememeli
  await yasland(c, 120)
  await bosalt(c)
  const ist = await istekler(c)
  kontrol(ih, ist.length === 2, `O-1: yeni yazim gonderilmeli: ${ist.length}`)
  if (ist.length === 2) {
    await yanitla(c, ist[1].id, { kod: 500 })
    await bosalt(c)
  }
  k = await kuyruk(c)
  kontrol(ih, k[0]?.durum === 'gecici_hata' && k[0]?.son_hata === 'http-500', `O-1: kalici hatali satira yeni yazim tek 5xx ile zehirlenmemeli (gecici olmali): ${js(k[0])}`)
  return ih
}

const senaryoSkipLocked: Senaryo = async (c) => {
  const ih: string[] = []
  await sifirla(c)
  await ekle(c, 'katalog_aile', 5)
  await yasland(c, 120)
  const baglanti = (await c.query<{ d: string }>('select current_database() as d')).rows[0].d
  const u = new URL(URL_)
  u.pathname = `/${baglanti}`
  const a = new Client({ connectionString: u.toString() })
  const b = new Client({ connectionString: u.toString() })
  await a.connect()
  await b.connect()
  try {
    await a.query('begin')
    const sa = await a.query<{ r: BosaltSonuc }>('select public.katalog_tazeleme_bosalt() as r')
    kontrol(ih, sa.rows[0].r.gonderilen_olay === 5, `birinci boşaltici 5 olay gondermeli: ${js(sa.rows[0].r)}`)
    // ikinci boşaltıcı aynı satırları BEKLEMEZ ve çift göndermez
    await b.query("set lock_timeout = '1500ms'")
    let sb: BosaltSonuc | null = null
    let hata: string | null = null
    try {
      sb = (await b.query<{ r: BosaltSonuc }>('select public.katalog_tazeleme_bosalt() as r')).rows[0].r
    } catch (e) {
      hata = (e as Error).message
    }
    kontrol(ih, hata === null, `ikinci boşaltici kilitli satirlari BEKLEDI (for update skip locked yok): ${hata}`)
    kontrol(ih, sb?.gonderilen_olay === 0, `ikinci boşaltici kilitli satirlari GONDERMEMELI (cift gonderim): ${js(sb)}`)
    await a.query('commit')
  } finally {
    await a.query('rollback').catch(() => undefined)
    await a.end().catch(() => undefined)
    await b.end().catch(() => undefined)
  }
  kontrol(ih, (await istekler(c)).length === 1, 'iki boşaltici toplam 1 istek atmali')
  return ih
}

const senaryoAcl: Senaryo = async (c) => {
  const ih: string[] = []
  const r = await c.query<{ rol: string; tablo_oku: boolean; tablo_yaz: boolean; tablo_sil: boolean; seq: boolean }>(`
    select r.rol,
           has_table_privilege(r.rol, 'public.katalog_tazeleme_kuyrugu', 'select') as tablo_oku,
           has_table_privilege(r.rol, 'public.katalog_tazeleme_kuyrugu', 'insert, update') as tablo_yaz,
           has_table_privilege(r.rol, 'public.katalog_tazeleme_kuyrugu', 'delete') as tablo_sil,
           has_sequence_privilege(r.rol, 'public.katalog_tazeleme_kuyrugu_id_seq', 'usage, select, update') as seq
      from (values ('anon'), ('authenticated')) r(rol)`)
  for (const x of r.rows) {
    kontrol(ih, !x.tablo_oku && !x.tablo_yaz && !x.tablo_sil, `${x.rol} kuyruk tablosuna ERISEBILIYOR`)
    kontrol(ih, !x.seq, `${x.rol} kuyruk kimlik sirasina ERISEBILIYOR`)
  }
  for (const f of DORT_FONKSIYON) {
    const e = await c.query<{ rol: string; var_mi: boolean }>(
      `select r.rol, has_function_privilege(r.rol, 'public.${f}', 'execute') as var_mi from (values ('anon'), ('authenticated'), ('service_role')) r(rol)`,
    )
    for (const x of e.rows) kontrol(ih, !x.var_mi, `${x.rol} public.${f} fonksiyonunu CAGIRABILIYOR`)
  }
  const d = await c.query<{ rls: boolean; politika: string; anahtar: string }>(`
    select c.relrowsecurity as rls,
           (select count(*)::text from pg_policies where schemaname = 'public' and tablename = 'katalog_tazeleme_kuyrugu') as politika,
           (select pg_get_constraintdef(oid) from pg_constraint where conname = 'katalog_tazeleme_kuyrugu_anahtar_uq') as anahtar
      from pg_class c where c.oid = 'public.katalog_tazeleme_kuyrugu'::regclass`)
  kontrol(ih, d.rows[0].rls === true, 'kuyruk tablosunda RLS kapali')
  kontrol(ih, d.rows[0].politika === '0', `kuyruk tablosunda politika olmamali: ${d.rows[0].politika}`)
  kontrol(ih, /tenant_id/.test(d.rows[0].anahtar ?? ''), `tekil anahtar tenant_id icermeli: ${d.rows[0].anahtar}`)
  return ih
}

const SENARYOLAR: Array<[string, Senaryo]> = [
  ['birlesme (tekil anahtar, surum, ilk eski goruntu)', senaryoBirlesme],
  ['degismeyen UPDATE kuyruga girmez', senaryoDegismeyenUpdate],
  ['100 tek satirlik UPDATE = tekil anahtar kadar satir', senaryoYuzTekSatir],
  ['24 tablo matrisi + muaflar + DELETE yalniz sss + WHEN', senaryoMatris],
  ['kiraci ayrimi', senaryoKiraci],
  ['fail-closed', senaryoFailClosed],
  ['kapi: 60 sn sessizlik, kuyruk geneli, 10 dk azami', senaryoKapi],
  ['parcalar: 1306 satir, olay ve bayt siniri, tur siniri, her satir tam bir kez', senaryoParcalar],
  ['parcaya sigmayan olay kalici', senaryoBuyukOlay],
  ['imza: Node HMAC capraz vektor, her denemede yeni event_id', senaryoImza],
  ['sinif sozlesmesi (tazelendi/ilgisiz/eslesme-yok/kayit-yok/kiraci-yok/5xx/401/zaman asimi/yanitsiz/bozuk/etiket 0)', senaryoSiniflar],
  ['ucusta yazma (ENG-1): kayip guncelleme yok', senaryoUcusta],
  ['INSERT+DELETE: net sifir ve ucustaki INSERT icin DELETE', senaryoInsertDeleteUcusta],
  ['zehirli tavan, yeniden silahlandir, Vault yok = zehirlenmez', senaryoZehirli],
  ['kalici hatali satira yeni yazim: taze ilk_zaman (O-1)', senaryoYeniYazimTazeZaman],
  ['iki baglanti: for update skip locked', senaryoSkipLocked],
  ['ACL: tablo + dort fonksiyon, RLS', senaryoAcl],
]

// ───────────────────────────── sabotajlar ─────────────────────────────
// Her sabotaj bilerek bozulmuş migration kopyasında ilgili senaryonun beklenen sebeple KIRMIZI verdiğini ölçer.

interface Sabotaj {
  ad: string
  boz: (m: string) => string
  senaryo: Senaryo
  beklenen: string
}

const SABOTAJLAR: Sabotaj[] = [
  { ad: 'S-1 surum artmaz', boz: (m) => boz(m, 'surum                 = k.surum + 1,', 'surum                 = k.surum,'), senaryo: senaryoBirlesme, beklenen: 'surum 3' },
  {
    ad: 'S-2 yazimda durum bekliyor\'a donmez (ucustaki satir takilir)',
    boz: (m) => boz(m, "        durum                 = 'bekliyor',\n        deneme                = 0,", '        deneme                = 0,'),
    senaryo: senaryoUcusta,
    beklenen: 'YENI yazmayi SILMEMELI',
  },
  {
    ad: 'S-3 onay surum ve durum kosulsuz (kayip guncelleme)',
    boz: (m) =>
      boz(
        boz(m, "        durum                 = 'bekliyor',\n        deneme                = 0,", '        deneme                = 0,'),
        "where k.id = v_satir.id and k.durum = 'gonderildi' and k.surum = v_satir.gonderilen_surum;\n      get diagnostics v_n = row_count;\n      v_onay",
        'where k.id = v_satir.id;\n      get diagnostics v_n = row_count;\n      v_onay',
      ),
    senaryo: senaryoUcusta,
    beklenen: 'kayip guncelleme',
  },
  {
    ad: 'S-4 WHEN kosulu kalkar (updated_at degisimi kuyruga girer)',
    boz: (m) => boz(m, "      || 'when ((to_jsonb(new) - ''updated_at'') is distinct from (to_jsonb(old) - ''updated_at'')) '\n", ''),
    senaryo: senaryoDegismeyenUpdate,
    beklenen: 'degismeyen UPDATE',
  },
  { ad: 'S-5 bir tablo listeden dusur', boz: (m) => boz(m, "    'katalog_ozellik_grup',\n", ''), senaryo: senaryoMatris, beklenen: 'katalog_ozellik_grup' },
  {
    ad: "S-6 tekil anahtar tenant_id'siz",
    boz: (m) => boz(boz(m, 'unique (tenant_id, tablo, kayit_id)', 'unique (tablo, kayit_id)'), 'on conflict (tenant_id, tablo, kayit_id) do update', 'on conflict (tablo, kayit_id) do update'),
    senaryo: senaryoKiraci,
    beklenen: 'birlikte kuyruga giremedi',
  },
  {
    ad: 'S-7 enqueue fail-open (EXCEPTION yutar)',
    boz: (m) =>
      boz(
        m,
        "  return null;\nend;\n$f$;\n\nrevoke all on function public.katalog_tazeleme_kuyrukla()",
        "  return null;\nexception when others then\n  raise warning 'kuyruk yazilamadi';\n  return null;\nend;\n$f$;\n\nrevoke all on function public.katalog_tazeleme_kuyrukla()",
      ),
    senaryo: senaryoFailClosed,
    beklenen: 'fail-open',
  },
  {
    ad: 'S-8 tablo REVOKE kalkar',
    boz: (m) => boz(m, 'revoke all on table public.katalog_tazeleme_kuyrugu from public, anon, authenticated;\n', ''),
    senaryo: senaryoAcl,
    beklenen: 'kuyruk tablosuna ERISEBILIYOR',
  },
  {
    ad: 'S-9 boşaltici REVOKE yalniz public',
    boz: (m) => boz(m, 'revoke all on function public.katalog_tazeleme_bosalt() from public, anon, authenticated, service_role;', 'revoke all on function public.katalog_tazeleme_bosalt() from public;'),
    senaryo: senaryoAcl,
    beklenen: 'katalog_tazeleme_bosalt() fonksiyonunu CAGIRABILIYOR',
  },
  {
    ad: 'S-10 etiket_sayisi 0 (revalidated:false) basari sayilir',
    boz: (m) => boz(m, "if jsonb_typeof(v_elem -> 'etiket_sayisi') = 'number' and (v_elem -> 'etiket_sayisi')::numeric > 0 then", 'if true then'),
    senaryo: senaryoSiniflar,
    beklenen: 'revalidated:false',
  },
  {
    ad: 'S-11 eslesme-yok basari sayilir',
    boz: (m) => boz(m, "          when 'eslesme-yok' then\n            v_karar := 'gecici'; v_neden := 'eslesme-yok';", "          when 'eslesme-yok' then\n            v_karar := 'ack';"),
    senaryo: senaryoSiniflar,
    beklenen: 'eslesme-yok GECICI olmali',
  },
  {
    ad: 'S-12 kayit-yok gecici sayilir (sonsuz yeniden deneme)',
    boz: (m) => boz(m, "          when 'kayit-yok' then\n            v_karar := 'kalici'; v_neden := 'kayit-yok';", "          when 'kayit-yok' then\n            v_karar := 'gecici'; v_neden := 'kayit-yok';"),
    senaryo: senaryoSiniflar,
    beklenen: 'kayit-yok KALICI olmali',
  },
  {
    ad: 'S-13 5xx yanit basari sayilir (silme gonderimden once)',
    boz: (m) => boz(m, "      v_karar := 'gecici'; v_neden := 'http-' || v_kod::text;", "      v_karar := 'ack';"),
    senaryo: senaryoSiniflar,
    beklenen: 'hicbir satir SILINMEMELI',
  },
  {
    ad: 'S-14 yanitsiz satir silinir',
    boz: (m) => boz(m, "        v_karar := 'gecici'; v_neden := 'yanit-yok';", "        v_karar := 'ack';"),
    senaryo: senaryoSiniflar,
    beklenen: 'yanitsiz',
  },
  {
    ad: 'S-15 sessizlik kapisi kalkar',
    boz: (m) => boz(m, 'v_kapi := v_bekleyen > 0 and (v_simdi - v_en_yeni >= c_sessizlik or v_simdi - v_en_eski >= c_azami);', 'v_kapi := v_bekleyen > 0;'),
    senaryo: senaryoKapi,
    beklenen: 'hemen sonra gonderim OLMAMALI',
  },
  {
    ad: 'S-16 azami bekleme kalkar',
    boz: (m) => boz(m, 'v_kapi := v_bekleyen > 0 and (v_simdi - v_en_yeni >= c_sessizlik or v_simdi - v_en_eski >= c_azami);', 'v_kapi := v_bekleyen > 0 and (v_simdi - v_en_yeni >= c_sessizlik);'),
    senaryo: senaryoKapi,
    beklenen: '10 dk azami',
  },
  {
    ad: 'S-17 parca bayt siniri kalkar',
    boz: (m) => boz(m, 'c_parca_bayt  constant integer  := 204800;', 'c_parca_bayt  constant integer  := 2000000000;'),
    senaryo: senaryoParcalar,
    beklenen: 'en cok 204800',
  },
  {
    ad: 'S-18 parca olay siniri kalkar',
    boz: (m) => boz(m, 'c_parca_olay  constant integer  := 100;', 'c_parca_olay  constant integer  := 100000;'),
    senaryo: senaryoParcalar,
    beklenen: 'en cok 100',
  },
  {
    ad: 'S-19 tur parca siniri kalkar',
    boz: (m) => boz(m, 'while v_bas <= v_toplam_say and v_parca_say < c_tur_parca loop', 'while v_bas <= v_toplam_say loop'),
    senaryo: senaryoParcalar,
    beklenen: 'tur basina en cok 10 parca',
  },
  {
    ad: 'S-20 sabit event_id (her denemede ayni)',
    boz: (m) => boz(m, "jsonb_build_object('event_id', gen_random_uuid(), 'type', 'BATCH', 'events', v_olaylar)", "jsonb_build_object('event_id', '00000000-0000-4000-8000-000000000000'::uuid, 'type', 'BATCH', 'events', v_olaylar)"),
    senaryo: senaryoImza,
    beklenen: 'YENI event_id',
  },
  {
    ad: 'S-21 imza mesajinda zaman damgasi yok',
    boz: (m) => boz(m, "extensions.hmac(v_zaman_sn || '.' || v_zarf::text, v_sir, 'sha256')", "extensions.hmac(v_zarf::text, v_sir, 'sha256')"),
    senaryo: senaryoImza,
    beklenen: 'capraz vektor',
  },
  {
    ad: 'S-22 for update skip locked kalkar',
    boz: (m) => boz(m, 'for update skip locked', 'for update', 3),
    senaryo: senaryoSkipLocked,
    beklenen: 'skip locked yok',
  },
  {
    ad: 'S-23 zehirli tavan kalkar',
    boz: (m) => boz(m, "c_zehir       constant interval := interval '24 hours';", "c_zehir       constant interval := interval '24000 hours';"),
    senaryo: senaryoZehirli,
    beklenen: 'ZEHIRLI olmali',
  },
  {
    ad: 'S-24 Vault URL yokken yine de gonderir',
    boz: (m) => boz(m, "if v_sir is null or v_sir = '' or v_url is null or v_url !~ '^https://' then", 'if false then'),
    senaryo: senaryoZehirli,
    beklenen: 'Vault URL yokken',
  },
  {
    ad: "S-25 gonderilmis INSERT'in DELETE'i net sifir sayilir",
    boz: (m) => boz(m, 'and k.gonderim_zamani is not null\n', 'and false\n'),
    senaryo: senaryoInsertDeleteUcusta,
    beklenen: 'eski goruntuyle',
  },
  {
    ad: 'S-26 parcaya sigmayan olay yine de gonderilir',
    boz: (m) => boz(m, 'if v_bayt + 2 + c_zarf_payi > c_parca_bayt then', 'if false then'),
    senaryo: senaryoBuyukOlay,
    beklenen: 'olay-cok-buyuk',
  },
  {
    ad: 'S-27 yeni yazimda ilk_zaman tazelenmez (O-1)',
    boz: (m) => boz(m, "        ilk_zaman             = case when k.durum = 'bekliyor' then k.ilk_zaman else clock_timestamp() end,\n", ''),
    senaryo: senaryoYeniYazimTazeZaman,
    beklenen: 'O-1',
  },
  {
    ad: 'S-28 birlesmede ilk eski goruntu yerine son eski goruntu',
    boz: (m) => boz(m, '                                  else k.eski_kayit\n', '                                  else excluded.eski_kayit\n'),
    senaryo: senaryoBirlesme,
    beklenen: 'ilk eski goruntu',
  },
  {
    ad: 'S-29 sigmayan UPDATE eski goruntu dusurulmeden kalici olur (O-3)',
    boz: (m) => boz(m, 'if v_bayt + 2 + c_zarf_payi > c_parca_bayt and v_satir.eski_kayit is not null and v_satir.yeni_kayit is not null then', 'if false then'),
    senaryo: senaryoBuyukOlay,
    beklenen: 'eski goruntu dusurulerek',
  },
]

// ───────────────────────────── gerçek Postgres ─────────────────────────────

describe.skipIf(!URL_)('INV-KATALOG-TAZELEME-PG-1 · katalog tazeleme kuyruğu gerçek Postgres\'te', () => {
  let yonetim: Client
  let ana: Client
  const acilanlar: string[] = []
  const istemciler: Array<{ ad: string; c: Client }> = []
  const son = `${Date.now().toString(36)}_${process.pid}`
  const SABLON = `vh_golge_ktz_sablon_${son}`
  const ANA = `vh_golge_ktz_ana_${son}`
  const uyarilar: string[] = []

  function urlDb(ad: string): string {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  async function baglan(ad: string): Promise<Client> {
    const c = new Client({ connectionString: urlDb(ad) })
    c.on('notice', (n) => uyarilar.push(String(n.message)))
    await c.connect()
    istemciler.push({ ad, c })
    return c
  }

  async function birak(ad: string): Promise<void> {
    for (const k of istemciler.filter((x) => x.ad === ad)) await k.c.end().catch(() => undefined)
    istemciler.splice(0, istemciler.length, ...istemciler.filter((x) => x.ad !== ad))
    await yonetim.query(`drop database if exists "${ad}" with (force)`).catch(() => undefined)
    const i = acilanlar.indexOf(ad)
    if (i >= 0) acilanlar.splice(i, 1)
  }

  async function klonla(ad: string): Promise<Client> {
    for (let deneme = 0; ; deneme += 1) {
      try {
        await yonetim.query(`create database "${ad}" template "${SABLON}"`)
        break
      } catch (e) {
        const kod = (e as { code?: string }).code
        if (kod !== '55006' || deneme >= 40) throw e
        await new Promise((r) => setTimeout(r, 250))
      }
    }
    acilanlar.push(ad)
    return baglan(ad)
  }

  async function uygula(c: Client, metin: string): Promise<void> {
    try {
      await c.query(metin)
    } catch (e) {
      await c.query('rollback').catch(() => undefined)
      throw e
    }
    await c.query('reset statement_timeout; reset lock_timeout')
  }

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ a: string | null; b: boolean }>(
      "select to_regclass('public.tenants')::text as a, exists (select 1 from pg_namespace where nspname = 'auth') as b",
    )
    if (k.rows[0].a || k.rows[0].b) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor (tenants / auth var): hicbir sey yazilmadi')
    await yonetim.query(`create database "${SABLON}"`)
    acilanlar.push(SABLON)
    const s = new Client({ connectionString: urlDb(SABLON) })
    await s.connect()
    try {
      await s.query(kurulumSql())
    } finally {
      await s.end()
    }
    ana = await klonla(ANA)
    await uygula(ana, lf(YOL.mig))
  }, 180_000)

  afterEach(async () => {
    for (const ad of acilanlar.filter((x) => x !== SABLON && x !== ANA)) await birak(ad)
  }, 120_000)

  afterAll(async () => {
    for (const k of istemciler) await k.c.end().catch(() => undefined)
    for (const ad of acilanlar.slice().reverse()) await yonetim?.query(`drop database if exists "${ad}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  }, 180_000)

  describe('temiz migration: her senaryo ihlalsiz', () => {
    for (const [ad, senaryo] of SENARYOLAR) {
      it(ad, async () => {
        expect(await senaryo(ana)).toEqual([])
      }, 120_000)
    }
  })

  describe('ortam guard\'ı, idempotency, geri alma', () => {
    it('pg_cron işi kurulur: ad, dakikada bir, boşaltıcıyı çağırır; migration ikinci kez uygulanır ve iş tekil kalır', async () => {
      await sifirla(ana)
      const j = await ana.query<{ n: string; schedule: string; command: string }>("select count(*) over () as n, schedule, command from cron.job where jobname = 'katalog-tazeleme-bosalt'")
      expect(j.rows.length).toBe(1)
      expect(j.rows[0].schedule).toBe('* * * * *')
      expect(j.rows[0].command).toContain('public.katalog_tazeleme_bosalt()')
      await ekle(ana, 'katalog_aile', 2)
      const once = await ana.query<{ ozet: string }>(
        "select md5(string_agg(tgrelid::regclass::text || tgname, '|' order by tgrelid::regclass::text, tgname)) as ozet from pg_trigger where tgname like 'katalog_tazeleme_kuyrugu_%' and not tgisinternal",
      )
      await uygula(ana, lf(YOL.mig))
      const sonra = await ana.query<{ ozet: string }>(
        "select md5(string_agg(tgrelid::regclass::text || tgname, '|' order by tgrelid::regclass::text, tgname)) as ozet from pg_trigger where tgname like 'katalog_tazeleme_kuyrugu_%' and not tgisinternal",
      )
      expect(sonra.rows[0].ozet, 'ikinci uygulamada tetik kumesi degismemeli').toBe(once.rows[0].ozet)
      expect((await kuyruk(ana)).length, 'ikinci uygulama kuyruk verisini silmemeli').toBe(2)
      const j2 = await ana.query<{ n: string }>("select count(*) as n from cron.job where jobname = 'katalog-tazeleme-bosalt'")
      expect(j2.rows[0].n).toBe('1')
    }, 120_000)

    it('pg_cron / pg_net / vault YOKKEN migration düşmez (uyarı verir), boşaltıcı hata vermeden döner, durum() çalışır', async () => {
      const c = await klonla(`vh_golge_ktz_guard_${son}`)
      await c.query('drop schema cron cascade; drop schema net cascade; drop schema vault cascade;')
      uyarilar.length = 0
      await uygula(c, lf(YOL.mig))
      expect(uyarilar.some((u) => u.includes('pg_cron YOK')), `pg_cron uyarisi yok: ${js(uyarilar.slice(-4))}`).toBe(true)
      expect(uyarilar.some((u) => u.includes('vault ya da pg_net YOK'))).toBe(true)
      await ekle(c, 'katalog_aile', 2)
      await c.query("update public.katalog_tazeleme_kuyrugu set son_zaman = son_zaman - interval '5 minutes', ilk_zaman = ilk_zaman - interval '25 hours'")
      const s = await c.query<{ r: BosaltSonuc }>('select public.katalog_tazeleme_bosalt() as r')
      expect(s.rows[0].r.durum).toBe('pg_net-yok')
      const k = await kuyruk(c)
      expect(k.length === 2 && k.every((x) => x.durum === 'bekliyor' && x.deneme === 0), 'pg_net yokken satirlar degismemeli').toBe(true)
      const d = await c.query<{ r: { pg_net_var: boolean; vault_sir_var: boolean; vault_url_var: boolean; cron_isi_var: boolean; sayilar: { satir_sayisi: number } } }>('select public.katalog_tazeleme_durum() as r')
      expect(d.rows[0].r).toMatchObject({ pg_net_var: false, vault_sir_var: false, vault_url_var: false, cron_isi_var: false })
      expect(d.rows[0].r.sayilar.satir_sayisi).toBe(2)
    }, 120_000)

    it('katalog_tazeleme_durum(): sayılar, en eski aktif yaş, hata dağılımı ve ortam bayrakları', async () => {
      await sifirla(ana)
      await ekle(ana, 'katalog_aile', 3)
      await ana.query("update public.katalog_tazeleme_kuyrugu set ilk_zaman = clock_timestamp() - interval '90 seconds' where id = 1")
      await ana.query("update public.katalog_tazeleme_kuyrugu set durum = 'kalici_hata', son_hata = 'kayit-yok' where id = 3")
      const d = await ana.query<{ r: Record<string, unknown> }>('select public.katalog_tazeleme_durum() as r')
      const r = d.rows[0].r
      expect(r.sayilar).toMatchObject({ satir_sayisi: 3, bekliyor: 2, kalici_hata: 1, gonderildi: 0, gecici_hata: 0 })
      expect(Number(r.en_eski_aktif_yas_sn)).toBeGreaterThanOrEqual(89)
      expect(r.hata_dagilimi).toEqual({ 'kayit-yok': 1 })
      expect(r).toMatchObject({ pg_net_var: true, vault_sir_var: true, vault_url_var: true, cron_isi_var: true })
    }, 60_000)

    it('geri alma: kuyrukta satır varken onaysız REDDEDİLİR, onayla her şeyi kaldırır, migration yeniden uygulanır', async () => {
      const c = await klonla(`vh_golge_ktz_geri_${son}`)
      await uygula(c, lf(YOL.mig))
      await ekle(c, 'katalog_aile', 2)
      let hata: string | null = null
      try {
        await uygula(c, lf(YOL.geri))
      } catch (e) {
        hata = (e as Error).message
      }
      expect(hata, 'onaysiz geri alma kuyruk doluyken reddedilmeli').toContain('veri silme onayi yok')
      expect((await kuyruk(c)).length, 'reddedilen geri alma hicbir seyi silmemeli').toBe(2)
      await uygula(c, "begin; set local katalog_tazeleme.geri_alma_veri_silme_onayi = 'evet';\n" + lf(YOL.geri).replace(/^begin;$/m, '-- begin').replace(/^commit;$/m, 'commit;'))
      const kalan = await c.query<{ tablo: boolean; fonksiyon: string; tetik: string; cron: string }>(`
        select to_regclass('public.katalog_tazeleme_kuyrugu') is not null as tablo,
               (select count(*)::text from pg_proc where proname like 'katalog_tazeleme_%' and pronamespace = 'public'::regnamespace) as fonksiyon,
               (select count(*)::text from pg_trigger where tgname like 'katalog_tazeleme_kuyrugu_%' and not tgisinternal) as tetik,
               (select count(*)::text from cron.job where jobname = 'katalog-tazeleme-bosalt') as cron`)
      expect(kalan.rows[0]).toEqual({ tablo: false, fonksiyon: '0', tetik: '0', cron: '0' })
      // katalog yazimi artik kuyruga bakmaz ama calisir
      await ekle(c, 'katalog_aile', 1)
      await uygula(c, lf(YOL.mig))
      expect((await c.query<{ n: string }>('select count(*) as n from pg_trigger where tgname like \'katalog_tazeleme_kuyrugu_%\' and not tgisinternal')).rows[0].n).toBe('49')
    }, 120_000)

    it('geri alma: kuyruk BOŞKEN onaysız çalışır', async () => {
      const c = await klonla(`vh_golge_ktz_geri2_${son}`)
      await uygula(c, lf(YOL.mig))
      await uygula(c, lf(YOL.geri))
      expect((await c.query<{ t: boolean }>("select to_regclass('public.katalog_tazeleme_kuyrugu') is null as t")).rows[0].t).toBe(true)
    }, 60_000)
  })

  describe('SABOTAJ: bilerek bozulmuş migration kopyasında ilgili senaryo KIRMIZI', () => {
    for (const s of SABOTAJLAR) {
      it(s.ad, async () => {
        const c = await klonla(`vh_golge_ktz_sab_${crypto.randomBytes(4).toString('hex')}`)
        await uygula(c, s.boz(lf(YOL.mig)))
        let ihlal: string[]
        try {
          ihlal = await s.senaryo(c)
        } catch (e) {
          ihlal = [`ISTISNA: ${(e as Error).message}`]
        }
        expect(ihlal.length, `sabotaj KIRMIZI vermedi (senaryo bozulmayi gormedi): ${s.ad}`).toBeGreaterThan(0)
        expect(ihlal.join(' | '), 'sabotaj kirmizi verdi ama BEKLENEN sebepten degil').toContain(s.beklenen)
      }, 120_000)
    }
  })
  async function ikinciBaglanti(): Promise<Client> {
    const d = (await ana.query<{ d: string }>('select current_database() as d')).rows[0].d
    const c = new Client({ connectionString: urlDb(d) })
    await c.connect()
    istemciler.splice(istemciler.length, 0, { ad: d, c })
    return c
  }

  describe('MUTASYON (ALT-313 P3 dogrulamasi): sag kalan mutantlari olduren davranis kollari', () => {
    it('T-M1 (M1) · surumu ilerlemis ama durumu hala gonderildi satir, eski yanitin onayiyla SILINMEZ (savunma derinligi: onay silmesindeki surum kosulu)', async () => {
      const { istek } = await gonder(ana, 1)
      await ana.query('update public.katalog_tazeleme_kuyrugu set surum = surum + 1')
      await yanitla(ana, istek.id, tamYanit(istek))
      await bosalt(ana)
      const k = await kuyruk(ana)
      expect(k.length, 'surum ilerlemis satir eski yanitla silindi (kayip guncelleme)').toBe(1)
      expect(k[0]).toMatchObject({ surum: 2, durum: 'gonderildi' })
    }, 60_000)

    it('T-M3a (M3a) · yaniti beklenen satiri baska islem kilitliyken bosalt BEKLEMEZ: kilitliyi atlar, digerini onaylar', async () => {
      const { istek } = await gonder(ana, 2)
      await yanitla(ana, istek.id, tamYanit(istek))
      const a = await ikinciBaglanti()
      const b = await ikinciBaglanti()
      let sonuc: BosaltSonuc | null = null
      let hata: string | null = null
      try {
        await a.query('begin')
        await a.query('select 1 from public.katalog_tazeleme_kuyrugu where id = (select min(id) from public.katalog_tazeleme_kuyrugu) for update')
        await b.query("set lock_timeout = '1500ms'")
        try {
          sonuc = (await b.query<{ r: BosaltSonuc }>('select public.katalog_tazeleme_bosalt() as r')).rows[0].r
        } catch (e) {
          hata = (e as Error).message
        }
      } finally {
        await a.query('rollback').catch(() => undefined)
      }
      expect(hata, 'adim 1: kilitli satiri BEKLEDI (for update skip locked yok)').toBeNull()
      expect(sonuc?.onaylanan, 'kilitsiz satir onaylanip silinmeli').toBe(1)
      const k = await kuyruk(ana)
      expect(k.length, 'kilitli satir atlanmali ve kalmali').toBe(1)
      expect(k[0].durum).toBe('gonderildi')
    }, 60_000)

    it('T-M3b (M3b) · net sifir satirlardan biri baska islemce kilitliyken bosalt BEKLEMEZ (adim 2)', async () => {
      await sifirla(ana)
      const ids = await ekle(ana, 'katalog_kategori_sss', 2)
      for (const id of ids) await ana.query('delete from public.katalog_kategori_sss where id = $1', [id])
      const onceki = await kuyruk(ana)
      expect(onceki.length === 2 && onceki.every((x) => !x.eski_var && !x.yeni_var), 'on kosul: iki net sifir satir').toBe(true)
      const a = await ikinciBaglanti()
      const b = await ikinciBaglanti()
      let sonuc: BosaltSonuc | null = null
      let hata: string | null = null
      try {
        await a.query('begin')
        await a.query('select 1 from public.katalog_tazeleme_kuyrugu where id = (select min(id) from public.katalog_tazeleme_kuyrugu) for update')
        await b.query("set lock_timeout = '1500ms'")
        try {
          sonuc = (await b.query<{ r: BosaltSonuc }>('select public.katalog_tazeleme_bosalt() as r')).rows[0].r
        } catch (e) {
          hata = (e as Error).message
        }
      } finally {
        await a.query('rollback').catch(() => undefined)
      }
      expect(hata, 'adim 2: kilitli net sifir satiri BEKLEDI (for update skip locked yok)').toBeNull()
      expect(sonuc?.net_sifir).toBe(1)
      expect((await kuyruk(ana)).length, 'kilitli net sifir satir kalmali').toBe(1)
    }, 60_000)

    it('T-X1 (X1) · Vault adresi https degilse gonderim YOK, satir zehirlenmez, deneme sayilmaz', async () => {
      await sifirla(ana)
      await ekle(ana, 'katalog_aile', 2)
      await yasland(ana, 120)
      await ana.query("update vault.secrets set secret = 'http://yeni.test.invalid/api/webhook/supabase' where name = 'yeni_site_webhook_url'")
      const s = await bosalt(ana)
      expect(s.durum).toBe('sir-ya-da-url-yok')
      expect((await istekler(ana)).length, 'http:// adrese istek atildi').toBe(0)
      const k = await kuyruk(ana)
      expect(k.length === 2 && k.every((x) => x.durum === 'bekliyor' && x.deneme === 0 && x.son_hata === null)).toBe(true)
    }, 60_000)

    it('T-X2 (X2) · Vault sirri BOS metinse gonderim YOK (bos anahtarla HMAC atilmaz), satir zehirlenmez', async () => {
      await sifirla(ana)
      await ekle(ana, 'katalog_aile', 2)
      await yasland(ana, 120)
      await ana.query("update vault.secrets set secret = '' where name = 'supabase_webhook_secret'")
      const s = await bosalt(ana)
      expect(s.durum).toBe('sir-ya-da-url-yok')
      expect((await istekler(ana)).length, 'bos sirla imzali istek atildi').toBe(0)
      const k = await kuyruk(ana)
      expect(k.length === 2 && k.every((x) => x.durum === 'bekliyor' && x.deneme === 0)).toBe(true)
    }, 60_000)

    it('T-X3 (X3) · gonderilmis UPDATE kokenli satirin DELETE olayi ILK eski goruntuyu tasir (istisna yalniz gonderilmis INSERT icin)', async () => {
      await sifirla(ana)
      const [id] = await ekle(ana, 'katalog_kategori_sss')
      await ana.query('truncate public.katalog_tazeleme_kuyrugu')
      await ana.query("update public.katalog_kategori_sss set ad = 'a1' where id = $1", [id])
      await yasland(ana, 120)
      await bosalt(ana)
      await ana.query('delete from public.katalog_kategori_sss where id = $1', [id])
      const g = await ana.query<{ eski: string; yeni: string | null }>("select eski_kayit ->> 'ad' as eski, yeni_kayit ->> 'ad' as yeni from public.katalog_tazeleme_kuyrugu")
      expect(g.rows.length).toBe(1)
      expect(g.rows[0].eski, 'UPDATE kokenli satirda ilk eski goruntu (x1) kalmali; gonderilen goruntu (a1) onun yerine GECMEMELI').toBe('x1')
      expect(g.rows[0].yeni).toBeNull()
    }, 60_000)

    it('T-X4 (X4) · durum(): en eski AKTIF yas kalici_hata satirini saymaz', async () => {
      await sifirla(ana)
      await ekle(ana, 'katalog_aile', 2)
      await ana.query("update public.katalog_tazeleme_kuyrugu set durum = 'kalici_hata', son_hata = 'kayit-yok', ilk_zaman = clock_timestamp() - interval '3 days' where id = 1")
      await ana.query("update public.katalog_tazeleme_kuyrugu set ilk_zaman = clock_timestamp() - interval '90 seconds' where id = 2")
      const d = await ana.query<{ r: { en_eski_aktif_yas_sn: number } }>('select public.katalog_tazeleme_durum() as r')
      const yas = Number(d.rows[0].r.en_eski_aktif_yas_sn)
      expect(yas, 'kalici_hata satiri aktif yasa dahil edildi (alarm yanlis tetiklenir)').toBeGreaterThanOrEqual(89)
      expect(yas).toBeLessThan(600)
    }, 60_000)

    it('T-X5 (X5) · yeniden_silahlandir yas sayacini sifirlar (24 saatlik tavan hemen yeniden vurmaz)', async () => {
      await sifirla(ana)
      await ekle(ana, 'katalog_aile', 1)
      await ana.query("update public.katalog_tazeleme_kuyrugu set durum = 'kalici_hata', son_hata = 'zehirli-yas:http-500', ilk_zaman = clock_timestamp() - interval '25 hours'")
      const r = await ana.query<{ n: number }>('select public.katalog_tazeleme_yeniden_silahlandir() as n')
      expect(r.rows[0].n).toBe(1)
      const y = await ana.query<{ yas: number }>('select extract(epoch from clock_timestamp() - ilk_zaman)::float as yas from public.katalog_tazeleme_kuyrugu')
      expect(y.rows[0].yas, 'silahlandirilan satirin yasi sifirlanmadi').toBeLessThan(60)
    }, 60_000)

    it('T-X20 (X20) · pg_net VAR ama Vault YOK: bosalt hata vermez, vault-yok doner, satirlara dokunmaz', async () => {
      const c = await klonla('vh_golge_ktz_vaultyok_' + son)
      await c.query('drop schema vault cascade;')
      await uygula(c, lf(YOL.mig))
      await ekle(c, 'katalog_aile', 2)
      await yasland(c, 120)
      const s = (await c.query<{ r: BosaltSonuc }>('select public.katalog_tazeleme_bosalt() as r')).rows[0].r
      expect(s.durum).toBe('vault-yok')
      const k = await kuyruk(c)
      expect(k.length === 2 && k.every((x) => x.durum === 'bekliyor' && x.deneme === 0)).toBe(true)
    }, 60_000)

    it('T-X26 (X26) · gecici hatadaki satira yeni yazma gelince deneme ve hata sifirlanir', async () => {
      const { ids, istek } = await gonder(ana, 1)
      await yanitla(ana, istek.id, { kod: 500 })
      await bosalt(ana)
      let k = await kuyruk(ana)
      expect(k[0]).toMatchObject({ durum: 'gecici_hata', deneme: 1 })
      await ana.query("update public.katalog_aile set ad = 'yeni' where id = $1", [ids[0]])
      k = await kuyruk(ana)
      expect(k[0]).toMatchObject({ durum: 'bekliyor', deneme: 0, son_hata: null, surum: 2 })
      expect(k[0].bekleme_sn).toBeNull()
    }, 60_000)
  })
})
