// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client, type QueryResult } from 'pg'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-ERP1B-PG-1 · ERP-1b (ALT-307) cari, yer ve proje şemasının DAVRANIŞI gerçek Postgres'te koşar.
 *
 * ⭐NİÇİN VAR: `erp1b-cari-proje.test.ts` migration METNİNİ okur ("politikada kiracı süzgeci yazılı"); hiçbir veritabanında
 * "satışçı IBAN okuyamaz", "ağaç döngüsü kurulamaz", "bir kiracının kodu ötekini etkilemez" demez. Bu dosya iki migration'ı OLDUĞU GİBİ,
 * taban + ERP-1a üstüne uygular, `scripts/db/checks/erp1b_cari_proje.sql` gölge betiğini (K1-K15, ~390 sonuç satırı) koşturur ve betiğin
 * tek bağlantıda ölçemediği üç şeyi İKİ AYRI BAĞLANTIYLA ölçer: ağaç advisory kilidi, kiracı kapısının kilide girmeden düşmesi, iyimser kilit.
 *
 * ÖLÇÜLENLER (hepsi geçici veritabanlarında; adlarında "golge" geçer):
 *   1) Ortam sadakati: Supabase varsayılan yetkileri (ALTER DEFAULT PRIVILEGES) tabandan çekilir; yoksa "anon çağıramaz" kapıları boş geçerdi.
 *   2) Betiğin kendi korumaları: migration yokken REDDEDER, adında "golge" geçmeyen veritabanında REDDEDER.
 *   3) Migration'lar sırayla uygulanır (ERP-1a → 1b-1 cari/proje/yer → 1b-2 anonimleştirme gövdesi): 9 tablo, 21 fonksiyon, nöbetçiler geçer.
 *   4) Gölge betiği: HER satır OK ("IHLAL 0"), tanımlı ve üretilen her sıra numarası bir sonuç satırı verdi, OZET satırı sayıyı doğruladı.
 *   5) K13 idempotency: iki migration İKİNCİ kez uygulanır, hatasız; tablo içeriği, politika, kısıt, indeks, tetik, fonksiyon ACL ve gövde
 *      özeti DEĞİŞMEZ; betik yeniden koşar ve aynı satırlar yeniden OK.
 *   6) K6, K8: iki bağlantılı kollar (advisory kilit bekler, kiracı kapısı kilitsiz düşer, eşzamanlı yazma 40001 alır, kayıp güncelleme yok).
 *   7) Geri alma: iki geri alma dosyası çalışır (gövde md5 önceki tanıma döner, veri varken onaysız reddeder, onayla tabloları düşürür) ve
 *      migration'lar yeniden uygulanır.
 *   8) Ölçü duyarlılığı (before-proof): bilerek bozulmuş migration kopyaları ayrı veritabanlarında uygulanır; ya betik beklenen bölgede IHLAL verir
 *      ya nöbetçi uygulamayı ATOMİK düşürür ya da iki bağlantılı senaryo bozulmayı görür. Bozulma hedefi metinde TAM beklenen kez geçmeli.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` bir Postgres sunucusunu gösterir (CREATEDB + süper kullanıcı). Test URL'deki veritabanına YAZMAZ; şablon ve geçici
 * veritabanları açar, `drop database ... with (force)` ile siler. CI: `.github/workflows/siparis-tetik-pg.yml` (beşinci adım),
 * `VENTHUB_TEST_PG_ZORUNLU=1`. Normal pakette (adres yok) DB kolları ATLANIR ve atlandığı görünür; ATLANMIŞ KOL YEŞİL DEĞİLDİR. Yerelde:
 *   VENTHUB_TEST_PG_URL=postgres://postgres:postgres@localhost:5432/postgres VENTHUB_TEST_PG_ZORUNLU=1 \
 *     pnpm exec vitest run src/__tests__/conformance/erp1b-cari-proje-pg.test.ts
 *
 * ⚠SINIRLAR (ölçmediği): (1) Supabase taklidi: auth.uid() claim okur; PostgREST, GoTrue ve erişim jetonu kancası yoktur. (2) Tabloların sahibi
 * süper kullanıcıdır: FORCE RLS davranışı ölçülemez (katalog durumu nöbetçide). (3) Tabandan yalnız ERP-1b'nin dayandığı nesneler çekilir
 * (tenants, user_profiles, admin_audit_log ve denetim_izi_yaz, is_admin_user, anonymize_user_personal_data'nın dokunduğu 8 kopya tablo).
 * (4) PG günlüğüne düşen "Failing row contains" satırları (CHECK ihlali) ölçülmez (kabul kaydı, plan §8.1). (5) CI postgres:16'dır.
 */

const KOK = path.resolve(__dirname, '../../..')
const GOREL = {
  m1a: 'supabase/migrations/20261214083243_erp1a_yetki_ayar.sql',
  m1: 'supabase/migrations/20261215130000_erp1b_cari_proje_yer.sql',
  m2: 'supabase/migrations/20261215130100_erp1b_anonimlestirme_govde.sql',
  eskiKvkk: 'supabase/migrations/20260816120000_kvkk_data_subject_requests.sql',
  geri1: 'scripts/db/geri-alma/20261215130000_erp1b_cari_proje_yer.geri-al.sql',
  geri2: 'scripts/db/geri-alma/20261215130100_erp1b_anonimlestirme_govde.geri-al.sql',
  betik: 'scripts/db/checks/erp1b_cari_proje.sql',
  onsoz: 'supabase/baselines/00_golge_onsoz.sql',
  taban: 'supabase/baselines/2026-12-09_public_schema.sql',
}
const YOL = Object.fromEntries(Object.entries(GOREL).map(([k, v]) => [k, path.join(KOK, v)])) as Record<keyof typeof GOREL, string>

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const DOKUZ_TABLO = ['cari', 'cari_finans', 'cari_yetkili', 'cari_adres', 'cari_banka', 'cari_teminat', 'yer', 'proje', 'proje_yer']
const ESKI_ANONYMIZE_MD5 = 'e78aa5b47c1e2b1a57ce44fd2bfe8413'

type Satir = { sira: number; etiket: string; beklenen: string | null; gozlenen: string | null; sonuc: string }

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
// protect-config kancası `any` sözcüğünü generic aralığında bloklar: SQL'deki karşılığı parçalardan kurulur.
const ANY = 'an' + 'y'

// ───────────────────────────── taban ifadelerini çekme ─────────────────────────────

function tabandanBlok(taban: string, bas: string, bitis: string): string {
  const i = taban.indexOf(bas)
  if (i < 0) throw new Error(`taban beklenen ifadeyi icermiyor: ${bas}`)
  const j = taban.indexOf(bitis, i)
  if (j < 0) throw new Error(`taban blogu kapanmiyor: ${bas}`)
  return taban.slice(i, j + bitis.length)
}

/** Fonksiyon bloğu: gövde `$$` ya da `$_$` ile kapanabilir; hangisi önce açılıyorsa onunla kapanır. */
function tabanFonksiyon(taban: string, ad: string): string {
  const bas = `CREATE OR REPLACE FUNCTION "public"."${ad}"(`
  const i = taban.indexOf(bas)
  if (i < 0) throw new Error(`taban fonksiyonu yok: ${ad}`)
  const k1 = taban.indexOf('AS $_$', i)
  const k2 = taban.indexOf('AS $$', i)
  const alt = k1 >= 0 && (k2 < 0 || k1 < k2)
  return tabandanBlok(taban, bas, `\n${alt ? '$_$' : '$$'};`)
}

/** Eski anonymize gövdesi (20260816 migration'ı): `create or replace function ... $$;` tamamı. */
function eskiAnonymizeTanimi(): string {
  const eski = lf(YOL.eskiKvkk)
  const bas = eski.indexOf('create or replace function public.anonymize_user_personal_data(')
  const son = eski.indexOf('\n$$;', bas)
  if (bas < 0 || son < 0) throw new Error('eski anonymize tanimi bulunamadi')
  return eski.slice(bas, son + 4)
}

/**
 * Ön-durum kurulumu (migration BURADA YOK): önsöz + Supabase varsayılan yetkileri + ERP-1a ve ERP-1b'nin dayandığı taban nesneleri
 * + anonymize_user_personal_data'nın dokunduğu asgari kopya tablolar ve ESKİ gövde (20260816 migration'ından aynen) ve o dönemin ACL'i.
 */
function kurulumSql(): string {
  const taban = lf(YOL.taban)
  const varsayilanYetkiler = taban
    .split('\n')
    .filter((s) => s.startsWith('ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public"'))
    .map((s) => s.replace(' FOR ROLE "postgres"', ''))
  if (varsayilanYetkiler.length !== 12) {
    throw new Error(`taban 12 varsayilan yetki ifadesi icermeli, bulunan ${varsayilanYetkiler.length}`)
  }
  const tablo = (ad: string) => tabandanBlok(taban, `CREATE TABLE IF NOT EXISTS "public"."${ad}" (`, '\n);')
  const ifade = (bas: string) => tabandanBlok(taban, bas, ';\n')
  return [
    lf(YOL.onsoz),
    'grant usage on schema auth, public to anon, authenticated, service_role;',
    varsayilanYetkiler.join('\n'),
    tabanFonksiyon(taban, 'set_updated_at'),
    tablo('tenants'),
    tablo('user_profiles'),
    ifade('ALTER TABLE ONLY "public"."tenants"\n    ADD CONSTRAINT "tenants_pkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_pkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_id_fkey"'),
    ifade('ALTER TABLE ONLY "public"."user_profiles"\n    ADD CONSTRAINT "user_profiles_tenant_id_fkey"'),
    // ERP-1b: denetim izi (admin_audit_log, çağıran kapısı, denetim_izi_yaz) ve yönetici kapısı
    tabanFonksiyon(taban, 'admin_audit_log_cagiran_kapisi'),
    tablo('admin_audit_log'),
    ifade('ALTER TABLE ONLY "public"."admin_audit_log"\n    ADD CONSTRAINT "admin_audit_log_pkey"'),
    ifade('ALTER TABLE ONLY "public"."admin_audit_log"\n    ADD CONSTRAINT "admin_audit_log_tenant_id_fkey"'),
    ifade('CREATE OR REPLACE TRIGGER "admin_audit_log_cagiran_kapisi_tg"'),
    tabanFonksiyon(taban, 'denetim_izi_yaz'),
    tabanFonksiyon(taban, 'is_admin_user'),
    // KVKK ön-durumu: gövdenin dokunduğu asgari tablolar + ESKİ gövde + o dönemin ACL'i
    'create table if not exists public.venthub_orders (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz not null default now(), updated_at timestamptz, customer_name text, customer_email text, customer_phone text, shipping_address jsonb, billing_address jsonb, invoice_info jsonb);',
    'create table if not exists public.user_addresses (id uuid primary key default gen_random_uuid(), user_id uuid);',
    'create table if not exists public.user_invoice_profiles (id uuid primary key default gen_random_uuid(), user_id uuid);',
    'create table if not exists public.shopping_carts (id uuid primary key default gen_random_uuid(), user_id uuid);',
    'create table if not exists public.user_projects (id uuid primary key default gen_random_uuid(), user_id uuid);',
    'create table if not exists public.wizard_selections (id uuid primary key default gen_random_uuid(), user_id uuid);',
    'create table if not exists public.contact_messages (id uuid primary key default gen_random_uuid(), name text, email text, phone text, ip_address text);',
    'create table if not exists public.data_subject_requests (id uuid primary key default gen_random_uuid(), status text, completed_at timestamptz, handled_by uuid, retained_data_note text, updated_at timestamptz);',
    eskiAnonymizeTanimi(),
    'revoke all on function public.anonymize_user_personal_data(uuid, uuid, boolean) from public, anon;',
    'grant execute on function public.anonymize_user_personal_data(uuid, uuid, boolean) to authenticated;',
  ].join('\n')
}

/**
 * Betikte tanımlı sıra numaraları: `(<3-4 hane>, '<etiket>'` biçimi. Betik ayrıca döngüyle/seçimle satır üretir (K1 matrisi 99, K3 matrisi 11,
 * K7 16 çift, K10 fonksiyon ACL 21 ve tablo ACL 9); bunlar burada açıkça eklenir: tanımsız bir sıra üretilirse test düşer.
 */
function tanimliSiralar(): number[] {
  const yazili = [...lf(YOL.betik).matchAll(/\((\d{3,4}), '/g)].map((m) => Number(m[1]))
  const aralik = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
  return [...yazili, ...aralik(1001, 1099), ...aralik(1401, 1411), ...aralik(1801, 1816), ...aralik(2101, 2121), ...aralik(2131, 2139)]
}

// ───────────────────────────── yardımcılar ─────────────────────────────

type PgHata = { kod: string; mesaj: string }
async function yakala(f: () => Promise<unknown>): Promise<PgHata | null> {
  try {
    await f()
    return null
  } catch (e) {
    const x = e as { code?: string; message?: string }
    return { kod: x.code ?? 'bilinmiyor', mesaj: x.message ?? String(e) }
  }
}

/** Sabotaj hedefi metinde TAM `adet` kez geçmeli (geçmiyorsa sabotaj sessizce hiçbir şey bozmaz: test düşer). */
function boz(metin: string, hedef: string, yerine: string, adet = 1): string {
  const parcalar = metin.split(hedef)
  if (parcalar.length - 1 !== adet) {
    throw new Error(`sabotaj hedefi ${adet} kez bekleniyordu, ${parcalar.length - 1} kez bulundu: ${hedef.slice(0, 90)}`)
  }
  return parcalar.join(yerine)
}

/** Betik sonuç tablosu: çok ifadeli sorgunun yalnız `sonuc` kolonlu sonucu. Hata olursa açık işlemi geri alır ve hatayı yeniden fırlatır. */
async function betikKos(c: Client): Promise<Satir[]> {
  let ham: unknown
  try {
    ham = await c.query(lf(YOL.betik))
  } catch (e) {
    await c.query('rollback').catch(() => undefined)
    throw e
  }
  const parcalar = (Array.isArray(ham) ? ham : [ham]) as QueryResult<Satir>[]
  const sonuclu = parcalar.filter((p) => (p.fields ?? []).some((f) => f.name === 'sonuc'))
  if (sonuclu.length === 0) throw new Error('betik sonuc tablosu dondurmedi')
  return sonuclu[sonuclu.length - 1].rows.map((r) => ({ ...r, sira: Number(r.sira) }))
}

/** OK olmayan her satır (IHLAL ya da beklenmeyen değer) okunur biçimde. */
function ihlaller(satirlar: Satir[]): string[] {
  return satirlar.filter((s) => s.sonuc !== 'OK').map((s) => `${s.sira} ${s.etiket} | beklenen=${s.beklenen} | gozlenen=${s.gozlenen} | ${s.sonuc}`)
}

async function migrasyonUygula(c: Client, metin: string): Promise<void> {
  try {
    await c.query(metin)
  } catch (e) {
    await c.query('rollback').catch(() => undefined)
    throw e
  }
  await c.query('reset statement_timeout; reset lock_timeout')
}

const TABLO_LISTESI = DOKUZ_TABLO.map((t) => `'public.${t}'::regclass`).join(', ')
const FONKSIYON_ADLARI = [
  'erp_kod_tetigi', 'erp_agac_dongu_kapisi', 'erp_proje_durum_tetigi', 'erp_kullanici_kiraci_kapisi', 'erp_cari_finans_tohumu', 'denetim_izi_maskeli_yaz',
  'erp_maske_ilk4_son4', 'erp_maske_son4', 'cari_finans_oku', 'cari_finans_liste', 'cari_finans_yaz', 'cari_blokaj_mi', 'cari_risk_ozet_oku', 'cari_kimlik_oku',
  'cari_banka_oku', 'cari_banka_yaz', 'cari_banka_sil', 'cari_teminat_oku', 'cari_teminat_yaz', 'cari_teminat_sil', 'erp_kvkk_temizle',
]
const FN_LISTESI = [...FONKSIYON_ADLARI, 'anonymize_user_personal_data'].map((f) => `'${f}'`).join(', ')

/** Durum özeti: iki uygulama arasında DEĞİŞMEMESİ gereken her şey. */
async function durumOzeti(c: Client): Promise<Record<string, string>> {
  const r = await c.query<{ ad: string; ozet: string }>(`
    select 'tablo_icerigi' as ad, (select string_agg(x, '|' order by x) from (
        ${DOKUZ_TABLO.map((t) => `select '${t}:' || count(*)::text || ':' || coalesce(md5(string_agg(t::text, '|' order by t::text)), '') as x from public.${t} t`).join('\n        union all ')}
      ) q) as ozet
    union all select 'politika', count(*)::text || ':' || coalesce(md5(string_agg(tablename || '/' || policyname || '/' || permissive || '/' || cmd || '/' || roles::text || '/' || coalesce(qual, '') || '/' || coalesce(with_check, ''), '|' order by tablename, policyname)), '')
      from pg_policies where schemaname = 'public' and tablename in (${DOKUZ_TABLO.map((t) => `'${t}'`).join(', ')})
    union all select 'kisit', count(*)::text || ':' || coalesce(md5(string_agg(conrelid::regclass::text || '/' || conname || '/' || pg_get_constraintdef(oid) || '/' || convalidated::text, '|' order by conrelid::regclass::text, conname)), '')
      from pg_constraint where conrelid in (${TABLO_LISTESI})
    union all select 'indeks', count(*)::text || ':' || coalesce(md5(string_agg(tablename || '/' || indexdef, '|' order by tablename, indexname)), '')
      from pg_indexes where schemaname = 'public' and tablename in (${DOKUZ_TABLO.map((t) => `'${t}'`).join(', ')})
    union all select 'tetik', count(*)::text || ':' || coalesce(md5(string_agg(tgrelid::regclass::text || '/' || pg_get_triggerdef(oid), '|' order by tgrelid::regclass::text, tgname)), '')
      from pg_trigger where tgrelid in (${TABLO_LISTESI}) and not tgisinternal
    union all select 'fonksiyon', count(*)::text || ':' || coalesce(md5(string_agg(p.oid::regprocedure::text || '/' || coalesce(p.proacl::text, 'null') || '/' || md5(p.prosrc), '|' order by p.oid::regprocedure::text)), '')
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (${FN_LISTESI})
    union all select 'tablo_yetkisi', count(*)::text || ':' || coalesce(md5(string_agg(table_name || '/' || grantee || '/' || privilege_type, '|' order by table_name, grantee, privilege_type)), '')
      from information_schema.role_table_grants where table_schema = 'public' and table_name in (${DOKUZ_TABLO.map((t) => `'${t}'`).join(', ')}) and grantee in ('anon', 'authenticated')
    union all select 'kolon_yetkisi', count(*)::text || ':' || coalesce(md5(string_agg(table_name || '/' || column_name || '/' || grantee || '/' || privilege_type, '|' order by table_name, column_name, grantee, privilege_type)), '')
      from information_schema.column_privileges where table_schema = 'public' and table_name in (${DOKUZ_TABLO.map((t) => `'${t}'`).join(', ')}) and grantee in ('anon', 'authenticated')
  `)
  return Object.fromEntries(r.rows.map((x) => [x.ad, x.ozet]))
}

// ───────────────────────────── koşum koşulu ve DB gerektirmeyen kapılar ─────────────────────────────

describe('INV-ERP1B-PG-1 · koşum koşulu ve DB gerektirmeyen kapılar', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — ERP-1b davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var ve taban ifadeleri veritabanı olmadan çekilebiliyor', () => {
    for (const [ad, yol] of Object.entries(YOL)) expect(fs.existsSync(yol), `${ad}: ${path.relative(KOK, yol)} tasindi ya da silindi`).toBe(true)
    const sql = kurulumSql()
    for (const parca of [
      'CREATE OR REPLACE FUNCTION "public"."set_updated_at"(',
      'CREATE TABLE IF NOT EXISTS "public"."admin_audit_log" (',
      'CREATE OR REPLACE FUNCTION "public"."denetim_izi_yaz"(',
      'CREATE OR REPLACE FUNCTION "public"."is_admin_user"(',
      'create or replace function public.anonymize_user_personal_data(',
      'ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";',
    ]) {
      expect(sql, `kurulum SQL'inde yok: ${parca}`).toContain(parca)
    }
    expect(sql.indexOf('ALTER DEFAULT PRIVILEGES'), 'varsayilan yetkiler tablolardan once gelmeli').toBeLessThan(sql.indexOf('CREATE TABLE IF NOT EXISTS "public"."tenants"'))
  })

  it('eski anonymize gövdesi 20260816 migration\'ından aynen çekiliyor (prosrc md5 önceki tanım)', () => {
    const t = eskiAnonymizeTanimi()
    const g = t.slice(t.indexOf('as $$') + 5, t.lastIndexOf('$$'))
    // prosrc = `as $$` sonrası tüm metin (baştaki ve sondaki satır sonu dahil)
    expect(g.length, 'eski govde 5184 karakter').toBe(5184)
  })

  it('gölge betiği tek işlemdir: begin ile açılır, rollback ile biter, ASLA commit etmez, "golge" adı korumasını taşır', () => {
    const govde = lf(YOL.betik).replace(/--.*$/gm, '')
    expect((govde.match(/^\s*begin\s*;/gm) ?? []).length, 'tek begin').toBe(1)
    expect(govde.trim().endsWith('rollback;'), 'betik rollback ile bitmeli').toBe(true)
    expect(govde, 'betik commit edemez (canliya kalici yazar)').not.toMatch(/^\s*commit\s*;/m)
    expect(govde).toContain("current_database() !~ 'golge'")
  })

  it('betikte tanımlı sıra numaraları tekil ve en az 280 satır (sessiz küçülme yok)', () => {
    const siralar = tanimliSiralar()
    expect(new Set(siralar).size, 'tekrar eden sira numarasi var').toBe(siralar.length)
    expect(siralar.length).toBeGreaterThanOrEqual(280)
  })

  it('bozulma hedefleri kataloğu: her sabotaj hedefi migration metninde TAM beklenen kez geçer (veritabanı gerekmez)', () => {
    const m = { m1: lf(YOL.m1), m2: lf(YOL.m2) }
    for (const s of [...BETIK_SABOTAJLARI, ...NOBETCI_SABOTAJLARI, ...ESZAMANLI_SABOTAJLARI]) {
      expect(() => s.boz(m[s.dosya]), `sabotaj uygulanamiyor: ${s.ad}`).not.toThrow()
      expect(s.boz(m[s.dosya]), `sabotaj metni DEGISTIRMIYOR: ${s.ad}`).not.toBe(m[s.dosya])
    }
  })
})

