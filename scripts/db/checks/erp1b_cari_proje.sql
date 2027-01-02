-- ALT-307 ERP-1b — GÖLGE SINAMASI: cari, yer ve proje davranışı (tek koşum, kendi kendini yoklar, işlem sonunda GERİ ALINIR).
--
-- ⭐KOŞUM: CI'da postgres:16 hattı bu betiği src/__tests__/conformance/erp1b-cari-proje-pg.test.ts ile koşar (taban + önsöz + ERP-1a + iki 1b
-- migration'ı + bu betik; "IHLAL 0", betiğin ikinci koşusu, sabotajlar). Çok bağlantılı kollar (K2c kiracı kapısı kilitsiz, K6 ağaç kilidi,
-- K8 iyimser kilit) bu betikte YAPILAMAZ: aynı testin TS kısmında iki ayrı istemciyle ölçülür.
--
-- NEREDE KOŞAR: YALNIZ adında "golge" geçen veritabanında. Canlıda ASLA: kiracı, kullanıcı, cari satırı yazar (işlem ROLLBACK ile biter) ve
-- `auth.uid()` fonksiyonunu YENİDEN TANIMLAR. Üç koruma SQL İÇİNDE: (1) `current_database()` adında "golge" yoksa İSTİSNA; (2) auth.uid()/auth.role()
-- yalnız önsözün sabit NULL stub'ıysa değiştirilir; (3) her şey tek işlemde, sonunda ROLLBACK.
--
-- ÖN KOŞUL: 20261214083243_erp1a_yetki_ayar.sql, 20261215130000_erp1b_cari_proje_yer.sql, 20261215130100_erp1b_anonimlestirme_govde.sql ve
-- 20261215150000_alt311_finans_denetim_gizle.sql gölgede uygulanmış olmalı; K17 için ayrıca admin_audit_log RLS, admin_audit_log_select_v2 ve jwt_tenant_id (taban taklidi); K9 için ESKİ anonymize_user_personal_data gövdesi ve gövdenin dokunduğu asgari kopya tablolar test kurulumunda hazırdır
-- (venthub_orders, user_addresses, user_invoice_profiles, shopping_carts, user_projects, wizard_selections, contact_messages, data_subject_requests).
--
-- ÇIKTI: sira | etiket | beklenen | gozlenen | sonuc. Tek bir 'IHLAL' = migration ya da karar mantığı yanlış. Son satır özet (sira 9999).
-- Hata kodları: 'HATA <sqlstate>' (42501 yetki/RLS, 23514 CHECK/tetik, 23503 FK, 23505 tekillik, 22023 geçersiz argüman, 22004 boş argüman,
-- P0002 kayıt yok, 40001 eşzamanlı değişiklik). Yazma kolları CTE ile ve RETURNING ile sayılır (RLS UPDATE'i sessizce 0 satıra düşürür).
-- Sıra numaraları: K1 1000-1099 (döngüyle üretilir), K2 1200, K2b 1300, K3 1400, K4 1500, K5 1600, K6 1700, K7 1800, K8 1900, K9 2000,
-- K10 2100, K11 2200, K12 2300, K15 2400, K17 2700 (ALT-311), K14 2500 (en sonda: 10 bin satır ekler; K17 ondan önce koşar).
--
-- KOLLAR: K1 tablo × komut × rol matrisi · K2 kiracılar arası ve bileşik FK · K2b RPC kiracı süzgeci ve argüman · K3 panelsiz, oturumsuz ve rol × RPC
--   matrisi · K4 finans gizleme · K5 kod sayacı · K6 ağaç döngüsü · K7 proje durumu (4×4) · K8 finans RPC eşzamanlılığı (tek bağlantı kolu) ·
--   K9 KVKK (gerçek gövde) · K10 ACL · K11 CHECK ve RPC ret kolu · K12 denetim izi ve maske · K15 finans tohumu · K17 finans denetimi GİZLİ KİP
--   (ALT-311: canary tarama, rolü düşürülmüş admin, yeni kolon otomatik gizli, bilinmeyen argüman 22023) · K14 başarım (initplan).
-- ⚠ÖLÇMEDİĞİ (adıyla): iki bağlantılı eşzamanlılık (TS testi ölçer); canlıdaki gerçek auth.uid() (burada claim okuyan taklit); PostgREST ve GoTrue;
--   sunucu günlüğüne düşen "Failing row contains" satırları (kabul kaydı, plan §8.1); K16 gövde ayna (metin; TS testi).

begin;

do $$
begin
  if current_database() !~ 'golge' then
    raise exception 'erp1b_cari_proje: yalniz golge veritabaninda kosar (su an: %)', current_database() using errcode = '42501';
  end if;
  if to_regclass('public.cari') is null or to_regprocedure('public.erp_kvkk_temizle(uuid,boolean)') is null then
    raise exception 'erp1b_cari_proje: once 20261215130000_erp1b_cari_proje_yer.sql golgede uygulanmali';
  end if;
  if position('erp_kvkk_temizle' in (select p.prosrc from pg_proc p where p.oid = to_regprocedure('public.anonymize_user_personal_data(uuid,uuid,boolean)'))) = 0 then
    raise exception 'erp1b_cari_proje: once 20261215130100_erp1b_anonimlestirme_govde.sql golgede uygulanmali';
  end if;
  -- ALT-311: finans tablolarının denetimi gizli kipte (acik: yönergesi maskeli yazıcıda yoksa migration uygulanmamıştır).
  if position('acik:' in (select p.prosrc from pg_proc p where p.oid = to_regprocedure('public.denetim_izi_maskeli_yaz()'))) = 0 then
    raise exception 'erp1b_cari_proje: once 20261215150000_alt311_finans_denetim_gizle.sql golgede uygulanmali';
  end if;
  -- K17 admin_audit_log okuma kapısını ölçer: kurulumda RLS ve okuma politikası (taban taklidi) açık olmalı; yoksa "rolü düşürülmüş admin" kolu boş geçerdi.
  if not exists (select 1 from pg_class c where c.oid = 'public.admin_audit_log'::regclass and c.relrowsecurity)
     or not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'admin_audit_log' and policyname = 'admin_audit_log_select_v2')
     or to_regprocedure('public.jwt_tenant_id()') is null then
    raise exception 'erp1b_cari_proje: admin_audit_log RLS, admin_audit_log_select_v2 ve jwt_tenant_id kurulumda yok (golge kurulumu taban taklidini icermeli)';
  end if;
end $$;

-- ───────── auth taklidi: request.jwt.claims okur (önsöz sabit NULL döndürür; yalnız o stub değiştirilir) ─────────
do $$
declare
  v_uid text;
  v_rol text;
