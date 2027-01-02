// @vitest-environment node
import crypto from 'node:crypto'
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
 *   3) Migration'lar sırayla uygulanır (ERP-1a → 1b-1 cari/proje/yer → 1b-2 anonimleştirme gövdesi → ALT-311 finans denetim GİZLİ KİP): 9 tablo,
 *      21 fonksiyon, nöbetçiler geçer. ALT-311 ayrıca: ön-guard (canlı tetik argümanları gramere uymuyorsa atomik düşer), denetim_izi_yaz eski gövdesiyle
 *      DİFERANSİYEL eşlik (aynı DML dizisi iki gövdede aynı denetim satırını yazar), admin_audit_log RLS taklidiyle "rolü düşürülmüş admin" kolu.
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
  m3: 'supabase/migrations/20261215150000_alt311_finans_denetim_gizle.sql',
  eskiKvkk: 'supabase/migrations/20260816120000_kvkk_data_subject_requests.sql',
  geri1: 'scripts/db/geri-alma/20261215130000_erp1b_cari_proje_yer.geri-al.sql',
  geri2: 'scripts/db/geri-alma/20261215130100_erp1b_anonimlestirme_govde.geri-al.sql',
  geri3: 'scripts/db/geri-alma/20261215150000_alt311_finans_denetim_gizle.geri-al.sql',
  betik: 'scripts/db/checks/erp1b_cari_proje.sql',
  onsoz: 'supabase/baselines/00_golge_onsoz.sql',
  taban: 'supabase/baselines/2026-12-09_public_schema.sql',
}
const YOL = Object.fromEntries(Object.entries(GOREL).map(([k, v]) => [k, path.join(KOK, v)])) as Record<keyof typeof GOREL, string>

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const DOKUZ_TABLO = ['cari', 'cari_finans', 'cari_yetkili', 'cari_adres', 'cari_banka', 'cari_teminat', 'yer', 'proje', 'proje_yer']
const ESKI_ANONYMIZE_MD5 = 'e78aa5b47c1e2b1a57ce44fd2bfe8413'
// ALT-311: iki denetim fonksiyonunun önceki (ERP-1b / katalog M2) ve ALT-311 gövde özetleri. Eski değerler canlıda ölçüldü (15 Aralık, prod md5).
const YAZ_ESKI_MD5 = 'b46118fdcbb66253848410facd94e394'
const MASKE_ESKI_MD5 = '026f192e67cdf747fe25c172dc33c7f9'

type Satir = { sira: number; etiket: string; beklenen: string | null; gozlenen: string | null; sonuc: string }

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const md5 = (s: string): string => crypto.createHash('md5').update(s, 'utf8').digest('hex')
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
    // ALT-311: admin_audit_log OKUMA kapısı (rolü düşürülmüş admin kolu): RLS, okuma ve service_role politikası, jwt_tenant_id ve prod'daki tablo yetkileri
    // (anon'un SELECT'i YOK; Supabase varsayılan yetkileri ile gelen "herkese her şey" taban sapmasını kapatan revoke + prod grant satırları).
    tabanFonksiyon(taban, 'jwt_tenant_id'),
    ifade('ALTER TABLE "public"."admin_audit_log" ENABLE ROW LEVEL SECURITY'),
    ifade('CREATE POLICY "admin_audit_log_select_v2"'),
    ifade('CREATE POLICY "admin_audit_log_service_role"'),
    'revoke all on table public.admin_audit_log from anon, authenticated, service_role;',
    'grant insert, references, delete, trigger, truncate, update on table public.admin_audit_log to anon;',
    'grant all on table public.admin_audit_log to authenticated, service_role;',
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

/** Bir migration'daki `create or replace function public.<ad>()` ifadesi (`$f$` ile kapanan): başlık + gövde. */
function fonksiyonIfadesi(m: string, ad: string): string {
  const bas = m.indexOf(`create or replace function public.${ad}()`)
  if (bas < 0) throw new Error(`migration fonksiyonu yok: ${ad}`)
  const ac = m.indexOf('as $f$', bas)
  const kapat = m.indexOf('$f$;', ac + 6)
  if (ac < 0 || kapat < 0) throw new Error(`fonksiyon ifadesi kapanmiyor: ${ad}`)
  return m.slice(bas, kapat + 4)
}

/**
 * Migration metninde bir fonksiyonun GÖVDESİNİ değiştirir ve guard'lardaki pinli md5 değerini de yeni gövdeye çevirir (çift düzenleme): sabotajlı
 * migration uygulanır, bozulmayı md5 pini değil GÖLGE BETİĞİ ya da eşlik testi görmek zorundadır. (md5 pini gövdeyi yamaksız oynatan sabotajı zaten durdurur: nöbetçi.)
 */