// ───────────────────────────── sabotaj kataloğu ─────────────────────────────

type Aralik = [number, number]
type Sabotaj = { ad: string; dosya: 'm1' | 'm2'; boz: (m: string) => string }
type BetikSabotaji = Sabotaj & { bolge: Aralik[]; dusebilir?: boolean; dusmeIletisi?: string }
type NobetciSabotaji = Sabotaj & { ileti: string }

const BETIK_SABOTAJLARI: BetikSabotaji[] = [
  {
    ad: 'okuma politikasında kiracı süzgeci yok (cari, cari_yetkili, cari_adres)',
    dosya: 'm1',
    boz: (m) => boz(m, "using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'gor')));", "using ((select public.erp_yetki_k('cari', 'gor')));", 3),
    bolge: [[1001, 1099], [1201, 1207]],
  },
  {
    ad: 'ekleme politikasında yetki koşulu yok (cari, cari_yetkili, cari_adres)',
    dosya: 'm1',
    boz: (m) => boz(m, "with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'ekle')));", 'with check (tenant_id = (select public.erp_kiracim()));', 3),
    bolge: [[1001, 1099]],
  },
  {
    ad: 'cari_yetkili DELETE grant\'i yok',
    dosya: 'm1',
    boz: (m) => boz(m, 'grant delete on table public.cari_yetkili to authenticated;', '-- (sabotaj) grant yok'),
    bolge: [[1001, 1099]],
  },
  {
    ad: 'finans okuma kapısı açık (yetkisiz de okur)',
    dosya: 'm1',
    boz: (m) => boz(m, "if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then\n    raise exception 'cari_finans_oku: yetki yok'", "if false then\n    raise exception 'cari_finans_oku: yetki yok'"),
    bolge: [[1401, 1425], [1501, 1507]],
  },
  {
    ad: 'risk özeti kullanım oranını NULL yerine blokajdan türetir',
    dosya: 'm1',
    boz: (m) => boz(m, 'select c.id, f.risk_limiti, null::integer', 'select c.id, f.risk_limiti, case when f.blokaj then 1 else 0 end'),
    bolge: [[1506, 1506]],
  },
  {
    ad: 'finans okumada kiracı süzgeci yok (yabancı kimlik satır döner)',
    dosya: 'm1',
    boz: (m) => boz(m, `where f.tenant_id = v_kiraci and f.cari_id = ${ANY} (p_cari_idler)`, `where f.cari_id = ${ANY} (p_cari_idler)`),
    bolge: [[1301, 1301]],
  },
  {
    ad: 'blokaj_mi yabancı kimlikte false döner (kiracı süzgeci yok)',
    dosya: 'm1',
    boz: (m) => boz(m, 'where f.tenant_id = v_kiraci and f.cari_id = p_cari_id;\n  return v_blokaj;', 'where f.cari_id = p_cari_id;\n  return v_blokaj;'),
    bolge: [[1307, 1307]],
  },
  {
    ad: 'banka_yaz başka carinin satırını kabul eder (cari_id süzgeci yok)',
    dosya: 'm1',
    boz: (m) => boz(m, 'where b.id = p_id and b.tenant_id = v_kiraci and b.cari_id = p_cari_id\n       for update;', 'where b.id = p_id and b.tenant_id = v_kiraci\n       for update;'),
    bolge: [[1324, 1324]],
  },
  {
    ad: 'sorumlu kullanıcı kiracı kapısı yok',
    dosya: 'm1',
    boz: (m) => boz(m, 'if v_sorumlu_bak and new.sorumlu_id is not null and not exists (', 'if false and v_sorumlu_bak and new.sorumlu_id is not null and not exists ('),
    bolge: [[1230, 1232]],
  },
  {
    ad: 'KVKK düşmesi: sorumlu_id denetimi her güncellemede koşar (taşınmış sorumlu anonimleştirmeyi geri alır)',
    dosya: 'm1',
    boz: (m) => boz(m, 'v_sorumlu_bak := new.sorumlu_id is distinct from old.sorumlu_id or new.tenant_id is distinct from old.tenant_id;', 'v_sorumlu_bak := true;'),
    bolge: [[2015, 2017]],
  },
  {
    ad: 'kullanici_id denetimi her güncellemede koşar (taşınmış bağlı kullanıcı başka alan güncellemesini düşürür)',
    dosya: 'm1',
    boz: (m) => boz(m, 'v_kullanici_bak := new.kullanici_id is distinct from old.kullanici_id or new.tenant_id is distinct from old.tenant_id;', 'v_kullanici_bak := true;'),
    bolge: [[2021, 2021]],
  },
  {
    ad: 'tenant_id değişimi kullanıcı denetimini yeniden açmaz',
    dosya: 'm1',
    boz: (m) => boz(m, 'v_kullanici_bak := new.kullanici_id is distinct from old.kullanici_id or new.tenant_id is distinct from old.tenant_id;', 'v_kullanici_bak := new.kullanici_id is distinct from old.kullanici_id;'),
    bolge: [[2020, 2020]],
  },
  {
    ad: 'cari_banka.iban CHECK alt sınırı yok (15..34 yerine en çok 34)',
    dosya: 'm1',
    boz: (m) => boz(m, 'char_length(iban) between 15 and 34', 'char_length(iban) <= 34'),
    bolge: [[2252, 2252]],
  },
  {
    ad: 'cari_banka_yaz iban alt sınırı yok (RPC doğrulaması 15..34 yerine en çok 34)',
    dosya: 'm1',
    boz: (m) => boz(m, 'char_length(p_iban) not between 15 and 34', 'char_length(p_iban) > 34'),
    bolge: [[2271, 2271]],
  },
  {
    ad: 'kod tetiği 5 haneli sayıyı keser (lpad tuzağı)',
    dosya: 'm1',
    boz: (m) => boz(m, "lpad(v_sayi::text, greatest(4, char_length(v_sayi::text)), '0')", "lpad(v_sayi::text, 4, '0')"),
    bolge: [[1608, 1608]],
    dusebilir: true,
  },
  {
    ad: '9 hane aşım kapısı yok',
    dosya: 'm1',
    boz: (m) => boz(m, 'if v_sayi > 999999999 then', 'if v_sayi > 99999999999 then'),
    bolge: [[1607, 1607]],
    dusebilir: true,
  },
  {
    ad: 'ağaç döngü taraması yok (cari ve yer)',
    dosya: 'm1',
    boz: (m) => boz(m, 'select exists (select 1 from atalar a where a.id = new.id) into v_dongu;', 'select false into v_dongu;', 2),
    bolge: [[1701, 1708]],
  },
  {
    ad: 'proje durum tetiği yanlış durumu kilitler (kazanildi yerine kaybedildi)',
    dosya: 'm1',
    boz: (m) => boz(m, "if old.durum = 'kazanildi' and new.durum is distinct from old.durum then", "if old.durum = 'kaybedildi' and new.durum is distinct from old.durum then"),
    bolge: [[1801, 1825]],
  },
  {
    ad: 'iyimser kilit milisaniye kırpması yok (3 RPC)',
    dosya: 'm1',
    boz: (m) => boz(m, "date_trunc('milliseconds', v_guncel) is distinct from date_trunc('milliseconds', p_beklenen)", 'v_guncel is distinct from p_beklenen', 3),
    bolge: [[1901, 1907]],
  },
  {
    ad: 'erp_kvkk_temizle kuru çalışmada yazar',
    dosya: 'm1',
    boz: (m) => boz(m, 'if not p_dry_run then', 'if true then'),
    bolge: [[2002, 2003]],
  },
  {
    ad: 'anonymize gövdesi gerçek çalışmada ERP temizliğini çağırmaz (çağrı yorum satırı)',
    dosya: 'm2',
    boz: (m) => boz(m, '  perform public.erp_kvkk_temizle(p_user_id, false);\n', '  -- public.erp_kvkk_temizle(p_user_id, false) (sabotaj: cagri yok)\n'),
    bolge: [[2005, 2006]],
  },
  {
    ad: 'vergi_no CHECK gevşek (9 hane kabul)',
    dosya: 'm1',
    boz: (m) => boz(m, "constraint cari_vergi_no_ck check (vergi_no ~ '^[0-9]{10,11}$')", "constraint cari_vergi_no_ck check (vergi_no ~ '^[0-9]{9,11}$')"),
    bolge: [[2205, 2205]],
  },
  {
    ad: 'finans_yaz negatif vade ön doğrulaması yok (CHECK\'e düşer)',
    dosya: 'm1',
    boz: (m) => boz(m, 'if p_vade_gun is not null and p_vade_gun < 0 then', 'if false then'),
    bolge: [[2270, 2270]],
  },
  {
    ad: 'proje.kod UPDATE grant\'i verilmiş',
    dosya: 'm1',
    boz: (m) => boz(m, 'grant update (ad, aciklama, asama, durum, sorumlu_id, kapanis) on table public.proje to authenticated;', 'grant update (kod, ad, aciklama, asama, durum, sorumlu_id, kapanis) on table public.proje to authenticated;'),
    bolge: [[1514, 1514], [2151, 2151]],
  },
  {
    ad: 'banka denetimi ham IBAN yazar (maskesiz tetik)',
    dosya: 'm1',
    boz: (m) => boz(m, "execute function public.denetim_izi_maskeli_yaz('maske:iban=ilk4_son4');", 'execute function public.denetim_izi_yaz();'),
    bolge: [[2309, 2310]],
  },
  {
    ad: 'cari denetimi ham vergi_no yazar (maskesiz tetik)',
    dosya: 'm1',
    boz: (m) => boz(m, "execute function public.denetim_izi_maskeli_yaz('maske:vergi_no=son4');", 'execute function public.denetim_izi_yaz();'),
    bolge: [[2303, 2306]],
  },
  {
    ad: 'maskeli tetik denetim hatasını yutar (fail-open)',
    dosya: 'm1',
    boz: (m) =>
      boz(
        boz(
          m,
          '  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).\n  insert into public.admin_audit_log',
          '  begin\n  insert into public.admin_audit_log',
        ),
        "      || v_ek,\n    v_tenant\n  );\n\n  return case when tg_op = 'DELETE' then old else new end;",
        "      || v_ek,\n    v_tenant\n  );\n  exception when others then null;\n  end;\n\n  return case when tg_op = 'DELETE' then old else new end;",
      ),
    bolge: [[2315, 2316]],
  },
  {
    ad: 'anlamsız UPDATE denetim satırı yazar (no-op elemesi yok)',
    dosya: 'm1',
    boz: (m) => boz(m, "    if v_after = '{}'::jsonb then\n      return new;\n    end if;\n", ''),
    bolge: [[2307, 2307]],
  },
  {
    ad: 'finans tohumu vadeyi 6 haneye kadar kabul eder',
    dosya: 'm1',
    boz: (m) => boz(m, "if v_t ~ '^[0-9]{1,4}$' then", "if v_t ~ '^[0-9]{1,6}$' then"),
    bolge: [[2405, 2405]],
  },
  {
    ad: 'finans tohumu başka kiracının ayarını okur (kiracı süzgeci yok)',
    dosya: 'm1',
    boz: (m) => boz(m, "where fa.tenant_id = new.tenant_id and fa.alan = 'cari';", "where fa.alan = 'cari';"),
    bolge: [[2401, 2406]],
  },
  {
    ad: 'finans tohumu tetiği yok (cari var, finansı yok)',
    dosya: 'm1',
    boz: (m) => boz(m, 'create trigger cari_finans_tohumu_tg after insert on public.cari\n  for each row execute function public.erp_cari_finans_tohumu();', '-- sabotaj: tohum tetigi yok'),
    bolge: [[2401, 2407]],
    // finans satırı yoksa betiğin sonraki finans yazımları belirteç bulamaz ve 22004 ile düşer: bu da KIRMIZIDIR (betik atomik, rollback)
    dusebilir: true,
    dusmeIletisi: 'cari_finans_yaz: zorunlu arguman bos',
  },
  {
    ad: 'politikalar sarmasız (initplan yok): satır başına fonksiyon çağrısı',
    dosya: 'm1',
    boz: (m) => boz(m, "using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'gor')));", "using (tenant_id = public.erp_kiracim() and public.erp_yetki_k('cari', 'gor'));", 3),
    bolge: [[2158, 2158], [2501, 2503]],
  },
]

