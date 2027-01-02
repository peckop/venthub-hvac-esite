// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-KULLANICI-RIZA-1 · ALT-399: Hesabım "İletişim izinleri" için `kullanici_riza` defteri ve `riza_ver` / `riza_geri_al` / `riza_durumum` işlevleri.
 *
 * Migration METNİNİ okur (davranış testi: `kullanici-riza-pg.test.ts`, gerçek Postgres). Korunan kararlar:
 *   - TABLO: istemci rollerine HİÇBİR yetki (REVOKE ALL, hiçbir GRANT), RLS AÇIK, politika YOK; yazım yolu yalnız üç DEFINER işlev; defter yalnız-ekleme
 *     (UPDATE/DELETE/TRUNCATE ne işlevde ne grant'te); tenant_id varsayılanı jwt_tenant_id(); user_id'de FK YOK (gerekçesi başlıkta);
 *   - İŞLEVLER: SECURITY DEFINER, `set search_path = pg_catalog, public`; anon ve PUBLIC KAPALI, yalnız authenticated AÇIK (açık `revoke` ve `grant`);
 *   - KİMLİK YALNIZ `auth.uid()`: kimlik/kullanıcı parametresi YOK; auth.uid() NULL ise YAZAN işlevler 42501 ile ret (riza_durumum boş küme döner); zaman parametresi YOK (sunucu `clock_timestamp()`, kilitten sonra);
 *   - TÜR tektir (sepet_hatirlatma); ödeme adımı aynı rızayı kaynak=odeme ile yazar (ekrana BAĞLANMADI); service_role tabloya YALNIZ OKUR (yazım yalnız DEFINER RPC);
 *   - YAZIM: danışma kilidi (çift tıklama/yarış tek satır), idempotent (zaten verilmişse/verilmemişse satır eklenmez); geri çekme geri çekilen rızanın kanıtını taşır;
 *   - OKUMA: riza_durumum çıktısı sabit ve dardır (metin_hash, tenant_id, user_id YOK); her okumada kimlik ve kiracı koşulu; `select *` yok;
 *   - KISITLAR: tür ve kaynak kapalı liste, olay (tam biri dolu), metin kanıtı, özet biçimi (64 onaltılık);
 *   - tip dosyası aynı değişiklikte güncel; geri alma dosyası işlevleri ve tabloyu kaldırır.
 * Sabotaj kolu: her denetim, korunan satırı bozulmuş bir kopyada KIRMIZI vermelidir (`sabote`).
 */

const KOK = path.resolve(__dirname, '../../..')
const AD = '20261224130000_kullanici_riza'
const MIG = fs.readFileSync(path.join(KOK, `supabase/migrations/${AD}.sql`), 'utf8')
const GERI = fs.readFileSync(path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`), 'utf8')

/** Yorum satırları atılmış, boşlukları teklenmiş çalıştırılabilir metin (küçük harf). */
function kod(s: string): string {
  return s
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => !/^\s*--/.test(l))
    .join('\n')
    .replace(/\s+/g, ' ')
    .toLowerCase()
}
const M = kod(MIG)

/** Bir işlevin başlığı ve gövdesi: `create or replace function public.<ad>(` ile kapanış `$f$;` arası. */
function islev(m: string, ad: string): string {
  return new RegExp(`create or replace function public\\.${ad}\\(([\\s\\S]*?)\\$f\\$;`).exec(m)?.[0] ?? ''
}
const govde = (m: string, ad: string): string => /\$f\$([\s\S]*?)\$f\$;/.exec(islev(m, ad))?.[1] ?? ''
const baslik = (m: string, ad: string): string => islev(m, ad).split(/as \$f\$/)[0] ?? ''

const ISLEVLER = ['riza_ver', 'riza_geri_al', 'riza_durumum'] as const
const IMZA: Record<(typeof ISLEVLER)[number], string> = {
  riza_ver: 'public.riza_ver(text, text, text, text)',
  riza_geri_al: 'public.riza_geri_al(text)',
  riza_durumum: 'public.riza_durumum()',
}
const kacis = (s: string): string => s.replace(/[.()]/g, '\\$&')
const kelime = (metin: string, ad: string): boolean => new RegExp(`(^|[^a-z0-9_])${ad}([^a-z0-9_]|$)`).test(metin)

/** İki yazan işlevin gövdesi (deftere insert yapan). */
const YAZANLAR = ['riza_ver', 'riza_geri_al'] as const

const KONTROLLER: Record<string, (m: string) => boolean> = {
  'tablo: kimlik sütunu bigint generated always as identity': (m) => /create table if not exists public\.kullanici_riza \( id bigint generated always as identity primary key,/.test(m),
  'tablo: tenant_id varsayılanı jwt_tenant_id() ve tenants FK': (m) => /tenant_id uuid not null default public\.jwt_tenant_id\(\) references public\.tenants \(id\)/.test(m),
  'tablo: user_id NOT NULL ve yabancı anahtarsız (gerekçesi başlıkta)': (m) => /user_id uuid not null,/.test(m) && !/references auth\.users|references public\.user_profiles/.test(m),
  'tablo: RLS AÇIK': (m) => /alter table public\.kullanici_riza enable row level security;/.test(m),
  'tablo: politika YOK (varsayılan ret)': (m) => !/(create|alter|drop) policy/.test(m),
  'tablo: istemci rollerinden TÜM yetki kaldırılır': (m) => /revoke all on table public\.kullanici_riza from public, anon, authenticated;/.test(m),
  'tablo: kimlik dizisi de kapatılır': (m) => /revoke all on sequence public\.kullanici_riza_id_seq from public, anon, authenticated;/.test(m),
  'tablo: HİÇBİR grant yok (select/insert/update/delete/truncate kimseye açılmaz)': (m) => !/\bgrant\b[^;]*\bon (table )?public\.kullanici_riza\b/.test(m) && !/\bgrant\b[^;]*\bon sequence public\.kullanici_riza_id_seq\b/.test(m),
  'kısıt: tür kapalı liste': (m) => /constraint kullanici_riza_tur_ck check \(tur = 'sepet_hatirlatma'\)/.test(m),
  'kısıt: kaynak kapalı liste': (m) => /constraint kullanici_riza_kaynak_ck check \(kaynak in \('hesap', 'odeme'\)\)/.test(m),
  'kısıt: olay (verildi_at ile geri_alindi_at tam biri dolu)': (m) => /constraint kullanici_riza_olay_ck check \(num_nonnulls\(verildi_at, geri_alindi_at\) = 1\)/.test(m),
  'kısıt: rıza veren satırda metin kanıtı zorunlu': (m) => /constraint kullanici_riza_metin_ck check \(verildi_at is null or \(metin_surumu is not null and metin_hash is not null\)\)/.test(m),
  'kısıt: özet 64 onaltılık küçük harf': (m) => /constraint kullanici_riza_hash_ck check \(metin_hash is null or metin_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/.test(m),
  'indeks: (user_id, tur, id desc)': (m) => /create index if not exists kullanici_riza_kullanici_tur_idx on public\.kullanici_riza \(user_id, tur, id desc\);/.test(m),
  'işlevler: ÜÇÜ de SECURITY DEFINER, search_path sabit (pg_catalog, public)': (m) =>
    ISLEVLER.every((f) => /security definer set search_path = pg_catalog, public$/.test(baslik(m, f).trim())),
  'işlevler: REVOKE PUBLIC ve anon (üçü de)': (m) => ISLEVLER.every((f) => new RegExp(`revoke all on function ${kacis(IMZA[f])} from public, anon;`).test(m)),
  'işlevler: GRANT yalnız authenticated (üçü de, başka rol YOK)': (m) =>
    ISLEVLER.every((f) => new RegExp(`grant execute on function ${kacis(IMZA[f])} to authenticated;`).test(m)) &&
    !/grant execute on function public\.riza_[a-z_]+\([^)]*\) to [^;]*(anon|public|service_role)/.test(m),
  'KİMLİK PARAMETRESİ YOK: imzalar sabit (tür, sürüm, özet, kaynak / tür / boş), kullanıcı ya da zaman alan parametre yok': (m) =>
    /function public\.riza_ver\(p_tur text, p_metin_surumu text, p_metin_hash text, p_kaynak text\) returns table/.test(m) &&
    /function public\.riza_geri_al\(p_tur text\) returns table/.test(m) &&
    /function public\.riza_durumum\(\) returns table/.test(m) &&
    !/p_(user|kullanici|uid|kimlik|zaman|tarih|tenant|kiraci)/.test(m),
  'kimlik auth.uid() (üçü de)': (m) => ISLEVLER.every((f) => /\(select auth\.uid\(\)\)/.test(islev(m, f))),
  'auth.uid() NULL ise 42501 ile ret (yazan iki işlev)': (m) => YAZANLAR.every((f) => /if v_uid is null then raise exception 'oturum yok' using errcode = '42501'; end if;/.test(govde(m, f))),
  'kiracı koşulu jwt_tenant_id() (üçü de)': (m) => ISLEVLER.every((f) => /jwt_tenant_id\(\)/.test(govde(m, f))),
  'tür doğrulaması işlev içinde (22023): riza_ver ve riza_geri_al yalnız sepet_hatirlatma': (m) =>
    /p_tur is distinct from 'sepet_hatirlatma' then raise exception 'gecersiz riza turu' using errcode = '22023'/.test(govde(m, 'riza_ver')) &&
    /p_tur <> 'sepet_hatirlatma' then raise exception 'gecersiz riza turu' using errcode = '22023'/.test(govde(m, 'riza_geri_al')),
  'ödeme adımı AYRI TÜR DEĞİL: tür yalnız sepet_hatirlatma (odeme_rizasi yok), riza_ver kaynak olarak hesap ve odeme kabul eder': (m) =>
    /p_tur is distinct from 'sepet_hatirlatma' then raise exception 'gecersiz riza turu' using errcode = '22023'/.test(govde(m, 'riza_ver')) &&
    /p_kaynak not in \('hesap', 'odeme'\) then raise exception 'gecersiz riza kaynagi' using errcode = '22023'/.test(govde(m, 'riza_ver')) &&
    /check \(kaynak in \('hesap', 'odeme'\)\)/.test(m) &&
    !/odeme_rizasi/.test(m),
  'riza_ver: kaynak, sürüm ve özet doğrulanır (22023)': (m) => {
    const g = govde(m, 'riza_ver')
    return (
      /p_kaynak is null or p_kaynak not in \('hesap', 'odeme'\)/.test(g) &&
      /char_length\(p_metin_surumu\) not between 1 and 60/.test(g) &&
      /p_metin_hash !~ '\^\[0-9a-f\]\{64\}\$'/.test(g)
    )
  },
  'zaman SUNUCUDA: yazılan zaman clock_timestamp() ve kilitten SONRA (iki işlev), istemci zamanı parametresi yok': (m) =>
    YAZANLAR.every((f) => govde(m, f).indexOf('pg_advisory_xact_lock') > -1 && govde(m, f).indexOf('pg_advisory_xact_lock') < govde(m, f).indexOf('clock_timestamp()')) &&
    /values \(v_kiraci, v_uid, p_tur, clock_timestamp\(\), p_metin_surumu, p_metin_hash, p_kaynak\)/.test(govde(m, 'riza_ver')) &&
    /v_uid, p_tur, clock_timestamp\(\), v_son\.metin_surumu/.test(govde(m, 'riza_geri_al')) &&
    !/\bnow\(\)/.test(govde(m, 'riza_ver') + govde(m, 'riza_geri_al')),
  'service_role tabloya YALNIZ OKUR: INSERT/UPDATE/DELETE/TRUNCATE kaldırılır, hiçbir grant verilmez; işlem-içi doğrulama bunu da denetler': (m) =>
    /revoke insert, update, delete, truncate on table public\.kullanici_riza from service_role;/.test(m) &&
    !/\bgrant\b[^;]*\bservice_role\b/.test(m.replace(/grant execute on function[^;]*;/g, '')) &&
    /has_table_privilege\('service_role', 'public\.kullanici_riza', 'insert, update, delete, truncate'\)/.test(m) &&
    /has_table_privilege\('service_role', 'public\.kullanici_riza', 'select'\)/.test(m),
  'yazım serileşir: danışma kilidi (iki işlev)': (m) => YAZANLAR.every((f) => /perform pg_advisory_xact_lock\(hashtextextended\(v_uid::text \|\| ':' \|\| p_tur, 0\)\);/.test(govde(m, f))),
  'idempotent ver: yalnız güncel durum "verildi" DEĞİLSE satır eklenir': (m) => /if v_verili is distinct from true then insert into public\.kullanici_riza/.test(govde(m, 'riza_ver')),
  'idempotent geri al: yalnız güncel durum "verildi" İSE geri çekme satırı eklenir': (m) => /if found and v_son\.verildi_at is not null then insert into public\.kullanici_riza/.test(govde(m, 'riza_geri_al')),
  'geri çekme satırı geri çekilen rızanın metin kanıtını taşır': (m) => /geri_alindi_at, metin_surumu, metin_hash, kaynak\) values \(v_kiraci, v_uid, p_tur, clock_timestamp\(\), v_son\.metin_surumu, v_son\.metin_hash, 'hesap'\)/.test(govde(m, 'riza_geri_al')),
  'yalnız-ekleme: işlev gövdelerinde UPDATE/DELETE/TRUNCATE YOK': (m) => !/\b(update public\.|delete from public\.|truncate (table )?public\.)/.test(m),
  'okuma: her yazan işlevde kimlik + kiracı süzgeçli SELECT (son durum okuması ve dönüş okuması, ikisi de)': (m) =>
    YAZANLAR.every((f) => (govde(m, f).match(/where k\.user_id = v_uid and k\.tenant_id = v_kiraci and k\.tur = p_tur order by k\.id desc limit 1/g) ?? []).length === 2),
  'riza_durumum: kimlik ve kiracı süzgeci, tür başına güncel satır': (m) => {
    const g = govde(m, 'riza_durumum')
    return /where k\.user_id = \(select auth\.uid\(\)\) and k\.tenant_id = public\.jwt_tenant_id\(\)/.test(g) && /select distinct on \(k\.tur\)/.test(g) && /order by k\.tur, k\.id desc/.test(g)
  },
  'riza_durumum: select * YOK, çıktı kolonları sabit ve dar (metin_hash, tenant_id, user_id, id YOK)': (m) => {
    const g = govde(m, 'riza_durumum')
    const donus = /riza_durumum\(\) returns table \(([\s\S]*?)\) language/.exec(m)?.[1]?.trim() ?? ''
    return (
      !/select\s+(distinct\s+)?\*/.test(g) &&
      !/\bk\.\*/.test(g) &&
      donus === 'tur text, verildi boolean, zaman timestamptz, metin_surumu text, kaynak text' &&
      !kelime(donus, 'metin_hash') &&
      !kelime(donus, 'tenant_id') &&
      !kelime(donus, 'user_id') &&
      !kelime(g.replace(/k\.user_id = \(select auth\.uid\(\)\)/, '').replace(/k\.tenant_id = public\.jwt_tenant_id\(\)/, ''), 'metin_hash')
    )
  },
  'son doğrulama: tablo yetkisi, RLS, politika ve işlev ACL denetimi kendi içinde': (m) =>
    /relrowsecurity from pg_class where oid = 'public\.kullanici_riza'::regclass/.test(m) &&
    /from pg_policies where schemaname = 'public' and tablename = 'kullanici_riza'/.test(m) &&
    /has_table_privilege\('anon', 'public\.kullanici_riza'/.test(m) &&
    /has_function_privilege\('anon', v_oid, 'execute'\)/.test(m) &&
    /has_function_privilege\('authenticated', v_oid, 'execute'\)/.test(m),
}

describe('INV-KULLANICI-RIZA-1 · kullanici_riza defteri ve rıza işlevleri migration metni (ALT-399)', () => {
  for (const [ad, denetim] of Object.entries(KONTROLLER)) {
    it(ad, () => {
      expect(denetim(M), ad).toBe(true)
    })
  }

  it('sabotaj: korunan satırlar bozulunca denetimler KIRMIZI olur (kapı kör değil)', () => {
    const sabote: Array<[string, (s: string) => string]> = [
      ['tablo: kimlik sütunu bigint generated always as identity', (s) => s.replace('id             bigint generated always as identity primary key', 'id             bigint primary key')],
      ['tablo: tenant_id varsayılanı jwt_tenant_id() ve tenants FK', (s) => s.replace('default public.jwt_tenant_id() references', 'references')],
      ['tablo: user_id NOT NULL ve yabancı anahtarsız (gerekçesi başlıkta)', (s) => s.replace('user_id        uuid not null,', 'user_id        uuid not null references auth.users (id) on delete cascade,')],
      ['tablo: RLS AÇIK', (s) => s.replace('enable row level security', 'disable row level security')],
      ['tablo: politika YOK (varsayılan ret)', (s) => s + '\ncreate policy kendi on public.kullanici_riza for select using (user_id = auth.uid());'],
      ['tablo: istemci rollerinden TÜM yetki kaldırılır', (s) => s.replace('from public, anon, authenticated;\nrevoke all on sequence', 'from public, anon;\nrevoke all on sequence')],
      ['tablo: kimlik dizisi de kapatılır', (s) => s.replace('revoke all on sequence public.kullanici_riza_id_seq from public, anon, authenticated;', '')],
      ['tablo: HİÇBİR grant yok (select/insert/update/delete/truncate kimseye açılmaz)', (s) => s + '\ngrant select on public.kullanici_riza to authenticated;'],
      ['kısıt: tür kapalı liste', (s) => s.replace("check (tur = 'sepet_hatirlatma')", 'check (true)')],
      ['kısıt: kaynak kapalı liste', (s) => s.replace("check (kaynak in ('hesap', 'odeme'))", 'check (true)')],
      ['kısıt: olay (verildi_at ile geri_alindi_at tam biri dolu)', (s) => s.replace('num_nonnulls(verildi_at, geri_alindi_at) = 1', 'num_nonnulls(verildi_at, geri_alindi_at) >= 1')],
      ['kısıt: rıza veren satırda metin kanıtı zorunlu', (s) => s.replace('(metin_surumu is not null and metin_hash is not null)', '(metin_surumu is not null)')],
      ['kısıt: özet 64 onaltılık küçük harf', (s) => s.replace('{64}$\'\)\n);', '{1,64}$\')\n);')],
      ['indeks: (user_id, tur, id desc)', (s) => s.replace('(user_id, tur, id desc)', '(user_id, tur)')],
      ['işlevler: ÜÇÜ de SECURITY DEFINER, search_path sabit (pg_catalog, public)', (s) => s.replace('volatile\nsecurity definer', 'volatile\nsecurity invoker')],
      ['işlevler: REVOKE PUBLIC ve anon (üçü de)', (s) => s.replace('revoke all on function public.riza_durumum() from public, anon;', 'revoke all on function public.riza_durumum() from public;')],
      ['işlevler: GRANT yalnız authenticated (üçü de, başka rol YOK)', (s) => s + '\ngrant execute on function public.riza_ver(text, text, text, text) to anon;'],
      ['KİMLİK PARAMETRESİ YOK: imzalar sabit (tür, sürüm, özet, kaynak / tür / boş), kullanıcı ya da zaman alan parametre yok', (s) => s.replace('function public.riza_geri_al(p_tur text)', 'function public.riza_geri_al(p_tur text, p_kullanici uuid)')],
      ['kimlik auth.uid() (üçü de)', (s) => s.replace('where k.user_id = (select auth.uid())\n     and k.tenant_id', 'where k.user_id is not null\n     and k.tenant_id')],
      ['auth.uid() NULL ise 42501 ile ret (yazan iki işlev)', (s) => s.replace("raise exception 'oturum yok' using errcode = '42501';", "return;")],
      ['kiracı koşulu jwt_tenant_id() (üçü de)', (s) => s.replace('and k.tenant_id = public.jwt_tenant_id()\n   order by k.tur', 'order by k.tur')],
      ['tür doğrulaması işlev içinde (22023): riza_ver ve riza_geri_al yalnız sepet_hatirlatma', (s) => s.replace("p_tur is distinct from 'sepet_hatirlatma'", 'p_tur is null')],
      ['tür doğrulaması işlev içinde (22023): riza_ver ve riza_geri_al yalnız sepet_hatirlatma', (s) => s.replace("p_tur <> 'sepet_hatirlatma'", 'p_tur is null')],
      ['ödeme adımı AYRI TÜR DEĞİL: tür yalnız sepet_hatirlatma (odeme_rizasi yok), riza_ver kaynak olarak hesap ve odeme kabul eder', (s) => s.replace("p_tur is distinct from 'sepet_hatirlatma'", 'p_tur is null')],
      ['ödeme adımı AYRI TÜR DEĞİL: tür yalnız sepet_hatirlatma (odeme_rizasi yok), riza_ver kaynak olarak hesap ve odeme kabul eder', (s) => s.replace("p_kaynak not in ('hesap', 'odeme')", "p_kaynak not in ('hesap')")],
      ['ödeme adımı AYRI TÜR DEĞİL: tür yalnız sepet_hatirlatma (odeme_rizasi yok), riza_ver kaynak olarak hesap ve odeme kabul eder', (s) => s.replace("check (tur = 'sepet_hatirlatma')", "check (tur in ('sepet_hatirlatma', 'odeme_rizasi'))")],
      ['service_role tabloya YALNIZ OKUR: INSERT/UPDATE/DELETE/TRUNCATE kaldırılır, hiçbir grant verilmez; işlem-içi doğrulama bunu da denetler', (s) => s.replace('revoke insert, update, delete, truncate on table public.kullanici_riza from service_role;', '')],
      ['service_role tabloya YALNIZ OKUR: INSERT/UPDATE/DELETE/TRUNCATE kaldırılır, hiçbir grant verilmez; işlem-içi doğrulama bunu da denetler', (s) => s + '\ngrant insert on public.kullanici_riza to service_role;'],
      ['service_role tabloya YALNIZ OKUR: INSERT/UPDATE/DELETE/TRUNCATE kaldırılır, hiçbir grant verilmez; işlem-içi doğrulama bunu da denetler', (s) => s.replace("if has_table_privilege('service_role', 'public.kullanici_riza', 'INSERT, UPDATE, DELETE, TRUNCATE') then", 'if false then')],
      ['riza_ver: kaynak, sürüm ve özet doğrulanır (22023)', (s) => s.replace("p_metin_hash !~ '^[0-9a-f]{64}$'", 'false')],
      ['zaman SUNUCUDA: yazılan zaman clock_timestamp() ve kilitten SONRA (iki işlev), istemci zamanı parametresi yok', (s) => s.replace('values (v_kiraci, v_uid, p_tur, clock_timestamp(), p_metin_surumu', "values (v_kiraci, v_uid, p_tur, timestamptz '2020-01-01', p_metin_surumu")],
      ['zaman SUNUCUDA: yazılan zaman clock_timestamp() ve kilitten SONRA (iki işlev), istemci zamanı parametresi yok', (s) => s.replace('v_uid, p_tur, clock_timestamp(), v_son.metin_surumu', 'v_uid, p_tur, now(), v_son.metin_surumu')],
      ['yazım serileşir: danışma kilidi (iki işlev)', (s) => s.replace('  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || \':\' || p_tur, 0));\n\n  select (k.verildi_at', '  select (k.verildi_at')],
      ['idempotent ver: yalnız güncel durum "verildi" DEĞİLSE satır eklenir', (s) => s.replace('if v_verili is distinct from true then', 'if true then')],
      ['idempotent geri al: yalnız güncel durum "verildi" İSE geri çekme satırı eklenir', (s) => s.replace('if found and v_son.verildi_at is not null then', 'if found then')],
      ['geri çekme satırı geri çekilen rızanın metin kanıtını taşır', (s) => s.replace('clock_timestamp(), v_son.metin_surumu, v_son.metin_hash, \'hesap\')', "clock_timestamp(), null, null, 'hesap')")],
      ['yalnız-ekleme: işlev gövdelerinde UPDATE/DELETE/TRUNCATE YOK', (s) => s.replace('  return query\n    select k.tur, (k.verildi_at is not null), coalesce(k.verildi_at, k.geri_alindi_at), k.metin_surumu, k.kaynak\n      from public.kullanici_riza k\n     where k.user_id = v_uid and k.tenant_id = v_kiraci and k.tur = p_tur\n     order by k.id desc\n     limit 1;\nend\n$f$;\n\ncomment on function public.riza_geri_al', "  delete from public.kullanici_riza where user_id = v_uid;\n  return query select k.tur, true, now(), k.metin_surumu, k.kaynak from public.kullanici_riza k limit 1;\nend\n$f$;\n\ncomment on function public.riza_geri_al")],
      ['okuma: her yazan işlevde kimlik + kiracı süzgeçli SELECT (son durum okuması ve dönüş okuması, ikisi de)', (s) => s.replace('where k.user_id = v_uid and k.tenant_id = v_kiraci and k.tur = p_tur\n   order by k.id desc\n   limit 1;\n\n  if v_verili', 'where k.tenant_id = v_kiraci and k.tur = p_tur\n   order by k.id desc\n   limit 1;\n\n  if v_verili')],
      ['riza_durumum: kimlik ve kiracı süzgeci, tür başına güncel satır', (s) => s.replace('select distinct on (k.tur)', 'select')],
      ['riza_durumum: select * YOK, çıktı kolonları sabit ve dar (metin_hash, tenant_id, user_id, id YOK)', (s) => s.replace('returns table (tur text, verildi boolean, zaman timestamptz, metin_surumu text, kaynak text)\nlanguage sql', 'returns table (tur text, verildi boolean, zaman timestamptz, metin_surumu text, kaynak text, metin_hash text)\nlanguage sql')],
      ['son doğrulama: tablo yetkisi, RLS, politika ve işlev ACL denetimi kendi içinde', (s) => s.replace("if has_function_privilege('anon', v_oid, 'EXECUTE') then", 'if false then')],
    ]
    for (const [ad, boz] of sabote) {
      const denetim = KONTROLLER[ad]
      expect(denetim, `bilinmeyen denetim ${ad}`).toBeTypeOf('function')
      const bozuk = kod(boz(MIG.replace(/\r\n/g, '\n')))
      expect(bozuk, `sabotaj etkisiz: ${ad}`).not.toBe(M)
      expect(denetim(bozuk), `kör kapı: ${ad}`).toBe(false)
    }
    // her denetim için en az bir sabotaj var (denetim ekleyip sabotajını unutmak kırmızıdır)
    const sabotajli = new Set(sabote.map(([ad]) => ad))
    expect(Object.keys(KONTROLLER).filter((ad) => !sabotajli.has(ad))).toEqual([])
  })

  it('düzen: tek işlem (begin/commit), zaman aşımı konur; tablo işlevlerden ÖNCE kurulur; CONCURRENTLY yok (yeni boş tablo)', () => {
    const lf = MIG.replace(/\r\n/g, '\n')
    expect(lf).toMatch(/set lock_timeout = '5s'/)
    expect(lf).toMatch(/set statement_timeout = '60s'/)
    expect(lf.search(/^begin;/m)).toBeLessThan(lf.indexOf('create table if not exists public.kullanici_riza'))
    expect(lf.indexOf('create table if not exists public.kullanici_riza')).toBeLessThan(lf.indexOf('create or replace function public.riza_ver'))
    expect(lf).toMatch(/^commit;\s*$/m)
    expect(lf).not.toMatch(/create index concurrently/i)
  })

  it('geri alma: üç işlev ve tablo kaldırılır; başka nesneye dokunulmaz; veri kaybı uyarısı başta', () => {
    const g = kod(GERI)
    expect(g).toMatch(/drop function if exists public\.riza_ver\(text, text, text, text\);/)
    expect(g).toMatch(/drop function if exists public\.riza_geri_al\(text\);/)
    expect(g).toMatch(/drop function if exists public\.riza_durumum\(\);/)
    expect(g).toMatch(/drop table if exists public\.kullanici_riza;/)
    expect(g).not.toMatch(/drop policy|truncate|delete from|alter table/)
    expect(GERI.split('\n').slice(0, 12).join('\n')).toMatch(/VERİ/)
  })

  it('migration adı 14 haneli UTC damgalıdır ve geri alma dosyasıyla aynı damgayı taşır', () => {
    expect(fs.existsSync(path.join(KOK, `supabase/migrations/${AD}.sql`))).toBe(true)
    expect(fs.existsSync(path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`))).toBe(true)
    expect(AD).toMatch(/^\d{14}_/)
  })

  it('tip dosyası aynı değişiklikte güncel: kullanici_riza (Row/Insert/Update) ve üç işlev imzası; riza_durumum çıktısında hash/kiracı/kullanıcı yok', () => {
    const tip = fs.readFileSync(path.join(KOK, 'src/types/database.types.ts'), 'utf8').replace(/\r\n/g, '\n')
    const blok = /\n {6}kullanici_riza: \{\n([\s\S]*?)\n {6}\}\n {6}kullanici_rol/.exec(tip)?.[1] ?? ''
    expect(blok).toMatch(/Row: \{[\s\S]*?\n {10}id: number[\s\S]*?\n {10}metin_hash: string \| null[\s\S]*?\n {10}user_id: string/)
    expect(blok).toMatch(/Insert: \{[\s\S]*?\n {10}id\?: never[\s\S]*?\n {10}kaynak: string[\s\S]*?\n {10}tur: string[\s\S]*?\n {10}user_id: string/)
    expect(blok).toMatch(/Update: \{[\s\S]*?\n {10}id\?: never/)
    const fn = (ad: string) => new RegExp(`\\n {6}${ad}: \\{\\n([\\s\\S]*?)\\n {6}\\}\\n`).exec(tip)?.[1] ?? ''
    expect(fn('riza_durumum')).toMatch(/Args: Record<PropertyKey, never>/)
    expect(fn('riza_geri_al')).toMatch(/Args: \{ p_tur: string \}/)
    expect(fn('riza_ver')).toMatch(/p_kaynak: string[\s\S]*p_metin_hash: string[\s\S]*p_metin_surumu: string[\s\S]*p_tur: string/)
    for (const ad of ISLEVLER) {
      const r = fn(ad)
      for (const k of ['kaynak: string', 'metin_surumu: string', 'tur: string', 'verildi: boolean', 'zaman: string']) expect(r, `${ad} ${k}`).toContain(k)
      for (const y of ['metin_hash', 'tenant_id', 'user_id']) expect(kelime(r.replace(/p_metin_hash/g, 'p_x'), y), `${ad} ${y}`).toBe(false)
    }
  })
})