begin
  select p.prosrc into v_uid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'auth' and p.proname = 'uid' and p.pronargs = 0;
  select p.prosrc into v_rol from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'auth' and p.proname = 'role' and p.pronargs = 0;
  if v_uid is null or v_uid ~ 'null::uuid' then
    create or replace function auth.uid() returns uuid language sql stable as $f$
      select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub', '')::uuid
    $f$;
  else
    raise exception 'erp1b_cari_proje: auth.uid() onsozun NULL stubi degil; gercek fonksiyona dokunulmaz';
  end if;
  if v_rol is null or v_rol ~ 'null::text' then
    create or replace function auth.role() returns text language sql stable as $f$
      select (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role'
    $f$;
  end if;
end $$;

grant usage on schema auth to anon, authenticated, service_role;

-- Fixture kurulumunda kullanıcı tetikleri ve FK tetikleri kapalı; ölçüm başlamadan 'origin'e dönülür.
set local session_replication_role = replica;

-- ───────── kimlikler ─────────
create temp table kimlik (token text primary key, id uuid not null);
insert into kimlik (token, id)
select t, ('00000000-0000-0000-0000-' || lpad(to_hex(n), 12, '0'))::uuid
  from (values
    ('A', 1), ('B', 2), ('C', 3), ('D', 4), ('E', 5), ('F', 6), ('G', 7), ('H', 8),
    ('u_super', 16), ('u_admin', 17), ('u_mod', 18), ('u_wh', 19), ('u_sales', 20), ('u_viewer', 21), ('u_user', 22),
    ('u_muh', 23), ('u_firma', 24), ('u_onay', 25), ('u_yetim', 26), ('u_kvkk', 27), ('u_kvkk2', 28),
    ('v_super', 32), ('v_sales', 33),
    ('r_tek', 48), ('r_onay', 49),
    ('c_a1', 64), ('c_a2', 65), ('c_a3', 66), ('c_k8', 67), ('c_x', 68), ('c_y', 69), ('c_b1', 70),
    ('yt_a1', 72), ('yt_a2', 73), ('ad_a1', 74), ('ad_a2', 75),
    ('bk_a1', 76), ('bk_a2', 77), ('bk_k8', 78), ('bk_b1', 79),
    ('tm_a1', 80), ('tm_k8', 81), ('tm_b1', 82), ('bk_n1', 83), ('bk_n2', 84), ('tm_k17', 85), ('bk_k17', 86), ('c_k17', 71), ('c_k17d', 92), ('c_k17y', 93),
    ('y_a1', 88), ('y_a2', 89), ('y_a3', 90), ('y_b1', 91),
    ('p_a1', 96), ('p_a2', 97), ('p_b1', 98), ('py_a1', 99), ('py_a2', 100),
    ('yok', 127)
  ) v (t, n);

create function pg_temp.k(p_token text) returns uuid language sql as $f$ select id from pg_temp.kimlik where token = p_token $f$;

-- Sentetik kişisel-alan değerleri. Depo döküm kapısı (INV-DEPO-DOKUM-1, kural R2, izin yolu YOK) .sql veri ifadesinde kişisel alana
-- (vergi_no, tckn, iban, customer_name) DİZE literal'i yazılmasını yasaklar: fixture değerleri burada ÜRETİLİR, ifadede literal bulunmaz.
-- Hepsi bağımsız sentetik dizilerdir (gerçek kimlik, hesap ya da ad DEĞİL). Çağrıda dize argümanı da olmaz (kapı select öğesinde literal arar).
--   s_sayi(hane, 1): 1234567890… hane kadar; s_sayi(hane, 2): sonu AYNI 4 hane, başı 9 (maske eşit, ham farklı).
--   s_iban(n): 26 karakter, n = 1..4 için TR33, TR44, TR55, TR66 öneki ve ardışık son üç hane. s_iban_kisa(): en kısa geçerli (15 karakter).
create function pg_temp.s_sayi(p_hane integer, p_n integer default 1) returns text language sql immutable as $f$
  select case when p_n = 1 then left(repeat('1234567890', 4), p_hane)
              else lpad(right(left(repeat('1234567890', 4), p_hane), 4), p_hane, '9') end
$f$;
create function pg_temp.s_iban(p_n integer) returns text language sql immutable as $f$
  select 'TR' || (22 + 11 * p_n)::text || '0006100519786457841' || (325 + p_n)::text
$f$;
create function pg_temp.s_iban_kisa() returns text language sql immutable as $f$ select left(pg_temp.s_iban(1), 15) $f$;
create function pg_temp.s_ad(p_n integer) returns text language sql immutable as $f$ select 'Sentetik Ad ' || p_n::text $f$;

-- Rol tanımı: ERP-1a tohumunun aynısı (moduller.js ROLLER ve YETKI + muhasebe). erp1a-yetki-ayar.test.ts bu satırları migration ve prototiple eşler.
create temp table rol_oracle (kod text primary key, moduller text[] not null, eylemler text[] not null);
insert into rol_oracle (kod, moduller, eylemler) values
  ('super_admin', array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[], array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']::text[]),
  ('admin', array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[], array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']::text[]),
  ('moderator', array['katalog', 'magaza']::text[], array['gor', 'ekle', 'degistir']::text[]),
  ('warehouse', array['stok']::text[], array['gor', 'ekle', 'degistir', 'ayar']::text[]),
  ('sales', array['satis', 'cari', 'servis']::text[], array['gor', 'ekle', 'degistir']::text[]),
  ('viewer', '{}'::text[], array['gor']::text[]),
  ('user', '{}'::text[], '{}'::text[]),
  ('muhasebe', array['muhasebe']::text[], array['gor', 'ekle', 'degistir']::text[]);

create function pg_temp.tohum(p_kiraci uuid) returns void language plpgsql as $f$
begin
  insert into public.tenant_modules (tenant_id, modul)
  select p_kiraci, m from unnest(array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']) as m
  on conflict (tenant_id, modul) do nothing;
  insert into public.tenant_roles (tenant_id, kod, ad, sistem, moduller, eylemler)
  select p_kiraci, r.kod, r.kod, true, r.moduller, r.eylemler from pg_temp.rol_oracle r
  on conflict (tenant_id, kod) do nothing;
end
$f$;

-- ───────── fixture: kiracılar, kullanıcılar, roller ─────────
insert into public.tenants (id, name) select id, 'erp1b-' || token from kimlik where token in ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H');
-- Varsayılan kiracı (canlıda var): kiracı vermeyen eski gövdeler (anonymize_user_personal_data'nın admin_audit_log insert'ü) bu varsayılanı yazar.
insert into public.tenants (id, name) values ('d3b07384-d113-495f-a558-8c38634e0000', 'erp1b-varsayilan') on conflict do nothing;
insert into auth.users (id) select id from kimlik where token like 'u\_%' or token like 'v\_%';
insert into public.user_profiles (id, role, tenant_id)
select k.id, p.rol, (select id from kimlik where token = p.kiraci)
  from (values
    ('u_super', 'super_admin', 'A'), ('u_admin', 'admin', 'A'), ('u_mod', 'moderator', 'A'), ('u_wh', 'warehouse', 'A'),
    ('u_sales', 'sales', 'A'), ('u_viewer', 'viewer', 'A'), ('u_user', 'user', 'A'),
    ('u_muh', 'viewer', 'A'), ('u_firma', 'sales', 'A'), ('u_onay', 'viewer', 'A'),
    ('u_kvkk', 'user', 'A'), ('u_kvkk2', 'user', 'A'),
    ('v_super', 'super_admin', 'B'), ('v_sales', 'sales', 'B')
  ) p (token, rol, kiraci)
  join kimlik k on k.token = p.token;   -- u_yetim: auth.users var, profil YOK (bilerek)

do $$
begin
  perform pg_temp.tohum(pg_temp.k('A'));
  perform pg_temp.tohum(pg_temp.k('B'));
end $$;

-- Firma rolleri (A): teknisyen = prototip ONERI (servis g/e/d, stok g, iade g; eylemler boş); onayci = yalnız onayla eylemi ve servis'i görür.
insert into public.tenant_roles (id, tenant_id, kod, ad, sistem, moduller, eylemler) values
  (pg_temp.k('r_tek'), pg_temp.k('A'), 'teknisyen', 'Teknisyen', false, '{}', '{}'),
  (pg_temp.k('r_onay'), pg_temp.k('A'), 'onayci', 'Onayci', false, '{}', array['onayla']);
insert into public.role_permissions (tenant_id, rol_id, alan, g, e, d, s) values
  (pg_temp.k('A'), pg_temp.k('r_tek'), 'servis', true, true, true, false),
  (pg_temp.k('A'), pg_temp.k('r_tek'), 'stok', true, false, false, false),
  (pg_temp.k('A'), pg_temp.k('r_tek'), 'iade', true, false, false, false),
  (pg_temp.k('A'), pg_temp.k('r_onay'), 'servis', true, false, false, false);
insert into public.kullanici_rol (tenant_id, kullanici_id, rol_id)
select pg_temp.k('A'), pg_temp.k(a.kullanici), a.rol_id
  from (values
    ('u_firma', pg_temp.k('r_tek')),
    ('u_onay', pg_temp.k('r_onay')),
    ('u_muh', (select id from public.tenant_roles where tenant_id = pg_temp.k('A') and kod = 'muhasebe'))
  ) a (kullanici, rol_id);

set local session_replication_role = origin;

-- ───────── fixture: ERP verisi (postgres olarak; tetikler AÇIK: kod, finans tohumu, denetim izi) ─────────
-- A kiracısı: 6 cari (c_a1, c_a2 ← c_a1'in alt carisi, c_a3, c_k8, c_x, c_y), B: 1 cari.
insert into public.cari (id, tenant_id, unvan, vergi_no)
  select pg_temp.k('c_a1'), pg_temp.k('A'), 'A Cari 1', pg_temp.s_sayi(10);
insert into public.cari (id, tenant_id, unvan, ana_cari_id) values (pg_temp.k('c_a2'), pg_temp.k('A'), 'A Cari 2', pg_temp.k('c_a1'));
insert into public.cari (id, tenant_id, unvan) values
  (pg_temp.k('c_a3'), pg_temp.k('A'), 'A Cari 3'), (pg_temp.k('c_k8'), pg_temp.k('A'), 'A Cari K8');
insert into public.cari (id, tenant_id, unvan, kullanici_id) values
  (pg_temp.k('c_x'), pg_temp.k('A'), 'A Cari X', pg_temp.k('u_kvkk')), (pg_temp.k('c_y'), pg_temp.k('A'), 'A Cari Y', pg_temp.k('u_kvkk2'));
insert into public.cari (id, tenant_id, unvan) values (pg_temp.k('c_b1'), pg_temp.k('B'), 'B Cari 1');

insert into public.cari_yetkili (id, tenant_id, cari_id, ad, birincil) values
  (pg_temp.k('yt_a1'), pg_temp.k('A'), pg_temp.k('c_a1'), 'Yetkili 1', true), (pg_temp.k('yt_a2'), pg_temp.k('A'), pg_temp.k('c_a2'), 'Yetkili 2', false);
insert into public.cari_adres (id, tenant_id, cari_id, tur, ad, birincil) values
  (pg_temp.k('ad_a1'), pg_temp.k('A'), pg_temp.k('c_a1'), 'fatura', 'Adres 1', true), (pg_temp.k('ad_a2'), pg_temp.k('A'), pg_temp.k('c_a1'), 'sevk', 'Adres 2', false);
insert into public.cari_banka (id, tenant_id, cari_id, banka, iban, birincil)
  select pg_temp.k('bk_a1'), pg_temp.k('A'), pg_temp.k('c_a1'), 'Banka A1', pg_temp.s_iban(1), true;
insert into public.cari_banka (id, tenant_id, cari_id, banka, iban, birincil)
  select pg_temp.k('bk_a2'), pg_temp.k('A'), pg_temp.k('c_a2'), 'Banka A2', pg_temp.s_iban(2), true;
insert into public.cari_banka (id, tenant_id, cari_id, banka, iban, birincil)
  select pg_temp.k('bk_b1'), pg_temp.k('B'), pg_temp.k('c_b1'), 'Banka B1', pg_temp.s_iban(3), true;
insert into public.cari_teminat (id, tenant_id, cari_id, tur, tutar) values
  (pg_temp.k('tm_a1'), pg_temp.k('A'), pg_temp.k('c_a1'), 'cek', 1000), (pg_temp.k('tm_b1'), pg_temp.k('B'), pg_temp.k('c_b1'), 'cek', 2000);
insert into public.yer (id, tenant_id, ad, tur) values (pg_temp.k('y_a1'), pg_temp.k('A'), 'Yer A1', 'avm'), (pg_temp.k('y_b1'), pg_temp.k('B'), 'Yer B1', 'otel');
insert into public.yer (id, tenant_id, ad, ust_id) values (pg_temp.k('y_a2'), pg_temp.k('A'), 'Yer A2', pg_temp.k('y_a1'));
insert into public.yer (id, tenant_id, ad) values (pg_temp.k('y_a3'), pg_temp.k('A'), 'Yer A3');
insert into public.proje (id, tenant_id, ad, durum) values
  (pg_temp.k('p_a1'), pg_temp.k('A'), 'Proje A1', 'acik'), (pg_temp.k('p_a2'), pg_temp.k('A'), 'Proje A2', 'kazanildi'), (pg_temp.k('p_b1'), pg_temp.k('B'), 'Proje B1', 'acik');
insert into public.proje_yer (id, tenant_id, proje_id, yer_id) values
  (pg_temp.k('py_a1'), pg_temp.k('A'), pg_temp.k('p_a1'), pg_temp.k('y_a1')), (pg_temp.k('py_a2'), pg_temp.k('A'), pg_temp.k('p_a2'), pg_temp.k('y_a3'));

-- K8 fixture: mikrosaniyeli, SABİT updated_at (now() mikrosaniyesi şansa bağlı olmasın: kırpma duyarlılığı deterministik ölçülür).
alter table public.cari_finans disable trigger cari_finans_updated_at_tg;
update public.cari_finans set updated_at = timestamptz '2026-01-01 00:00:00.123456+00' where cari_id = pg_temp.k('c_k8');
alter table public.cari_finans enable trigger cari_finans_updated_at_tg;
insert into public.cari_banka (id, tenant_id, cari_id, banka, iban, updated_at)
  select pg_temp.k('bk_k8'), pg_temp.k('A'), pg_temp.k('c_k8'), 'Banka K8', pg_temp.s_iban(4), timestamptz '2026-01-01 00:00:00.123456+00';
insert into public.cari_teminat (id, tenant_id, cari_id, tur, updated_at) values
  (pg_temp.k('tm_k8'), pg_temp.k('A'), pg_temp.k('c_k8'), 'nakit', timestamptz '2026-01-01 00:00:00.123456+00');

-- K9 fixture: ERP kullanıcı bağları + eski anonymize gövdesinin dokunduğu kopya tablolar.
insert into public.kullanici_tercih (tenant_id, kullanici_id, anahtar) values
  (pg_temp.k('A'), pg_temp.k('u_kvkk'), 'tema'), (pg_temp.k('A'), pg_temp.k('u_kvkk'), 'dil'), (pg_temp.k('A'), pg_temp.k('u_kvkk2'), 'tema');
insert into public.user_addresses (user_id) values (pg_temp.k('u_kvkk')), (pg_temp.k('u_kvkk2'));
insert into public.venthub_orders (user_id, created_at, customer_name)
  select pg_temp.k('u_kvkk'), now() - interval '11 years', pg_temp.s_ad(1);
insert into public.venthub_orders (user_id, created_at, customer_name)
  select pg_temp.k('u_kvkk'), now(), pg_temp.s_ad(2);

-- ───────── yardımcılar ─────────
-- dene: p_kim kimlik adı (NULL = oturumsuz), p_rol veritabanı rolü ('postgres' = rol değiştirme). SQL içindeki {A} {c_a1} {u_super} ... kimliğe çevrilir.
-- Dönüş: tek değer (NULL → 'NULL') ya da 'HATA <sqlstate>'.
create function pg_temp.dene(p_kim text, p_sql text, p_rol text default 'authenticated', p_ek jsonb default '{}'::jsonb)
returns text language plpgsql as $f$
declare
  v text;
  r record;
  v_sql text := p_sql;
  v_uid uuid;
begin
  for r in select token, id from pg_temp.kimlik loop
    v_sql := replace(v_sql, '{' || r.token || '}', r.id::text);
  end loop;
  select id into v_uid from pg_temp.kimlik where token = p_kim;
  perform set_config('request.jwt.claims',
    case when v_uid is null then '' else (jsonb_build_object('sub', v_uid, 'role', p_rol) || p_ek)::text end, true);
  if p_rol <> 'postgres' then
    execute format('set local role %I', p_rol);
  end if;
  begin
    execute v_sql into v;
  exception when others then
    reset role;
    return 'HATA ' || sqlstate;
  end;
  reset role;
  return coalesce(v, 'NULL');
end
$f$;

-- dene_mesaj: hata varsa 'HATA <sqlstate>: <ileti>' (ileti içeriği sınanır).
create function pg_temp.dene_mesaj(p_kim text, p_sql text, p_rol text default 'authenticated', p_ek jsonb default '{}'::jsonb)
returns text language plpgsql as $f$
declare
  v text;
  r record;
  v_sql text := p_sql;
  v_uid uuid;
begin
  for r in select token, id from pg_temp.kimlik loop
    v_sql := replace(v_sql, '{' || r.token || '}', r.id::text);
  end loop;
  select id into v_uid from pg_temp.kimlik where token = p_kim;
  perform set_config('request.jwt.claims',
    case when v_uid is null then '' else (jsonb_build_object('sub', v_uid, 'role', p_rol) || p_ek)::text end, true);
  if p_rol <> 'postgres' then
    execute format('set local role %I', p_rol);
  end if;
  begin
    execute v_sql into v;
  exception when others then
    reset role;
    return 'HATA ' || sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  return coalesce(v, 'NULL');
end
$f$;

-- dene_geri: dene'nin sonucunu verir ve yaptığı HER değişikliği geri alır (alt işlem). Başarılı yazma sonraki ölçümü bozmaz.
create function pg_temp.dene_geri(p_kim text, p_sql text, p_rol text default 'authenticated', p_ek jsonb default '{}'::jsonb)
returns text language plpgsql as $f$
declare
  v text;
begin
  begin
    v := pg_temp.dene(p_kim, p_sql, p_rol, p_ek);
    raise exception 'geri al' using errcode = 'P9999';
  exception when sqlstate 'P9999' then
    return v;
  end;
end
$f$;

create function pg_temp.dene_geri_mesaj(p_kim text, p_sql text, p_rol text default 'authenticated', p_ek jsonb default '{}'::jsonb)
returns text language plpgsql as $f$
declare
  v text;
begin
  begin
    v := pg_temp.dene_mesaj(p_kim, p_sql, p_rol, p_ek);
    raise exception 'geri al' using errcode = 'P9999';
  exception when sqlstate 'P9999' then
    return v;
  end;
end
$f$;

create function pg_temp.fn_acl_ad(p_ad text) returns text language sql as $f$
  select string_agg('anon=' || has_function_privilege('anon', p.oid, 'execute')::text
      || ',auth=' || has_function_privilege('authenticated', p.oid, 'execute')::text
      || ',srv=' || has_function_privilege('service_role', p.oid, 'execute')::text
      || ',public_kapali=' || (p.proacl is not null and not exists (
                          select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE'))::text, ' | ')
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = p_ad
$f$;

-- upd_f: carinin finans satırının updated_at'i, SQL'e gömülecek tırnaklı değişmez olarak (iyimser kilit belirteci; mikrosaniye korunur).
create function pg_temp.upd_f(p_cari text) returns text language sql as $f$
  select quote_literal(f.updated_at::text) || '::timestamptz' from public.cari_finans f where f.cari_id = pg_temp.k(p_cari)
$f$;

create function pg_temp.tablo_acl(p_t text) returns text language sql as $f$
  select 'anon=' || (has_table_privilege('anon', p_t, 'select') or has_table_privilege('anon', p_t, 'insert')
                     or has_table_privilege('anon', p_t, 'update') or has_table_privilege('anon', p_t, 'delete')
                     or has_table_privilege('anon', p_t, 'truncate') or has_table_privilege('anon', p_t, 'references')
                     or has_table_privilege('anon', p_t, 'trigger'))::text
      || ',auth=' || has_table_privilege('authenticated', p_t, 'select')::int::text
                  || has_table_privilege('authenticated', p_t, 'insert')::int::text
                  || has_table_privilege('authenticated', p_t, 'update')::int::text
                  || has_table_privilege('authenticated', p_t, 'delete')::int::text
                  || has_table_privilege('authenticated', p_t, 'truncate')::int::text
      || ',diger=' || (has_table_privilege('authenticated', p_t, 'references') or has_table_privilege('authenticated', p_t, 'trigger'))::text
$f$;

-- kisit: bir yazımı (postgres olarak, oturumsuz) alt işlemde dener, HER ZAMAN geri alır; 'KABUL' ya da ihlal eden kısıt/indeks adı
-- (GET STACKED DIAGNOSTICS constraint_name: sqlstate tek başına yetmez, Postgres CHECK'leri ada göre alfabetik değerlendirir), adsız hatada 'HATA <sqlstate>'.
create function pg_temp.kisit(p_sql text) returns text language plpgsql as $f$
declare
  v_sql text := p_sql;
  r record;
  v_ad text;
begin
  perform set_config('request.jwt.claims', '', true);   -- oturumsuz (service_role/içe aktarma gibi): önceki ölçümün claim'i kalmasın
  for r in select token, id from pg_temp.kimlik loop
    v_sql := replace(v_sql, '{' || r.token || '}', r.id::text);
  end loop;
  begin
    execute v_sql;
    raise exception 'geri al' using errcode = 'P9999';
  exception
    when sqlstate 'P9999' then
      return 'KABUL';
    when others then
      get stacked diagnostics v_ad = constraint_name;
      return coalesce(nullif(v_ad, ''), 'HATA ' || sqlstate);
  end;
end
$f$;

-- zincir: adımları (virgülle ayrılmış dizi) sırayla koşar (postgres, oturumsuz); hepsi geçerse 'KABUL', ilk ihlalde 'HATA <sqlstate>'. Her zaman geri alır.
create function pg_temp.zincir(p_adimlar text[]) returns text language plpgsql as $f$
declare
  v_sql text;
  r record;
  v_adim text;
begin
  perform set_config('request.jwt.claims', '', true);   -- oturumsuz: önceki ölçümün claim'i kalmasın
  begin
    foreach v_adim in array p_adimlar loop
      v_sql := v_adim;
      for r in select token, id from pg_temp.kimlik loop
        v_sql := replace(v_sql, '{' || r.token || '}', r.id::text);
      end loop;
      execute v_sql;
    end loop;
    raise exception 'geri al' using errcode = 'P9999';
  exception
    when sqlstate 'P9999' then
      return 'KABUL';
    when others then
      return 'HATA ' || sqlstate;
  end;
end
$f$;

create temp table sonuc (sira int not null, etiket text not null, beklenen text, gozlenen text);

-- ═════════ K1 · tablo × komut × rol matrisi (SELECT/INSERT/UPDATE/DELETE; beklenen matris plan §6'dan bağımsız yazılır) ═════════
-- Her hücre alt işlemde koşar ve geri alınır. Hücre = 'S=<n> I=<..> U=<..> D=<..>'. Kural: modül:eylem izinli ise yazma '1', RLS reddederse
-- INSERT 'HATA 42501', UPDATE/DELETE '0'; tablo grant'i yoksa 'HATA 42501'. Finans üçlüsünde (cari_finans, cari_banka, cari_teminat) hepsi 'HATA 42501'.
create temp table kalip (tablo text, komut text, sql text, modul text, eylem text, a_say int);
insert into kalip (tablo, komut, sql, modul, eylem, a_say) values
  ('cari', 'S', 'select count(*)::text from public.cari', 'cari', 'gor', 6),
  ('cari', 'I', $q$with x as (insert into public.cari (tenant_id, unvan) values ('{A}', 'K1 deneme') returning 1) select count(*)::text from x$q$, 'cari', 'ekle', null),
  ('cari', 'U', $q$with x as (update public.cari set unvan = 'K1 guncel' where id = '{c_a3}' returning 1) select count(*)::text from x$q$, 'cari', 'degistir', null),
  ('cari', 'D', $q$with x as (delete from public.cari where id = '{c_a3}' returning 1) select count(*)::text from x$q$, null, null, null),
  ('cari_finans', 'S', 'select count(*)::text from public.cari_finans', null, null, null),
  ('cari_finans', 'I', $q$with x as (insert into public.cari_finans (tenant_id, cari_id) values ('{A}', '{c_a3}') returning 1) select count(*)::text from x$q$, null, null, null),
  ('cari_finans', 'U', $q$with x as (update public.cari_finans set vade_gun = 1 where cari_id = '{c_a3}' returning 1) select count(*)::text from x$q$, null, null, null),
  ('cari_finans', 'D', $q$with x as (delete from public.cari_finans where cari_id = '{c_a3}' returning 1) select count(*)::text from x$q$, null, null, null),
  ('cari_yetkili', 'S', 'select count(*)::text from public.cari_yetkili', 'cari', 'gor', 2),
  ('cari_yetkili', 'I', $q$with x as (insert into public.cari_yetkili (tenant_id, cari_id, ad) values ('{A}', '{c_a3}', 'K1') returning 1) select count(*)::text from x$q$, 'cari', 'ekle', null),
  ('cari_yetkili', 'U', $q$with x as (update public.cari_yetkili set ad = 'K1' where id = '{yt_a1}' returning 1) select count(*)::text from x$q$, 'cari', 'degistir', null),
  ('cari_yetkili', 'D', $q$with x as (delete from public.cari_yetkili where id = '{yt_a1}' returning 1) select count(*)::text from x$q$, 'cari', 'degistir', null),
  ('cari_adres', 'S', 'select count(*)::text from public.cari_adres', 'cari', 'gor', 2),
  ('cari_adres', 'I', $q$with x as (insert into public.cari_adres (tenant_id, cari_id, tur) values ('{A}', '{c_a3}', 'fatura') returning 1) select count(*)::text from x$q$, 'cari', 'ekle', null),
  ('cari_adres', 'U', $q$with x as (update public.cari_adres set ad = 'K1' where id = '{ad_a1}' returning 1) select count(*)::text from x$q$, 'cari', 'degistir', null),
  ('cari_adres', 'D', $q$with x as (delete from public.cari_adres where id = '{ad_a2}' returning 1) select count(*)::text from x$q$, 'cari', 'degistir', null),
  ('cari_banka', 'S', 'select count(*)::text from public.cari_banka', null, null, null),
  ('cari_banka', 'I', $q$with x as (insert into public.cari_banka (tenant_id, cari_id, banka) values ('{A}', '{c_a3}', 'K1') returning 1) select count(*)::text from x$q$, null, null, null),
  ('cari_banka', 'U', $q$with x as (update public.cari_banka set banka = 'K1' where id = '{bk_a1}' returning 1) select count(*)::text from x$q$, null, null, null),
  ('cari_banka', 'D', $q$with x as (delete from public.cari_banka where id = '{bk_a1}' returning 1) select count(*)::text from x$q$, null, null, null),
  ('cari_teminat', 'S', 'select count(*)::text from public.cari_teminat', null, null, null),
  ('cari_teminat', 'I', $q$with x as (insert into public.cari_teminat (tenant_id, cari_id, tur) values ('{A}', '{c_a3}', 'cek') returning 1) select count(*)::text from x$q$, null, null, null),
  ('cari_teminat', 'U', $q$with x as (update public.cari_teminat set tutar = 1 where id = '{tm_a1}' returning 1) select count(*)::text from x$q$, null, null, null),
  ('cari_teminat', 'D', $q$with x as (delete from public.cari_teminat where id = '{tm_a1}' returning 1) select count(*)::text from x$q$, null, null, null),
  ('yer', 'S', 'select count(*)::text from public.yer', 'satis', 'gor', 3),
  ('yer', 'I', $q$with x as (insert into public.yer (tenant_id, ad) values ('{A}', 'K1 yer') returning 1) select count(*)::text from x$q$, 'satis', 'ekle', null),
  ('yer', 'U', $q$with x as (update public.yer set ad = 'K1' where id = '{y_a2}' returning 1) select count(*)::text from x$q$, 'satis', 'degistir', null),
  ('yer', 'D', $q$with x as (delete from public.yer where id = '{y_a2}' returning 1) select count(*)::text from x$q$, 'satis', 'sil', null),
  ('proje', 'S', 'select count(*)::text from public.proje', 'satis', 'gor', 2),
  ('proje', 'I', $q$with x as (insert into public.proje (tenant_id, ad) values ('{A}', 'K1 proje') returning 1) select count(*)::text from x$q$, 'satis', 'ekle', null),
  ('proje', 'U', $q$with x as (update public.proje set ad = 'K1' where id = '{p_a1}' returning 1) select count(*)::text from x$q$, 'satis', 'degistir', null),
  ('proje', 'D', $q$with x as (delete from public.proje where id = '{p_a1}' returning 1) select count(*)::text from x$q$, null, null, null),
  ('proje_yer', 'S', 'select count(*)::text from public.proje_yer', 'satis', 'gor', 2),
  ('proje_yer', 'I', $q$with x as (insert into public.proje_yer (tenant_id, proje_id, yer_id) values ('{A}', '{p_a1}', '{y_a3}') returning 1) select count(*)::text from x$q$, 'satis', 'ekle', null),
  ('proje_yer', 'U', $q$with x as (update public.proje_yer set yer_id = yer_id where id = '{py_a1}' returning 1) select count(*)::text from x$q$, null, null, null),
  ('proje_yer', 'D', $q$with x as (delete from public.proje_yer where id = '{py_a1}' returning 1) select count(*)::text from x$q$, 'satis', 'degistir', null);

-- Yetenek oracle'ı (rol_oracle'dan ve 1a tohumundan bağımsız, elle yazılmış): kim hangi modül:eylemi yapabilir.
create temp table yetenek (kim text, modul text, eylem text);
insert into yetenek (kim, modul, eylem)
select k.kim, m.modul, e.eylem
  from (values ('u_super'), ('u_admin')) k (kim)
  cross join (values ('cari'), ('satis')) m (modul)
  cross join (values ('gor'), ('ekle'), ('degistir'), ('sil')) e (eylem);
insert into yetenek (kim, modul, eylem)
select 'u_sales', m.modul, e.eylem from (values ('cari'), ('satis')) m (modul) cross join (values ('gor'), ('ekle'), ('degistir')) e (eylem);
insert into yetenek (kim, modul, eylem) values
  ('u_firma', 'cari', 'gor'), ('u_firma', 'cari', 'ekle'), ('u_firma', 'cari', 'degistir'), ('u_firma', 'satis', 'gor'),
  ('u_onay', 'cari', 'gor');

create function pg_temp.hucre(p_kim text, p_tablo text) returns text language plpgsql as $f$
declare
  v text := '';
  k record;
begin
  for k in select komut, sql from pg_temp.kalip where tablo = p_tablo order by array_position(array['S', 'I', 'U', 'D'], komut) loop
    v := v || case when v = '' then '' else ' ' end || k.komut || '=' || pg_temp.dene_geri(p_kim, k.sql);
  end loop;
  return v;
end
$f$;

create function pg_temp.bekle_hucre(p_kim text, p_tablo text) returns text language plpgsql as $f$
declare
  v text := '';
  k record;
  izinli boolean;
  s text;
begin
  for k in select komut, modul, eylem, a_say from pg_temp.kalip where tablo = p_tablo order by array_position(array['S', 'I', 'U', 'D'], komut) loop
    if k.modul is null then
      s := 'HATA 42501';                     -- grant yok (finans üçlüsü: her şey; ayrıca cari DELETE, proje DELETE, proje_yer UPDATE)
    else
      izinli := exists (select 1 from pg_temp.yetenek y where y.kim = p_kim and y.modul = k.modul and y.eylem = k.eylem);
      s := case k.komut
             when 'S' then case when izinli then (select a_say from pg_temp.kalip where tablo = p_tablo and komut = 'S')::text else '0' end
             when 'I' then case when izinli then '1' else 'HATA 42501' end
             else case when izinli then '1' else '0' end
           end;
    end if;
    v := v || case when v = '' then '' else ' ' end || k.komut || '=' || s;
  end loop;
  return v;
end
$f$;

do $do$
declare
  u text;
  t text;
  n int := 0;
begin
  foreach u in array array['u_super', 'u_admin', 'u_sales', 'u_firma', 'u_onay', 'u_mod', 'u_wh', 'u_viewer', 'u_user', 'u_muh', 'u_yetim'] loop
    foreach t in array array['cari', 'cari_finans', 'cari_yetkili', 'cari_adres', 'cari_banka', 'cari_teminat', 'yer', 'proje', 'proje_yer'] loop
      n := n + 1;
      insert into sonuc (sira, etiket, beklenen, gozlenen)
      values (1000 + n, 'K1 ' || u || ' ' || t, pg_temp.bekle_hucre(u, t), pg_temp.hucre(u, t));
    end loop;
  end loop;
end
$do$;

-- ═════════ K2 · kiracılar arası: A kiracısı B satırını görmez ve yazamaz; bileşik FK kiracılar arası bağı reddeder ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1201, 'K2 A super: B cari satırı 0', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.cari where tenant_id = '{B}'$q$)),
  (1202, 'K2 A super: B cari_yetkili/adres 0', '0', pg_temp.dene('u_super', $q$select ((select count(*) from public.cari_yetkili where tenant_id = '{B}') + (select count(*) from public.cari_adres where tenant_id = '{B}'))::text$q$)),
  (1203, 'K2 A super: B yer 0', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.yer where tenant_id = '{B}'$q$)),
  (1204, 'K2 A super: B proje ve proje_yer 0', '0', pg_temp.dene('u_super', $q$select ((select count(*) from public.proje where tenant_id = '{B}') + (select count(*) from public.proje_yer where tenant_id = '{B}'))::text$q$)),
  (1205, 'K2 B super: A cari 0', '0', pg_temp.dene('v_super', $q$select count(*)::text from public.cari where tenant_id = '{A}'$q$)),
  (1206, 'K2 B super: A yer ve proje 0', '0', pg_temp.dene('v_super', $q$select ((select count(*) from public.yer where tenant_id = '{A}') + (select count(*) from public.proje where tenant_id = '{A}'))::text$q$)),
  (1207, 'K2 B super kendi carisini görür (1)', '1', pg_temp.dene('v_super', $q$select count(*)::text from public.cari$q$)),
  (1210, 'K2 A super cari INSERT B kiracısına: reddedilir', 'HATA 42501', pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari (tenant_id, unvan) values ('{B}', 'x') returning 1) select count(*)::text from i$q$)),
  (1211, 'K2 A super yer INSERT B kiracısına: reddedilir', 'HATA 42501', pg_temp.dene_geri('u_super', $q$with i as (insert into public.yer (tenant_id, ad) values ('{B}', 'x') returning 1) select count(*)::text from i$q$)),
  (1212, 'K2 A super proje INSERT B kiracısına: reddedilir', 'HATA 42501', pg_temp.dene_geri('u_super', $q$with i as (insert into public.proje (tenant_id, ad) values ('{B}', 'x') returning 1) select count(*)::text from i$q$)),
  (1213, 'K2 A super cari_yetkili INSERT B kiracısına (B carisiyle): reddedilir', 'HATA 42501', pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari_yetkili (tenant_id, cari_id) values ('{B}', '{c_b1}') returning 1) select count(*)::text from i$q$)),
  (1214, 'K2 A super proje_yer INSERT B kiracısına: reddedilir', 'HATA 42501', pg_temp.dene_geri('u_super', $q$with i as (insert into public.proje_yer (tenant_id, proje_id, yer_id) values ('{B}', '{p_b1}', '{y_b1}') returning 1) select count(*)::text from i$q$)),
  (1215, 'K2 A super cari UPDATE: B satırı 0 etkilenir', '0', pg_temp.dene_geri('u_super', $q$with u as (update public.cari set unvan = 'ele gecirildi' where id = '{c_b1}' returning 1) select count(*)::text from u$q$)),
  (1216, 'K2 A super yer DELETE: B satırı 0 etkilenir', '0', pg_temp.dene_geri('u_super', $q$with d as (delete from public.yer where id = '{y_b1}' returning 1) select count(*)::text from d$q$)),
  -- Bileşik FK (postgres olarak; RLS aranmaz): kiracılar arası bağ yapı gereği imkânsız.
  (1220, 'K2 FK: cari_yetkili.cari_id başka kiracının carisi', 'HATA 23503', pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari_yetkili (tenant_id, cari_id) values ('{A}', '{c_b1}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (1221, 'K2 FK: cari_finans.cari_id başka kiracının carisi', 'HATA 23503', pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari_finans (tenant_id, cari_id) values ('{A}', '{c_b1}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (1222, 'K2 FK: cari.ana_cari_id başka kiracının carisi', 'HATA 23503', pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari (tenant_id, unvan, ana_cari_id) values ('{A}', 'x', '{c_b1}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (1223, 'K2 FK: yer.ust_id başka kiracının yeri', 'HATA 23503', pg_temp.dene_geri('u_super', $q$with i as (insert into public.yer (tenant_id, ad, ust_id) values ('{A}', 'x', '{y_b1}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (1224, 'K2 FK: proje_yer.yer_id başka kiracının yeri', 'HATA 23503', pg_temp.dene_geri('u_super', $q$with i as (insert into public.proje_yer (tenant_id, proje_id, yer_id) values ('{A}', '{p_a1}', '{y_b1}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (1225, 'K2 FK: proje_yer.proje_id başka kiracının projesi', 'HATA 23503', pg_temp.dene_geri('u_super', $q$with i as (insert into public.proje_yer (tenant_id, proje_id, yer_id) values ('{A}', '{p_b1}', '{y_a1}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (1226, 'K2 FK: cari_banka ve cari_teminat başka kiracının carisi', 'HATA 23503|HATA 23503',
        pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari_banka (tenant_id, cari_id) values ('{A}', '{c_b1}') returning 1) select count(*)::text from i$q$, 'postgres')
        || '|' || pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari_teminat (tenant_id, cari_id, tur) values ('{A}', '{c_b1}', 'cek') returning 1) select count(*)::text from i$q$, 'postgres')),
  -- Kullanıcı ↔ kiracı tetiği: sorumlu ve bağlı kullanıcı aynı kiracıda olmalı.
  (1230, 'K2 sorumlu_id başka kiracının kullanıcısı: reddedilir', 'HATA 23514', pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari (tenant_id, unvan, sorumlu_id) values ('{A}', 'x', '{v_super}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (1231, 'K2 cari.kullanici_id başka kiracının kullanıcısı: reddedilir', 'HATA 23514', pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari (tenant_id, unvan, kullanici_id) values ('{A}', 'x', '{v_sales}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (1232, 'K2 proje.sorumlu_id başka kiracının kullanıcısı: reddedilir', 'HATA 23514', pg_temp.dene_geri('u_super', $q$with i as (insert into public.proje (tenant_id, ad, sorumlu_id) values ('{A}', 'x', '{v_super}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (1233, 'K2 sorumlu_id aynı kiracının kullanıcısı: kabul', '1', pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari (tenant_id, unvan, sorumlu_id) values ('{A}', 'x', '{u_sales}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (1234, 'K2 cari.kullanici_id kiracı kapsamlı tekil: aynı kullanıcıya ikinci cari reddedilir', 'HATA 23505', pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari (tenant_id, unvan, kullanici_id) values ('{A}', 'x', '{u_kvkk}') returning 1) select count(*)::text from i$q$, 'postgres'));

-- ═════════ K2b · RPC kiracı süzgeci (yetkili çağıran, yabancı ya da var olmayan kimlik) ve argüman doğrulaması ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1301, 'K2b super: cari_finans_oku B kimliği 0 satır', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_oku(array['{c_b1}']::uuid[])$q$)),
  (1302, 'K2b super: cari_finans_oku kendi kimliği 1 satır (kod ve unvan dönüyor)', '1:C-0001:A Cari 1', pg_temp.dene('u_super', $q$select count(*) || ':' || min(kod) || ':' || min(unvan) from public.cari_finans_oku(array['{c_a1}']::uuid[])$q$)),
  (1303, 'K2b super: cari_kimlik_oku B kimliği 0 satır', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_kimlik_oku(array['{c_b1}']::uuid[])$q$)),
  (1304, 'K2b super: cari_risk_ozet_oku B kimliği 0 satır', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_risk_ozet_oku(array['{c_b1}']::uuid[])$q$)),
  (1305, 'K2b super: cari_finans_liste yalnız A (6 cari)', '6', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_liste(200, null)$q$)),
  (1306, 'K2b super: cari_finans_liste hiçbir satırda B kimliği yok', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_liste(200, null) where cari_id = '{c_b1}'$q$)),
  (1307, 'K2b super: cari_blokaj_mi B kimliği NULL', 'NULL', pg_temp.dene('u_super', $q$select public.cari_blokaj_mi('{c_b1}')::text$q$)),
  (1308, 'K2b super: cari_blokaj_mi var olmayan kimlik NULL (B ile AYNI yanıt)', 'NULL', pg_temp.dene('u_super', $q$select public.cari_blokaj_mi('{yok}')::text$q$)),
  (1309, 'K2b super: cari_blokaj_mi kendi carisi false', 'false', pg_temp.dene('u_super', $q$select public.cari_blokaj_mi('{c_a1}')::text$q$)),
  (1310, 'K2b super: cari_banka_oku B carisi 0 satır', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_banka_oku('{c_b1}')$q$)),
  (1311, 'K2b super: cari_teminat_oku B carisi 0 satır', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_teminat_oku('{c_b1}')$q$)),
  (1312, 'K2b super: cari_banka_oku kendi carisi (c_a1: 1 satır, IBAN TAM)', '1:' || pg_temp.s_iban(1), pg_temp.dene('u_super', $q$select count(*) || ':' || min(iban) from public.cari_banka_oku('{c_a1}')$q$)),
  (1320, 'K2b super: cari_finans_yaz B carisi P0002', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_b1}', now(), 30, 'havale', null, false, null, null, null)$q$)),
  (1321, 'K2b super: cari_finans_yaz var olmayan kimlik P0002 (B ile AYNI yanıt)', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{yok}', now(), 30, 'havale', null, false, null, null, null)$q$)),
  (1322, 'K2b super: cari_banka_yaz B carisine ekleme P0002', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_b1}', null, null, 'X', null, repeat('T', 20), 'TRY', false)$q$)),
  (1323, 'K2b super: cari_banka_yaz B carisinin satırını güncelleme P0002', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_b1}', '{bk_b1}', now(), 'X', null, repeat('T', 20), 'TRY', false)$q$)),
  (1324, 'K2b super: cari_banka_yaz BAŞKA carinin satırı (bk_a2, c_a2) kendi cari kimliğiyle (c_a1) verilirse P0002', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a1}', '{bk_a2}', now(), 'X', null, repeat('T', 20), 'TRY', false)$q$)),
  (1325, 'K2b super: cari_banka_sil B satırı P0002', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from (select public.cari_banka_sil('{bk_b1}')) x$q$)),
  (1326, 'K2b super: cari_banka_sil var olmayan kimlik P0002', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from (select public.cari_banka_sil('{yok}')) x$q$)),
  (1327, 'K2b super: cari_teminat_yaz B carisine ekleme P0002', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_b1}', null, null, 'cek', 1, 'TRY', null, null)$q$)),
  (1328, 'K2b super: cari_teminat_yaz B satırını güncelleme P0002', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_b1}', '{tm_b1}', now(), 'cek', 1, 'TRY', null, null)$q$)),
  (1329, 'K2b super: cari_teminat_sil B satırı P0002', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from (select public.cari_teminat_sil('{tm_b1}')) x$q$)),
  (1330, 'K2b super: cari_teminat_yaz BAŞKA carinin satırı (tm_a1, c_a1) c_a3 kimliğiyle P0002', 'HATA P0002', pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_a3}', '{tm_a1}', now(), 'cek', 1, 'TRY', null, null)$q$)),
  -- Argüman doğrulaması: p_limit, dizi, zorunlu NULL.
  (1340, 'K2b liste p_limit NULL', 'HATA 22023', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_liste(null, null)$q$)),
  (1341, 'K2b liste p_limit 0', 'HATA 22023', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_liste(0, null)$q$)),
  (1342, 'K2b liste p_limit -1', 'HATA 22023', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_liste(-1, null)$q$)),
  (1343, 'K2b liste p_limit 201', 'HATA 22023', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_liste(201, null)$q$)),
  (1344, 'K2b liste p_limit 1 ve 200 kabul', '1|6', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_liste(1, null)$q$) || '|' || pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_liste(200, null)$q$)),
  (1345, 'K2b liste sayfalama: sonraki sayfa yalnız büyük kodlar', 'C-0003:C-0004', pg_temp.dene('u_super', $q$select min(kod) || ':' || max(kod) from public.cari_finans_liste(2, 'C-0002')$q$)),
  (1346, 'K2b dizi parametresi NULL (oku, kimlik, risk özeti)', 'HATA 22023|HATA 22023|HATA 22023',
        pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_oku(null)$q$) || '|' || pg_temp.dene('u_super', $q$select count(*)::text from public.cari_kimlik_oku(null)$q$)
        || '|' || pg_temp.dene('u_super', $q$select count(*)::text from public.cari_risk_ozet_oku(null)$q$)),
  (1347, 'K2b dizi parametresi boş (oku, kimlik, risk özeti)', 'HATA 22023|HATA 22023|HATA 22023',
        pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_oku('{}'::uuid[])$q$) || '|' || pg_temp.dene('u_super', $q$select count(*)::text from public.cari_kimlik_oku('{}'::uuid[])$q$)
        || '|' || pg_temp.dene('u_super', $q$select count(*)::text from public.cari_risk_ozet_oku('{}'::uuid[])$q$)),
  (1348, 'K2b dizi parametresi 201 eleman (oku, kimlik, risk özeti)', 'HATA 22023|HATA 22023|HATA 22023',
        pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_oku(array(select gen_random_uuid() from generate_series(1, 201)))$q$)
        || '|' || pg_temp.dene('u_super', $q$select count(*)::text from public.cari_kimlik_oku(array(select gen_random_uuid() from generate_series(1, 201)))$q$)
        || '|' || pg_temp.dene('u_super', $q$select count(*)::text from public.cari_risk_ozet_oku(array(select gen_random_uuid() from generate_series(1, 201)))$q$)),
  (1349, 'K2b dizi parametresi 200 eleman kabul', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.cari_finans_oku(array(select gen_random_uuid() from generate_series(1, 200)))$q$)),
  (1350, 'K2b zorunlu NULL: blokaj_mi, banka_oku, teminat_oku, banka_sil, teminat_sil', 'HATA 22004|HATA 22004|HATA 22004|HATA 22004|HATA 22004',
        pg_temp.dene('u_super', $q$select public.cari_blokaj_mi(null)::text$q$) || '|' || pg_temp.dene('u_super', $q$select count(*)::text from public.cari_banka_oku(null)$q$)
        || '|' || pg_temp.dene('u_super', $q$select count(*)::text from public.cari_teminat_oku(null)$q$)
        || '|' || pg_temp.dene('u_super', $q$select count(*)::text from (select public.cari_banka_sil(null)) x$q$)
        || '|' || pg_temp.dene('u_super', $q$select count(*)::text from (select public.cari_teminat_sil(null)) x$q$)),
  (1351, 'K2b zorunlu NULL: cari_finans_yaz (p_cari_id, p_beklenen, p_blokaj)', 'HATA 22004|HATA 22004|HATA 22004',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz(null, now(), 30, 'havale', null, false, null, null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_a1}', null, 30, 'havale', null, false, null, null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_a1}', now(), 30, 'havale', null, null, null, null, null)$q$)),
  (1352, 'K2b zorunlu NULL: cari_banka_yaz (p_cari_id, p_para, p_birincil; güncellemede p_beklenen)', 'HATA 22004|HATA 22004|HATA 22004|HATA 22004',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz(null, null, null, 'X', null, null, 'TRY', false)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a1}', null, null, 'X', null, null, null, false)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a1}', null, null, 'X', null, null, 'TRY', null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a1}', '{bk_a1}', null, 'X', null, null, 'TRY', false)$q$)),
  (1353, 'K2b zorunlu NULL: cari_teminat_yaz (p_cari_id, p_tur, p_para; güncellemede p_beklenen)', 'HATA 22004|HATA 22004|HATA 22004|HATA 22004',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz(null, null, null, 'cek', null, 'TRY', null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_a1}', null, null, null, null, 'TRY', null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_a1}', null, null, 'cek', null, null, null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_a1}', '{tm_a1}', null, 'cek', null, 'TRY', null, null)$q$));

