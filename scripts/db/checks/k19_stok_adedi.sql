-- ALT-301 K19 ADIM A — GÖLGE SINAMASI: stok_adedi panel/paket yolundan kapalı, `stok_hareket` etiketi dar, TRUNCATE kalktı (tek koşum, kendi kendini yoklar,
-- işlem sonunda GERİ ALINIR). Emsal: scripts/db/checks/erp1a_yetki.sql (aynı çıktı biçimi ve korumalar).
--
-- ⭐KOŞUM: CI'da postgres:16 hattı bu betiği src/__tests__/conformance/k19-stok-adedi-pg.test.ts ile koşar (taban parçaları + önsöz + M1 + M2 + K19
-- migration + bu betik; "IHLAL 0", migration'ın ikinci uygulaması, bilerek bozulmuş kopyaların kırmızı vermesi). Yeni kol eklenince testin sayı beklentisi betik
-- metninden hesaplanır (elle sayı yok).
--
-- NEREDE KOŞAR: YALNIZ adında "golge" geçen veritabanında. Canlıda ASLA: kiracı, kullanıcı ve katalog satırı yazar (işlem ROLLBACK ile biter) ve `auth.uid()` /
-- `auth.role()` fonksiyonlarını YENİDEN TANIMLAR. Üç koruma SQL İÇİNDE: (1) `current_database()` adında "golge" yoksa İSTİSNA; (2) auth.uid()/auth.role() yalnız
-- önsözün sabit NULL stub'ıysa değiştirilir (gerçek Supabase fonksiyonuna dokunulmaz); (3) her şey tek işlemde, sonunda ROLLBACK.
--
-- ÖN KOŞUL: 20261208090000 (M1), 20261208120000 (M2) ve 20261214114500_k19_stok_adedi_panel_kapali.sql gölgede uygulanmış olmalı.
--
-- NASIL (gölge adı örnek; yerel postgres için psql -d <ad>):
--   psql -d golge_k19 -v ON_ERROR_STOP=1 -X -f scripts/db/checks/k19_stok_adedi.sql
--
-- ÇIKTI: sira | etiket | beklenen | gozlenen | sonuc. Tek bir 'IHLAL' = migration ya da kapı mantığı yanlış. Son satır özet.
-- Hata satırları 'HATA <sqlstate>/<sınıf>' biçimindedir; sınıf, hatanın DOĞRU nedenle geldiğini ayırt eder (aynı 42501 etiket kapısından, tablo yetkisinden,
-- stok_hareket kapısından ya da kaynak kümesinden gelebilir):
--   ETIKET (etiketsiz yazım) · YETKI (permission denied) · STOK_TABLO (stok_hareket başka tabloda) · STOK_KOLON (stok_hareket başka kolonda) ·
--   KAYNAK (paket kaynağı bu tabloyu yazamaz) · SILME (fiziksel silme yok) · STOK_ADEDI_YAZILAMAZ (katalog_yukle: stok_adedi kolonu kümede değil) · REDDEDILDI (diğer satır ret)
--   · kısıt adı (23514 CHECK).
--
-- KOLLAR: K1 kural tablosu · K2 panel yolu (kuru koşu, yazım, karışık satır, denetim) · K3 paket yolu ve etiketin RPC'den alınamaması · K4 etiketsiz doğrudan yazım (rol ×
--   etiket taklidi) · K5 stok_hareket etiketi (tek kolon, başka kolon/tablo ret, INSERT ve upsert, silme, denetimde atla) · K6 TRUNCATE ve tablo yetkileri · K7 ACL ve gövde
--   işaretleri · K9 BİLGİ ölçümü (kapatılmayan taban).
-- ⚠ÖLÇMEDİĞİ (adıyla): PostgREST üzerinden GUC ayarlanamadığı (bu betik SQL oturumudur; istemci yolu canlı tablo yetkileri + RPC kapalı listesiyle ölçülür, KOLLAR K3/K4/K6);
--   Adım B'nin stok_hareket tetiği (henüz yok; kapı onun için hazırlanır, etiketi kuran kimse yoktur); eşzamanlı yazım; canlı ACL (merge sonrası migration'ın kendi bekçisi ölçer).

begin;