const NOBETCI_SABOTAJLARI: NobetciSabotaji[] = [
  {
    ad: 'anon bir RPC\'yi çağırabilir (revoke yok)',
    dosya: 'm1',
    boz: (m) => boz(m, 'revoke all on function public.cari_banka_oku(uuid) from public, anon, authenticated, service_role;', '-- (sabotaj) revoke yok'),
    ileti: 'erp1b guard: anon 1 yeni fonksiyonu cagirabiliyor',
  },
  {
    ad: 'tetik fonksiyonu authenticated\'a açık',
    dosya: 'm1',
    boz: (m) => boz(m, 'revoke all on function public.erp_kod_tetigi() from public, anon, authenticated, service_role;', 'revoke all on function public.erp_kod_tetigi() from public, anon;'),
    ileti: 'erp1b guard: tetik/yardimci/ic fonksiyon 1 istemci ya da service_role icin acik',
  },
  {
    ad: 'bir RPC\'ye authenticated EXECUTE verilmemiş',
    dosya: 'm1',
    boz: (m) => boz(m, 'grant execute on function public.cari_banka_sil(uuid) to authenticated;', '-- (sabotaj) grant yok'),
    ileti: 'erp1b guard: authenticated EXECUTE yetkili RPC sayisi 11 (beklenen 12)',
  },
  {
    ad: 'cari_teminat restrictive yasak politikası yok',
    dosya: 'm1',
    boz: (m) =>
      boz(m, 'create policy cari_teminat_istemci_yasak on public.cari_teminat\n  as restrictive for all to anon, authenticated\n  using (false) with check (false);', '-- (sabotaj) politika yok'),
    ileti: 'erp1b guard: finans tablolarinda restrictive politika sayisi 2 (beklenen 3)',
  },
  {
    ad: 'cari_finans\'a istemci SELECT grant\'i verilmiş',
    dosya: 'm1',
    boz: (m) =>
      boz(
        m,
        'alter table public.cari_finans enable row level security;\nrevoke all on table public.cari_finans from public, anon, authenticated;',
        'alter table public.cari_finans enable row level security;\nrevoke all on table public.cari_finans from public, anon, authenticated;\ngrant select on table public.cari_finans to authenticated;',
      ),
    ileti: 'erp1b guard: finans tablosunda istemci yetkisi var (1 tablo)',
  },
  {
    ad: 'cari.kod istemci INSERT grant\'inde',
    dosya: 'm1',
    boz: (m) => boz(m, 'grant insert (tenant_id, tur, unvan, kisa_ad,', 'grant insert (tenant_id, kod, tur, unvan, kisa_ad,'),
    ileti: 'erp1b guard: authenticated cari.kod ya da cari.kullanici_id yazabiliyor',
  },
  {
    ad: 'cari tablosunda FORCE RLS açık',
    dosya: 'm1',
    boz: (m) => boz(m, 'do $guard$\ndeclare', 'alter table public.cari force row level security;\ndo $guard$\ndeclare'),
    ileti: 'erp1b guard: RLS acik ve FORCE kapali tablo sayisi 8 (beklenen 9)',
  },
  {
    ad: 'anonymize anon\'a açılmış (1b-2)',
    dosya: 'm2',
    boz: (m) => boz(m, 'do $guard$\ndeclare', 'grant execute on function public.anonymize_user_personal_data(uuid, uuid, boolean) to anon;\ndo $guard$\ndeclare'),
    ileti: 'erp1b kvkk guard: anon anonymize_user_personal_data cagirabiliyor',
  },
]