-- ═════════ K3 · panelsiz, oturumsuz ve rol × RPC matrisi ═════════
-- Her RPC, kapısı kapalı çağırana HER ZAMAN 42501 verir (yabancı ya da var olmayan kimlikle çağrılsa bile: var/yok farkı sızmaz).
create temp table rpc_kalip (ad text primary key, sira int, sql text, kapi text);
insert into rpc_kalip (ad, sira, sql, kapi) values
  ('finans_oku', 1, $q$select count(*)::text from public.cari_finans_oku(array['{c_a1}']::uuid[])$q$, 'okuma'),
  ('finans_liste', 2, $q$select count(*)::text from public.cari_finans_liste(10, null)$q$, 'okuma'),
  ('finans_yaz', 3, $q$select count(*)::text from public.cari_finans_yaz('{c_a1}', now(), 30, 'havale', null, false, null, null, null)$q$, 'yazma'),
  ('blokaj_mi', 4, $q$select public.cari_blokaj_mi('{c_a1}')::text$q$, 'ozet'),
  ('risk_ozet', 5, $q$select count(*)::text from public.cari_risk_ozet_oku(array['{c_a1}']::uuid[])$q$, 'ozet'),
  ('kimlik_oku', 6, $q$select count(*)::text from public.cari_kimlik_oku(array['{c_a1}']::uuid[])$q$, 'okuma'),
  ('banka_oku', 7, $q$select count(*)::text from public.cari_banka_oku('{c_a1}')$q$, 'okuma'),
  ('banka_yaz', 8, $q$select count(*)::text from public.cari_banka_yaz('{c_a1}', null, null, 'Yeni Banka', null, 'TR000000000000000000000001', 'TRY', false)$q$, 'yazma'),
  ('banka_sil', 9, $q$select count(*)::text from (select public.cari_banka_sil('{bk_a1}')) x$q$, 'yazma'),
  ('teminat_oku', 10, $q$select count(*)::text from public.cari_teminat_oku('{c_a1}')$q$, 'okuma'),
  ('teminat_yaz', 11, $q$select count(*)::text from public.cari_teminat_yaz('{c_a1}', null, null, 'cek', 5, 'TRY', null, null)$q$, 'yazma'),
  ('teminat_sil', 12, $q$select count(*)::text from (select public.cari_teminat_sil('{tm_a1}')) x$q$, 'yazma');

-- Kapı oracle'ı (plan §5; 1a tohumundan elle çıkarıldı): okuma = super_admin, admin, muhasebe, onayla'lı firma rolü; yazma = super_admin, admin, onayla'lı firma rolü;
-- özet (cari.gor) = super_admin, admin, sales, cari'ye eşlenen alanı görebilen firma rolleri (teknisyen, onayci).
create temp table kapi_oracle (kim text, kapi text);
insert into kapi_oracle (kim, kapi) values
  ('u_super', 'okuma'), ('u_admin', 'okuma'), ('u_muh', 'okuma'), ('u_onay', 'okuma'),
  ('u_super', 'yazma'), ('u_admin', 'yazma'), ('u_onay', 'yazma'),
  ('u_super', 'ozet'), ('u_admin', 'ozet'), ('u_sales', 'ozet'), ('u_firma', 'ozet'), ('u_onay', 'ozet');

create function pg_temp.rpc_dizgesi(p_kim text, p_beklenen boolean) returns text language plpgsql as $f$
declare
  v text := '';
  k record;
  s text;
begin
  for k in select ad, sql, kapi from pg_temp.rpc_kalip order by sira loop
    if p_beklenen then
      s := case when exists (select 1 from pg_temp.kapi_oracle o where o.kim = p_kim and o.kapi = k.kapi) then 'OK' else 'HATA 42501' end;
    else
      s := pg_temp.dene_geri(p_kim, k.sql);
      -- Kapı sınıfı: yalnız 42501 "kapıdan geçemedi"; başka her sonuç (başarı, 40001 belirteç, P0002 kayıt) kapıdan geçmiştir.
      s := case when s = 'HATA 42501' then s else 'OK' end;
    end if;
    v := v || case when v = '' then '' else ' ' end || k.ad || '=' || s;
  end loop;
  return v;
end
$f$;

do $do$
declare
  u text;
  n int := 0;
begin
  foreach u in array array['u_super', 'u_admin', 'u_sales', 'u_firma', 'u_onay', 'u_mod', 'u_wh', 'u_viewer', 'u_user', 'u_muh', 'u_yetim'] loop
    n := n + 1;
    insert into sonuc (sira, etiket, beklenen, gozlenen)
    values (1400 + n, 'K3 rol × RPC matrisi: ' || u, pg_temp.rpc_dizgesi(u, true), pg_temp.rpc_dizgesi(u, false));
  end loop;
end
$do$;

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1420, 'K3 oturumsuz (authenticated, sub yok): 12 RPC hepsi 42501', '12',
        (select count(*)::text from pg_temp.rpc_kalip r where pg_temp.dene_geri(null, r.sql) = 'HATA 42501')),
  (1421, 'K3 anon: 12 RPC hepsi 42501 (EXECUTE yok)', '12',
        (select count(*)::text from pg_temp.rpc_kalip r where pg_temp.dene_geri('u_super', r.sql, 'anon') = 'HATA 42501')),
  (1422, 'K3 yetkisiz çağıran YABANCI kimlikle de 42501 alır (var/yok farkı sızmaz): sales, finans RPC (B kimliği)', 'HATA 42501|HATA 42501|HATA 42501',
        pg_temp.dene_geri('u_sales', $q$select count(*)::text from public.cari_finans_oku(array['{c_b1}']::uuid[])$q$)
        || '|' || pg_temp.dene_geri('u_sales', $q$select count(*)::text from public.cari_finans_yaz('{yok}', now(), 30, 'havale', null, false, null, null, null)$q$)
        || '|' || pg_temp.dene_geri('u_sales', $q$select count(*)::text from public.cari_banka_oku('{c_b1}')$q$)),
  (1423, 'K3 cari_blokaj_mi yetkisiz (muhasebe: cari.gor yok) yabancı kimlikle 42501, NULL değil', 'HATA 42501',
        pg_temp.dene_geri('u_muh', $q$select public.cari_blokaj_mi('{c_b1}')::text$q$)),
  (1424, 'K3 user (panelsiz): 9 tabloda 0 satır (finans üçlüsü 42501)', '0|0|0|0|0|0|HATA 42501|HATA 42501|HATA 42501',
        pg_temp.dene('u_user', $q$select count(*)::text from public.cari$q$) || '|' || pg_temp.dene('u_user', $q$select count(*)::text from public.cari_yetkili$q$)
        || '|' || pg_temp.dene('u_user', $q$select count(*)::text from public.cari_adres$q$) || '|' || pg_temp.dene('u_user', $q$select count(*)::text from public.yer$q$)
        || '|' || pg_temp.dene('u_user', $q$select count(*)::text from public.proje$q$) || '|' || pg_temp.dene('u_user', $q$select count(*)::text from public.proje_yer$q$)
        || '|' || pg_temp.dene('u_user', $q$select count(*)::text from public.cari_finans$q$) || '|' || pg_temp.dene('u_user', $q$select count(*)::text from public.cari_banka$q$)
        || '|' || pg_temp.dene('u_user', $q$select count(*)::text from public.cari_teminat$q$)),
  (1425, 'K3 anon: 9 tablo doğrudan okuma 42501', '9',
        (select count(*)::text from unnest(array['cari', 'cari_finans', 'cari_yetkili', 'cari_adres', 'cari_banka', 'cari_teminat', 'yer', 'proje', 'proje_yer']) t
          where pg_temp.dene('u_super', 'select count(*)::text from public.' || t, 'anon') = 'HATA 42501'));