do $$
begin
  if current_database() !~ 'golge' then
    raise exception 'k19_stok_adedi: yalniz golge veritabaninda kosar (su an: %)', current_database() using errcode = '42501';
  end if;
  if to_regprocedure('public.katalog_tablo_kurali(text)') is null
     or not (public.katalog_tablo_kurali('katalog_model_stok') -> 'kimse' ? 'stok_adedi') then
    raise exception 'k19_stok_adedi: once 20261214114500_k19_stok_adedi_panel_kapali.sql golgede uygulanmali';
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
    raise exception 'k19_stok_adedi: auth.uid() onsozun NULL stubi degil; gercek fonksiyona dokunulmaz';
  end if;
  if v_rol is null or v_rol ~ 'null::text' then
    create or replace function auth.role() returns text language sql stable as $f$
      select (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role'
    $f$;
  else
    raise exception 'k19_stok_adedi: auth.role() onsozun NULL stubi degil; gercek fonksiyona dokunulmaz';
  end if;
end $$;

grant usage on schema auth to anon, authenticated, service_role;

-- Fixture kurulumunda tetikler (doğrulama, denetim, updated_at) ve FK tetikleri kapalı; ölçüm başlamadan 'origin'e dönülür.
set local session_replication_role = replica;

-- ───────── kimlikler ─────────
create temp table kimlik (token text primary key, id uuid not null);
insert into kimlik (token, id)
select t, ('00000000-0000-0000-0000-' || lpad(to_hex(n), 12, '0'))::uuid
  from (values
    ('A', 1), ('B', 2),
    ('u_admin', 16), ('u_user', 17),
    ('KAT', 32), ('MARKA', 33), ('AILE', 34), ('M1', 35), ('M2', 36), ('M3', 37)
  ) v (t, n);

-- ───────── fixture ─────────
insert into public.tenants (id, name) select id, 'k19-' || token from kimlik where token in ('A', 'B');
-- Yalnız id: betik e-postayı okumaz; depo döküm kapısı kişisel alan sütununa yazan INSERT'i reddeder.
insert into auth.users (id) select id from kimlik where token like 'u\_%';
insert into public.user_profiles (id, role, tenant_id)
select k.id, p.rol, (select id from kimlik where token = p.kiraci)
  from (values ('u_admin', 'admin', 'A'), ('u_user', 'user', 'A')) p (token, rol, kiraci)
  join kimlik k on k.token = p.token;

-- Katalog üst zinciri (kiracı A): kategori → marka → aile → üç model. Yalnız zorunlu kolonlar; durum 'taslak' (varsayılan).
insert into public.katalog_kategori (id, tenant_id, kademe, kod, slug_tr, slug_en, ad_tr)
  values ((select id from kimlik where token = 'KAT'), (select id from kimlik where token = 'A'), 1, 'k19-kat', 'k19-kat', 'k19-kat', 'K19 Kategori');
insert into public.katalog_marka (id, tenant_id, kod, ad, slug)
  values ((select id from kimlik where token = 'MARKA'), (select id from kimlik where token = 'A'), 'k19-marka', 'K19 Marka', 'k19-marka');
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, slug_tr)
  values ((select id from kimlik where token = 'AILE'), (select id from kimlik where token = 'A'), (select id from kimlik where token = 'MARKA'),
          (select id from kimlik where token = 'KAT'), 'k19-aile', 'K19 Aile', 'k19-aile');
insert into public.katalog_model (id, tenant_id, aile_id, sku, ad_tr, slug_tr)
select (select id from kimlik where token = m.token), (select id from kimlik where token = 'A'), (select id from kimlik where token = 'AILE'), m.sku, 'K19 Model ' || m.sku, lower(m.sku)
  from (values ('M1', 'K19-M1'), ('M2', 'K19-M2'), ('M3', 'K19-M3')) m (token, sku);

set local session_replication_role = origin;

-- ───────── yardımcılar ─────────
-- dene: p_kim kimlik adı (NULL = oturumsuz), p_rol veritabanı rolü ('postgres' = rol değiştirme yok; claims yalnız p_kim verilince), p_etiket katalog.cagiran etiketi (rol
-- değiştirildikten SONRA kurulur: düşük yetkili rolün de özel GUC ayarlayabildiğini taklit eder), p_komut TRUE ise ifade INTO'suz koşar (TRUNCATE gibi).
-- SQL içindeki {A} {B} {M1} ... kimliğe çevrilir. Dönüş: tek değer (NULL → 'NULL') ya da 'HATA <sqlstate>/<sınıf>'.
create function pg_temp.dene(p_kim text, p_sql text, p_rol text default 'postgres', p_etiket text default null, p_komut boolean default false, p_ek jsonb default '{}'::jsonb)
returns text language plpgsql as $f$
declare
  v text;
  r record;
  v_sql text := p_sql;
  v_ek text := p_ek::text;
  v_uid uuid;
  v_ileti text;
  v_detay text;
  v_kisit text;
  v_sinif text;