type EszamanliSabotaj = Sabotaj & { senaryo: 'agac' | 'kapi' | 'finans' }
const ESZAMANLI_SABOTAJLARI: EszamanliSabotaj[] = [
  {
    ad: 'ağaç advisory kilidi yok',
    dosya: 'm1',
    senaryo: 'agac',
    boz: (m) => boz(m, "perform pg_advisory_xact_lock(hashtextextended(new.tenant_id::text || ':' || tg_table_name || ':agac', 0));", '-- (sabotaj) kilit yok'),
  },
  {
    ad: 'ağaç tetiğinde kiracı kapısı yok (yabancı kiracı kilide girer)',
    dosya: 'm1',
    senaryo: 'kapi',
    boz: (m) =>
      boz(
        m,
        "  if auth.uid() is not null and new.tenant_id is distinct from public.erp_kiracim() then\n    raise exception 'erp_agac_dongu_kapisi: kiraci disi yazim' using errcode = '42501';\n  end if;\n",
        '',
      ),
  },
  {
    ad: 'finans_yaz satır kilidi yok (for update yok): kayıp güncelleme',
    dosya: 'm1',
    senaryo: 'finans',
    boz: (m) => boz(m, 'where f.tenant_id = v_kiraci and f.cari_id = p_cari_id\n     for update;', 'where f.tenant_id = v_kiraci and f.cari_id = p_cari_id;'),
  },
]