-- ═════════ K4 · finans gizleme ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1501, 'K4 sales/moderator/warehouse/viewer/user: finans üçlüsü doğrudan okuma 42501', '15',
        (select count(*)::text from (values ('u_sales'), ('u_mod'), ('u_wh'), ('u_viewer'), ('u_user')) k (kim)
          cross join (values ('cari_finans'), ('cari_banka'), ('cari_teminat')) t (ad)
         where pg_temp.dene(k.kim, 'select count(*)::text from public.' || t.ad) = 'HATA 42501')),
  (1502, 'K4 muhasebe: finans üçlüsü doğrudan okuma de 42501 (okuma RPC ile)', '3',
        (select count(*)::text from (values ('cari_finans'), ('cari_banka'), ('cari_teminat')) t (ad)
         where pg_temp.dene('u_muh', 'select count(*)::text from public.' || t.ad) = 'HATA 42501')),
  (1503, 'K4 admin ve super_admin finans üçlüsünü doğrudan da okuyamaz (tek yol RPC)', '6',
        (select count(*)::text from (values ('u_super'), ('u_admin')) k (kim) cross join (values ('cari_finans'), ('cari_banka'), ('cari_teminat')) t (ad)
         where pg_temp.dene(k.kim, 'select count(*)::text from public.' || t.ad) = 'HATA 42501')),
  (1504, 'K4 sales finans yazma RPC 42501 (yaz ve sil, banka ve teminat)', '5',
        (select count(*)::text from rpc_kalip r where r.kapi = 'yazma' and pg_temp.dene_geri('u_sales', r.sql) = 'HATA 42501')),
  (1505, 'K4 sales özet RPC çalışır: blokaj_mi false, risk_ozet 1 satır', 'false|1',
        pg_temp.dene('u_sales', $q$select public.cari_blokaj_mi('{c_a1}')::text$q$) || '|' || pg_temp.dene('u_sales', $q$select count(*)::text from public.cari_risk_ozet_oku(array['{c_a1}']::uuid[])$q$)),
  (1506, 'K4 sales risk özeti yalnız (cari_id, risk_limiti, kullanim_orani) döndürür: sütun sayısı 3, kullanim_orani NULL', '3|NULL',
        pg_temp.dene('u_sales', $q$select (select count(*) from jsonb_object_keys((select to_jsonb(r) from public.cari_risk_ozet_oku(array['{c_a1}']::uuid[]) r limit 1)))::text$q$)
        || '|' || pg_temp.dene('u_sales', $q$select (select kullanim_orani from public.cari_risk_ozet_oku(array['{c_a1}']::uuid[]))::text$q$)),
  (1507, 'K4 muhasebe okur (finans_oku 1 satır) ama yazamaz', '1|HATA 42501',
        pg_temp.dene('u_muh', $q$select count(*)::text from public.cari_finans_oku(array['{c_a1}']::uuid[])$q$) || '|'
        || pg_temp.dene_geri('u_muh', $q$select count(*)::text from public.cari_finans_yaz('{c_a1}', now(), 30, 'havale', null, false, null, null, null)$q$)),
  -- p_beklenen gerçek belirteçtir (carinin finans satırının updated_at'i, mikrosaniyesiyle): now() yazılsaydı her çağrı 40001 olurdu.
  (1508, 'K4 admin ve super_admin finans yazar (cari_finans_yaz 1 satır döner)', '1|1',
        pg_temp.dene_geri('u_super', format($q$select count(*)::text from public.cari_finans_yaz('{c_a1}', %s, 30, 'havale', null, false, null, null, null)$q$, pg_temp.upd_f('c_a1'))) || '|'
        || pg_temp.dene_geri('u_admin', format($q$select count(*)::text from public.cari_finans_yaz('{c_a1}', %s, 30, 'havale', null, false, null, null, null)$q$, pg_temp.upd_f('c_a1')))),
  (1509, 'K4 yalnız onayla taşıyan firma rolü (u_onay) hem okur hem yazar (onayla genel bayrak, bilinçli)', '1|1',
        pg_temp.dene_geri('u_onay', $q$select count(*)::text from public.cari_finans_oku(array['{c_a1}']::uuid[])$q$) || '|'
        || pg_temp.dene_geri('u_onay', format($q$select count(*)::text from public.cari_finans_yaz('{c_a1}', %s, 45, 'cek', 100, true, 'neden', 'M1', 'T1')$q$, pg_temp.upd_f('c_a1')))),
  (1510, 'K4 cari üzerinde finans kolonları YOK (vade, ödeme, risk, blokaj, muhasebe kodu, tevkifat)', '0',
        pg_temp.dene('u_super', $q$select count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'cari' and column_name in ('tevkifat', 'vade_gun', 'vade', 'odeme', 'risk', 'risk_limiti', 'blokaj', 'blokaj_neden', 'muhasebe_kodu', 'bakiye')$q$, 'postgres')),
  (1511, 'K4 tevkifat yalnız cari_finans''ta', 'cari_finans',
        pg_temp.dene('u_super', $q$select string_agg(table_name, ',' order by table_name) from information_schema.columns where table_schema = 'public' and column_name = 'tevkifat' and table_name like 'cari%'$q$, 'postgres')),
  (1512, 'K4 cari.kod INSERT ve UPDATE grant dışı (super_admin bile 42501)', 'HATA 42501|HATA 42501',
        pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari (tenant_id, unvan, kod) values ('{A}', 'x', 'C-7777') returning 1) select count(*)::text from i$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$with u as (update public.cari set kod = 'C-7778' where id = '{c_a3}' returning 1) select count(*)::text from u$q$)),
  (1513, 'K4 cari.kullanici_id INSERT ve UPDATE grant dışı', 'HATA 42501|HATA 42501',
        pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari (tenant_id, unvan, kullanici_id) values ('{A}', 'x', '{u_sales}') returning 1) select count(*)::text from i$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$with u as (update public.cari set kullanici_id = '{u_sales}' where id = '{c_a3}' returning 1) select count(*)::text from u$q$)),
  (1514, 'K4 proje.kod UPDATE grant dışı', 'HATA 42501',
        pg_temp.dene_geri('u_super', $q$with u as (update public.proje set kod = 'P-7777' where id = '{p_a1}' returning 1) select count(*)::text from u$q$)),
  (1515, 'K4 cari_blokaj_mi dönüş türü boolean', 'boolean', (select prorettype::regtype::text from pg_proc where proname = 'cari_blokaj_mi' and pronamespace = 'public'::regnamespace)),
  (1516, 'K4 cari_risk_ozet_oku imza ve dönüş sütun kümesi SABİT', 'p_cari_idler uuid[]|TABLE(cari_id uuid, risk_limiti numeric, kullanim_orani integer)',
        (select pg_get_function_arguments(oid) || '|' || pg_get_function_result(oid) from pg_proc where proname = 'cari_risk_ozet_oku' and pronamespace = 'public'::regnamespace)),
  (1517, 'K4 cari_risk_ozet_oku proargnames', '{p_cari_idler,cari_id,risk_limiti,kullanim_orani}',
        (select proargnames::text from pg_proc where proname = 'cari_risk_ozet_oku' and pronamespace = 'public'::regnamespace));

-- Permissive politika ve grant EKLENSE BİLE restrictive yasak tutar (ALT-173 emsali): postgres olarak ekle, ölç, geri al.
create function pg_temp.restrictive_olcum() returns text language plpgsql as $f$
declare
  v text;
begin
  execute 'grant select on public.cari_banka to authenticated';
  execute 'create policy gecici_izin on public.cari_banka for select to authenticated using (true)';
  v := pg_temp.dene('u_super', $q$select count(*)::text from public.cari_banka$q$);
  execute 'drop policy gecici_izin on public.cari_banka';
  execute 'revoke select on public.cari_banka from authenticated';
  return v;
end
$f$;
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1520, 'K4 cari_banka: permissive using(true) politikası ve SELECT grant''i eklense bile restrictive tutar: 0 satır', '0', pg_temp.restrictive_olcum()),
  (1521, 'K4 geri alındı: authenticated cari_banka SELECT grant''i yeniden yok', 'auth=00000,diger=false', substring(pg_temp.tablo_acl('public.cari_banka') from 'auth=.*'));

-- ═════════ K5 · kod sayacı: C-0001, P-0001, Y-0001 ═════════
-- Taze kiracılar: C (200 cari), D (9 hane sınırı), E (C-9999 sonrası C-10000), F (verilmiş kod). Fixture oturumsuz yazılır (önceki ölçümlerin claim'i silinir).
select set_config('request.jwt.claims', '', true) is not null as claim_temiz;
insert into public.cari (tenant_id, unvan) select pg_temp.k('C'), 'k5-' || g from generate_series(1, 200) g;
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1601, 'K5 200 ardışık cari: kodlar C-0001..C-0200, tekil, boşluksuz', '200:200:C-0001:C-0200:200',
        (select count(*) || ':' || count(distinct kod) || ':' || min(kod) || ':' || max(kod) || ':' || count(*) filter (where kod = 'C-' || lpad(substr(unvan, 4), 4, '0'))
           from public.cari where tenant_id = pg_temp.k('C'))),
  (1602, 'K5 sayaç son = 200', '200', (select son::text from public.erp_sayac where tenant_id = pg_temp.k('C') and tur = 'cari')),
  (1603, 'K5 kiracılar bağımsız: A carileri C-0001..C-0006, B carisi C-0001', 'C-0001:C-0006|C-0001',
        (select min(kod) || ':' || max(kod) from public.cari where tenant_id = pg_temp.k('A')) || '|' || (select kod from public.cari where tenant_id = pg_temp.k('B'))),
  (1604, 'K5 proje ve yer sayaçları ayrı: A projeleri P-0001..P-0002, yerleri Y-0001..Y-0003', 'P-0001:P-0002|Y-0001:Y-0003',
        (select min(kod) || ':' || max(kod) from public.proje where tenant_id = pg_temp.k('A')) || '|' || (select min(kod) || ':' || max(kod) from public.yer where tenant_id = pg_temp.k('A'))),
  (1605, 'K5 CHECK ihlalinde yazım düşer ve sayaç artmaz: ihlalden sonra sayaç hâlâ 200', 'cari_unvan_ck|200',
        (select pg_temp.kisit($q$insert into public.cari (tenant_id, unvan) values ('{C}', '')$q$) || '|' || (select son::text from public.erp_sayac where tenant_id = pg_temp.k('C') and tur = 'cari'))
        ) ;

-- K5 devam: ihlalden sonra sayaç boşluk bırakmaz; 9 hane sınırı; 5 haneli sayı (lpad kesmesi); verilmiş kod.
insert into public.cari (tenant_id, unvan) values (pg_temp.k('C'), 'k5-201');
insert into public.erp_sayac (tenant_id, tur, son) values (pg_temp.k('D'), 'cari', 999999999), (pg_temp.k('E'), 'cari', 9998);
insert into public.cari (tenant_id, unvan) select pg_temp.k('E'), 'e' || g from generate_series(1, 3) g;
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1606, 'K5 ihlalden sonraki ekleme C-0201 (boşluk yok)', 'C-0201', (select kod from public.cari where tenant_id = pg_temp.k('C') and unvan = 'k5-201')),
  (1607, 'K5 9 hane aşımı: açık hata 23514 ve ileti, sayaç artmaz', 'HATA 23514: kod sayaci 9 hane sinirini asti|999999999',
        pg_temp.dene_geri_mesaj(null, $q$insert into public.cari (tenant_id, unvan) values ('{D}', 'dokuz hane')$q$, 'postgres')
        || '|' || (select son::text from public.erp_sayac where tenant_id = pg_temp.k('D') and tur = 'cari')),
  (1608, 'K5 5 haneli sayı kesilmez (lpad tuzağı): C-9999, C-10000, C-10001', 'C-9999,C-10000,C-10001',
        (select string_agg(kod, ',' order by unvan) from public.cari where tenant_id = pg_temp.k('E'))),
  (1609, 'K5 kod UPDATE ile değişmez', 'HATA 23514', pg_temp.zincir(array[$q$update public.cari set kod = 'C-0099' where id = '{c_a3}'$q$])),
  (1610, 'K5 verilmiş kod biçimsiz: C-12 / X-0001 / c-0001 / 10 haneli C-1234567890 hepsi 23514 (22003 taşması DEĞİL)', 'HATA 23514|HATA 23514|HATA 23514|HATA 23514',
        pg_temp.zincir(array[$q$insert into public.cari (tenant_id, unvan, kod) values ('{F}', 'x', 'C-12')$q$])
        || '|' || pg_temp.zincir(array[$q$insert into public.cari (tenant_id, unvan, kod) values ('{F}', 'x', 'X-0001')$q$])
        || '|' || pg_temp.zincir(array[$q$insert into public.cari (tenant_id, unvan, kod) values ('{F}', 'x', 'c-0001')$q$])
        || '|' || pg_temp.zincir(array[$q$insert into public.cari (tenant_id, unvan, kod) values ('{F}', 'x', 'C-1234567890')$q$])),
  (1611, 'K5 proje ve yer için de biçim zorunlu (P-12, Y-1)', 'HATA 23514|HATA 23514',
        pg_temp.zincir(array[$q$insert into public.proje (tenant_id, ad, kod) values ('{F}', 'x', 'P-12')$q$])
        || '|' || pg_temp.zincir(array[$q$insert into public.yer (tenant_id, ad, kod) values ('{F}', 'x', 'Y-1')$q$]));

insert into public.cari (tenant_id, unvan, kod) values (pg_temp.k('F'), 'f-verilmis', 'C-0050');
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1612, 'K5 verilmiş kod korunur ve sayaç ona yükselir (C-0050, son 50)', 'C-0050:50',
        (select c.kod || ':' || s.son from public.cari c join public.erp_sayac s on s.tenant_id = c.tenant_id and s.tur = 'cari' where c.tenant_id = pg_temp.k('F') and c.unvan = 'f-verilmis'));
insert into public.cari (tenant_id, unvan) values (pg_temp.k('F'), 'f-otomatik');
insert into public.cari (tenant_id, unvan, kod) values (pg_temp.k('F'), 'f-dusuk', 'C-0010');
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1613, 'K5 verilmiş koddan sonra otomatik kod C-0051', 'C-0051', (select kod from public.cari where tenant_id = pg_temp.k('F') and unvan = 'f-otomatik')),
  (1614, 'K5 sayaçtan DÜŞÜK verilmiş kod sayacı geri çekmez (greatest): son 51', '51',
        (select son::text from public.erp_sayac where tenant_id = pg_temp.k('F') and tur = 'cari')),
  (1615, 'K5 verilmiş kodun kopyası kiracı içinde tekil (23505)', 'cari_tenant_kod_uq',
        pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, kod) values ('{F}', 'kopya', 'C-0050')$q$));

-- ═════════ K6 · ağaç döngüsü (cari.ana_cari_id, yer.ust_id) ve silme davranışı (tek bağlantı; iki bağlantılı kilit kolu TS testinde) ═════════
create function pg_temp.cascade_say(p_ne text) returns text language plpgsql as $f$
declare
  v_once text;
  v_sonra text;
begin
  perform set_config('request.jwt.claims', '', true);
  begin
    if p_ne = 'cari' then
      select (select count(*) from public.cari_finans where cari_id = pg_temp.k('c_a2')) || ',' || (select count(*) from public.cari_yetkili where cari_id = pg_temp.k('c_a2'))
             || ',' || (select count(*) from public.cari_banka where cari_id = pg_temp.k('c_a2')) into v_once;
      delete from public.cari where id = pg_temp.k('c_a2');
      select (select count(*) from public.cari_finans where cari_id = pg_temp.k('c_a2')) || ',' || (select count(*) from public.cari_yetkili where cari_id = pg_temp.k('c_a2'))
             || ',' || (select count(*) from public.cari_banka where cari_id = pg_temp.k('c_a2')) into v_sonra;
    else
      select (select count(*) from public.proje_yer where proje_id = pg_temp.k('p_a1')) into v_once;
      delete from public.proje where id = pg_temp.k('p_a1');
      select (select count(*) from public.proje_yer where proje_id = pg_temp.k('p_a1')) into v_sonra;
    end if;
    raise exception 'geri al' using errcode = 'P9999';
  exception when sqlstate 'P9999' then
    return v_once || '>' || v_sonra;
  end;
end
$f$;

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1701, 'K6 cari kendi kendinin üstü: reddedilir', 'HATA 23514', pg_temp.zincir(array[$q$update public.cari set ana_cari_id = id where id = '{c_a3}'$q$])),
  (1702, 'K6 cari iki düğümlü döngü (c_a2 zaten c_a1''in altında; c_a1''i c_a2''nin altına koy)', 'HATA 23514', pg_temp.zincir(array[$q$update public.cari set ana_cari_id = '{c_a2}' where id = '{c_a1}'$q$])),
  (1703, 'K6 cari üç düğümlü döngü (c_a3 → c_a2 → c_a1 → c_a3)', 'HATA 23514',
        pg_temp.zincir(array[$q$update public.cari set ana_cari_id = '{c_a2}' where id = '{c_a3}'$q$, $q$update public.cari set ana_cari_id = '{c_a3}' where id = '{c_a1}'$q$])),
  (1704, 'K6 cari geçerli taşıma kabul (c_a3 → c_a2, sonra c_a3 → c_a1)', 'KABUL',
        pg_temp.zincir(array[$q$update public.cari set ana_cari_id = '{c_a2}' where id = '{c_a3}'$q$, $q$update public.cari set ana_cari_id = '{c_a1}' where id = '{c_a3}'$q$])),
  (1705, 'K6 yer kendi kendinin üstü: reddedilir', 'HATA 23514', pg_temp.zincir(array[$q$update public.yer set ust_id = id where id = '{y_a3}'$q$])),
  (1706, 'K6 yer iki düğümlü döngü (y_a2 zaten y_a1''in altında)', 'HATA 23514', pg_temp.zincir(array[$q$update public.yer set ust_id = '{y_a2}' where id = '{y_a1}'$q$])),
  (1707, 'K6 yer üç düğümlü döngü (y_a3 → y_a2 → y_a1 → y_a3)', 'HATA 23514',
        pg_temp.zincir(array[$q$update public.yer set ust_id = '{y_a2}' where id = '{y_a3}'$q$, $q$update public.yer set ust_id = '{y_a3}' where id = '{y_a1}'$q$])),
  (1708, 'K6 yer geçerli taşıma kabul', 'KABUL', pg_temp.zincir(array[$q$update public.yer set ust_id = '{y_a2}' where id = '{y_a3}'$q$])),
  (1709, 'K6 yer: içinde yer olan yer silinmez (FK RESTRICT)', 'HATA 23503', pg_temp.zincir(array[$q$delete from public.yer where id = '{y_a1}'$q$])),
  (1710, 'K6 yer: projesi olan yer silinmez (proje_yer FK RESTRICT)', 'HATA 23503', pg_temp.zincir(array[$q$delete from public.yer where id = '{y_a3}'$q$])),
  (1711, 'K6 yer: boş yer silinebilir', 'KABUL', pg_temp.zincir(array[$q$delete from public.yer where id = '{y_a2}'$q$])),
  (1712, 'K6 cari: alt carisi olan cari silinmez (ana_cari FK, CASCADE yok)', 'HATA 23503', pg_temp.zincir(array[$q$delete from public.cari where id = '{c_a1}'$q$])),
  (1713, 'K6 cari silinince finans, yetkili, banka satırları düşer (CASCADE): 1,1,1 → 0,0,0', '1,1,1>0,0,0', pg_temp.cascade_say('cari')),
  (1714, 'K6 proje silinince proje_yer satırları düşer: 1 → 0', '1>0', pg_temp.cascade_say('proje')),
  (1715, 'K6 ağaç tetiği kiracı kapısı: yabancı kiracıya yazan oturum 42501 alır (kilit almadan)', 'HATA 42501',
        pg_temp.dene_geri('u_super', $q$with i as (insert into public.cari (tenant_id, unvan, ana_cari_id) values ('{B}', 'x', '{c_b1}') returning 1) select count(*)::text from i$q$)),
  (1716, 'K6 yer ağaç tetiği kiracı kapısı: yabancı kiracı 42501', 'HATA 42501',
        pg_temp.dene_geri('u_super', $q$with i as (insert into public.yer (tenant_id, ad, ust_id) values ('{B}', 'x', '{y_b1}') returning 1) select count(*)::text from i$q$));

-- ═════════ K7 · proje durum geçişi: 4 × 4 = 16 çift (yalnız kazanildi'dan çıkış yasak: yasak 3, izinli 13) ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen)
select 1800 + row_number() over (order by e.eski, e.yeni)::int,
       'K7 durum ' || e.eski || ' -> ' || e.yeni,
       case when e.eski = 'kazanildi' and e.yeni <> 'kazanildi' then 'HATA 23514' else 'KABUL' end,
       pg_temp.zincir(array[
         format('update public.proje set durum = %L where id = ''{p_a1}''', e.eski),
         format('update public.proje set durum = %L where id = ''{p_a1}''', e.yeni)])
  from (select a.durum as eski, b.durum as yeni
          from (values ('acik'), ('kazanildi'), ('kaybedildi'), ('iptal')) a (durum)
          cross join (values ('acik'), ('kazanildi'), ('kaybedildi'), ('iptal')) b (durum)) e;

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1820, 'K7 satışçı (RLS yoluyla) kazanildi -> acik: reddedilir', 'HATA 23514', pg_temp.dene_geri('u_sales', $q$with u as (update public.proje set durum = 'acik' where id = '{p_a2}' returning 1) select count(*)::text from u$q$)),
  (1821, 'K7 satışçı kazanildi -> kazanildi (aynı değer): kabul', '1', pg_temp.dene_geri('u_sales', $q$with u as (update public.proje set durum = 'kazanildi' where id = '{p_a2}' returning 1) select count(*)::text from u$q$)),
  (1822, 'K7 satışçı acik -> kazanildi: kabul', '1', pg_temp.dene_geri('u_sales', $q$with u as (update public.proje set durum = 'kazanildi' where id = '{p_a1}' returning 1) select count(*)::text from u$q$)),
  (1823, 'K7 kazanildi dışı durumlar serbest dolaşır: kaybedildi -> acik -> iptal -> acik', 'KABUL',
        pg_temp.zincir(array[$q$update public.proje set durum = 'kaybedildi' where id = '{p_a1}'$q$, $q$update public.proje set durum = 'acik' where id = '{p_a1}'$q$, $q$update public.proje set durum = 'iptal' where id = '{p_a1}'$q$, $q$update public.proje set durum = 'acik' where id = '{p_a1}'$q$])),
  (1824, 'K7 tenant_id değiştirilemez (tetik)', 'HATA 23514', pg_temp.zincir(array[$q$update public.proje set tenant_id = '{B}' where id = '{p_a1}'$q$])),
  (1825, 'K7 istemci tenant_id UPDATE grant''i yok (42501)', 'HATA 42501', pg_temp.dene_geri('u_super', $q$with u as (update public.proje set tenant_id = '{B}' where id = '{p_a1}' returning 1) select count(*)::text from u$q$));

-- ═════════ K8 · iyimser kilit (tek bağlantı kolu): p_beklenen milisaniyeye kırpılarak karşılaştırılır ═════════
-- Fixture: c_k8 finans, bk_k8 ve tm_k8 satırlarının updated_at'i SABİT 2026-01-01 00:00:00.123456+00 (mikrosaniyeli). JS belirteci milisaniyedir (.123).
create function pg_temp.k8_zincir() returns text language plpgsql as $f$
declare
  v_sonuc text := '';
  v_c uuid := pg_temp.k('c_k8');
  v_u uuid := pg_temp.k('u_super');
  v_eski timestamptz;
  v_yeni timestamptz;
begin
  begin
    select f.updated_at into v_eski from public.cari_finans f where f.cari_id = v_c;
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_u, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select r.updated_at into v_yeni from public.cari_finans_yaz(v_c, v_eski, 10, 'cek', null, false, null, null, null) r;
    v_sonuc := 'ilk=OK';
    begin
      perform r.cari_id from public.cari_finans_yaz(v_c, v_eski, 11, 'cek', null, false, null, null, null) r;
      v_sonuc := v_sonuc || ',eski_belirtec=KABUL';
    exception when others then
      v_sonuc := v_sonuc || ',eski_belirtec=HATA ' || sqlstate;
    end;
    perform r.cari_id from public.cari_finans_yaz(v_c, v_yeni, 12, 'cek', null, false, null, null, null) r;
    v_sonuc := v_sonuc || ',yeni_belirtec=OK';
    raise exception 'geri al' using errcode = 'P9999';
  exception when sqlstate 'P9999' then
    return v_sonuc;
  end;