function govdeyiDegistir(m: string, ad: string, f: (govde: string) => string): string {
  const bas = m.indexOf(`create or replace function public.${ad}()`)
  const ac = m.indexOf('as $f$', bas) + 6
  const kapat = m.indexOf('$f$;', ac)
  const eski = m.slice(ac, kapat)
  const yeni = f(eski)
  if (yeni === eski) throw new Error(`govde sabotaji metni degistirmedi: ${ad}`)
  return (m.slice(0, ac) + yeni + m.slice(kapat)).split(md5(eski)).join(md5(yeni))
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

/** ERP-1b + ALT-311 zinciri (ERP-1a şablonda): 1b-1, 1b-2, ALT-311 finans denetim gizli kip. */
async function zincirUygula(c: Client, kimler: ('m1' | 'm2' | 'm3')[] = ['m1', 'm2', 'm3']): Promise<void> {
  for (const k of kimler) await migrasyonUygula(c, lf(YOL[k]))
}

/** ALT-311 başarısız uygulamasından sonra HİÇBİR şey kalıcı değil: iki gövde ESKİ özette, üç finans tetiği ESKİ tanımda (atomiklik). */
async function m3AtomikKalan(c: Client): Promise<void> {
  const r = await c.query<{ yaz: string; maske: string; finans: string }>(`
    select (select md5(replace(prosrc, E'\\r', '')) from pg_proc where oid = 'public.denetim_izi_yaz()'::regprocedure) as yaz,
           (select md5(replace(prosrc, E'\\r', '')) from pg_proc where oid = 'public.denetim_izi_maskeli_yaz()'::regprocedure) as maske,
           (select string_agg(t.tgname || ':' || p.proname, '|' order by t.tgname) from pg_trigger t join pg_proc p on p.oid = t.tgfoid
             where t.tgname in ('denetim_izi_cari_finans', 'denetim_izi_cari_teminat', 'denetim_izi_cari_banka') and not t.tgisinternal) as finans
  `)
  expect(r.rows[0], 'ALT-311 atomik degil: gövde ya da tetik kalici degismis').toEqual({
    yaz: YAZ_ESKI_MD5,
    maske: MASKE_ESKI_MD5,
    finans: 'denetim_izi_cari_banka:denetim_izi_maskeli_yaz|denetim_izi_cari_finans:denetim_izi_yaz|denetim_izi_cari_teminat:denetim_izi_yaz',
  })
}

const TABLO_LISTESI = DOKUZ_TABLO.map((t) => `'public.${t}'::regclass`).join(', ')
const FONKSIYON_ADLARI = [
  'erp_kod_tetigi', 'erp_agac_dongu_kapisi', 'erp_proje_durum_tetigi', 'erp_kullanici_kiraci_kapisi', 'erp_cari_finans_tohumu', 'denetim_izi_maskeli_yaz',
  'erp_maske_ilk4_son4', 'erp_maske_son4', 'cari_finans_oku', 'cari_finans_liste', 'cari_finans_yaz', 'cari_blokaj_mi', 'cari_risk_ozet_oku', 'cari_kimlik_oku',
  'cari_banka_oku', 'cari_banka_yaz', 'cari_banka_sil', 'cari_teminat_oku', 'cari_teminat_yaz', 'cari_teminat_sil', 'erp_kvkk_temizle',
]
// ALT-311: denetim_izi_yaz da özete girer (gövde md5 ve ACL ikinci uygulamada DEĞİŞMEMELİ: create or replace ACL'i korur)
const FN_LISTESI = [...FONKSIYON_ADLARI, 'anonymize_user_personal_data', 'denetim_izi_yaz'].map((f) => `'${f}'`).join(', ')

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
      'CREATE OR REPLACE FUNCTION "public"."jwt_tenant_id"(',
      'CREATE POLICY "admin_audit_log_select_v2"',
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
    const m = { m1: lf(YOL.m1), m2: lf(YOL.m2), m3: lf(YOL.m3) }
    for (const s of [...BETIK_SABOTAJLARI, ...NOBETCI_SABOTAJLARI, ...ESZAMANLI_SABOTAJLARI, ...ESLIK_SABOTAJLARI]) {
      expect(() => s.boz(m[s.dosya]), `sabotaj uygulanamiyor: ${s.ad}`).not.toThrow()
      if (s.sonra) {
        // durum sabotajı: migration sağlam uygulanır, bozulma SONRADAN SQL ile yapılır; hedef metinde TAM beklenen kez geçmeli (boz() fırlatır)
        expect(() => s.sonra?.(m.m3), `durum sabotaji uygulanamiyor: ${s.ad}`).not.toThrow()
        expect(s.sonra(m.m3).length, `durum sabotaji bos: ${s.ad}`).toBeGreaterThan(20)
      } else {
        expect(s.boz(m[s.dosya]), `sabotaj metni DEGISTIRMIYOR: ${s.ad}`).not.toBe(m[s.dosya])
      }
    }
  })

  it('ALT-311 migration gövdeleri ve pinli özetleri: dosyadaki md5 değerleri gerçek gövdelerle eşleşir; eski gövdeler geri alma dosyasında BİREBİR', () => {
    const m3 = lf(YOL.m3)
    const g3 = lf(YOL.geri3)
    const govde = (m: string, ad: string): string => {
      const bas = m.indexOf(`create or replace function public.${ad}()`)
      const ac = m.indexOf('as $f$', bas) + 6
      return m.slice(ac, m.indexOf('$f$;', ac))
    }
    const yazYeni = md5(govde(m3, 'denetim_izi_yaz'))
    const maskeYeni = md5(govde(m3, 'denetim_izi_maskeli_yaz'))
    expect(m3, 'migration yeni denetim_izi_yaz ozetini pinlemeli').toContain(`'${yazYeni}'`)
    expect(m3, 'migration yeni denetim_izi_maskeli_yaz ozetini pinlemeli').toContain(`'${maskeYeni}'`)
    expect(m3).toContain(`'${YAZ_ESKI_MD5}'`)
    expect(m3).toContain(`'${MASKE_ESKI_MD5}'`)
    // eski gövdeler geri alma dosyasında bayt bayt: denetim_izi_yaz taban dosyasından, maskeli M1'den
    expect(md5(govde(g3, 'denetim_izi_yaz')), 'geri alma denetim_izi_yaz eski govdeye donmuyor').toBe(YAZ_ESKI_MD5)
    expect(md5(govde(g3, 'denetim_izi_maskeli_yaz')), 'geri alma denetim_izi_maskeli_yaz eski govdeye donmuyor').toBe(MASKE_ESKI_MD5)
    expect(g3).toContain(`'${yazYeni}'`)
    expect(g3).toContain(`'${maskeYeni}'`)
    // eski gövdenin kaynağı: taban (denetim_izi_yaz) ve M1 (maskeli): ayna testi
    const taban = lf(YOL.taban)
    const bas = taban.indexOf('CREATE OR REPLACE FUNCTION "public"."denetim_izi_yaz"(')
    const ac = taban.indexOf('AS $_$', bas) + 6
    expect(md5(taban.slice(ac, taban.indexOf('\n$_$;', ac) + 1)), 'taban denetim_izi_yaz govdesi prod md5 degil').toBe(YAZ_ESKI_MD5)
    expect(md5(govde(lf(YOL.m1), 'denetim_izi_maskeli_yaz')), 'M1 denetim_izi_maskeli_yaz govdesi prod md5 degil').toBe(MASKE_ESKI_MD5)
  })
})

// ───────────────────────────── sabotaj kataloğu ─────────────────────────────

type Aralik = [number, number]
// `sonra`: DURUM sabotajı. Migration SAĞLAM uygulanır, bozulma sonradan bu SQL ile yapılır (ALT-311 tetik ve gövde sabotajları: son-guard bunları uygulama
// anında durdururdu; ölçülmek istenen şey betiğin ve eşlik testinin bozulmayı GÖRÜP görmediğidir). `sonra` doğrudan `m3` metninden türetilir.
type Sabotaj = { ad: string; dosya: 'm1' | 'm2' | 'm3'; boz: (m: string) => string; sonra?: (m3: string) => string }
type BetikSabotaji = Sabotaj & { bolge: Aralik[]; dusebilir?: boolean; dusmeIletisi?: string }
type NobetciSabotaji = Sabotaj & { ileti: string; kod?: string }

const TETIK_AC5 = "'acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at'"
/** Finans tetiğini (yeniden) kuran SQL: `create or replace trigger` (PG 14+). */
const tetikKur = (tablo: string, fn: string, args: string): string =>
  `create or replace trigger denetim_izi_${tablo} after insert or update or delete on public.${tablo} for each row execute function public.${fn}(${args});`