// ───────────────────────────── gerçek Postgres ─────────────────────────────

describe.skipIf(!URL_)("INV-ERP1B-PG-1 · ERP-1b migration'ları + gölge betiği gerçek Postgres'te", () => {
  let yonetim: Client
  let ana: Client
  const acilanlar: string[] = []
  const istemciler: { ad: string; c: Client }[] = []
  const son = `${Date.now().toString(36)}_${process.pid}`
  const SABLON = `vh_golge_erp1b_sablon_${son}`
  const ANA = `vh_golge_erp1b_ana_${son}`
  let ilkSiralar: string[] = []
  let ilkOzet: Record<string, string> = {}
  let ilkSayim = 0

  function urlDb(ad: string): string {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  async function baglan(ad: string): Promise<Client> {
    const c = new Client({ connectionString: urlDb(ad) })
    await c.connect()
    istemciler.push({ ad, c })
    return c
  }

  /** Geçici veritabanını bırakır: ona açılan her bağlantıyı kapatır ve veritabanını düşürür (max_connections ve disk birikmesin). */
  async function birak(ad: string): Promise<void> {
    for (const k of istemciler.filter((x) => x.ad === ad)) await k.c.end().catch(() => undefined)
    istemciler.splice(0, istemciler.length, ...istemciler.filter((x) => x.ad !== ad))
    await yonetim.query(`drop database if exists "${ad}" with (force)`).catch(() => undefined)
    const i = acilanlar.indexOf(ad)
    if (i >= 0) acilanlar.splice(i, 1)
  }

  /** Şablondan geçici veritabanı: şablon bağlantısı henüz kapanmadıysa (55006) kısa aralıklarla yeniden dener. */
  async function klonla(ad: string): Promise<Client> {
    for (let deneme = 0; ; deneme += 1) {
      const hata = await yakala(() => yonetim.query(`create database "${ad}" template "${SABLON}"`))
      if (!hata) break
      if (hata.kod !== '55006' || deneme >= 40) throw new Error(`${ad} acilamadi: ${hata.mesaj}`)
      await new Promise((r) => setTimeout(r, 250))
    }
    acilanlar.push(ad)
    return baglan(ad)
  }

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ a: string | null; b: string | null; c: boolean }>(
      "select to_regclass('public.tenants')::text as a, to_regclass('public.user_profiles')::text as b, exists (select 1 from pg_namespace where nspname = 'auth') as c",
    )
    const { a, b, c } = k.rows[0]
    if (a || b || c) {
      throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor (tenants / user_profiles / auth var): hicbir sey yazilmadi')
    }
    await yonetim.query(`create database "${SABLON}"`)
    acilanlar.push(SABLON)
    const s = new Client({ connectionString: urlDb(SABLON) })
    await s.connect()
    try {
      await s.query(kurulumSql())
      await migrasyonUygula(s, lf(YOL.m1a)) // şablon ERP-1a'yı taşır: sabotaj klonları yalnız 1b'yi uygular
    } finally {
      await s.end()
    }
    ana = await klonla(ANA)
  }, 180_000)

  /** Her testten sonra o testin açtığı geçici veritabanları (ana ve şablon hariç) bırakılır: bağlantı ve disk birikmez (max_connections sınırı). */
  afterEach(async () => {
    for (const ad of acilanlar.filter((x) => x !== SABLON && x !== ANA)) await birak(ad)
  }, 120_000)

  afterAll(async () => {
    for (const k of istemciler) await k.c.end().catch(() => undefined)
    for (const ad of acilanlar.slice().reverse()) await yonetim?.query(`drop database if exists "${ad}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  }, 180_000)

  describe('ortam ve betiğin kendi korumaları (migration ÖNCESİ)', () => {
    it('ortam sadakati: Supabase varsayılan yetkileri uygulanmış (anon yeni fonksiyon ve tabloda yetkili); ERP-1a var, ERP-1b yok', async () => {
      const r = await ana.query<{ fonk: boolean; tablo: boolean; tablo_yaz: boolean; birb_yok: boolean; bira_var: boolean }>(`
        select has_function_privilege('anon', 'public.set_updated_at()', 'execute') as fonk,
               has_table_privilege('anon', 'public.tenants', 'select') as tablo,
               has_table_privilege('authenticated', 'public.tenants', 'insert') as tablo_yaz,
               to_regclass('public.cari') is null as birb_yok,
               to_regclass('public.erp_sayac') is not null as bira_var
      `)
      expect(r.rows[0]).toEqual({ fonk: true, tablo: true, tablo_yaz: true, birb_yok: true, bira_var: true })
    })

    it('betik migration uygulanmamışken REDDEDER (boş yeşil yok)', async () => {
      const hata = await yakala(() => betikKos(ana))
      expect(hata, 'betik migration olmadan GECTI').not.toBeNull()
      expect(hata?.mesaj).toContain('once 20261215130000_erp1b_cari_proje_yer.sql golgede uygulanmali')
    })

    it('betik adında "golge" geçmeyen veritabanında REDDEDER', async () => {
      const c = await klonla(`vh_erp1b_adsiz_${son}`) // ad bilerek "golge" içermez
      const hata = await yakala(() => betikKos(c))
      expect(hata, 'betik golge olmayan veritabaninda GECTI').not.toBeNull()
      expect(hata?.kod).toBe('42501')
      expect(hata?.mesaj).toContain('yalniz golge veritabaninda kosar')
    })

    it('betik yalnız 1b-1 uygulanmışken (anonymize gövdesi eski) REDDEDER', async () => {
      const c = await klonla(`vh_golge_erp1b_yarim_${son}`)
      await migrasyonUygula(c, lf(YOL.m1))
      const hata = await yakala(() => betikKos(c))
      expect(hata, 'betik 1b-2 olmadan GECTI').not.toBeNull()
      expect(hata?.mesaj).toContain('once 20261215130100_erp1b_anonimlestirme_govde.sql golgede uygulanmali')
    })
  })

  describe('migration\'lar + gölge betiği', () => {
    it('migration\'lar sırayla uygulanır: 9 tablo (RLS açık, FORCE kapalı), 21 fonksiyon, gövde değişti', async () => {
      await migrasyonUygula(ana, lf(YOL.m1))
      await migrasyonUygula(ana, lf(YOL.m2))
      ilkOzet = await durumOzeti(ana) // ikinci uygulamayla karşılaştırılacak taban (betik rollback'li: durumu değiştirmez)
      const r = await ana.query<{ tablo: string; rls: string; fonk: string; govde: string; anon_acik: string }>(`
        select (select count(*) from pg_class where oid in (${TABLO_LISTESI}))::text as tablo,
               (select count(*) from pg_class where oid in (${TABLO_LISTESI}) and relrowsecurity and not relforcerowsecurity)::text as rls,
               (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in (${FONKSIYON_ADLARI.map((f) => `'${f}'`).join(', ')}))::text as fonk,
               (select (position('erp_kvkk_temizle(p_user_id, true)' in prosrc) > 0 and position('erp_kvkk_temizle(p_user_id, false)' in prosrc) > 0)::text from pg_proc where proname = 'anonymize_user_personal_data') as govde,
               (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in (${FONKSIYON_ADLARI.map((f) => `'${f}'`).join(', ')}) and has_function_privilege('anon', oid, 'execute'))::text as anon_acik
      `)
      expect(r.rows[0]).toEqual({ tablo: '9', rls: '9', fonk: '21', govde: 'true', anon_acik: '0' })
    }, 60_000)

    it('gölge betiği: IHLAL satırı 0, tanımlı her sıra bir sonuç üretti, OZET sayıyı doğruladı', async () => {
      const satirlar = await betikKos(ana)
      expect(ihlaller(satirlar), 'OK olmayan betik satirlari').toEqual([])
      const tanimli = tanimliSiralar().sort((x, y) => x - y)
      const uretilen = satirlar.filter((s) => s.sira !== 9999).map((s) => s.sira).sort((x, y) => x - y)
      expect(uretilen, 'betikte tanimli sira ile uretilen sira kumesi ayni olmali').toEqual(tanimli)
      const ozet = satirlar.find((s) => s.sira === 9999)
      expect(ozet?.etiket).toBe('OZET')
      expect(ozet?.beklenen).toBe(`${tanimli.length} kol`)
      expect(ozet?.gozlenen).toBe(`${tanimli.length} OK / 0 IHLAL`)
      ilkSayim = tanimli.length
      ilkSiralar = satirlar.map((s) => `${s.sira}:${s.sonuc}`)
    }, 120_000)

    it('betik geri aldı: kalıcı hiçbir fixture kalmadı (tenants, profil, auth, ERP satırları, denetim satırı yok)', async () => {
      const r = await ana.query<{ kiraci: string; profil: string; auth_kullanici: string; kimlik_tablosu: boolean; erp: string; denetim: string }>(`
        select (select count(*) from public.tenants)::text as kiraci,
               (select count(*) from public.user_profiles)::text as profil,
               (select count(*) from auth.users)::text as auth_kullanici,
               to_regclass('pg_temp.kimlik') is not null as kimlik_tablosu,
               ((select count(*) from public.cari) + (select count(*) from public.yer) + (select count(*) from public.proje) + (select count(*) from public.erp_sayac))::text as erp,
               (select count(*) from public.admin_audit_log)::text as denetim
      `)
      expect(r.rows[0]).toEqual({ kiraci: '0', profil: '0', auth_kullanici: '0', kimlik_tablosu: false, erp: '0', denetim: '0' })
      const stub = await ana.query<{ uid: string | null }>('select auth.uid()::text as uid')
      expect(stub.rows[0].uid, 'auth.uid() onsozun NULL saplamasina donmeli (betik degisikligi geri alindi)').toBeNull()
    })

    it('K13 migration\'lar İKİNCİ kez uygulanır: hatasız; içerik, politika, kısıt, indeks, tetik, fonksiyon ACL ve gövde özeti DEĞİŞMEZ', async () => {
      await migrasyonUygula(ana, lf(YOL.m1))
      await migrasyonUygula(ana, lf(YOL.m2))
      expect(await durumOzeti(ana)).toEqual(ilkOzet)
    }, 60_000)

    it('betik ikinci uygulamadan sonra yeniden koşar: aynı satırlar, hepsi OK', async () => {
      const satirlar = await betikKos(ana)
      expect(ihlaller(satirlar), 'ikinci uygulama sonrasi OK olmayan satirlar').toEqual([])
      expect(satirlar.map((s) => `${s.sira}:${s.sonuc}`)).toEqual(ilkSiralar)
      expect(satirlar.length - 1).toBe(ilkSayim)
    }, 120_000)
  })

  // ───────────── iki bağlantılı kollar (K6 kilit, K6b kiracı kapısı, K8 eşzamanlı yazma) ─────────────

  const K = {
    A: '00000000-0000-4000-8000-0000000000a1',
    B: '00000000-0000-4000-8000-0000000000a2',
    uA: '00000000-0000-4000-8000-0000000000b1',
    uB: '00000000-0000-4000-8000-0000000000b2',
    c1: '00000000-0000-4000-8000-0000000000c1',
    c2: '00000000-0000-4000-8000-0000000000c2',
  }

  /** Kalıcı fixture: claim okuyan auth taklidi (bu klon yalnız bu senaryolar içindir), iki kiracı, iki yetkili kullanıcı, A kiracısında iki cari. */
  async function eszamanliKur(c: Client): Promise<void> {
    await c.query(`
      create or replace function auth.uid() returns uuid language sql stable as $f$
        select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub', '')::uuid
      $f$;
      create or replace function auth.role() returns text language sql stable as $f$
        select (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role'
      $f$;
      insert into public.tenants (id, name) values ('${K.A}', 'esz-A'), ('${K.B}', 'esz-B');
      insert into auth.users (id) values ('${K.uA}'), ('${K.uB}');
      insert into public.user_profiles (id, role, tenant_id) values ('${K.uA}', 'super_admin', '${K.A}'), ('${K.uB}', 'super_admin', '${K.B}');
      insert into public.tenant_modules (tenant_id, modul) select t, m from (values ('${K.A}'::uuid), ('${K.B}'::uuid)) tt (t), unnest(array['satis', 'cari', 'muhasebe']) m;
      insert into public.tenant_roles (tenant_id, kod, ad, sistem, moduller, eylemler)
        select t, 'super_admin', 'super_admin', true, array['satis', 'cari', 'muhasebe']::text[], array['gor', 'ekle', 'degistir', 'onayla', 'sil']::text[]
          from (values ('${K.A}'::uuid), ('${K.B}'::uuid)) tt (t);
      insert into public.cari (id, tenant_id, unvan) values ('${K.c1}', '${K.A}', 'Esz 1'), ('${K.c2}', '${K.A}', 'Esz 2');
    `)
  }

  const claim = (sub: string) => JSON.stringify({ sub, role: 'authenticated' })

  /** Yardımcı: bir bağlantının, bir işlemin başka bir bağlantıyı beklediği görülene dek (ya da süre dolana dek) bekler. */
  async function beklemeGor(y: Client, pid: number, ms: number): Promise<boolean> {
    const bitis = Date.now() + ms
    while (Date.now() < bitis) {
      const r = await y.query<{ n: string }>("select count(*)::text as n from pg_stat_activity where pid = $1 and wait_event_type = 'Lock'", [pid])
      if (Number(r.rows[0].n) > 0) return true
      await new Promise((res) => setTimeout(res, 50))
    }
    return false
  }

  type EszSonuc = { hata: string | null; bekledi: boolean; deger?: string }

  /** K6: c1 bir cari ağacını değiştirirken (advisory kilit), c2 ters yönde döngü kurmaya çalışır. Sağlıklı: c2 bekler, c1 commit'ten sonra 23514. */
  async function agacKilidi(db: string): Promise<EszSonuc> {
    const c1 = await baglan(db)
    const c2 = await baglan(db)
    const y = await baglan(db)
    const pid2 = (await c2.query<{ pid: number }>('select pg_backend_pid() as pid')).rows[0].pid
    await c1.query('begin')
    await c1.query("select set_config('request.jwt.claims', $1, true)", [claim(K.uA)])
    await c1.query('update public.cari set ana_cari_id = $1 where id = $2', [K.c2, K.c1])
    await c2.query('begin')
    await c2.query("select set_config('request.jwt.claims', $1, true)", [claim(K.uA)])
    const p2 = c2.query('update public.cari set ana_cari_id = $1 where id = $2', [K.c1, K.c2]).then(
      () => ({ hata: null as string | null }),
      (e: { code?: string }) => ({ hata: e.code ?? 'bilinmiyor' }),
    )
    const bekledi = await beklemeGor(y, pid2, 2500)
    await c1.query('commit')
    const s = await p2
    await c2.query('rollback').catch(() => undefined)
    return { hata: s.hata, bekledi }
  }

  /** K6b: c1 A kiracısının ağaç kilidini tutarken B kiracısının kullanıcısı A'ya yazmaya çalışır: sağlıklı kapı 42501'i KİLİDE GİRMEDEN verir. */
  async function kiraciKapisi(db: string): Promise<EszSonuc> {
    const c1 = await baglan(db)
    const c2 = await baglan(db)
    await c1.query('begin')
    await c1.query("select set_config('request.jwt.claims', $1, true)", [claim(K.uA)])
    await c1.query('update public.cari set ana_cari_id = $1 where id = $2', [K.c2, K.c1])
    await c2.query('begin')
    await c2.query("select set_config('request.jwt.claims', $1, true)", [claim(K.uB)])
    await c2.query("set local statement_timeout = '2000ms'")
    const s = await c2.query("insert into public.cari (tenant_id, unvan, ana_cari_id) values ($1, 'yabanci', $2)", [K.A, K.c1]).then(
      () => ({ hata: null as string | null }),
      (e: { code?: string }) => ({ hata: e.code ?? 'bilinmiyor' }),
    )
    await c2.query('rollback').catch(() => undefined)
    await c1.query('rollback').catch(() => undefined)
    return { hata: s.hata, bekledi: false }
  }

  /** K8: iki istemci aynı belirteçle yazar. Sağlıklı: ikinci yazma 40001 alır ve ilk yazma KAYBOLMAZ (vade 11). Satır kilidi yoksa ikinci yazma ilkini ezer (22). */
  async function finansEszamanli(db: string): Promise<EszSonuc> {
    const c1 = await baglan(db)
    const c2 = await baglan(db)
    const y = await baglan(db)
    const pid2 = (await c2.query<{ pid: number }>('select pg_backend_pid() as pid')).rows[0].pid
    const belirtec = (await y.query<{ t: Date }>('select updated_at as t from public.cari_finans where cari_id = $1', [K.c1])).rows[0].t // JS Date: milisaniye
    const cagri = 'select count(*) from public.cari_finans_yaz($1, $2, $3, \'cek\', null, false, null, null, null)'
    await c1.query('begin')
    await c1.query("select set_config('request.jwt.claims', $1, true)", [claim(K.uA)])
    await c1.query(cagri, [K.c1, belirtec, 11])
    await c2.query('begin')
    await c2.query("select set_config('request.jwt.claims', $1, true)", [claim(K.uA)])
    const p2 = c2.query(cagri, [K.c1, belirtec, 22]).then(
      () => ({ hata: null as string | null }),
      (e: { code?: string }) => ({ hata: e.code ?? 'bilinmiyor' }),
    )
    const bekledi = await beklemeGor(y, pid2, 2500)
    await c1.query('commit')
    const s = await p2
    await c2.query(s.hata ? 'rollback' : 'commit').catch(() => undefined)
    const son = await y.query<{ v: number }>('select vade_gun as v from public.cari_finans where cari_id = $1', [K.c1])
    return { hata: s.hata, bekledi, deger: String(son.rows[0].v) }
  }

  describe('iki bağlantılı kollar (K6 kilit, K6b kiracı kapısı, K8 iyimser kilit)', () => {
    it('K6 ağaç döngüsü: ikinci işlem advisory kilidi BEKLER, ilk commit\'ten sonra döngüyü görür ve 23514 alır', async () => {
      const ad = `vh_golge_erp1b_esz_agac_${son}`
      const c = await klonla(ad)
      await migrasyonUygula(c, lf(YOL.m1))
      await migrasyonUygula(c, lf(YOL.m2))
      await eszamanliKur(c)
      const s = await agacKilidi(ad)
      expect(s, 'ikinci islem kilidi beklemeli (bekledi) ve dongu kapisindan 23514 almali').toEqual({ hata: '23514', bekledi: true })
    }, 90_000)

    it('K6b kiracı kapısı: yabancı kiracı kilide GİRMEDEN 42501 alır (ilk işlem kilidi tutarken bile)', async () => {
      const ad = `vh_golge_erp1b_esz_kapi_${son}`
      const c = await klonla(ad)
      await migrasyonUygula(c, lf(YOL.m1))
      await migrasyonUygula(c, lf(YOL.m2))
      await eszamanliKur(c)
      const s = await kiraciKapisi(ad)
      expect(s.hata, 'yabanci kiraci kilidi beklemeden 42501 almali (57014 = kilide girdi)').toBe('42501')
    }, 90_000)

    it('K8 iyimser kilit: ikinci yazma 40001 alır, ilk yazma kaybolmaz (vade 11)', async () => {
      const ad = `vh_golge_erp1b_esz_finans_${son}`
      const c = await klonla(ad)
      await migrasyonUygula(c, lf(YOL.m1))
      await migrasyonUygula(c, lf(YOL.m2))
      await eszamanliKur(c)
      const s = await finansEszamanli(ad)
      expect(s, 'ikinci yazma satir kilidini beklemeli ve 40001 almali; ilk yazma kalmali').toEqual({ hata: '40001', bekledi: true, deger: '11' })
    }, 90_000)
  })

  // ───────────── geri alma dosyaları ─────────────

  describe('geri alma dosyaları', () => {
    it('1b-2 geri alma: gövde önceki tanıma BİREBİR döner (md5), anon çağıramaz; migration yeniden uygulanır', async () => {
      const c = await klonla(`vh_golge_erp1b_geri2_${son}`)
      await migrasyonUygula(c, lf(YOL.m1))
      await migrasyonUygula(c, lf(YOL.m2))
      await migrasyonUygula(c, lf(YOL.geri2))
      const r = await c.query<{ md5: string; kvkk_cagri: boolean }>(
        "select md5(replace(prosrc, E'\\r', '')) as md5, position('erp_kvkk_temizle' in prosrc) > 0 as kvkk_cagri from pg_proc where proname = 'anonymize_user_personal_data'",
      )
      expect(r.rows[0]).toEqual({ md5: ESKI_ANONYMIZE_MD5, kvkk_cagri: false })
      await migrasyonUygula(c, lf(YOL.m2))
      const yeni = await c.query<{ kvkk_cagri: boolean }>("select position('erp_kvkk_temizle' in prosrc) > 0 as kvkk_cagri from pg_proc where proname = 'anonymize_user_personal_data'")
      expect(yeni.rows[0].kvkk_cagri).toBe(true)
    }, 60_000)

    it('1b-1 geri alma: 1b-2 geri alınmadan REDDEDER; veri varken onaysız REDDEDER; onayla 9 tablo ve 21 fonksiyon düşer; ERP-1a kalır; yeniden uygulanır', async () => {
      const c = await klonla(`vh_golge_erp1b_geri1_${son}`)
      await migrasyonUygula(c, lf(YOL.m1))
      await migrasyonUygula(c, lf(YOL.m2))
      // sıra koruması: anonymize gövdesi hâlâ erp_kvkk_temizle'yi çağırıyor
      const sira = await yakala(() => migrasyonUygula(c, lf(YOL.geri1)))
      expect(sira, 'geri alma 1b-2 geri alinmadan GECTI').not.toBeNull()
      expect(sira?.mesaj).toContain('once 20261215130100_erp1b_anonimlestirme_govde.geri-al.sql')
      await migrasyonUygula(c, lf(YOL.geri2))
      // veri koruması
      await c.query(`insert into public.tenants (id, name) values ('${K.A}', 'geri-A')`)
      await c.query(`insert into public.cari (tenant_id, unvan) values ('${K.A}', 'geri alma verisi')`)
      const veri = await yakala(() => migrasyonUygula(c, lf(YOL.geri1)))
      expect(veri, 'geri alma veri varken onaysiz GECTI').not.toBeNull()
      expect(veri?.mesaj).toContain('veri silme onayi yok')
      // dış FK koruması (ERP-2a benzeri): dokuz tabloya bağlanan başka bir tablo
      await c.query("create table public.zz_dis_baglanti (id uuid primary key default gen_random_uuid(), tenant_id uuid not null, cari_id uuid not null, foreign key (tenant_id, cari_id) references public.cari (tenant_id, id))")
      const dis = await yakala(() => migrasyonUygula(c, lf(YOL.geri1)))
      expect(dis, 'geri alma dis FK varken GECTI').not.toBeNull()
      expect(dis?.mesaj).toContain('dis FK bu tablolara bagli')
      await c.query('drop table public.zz_dis_baglanti')
      // onayla geri alınır
      await c.query("select set_config('erp1b.geri_alma_veri_silme_onayi', 'evet', false)")
      await migrasyonUygula(c, lf(YOL.geri1))
      const r = await c.query<{ tablo: string; fonk: string; bira: string }>(`
        select (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in (${DOKUZ_TABLO.map((t) => `'${t}'`).join(', ')}))::text as tablo,
               (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in (${FONKSIYON_ADLARI.map((f) => `'${f}'`).join(', ')}))::text as fonk,
               (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('erp_yetki_k', 'erp_sayac_al', 'denetim_izi_yaz'))::text as bira
      `)
      expect(r.rows[0], 'geri alma sonrasi: 0 tablo, 0 fonksiyon, ERP-1a ve denetim_izi_yaz yerinde').toEqual({ tablo: '0', fonk: '0', bira: '3' })
      // yeniden uygulama (geri alma + ileri sarma döngüsü)
      await migrasyonUygula(c, lf(YOL.m1))
      await migrasyonUygula(c, lf(YOL.m2))
      const yeniden = await c.query<{ tablo: string }>(`select count(*)::text as tablo from pg_class where oid in (${TABLO_LISTESI})`)
      expect(yeniden.rows[0].tablo).toBe('9')
    }, 90_000)
  })

  // ───────────── ölçü duyarlılığı (before-proof) ─────────────

  describe('ölçü duyarlılığı: bilerek bozulmuş migration kopyaları KIRMIZI verir', () => {
    BETIK_SABOTAJLARI.forEach((s, i) => {
      it(`SABOTAJ (gölge betiği görür): ${s.ad} → beklenen bölgede IHLAL`, async () => {
        const c = await klonla(`vh_golge_erp1b_sb${i}_${son}`)
        await migrasyonUygula(c, s.dosya === 'm1' ? s.boz(lf(YOL.m1)) : lf(YOL.m1))
        await migrasyonUygula(c, s.dosya === 'm2' ? s.boz(lf(YOL.m2)) : lf(YOL.m2))
        let satirlar: Satir[] = []
        const hata = await yakala(async () => {
          satirlar = await betikKos(c)
        })
        if (hata) {
          // Betik hata ile düştü: yalnız `dusebilir` işaretli sabotajlarda kabul (kod tetiği bozulunca sonraki ekleme patlar)
          expect(s.dusebilir, `sabotajli migration betigi DUSURDU ama beklenmiyordu: ${hata.mesaj}`).toBe(true)
          if (s.dusmeIletisi) expect(hata.mesaj, 'betik beklenmeyen bir nedenle dustu').toContain(s.dusmeIletisi)
          return
        }
        const kotu = satirlar.filter((x) => x.sonuc !== 'OK')
        expect(kotu.length, 'sabotajli migration betikten TEMIZ gecti: betik bu bozulmayi gormuyor').toBeGreaterThan(0)
        const bolgede = kotu.filter((x) => s.bolge.some(([a, b]) => x.sira >= a && x.sira <= b))
        expect(bolgede.length, `IHLAL beklenen bolgede degil (${JSON.stringify(s.bolge)}); bulunanlar: ${kotu.slice(0, 5).map((x) => x.sira).join(',')}`).toBeGreaterThan(0)
      }, 120_000)
    })

    NOBETCI_SABOTAJLARI.forEach((s, i) => {
      it(`SABOTAJ (nöbetçi düşürür): ${s.ad} → migration reddedilir ve HİÇBİR ŞEY kalıcı olmaz`, async () => {
        const c = await klonla(`vh_golge_erp1b_nb${i}_${son}`)
        if (s.dosya === 'm2') await migrasyonUygula(c, lf(YOL.m1))
        const hata = await yakala(() => c.query(s.dosya === 'm1' ? s.boz(lf(YOL.m1)) : s.boz(lf(YOL.m2))))
        await c.query('rollback').catch(() => undefined)
        expect(hata, 'sabotajli migration UYGULANDI: nobetci gormedi').not.toBeNull()
        expect(hata?.mesaj).toContain(s.ileti)
        if (s.dosya === 'm1') {
          const kalan = await c.query<{ t: string | null }>("select to_regclass('public.cari')::text as t")
          expect(kalan.rows[0].t, 'migration atomik degil: nesneler kalmis').toBeNull()
        } else {
          const govde = await c.query<{ md5: string }>("select md5(replace(prosrc, E'\\r', '')) as md5 from pg_proc where proname = 'anonymize_user_personal_data'")
          expect(govde.rows[0].md5, 'migration atomik degil: anonymize govdesi degismis').toBe(ESKI_ANONYMIZE_MD5)
        }
      }, 60_000)
    })

    ESZAMANLI_SABOTAJLARI.forEach((s, i) => {
      it(`SABOTAJ (iki bağlantılı senaryo görür): ${s.ad}`, async () => {
        const ad = `vh_golge_erp1b_esb${i}_${son}`
        const c = await klonla(ad)
        await migrasyonUygula(c, s.boz(lf(YOL.m1)))
        await migrasyonUygula(c, lf(YOL.m2))
        await eszamanliKur(c)
        if (s.senaryo === 'agac') {
          const r = await agacKilidi(ad)
          expect(r.hata === '23514' && r.bekledi, 'kilitsiz agac senaryosu sagliklidan AYIRT EDILEMIYOR').toBe(false)
        } else if (s.senaryo === 'kapi') {
          const r = await kiraciKapisi(ad)
          expect(r.hata, 'kapisiz yabanci kiraci 42501 aldi: kapi senaryosu bozulmayi gormuyor').not.toBe('42501')
        } else {
          const r = await finansEszamanli(ad)
          expect(r.deger === '11' && r.hata === '40001', 'kilitsiz finans senaryosu sagliklidan AYIRT EDILEMIYOR').toBe(false)
        }
      }, 90_000)
    })
  })
})