end
$f$;

create function pg_temp.k8_birincil() returns text language plpgsql as $f$
declare
  v_sonuc text;
  v_c uuid := pg_temp.k('c_a1');
  v_u uuid := pg_temp.k('u_super');
begin
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_u, 'role', 'authenticated')::text, true);
    set local role authenticated;
    perform r.id from public.cari_banka_yaz(v_c, null, null, 'Yeni Birincil', null, repeat('T', 20), 'TRY', true) r;
    reset role;
    v_sonuc := 'bk_a1=' || (select birincil::text from public.cari_banka where id = pg_temp.k('bk_a1'))
            || ',birincil_toplam=' || (select count(*) from public.cari_banka where cari_id = v_c and birincil);
    raise exception 'geri al' using errcode = 'P9999';
  exception when sqlstate 'P9999' then
    return v_sonuc;
  end;
end
$f$;

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1901, 'K8 finans: p_beklenen milisaniyeye kırpılmış (JS belirteci) kabul', '1',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_k8}', '2026-01-01 00:00:00.123+00'::timestamptz, 10, 'cek', null, false, null, null, null)$q$)),
  (1902, 'K8 finans: bir milisaniye ilerisi (.124) 40001', 'HATA 40001',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_k8}', '2026-01-01 00:00:00.124+00'::timestamptz, 10, 'cek', null, false, null, null, null)$q$)),
  (1903, 'K8 finans: tam mikrosaniyeli belirteç kabul', '1',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_k8}', '2026-01-01 00:00:00.123456+00'::timestamptz, 10, 'cek', null, false, null, null, null)$q$)),
  (1904, 'K8 finans: .122999 (ms kırpılınca .122) 40001', 'HATA 40001',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_k8}', '2026-01-01 00:00:00.122999+00'::timestamptz, 10, 'cek', null, false, null, null, null)$q$)),
  (1905, 'K8 finans: eski belirteç yazmadan sonra 40001, yeni belirteç kabul', 'ilk=OK,eski_belirtec=HATA 40001,yeni_belirtec=OK', pg_temp.k8_zincir()),
  (1906, 'K8 banka: ms belirteci kabul, .124 40001', '1|HATA 40001',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_k8}', '{bk_k8}', '2026-01-01 00:00:00.123+00'::timestamptz, 'Banka K8', null, repeat('T', 20), 'TRY', false)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_k8}', '{bk_k8}', '2026-01-01 00:00:00.124+00'::timestamptz, 'Banka K8', null, repeat('T', 20), 'TRY', false)$q$)),
  (1907, 'K8 teminat: ms belirteci kabul, .124 40001', '1|HATA 40001',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_k8}', '{tm_k8}', '2026-01-01 00:00:00.123+00'::timestamptz, 'nakit', 5, 'TRY', null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_k8}', '{tm_k8}', '2026-01-01 00:00:00.124+00'::timestamptz, 'nakit', 5, 'TRY', null, null)$q$)),
  (1908, 'K8 banka: yeni birincil eklenince eskisi düşer, cari başına tek birincil kalır', 'bk_a1=false,birincil_toplam=1', pg_temp.k8_birincil()),
  (1909, 'K8 banka: cari başına tek birincil sonrası (kısmi tekil indeks) ikinci birincil doğrudan yazımda reddedilir', 'cari_banka_birincil_uq',
        pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, banka, iban, birincil) values ('{A}', '{c_a1}', 'ikinci birincil', repeat('T', 15), true)$q$));

-- ═════════ K9 · KVKK: anonymize_user_personal_data (GERÇEK gövde, kopya tablolarda): kuru çalışma yazmaz, gerçek çalışma ERP bağlarını koparır ═════════
-- Ön durum (fixture): u_kvkk: cari c_x.kullanici_id, 2 kullanici_tercih, 1 user_addresses, 2 sipariş (11 yıllık + yeni); u_kvkk2: c_y, 1 tercih, 1 adres.
create function pg_temp.k9_calistir(p_kim text, p_hedef text, p_kuru boolean) returns jsonb language plpgsql as $f$
declare
  v_uid uuid := pg_temp.k(p_kim);
  v_hedef uuid := pg_temp.k(p_hedef);
  v jsonb;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    v := public.anonymize_user_personal_data(v_hedef, null, p_kuru);
  exception when others then
    reset role;
    return jsonb_build_object('hata', sqlstate);
  end;
  reset role;
  return v;
end
$f$;

-- Sipariş sayımı yardımcıda: kapı, sonuç ifadesinin METNİNDE kişisel alan adı (customer_name) arar; yardımcı gövdesi (dollar-quote) masumdur.
create function pg_temp.k9_siparis_say() returns text language sql as $f$
  select (select count(*)::text from public.venthub_orders where user_id = pg_temp.k('u_kvkk') and created_at < now() - interval '10 years' and customer_name = '[ANONİMLEŞTİRİLDİ]')
         || '|' || (select count(*)::text from public.venthub_orders where user_id = pg_temp.k('u_kvkk') and customer_name = pg_temp.s_ad(2))
$f$;

create temp table k9_kuru as select pg_temp.k9_calistir('u_admin', 'u_kvkk', true) as r;
create temp table k9_yetkisiz as select pg_temp.k9_calistir('u_sales', 'u_kvkk', true) as r;
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2001, 'K9 admin olmayan (sales) çağrı reddedilir (kapı eski gövdede, değişmedi)', 'P0001', (select r ->> 'hata' from k9_yetkisiz)),
  (2002, 'K9 kuru çalışma raporu: kullanici_tercih 2, bag_koparilan.cari_kullanici_id 1, dry_run true, uygulandi false',
        '2|1|true|false',
        (select (r -> 'silinen' ->> 'kullanici_tercih') || '|' || (r -> 'bag_koparilan' ->> 'cari_kullanici_id') || '|' || (r ->> 'dry_run') || '|' || (r ->> 'uygulandi') from k9_kuru)),
  (2003, 'K9 kuru çalışma YAZMAZ: tercih 2, c_x bağı duruyor', '2|1',
        (select count(*)::text from public.kullanici_tercih where kullanici_id = pg_temp.k('u_kvkk')) || '|'
        || (select count(*)::text from public.cari where id = pg_temp.k('c_x') and kullanici_id = pg_temp.k('u_kvkk'))),
  (2004, 'K9 eski rapor anahtarları durur (silinen.user_addresses 1, anonimlestirilen.venthub_orders 1, saklanan.venthub_orders 1)', '1|1|1',
        (select (r -> 'silinen' ->> 'user_addresses') || '|' || (r -> 'anonimlestirilen' ->> 'venthub_orders') || '|' || (r -> 'saklanan' ->> 'venthub_orders') from k9_kuru));

create temp table k9_gercek as select pg_temp.k9_calistir('u_admin', 'u_kvkk', false) as r;
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2005, 'K9 gerçek çalışma raporu: uygulandi true, kullanici_tercih 2, bag_koparilan 1', 'true|2|1',
        (select (r ->> 'uygulandi') || '|' || (r -> 'silinen' ->> 'kullanici_tercih') || '|' || (r -> 'bag_koparilan' ->> 'cari_kullanici_id') from k9_gercek)),
  (2006, 'K9 gerçek çalışma sonrası u_kvkk: tercih 0, c_x bağı koptu ama cari SİLİNMEDİ (ticari kayıt)', '0|1|1',
        (select count(*)::text from public.kullanici_tercih where kullanici_id = pg_temp.k('u_kvkk')) || '|'
        || (select count(*)::text from public.cari where id = pg_temp.k('c_x') and kullanici_id is null) || '|'
        || (select count(*)::text from public.cari where id = pg_temp.k('c_x') and unvan = 'A Cari X')),
  (2007, 'K9 başka kullanıcı etkilenmez: u_kvkk2 tercihi 1, c_y bağı durur', '1|1',
        (select count(*)::text from public.kullanici_tercih where kullanici_id = pg_temp.k('u_kvkk2')) || '|'
        || (select count(*)::text from public.cari where id = pg_temp.k('c_y') and kullanici_id = pg_temp.k('u_kvkk2'))),
  (2008, 'K9 eski gövde davranışı korunur: u_kvkk adresi silindi (0), u_kvkk2 adresi durur (1)', '0|1',
        (select count(*)::text from public.user_addresses where user_id = pg_temp.k('u_kvkk')) || '|' || (select count(*)::text from public.user_addresses where user_id = pg_temp.k('u_kvkk2'))),
  (2009, 'K9 eski gövde davranışı korunur: 11 yıllık sipariş anonim, yeni sipariş dokunulmadı', '1|1',
        pg_temp.k9_siparis_say()),
  (2010, 'K9 denetim satırı yazıldı (anonymize, 1 gerçek çalışma)', '1',
        (select count(*)::text from public.admin_audit_log where table_name = 'data_subject_requests' and action = 'anonymize'));

create temp table k9_ikinci as select pg_temp.k9_calistir('u_admin', 'u_kvkk', false) as r;
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2011, 'K9 ikinci gerçek çalışma idempotent: hata yok, tercih 0, bağ 0', 'NULL|0|0',
        (select coalesce(r ->> 'hata', 'NULL') || '|' || (r -> 'silinen' ->> 'kullanici_tercih') || '|' || (r -> 'bag_koparilan' ->> 'cari_kullanici_id') from k9_ikinci)),
  (2012, 'K9 ACL: anonymize anon çağıramaz, authenticated çağırır (eski ACL aynen)', 'false|true',
        (select has_function_privilege('anon', 'public.anonymize_user_personal_data(uuid,uuid,boolean)', 'execute')::text || '|'
             || has_function_privilege('authenticated', 'public.anonymize_user_personal_data(uuid,uuid,boolean)', 'execute')::text)),
  (2013, 'K9 erp_kvkk_temizle: anon, authenticated, service_role çağıramaz; doğrudan çağrı 42501', 'false|false|false|HATA 42501',
        (select has_function_privilege('anon', 'public.erp_kvkk_temizle(uuid,boolean)', 'execute')::text || '|'
             || has_function_privilege('authenticated', 'public.erp_kvkk_temizle(uuid,boolean)', 'execute')::text || '|'
             || has_function_privilege('service_role', 'public.erp_kvkk_temizle(uuid,boolean)', 'execute')::text)
        || '|' || pg_temp.dene('u_admin', $q$select public.erp_kvkk_temizle('{u_kvkk}', true)::text$q$)),
  (2014, 'K9 kullanıcısı olmayan hedef: bag_koparilan 0, tercih 0 (yetim kullanıcı)', '0|0',
        (select (r -> 'bag_koparilan' ->> 'cari_kullanici_id') || '|' || (r -> 'silinen' ->> 'kullanici_tercih') from (select pg_temp.k9_calistir('u_admin', 'u_yetim', true) as r) x));

-- K9 ek (denetim bulgusu 4): cari.sorumlu_id'nin kullanıcısı başka kiracıya TAŞINMIŞKEN KVKK düşmesi (`update cari set kullanici_id = null`)
-- erp_kullanici_kiraci_kapisi'ni tetikler; tetik yalnız DEĞİŞEN sorumlu_id, kullanici_id ve tenant_id'yi denetlemelidir, aksi hâlde
-- eski (artık yabancı) sorumlu yüzünden 23514 verir ve bütün anonimleştirme geri alınır. Her kol kendi alt işleminde kurulur ve geri alınır.
-- Kurulum: A kiracısında yeni cari (sorumlu u_onay, bağlı kullanıcı u_wh), sonra u_onay'ın profili B kiracısına taşınır.
--   kol 1: anonymize_user_personal_data (uçtan uca); 2: doğrudan kullanici_id = NULL; 3: sorumlu_id GERÇEKTEN yabancıya değişir (hâlâ reddedilir);
--   4: değişmeyen eski sorumlu_id yeniden yazılır; 5: kullanici_id yabancıya değişir (hâlâ reddedilir); 6: tenant_id değişir (sorumlu ve kullanıcı yeniden denetlenir);
--   7: bağlı kullanıcının profili de taşınmışken BAŞKA alan (sorumlu_id = NULL) güncellenir: değişmeyen kullanici_id yeniden denetlenmez.
create function pg_temp.k9_tasinan(p_kol integer) returns text language plpgsql as $f$
declare
  v_c uuid;
  v_r jsonb;
  v_s text;
begin
  begin
    perform set_config('request.jwt.claims', '', true);
    insert into public.cari (tenant_id, unvan, sorumlu_id, kullanici_id)
    values (pg_temp.k('A'), 'k9 tasinan', pg_temp.k('u_onay'), pg_temp.k('u_wh'))
    returning id into v_c;
    update public.user_profiles set tenant_id = pg_temp.k('B') where id = pg_temp.k('u_onay');
    if p_kol = 1 then
      v_r := pg_temp.k9_calistir('u_admin', 'u_wh', false);
      v_s := coalesce(v_r ->> 'hata', 'NULL') || '|' || coalesce(v_r -> 'bag_koparilan' ->> 'cari_kullanici_id', 'NULL')
          || '|' || (select count(*)::text from public.cari where id = v_c and kullanici_id is null);
    elsif p_kol = 2 then
      update public.cari set kullanici_id = null where id = v_c;
      v_s := 'OK|' || (select count(*)::text from public.cari where id = v_c and kullanici_id is null);
    elsif p_kol = 3 then
      update public.cari set sorumlu_id = pg_temp.k('v_super') where id = v_c;
      v_s := 'KABUL';
    elsif p_kol = 4 then
      update public.cari set sorumlu_id = sorumlu_id where id = v_c;
      v_s := 'OK';
    elsif p_kol = 5 then
      update public.cari set kullanici_id = pg_temp.k('v_sales') where id = v_c;
      v_s := 'KABUL';
    elsif p_kol = 6 then
      update public.cari set tenant_id = pg_temp.k('B') where id = v_c;
      v_s := 'KABUL';
    else
      update public.user_profiles set tenant_id = pg_temp.k('B') where id = pg_temp.k('u_wh');
      update public.cari set sorumlu_id = null where id = v_c;
      v_s := 'OK';
    end if;
    raise exception 'geri al' using errcode = 'P9999';
  exception
    when sqlstate 'P9999' then
      return v_s;
    when others then
      return 'HATA ' || sqlstate;
  end;
end
$f$;

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2015, 'K9 sorumlu_id başka kiracıya taşınmışken anonymize düşmez: hata yok, 1 bağ koptu, cari bağsız kaldı', 'NULL|1|1', pg_temp.k9_tasinan(1)),
  (2016, 'K9 aynı durumda doğrudan cari.kullanici_id = NULL kabul (tetik yalnız DEĞİŞEN alanı denetler)', 'OK|1', pg_temp.k9_tasinan(2)),
  (2017, 'K9 değişmeyen eski sorumlu_id yeniden yazılınca düşmez', 'OK', pg_temp.k9_tasinan(4)),
  (2018, 'K9 sorumlu_id GERÇEKTEN yabancı kullanıcıya değişirse hâlâ 23514', 'HATA 23514', pg_temp.k9_tasinan(3)),
  (2019, 'K9 cari.kullanici_id GERÇEKTEN yabancı kullanıcıya değişirse hâlâ 23514', 'HATA 23514', pg_temp.k9_tasinan(5)),
  (2020, 'K9 tenant_id değişirse sorumlu ve bağlı kullanıcı yeniden denetlenir: 23514', 'HATA 23514', pg_temp.k9_tasinan(6)),
  (2021, 'K9 bağlı kullanıcı da taşınmışken başka alan güncellenir: değişmeyen kullanici_id yeniden denetlenmez', 'OK', pg_temp.k9_tasinan(7));

-- ═════════ K10 · ACL: 21 fonksiyon, 9 tablo, kolon grant'leri ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen)
select 2100 + row_number() over (order by f.ad)::int, 'K10 fonksiyon ACL ' || f.ad,
       case when f.rpc then 'anon=false,auth=true,srv=false,public_kapali=true' else 'anon=false,auth=false,srv=false,public_kapali=true' end,
       pg_temp.fn_acl_ad(f.ad)
  from (values
    ('cari_banka_oku', true), ('cari_banka_sil', true), ('cari_banka_yaz', true), ('cari_blokaj_mi', true), ('cari_finans_liste', true),
    ('cari_finans_oku', true), ('cari_finans_yaz', true), ('cari_kimlik_oku', true), ('cari_risk_ozet_oku', true), ('cari_teminat_oku', true),
    ('cari_teminat_sil', true), ('cari_teminat_yaz', true),
    ('denetim_izi_maskeli_yaz', false), ('erp_agac_dongu_kapisi', false), ('erp_cari_finans_tohumu', false), ('erp_kod_tetigi', false),
    ('erp_kullanici_kiraci_kapisi', false), ('erp_kvkk_temizle', false), ('erp_maske_ilk4_son4', false), ('erp_maske_son4', false),
    ('erp_proje_durum_tetigi', false)
  ) f (ad, rpc);

create function pg_temp.ky(p_t text, p_k text) returns text language sql as $f$
  select (case when has_column_privilege('authenticated', 'public.' || p_t, p_k, 'insert') then 't' else 'f' end)
      || (case when has_column_privilege('authenticated', 'public.' || p_t, p_k, 'update') then 't' else 'f' end)
$f$;