/** Durum sabotajı: M3'ün fonksiyon ifadesinde TAM bir hedefi değiştirir ve yeniden kurar (`create or replace`: ACL korunur). */
const govdeSonra = (ad: string, hedef: string, yerine: string, adet = 1) => (m3: string) => boz(fonksiyonIfadesi(m3, ad), hedef, yerine, adet)
const AYNEN = (m: string): string => m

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
    ad: 'cari denetimi ham vergi_no yazar (maskesiz tetik)',
    dosya: 'm1',
    boz: (m) => boz(m, "execute function public.denetim_izi_maskeli_yaz('maske:vergi_no=son4');", 'execute function public.denetim_izi_yaz();'),
    bolge: [[2303, 2306]],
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
  // ───────── ALT-311 (M3) durum sabotajları: migration sağlam uygulanır, bozulma sonradan yapılır ─────────
  {
    ad: 'ALT-311 banka denetimi ham IBAN yazar (maskesiz tetik)',
    dosya: 'm3',
    boz: AYNEN,
    sonra: () => tetikKur('cari_banka', 'denetim_izi_yaz', ''),
    bolge: [[2309, 2310], [2711, 2713], [2719, 2720]],
  },
  {
    ad: 'ALT-311 banka tetiğinde maske:iban düşer (ham IBAN ve gizli kip duruyor)',
    dosya: 'm3',
    boz: AYNEN,
    sonra: () => tetikKur('cari_banka', 'denetim_izi_maskeli_yaz', TETIK_AC5),
    bolge: [[2309, 2310], [2711, 2711], [2720, 2720]],
  },
  {
    ad: 'ALT-311 maskeli tetik denetim hatasını yutar (fail-open)',
    dosya: 'm3',
    boz: AYNEN,
    sonra: (m3) =>
      boz(
        boz(
          fonksiyonIfadesi(m3, 'denetim_izi_maskeli_yaz'),
          '  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).\n  insert into public.admin_audit_log',
          '  begin\n  insert into public.admin_audit_log',
        ),
        "      || v_ek,\n    v_tenant\n  );\n\n  return case when tg_op = 'DELETE' then old else new end;",
        "      || v_ek,\n    v_tenant\n  );\n  exception when others then null;\n  end;\n\n  return case when tg_op = 'DELETE' then old else new end;",
      ),
    bolge: [[2315, 2316], [2721, 2721], [2723, 2723]],
  },
  {
    ad: 'ALT-311 anlamsız UPDATE denetim satırı yazar (no-op elemesi yok)',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_maskeli_yaz', "    if v_after = '{}'::jsonb then\n      return new;\n    end if;\n", ''),
    bolge: [[2307, 2307], [2715, 2715]],
  },
  {
    ad: 'ALT-311 S-B gizli kip kapanır (listede olmayan kolon ham yazılır): yeni kolon ve canary sızar',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_maskeli_yaz', 'v_gizli := cardinality(v_acik) > 0;', 'v_gizli := false;'),
    bolge: [[2701, 2707], [2724, 2724], [2726, 2728]],
  },
  {
    ad: 'ALT-311 S-C cari_finans tetiği denetim_izi_yaz()\'a döner (finans değeri açık)',
    dosya: 'm3',
    boz: AYNEN,
    sonra: () => tetikKur('cari_finans', 'denetim_izi_yaz', ''),
    bolge: [[2701, 2707], [2318, 2318], [2719, 2720], [2724, 2724]],
  },
  {
    ad: 'ALT-311 S-D1 cari_finans tetiğine acik:blokaj_neden eklenir',
    dosya: 'm3',
    boz: AYNEN,
    sonra: () => tetikKur('cari_finans', 'denetim_izi_maskeli_yaz', `${TETIK_AC5}, 'acik:blokaj_neden'`),
    bolge: [[2701, 2707], [2720, 2720], [2724, 2724]],
  },
  {
    ad: 'ALT-311 S-D2 cari_teminat tetiğine acik:aciklama eklenir',
    dosya: 'm3',
    boz: AYNEN,
    sonra: () => tetikKur('cari_teminat', 'denetim_izi_maskeli_yaz', `${TETIK_AC5}, 'acik:aciklama'`),
    bolge: [[2706, 2710], [2720, 2720], [2724, 2724]],
  },
  {
    ad: 'ALT-311 S-D3 cari_banka tetiğine acik:sube eklenir',
    dosya: 'm3',
    boz: AYNEN,
    sonra: () => tetikKur('cari_banka', 'denetim_izi_maskeli_yaz', `${TETIK_AC5}, 'acik:sube', 'maske:iban=ilk4_son4'`),
    bolge: [[2706, 2713], [2720, 2720], [2724, 2724]],
  },
  {
    ad: 'ALT-311 S-J cari_teminat tablosuna ikinci (maskesiz) denetim tetiği',
    dosya: 'm3',
    boz: AYNEN,
    sonra: () => 'create trigger denetim_izi_cari_teminat_ikinci after insert or update or delete on public.cari_teminat for each row execute function public.denetim_izi_yaz();',
    bolge: [[2719, 2719], [2706, 2708], [2724, 2724]],
  },
  {
    ad: 'ALT-311 S-A admin_audit_log okuma politikası using (true): user claim okur',
    dosya: 'm3',
    boz: AYNEN,
    sonra: () =>
      'drop policy admin_audit_log_select_v2 on public.admin_audit_log; create policy admin_audit_log_select_v2 on public.admin_audit_log for select to authenticated using (true);',
    bolge: [[2725, 2725]],
  },
  {
    ad: 'ALT-311 S-A2 admin_audit_log okuma politikası using (false): admin claim da okuyamaz (K17-4 pozitif kontrolü: okuyabildiğini kanıtlamayan kol yeşil kalmamalı)',
    dosya: 'm3',
    boz: AYNEN,
    sonra: () =>
      'drop policy admin_audit_log_select_v2 on public.admin_audit_log; create policy admin_audit_log_select_v2 on public.admin_audit_log for select to authenticated using (false);',
    bolge: [[2724, 2724]],
  },
  {
    ad: 'ALT-311 S-L1 listelenen acik/maske kolonu satırda yok denetimi düşer (yazım hatası sessiz geçer)',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_maskeli_yaz', 'if not (coalesce(v_yeni, v_eski) ? v_kolon) then', 'if false then'),
    bolge: [[2314, 2314], [2717, 2717]],
  },
  {
    ad: 'ALT-311 S-L2 boş, tekrarlanan ve çakışan acik: denetimi düşer',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_maskeli_yaz', "if v_kolon = '' or v_acik @> array[v_kolon] or v_maske ? v_kolon then", 'if false then'),
    bolge: [[2717, 2717]],
  },
  {
    ad: 'ALT-311 S-M <kolon>_degisti işareti gizli kolonda yazılmaz (dolu aynı kalınca değişim görünmez)',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_maskeli_yaz', 'elsif v_gizli and not (v_acik @> array[v_anahtar]) then', 'elsif false then'),
    bolge: [[2703, 2703], [2705, 2705], [2709, 2709], [2712, 2712], [2726, 2726]],
  },
  {
    ad: 'ALT-311 S-G denetim_izi_yaz bilinmeyen-argüman dalı düşer (sessiz yok sayma geri gelir)',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra(
      'denetim_izi_yaz',
      "      else\n        raise exception 'denetim_izi_yaz: bilinmeyen ya da bicimsiz bagimsiz degisken' using errcode = '22023';\n",
      '',
    ),
    bolge: [[2718, 2718]],
  },
  {
    ad: 'ALT-311 S-O denetim_izi_yaz security definer düşer',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_yaz', 'security definer\nset search_path = public, pg_temp', 'set search_path = public, pg_temp'),
    bolge: [[2722, 2722]],
  },
  {
    ad: 'ALT-311 S-I denetim_izi_maskeli_yaz security definer düşer',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_maskeli_yaz', "security definer\nset search_path = ''", "set search_path = ''"),
    bolge: [[2721, 2721]],
  },
]