begin
  for r in select token, id from pg_temp.kimlik loop
    v_sql := replace(v_sql, '{' || r.token || '}', r.id::text);
    v_ek := replace(v_ek, '{' || r.token || '}', r.id::text);
  end loop;
  select id into v_uid from pg_temp.kimlik where token = p_kim;
  perform set_config('request.jwt.claims',
    case when p_rol = 'postgres' and v_uid is null then ''
         else (jsonb_build_object('role', p_rol) || case when v_uid is null then '{}'::jsonb else jsonb_build_object('sub', v_uid) end || v_ek::jsonb)::text end, true);
  if p_rol <> 'postgres' then
    execute format('set local role %I', p_rol);
  end if;
  begin
    perform set_config('katalog.cagiran', coalesce(p_etiket, ''), true);
    if p_komut then
      execute v_sql;
      v := 'KOMUT_OK';
    else
      execute v_sql into v;
    end if;
  exception when others then
    get stacked diagnostics v_ileti = message_text, v_detay = pg_exception_detail, v_kisit = constraint_name;
    reset role;
    perform set_config('katalog.cagiran', '', true);
    v_sinif := case
      when v_ileti like 'permission denied%' then 'YETKI'
      when v_ileti like '%doğrudan yazım yasak%' then 'ETIKET'
      when v_ileti like '%stok_hareket etiketi yalnız katalog_model_stok tablosunda%' then 'STOK_TABLO'
      when v_ileti like '%stok_hareket etiketiyle yalnız stok_adedi%' then 'STOK_KOLON'
      when v_ileti like '%bu kaynağın yazabildiği bir tablo değil%' then 'KAYNAK'
      when v_ileti like '%fiziksel silme yok%' then 'SILME'
      when v_ileti like 'katalog_yukle:%reddedildi%' and v_detay like '%stok_adedi (hiçbir kaynak yazamaz)%' then 'STOK_ADEDI_YAZILAMAZ'
      when v_ileti like 'katalog_yukle:%reddedildi%' then 'REDDEDILDI'
      when v_kisit is not null and v_kisit <> '' then v_kisit
      else null end;
    return 'HATA ' || sqlstate || coalesce('/' || v_sinif, '');
  end;
  reset role;
  perform set_config('katalog.cagiran', '', true);
  return coalesce(v, 'NULL');
end
$f$;