-- Tablo düzeyi yetki (has_table_privilege: kolon grant'i SAYILMAZ): select, insert, update, delete, truncate dizgesi.
insert into sonuc (sira, etiket, beklenen, gozlenen)
select 2130 + row_number() over (order by t.ad)::int, 'K10 tablo ACL ' || t.ad, t.beklenen, pg_temp.tablo_acl('public.' || t.ad)
  from (values
    ('cari', 'anon=false,auth=10000,diger=false'), ('cari_adres', 'anon=false,auth=10010,diger=false'), ('cari_banka', 'anon=false,auth=00000,diger=false'),
    ('cari_finans', 'anon=false,auth=00000,diger=false'), ('cari_teminat', 'anon=false,auth=00000,diger=false'), ('cari_yetkili', 'anon=false,auth=10010,diger=false'),
    ('proje', 'anon=false,auth=10000,diger=false'), ('proje_yer', 'anon=false,auth=10010,diger=false'), ('yer', 'anon=false,auth=10010,diger=false')
  ) t (ad, beklenen);

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  -- Kolon yetkisi: iki harf = (insert, update); t = var, f = yok.
  (2150, 'K10 cari kolon yazma: kod, kullanici_id, id yazılamaz; unvan, pasif hem eklenir hem güncellenir; tenant_id yalnız eklenir', 'kod=ff,kullanici_id=ff,id=ff,unvan=tt,pasif=tt,tenant_id=tf',
        'kod=' || pg_temp.ky('cari', 'kod') || ',kullanici_id=' || pg_temp.ky('cari', 'kullanici_id') || ',id=' || pg_temp.ky('cari', 'id')
        || ',unvan=' || pg_temp.ky('cari', 'unvan') || ',pasif=' || pg_temp.ky('cari', 'pasif') || ',tenant_id=' || pg_temp.ky('cari', 'tenant_id')),
  (2151, 'K10 proje kolon yazma: kod yazılamaz; durum yalnız güncellenir; ad hem eklenir hem güncellenir; tenant_id yalnız eklenir', 'kod=ff,durum=ft,ad=tt,tenant_id=tf',
        'kod=' || pg_temp.ky('proje', 'kod') || ',durum=' || pg_temp.ky('proje', 'durum') || ',ad=' || pg_temp.ky('proje', 'ad') || ',tenant_id=' || pg_temp.ky('proje', 'tenant_id')),
  (2159, 'K10 yer ve cari_yetkili kolon yazma: yer.kod yazılamaz, yer.ust_id hem eklenir hem güncellenir; cari_yetkili.cari_id yalnız eklenir', 'kod=ff,ust_id=tt,cari_id=tf',
        'kod=' || pg_temp.ky('yer', 'kod') || ',ust_id=' || pg_temp.ky('yer', 'ust_id') || ',cari_id=' || pg_temp.ky('cari_yetkili', 'cari_id')),
  (2152, 'K10 proje_yer: UPDATE kolon yetkisi yok (sil-ekle)', 'false',
        (select has_any_column_privilege('authenticated', 'public.proje_yer', 'update')::text)),
  (2153, 'K10 finans üçlüsünde kolon düzeyi yetki de yok', 'false|false|false',
        (select has_any_column_privilege('authenticated', 'public.cari_finans', 'select, insert, update')::text || '|'
             || has_any_column_privilege('authenticated', 'public.cari_banka', 'select, insert, update')::text || '|'
             || has_any_column_privilege('authenticated', 'public.cari_teminat', 'select, insert, update')::text)),
  (2154, 'K10 anon hiçbir ERP-1b tablosunda kolon yetkisine sahip değil', '0',
        (select count(*)::text from unnest(array['cari', 'cari_finans', 'cari_yetkili', 'cari_adres', 'cari_banka', 'cari_teminat', 'yer', 'proje', 'proje_yer']) t
          where has_any_column_privilege('anon', 'public.' || t, 'select, insert, update, references'))),
  (2155, 'K10 dokuz tabloda RLS açık, FORCE kapalı', '9',
        (select count(*)::text from pg_class where oid = any (array['public.cari'::regclass, 'public.cari_finans'::regclass, 'public.cari_yetkili'::regclass, 'public.cari_adres'::regclass,
                'public.cari_banka'::regclass, 'public.cari_teminat'::regclass, 'public.yer'::regclass, 'public.proje'::regclass, 'public.proje_yer'::regclass])
            and relrowsecurity and not relforcerowsecurity)),
  (2156, 'K10 üç finans tablosunda tam bir restrictive politika', '3',
        (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('cari_finans', 'cari_banka', 'cari_teminat') and permissive = 'RESTRICTIVE' and cmd = 'ALL')),
  (2157, 'K10 finans dışı altı tabloda restrictive politika YOK (yalnız permissive)', '0',
        (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('cari', 'cari_yetkili', 'cari_adres', 'yer', 'proje', 'proje_yer') and permissive = 'RESTRICTIVE')),
  (2158, 'K10 politikaların rol listesi yalnız authenticated (anon yok) ve initplan sarmalı: bare erp_kiracim() yok', '0|0',
        (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('cari', 'cari_yetkili', 'cari_adres', 'yer', 'proje', 'proje_yer') and roles <> '{authenticated}')
        || '|' || (select count(*)::text from pg_policies where schemaname = 'public' and tablename in ('cari', 'cari_yetkili', 'cari_adres', 'yer', 'proje', 'proje_yer')
                    and (regexp_count(coalesce(qual, '') || coalesce(with_check, ''), 'erp_kiracim\(\)') <> regexp_count(coalesce(qual, '') || coalesce(with_check, ''), 'SELECT (public\.)?erp_kiracim\(\)')
                         or regexp_count(coalesce(qual, '') || coalesce(with_check, ''), 'erp_yetki_k\(') <> regexp_count(coalesce(qual, '') || coalesce(with_check, ''), 'SELECT (public\.)?erp_yetki_k\('))));

-- ═════════ K11 · CHECK, tekillik ve RPC ret kolları (beklenen DEĞER: ihlal eden kısıt adı; Postgres CHECK'leri ada göre alfabetik değerlendirir) ═════════
-- Hepsi postgres olarak, oturumsuz, alt işlemde (kisit): kısıtlar grant ve RLS'ten bağımsız satır kuralıdır.
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2201, 'K11 cari.tur geçersiz', 'cari_tur_ck', pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, tur) values ('{A}', 'x', 'x')$q$)),
  (2202, 'K11 cari.unvan boşluk', 'cari_unvan_ck', pg_temp.kisit($q$insert into public.cari (tenant_id, unvan) values ('{A}', '  ')$q$)),
  (2203, 'K11 cari.unvan 201 karakter', 'cari_unvan_ck', pg_temp.kisit($q$insert into public.cari (tenant_id, unvan) values ('{A}', repeat('x', 201))$q$)),
  (2204, 'K11 cari.vergi_no harf', 'cari_vergi_no_ck', pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, vergi_no) values ('{A}', 'x', 'abc')$q$)),
  (2205, 'K11 cari.vergi_no 9 hane', 'cari_vergi_no_ck', pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, vergi_no) values ('{A}', 'x', '123456789')$q$)),
  (2206, 'K11 cari.vergi_no 12 hane', 'cari_vergi_no_ck', pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, vergi_no) values ('{A}', 'x', '123456789012')$q$)),
  (2207, 'K11 cari.vergi_no 10 ve 11 hane kabul', 'KABUL|KABUL',
        pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, vergi_no) values ('{A}', 'x', '1234567890')$q$) || '|' || pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, vergi_no) values ('{A}', 'x', '12345678901')$q$)),
  (2208, 'K11 cari.kanal geçersiz değer', 'cari_kanal_ck', pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, kanal) values ('{A}', 'x', '{sms}')$q$)),
  (2209, 'K11 cari.teslim geçersiz', 'cari_teslim_ck', pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, teslim) values ('{A}', 'x', 'x')$q$)),
  (2210, 'K11 cari.roller geçersiz değer', 'cari_roller_ck', pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, roller) values ('{A}', 'x', '{x}')$q$)),
  (2211, 'K11 cari.para GBP', 'cari_para_ck', pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, para) values ('{A}', 'x', 'GBP')$q$)),
  (2212, 'K11 cari isteğe bağlı metin boş dize (kisa_ad), uzun sınır (web 2001, aciklama boşluk, fatura_eposta boş)', 'cari_metin_ck|cari_metin_ck|cari_metin_ck|cari_metin_ck',
        pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, kisa_ad) values ('{A}', 'x', '')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, web) values ('{A}', 'x', repeat('w', 2001))$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, aciklama) values ('{A}', 'x', ' ')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, fatura_eposta) values ('{A}', 'x', '')$q$)),
  (2213, 'K11 cari.senaryo serbest metin (CHECK yok, MUHASEBE değer kümesi verince ayrı migration)', 'KABUL',
        pg_temp.kisit($q$insert into public.cari (tenant_id, unvan, senaryo) values ('{A}', 'x', 'herhangi bir metin')$q$)),
  (2214, 'K11 cari.ana_cari_id kendisi: tetik 23514', 'HATA 23514', pg_temp.kisit($q$update public.cari set ana_cari_id = id where id = '{c_a3}'$q$)),
  (2220, 'K11 cari_finans.vade_gun negatif', 'cari_finans_vade_ck', pg_temp.kisit($q$update public.cari_finans set vade_gun = -1 where cari_id = '{c_a3}'$q$)),
  (2221, 'K11 cari_finans.odeme geçersiz', 'cari_finans_odeme_ck', pg_temp.kisit($q$update public.cari_finans set odeme = 'x' where cari_id = '{c_a3}'$q$)),
  (2222, 'K11 cari_finans.risk_limiti 0 ve negatif', 'cari_finans_risk_ck|cari_finans_risk_ck',
        pg_temp.kisit($q$update public.cari_finans set risk_limiti = 0 where cari_id = '{c_a3}'$q$) || '|' || pg_temp.kisit($q$update public.cari_finans set risk_limiti = -1 where cari_id = '{c_a3}'$q$)),
  (2223, 'K11 cari_finans.risk_limiti numeric(18,4) taşması', 'HATA 22003', pg_temp.kisit($q$update public.cari_finans set risk_limiti = 100000000000000 where cari_id = '{c_a3}'$q$)),
  (2224, 'K11 cari_finans metin: blokaj_neden boş, muhasebe_kodu 201, tevkifat boşluk', 'cari_finans_metin_ck|cari_finans_metin_ck|cari_finans_metin_ck',
        pg_temp.kisit($q$update public.cari_finans set blokaj_neden = '' where cari_id = '{c_a3}'$q$)
        || '|' || pg_temp.kisit($q$update public.cari_finans set muhasebe_kodu = repeat('m', 201) where cari_id = '{c_a3}'$q$)
        || '|' || pg_temp.kisit($q$update public.cari_finans set tevkifat = ' ' where cari_id = '{c_a3}'$q$)),
  (2225, 'K11 cari_finans sınır değerleri kabul (vade 0, kart, risk 0.0001) ve blokaj NULL reddedilir', 'KABUL|HATA 23502',
        pg_temp.kisit($q$update public.cari_finans set vade_gun = 0, odeme = 'kart', risk_limiti = 0.0001 where cari_id = '{c_a3}'$q$)
        || '|' || pg_temp.kisit($q$update public.cari_finans set blokaj = null where cari_id = '{c_a3}'$q$)),
  (2226, 'K11 cari_finans: cari başına tek satır (ikinci satır) ve bağsız cari', 'cari_finans_cari_uq|cari_finans_cari_fk',
        pg_temp.kisit($q$insert into public.cari_finans (tenant_id, cari_id) values ('{A}', '{c_a1}')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_finans (tenant_id, cari_id) values ('{A}', '{yok}')$q$)),
  (2230, 'K11 cari_yetkili.eposta biçimi: abc, a@b, "a b@c.d", 321+ karakter', 'cari_yetkili_eposta_ck|cari_yetkili_eposta_ck|cari_yetkili_eposta_ck|cari_yetkili_eposta_ck',
        pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, eposta) values ('{A}', '{c_a3}', 'abc')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, eposta) values ('{A}', '{c_a3}', 'a@b')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, eposta) values ('{A}', '{c_a3}', 'a b@c.d')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, eposta) values ('{A}', '{c_a3}', 'a@' || repeat('b', 320) || '.co')$q$)),
  (2231, 'K11 cari_yetkili.eposta geçerli kabul; boş eposta (NULL) kabul', 'KABUL|KABUL',
        pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, eposta) values ('{A}', '{c_a3}', 'a@b.co')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id) values ('{A}', '{c_a3}')$q$)),
  (2232, 'K11 cari_yetkili.tel: 123, harf, 41 karakter', 'cari_yetkili_tel_ck|cari_yetkili_tel_ck|cari_yetkili_tel_ck',
        pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, tel) values ('{A}', '{c_a3}', '123')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, tel) values ('{A}', '{c_a3}', 'abc1234567890')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, tel) values ('{A}', '{c_a3}', repeat('1', 41))$q$)),
  (2233, 'K11 cari_yetkili.tel geçerli kabul (+90 (212) 555 12 34)', 'KABUL',
        pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, tel) values ('{A}', '{c_a3}', '+90 (212) 555 12 34')$q$)),
  (2234, 'K11 cari_yetkili.ad boş dize', 'cari_yetkili_metin_ck', pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, ad) values ('{A}', '{c_a3}', '')$q$)),
  (2235, 'K11 cari başına en çok bir birincil yetkili (kısmi tekil indeks); birincil olmayan istenildiği kadar', 'cari_yetkili_birincil_uq|KABUL',
        pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, ad, birincil) values ('{A}', '{c_a1}', 'ikinci', true)$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_yetkili (tenant_id, cari_id, ad, birincil) values ('{A}', '{c_a1}', 'birincil değil', false)$q$)),
  (2240, 'K11 cari_adres.tur geçersiz ve NULL', 'cari_adres_tur_ck|HATA 23502',
        pg_temp.kisit($q$insert into public.cari_adres (tenant_id, cari_id, tur) values ('{A}', '{c_a3}', 'x')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_adres (tenant_id, cari_id, tur) values ('{A}', '{c_a3}', null)$q$)),
  (2241, 'K11 cari_adres metin: ad boş, adres 2001', 'cari_adres_metin_ck|cari_adres_metin_ck',
        pg_temp.kisit($q$insert into public.cari_adres (tenant_id, cari_id, tur, ad) values ('{A}', '{c_a3}', 'fatura', '')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_adres (tenant_id, cari_id, tur, adres) values ('{A}', '{c_a3}', 'fatura', repeat('a', 2001))$q$)),
  (2242, 'K11 cari başına en çok bir birincil adres; adres girilmemiş ve birincilsiz adres geçerli; ulke NULL kabul', 'cari_adres_birincil_uq|KABUL|KABUL',
        pg_temp.kisit($q$insert into public.cari_adres (tenant_id, cari_id, tur, birincil) values ('{A}', '{c_a1}', 'sevk', true)$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_adres (tenant_id, cari_id, tur, birincil) values ('{A}', '{c_a3}', 'sevk', false)$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_adres (tenant_id, cari_id, tur, ulke) values ('{A}', '{c_a3}', 'sevk', null)$q$)),
  (2250, 'K11 cari_banka.para GBP, iban boşluk, iban 35, banka boş', 'cari_banka_para_ck|cari_banka_iban_ck|cari_banka_iban_ck|cari_banka_metin_ck',
        pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, para) values ('{A}', '{c_a3}', 'GBP')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, iban) values ('{A}', '{c_a3}', ' ')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, iban) values ('{A}', '{c_a3}', repeat('T', 35))$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, banka) values ('{A}', '{c_a3}', '')$q$)),
  (2251, 'K11 cari_banka: ikinci birincil reddedilir; iban NULL ve 34 karakter kabul', 'cari_banka_birincil_uq|KABUL|KABUL',
        pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, iban, birincil) values ('{A}', '{c_a1}', repeat('T', 15), true)$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id) values ('{A}', '{c_a3}')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, iban) values ('{A}', '{c_a3}', repeat('T', 34))$q$)),
  (2252, 'K11 cari_banka.iban sınırları (ISO 13616 aralığı 15..34): 14 ret, 15 kabul, 15 boşluk ret (btrim kolu), 34 kabul, 35 ret', 'cari_banka_iban_ck|KABUL|cari_banka_iban_ck|KABUL|cari_banka_iban_ck',
        pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, iban) values ('{A}', '{c_a3}', repeat('T', 14))$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, iban) values ('{A}', '{c_a3}', repeat('T', 15))$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, iban) values ('{A}', '{c_a3}', repeat(' ', 15))$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, iban) values ('{A}', '{c_a3}', repeat('T', 34))$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_banka (tenant_id, cari_id, iban) values ('{A}', '{c_a3}', repeat('T', 35))$q$)),
  (2255, 'K11 cari_teminat.tur geçersiz, tutar negatif, para GBP, aciklama boş', 'cari_teminat_tur_ck|cari_teminat_tutar_ck|cari_teminat_para_ck|cari_teminat_metin_ck',
        pg_temp.kisit($q$insert into public.cari_teminat (tenant_id, cari_id, tur) values ('{A}', '{c_a3}', 'x')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_teminat (tenant_id, cari_id, tur, tutar) values ('{A}', '{c_a3}', 'cek', -1)$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_teminat (tenant_id, cari_id, tur, para) values ('{A}', '{c_a3}', 'cek', 'GBP')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_teminat (tenant_id, cari_id, tur, aciklama) values ('{A}', '{c_a3}', 'cek', '')$q$)),
  (2256, 'K11 cari_teminat: tutar 0 ve beş tür kabul', 'KABUL|KABUL|KABUL|KABUL|KABUL',
        pg_temp.kisit($q$insert into public.cari_teminat (tenant_id, cari_id, tur, tutar) values ('{A}', '{c_a3}', 'cek', 0)$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_teminat (tenant_id, cari_id, tur) values ('{A}', '{c_a3}', 'senet')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_teminat (tenant_id, cari_id, tur) values ('{A}', '{c_a3}', 'mektup')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_teminat (tenant_id, cari_id, tur) values ('{A}', '{c_a3}', 'nakit')$q$)
        || '|' || pg_temp.kisit($q$insert into public.cari_teminat (tenant_id, cari_id, tur) values ('{A}', '{c_a3}', 'ipotek')$q$)),
  (2260, 'K11 yer.tur geçersiz, ad boşluk, il boş, adres 2001', 'yer_tur_ck|yer_ad_ck|yer_metin_ck|yer_metin_ck',
        pg_temp.kisit($q$insert into public.yer (tenant_id, ad, tur) values ('{A}', 'x', 'x')$q$)
        || '|' || pg_temp.kisit($q$insert into public.yer (tenant_id, ad) values ('{A}', ' ')$q$)
        || '|' || pg_temp.kisit($q$insert into public.yer (tenant_id, ad, il) values ('{A}', 'x', '')$q$)
        || '|' || pg_temp.kisit($q$insert into public.yer (tenant_id, ad, adres) values ('{A}', 'x', repeat('a', 2001))$q$)),
  (2261, 'K11 yer.ust_id kendisi: tetik 23514', 'HATA 23514', pg_temp.kisit($q$update public.yer set ust_id = id where id = '{y_a1}'$q$)),
  (2265, 'K11 proje.asama, durum geçersiz; ad boşluk; aciklama boş', 'proje_asama_ck|proje_durum_ck|proje_ad_ck|proje_metin_ck',
        pg_temp.kisit($q$insert into public.proje (tenant_id, ad, asama) values ('{A}', 'x', 'x')$q$)
        || '|' || pg_temp.kisit($q$insert into public.proje (tenant_id, ad, durum) values ('{A}', 'x', 'x')$q$)
        || '|' || pg_temp.kisit($q$insert into public.proje (tenant_id, ad) values ('{A}', ' ')$q$)
        || '|' || pg_temp.kisit($q$insert into public.proje (tenant_id, ad, aciklama) values ('{A}', 'x', '')$q$)),
  (2266, 'K11 proje_yer: aynı çift ikinci kez reddedilir; farklı çift kabul', 'proje_yer_uq|KABUL',
        pg_temp.kisit($q$insert into public.proje_yer (tenant_id, proje_id, yer_id) values ('{A}', '{p_a1}', '{y_a1}')$q$)
        || '|' || pg_temp.kisit($q$insert into public.proje_yer (tenant_id, proje_id, yer_id) values ('{A}', '{p_a1}', '{y_a2}')$q$)),
  -- RPC içinde ön doğrulama: CHECK'e ve NOT NULL'a düşmeden 22023/22004 (PG günlüğüne satır değeri dökülmez).
  (2270, 'K11 finans_yaz: vade negatif, odeme geçersiz, risk 0, risk 1e14, blokaj_neden boş, muhasebe_kodu 201, tevkifat boşluk', 'HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_a3}', now(), -1, 'havale', null, false, null, null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_a3}', now(), 1, 'x', null, false, null, null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_a3}', now(), 1, 'havale', 0, false, null, null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_a3}', now(), 1, 'havale', 100000000000000, false, null, null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_a3}', now(), 1, 'havale', null, false, '', null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_a3}', now(), 1, 'havale', null, false, null, repeat('m', 201), null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_finans_yaz('{c_a3}', now(), 1, 'havale', null, false, null, null, ' ')$q$)),
  (2271, 'K11 banka_yaz: banka boş, sube boş, iban boş, iban 35, iban 14, para GBP', 'HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a3}', null, null, '', null, repeat('T', 20), 'TRY', false)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a3}', null, null, 'B', '', repeat('T', 20), 'TRY', false)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a3}', null, null, 'B', null, ' ', 'TRY', false)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a3}', null, null, 'B', null, repeat('T', 35), 'TRY', false)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a3}', null, null, 'B', null, repeat('T', 14), 'TRY', false)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a3}', null, null, 'B', null, repeat('T', 20), 'GBP', false)$q$)),
  (2272, 'K11 teminat_yaz: tur geçersiz, tutar negatif, tutar 1e14, para GBP, aciklama boş', 'HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_a3}', null, null, 'x', null, 'TRY', null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_a3}', null, null, 'cek', -1, 'TRY', null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_a3}', null, null, 'cek', 100000000000000, 'TRY', null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_a3}', null, null, 'cek', 1, 'GBP', null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_a3}', null, null, 'cek', 1, 'TRY', null, '')$q$)),
  (2273, 'K11 geçerli çağrılar kabul: banka ekle, teminat ekle, finans yaz (gerçek belirteçle), banka sil, teminat sil', '1|1|1|OK|OK',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a3}', null, null, 'Yeni', null, repeat('T', 20), 'TRY', false)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_teminat_yaz('{c_a3}', null, null, 'cek', 1, 'TRY', null, null)$q$)
        || '|' || pg_temp.dene_geri('u_super', format($q$select count(*)::text from public.cari_finans_yaz('{c_a3}', %s, 15, 'cek', 5, true, 'neden', 'M', 'T')$q$, pg_temp.upd_f('c_a3')))
        || '|' || case when pg_temp.dene_geri('u_super', $q$select count(*)::text from (select public.cari_banka_sil('{bk_a1}')) x$q$) = '1' then 'OK' else 'HATA' end
        || '|' || case when pg_temp.dene_geri('u_super', $q$select count(*)::text from (select public.cari_teminat_sil('{tm_a1}')) x$q$) = '1' then 'OK' else 'HATA' end);

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2274, 'K11 banka_yaz iban sınırları: 15 ve 34 karakter kabul (14 ve 35 ret kolları 2271 içinde)', '1|1',
        pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a3}', null, null, 'B', null, repeat('T', 15), 'TRY', false)$q$)
        || '|' || pg_temp.dene_geri('u_super', $q$select count(*)::text from public.cari_banka_yaz('{c_a3}', null, null, 'B', null, repeat('T', 34), 'TRY', false)$q$));

-- ═════════ K12 · denetim izi ve maske ═════════
create function pg_temp.k12_nooop() returns text language plpgsql as $f$
declare
  v_once int;
  v_sonra int;
begin
  perform set_config('request.jwt.claims', '', true);
  select count(*) into v_once from public.admin_audit_log where table_name = 'cari' and row_pk = pg_temp.k('c_a3')::text;
  update public.cari set vergi_no = vergi_no where id = pg_temp.k('c_a3');
  update public.cari set updated_at = updated_at where id = pg_temp.k('c_a3');
  select count(*) into v_sonra from public.admin_audit_log where table_name = 'cari' and row_pk = pg_temp.k('c_a3')::text;
  return v_once || '>' || v_sonra;
end
$f$;

create function pg_temp.k12_baslik() returns text language plpgsql as $f$
declare
  v text;
begin
  perform set_config('request.jwt.claims', '', true);
  begin
    perform set_config('request.headers', '{"x-degisiklik-yontemi":"csv"}', true);
    update public.cari set unvan = 'baslik denemesi' where id = pg_temp.k('c_a3');
    select (count(*) filter (where comment like '%yontem=csv%'))::text into v
      from public.admin_audit_log where table_name = 'cari' and row_pk = pg_temp.k('c_a3')::text and action = 'UPDATE' and after ->> 'unvan' = 'baslik denemesi';
    raise exception 'geri al' using errcode = 'P9999';
  exception when sqlstate 'P9999' then
    return v;
  end;
end
$f$;