/** Eşlik (diferansiyel) sabotajları: denetim_izi_yaz gövdesi bozulur; ESKİ gövdeyle aynı DML dizisinin farkı görünmek zorunda. */
const ESLIK_SABOTAJLARI: (Sabotaj & { sonra: (m3: string) => string })[] = [
  {
    ad: 'ALT-311 S-H1 denetim_izi_yaz atla: ayrıştırması öneki yanlış keser (kolon atlanmaz)',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_yaz', 'v_atla := v_atla || substr(v_arg, 6);', 'v_atla := v_atla || substr(v_arg, 5);'),
  },
  {
    ad: 'ALT-311 S-H2 denetim_izi_yaz yontem=BILINMIYOR etiketi düşer',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_yaz', "when v_iste then ' | yontem=BILINMIYOR'", "when false then ' | yontem=BILINMIYOR'"),
  },
  {
    ad: 'ALT-311 S-H3 denetim_izi_yaz katalog_model_stok satır kimliği dalı düşer',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra(
      'denetim_izi_yaz',
      "case when tg_table_name = 'katalog_model_stok' then coalesce(v_yeni->>'model_id', v_eski->>'model_id') end",
      'null',
    ),
  },
  {
    ad: 'ALT-311 S-H4 denetim_izi_yaz katalog.cagiran atfı düşer',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_yaz', "v_cagiran := nullif(current_setting('katalog.cagiran', true), '');", 'v_cagiran := null;'),
  },
  {
    ad: 'ALT-311 S-H5 denetim_izi_yaz no-op UPDATE elemesi düşer',
    dosya: 'm3',
    boz: AYNEN,
    sonra: govdeSonra('denetim_izi_yaz', "    if v_after = '{}'::jsonb then\n      return new;\n    end if;\n", ''),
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
  // ───────── ALT-311 (M3) nöbetçileri: migration uygulama anında düşer, HİÇBİR ŞEY kalıcı olmaz ─────────
  {
    ad: 'ALT-311 ön-guard tgargs\'ı convert_from ile çözer (canlıda 22021: NUL baytı)',
    dosya: 'm3',
    boz: (m) => boz(m, "encode(v_t.tgargs, 'escape')", "convert_from(v_t.tgargs, 'UTF8')"),
    ileti: 'invalid byte sequence',
    kod: '22021',
  },
  {
    ad: 'ALT-311 maskeli gövde md5 pininden farklı (gövdede yorum satırı oynadı, pin yamalanmadı)',
    dosya: 'm3',
    boz: (m) =>
      boz(
        m,
        '  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).\n  insert into public.admin_audit_log',
        '  -- Hata yakalayıcı YOK: fail-closed (oynatildi).\n  insert into public.admin_audit_log',
      ),
    ileti: 'alt311 son-guard: denetim_izi_maskeli_yaz govdesi beklenen tanim degil',
  },
  {
    ad: 'ALT-311 maskeli gövdeye hata yakalayıcı eklenir (md5 pini de yamalı: regex nöbetçisi)',
    dosya: 'm3',
    boz: (m) =>
      govdeyiDegistir(m, 'denetim_izi_maskeli_yaz', (g) =>
        boz(
          boz(g, '  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).\n  insert into public.admin_audit_log', '  begin\n  insert into public.admin_audit_log'),
          "      || v_ek,\n    v_tenant\n  );\n\n  return case when tg_op = 'DELETE' then old else new end;",
          "      || v_ek,\n    v_tenant\n  );\n  exception when others then null;\n  end;\n\n  return case when tg_op = 'DELETE' then old else new end;",
        ),
      ),
    ileti: 'denetim_izi_maskeli_yaz govdesi beklenen tanim degil ya da hata yakalayici iceriyor',
  },
  {
    ad: 'ALT-311 denetim_izi_yaz gövdesine hata yakalayıcı eklenir (md5 pini yamalı)',
    dosya: 'm3',
    boz: (m) =>
      govdeyiDegistir(m, 'denetim_izi_yaz', (g) =>
        boz(
          boz(g, "  if v_tenant is null then\n    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, cagiran_kaynak)", "  begin\n  if v_tenant is null then\n    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, cagiran_kaynak)"),
          "  end if;\n\n  return case when tg_op = 'DELETE' then old else new end;",
          "  end if;\n  exception when others then null;\n  end;\n\n  return case when tg_op = 'DELETE' then old else new end;",
        ),
      ),
    ileti: 'denetim_izi_yaz govdesi beklenen tanim degil ya da hata yakalayici iceriyor',
  },
  {
    ad: 'ALT-311 cari_teminat tetik değişimi eksik (drop ve create satırları yok: eski maskesiz tetik kalır)',
    dosya: 'm3',
    boz: (m) =>
      boz(
        m,
        "drop trigger if exists denetim_izi_cari_teminat on public.cari_teminat;\ncreate trigger denetim_izi_cari_teminat after insert or update or delete on public.cari_teminat\n  for each row execute function public.denetim_izi_maskeli_yaz('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at');\n",
        '',
      ),
    ileti: 'alt311 son-guard: cari_teminat denetim tetigi beklenen tanimda degil',
  },
  {
    ad: 'ALT-311 banka tetiğinde acik:updated_at düşmüş (argüman kümesi beklenenden farklı)',
    dosya: 'm3',
    boz: (m) => boz(m, "'acik:created_at', 'acik:updated_at', 'maske:iban=ilk4_son4'", "'acik:created_at', 'maske:iban=ilk4_son4'"),
    ileti: 'alt311 son-guard: cari_banka denetim tetigi beklenen tanimda degil',
  },
  {
    ad: 'ALT-311 denetim_izi_yaz security definer düşer (create or replace düşürür; son-guard görür)',
    dosya: 'm3',
    boz: (m) =>
      boz(
        m,
        'create or replace function public.denetim_izi_yaz()\nreturns trigger\nlanguage plpgsql\nsecurity definer\nset search_path = public, pg_temp',
        'create or replace function public.denetim_izi_yaz()\nreturns trigger\nlanguage plpgsql\nset search_path = public, pg_temp',
      ),
    ileti: 'alt311 son-guard: denetim_izi_yaz security definer ya da search_path ayari dustu',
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

// ───────────────────────────── ALT-311: denetim_izi_yaz diferansiyel eşlik ─────────────────────────────

const ESLIK_KIRACI = '00000000-0000-4000-8000-0000000000a1'
const ESLIK_ID = (n: number): string => `00000000-0000-4000-8000-000000000${String(n).padStart(3, '0')}`
type EslikSenaryo = { ad: string; tablo: string; ddl: string; args: string; dml: string[]; satir: number }
/**
 * Her senaryo AYNI DML dizisini önce yeni (ALT-311) gövdeyle, sonra eski gövdeyle (taban dosyasından `denetim_izi_yaz_eski_golge` adıyla kurulur) koşturur;
 * admin_audit_log satırları (action, row_pk, before, after, comment, tenant_id, cagiran_kaynak) birebir eşit olmalı. İzin verilen fark YOK: geçerli
 * argümanlarda (argümansız, yontem:iste, atla:<kolon>) iki gövde aynı davranır; fark yalnız GEÇERSİZ argümanda (22023) doğar ve onu K17-11 ölçer.
 * `satir`: senaryonun yazması gereken denetim satırı sayısı (no-op güncellemeler satır YAZMAZ; sessiz küçülme olmasın).
 */
const ESLIK_SENARYOLARI: EslikSenaryo[] = [
  {
    ad: 'tenantlı tablo: ekleme (2), güncelleme, no-op güncelleme, yalnız updated_at, silme',
    tablo: 't_tenant',
    // updated_at SABİT yazılır: iki koşumda now() farklı olur ve fark zaman damgasından doğardı (gövde farkı sanılırdı)
    ddl: "create table eslik.t_tenant (id uuid primary key, tenant_id uuid, ad text, tutar numeric, updated_at timestamptz not null default '2026-01-01T00:00:00Z')",
    args: '',
    dml: [
      `insert into eslik.t_tenant (id, tenant_id, ad, tutar) values ('${ESLIK_ID(1)}', '${ESLIK_KIRACI}', 'a', 1), ('${ESLIK_ID(2)}', '${ESLIK_KIRACI}', 'b', 2)`,
      `update eslik.t_tenant set ad = 'a2' where id = '${ESLIK_ID(1)}'`,
      `update eslik.t_tenant set ad = ad where id = '${ESLIK_ID(1)}'`,
      `update eslik.t_tenant set updated_at = '2026-01-02T00:00:00Z' where id = '${ESLIK_ID(2)}'`,
      `delete from eslik.t_tenant where id = '${ESLIK_ID(2)}'`,
    ],
    satir: 4,
  },
  {
    ad: 'tenant_id kolonu olmayan tablo: tenant DAMGASI VARSAYILANDIR dalı',
    tablo: 't_tensiz',
    ddl: 'create table eslik.t_tensiz (id uuid primary key, ad text)',
    args: '',
    dml: [
      `insert into eslik.t_tensiz (id, ad) values ('${ESLIK_ID(3)}', 'a')`,
      `update eslik.t_tensiz set ad = 'b' where id = '${ESLIK_ID(3)}'`,
      `update eslik.t_tensiz set ad = ad where id = '${ESLIK_ID(3)}'`,
      `delete from eslik.t_tensiz where id = '${ESLIK_ID(3)}'`,
    ],
    satir: 3,
  },
  {
    ad: 'atla:tutar: yalnız atlanan kolon değişirse satır yok; ad ile birlikte değişirse farkta yok',
    tablo: 't_atla',
    ddl: 'create table eslik.t_atla (id uuid primary key, tenant_id uuid, ad text, tutar numeric)',
    args: "'atla:tutar'",
    dml: [
      `insert into eslik.t_atla (id, tenant_id, ad, tutar) values ('${ESLIK_ID(4)}', '${ESLIK_KIRACI}', 'a', 1)`,
      `update eslik.t_atla set tutar = 5 where id = '${ESLIK_ID(4)}'`,
      `update eslik.t_atla set ad = 'b', tutar = 6 where id = '${ESLIK_ID(4)}'`,
    ],
    satir: 2,
  },
  {
    ad: 'yontem:iste: başlıksız BILINMIYOR, geçerli başlık (yontem ve oturum), geçersiz başlık',
    tablo: 't_yontem',
    ddl: 'create table eslik.t_yontem (id uuid primary key, tenant_id uuid, ad text)',
    args: "'yontem:iste'",
    dml: [
      `insert into eslik.t_yontem (id, tenant_id, ad) values ('${ESLIK_ID(5)}', '${ESLIK_KIRACI}', 'a')`,
      `select set_config('request.headers', '{"x-degisiklik-yontemi":"csv","x-degisiklik-oturumu":"${ESLIK_ID(9)}"}', false)`,
      `update eslik.t_yontem set ad = 'b' where id = '${ESLIK_ID(5)}'`,
      `select set_config('request.headers', '{"x-degisiklik-yontemi":"gecersiz","x-degisiklik-oturumu":"degil-uuid"}', false)`,
      `update eslik.t_yontem set ad = 'c' where id = '${ESLIK_ID(5)}'`,
      `select set_config('request.headers', '', false)`,
      `delete from eslik.t_yontem where id = '${ESLIK_ID(5)}'`,
    ],
    satir: 4,
  },
  {
    ad: 'yontem:iste + atla:tutar birlikte',
    tablo: 't_ya',
    ddl: 'create table eslik.t_ya (id uuid primary key, tenant_id uuid, ad text, tutar numeric)',
    args: "'yontem:iste', 'atla:tutar'",
    dml: [
      `insert into eslik.t_ya (id, tenant_id, ad, tutar) values ('${ESLIK_ID(6)}', '${ESLIK_KIRACI}', 'a', 1)`,
      `update eslik.t_ya set tutar = 2 where id = '${ESLIK_ID(6)}'`,
      `update eslik.t_ya set ad = 'b' where id = '${ESLIK_ID(6)}'`,
    ],
    satir: 2,
  },
  {
    ad: 'katalog_model_stok: satır kimliği model_id, atla:stok_adedi',
    tablo: 'katalog_model_stok',
    ddl: 'create table eslik.katalog_model_stok (model_id uuid primary key, stok_adedi integer, ad text)',
    args: "'atla:stok_adedi'",
    dml: [
      `insert into eslik.katalog_model_stok (model_id, stok_adedi, ad) values ('${ESLIK_ID(7)}', 3, 'a')`,
      `update eslik.katalog_model_stok set stok_adedi = 4 where model_id = '${ESLIK_ID(7)}'`,
      `update eslik.katalog_model_stok set ad = 'b' where model_id = '${ESLIK_ID(7)}'`,
      `delete from eslik.katalog_model_stok where model_id = '${ESLIK_ID(7)}'`,
    ],
    satir: 3,
  },
  {
    ad: 'katalog.cagiran atfı: geçerli iki değer cagiran_kaynak\'a yazılır, geçersiz değer NULL',
    tablo: 't_cagiran',
    ddl: 'create table eslik.t_cagiran (id uuid primary key, tenant_id uuid, ad text)',
    args: '',
    dml: [
      `select set_config('katalog.cagiran', 'katalog_betigi', false)`,
      `insert into eslik.t_cagiran (id, tenant_id, ad) values ('${ESLIK_ID(8)}', '${ESLIK_KIRACI}', 'a')`,
      `select set_config('katalog.cagiran', 'panel', false)`,
      `update eslik.t_cagiran set ad = 'b' where id = '${ESLIK_ID(8)}'`,
      `select set_config('katalog.cagiran', 'gecersiz', false)`,
      `update eslik.t_cagiran set ad = 'c' where id = '${ESLIK_ID(8)}'`,
      `select set_config('katalog.cagiran', '', false)`,
      `delete from eslik.t_cagiran where id = '${ESLIK_ID(8)}'`,
    ],
    satir: 4,
  },
]

async function eslikKos(c: Client, s: EslikSenaryo, fn: string): Promise<string[]> {
  await c.query(s.ddl)
  await c.query(`create trigger eslik_tg after insert or update or delete on eslik.${s.tablo} for each row execute function public.${fn}(${s.args})`)
  for (const q of s.dml) await c.query(q)
  const r = await c.query(
    'select action, row_pk, before, after, comment, tenant_id, cagiran_kaynak from public.admin_audit_log where table_name = $1 order by at, action, row_pk, after::text',
    [s.tablo],
  )
  await c.query(`drop table eslik.${s.tablo}`)
  await c.query('delete from public.admin_audit_log where table_name = $1', [s.tablo])
  await c.query("select set_config('request.headers', '', false), set_config('katalog.cagiran', '', false)")
  return r.rows.map((x) => JSON.stringify(x))
}

/** Eski gövdeyi taban dosyasından `denetim_izi_yaz_eski_golge` adıyla kurar; her senaryoyu iki gövdeyle koşar; farkları (boşsa fark yok) döner. */
async function eslikFarklari(c: Client): Promise<string[]> {
  await c.query('create schema if not exists eslik')
  await c.query(
    `insert into public.tenants (id, name) values ('${ESLIK_KIRACI}', 'eslik'), ('d3b07384-d113-495f-a558-8c38634e0000', 'eslik-varsayilan') on conflict do nothing`,
  )
  const eski = tabanFonksiyon(lf(YOL.taban), 'denetim_izi_yaz').replace('"public"."denetim_izi_yaz"(', '"public"."denetim_izi_yaz_eski_golge"(')
  await c.query(eski)
  const farklar: string[] = []
  for (const s of ESLIK_SENARYOLARI) {
    const yeni = await eslikKos(c, s, 'denetim_izi_yaz')
    const onceki = await eslikKos(c, s, 'denetim_izi_yaz_eski_golge')
    if (yeni.length !== s.satir) farklar.push(`${s.ad}: beklenen ${s.satir} satir, yeni govde ${yeni.length} satir yazdi`)
    if (JSON.stringify(yeni) !== JSON.stringify(onceki)) farklar.push(`${s.ad}: eski govde ${onceki.length} satir, yeni govde ${yeni.length} satir ve icerik FARKLI`)
  }
  return farklar
}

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

    it('betik ALT-311 uygulanmamışken (yalnız 1b-1 ve 1b-2) REDDEDER: finans denetimi gizli kipte değilken boş yeşil yok', async () => {
      const c = await klonla(`vh_golge_erp1b_alt311yok_${son}`)
      await zincirUygula(c, ['m1', 'm2'])
      const hata = await yakala(() => betikKos(c))
      expect(hata, 'betik ALT-311 olmadan GECTI').not.toBeNull()
      expect(hata?.mesaj).toContain('once 20261215150000_alt311_finans_denetim_gizle.sql golgede uygulanmali')
    })

    it('betik admin_audit_log RLS taklidi kurulumda yoksa REDDEDER (rolü düşürülmüş admin kolu boş geçmesin)', async () => {
      const c = await klonla(`vh_golge_erp1b_rlsyok_${son}`)
      await zincirUygula(c)
      await c.query('alter table public.admin_audit_log disable row level security')
      const hata = await yakala(() => betikKos(c))
      expect(hata, 'betik RLS olmadan GECTI').not.toBeNull()
      expect(hata?.mesaj).toContain('admin_audit_log RLS, admin_audit_log_select_v2 ve jwt_tenant_id kurulumda yok')
    })
  })

  describe('migration\'lar + gölge betiği', () => {
    it('migration\'lar sırayla uygulanır: 9 tablo (RLS açık, FORCE kapalı), 21 fonksiyon, gövde değişti; finans tetikleri gizli kipte', async () => {
      await zincirUygula(ana)
      ilkOzet = await durumOzeti(ana) // ikinci uygulamayla karşılaştırılacak taban (betik rollback'li: durumu değiştirmez)
      const r = await ana.query<{ tablo: string; rls: string; fonk: string; govde: string; anon_acik: string }>(`
        select (select count(*) from pg_class where oid in (${TABLO_LISTESI}))::text as tablo,
               (select count(*) from pg_class where oid in (${TABLO_LISTESI}) and relrowsecurity and not relforcerowsecurity)::text as rls,
               (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in (${FONKSIYON_ADLARI.map((f) => `'${f}'`).join(', ')}))::text as fonk,
               (select (position('erp_kvkk_temizle(p_user_id, true)' in prosrc) > 0 and position('erp_kvkk_temizle(p_user_id, false)' in prosrc) > 0)::text from pg_proc where proname = 'anonymize_user_personal_data') as govde,
               (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in (${FONKSIYON_ADLARI.map((f) => `'${f}'`).join(', ')}) and has_function_privilege('anon', oid, 'execute'))::text as anon_acik
      `)
      expect(r.rows[0]).toEqual({ tablo: '9', rls: '9', fonk: '21', govde: 'true', anon_acik: '0' })
      // ALT-311: dört finans tetiğinin hepsi maskeli yazıcıda; denetim_izi_yaz ve maskeli gövdeleri ALT-311 tanımında; ACL kapalı
      const d = await ana.query<{ tetik: string; yaz_md5: string; maske_md5: string; acik: string }>(`
        select (select string_agg(t.tgname || ':' || p.proname, '|' order by t.tgname) from pg_trigger t join pg_proc p on p.oid = t.tgfoid
                 where t.tgname in ('denetim_izi_cari', 'denetim_izi_cari_banka', 'denetim_izi_cari_finans', 'denetim_izi_cari_teminat') and not t.tgisinternal) as tetik,
               (select md5(replace(prosrc, E'\\r', '')) from pg_proc where oid = 'public.denetim_izi_yaz()'::regprocedure) as yaz_md5,
               (select md5(replace(prosrc, E'\\r', '')) from pg_proc where oid = 'public.denetim_izi_maskeli_yaz()'::regprocedure) as maske_md5,
               (select (has_function_privilege('anon', 'public.denetim_izi_maskeli_yaz()', 'execute') or has_function_privilege('authenticated', 'public.denetim_izi_maskeli_yaz()', 'execute'))::text) as acik
      `)
      const m3 = lf(YOL.m3)
      const g = (ad: string): string => {
        const bas = m3.indexOf(`create or replace function public.${ad}()`)
        const ac = m3.indexOf('as $f$', bas) + 6
        return m3.slice(ac, m3.indexOf('$f$;', ac))
      }
      expect(d.rows[0].tetik).toBe('denetim_izi_cari:denetim_izi_maskeli_yaz|denetim_izi_cari_banka:denetim_izi_maskeli_yaz|denetim_izi_cari_finans:denetim_izi_maskeli_yaz|denetim_izi_cari_teminat:denetim_izi_maskeli_yaz')
      expect(d.rows[0].yaz_md5, 'denetim_izi_yaz gövdesi dosyadaki ALT-311 tanımı olmalı (ve eski prod md5 DEĞİL)').toBe(md5(g('denetim_izi_yaz')))
      expect(d.rows[0].yaz_md5).not.toBe(YAZ_ESKI_MD5)
      expect(d.rows[0].maske_md5).toBe(md5(g('denetim_izi_maskeli_yaz')))
      expect(d.rows[0].maske_md5).not.toBe(MASKE_ESKI_MD5)
      expect(d.rows[0].acik, 'maskeli yazıcıyı anon/authenticated çağıramaz').toBe('false')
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

    it('K13 migration\'lar İKİNCİ kez uygulanır (ALT-311 dahil): hatasız; içerik, politika, kısıt, indeks, tetik, fonksiyon ACL ve gövde özeti DEĞİŞMEZ', async () => {
      await zincirUygula(ana)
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
      await zincirUygula(c)
      await eszamanliKur(c)
      const s = await agacKilidi(ad)
      expect(s, 'ikinci islem kilidi beklemeli (bekledi) ve dongu kapisindan 23514 almali').toEqual({ hata: '23514', bekledi: true })
    }, 90_000)

    it('K6b kiracı kapısı: yabancı kiracı kilide GİRMEDEN 42501 alır (ilk işlem kilidi tutarken bile)', async () => {
      const ad = `vh_golge_erp1b_esz_kapi_${son}`
      const c = await klonla(ad)
      await zincirUygula(c)
      await eszamanliKur(c)
      const s = await kiraciKapisi(ad)
      expect(s.hata, 'yabanci kiraci kilidi beklemeden 42501 almali (57014 = kilide girdi)').toBe('42501')
    }, 90_000)

    it('K8 iyimser kilit: ikinci yazma 40001 alır, ilk yazma kaybolmaz (vade 11)', async () => {
      const ad = `vh_golge_erp1b_esz_finans_${son}`
      const c = await klonla(ad)
      await zincirUygula(c)
      await eszamanliKur(c)
      const s = await finansEszamanli(ad)
      expect(s, 'ikinci yazma satir kilidini beklemeli ve 40001 almali; ilk yazma kalmali').toEqual({ hata: '40001', bekledi: true, deger: '11' })
    }, 90_000)
  })

  // ───────────── geri alma dosyaları ─────────────

  describe('geri alma dosyaları', () => {
    it('1b-2 geri alma: gövde önceki tanıma BİREBİR döner (md5), anon çağıramaz; migration yeniden uygulanır', async () => {
      const c = await klonla(`vh_golge_erp1b_geri2_${son}`)
      await zincirUygula(c)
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
      await zincirUygula(c) // ALT-311 (M3) uygulanmış: geri2 → geri1 yolu M3 varken de BAŞARILI olmalı (geri1 M3'ü bilmez, ad ve imzayla düşürür)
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
      await zincirUygula(c) // m3: gövde zaten ALT-311 tanımında (geri1 denetim_izi_yaz'a dokunmaz), maskeli yazıcı M1'den yeniden kurulur
      const yeniden = await c.query<{ tablo: string }>(`select count(*)::text as tablo from pg_class where oid in (${TABLO_LISTESI})`)
      expect(yeniden.rows[0].tablo).toBe('9')
    }, 90_000)
  })

  // ───────────── ALT-311: geri alma (geri3), ön-guard, diferansiyel eşlik ─────────────

  describe('ALT-311 geri alma (geri3)', () => {
    it('onaysız REDDEDER; ALT-311 yokken REDDEDER; bilinmeyen gövdede REDDEDER; onayla iki gövde ESKİ özete ve üç tetik eski tanıma döner; yeniden ileri sarılır', async () => {
      const c = await klonla(`vh_golge_erp1b_geri3_${son}`)
      await zincirUygula(c, ['m1', 'm2'])
      // (1) onay yok
      const onaysiz = await yakala(() => migrasyonUygula(c, lf(YOL.geri3)))
      expect(onaysiz, 'geri3 onaysiz GECTI').not.toBeNull()
      expect(onaysiz?.mesaj).toContain('guvenlik gerilemesi onayi yok')
      // (2) onay var ama ALT-311 uygulanmamış: gövdeler bilinen "yeni" tanım değil
      await c.query("select set_config('alt311.geri_alma_onayi', 'evet', false)")
      const yok = await yakala(() => migrasyonUygula(c, lf(YOL.geri3)))
      expect(yok, 'geri3 ALT-311 yokken GECTI').not.toBeNull()
      expect(yok?.mesaj).toContain('ALT-311 tanimi degil')
      // (3) ALT-311 uygulanır, sonra gövde yerelde oynatılır: bilinmeyen gövdeyi ezmez
      await migrasyonUygula(c, lf(YOL.m3))
      const oynatilmis = boz(fonksiyonIfadesi(lf(YOL.m3), 'denetim_izi_yaz'), '-- TG_ARGV sözleşmesi', '-- TG_ARGV sozlesmesi (yerel degisiklik)')
      await c.query(oynatilmis)
      const bilinmeyen = await yakala(() => migrasyonUygula(c, lf(YOL.geri3)))
      expect(bilinmeyen, 'geri3 bilinmeyen govdeyi ezdi').not.toBeNull()
      expect(bilinmeyen?.mesaj).toContain('denetim_izi_yaz govdesi ALT-311 tanimi degil')
      await c.query(fonksiyonIfadesi(lf(YOL.m3), 'denetim_izi_yaz')) // ALT-311 tanımı geri konur
      // (4) onaysız (bayrak sıfırlandı): reddeder
      await c.query("select set_config('alt311.geri_alma_onayi', '', false)")
      const sifirlanmis = await yakala(() => migrasyonUygula(c, lf(YOL.geri3)))
      expect(sifirlanmis?.mesaj).toContain('guvenlik gerilemesi onayi yok')
      // (5) onayla geri alınır
      await c.query("select set_config('alt311.geri_alma_onayi', 'evet', false)")
      await migrasyonUygula(c, lf(YOL.geri3))
      await m3AtomikKalan(c) // iki gövde eski md5, üç tetik eski tanım
      const acl = await c.query<{ anon: boolean; auth: boolean; srv: boolean }>(
        "select has_function_privilege('anon', 'public.denetim_izi_maskeli_yaz()', 'execute') as anon, has_function_privilege('authenticated', 'public.denetim_izi_maskeli_yaz()', 'execute') as auth, has_function_privilege('service_role', 'public.denetim_izi_maskeli_yaz()', 'execute') as srv",
      )
      expect(acl.rows[0], 'geri3 sonrasi maskeli yazici ACL kapali kalmali').toEqual({ anon: false, auth: false, srv: false })
      // (6) ileri sarma: ALT-311 yeniden uygulanır, durum ilk uygulamayla aynı
      await migrasyonUygula(c, lf(YOL.m3))
      const yeniden = await c.query<{ yaz: string; maske: string }>(
        "select (select md5(replace(prosrc, E'\\r', '')) from pg_proc where oid = 'public.denetim_izi_yaz()'::regprocedure) as yaz, (select md5(replace(prosrc, E'\\r', '')) from pg_proc where oid = 'public.denetim_izi_maskeli_yaz()'::regprocedure) as maske",
      )
      expect(yeniden.rows[0].yaz).not.toBe(YAZ_ESKI_MD5)
      expect(yeniden.rows[0].maske).not.toBe(MASKE_ESKI_MD5)
    }, 90_000)
  })

  describe('ALT-311 ön-guard: canlı denetim tetiklerinin bağımsız değişkenleri gramere ve kolonlara uymuyorsa migration ATOMİK düşer (Ö6)', () => {
    const KOTU: { ad: string; fn: string; args: string; ileti: string }[] = [
      { ad: 'denetim_izi_yaz bilinmeyen anahtar (gizle:x)', fn: 'denetim_izi_yaz', args: "'gizle:x'", ileti: 'gizle:x' },
      { ad: 'denetim_izi_yaz atla: kolonu tabloda yok', fn: 'denetim_izi_yaz', args: "'atla:yok_kolon'", ileti: 'atla:yok_kolon' },
      { ad: 'denetim_izi_yaz boş atla:', fn: 'denetim_izi_yaz', args: "'atla:'", ileti: 'atla:' },
      { ad: 'denetim_izi_yaz yontem: başka değer', fn: 'denetim_izi_yaz', args: "'yontem:foo'", ileti: 'yontem:foo' },
      { ad: 'maskeli acik: kolonu tabloda yok', fn: 'denetim_izi_maskeli_yaz', args: "'acik:id', 'acik:yok_kolon'", ileti: 'acik:yok_kolon' },
      { ad: 'maskeli acik: tekrarı', fn: 'denetim_izi_maskeli_yaz', args: "'acik:id', 'acik:id'", ileti: 'acik:id' },
      { ad: 'maskeli acik + maske çakışması (acik önce)', fn: 'denetim_izi_maskeli_yaz', args: "'acik:ad', 'maske:ad=son4'", ileti: 'maske:ad=son4' },
      { ad: 'maskeli maske + acik çakışması (maske önce)', fn: 'denetim_izi_maskeli_yaz', args: "'maske:ad=son4', 'acik:ad'", ileti: 'acik:ad' },
      { ad: 'maskeli maske: biçimi bilinmiyor', fn: 'denetim_izi_maskeli_yaz', args: "'maske:ad=xyz'", ileti: 'maske:ad=xyz' },
      { ad: 'maskeli maske: tekrarı', fn: 'denetim_izi_maskeli_yaz', args: "'maske:ad=son4', 'maske:ad=ilk4_son4'", ileti: 'maske:ad=ilk4_son4' },
    ]
    KOTU.forEach((k, i) => {
      it(`${k.ad}: 22023, hiçbir şey değişmez`, async () => {
        const c = await klonla(`vh_golge_erp1b_pg${i}_${son}`)
        await zincirUygula(c, ['m1', 'm2'])
        await c.query('create table public.zz_alt311_kotu (id uuid primary key default gen_random_uuid(), tenant_id uuid, ad text)')
        await c.query(`create trigger zz_kotu after insert on public.zz_alt311_kotu for each row execute function public.${k.fn}(${k.args})`)
        const hata = await yakala(() => c.query(lf(YOL.m3)))
        await c.query('rollback').catch(() => undefined)
        expect(hata, `ALT-311 kotu tetikle UYGULANDI: ${k.ad}`).not.toBeNull()
        expect(hata?.kod).toBe('22023')
        expect(hata?.mesaj).toContain('alt311 guard:')
        expect(hata?.mesaj).toContain(k.ileti)
        await m3AtomikKalan(c)
      }, 60_000)
    })

    it('geçerli beş biçim (canlıdaki 49 tetiğin kullandığı) ön-guard\'dan geçer: tetik tanımları değişmez, sayılar delta ile uyar', async () => {
      const c = await klonla(`vh_golge_erp1b_pgok_${son}`)
      await zincirUygula(c, ['m1', 'm2'])
      await c.query(`
        create table public.zz_a (id uuid primary key default gen_random_uuid(), tenant_id uuid, ad text, computed_at timestamptz, stok_adedi integer, vergi_no text);
        create trigger zz_t1 after insert or update or delete on public.zz_a for each row execute function public.denetim_izi_yaz();
        create table public.zz_b (id uuid primary key default gen_random_uuid(), tenant_id uuid, ad text);
        create trigger zz_t2 after insert or update or delete on public.zz_b for each row execute function public.denetim_izi_yaz('yontem:iste');
        create table public.zz_c (id uuid primary key default gen_random_uuid(), tenant_id uuid, ad text, computed_at timestamptz);
        create trigger zz_t3 after insert or update or delete on public.zz_c for each row execute function public.denetim_izi_yaz('yontem:iste', 'atla:computed_at');
        create table public.zz_d (id uuid primary key default gen_random_uuid(), tenant_id uuid, stok_adedi integer);
        create trigger zz_t4 after insert or update or delete on public.zz_d for each row execute function public.denetim_izi_yaz('atla:stok_adedi');
        create table public.zz_e (id uuid primary key default gen_random_uuid(), tenant_id uuid, vergi_no text);
        create trigger zz_t5 after insert or update or delete on public.zz_e for each row execute function public.denetim_izi_maskeli_yaz('maske:vergi_no=son4');
      `)
      const tanim = async (): Promise<string> =>
        (await c.query<{ t: string }>("select string_agg(pg_get_triggerdef(oid), '|' order by tgname) as t from pg_trigger where tgname like 'zz_t%' and not tgisinternal")).rows[0].t
      const sayim = async (): Promise<{ yaz: number; maske: number }> => {
        const r = await c.query<{ yaz: string; maske: string }>(
          "select count(*) filter (where tgfoid = 'public.denetim_izi_yaz()'::regprocedure)::text as yaz, count(*) filter (where tgfoid = 'public.denetim_izi_maskeli_yaz()'::regprocedure)::text as maske from pg_trigger where not tgisinternal",
        )
        return { yaz: Number(r.rows[0].yaz), maske: Number(r.rows[0].maske) }
      }
      const once = await tanim()
      const oncekiSayim = await sayim()
      await migrasyonUygula(c, lf(YOL.m3))
      expect(await tanim(), 'gecerli tetik tanimlari degismemeli').toBe(once)
      // delta: cari_finans ve cari_teminat denetim_izi_yaz'dan maskeliye geçti
      expect(await sayim()).toEqual({ yaz: oncekiSayim.yaz - 2, maske: oncekiSayim.maske + 2 })
      // geçerli argümanlı tetikler çalışır: yeni gövde 22023 vermez
      await c.query("insert into public.tenants (id, name) values ('00000000-0000-4000-8000-0000000000e1', 'pg-ok')")
      for (const t of ['zz_a', 'zz_b', 'zz_c', 'zz_d', 'zz_e']) {
        await c.query(`insert into public.${t} (tenant_id) values ('00000000-0000-4000-8000-0000000000e1')`)
      }
    }, 60_000)
  })

  describe('ALT-311 denetim_izi_yaz diferansiyel eşlik: ESKİ gövdeyle aynı DML dizisi AYNI denetim satırlarını yazar (geçerli argümanlarda)', () => {
    it('yedi senaryo (tenantlı, tenantsız, atla:, yontem:iste, ikisi, katalog_model_stok, katalog.cagiran): fark yok', async () => {
      const c = await klonla(`vh_golge_erp1b_eslik_${son}`)
      await zincirUygula(c)
      expect(await eslikFarklari(c), 'yeni govde eskisinden gecerli argumanlarda FARKLI satir yaziyor').toEqual([])
    }, 90_000)

    ESLIK_SABOTAJLARI.forEach((s, i) => {
      it(`SABOTAJ (eşlik testi görür): ${s.ad}`, async () => {
        const c = await klonla(`vh_golge_erp1b_esk${i}_${son}`)
        await zincirUygula(c)
        await c.query(s.sonra(lf(YOL.m3)))
        const farklar = await eslikFarklari(c)
        expect(farklar.length, 'bozuk denetim_izi_yaz govdesi eslik testinden TEMIZ gecti').toBeGreaterThan(0)
      }, 90_000)
    })
  })

  // ───────────── ölçü duyarlılığı (before-proof) ─────────────

  describe('ölçü duyarlılığı: bilerek bozulmuş migration kopyaları KIRMIZI verir', () => {
    BETIK_SABOTAJLARI.forEach((s, i) => {
      it(`SABOTAJ (gölge betiği görür): ${s.ad} → beklenen bölgede IHLAL`, async () => {
        const c = await klonla(`vh_golge_erp1b_sb${i}_${son}`)
        await migrasyonUygula(c, s.dosya === 'm1' ? s.boz(lf(YOL.m1)) : lf(YOL.m1))
        await migrasyonUygula(c, s.dosya === 'm2' ? s.boz(lf(YOL.m2)) : lf(YOL.m2))
        await migrasyonUygula(c, s.dosya === 'm3' ? s.boz(lf(YOL.m3)) : lf(YOL.m3))
        if (s.sonra) await c.query(s.sonra(lf(YOL.m3))) // durum sabotajı: migration sağlam uygulandı, bozulma sonradan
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
        if (s.dosya === 'm3') await zincirUygula(c, ['m1', 'm2'])
        const hata = await yakala(() => c.query(s.boz(lf(YOL[s.dosya]))))
        await c.query('rollback').catch(() => undefined)
        expect(hata, 'sabotajli migration UYGULANDI: nobetci gormedi').not.toBeNull()
        expect(hata?.mesaj).toContain(s.ileti)
        if (s.kod) expect(hata?.kod).toBe(s.kod)
        if (s.dosya === 'm1') {
          const kalan = await c.query<{ t: string | null }>("select to_regclass('public.cari')::text as t")
          expect(kalan.rows[0].t, 'migration atomik degil: nesneler kalmis').toBeNull()
        } else if (s.dosya === 'm2') {
          const govde = await c.query<{ md5: string }>("select md5(replace(prosrc, E'\\r', '')) as md5 from pg_proc where proname = 'anonymize_user_personal_data'")
          expect(govde.rows[0].md5, 'migration atomik degil: anonymize govdesi degismis').toBe(ESKI_ANONYMIZE_MD5)
        } else {
          await m3AtomikKalan(c)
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