create function pg_temp.fn_acl(p_fn text) returns text language sql as $f$
  select 'anon=' || has_function_privilege('anon', p_fn, 'execute')::text
      || ',auth=' || has_function_privilege('authenticated', p_fn, 'execute')::text
      || ',srv=' || has_function_privilege('service_role', p_fn, 'execute')::text
      || ',public_kapali=' || (select (p.proacl is not null and not exists (
                          select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE'))::text
                          from pg_proc p where p.oid = p_fn::regprocedure)
$f$;

create temp table sonuc (sira int not null, etiket text not null, beklenen text, gozlenen text);

-- Panel oturumu (kiracı A yöneticisi): katalog_yetki_coz kiracı claim'i ve user_profiles ister.
create function pg_temp.panel(p_sql text) returns text language sql as $f$
  select pg_temp.dene('u_admin', p_sql, 'authenticated', null, false,
                      '{"user_role":"admin","app_metadata":{"tenant_id":"{A}","user_role":"admin"}}'::jsonb)
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- K1 · kural tablosu (katalog_tablo_kurali)
-- ═════════════════════════════════════════════════════════════════════════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (101, 'K1 katalog_model_stok panel (Y) kolonları: stok_adedi YOK', '["dusuk_stok_esigi", "depo_yeri", "barkod"]',
        pg_temp.dene(null, $q$select (public.katalog_tablo_kurali('katalog_model_stok') -> 'y')::text$q$)),
  (102, 'K1 katalog_model_stok kimse kümesi: stok_adedi', '["stok_adedi"]',
        pg_temp.dene(null, $q$select (public.katalog_tablo_kurali('katalog_model_stok') -> 'kimse')::text$q$)),
  (103, 'K1 katalog_model_stok paket (P) kümesi boş', '[]',
        pg_temp.dene(null, $q$select (public.katalog_tablo_kurali('katalog_model_stok') -> 'p')::text$q$)),
  (104, 'K1 katalog_model_stok iş anahtarı model_id', '["model_id"]',
        pg_temp.dene(null, $q$select (public.katalog_tablo_kurali('katalog_model_stok') -> 'anahtar')::text$q$)),
  (105, 'K1 komşu satır değişmedi: katalog_model panel kolonları', '["teklif_modu", "kdv_orani", "durum"]',
        pg_temp.dene(null, $q$select (public.katalog_tablo_kurali('katalog_model') -> 'y')::text$q$)),
  (106, 'K1 komşu satır değişmedi: katalog_fiyat_listesi kimse', '["kaynak"]',
        pg_temp.dene(null, $q$select (public.katalog_tablo_kurali('katalog_fiyat_listesi') -> 'kimse')::text$q$));

-- ═════════════════════════════════════════════════════════════════════════════
-- K2 · panel yolu (authenticated yönetici, katalog_yukle / katalog_onizle)
-- ═════════════════════════════════════════════════════════════════════════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (201, 'K2 panel önizleme: stok_adedi içeren satır ok=false', 'false',
        pg_temp.panel($q$select (public.katalog_onizle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","stok_adedi":5}]'::jsonb) ->> 'ok')$q$)),
  (202, 'K2 panel önizleme: ret nedeni stok_adedi hiçbir kaynak yazamaz', 'kolon bu kaynağın yazıcı kümesinde değil: stok_adedi (hiçbir kaynak yazamaz)',
        pg_temp.panel($q$select (public.katalog_onizle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","stok_adedi":5}]'::jsonb) -> 'satirlar' -> 0 -> 'hatalar' ->> 0)$q$)),
  (203, 'K2 panel yazımı stok_adedi: reddedilir (doğru nedenle)', 'HATA 23514/STOK_ADEDI_YAZILAMAZ',
        pg_temp.panel($q$select public.katalog_yukle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","stok_adedi":5}]'::jsonb, 'panel', false)::text$q$)),
  (204, 'K2 reddedilen çağrı hiçbir satır yazmadı', '0',
        pg_temp.dene(null, $q$select count(*)::text from public.katalog_model_stok$q$)),
  (205, 'K2 panel dusuk_stok_esigi, depo_yeri, barkod yazar (yeni özet satırı)', 'true',
        pg_temp.panel($q$select (public.katalog_yukle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","dusuk_stok_esigi":3,"depo_yeri":"R-1","barkod":"8690000000012"}]'::jsonb, 'panel', false) ->> 'yazildi')$q$)),
  (206, 'K2 panelin yarattığı satır: stok_adedi tablo varsayılanı 0, ayar kolonları yazıldı', '0,3,R-1,8690000000012',
        pg_temp.dene(null, $q$select stok_adedi || ',' || dusuk_stok_esigi || ',' || depo_yeri || ',' || barkod from public.katalog_model_stok where model_id = '{M1}'$q$)),
  (207, 'K2 panel dusuk_stok_esigi günceller', 'true',
        pg_temp.panel($q$select (public.katalog_yukle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","dusuk_stok_esigi":7}]'::jsonb, 'panel', false) ->> 'yazildi')$q$)),
  (208, 'K2 panel depo_yeri günceller', 'true',
        pg_temp.panel($q$select (public.katalog_yukle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","depo_yeri":"R-2"}]'::jsonb, 'panel', false) ->> 'yazildi')$q$)),
  (209, 'K2 panel karışık satır (dusuk_stok_esigi + stok_adedi): bütünüyle reddedilir', 'HATA 23514/STOK_ADEDI_YAZILAMAZ',
        pg_temp.panel($q$select public.katalog_yukle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","dusuk_stok_esigi":9,"stok_adedi":4}]'::jsonb, 'panel', false)::text$q$)),
  (210, 'K2 panel yalnız stok_adedi (var olan satır): reddedilir', 'HATA 23514/STOK_ADEDI_YAZILAMAZ',
        pg_temp.panel($q$select public.katalog_yukle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","stok_adedi":4}]'::jsonb, 'panel', false)::text$q$)),
  (211, 'K2 ret sonrası satır DEĞİŞMEDİ (stok_adedi, eşik, depo)', '0,7,R-2',
        pg_temp.dene(null, $q$select stok_adedi || ',' || dusuk_stok_esigi || ',' || depo_yeri from public.katalog_model_stok where model_id = '{M1}'$q$)),
  (212, 'K2 panelin yeni özet satırı yaratması stok_adedi ile de reddedilir (M3)', 'HATA 23514/STOK_ADEDI_YAZILAMAZ',
        pg_temp.panel($q$select public.katalog_yukle('{A}', 'katalog_model_stok', '[{"model_id":"{M3}","stok_adedi":4}]'::jsonb, 'panel', false)::text$q$)),
  (213, 'K2 M3 için satır yaratılmadı', '0',
        pg_temp.dene(null, $q$select count(*)::text from public.katalog_model_stok where model_id = '{M3}'$q$)),
  (214, 'K2 panel güncellemeleri denetim izine yazıldı (UPDATE x2, cagiran_kaynak=panel)', '2',
        pg_temp.dene(null, $q$select count(*)::text from public.admin_audit_log where table_name = 'katalog_model_stok' and row_pk = '{M1}' and action = 'UPDATE' and cagiran_kaynak = 'panel'$q$)),
  (215, 'K2 denetim UPDATE satırlarının hiçbirinde stok_adedi yok (before ya da after)', '0',
        pg_temp.dene(null, $q$select count(*)::text from public.admin_audit_log where table_name = 'katalog_model_stok' and action = 'UPDATE' and (before ? 'stok_adedi' or after ? 'stok_adedi')$q$));

-- ═════════════════════════════════════════════════════════════════════════════
-- K3 · paket yolu (service_role, katalog_betigi / unopim_paketi) ve etiketin RPC'den alınamaması
-- ═════════════════════════════════════════════════════════════════════════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (301, 'K3 katalog_betigi stok_adedi yazamaz', 'HATA 42501/KAYNAK',
        pg_temp.dene(null, $q$select public.katalog_yukle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","stok_adedi":5}]'::jsonb, 'katalog_betigi', false)::text$q$, 'service_role')),
  (302, 'K3 unopim_paketi stok_adedi yazamaz', 'HATA 42501/KAYNAK',
        pg_temp.dene(null, $q$select public.katalog_yukle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","stok_adedi":5}]'::jsonb, 'unopim_paketi', false)::text$q$, 'service_role')),
  (303, 'K3 paket (kuru koşu bile) stok tablosunu hiç yazamaz: dusuk_stok_esigi de reddedilir', 'HATA 42501/KAYNAK',
        pg_temp.dene(null, $q$select public.katalog_yukle('{A}', 'katalog_model_stok', '[{"model_id":"{M1}","dusuk_stok_esigi":1}]'::jsonb, 'katalog_betigi', false)::text$q$, 'service_role')),
  (304, 'K3 stok_hareket katalog_yukle kaynağı olarak KABUL EDİLMEZ (service_role)', 'HATA 22023',
        pg_temp.dene(null, $q$select public.katalog_yukle('{A}', 'katalog_model_stok', '[]'::jsonb, 'stok_hareket', false)::text$q$, 'service_role')),
  (305, 'K3 stok_hareket katalog_yukle kaynağı olarak KABUL EDİLMEZ (authenticated yönetici)', 'HATA 22023',
        pg_temp.panel($q$select public.katalog_yukle('{A}', 'katalog_model_stok', '[]'::jsonb, 'stok_hareket', false)::text$q$)),
  (306, 'K3 RPC çağrıları sonrası katalog.cagiran ayarı temiz (etiket sızmadı)', '',
        pg_temp.dene(null, $q$select coalesce(current_setting('katalog.cagiran', true), '')$q$));

-- ═════════════════════════════════════════════════════════════════════════════
-- K4 · etiketsiz doğrudan yazım (rol × etiket taklidi)
-- ═════════════════════════════════════════════════════════════════════════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (401, 'K4 postgres etiketsiz UPDATE stok_adedi: 42501 etiket kapısı', 'HATA 42501/ETIKET',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 9 where model_id = '{M1}' returning 1) select count(*)::text from u$q$)),
  (402, 'K4 service_role etiketsiz UPDATE stok_adedi: 42501 etiket kapısı', 'HATA 42501/ETIKET',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 9 where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'service_role')),
  (403, 'K4 service_role etiketsiz INSERT: 42501 etiket kapısı', 'HATA 42501/ETIKET',
        pg_temp.dene(null, $q$with i as (insert into public.katalog_model_stok (tenant_id, model_id, stok_adedi) values ('{A}', '{M3}', 2) returning 1) select count(*)::text from i$q$, 'service_role')),
  (404, 'K4 authenticated UPDATE: tablo yetkisi yok', 'HATA 42501/YETKI',
        pg_temp.dene('u_admin', $q$with u as (update public.katalog_model_stok set stok_adedi = 9 where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'authenticated')),
  (405, 'K4 anon UPDATE: tablo yetkisi yok', 'HATA 42501/YETKI',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 9 where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'anon')),
  (406, 'K4 authenticated stok_hareket etiketini kendisi kursa bile tablo yetkisi reddeder (UPDATE)', 'HATA 42501/YETKI',
        pg_temp.dene('u_admin', $q$with u as (update public.katalog_model_stok set stok_adedi = 9 where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'authenticated', 'stok_hareket')),
  (407, 'K4 authenticated stok_hareket etiketini kendisi kursa bile tablo yetkisi reddeder (INSERT)', 'HATA 42501/YETKI',
        pg_temp.dene('u_admin', $q$with i as (insert into public.katalog_model_stok (tenant_id, model_id, stok_adedi) values ('{A}', '{M3}', 2) returning 1) select count(*)::text from i$q$, 'authenticated', 'stok_hareket')),
  (408, 'K4 anon stok_hareket etiketini kendisi kursa bile tablo yetkisi reddeder', 'HATA 42501/YETKI',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 9 where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'anon', 'stok_hareket')),
  (409, 'K4 authenticated SELECT da yok (tablo kapalı)', 'HATA 42501/YETKI',
        pg_temp.dene('u_admin', $q$select count(*)::text from public.katalog_model_stok$q$, 'authenticated')),
  (410, 'K4 bilinmeyen etiket (stok) etiket kapısından geçemez', 'HATA 42501/ETIKET',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 9 where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok')),
  (411, 'K4 boş etiket etiket kapısından geçemez', 'HATA 42501/ETIKET',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 9 where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', '')),
  (412, 'K4 reddedilen yazımlar sonrası satır DEĞİŞMEDİ', '0,7,R-2',
        pg_temp.dene(null, $q$select stok_adedi || ',' || dusuk_stok_esigi || ',' || depo_yeri from public.katalog_model_stok where model_id = '{M1}'$q$));

-- ═════════════════════════════════════════════════════════════════════════════
-- K5 · stok_hareket etiketi: yalnız katalog_model_stok.stok_adedi
-- ═════════════════════════════════════════════════════════════════════════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (501, 'K5 etiketle yalnız stok_adedi UPDATE yazılır (postgres)', '5',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 5 where model_id = '{M1}' returning stok_adedi) select stok_adedi::text from u$q$, 'postgres', 'stok_hareket')),
  (502, 'K5 etiketle yalnız stok_adedi UPDATE yazılır (service_role: tablo yetkisi var)', '8',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 8 where model_id = '{M1}' returning stok_adedi) select stok_adedi::text from u$q$, 'service_role', 'stok_hareket')),
  (503, 'K5 etiketle stok_adedi + dusuk_stok_esigi: reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 1, dusuk_stok_esigi = 2 where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (504, 'K5 etiketle yalnız dusuk_stok_esigi: reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set dusuk_stok_esigi = 2 where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (505, 'K5 etiketle yalnız depo_yeri: reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set depo_yeri = 'X' where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (506, 'K5 etiketle yalnız barkod: reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set barkod = 'X' where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (507, 'K5 etiketle created_at: reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set created_at = created_at - interval '1 day' where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (508, 'K5 etiketle model_id (anahtar) değişimi: reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set model_id = '{M3}' where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (509, 'K5 etiketle tenant_id değişimi: reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set tenant_id = '{B}' where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (510, 'K5 etiketle bile tablo CHECK''i geçerli: negatif stok_adedi', 'HATA 23514/katalog_model_stok_stok_adedi_ck',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = -1 where model_id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (511, 'K5 reddedilen yazımlar sonrası yalnız 502 değişikliği duruyor (stok_adedi 8, eşik 7, depo R-2)', '8,7,R-2',
        pg_temp.dene(null, $q$select stok_adedi || ',' || dusuk_stok_esigi || ',' || depo_yeri from public.katalog_model_stok where model_id = '{M1}'$q$)),
  (512, 'K5 etiketle yeni özet satırı (yalnız anahtar + stok_adedi) INSERT edilir', '3',
        pg_temp.dene(null, $q$with i as (insert into public.katalog_model_stok (tenant_id, model_id, stok_adedi) values ('{A}', '{M2}', 3) returning stok_adedi) select stok_adedi::text from i$q$, 'postgres', 'stok_hareket')),
  (513, 'K5 etiketle INSERT depo_yeri dolu: reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with i as (insert into public.katalog_model_stok (tenant_id, model_id, stok_adedi, depo_yeri) values ('{A}', '{M3}', 1, 'X') returning 1) select count(*)::text from i$q$, 'postgres', 'stok_hareket')),
  (514, 'K5 etiketle INSERT dusuk_stok_esigi dolu: reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with i as (insert into public.katalog_model_stok (tenant_id, model_id, stok_adedi, dusuk_stok_esigi) values ('{A}', '{M3}', 1, 4) returning 1) select count(*)::text from i$q$, 'postgres', 'stok_hareket')),
  (515, 'K5 etiketle INSERT barkod dolu: reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with i as (insert into public.katalog_model_stok (tenant_id, model_id, stok_adedi, barkod) values ('{A}', '{M3}', 1, 'X') returning 1) select count(*)::text from i$q$, 'postgres', 'stok_hareket')),
  (516, 'K5 B benzeri upsert (INSERT ... ON CONFLICT DO UPDATE SET stok_adedi = eski + yeni) çalışır', '7',
        pg_temp.dene(null, $q$with u as (insert into public.katalog_model_stok (tenant_id, model_id, stok_adedi) values ('{A}', '{M2}', 4) on conflict (model_id) do update set stok_adedi = public.katalog_model_stok.stok_adedi + excluded.stok_adedi returning stok_adedi) select stok_adedi::text from u$q$, 'postgres', 'stok_hareket')),
  (517, 'K5 upsert DO UPDATE depo_yeri da yazarsa reddedilir', 'HATA 42501/STOK_KOLON',
        pg_temp.dene(null, $q$with u as (insert into public.katalog_model_stok (tenant_id, model_id, stok_adedi) values ('{A}', '{M2}', 4) on conflict (model_id) do update set stok_adedi = excluded.stok_adedi, depo_yeri = 'X' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (518, 'K5 etiketle katalog_model (başka katalog tablosu) UPDATE: reddedilir', 'HATA 42501/STOK_TABLO',
        pg_temp.dene(null, $q$with u as (update public.katalog_model set ad_tr = 'X' where id = '{M1}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (519, 'K5 etiketle katalog_marka UPDATE: reddedilir', 'HATA 42501/STOK_TABLO',
        pg_temp.dene(null, $q$with u as (update public.katalog_marka set ad = 'X' where id = '{MARKA}' returning 1) select count(*)::text from u$q$, 'postgres', 'stok_hareket')),
  (520, 'K5 etiketle etiket kapısı DIŞI tabloya (icerik_yasal, kural satırı yok) INSERT: reddedilir', 'HATA 42501/STOK_TABLO',
        pg_temp.dene(null, $q$with i as (insert into public.icerik_yasal (tenant_id, kod, baslik_tr, surum) values ('{A}', 'k19', 'K19', '1') returning 1) select count(*)::text from i$q$, 'postgres', 'stok_hareket')),
  (521, 'K5 etiketle DELETE: fiziksel silme yok', 'HATA 42501/SILME',
        pg_temp.dene(null, $q$with d as (delete from public.katalog_model_stok where model_id = '{M2}' returning 1) select count(*)::text from d$q$, 'postgres', 'stok_hareket')),
  (522, 'K5 denetim: stok_hareket UPDATE ve upsert denetim satırı YAZMADI (atla:stok_adedi; panel UPDATE satırları 214 ile aynı)', '2',
        pg_temp.dene(null, $q$select count(*)::text from public.admin_audit_log where table_name = 'katalog_model_stok' and action = 'UPDATE'$q$)),
  (523, 'K5 denetim: yeni özet satırları INSERT olarak yazılır (atla yalnız UPDATE farkına uygulanır): M1 panel + M2 etiketli', '2',
        pg_temp.dene(null, $q$select count(*)::text from public.admin_audit_log where table_name = 'katalog_model_stok' and action = 'INSERT'$q$)),
  (524, 'K5 etiketi bırakınca (boş) aynı UPDATE yine etiket kapısına takılır', 'HATA 42501/ETIKET',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 5 where model_id = '{M1}' returning 1) select count(*)::text from u$q$)),
  (525, 'K5 etiket çağrılar arasında SIZMADI', '',
        pg_temp.dene(null, $q$select coalesce(current_setting('katalog.cagiran', true), '')$q$));

-- ═════════════════════════════════════════════════════════════════════════════
-- K6 · TRUNCATE ve tablo yetkileri
-- ═════════════════════════════════════════════════════════════════════════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (601, 'K6 service_role TRUNCATE: reddedilir', 'HATA 42501/YETKI',
        pg_temp.dene(null, 'truncate table public.katalog_model_stok', 'service_role', null, true)),
  (602, 'K6 TRUNCATE reddi sonrası satırlar yerinde', '2',
        pg_temp.dene(null, $q$select count(*)::text from public.katalog_model_stok$q$)),
  (603, 'K6 service_role TRUNCATE yetkisi yok', 'false',
        (select has_table_privilege('service_role', 'public.katalog_model_stok', 'truncate')::text)),
  (604, 'K6 service_role ALL DARALTILMADI: select, insert, update, delete, references, trigger sürüyor', 'true,true,true,true,true,true',
        (select has_table_privilege('service_role', 'public.katalog_model_stok', 'select')::text || ',' || has_table_privilege('service_role', 'public.katalog_model_stok', 'insert')::text
             || ',' || has_table_privilege('service_role', 'public.katalog_model_stok', 'update')::text || ',' || has_table_privilege('service_role', 'public.katalog_model_stok', 'delete')::text
             || ',' || has_table_privilege('service_role', 'public.katalog_model_stok', 'references')::text || ',' || has_table_privilege('service_role', 'public.katalog_model_stok', 'trigger')::text)),
  (605, 'K6 anon ve authenticated tabloda hiçbir yetki taşımaz', 'false,false',
        (select has_table_privilege('anon', 'public.katalog_model_stok', 'select, insert, update, delete, truncate, references, trigger')::text || ','
             || has_table_privilege('authenticated', 'public.katalog_model_stok', 'select, insert, update, delete, truncate, references, trigger')::text)),
  (606, 'K6 anon ve authenticated hiçbir kolonda yetki taşımaz', '0',
        (select count(*)::text from pg_attribute a where a.attrelid = 'public.katalog_model_stok'::regclass and a.attnum > 0 and not a.attisdropped
            and (has_column_privilege('anon', 'public.katalog_model_stok', a.attnum, 'select, insert, update, references')
                 or has_column_privilege('authenticated', 'public.katalog_model_stok', a.attnum, 'select, insert, update, references')))),
  (607, 'K6 RLS açık (politika yok)', 'true,0',
        (select c.relrowsecurity::text || ',' || (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = 'katalog_model_stok')::text from pg_class c where c.oid = 'public.katalog_model_stok'::regclass));

-- ═════════════════════════════════════════════════════════════════════════════
-- K7 · ACL ve gövde işaretleri
-- ═════════════════════════════════════════════════════════════════════════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (701, 'K7 katalog_tablo_kurali: hiçbir istemci rolüne ve PUBLIC e açık değil', 'anon=false,auth=false,srv=false,public_kapali=true', pg_temp.fn_acl('public.katalog_tablo_kurali(text)')),
  (702, 'K7 katalog_dogrulama_tetik: hiçbir istemci rolüne ve PUBLIC e açık değil', 'anon=false,auth=false,srv=false,public_kapali=true', pg_temp.fn_acl('public.katalog_dogrulama_tetik()')),
  (703, 'K7 katalog_yetki_coz kapalı (değişmedi)', 'anon=false,auth=false,srv=false,public_kapali=true', pg_temp.fn_acl('public.katalog_yetki_coz(uuid,text)')),
  (704, 'K7 katalog_yukle: authenticated ve service_role açık, anon kapalı (değişmedi)', 'anon=false,auth=true,srv=true,public_kapali=true', pg_temp.fn_acl('public.katalog_yukle(uuid,text,jsonb,text,boolean)')),
  (705, 'K7 kapı DEFINER, kural fonksiyonu INVOKER ve immutable', 'true,false,i',
        (select (select prosecdef::text from pg_proc where oid = 'public.katalog_dogrulama_tetik()'::regprocedure) || ',' || (select prosecdef::text from pg_proc where oid = 'public.katalog_tablo_kurali(text)'::regprocedure)
             || ',' || (select provolatile::text from pg_proc where oid = 'public.katalog_tablo_kurali(text)'::regprocedure))),
  (706, 'K7 iki fonksiyonda search_path boş', 'true,true',
        (select (select (proconfig = array['search_path=""'])::text from pg_proc where oid = 'public.katalog_dogrulama_tetik()'::regprocedure) || ',' || (select (proconfig = array['search_path=""'])::text from pg_proc where oid = 'public.katalog_tablo_kurali(text)'::regprocedure))),
  (707, 'K7 denetim tetiği atla:stok_adedi taşır', 'true',
        (select (pg_get_triggerdef(oid) like '%denetim_izi_yaz(''atla:stok_adedi'')%')::text from pg_trigger where tgrelid = 'public.katalog_model_stok'::regclass and tgname = 'denetim_izi_katalog_model_stok')),
  (708, 'K7 katalog_yetki_coz kapalı listesi stok_hareket İÇERMEZ (etiket RPC üzerinden alınamaz)', 'false',
        (select (prosrc like '%stok_hareket%')::text from pg_proc where oid = 'public.katalog_yetki_coz(uuid,text)'::regprocedure)),
  (709, 'K7 katalog_model_stok üzerinde tam üç katalog tetiği', '3',
        (select count(*)::text from pg_trigger where tgrelid = 'public.katalog_model_stok'::regclass and not tgisinternal
            and tgname in ('zz_katalog_model_stok_dogrula_tg', 'katalog_model_stok_silme_engeli_tg', 'denetim_izi_katalog_model_stok'))),
  (710, 'K7 doğrulama tetiği hâlâ en son BEFORE tetiği (ada göre)', 'zz_katalog_model_stok_dogrula_tg',
        (select max(g.tgname::text collate "C") from pg_trigger g where g.tgrelid = 'public.katalog_model_stok'::regclass and not g.tgisinternal
            and (g.tgtype & 2) = 2 and (g.tgtype & 1) = 1 and (g.tgtype & 20) <> 0)),
  (711, 'K7 diğer 26 tabloda denetim tetiği argümansız kaldı (atla yalnız stok tablosunda)', '0',
        (select count(*)::text from pg_trigger g where g.tgname like 'denetim\_izi\_katalog\_%' and g.tgname <> 'denetim_izi_katalog_model_stok' and g.tgnargs > 0));

-- ═════════════════════════════════════════════════════════════════════════════
-- K9 · BİLGİ ölçümü: KAPATILMAYAN taban (bilerek dar tutuldu; yön değişirse bu satır kasıtlı olarak IHLAL verir ve yeniden karara bağlanır)
-- ═════════════════════════════════════════════════════════════════════════════
-- Kapı yalnız `stok_hareket` etiketini dar tutar. Ham SQL oturumunun (postgres, service_role bağlantı dizesi) M2'nin üç eski etiketinden biriyle stok_adedi'ni yazması
-- tetikte ENGELLENMEZ (RPC yolu kurali ile kapalıdır; etiket zaten kaza koruması, kanıt değildir; istemci yolunda tablo yetkisi yok). Sıkılaştırma Adım B'de değerlendirilir.
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (901, 'K9 BİLGİ: service_role + panel etiketiyle HAM UPDATE stok_adedi yazılabilir (tetik üç eski etiketi stok_adedi için sınırlamıyor; ölçüm)', '9',
        pg_temp.dene(null, $q$with u as (update public.katalog_model_stok set stok_adedi = 9 where model_id = '{M2}' returning stok_adedi) select stok_adedi::text from u$q$, 'service_role', 'panel'));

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