-- Oturumsuz fixture değişiklikleri (denetim satırları üretir)
select set_config('request.jwt.claims', '', true) is not null as claim_temiz_k12;
update public.cari set vergi_no = pg_temp.s_sayi(11) where id = pg_temp.k('c_a3');
update public.cari set vergi_no = pg_temp.s_sayi(11, 2) where id = pg_temp.k('c_a3');
-- ALT-311: banka adı artık denetimde gizli ({"dolu": true}); iki işaretçi satır row_pk ile ayırt edilir (açık id).
insert into public.cari_banka (id, tenant_id, cari_id, banka, iban) select pg_temp.k('bk_n1'), pg_temp.k('A'), pg_temp.k('c_a3'), 'Null IBAN', null;
insert into public.cari_banka (id, tenant_id, cari_id, banka, iban) select pg_temp.k('bk_n2'), pg_temp.k('A'), pg_temp.k('c_a3'), 'Kisa IBAN', pg_temp.s_iban_kisa();
select pg_temp.dene('u_sales', $q$with u as (update public.cari set unvan = 'A Cari 3b' where id = '{c_a3}' returning 1) select count(*)::text from u$q$) is not null as sales_guncelledi;

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2301, 'K12 erp_maske_ilk4_son4: IBAN (boşluk silinir, büyük harf, 18 yıldız), 8 karakter hepsi yıldız, 9 karakter, NULL', 'TR33******************1326|********|1234*6789|NULL',
        pg_temp.dene(null, $q$select public.erp_maske_ilk4_son4(lower(regexp_replace(pg_temp.s_iban(1), '(.{4})', '\1 ', 'g')))$q$, 'postgres')
        || '|' || pg_temp.dene(null, $q$select public.erp_maske_ilk4_son4('TR123456')$q$, 'postgres')
        || '|' || pg_temp.dene(null, $q$select public.erp_maske_ilk4_son4('123456789')$q$, 'postgres')
        || '|' || pg_temp.dene(null, $q$select public.erp_maske_ilk4_son4(null)$q$, 'postgres')),
  (2302, 'K12 erp_maske_son4: 11 haneli kimlik no (7 yıldız), 10 haneli vergi no (6 yıldız), 4 karakter hepsi yıldız, NULL', '*******8901|******7890|****|NULL',
        pg_temp.dene(null, $q$select public.erp_maske_son4(pg_temp.s_sayi(11))$q$, 'postgres')
        || '|' || pg_temp.dene(null, $q$select public.erp_maske_son4(pg_temp.s_sayi(10))$q$, 'postgres')
        || '|' || pg_temp.dene(null, $q$select public.erp_maske_son4('1234')$q$, 'postgres')
        || '|' || pg_temp.dene(null, $q$select public.erp_maske_son4(null)$q$, 'postgres')),
  (2303, 'K12 cari INSERT denetim satırı: vergi_no maskeli (c_a1: ******7890)', '******7890',
        (select after ->> 'vergi_no' from public.admin_audit_log where table_name = 'cari' and row_pk = pg_temp.k('c_a1')::text and action = 'INSERT')),
  (2304, 'K12 ham vergi_no (10 ve 11 hane) hiçbir cari denetim satırında yok', '0',
        (select count(*)::text from public.admin_audit_log where table_name = 'cari' and (coalesce(before::text, '') || coalesce(after::text, '')) ~ (pg_temp.s_sayi(10) || '|' || pg_temp.s_sayi(11) || '|' || pg_temp.s_sayi(11, 2)))),
  (2305, 'K12 cari UPDATE denetim satırı: before.vergi_no JSON null, after.vergi_no maskeli (*******8901)', '1',
        (select count(*)::text from public.admin_audit_log where table_name = 'cari' and row_pk = pg_temp.k('c_a3')::text and action = 'UPDATE'
            and (before -> 'vergi_no') = 'null'::jsonb and after ->> 'vergi_no' = '*******8901')),
  (2306, 'K12 maske eşit ama ham farklı: after.vergi_no_degisti = true', '1',
        (select count(*)::text from public.admin_audit_log where table_name = 'cari' and row_pk = pg_temp.k('c_a3')::text and action = 'UPDATE' and after ->> 'vergi_no_degisti' = 'true')),
  (2307, 'K12 anlamsız UPDATE denetim satırı yazmaz (aynı değer, yalnız updated_at): sayı değişmez', 'EŞİT',
        (select case when split_part(x, '>', 1) = split_part(x, '>', 2) then 'EŞİT' else x end from (select pg_temp.k12_nooop() as x) y)),
  (2308, 'K12 actor (UPDATE yapan satışçı) ve tenant_id denetim satırında', '1',
        (select count(*)::text from public.admin_audit_log where table_name = 'cari' and row_pk = pg_temp.k('c_a3')::text and action = 'UPDATE'
            and actor = pg_temp.k('u_sales') and tenant_id = pg_temp.k('A') and after ->> 'unvan' = 'A Cari 3b')),
  (2309, 'K12 cari_banka denetim satırı IBAN ilk 4 + son 4 maskeli (bk_a1: TR33 + 18 yıldız + 1326)', 'TR33******************1326',
        (select after ->> 'iban' from public.admin_audit_log where table_name = 'cari_banka' and row_pk = pg_temp.k('bk_a1')::text and action = 'INSERT')),
  (2310, 'K12 ham IBAN denetim izinin hiçbir yerinde yok', '0',
        (select count(*)::text from public.admin_audit_log where (coalesce(before::text, '') || coalesce(after::text, '') || coalesce(comment, '')) like '%' || right(pg_temp.s_iban(1), 22) || '%')),
  (2311, 'K12 NULL IBAN denetimde JSON null (jsonb_set tuzağı: nesne NULL olmaz)', '1',
        (select count(*)::text from public.admin_audit_log where table_name = 'cari_banka' and action = 'INSERT' and row_pk = pg_temp.k('bk_n1')::text and (after -> 'iban') = 'null'::jsonb)),
  (2312, 'K12 en kısa geçerli IBAN (15 karakter): ilk 4 + 7 yıldız + son 4', 'TR33*******5197',
        (select after ->> 'iban' from public.admin_audit_log where table_name = 'cari_banka' and action = 'INSERT' and row_pk = pg_temp.k('bk_n2')::text)),
  (2313, 'K12 denetim_izi_yaz gövdesi ALT-311 tanımında (bilinmeyen argüman dalı; eski md5 b46118fd… yalnız geri alma testinde)', '751cba04882c31515056963973f89138',
        (select md5(replace(prosrc, E'\r', '')) from pg_proc where proname = 'denetim_izi_yaz' and pronamespace = 'public'::regnamespace)),
  (2314, 'K12 maskeli tetik: satırda olmayan kolon, bilinmeyen biçim, bilinmeyen argüman hepsi 22023; geçerli argüman kabul', 'HATA 22023|HATA 22023|HATA 22023|KABUL',
        pg_temp.zincir(array['create temp table k12_t (id uuid default gen_random_uuid(), tenant_id uuid, vergi_no text)',
                             $q$create trigger k12_a after insert on pg_temp.k12_t for each row execute function public.denetim_izi_maskeli_yaz('maske:yok=son4')$q$,
                             $q$insert into pg_temp.k12_t (tenant_id, vergi_no) values ('{A}', '1')$q$])
        || '|' || pg_temp.zincir(array['create temp table k12_t (id uuid default gen_random_uuid(), tenant_id uuid, vergi_no text)',
                             $q$create trigger k12_a after insert on pg_temp.k12_t for each row execute function public.denetim_izi_maskeli_yaz('maske:vergi_no=xyz')$q$,
                             $q$insert into pg_temp.k12_t (tenant_id, vergi_no) values ('{A}', '1')$q$])
        || '|' || pg_temp.zincir(array['create temp table k12_t (id uuid default gen_random_uuid(), tenant_id uuid, vergi_no text)',
                             $q$create trigger k12_a after insert on pg_temp.k12_t for each row execute function public.denetim_izi_maskeli_yaz('foo')$q$,
                             $q$insert into pg_temp.k12_t (tenant_id, vergi_no) values ('{A}', '1')$q$])
        || '|' || pg_temp.zincir(array['create temp table k12_t (id uuid default gen_random_uuid(), tenant_id uuid, vergi_no text)',
                             $q$create trigger k12_a after insert on pg_temp.k12_t for each row execute function public.denetim_izi_maskeli_yaz('maske:vergi_no=son4')$q$,
                             $q$insert into pg_temp.k12_t (tenant_id, vergi_no) values ('{A}', '1')$q$])),
  (2317, 'K12 istek başlığı x-degisiklik-yontemi denetim satırı yorumuna girer (yontem=csv)', '1', pg_temp.k12_baslik()),
  (2318, 'K12 finans tabloları denetimli ve dördü de maskeli yazıcıda (ALT-311: cari_finans ve cari_teminat artık gizli kipte)', 'denetim_izi_cari:denetim_izi_maskeli_yaz|denetim_izi_cari_banka:denetim_izi_maskeli_yaz|denetim_izi_cari_finans:denetim_izi_maskeli_yaz|denetim_izi_cari_teminat:denetim_izi_maskeli_yaz',
        (select string_agg(t.tgname || ':' || p.proname, '|' order by t.tgname) from pg_trigger t join pg_proc p on p.oid = t.tgfoid
          where t.tgname in ('denetim_izi_cari', 'denetim_izi_cari_banka', 'denetim_izi_cari_finans', 'denetim_izi_cari_teminat') and not t.tgisinternal)),
  (2319, 'K12 dokuz tablonun hepsinde denetim tetiği var', '9',
        (select count(distinct t.tgrelid)::text from pg_trigger t join pg_proc p on p.oid = t.tgfoid
          where p.pronamespace = 'public'::regnamespace and p.proname in ('denetim_izi_yaz', 'denetim_izi_maskeli_yaz') and not t.tgisinternal
            and t.tgrelid in ('public.cari'::regclass, 'public.cari_finans'::regclass, 'public.cari_yetkili'::regclass, 'public.cari_adres'::regclass, 'public.cari_banka'::regclass,
                              'public.cari_teminat'::regclass, 'public.yer'::regclass, 'public.proje'::regclass, 'public.proje_yer'::regclass)));

-- FAIL-CLOSED kolları AYRI ifadede: ALTER TABLE admin_audit_log, tabloyu açık tutan bir sorguda (aynı VALUES listesinde admin_audit_log okuyan alt sorgular) 55006 verir.
-- Kısıt NOT VALID eklenir (mevcut satırlara bakmaz), yalnız yeni denetim satırını reddeder; her şey alt işlemde geri alınır.
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2315, 'K12 FAIL-CLOSED: denetim satırı yazılamazsa asıl yazım da düşer (admin_audit_log reddederse cari eklenemez); kontrol: reddetmezse kabul', 'HATA 23514|KABUL',
        pg_temp.zincir(array['alter table public.admin_audit_log add constraint zz_reddet check (false) not valid',
                             $q$insert into public.cari (tenant_id, unvan) values ('{A}', 'fail-closed')$q$])
        || '|' || pg_temp.zincir(array[$q$insert into public.cari (tenant_id, unvan) values ('{A}', 'fail-closed')$q$]));
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2316, 'K12 FAIL-CLOSED (maskeli tetik, cari_banka): admin_audit_log reddederse banka satırı eklenemez', 'HATA 23514',
        pg_temp.zincir(array['alter table public.admin_audit_log add constraint zz_reddet check (false) not valid',
                             $q$insert into public.cari_banka (tenant_id, cari_id, iban) values ('{A}', '{c_a3}', repeat('T', 20))$q$]));

-- ═════════ K15 · cari_finans tohumu: firma_ayar 'cari' (vade, odeme) yalnız YENİ satırın kiracısı için okunur; bozuk ayar sabit değere düşer ═════════
select set_config('request.jwt.claims', '', true) is not null as claim_temiz_k15;
insert into public.firma_ayar (tenant_id, alan, deger) values
  (pg_temp.k('B'), 'cari', '{"vade":"45","odeme":"cek"}'::jsonb),
  (pg_temp.k('G'), 'cari', '{"vade":"abc","odeme":"x"}'::jsonb),
  (pg_temp.k('H'), 'cari', '{"vade":60,"odeme":"kart"}'::jsonb);
insert into public.cari (tenant_id, unvan) values (pg_temp.k('B'), 'k15 B'), (pg_temp.k('G'), 'k15 G'), (pg_temp.k('H'), 'k15 H'), (pg_temp.k('A'), 'k15 A');
update public.firma_ayar set deger = '{"vade":"12345","odeme":"senet"}'::jsonb where tenant_id = pg_temp.k('G') and alan = 'cari';
insert into public.cari (tenant_id, unvan) values (pg_temp.k('G'), 'k15 G2');
update public.firma_ayar set deger = '{"vade":"9999","odeme":"pesin"}'::jsonb where tenant_id = pg_temp.k('G') and alan = 'cari';
insert into public.cari (tenant_id, unvan) values (pg_temp.k('G'), 'k15 G3');

create function pg_temp.finans_ozet(p_kiraci text, p_unvan text) returns text language sql as $f$
  select f.vade_gun || ':' || f.odeme
    from public.cari c join public.cari_finans f on f.tenant_id = c.tenant_id and f.cari_id = c.id
   where c.tenant_id = pg_temp.k(p_kiraci) and c.unvan = p_unvan
$f$;

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2401, 'K15 B kiracısının ayarı (45, cek) B''nin yeni carisine', '45:cek', pg_temp.finans_ozet('B', 'k15 B')),
  (2402, 'K15 A kiracısı (ayar yok) varsayılan 30, havale: B''nin ayarı sızmaz', '30:havale', pg_temp.finans_ozet('A', 'k15 A')),
  (2403, 'K15 bozuk ayar (vade abc, odeme x) sabit değere düşer, cari açılışı durmaz', '30:havale', pg_temp.finans_ozet('G', 'k15 G')),
  (2404, 'K15 ayar JSON sayı (vade 60) ve geçerli odeme (kart)', '60:kart', pg_temp.finans_ozet('H', 'k15 H')),
  (2405, 'K15 vade 5 hane (12345) reddedilir (30), odeme senet geçerli', '30:senet', pg_temp.finans_ozet('G', 'k15 G2')),
  (2406, 'K15 vade 9999 (4 hane) kabul, odeme pesin', '9999:pesin', pg_temp.finans_ozet('G', 'k15 G3')),
  (2407, 'K15 hiçbir carinin finans satırı eksik değil (cari var, finansı yok durumu doğmaz)', '0',
        (select count(*)::text from public.cari c where not exists (select 1 from public.cari_finans f where f.tenant_id = c.tenant_id and f.cari_id = c.id))),
  (2408, 'K15 her finans satırının carisi var (yetim yok)', '0',
        (select count(*)::text from public.cari_finans f where not exists (select 1 from public.cari c where c.tenant_id = f.tenant_id and c.id = f.cari_id)));

-- ═════════ K17 · finans denetim izi GİZLİ KİPTE (ALT-311): cari_finans, cari_teminat, cari_banka ═════════
-- Karar (OPS): acik: listesindeki kolonlar (id, tenant_id, cari_id, created_at, updated_at) ham; listede OLMAYAN her kolon {"dolu": bool}; UPDATE'te
-- <kolon>_degisti = true. Banka iban ilk4_son4 maskeli kalır. Okuyucu admin_audit_log select_v2 (JWT claim) finans RPC'sinden AYRI rol modelidir:
-- rolü düşürülmüş admin denetim izini okur, finans değeri orada OLMAMALI. Her K17 satırı sonuç tablosuna yazılır; sıra numaraları 27xx.
-- En sonda `alter table cari_finans add column` yeni kolonun OTOMATİK gizli doğduğunu ölçer (E1 kapanışı); o yüzden kolon eklemesi son statement.
select set_config('request.jwt.claims', '', true) is not null as claim_temiz_k17;

create function pg_temp.k17_fid() returns text language sql as $f$
  select id::text from public.cari_finans where cari_id = pg_temp.k('c_k17')
$f$;

-- k17_sizinti: gizli kolonun anahtarı nesne OLMAYAN bir değerle (dize, sayı, boolean, null) yazılmışsa o denetim satırlarını sayar; gizli kolon yalnız {"dolu": bool} olabilir.
create function pg_temp.k17_sizinti() returns bigint language sql as $f$
  select count(*) from public.admin_audit_log a
   where (a.table_name = 'cari_finans' and (coalesce(a.before::text, '') || coalesce(a.after::text, '')) ~ '"(vade_gun|odeme|risk_limiti|blokaj|blokaj_neden|muhasebe_kodu|tevkifat)": [^{]')
      or (a.table_name = 'cari_teminat' and (coalesce(a.before::text, '') || coalesce(a.after::text, '')) ~ '"(tur|tutar|para|vade|aciklama)": [^{]')
      or (a.table_name = 'cari_banka' and (coalesce(a.before::text, '') || coalesce(a.after::text, '')) ~ '"(banka|sube|para|birincil)": [^{]')
$f$;

-- k17_canary: fixture'daki ayırt edici ham değerler (tutar, açıklama, banka adı ve IBAN sonu) üç tablonun denetim satırlarında (before, after, row_pk, comment) var mı.
create function pg_temp.k17_canary() returns bigint language sql as $f$
  select count(*) from public.admin_audit_log a
   where a.table_name in ('cari_finans', 'cari_teminat', 'cari_banka')
     and (coalesce(a.before::text, '') || coalesce(a.after::text, '') || coalesce(a.row_pk, '') || coalesce(a.comment, ''))
         ~ ('k17-canary|7654321|4321987|1234567|2031-07-19|K17 Canary|' || right(pg_temp.s_iban(5), 22))
$f$;

create function pg_temp.k17_nooop() returns text language plpgsql as $f$
declare
  v_once int;
  v_sonra int;
begin
  perform set_config('request.jwt.claims', '', true);
  select count(*) into v_once from public.admin_audit_log where table_name = 'cari_finans' and row_pk = pg_temp.k17_fid();
  update public.cari_finans set vade_gun = vade_gun where cari_id = pg_temp.k('c_k17');
  update public.cari_finans set updated_at = updated_at where cari_id = pg_temp.k('c_k17');
  select count(*) into v_sonra from public.admin_audit_log where table_name = 'cari_finans' and row_pk = pg_temp.k17_fid();
  return v_once || '>' || v_sonra;
end
$f$;

create function pg_temp.k17_baslik() returns text language plpgsql as $f$
declare
  v text;
begin
  perform set_config('request.jwt.claims', '', true);
  begin
    perform set_config('request.headers', '{"x-degisiklik-yontemi":"csv"}', true);
    update public.cari_finans set tevkifat = 'k17-canary-baslik' where cari_id = pg_temp.k('c_k17');
    select (count(*) filter (where comment like '%yontem=csv%'))::text into v
      from public.admin_audit_log where table_name = 'cari_finans' and row_pk = pg_temp.k17_fid() and action = 'UPDATE';
    raise exception 'geri al' using errcode = 'P9999';
  exception when sqlstate 'P9999' then
    return v;
  end;
end
$f$;

-- k17_yonerge: geçici tabloya verilen tetik bağımsız değişkenini ilk yazımda dener (hepsi geri alınır): 'KABUL' ya da 'HATA <sqlstate>'.
create function pg_temp.k17_yonerge(p_fn text, p_args text) returns text language sql as $f$
  select pg_temp.zincir(array[
    'create temp table k17_t (id uuid default gen_random_uuid(), tenant_id uuid, tutar numeric)',
    'create trigger k17_a after insert on pg_temp.k17_t for each row execute function public.' || p_fn || '(' || p_args || ')',
    $q$insert into pg_temp.k17_t (tenant_id, tutar) values ('{A}', 1)$q$])
$f$;

-- k17_ek: JWT claim eki (app_metadata.tenant_id ve user_role); is_admin_user() ve jwt_tenant_id() bunu okur.
create function pg_temp.k17_ek(p_rol text, p_kiraci text default 'A') returns jsonb language sql as $f$
  select jsonb_build_object('app_metadata', jsonb_build_object('tenant_id', pg_temp.k(p_kiraci), 'user_role', p_rol))
$f$;

-- Fixture (oturumsuz, tetikler açık): cari + tohum finans satırı, canary değerli güncellemeler, teminat ve banka.
insert into public.cari (id, tenant_id, unvan) values (pg_temp.k('c_k17'), pg_temp.k('A'), 'A Cari K17');
update public.cari_finans set vade_gun = 7777, odeme = 'senet', risk_limiti = 7654321.1234, blokaj = true, blokaj_neden = 'k17-canary-neden',
       muhasebe_kodu = 'k17-canary-muh', tevkifat = 'k17-canary-tev'
 where cari_id = pg_temp.k('c_k17');
update public.cari_finans set vade_gun = 8888 where cari_id = pg_temp.k('c_k17');
insert into public.cari_teminat (id, tenant_id, cari_id, tur, tutar, para, vade, aciklama)
  values (pg_temp.k('tm_k17'), pg_temp.k('A'), pg_temp.k('c_k17'), 'senet', 4321987.6543, 'EUR', date '2031-07-19', 'k17-canary-aciklama');
update public.cari_teminat set tutar = 1234567.8912, aciklama = 'k17-canary-aciklama-2' where id = pg_temp.k('tm_k17');
insert into public.cari_banka (id, tenant_id, cari_id, banka, sube, iban, para, birincil)
  select pg_temp.k('bk_k17'), pg_temp.k('A'), pg_temp.k('c_k17'), 'K17 Canary Banka', 'K17 Canary Sube', pg_temp.s_iban(5), 'USD', true;
update public.cari_banka set banka = 'K17 Canary Banka 2', birincil = false where id = pg_temp.k('bk_k17');
-- DELETE satırlarını okumadan önce silinir (ölçümler satır-pk ile bağlanır; silinen satırın denetimi kalır)
delete from public.cari_teminat where id = pg_temp.k('tm_k17');
delete from public.cari_banka where id = pg_temp.k('bk_k17');
insert into public.cari (id, tenant_id, unvan) values (pg_temp.k('c_k17d'), pg_temp.k('A'), 'A Cari K17 D');
delete from public.cari where id = pg_temp.k('c_k17d');

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2701, 'K17 cari_finans INSERT: yedi gizli kolon {"dolu": bool} (blokaj false bile dolu: NOT NULL), tohumun vade ve odeme değeri dolu',
        'blokaj={"dolu": true}|blokaj_neden={"dolu": false}|muhasebe_kodu={"dolu": false}|odeme={"dolu": true}|risk_limiti={"dolu": false}|tevkifat={"dolu": false}|vade_gun={"dolu": true}',
        (select string_agg(e.key || '=' || e.value::text, '|' order by e.key collate "C")
           from public.admin_audit_log a, jsonb_each(a.after) e
          where a.table_name = 'cari_finans' and a.action = 'INSERT' and a.row_pk = pg_temp.k17_fid()
            and e.key in ('vade_gun', 'odeme', 'risk_limiti', 'blokaj', 'blokaj_neden', 'muhasebe_kodu', 'tevkifat'))),
  (2702, 'K17 cari_finans INSERT: açık anahtarlar tam beş (id, tenant_id, cari_id, created_at, updated_at); tenant_id, cari_id ve id ham', 'cari_id,created_at,id,tenant_id,updated_at|true',
        (select string_agg(e.key, ',' order by e.key collate "C")
           from public.admin_audit_log a, jsonb_each(a.after) e
          where a.table_name = 'cari_finans' and a.action = 'INSERT' and a.row_pk = pg_temp.k17_fid()
            and e.key not in ('vade_gun', 'odeme', 'risk_limiti', 'blokaj', 'blokaj_neden', 'muhasebe_kodu', 'tevkifat'))
        || '|' || (select ((a.after ->> 'cari_id') = pg_temp.k('c_k17')::text and (a.after ->> 'tenant_id') = pg_temp.k('A')::text and (a.after ->> 'id') = a.row_pk)::text
                     from public.admin_audit_log a where a.table_name = 'cari_finans' and a.action = 'INSERT' and a.row_pk = pg_temp.k17_fid())),
  (2703, 'K17 cari_finans ilk UPDATE (yedi kolon değişti): yedi {"dolu": true}, yedi <kolon>_degisti = true, başka anahtar yok', '7|7|0',
        (select (count(*) filter (where e.value = '{"dolu": true}'::jsonb))::text
                || '|' || (count(*) filter (where e.key like '%\_degisti' and e.value = 'true'::jsonb))::text
                || '|' || (count(*) filter (where e.value is distinct from '{"dolu": true}'::jsonb and not (e.key like '%\_degisti' and e.value = 'true'::jsonb)))::text
           from public.admin_audit_log a, jsonb_each(a.after) e
          where a.table_name = 'cari_finans' and a.action = 'UPDATE' and a.row_pk = pg_temp.k17_fid() and a.after ? 'blokaj_neden')),
  (2704, 'K17 cari_finans UPDATE before tarafı da gizli: yedi kolonun hepsi nesne ({"dolu"}), ham eski değer yok', '7/7',
        (select (count(*) filter (where jsonb_typeof(e.value) = 'object'))::text || '/' || count(*)::text
           from public.admin_audit_log a, jsonb_each(a.before) e
          where a.table_name = 'cari_finans' and a.action = 'UPDATE' and a.row_pk = pg_temp.k17_fid() and a.after ? 'blokaj_neden')),
  (2705, 'K17 dolu aynı kalsa da değişim görünür: vade_gun 7777 → 8888 satırında before ve after {"dolu": true}, vade_gun_degisti = true', 'true|true|true',
        (select ((a.before -> 'vade_gun') = '{"dolu": true}'::jsonb)::text || '|' || ((a.after -> 'vade_gun') = '{"dolu": true}'::jsonb)::text
                || '|' || ((a.after -> 'vade_gun_degisti') = 'true'::jsonb)::text
           from public.admin_audit_log a
          where a.table_name = 'cari_finans' and a.action = 'UPDATE' and a.row_pk = pg_temp.k17_fid() and not (a.after ? 'blokaj_neden'))),
  (2706, 'K17 hiçbir finans denetim satırında gizli kolon ham değerle yok (üç tablo; anahtar:değer deseni, nesne olmayan her değer)', '0', pg_temp.k17_sizinti()::text),
  (2707, 'K17 canary ham değerler (risk limiti, teminat tutarı ve açıklaması, banka ve şube adı, IBAN) üç tablonun denetim satırlarında hiçbir yerde yok', '0', pg_temp.k17_canary()::text),
  (2708, 'K17 cari_teminat INSERT: beş gizli kolon {"dolu": true} (tur, tutar, para, vade, aciklama); açık anahtarlar ham', 'aciklama,para,tur,tutar,vade|cari_id,created_at,id,tenant_id,updated_at',
        (select (string_agg(e.key, ',' order by e.key collate "C") filter (where e.value = '{"dolu": true}'::jsonb))
                || '|' || (string_agg(e.key, ',' order by e.key collate "C") filter (where jsonb_typeof(e.value) <> 'object'))
           from public.admin_audit_log a, jsonb_each(a.after) e
          where a.table_name = 'cari_teminat' and a.action = 'INSERT' and a.row_pk = pg_temp.k('tm_k17')::text)),
  (2709, 'K17 cari_teminat UPDATE (tutar, açıklama): yalnız iki gizli kolon ve iki <kolon>_degisti anahtarı', 'aciklama,aciklama_degisti,tutar,tutar_degisti',
        (select string_agg(e.key, ',' order by e.key collate "C")
           from public.admin_audit_log a, jsonb_each(a.after) e
          where a.table_name = 'cari_teminat' and a.action = 'UPDATE' and a.row_pk = pg_temp.k('tm_k17')::text)),
  (2710, 'K17 cari_teminat DELETE: before beş gizli kolon {"dolu": true}', '5',
        (select (count(*) filter (where e.value = '{"dolu": true}'::jsonb))::text
           from public.admin_audit_log a, jsonb_each(a.before) e
          where a.table_name = 'cari_teminat' and a.action = 'DELETE' and a.row_pk = pg_temp.k('tm_k17')::text)),
  (2711, 'K17 cari_banka INSERT: banka, sube, para, birincil gizli; iban ilk 4 + son 4 maskeli (TR77 + 18 yıldız + 1330)', 'banka,birincil,para,sube|TR77******************1330',
        (select (string_agg(e.key, ',' order by e.key collate "C") filter (where e.value = '{"dolu": true}'::jsonb)) || '|' || min(a.after ->> 'iban')
           from public.admin_audit_log a, jsonb_each(a.after) e
          where a.table_name = 'cari_banka' and a.action = 'INSERT' and a.row_pk = pg_temp.k('bk_k17')::text)),
  (2712, 'K17 cari_banka UPDATE (banka, birincil): yalnız iki gizli kolon ve iki <kolon>_degisti anahtarı', 'banka,banka_degisti,birincil,birincil_degisti',
        (select string_agg(e.key, ',' order by e.key collate "C")
           from public.admin_audit_log a, jsonb_each(a.after) e
          where a.table_name = 'cari_banka' and a.action = 'UPDATE' and a.row_pk = pg_temp.k('bk_k17')::text)),
  (2713, 'K17 cari_banka DELETE: before dört gizli kolon {"dolu": true}, iban maskeli', '4|TR77******************1330',
        (select (count(*) filter (where e.value = '{"dolu": true}'::jsonb))::text || '|' || min(a.before ->> 'iban')
           from public.admin_audit_log a, jsonb_each(a.before) e
          where a.table_name = 'cari_banka' and a.action = 'DELETE' and a.row_pk = pg_temp.k('bk_k17')::text)),
  (2714, 'K17 cari silinince CASCADE finans satırı DELETE denetimi: before yedi gizli kolon (nesne), tek satır', '7|1',
        (select (count(*) filter (where jsonb_typeof(e.value) = 'object'))::text || '|' || count(distinct a.id)::text
           from public.admin_audit_log a, jsonb_each(a.before) e
          where a.table_name = 'cari_finans' and a.action = 'DELETE' and (a.before ->> 'cari_id') = pg_temp.k('c_k17d')::text
            and e.key in ('vade_gun', 'odeme', 'risk_limiti', 'blokaj', 'blokaj_neden', 'muhasebe_kodu', 'tevkifat'))),
  (2715, 'K17 anlamsız UPDATE (aynı vade, yalnız updated_at) cari_finans denetim satırı yazmaz: sayı değişmez', 'EŞİT',
        (select case when split_part(x, '>', 1) = split_part(x, '>', 2) then 'EŞİT' else x end from (select pg_temp.k17_nooop() as x) y)),
  (2716, 'K17 istek başlığı x-degisiklik-yontemi cari_finans denetim satırı yorumuna girer (yontem=csv)', '1', pg_temp.k17_baslik()),
  (2717, 'K17 maskeli yönergeler: boş acik:, tekrarlanan acik:, acik + maske çakışması (iki sırada), tekrarlanan maske:, satırda olmayan acik:, gizle:x (artık tanımsız), boş atla: hepsi 22023; geçerli acik listesi KABUL',
        'HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023|KABUL',
        pg_temp.k17_yonerge('denetim_izi_maskeli_yaz', $a$'acik:'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_maskeli_yaz', $a$'acik:id', 'acik:id'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_maskeli_yaz', $a$'acik:tutar', 'maske:tutar=son4'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_maskeli_yaz', $a$'maske:tutar=son4', 'acik:tutar'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_maskeli_yaz', $a$'maske:tutar=son4', 'maske:tutar=ilk4_son4'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_maskeli_yaz', $a$'acik:yok'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_maskeli_yaz', $a$'gizle:tutar'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_maskeli_yaz', $a$'acik:id', 'atla:'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_maskeli_yaz', $a$'acik:id', 'acik:tenant_id'$a$)),
  (2718, 'K17 denetim_izi_yaz bilinmeyen argüman (OPS ek şartı): gizle:x, atlla:y, "yontem:iste " (sondaki boşluk), yontem:foo, boş atla: ilk yazımda 22023; argümansız, yontem:iste, atla:<kolon>, ikisi birden ve atla:yok (kolon varlığı çalışma zamanında doğrulanmaz) KABUL',
        'HATA 22023|HATA 22023|HATA 22023|HATA 22023|HATA 22023|KABUL|KABUL|KABUL|KABUL|KABUL',
        pg_temp.k17_yonerge('denetim_izi_yaz', $a$'gizle:x'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_yaz', $a$'atlla:y'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_yaz', $a$'yontem:iste '$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_yaz', $a$'yontem:foo'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_yaz', $a$'atla:'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_yaz', '')
        || '|' || pg_temp.k17_yonerge('denetim_izi_yaz', $a$'yontem:iste'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_yaz', $a$'atla:tutar'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_yaz', $a$'yontem:iste', 'atla:tutar'$a$)
        || '|' || pg_temp.k17_yonerge('denetim_izi_yaz', $a$'atla:yok'$a$)),
  (2719, 'K17 finans tablolarında YALNIZ BİR denetim tetiği ve fonksiyonu denetim_izi_maskeli_yaz', 'cari_banka:1:denetim_izi_maskeli_yaz|cari_finans:1:denetim_izi_maskeli_yaz|cari_teminat:1:denetim_izi_maskeli_yaz',
        (select string_agg(x, '|' order by x collate "C") from (
           select c.relname || ':' || count(*)::text || ':' || string_agg(p.proname, ',' order by p.proname) as x
             from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_class c on c.oid = t.tgrelid
            where p.pronamespace = 'public'::regnamespace and p.proname in ('denetim_izi_yaz', 'denetim_izi_maskeli_yaz') and not t.tgisinternal
              and c.relname in ('cari_finans', 'cari_teminat', 'cari_banka')
            group by c.relname) q)),
  (2720, 'K17 finans tetiklerinin bağımsız değişkenleri: acik: beş kolon (id, tenant_id, cari_id, created_at, updated_at); banka ayrıca maske:iban=ilk4_son4',
        'cari_banka=acik:id,acik:tenant_id,acik:cari_id,acik:created_at,acik:updated_at,maske:iban=ilk4_son4|cari_finans=acik:id,acik:tenant_id,acik:cari_id,acik:created_at,acik:updated_at|cari_teminat=acik:id,acik:tenant_id,acik:cari_id,acik:created_at,acik:updated_at',
        (select string_agg(c.relname || '=' || array_to_string(string_to_array(regexp_replace(encode(t.tgargs, 'escape'), '\\000$', ''), '\000'), ','), '|' order by c.relname collate "C")
           from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_class c on c.oid = t.tgrelid
          where p.pronamespace = 'public'::regnamespace and p.proname = 'denetim_izi_maskeli_yaz' and not t.tgisinternal
            and c.relname in ('cari_finans', 'cari_teminat', 'cari_banka'))),
  (2721, 'K17 denetim_izi_maskeli_yaz: security definer, search_path boş, ACL kapalı; gövde md5 ALT-311 tanımı ve hata yakalayıcı yok', 'true|search_path=""|anon=false,auth=false,srv=false,public_kapali=true|523c4c829e1035ef9f5ee0c341de94e5|true',
        (select p.prosecdef::text || '|' || array_to_string(p.proconfig, ',') || '|' || pg_temp.fn_acl_ad('denetim_izi_maskeli_yaz')
                || '|' || md5(replace(p.prosrc, E'\r', '')) || '|' || (p.prosrc !~* 'exception\s+when')::text
           from pg_proc p where p.oid = 'public.denetim_izi_maskeli_yaz()'::regprocedure)),
  (2722, 'K17 denetim_izi_yaz: security definer, search_path public + pg_temp, gövdede hata yakalayıcı yok', 'true|search_path=public, pg_temp|true',
        (select p.prosecdef::text || '|' || array_to_string(p.proconfig, ',') || '|' || (p.prosrc !~* 'exception\s+when')::text
           from pg_proc p where p.oid = 'public.denetim_izi_yaz()'::regprocedure));

-- FAIL-CLOSED AYRI ifadede (K12 notu: ALTER TABLE admin_audit_log, tabloyu açık tutan bir sorguda 55006 verir).
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2723, 'K17 FAIL-CLOSED (gizli kip, cari_finans): admin_audit_log reddederse finans güncellemesi düşer; kontrol: reddetmezse kabul', 'HATA 23514|KABUL',
        pg_temp.zincir(array['alter table public.admin_audit_log add constraint zz_reddet check (false) not valid',
                             $q$update public.cari_finans set vade_gun = 9 where cari_id = '{c_k17}'$q$])
        || '|' || pg_temp.zincir(array[$q$update public.cari_finans set vade_gun = 9 where cari_id = '{c_k17}'$q$]));

-- K17 okuma kapısı: rolü düşürülmüş admin (JWT admin, user_profiles sales): finans RPC'si 42501, denetim izi OKUNUR (pozitif kontrol) ama finans değeri yok.
-- claim user_role=user okuyamaz; anon 42501; başka kiracının admin claim'i bu kiracının satırlarını göremez.
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2724, 'K17 rolü düşürülmüş admin (JWT admin, firma rolü sales): cari_finans_oku 42501; admin_audit_log finans satırlarını OKUR (pozitif kontrol); canary değer okunan satırlarda YOK', 'HATA 42501|true|0|0',
        pg_temp.dene('u_sales', $q$select count(*)::text from public.cari_finans_oku(array['{c_k17}']::uuid[])$q$, 'authenticated', pg_temp.k17_ek('admin'))
        || '|' || pg_temp.dene('u_sales', $q$select (count(*) >= 1)::text from public.admin_audit_log where table_name = 'cari_finans' and tenant_id = '{A}'$q$, 'authenticated', pg_temp.k17_ek('admin'))
        || '|' || pg_temp.dene('u_sales', $q$select count(*)::text from public.admin_audit_log where (coalesce(before::text, '') || coalesce(after::text, '') || coalesce(comment, '')) ~ 'k17-canary|7654321|4321987'$q$, 'authenticated', pg_temp.k17_ek('admin'))
        || '|' || pg_temp.dene('u_sales', $q$select count(*)::text from public.admin_audit_log where table_name in ('cari_finans', 'cari_teminat', 'cari_banka') and (coalesce(before::text, '') || coalesce(after::text, '')) ~ '"(vade_gun|odeme|risk_limiti|blokaj_neden|muhasebe_kodu|tevkifat|tutar|aciklama|banka|sube)": [^{]'$q$, 'authenticated', pg_temp.k17_ek('admin'))),
  (2725, 'K17 claim user_role=user admin_audit_log okuyamaz (0 satır); anon 42501; başka kiracının admin claim''i bu kiracının cari_finans denetim satırını görmez (0)', '0|HATA 42501|0',
        pg_temp.dene('u_sales', 'select count(*)::text from public.admin_audit_log', 'authenticated', pg_temp.k17_ek('user'))
        || '|' || pg_temp.dene('u_sales', 'select count(*)::text from public.admin_audit_log', 'anon')
        || '|' || pg_temp.dene('u_sales', $q$select count(*)::text from public.admin_audit_log where table_name = 'cari_finans' and tenant_id = '{A}'$q$, 'authenticated', pg_temp.k17_ek('admin', 'B')));

-- Yeni kolon OTOMATİK gizli doğar (E1 kapanışı): kolon AYRI ifadede eklenir (aynı ifadede denetim tablosunu okuyan sorgu 55006 verir).
alter table public.cari_finans add column iskonto numeric;
select set_config('request.jwt.claims', '', true) is not null as claim_temiz_k17y;
update public.cari_finans set iskonto = 12.5 where cari_id = pg_temp.k('c_k17');
insert into public.cari (id, tenant_id, unvan) values (pg_temp.k('c_k17y'), pg_temp.k('A'), 'A Cari K17 Y');

insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2726, 'K17 yeni kolon (iskonto, migration sonrası eklendi) UPDATE satırında HAM yazılmaz: after tam {"iskonto": {"dolu": true}, "iskonto_degisti": true}', 'true',
        (select (a.after = '{"iskonto": {"dolu": true}, "iskonto_degisti": true}'::jsonb)::text
           from public.admin_audit_log a
          where a.table_name = 'cari_finans' and a.action = 'UPDATE' and a.row_pk = pg_temp.k17_fid() and a.after ? 'iskonto')),
  (2727, 'K17 yeni kolon INSERT satırında gizli: iskonto {"dolu": false} (NULL), ham değer yok', 'true',
        (select ((a.after -> 'iskonto') = '{"dolu": false}'::jsonb)::text
           from public.admin_audit_log a
          where a.table_name = 'cari_finans' and a.action = 'INSERT' and (a.after ->> 'cari_id') = pg_temp.k('c_k17y')::text)),
  (2728, 'K17 yeni kolonun ham değeri (12.5) hiçbir finans denetim satırında yok; gizli kolon sızıntısı yine 0', '0|0',
        (select count(*)::text from public.admin_audit_log a where a.table_name = 'cari_finans' and (coalesce(a.before::text, '') || coalesce(a.after::text, '')) ~ '"iskonto": [^{]')
        || '|' || pg_temp.k17_sizinti()::text);

-- ═════════ K14 · başarım: politikalar initplan (kiracı ve yetki fonksiyonu sorgu başına bir kez, satır başına değil) ═════════
-- EN SONDA: 10 bin cari satırı ekler (tetikler kapalı; yalnız tarama ölçülür). Ölçüm pg_stat_get_xact_function_calls ile; ölçer çalışıyor mu
-- diye KONTROL: çıplak (sarmasız) çağrı satır başına çalışır ve ≥ 10000 sayılır.
select set_config('request.jwt.claims', '', true) is not null as claim_temiz_k14;
set local session_replication_role = replica;
insert into public.cari (tenant_id, kod, unvan) select pg_temp.k('A'), 'C-' || lpad((20000 + g)::text, 5, '0'), 'k14-' || g from generate_series(1, 10000) g;
set local session_replication_role = origin;

-- k14_olc: sorguyu authenticated olarak koşar, fonksiyonun işlem içi çağrı sayısı farkını döner (-1 = ölçülemedi). Tarama SEQ'e zorlanır:
-- indeksli taramada kararlı (stable) bir ifade bir kez değerlendirilir ve sabotajlı (çıplak) politika da ucuz görünürdü.
create function pg_temp.k14_olc(p_sorgu text, p_fn text) returns bigint language plpgsql as $f$
declare
  v_oid oid := to_regprocedure(p_fn);
  v0 bigint;
  v1 bigint;
  v_uid uuid := pg_temp.k('u_super');
begin
  if v_oid is null then
    return -1;
  end if;
  set local track_functions = 'all';
  set local enable_indexscan = off;
  set local enable_bitmapscan = off;
  set local enable_indexonlyscan = off;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v0 := coalesce(pg_stat_get_xact_function_calls(v_oid), 0);
  execute p_sorgu;
  v1 := coalesce(pg_stat_get_xact_function_calls(v_oid), 0);
  reset role;
  return v1 - v0;
end
$f$;

-- Kontrol sorgusunda çağrı bir Var (id) ile birleştirilir: Var'sız kararlı ifade "pseudoconstant" sayılıp bir kez değerlendirilirdi.
create temp table k14 as
  select pg_temp.k14_olc('select count(*) from public.cari', 'public.erp_yetki_k(text,text)') as yetki_cagri,
         pg_temp.k14_olc('select count(*) from public.cari', 'public.erp_kiracim()') as kiraci_cagri,
         pg_temp.k14_olc($q$select count(*) from public.cari where (public.erp_yetki_k('cari', 'gor') or id is null)$q$, 'public.erp_yetki_k(text,text)') as kontrol_cagri,
         (select count(*) from public.cari where tenant_id = pg_temp.k('A')) as satir;
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (2501, 'K14 ölçer çalışıyor: çıplak (sarmasız) erp_yetki_k satır başına çağrılır (kontrol ≥ satır sayısı); satır sayısı ≥ 10000', 'true|true',
        (select case when kontrol_cagri < 0 then 'OLCULEMEDI' else (kontrol_cagri >= satir)::text || '|' || (satir >= 10000)::text end from k14)),
  (2502, 'K14 politikalı tarama: erp_yetki_k çağrısı ≤ 5 (initplan, satır başına DEĞİL)', 'true',
        (select case when yetki_cagri < 0 then 'OLCULEMEDI' else (yetki_cagri <= 5)::text end from k14)),
  (2503, 'K14 politikalı tarama: erp_kiracim çağrısı ≤ 5 (initplan, satır başına DEĞİL)', 'true',
        (select case when kiraci_cagri < 0 then 'OLCULEMEDI' else (kiraci_cagri <= 5)::text end from k14));

-- ───────── sonuç ─────────
select sira, etiket, beklenen, gozlenen,
       case when beklenen is not distinct from gozlenen then 'OK' else 'IHLAL' end as sonuc
  from sonuc
union all
select 9999, 'OZET', count(*) || ' kol',
       count(*) filter (where beklenen is not distinct from gozlenen) || ' OK / ' || count(*) filter (where beklenen is distinct from gozlenen) || ' IHLAL',
       case when count(*) filter (where beklenen is distinct from gozlenen) = 0 then 'OK' else 'IHLAL' end
  from sonuc
order by 1;

rollback;
