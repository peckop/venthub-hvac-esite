-- ALT-276 ERP-1a — GÖLGE SINAMASI: yetki davranışı (tek koşum, kendi kendini yoklar, işlem sonunda GERİ ALINIR).
--
-- ⭐KOŞUM: CI'da postgres:16 hattı bu betiği src/__tests__/conformance/erp1a-yetki-pg.test.ts ile koşar (taban + önsöz + migration +
-- bu betik; "IHLAL 0", tohum sayıları, migration'ın ikinci uygulaması ve betiğin ikinci koşusu). Betik koşum sonucu aynı testte
-- doğrulanır; yeni kol eklenince testin satır sayısı beklentisi betik metninden hesaplanır (elle sayı yok).
--
-- NEREDE KOŞAR: YALNIZ `node scripts/db/golge-kur.mjs --ad <ad>` ile kurulmuş gölge veritabanında. Canlıda ASLA: kiracı, kullanıcı ve
-- rol satırı yazar (işlem ROLLBACK ile biter; canlıya yazan hiçbir şey kalıcı olmaz) ve `auth.uid()` fonksiyonunu YENİDEN TANIMLAR.
-- Üç koruma SQL İÇİNDE: (1) `current_database()` adında "golge" yoksa İSTİSNA; (2) auth.uid()/auth.role() yalnız önsözün sabit
-- NULL stub'ıysa değiştirilir (gerçek Supabase fonksiyonuna dokunulmaz); (3) her şey tek işlemde, sonunda ROLLBACK.
--
-- ÖN KOŞUL: 20261214083243_erp1a_yetki_ayar.sql gölgede uygulanmış olmalı (golge-kur taban tarihinden yeni migration'ları kendisi
-- uygular). Gölgede `tenants` boş olabilir: migration tohumu yalnız o anda var olan kiracılara yazar; bu betik kendi iki kiracısı
-- için AYNI tohumu yazar (aşağıdaki rol_oracle; erp1a-yetki-ayar.test.ts bu tablonun migration tohumuyla ve prototiple eşitliğini sınar).
--
-- NASIL (gölge adı örnek):
--   docker exec -i supabase_db_venthub-hvac psql -U postgres -d golge_erp1a -v ON_ERROR_STOP=1 -X < scripts/db/checks/erp1a_yetki.sql
-- İKİ KEZ KOŞU (migration idempotent mi): gölge kurulduktan SONRA migration dosyasını ikinci kez uygula, hatasız bitmeli, sonra betiği koş:
--   docker exec -i supabase_db_venthub-hvac psql -U postgres -d golge_erp1a -v ON_ERROR_STOP=1 -X < supabase/migrations/20261214083243_erp1a_yetki_ayar.sql
-- Betiğin kendisi de iki kez koşulabilir (her şey geri alınır). Betik içinde tohum fonksiyonu da iki kez çağrılır (K10).
--
-- ÇIKTI: sira | etiket | beklenen | gozlenen | sonuc. Tek bir 'IHLAL' = migration ya da karar mantığı yanlış. Son satır özet.
-- Hata kodları (42501 yetki/RLS reddi, 23514 CHECK, 23503 FK, 23502 NOT NULL, 23505 tekillik, 22004 boş argüman): 'HATA <sqlstate>'.
-- Yazma kolları CTE ile ve RETURNING ile sayılır: RLS bir UPDATE'i sessizce 0 satıra düşürür, INSERT'i 42501 ile reddeder.
--
-- KOLLAR: K1 izin matrisi (erp_yetkilerim, rol × modül × eylem) · K2 nokta kararları, paket dışı, token'a değil tabloya bakma ·
--   K3 firma rolü · K4 PANELSIZ (user) ve oturumsuz: 4 yetki/ayar tablosunda 0 satır · K5 kiracılar arası 0 · K6 yazma kapıları ·
--   K7 sayaç: tekillik, tür ayrımı, authenticated/anon/service_role EXECUTE reddi, restrictive politikanın grant olsa bile tutması ·
--   K8 ACL: fonksiyon ve tablo yetkileri · K9 CHECK ve bileşik FK reddi · K10 tohum idempotent ·
--   K11 firma_ayar gorunum ve genel (OPS-718): tohumun tenants.styles/config'ten sorguyla kopyası (uzunluk koruması dahil), okuma panel kapısı,
--   yazma firma_ayar eylemi (YALNIZ super_admin ve admin; depo para birimi, dil, logo, renk, bildirimi YAZAMAZ ama stok ayarını yazar; OPS kararı),
--   biçim kısıtı (fazla anahtar, JSON null, sayı, küme dışı değer), ve tenants.abonelik_plani kolonu (nullable, kısıtsız, boş).
-- ⚠ÖLÇMEDİĞİ (adıyla): iki bağlantıdan EŞZAMANLI sayaç çağrısı (bu betik tek oturum; tekillik tasarımı INSERT .. ON CONFLICT DO UPDATE
--   satır kilidine dayanır, K7 yalnız ardışık 200 çağrıyı sınar); 10 bin satırlık EXPLAIN ANALYZE (cari/proje tabloları ERP-1b'dedir);
--   canlıdaki gerçek auth.uid() (burada claim okuyan taklit) ve canlı ACL (merge sonrası migration sonundaki sorgular ölçer);
--   canlı tenants.styles/config değerlerinin biçimi (burada fixture değerleri; migration'ın "Merge ÖNCESİ ölçüm" sorgusu canlıyı ölçer);
--   tenants.styles/config/theme_config/features'a hiçbir yazım yapılmadığı (migration bu alanlara yazmaz; betik yalnız firma_ayar tohumunun kopya mantığını sınar).

begin;

do $$
begin
  if current_database() !~ 'golge' then
    raise exception 'erp1a_yetki: yalniz golge veritabaninda kosar (su an: %)', current_database() using errcode = '42501';
  end if;
  if to_regclass('public.erp_sayac') is null then
    raise exception 'erp1a_yetki: once 20261214083243_erp1a_yetki_ayar.sql golgede uygulanmali';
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
    raise exception 'erp1a_yetki: auth.uid() onsozun NULL stubi degil; gercek fonksiyona dokunulmaz';
  end if;
  if v_rol is null or v_rol ~ 'null::text' then
    create or replace function auth.role() returns text language sql stable as $f$
      select (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role'
    $f$;
  end if;
end $$;

-- Önsöz ve taban şema kullanım yetkisini rollere vermemiş olabilir; canlıda Supabase verir. Yalnız bu işlemde.
grant usage on schema auth to anon, authenticated, service_role;

-- Fixture kurulumunda kullanıcı tetikleri (handle_new_user vb.) ve FK tetikleri kapalı; ölçüm başlamadan 'origin'e dönülür.
set local session_replication_role = replica;

-- ───────── kimlikler ─────────
create temp table kimlik (token text primary key, id uuid not null);
insert into kimlik (token, id)
select t, ('00000000-0000-0000-0000-' || lpad(to_hex(n), 12, '0'))::uuid
  from (values
    ('A', 1), ('B', 2), ('C', 3), ('D', 4), ('E', 5),
    ('u_super', 16), ('u_admin', 17), ('u_mod', 18), ('u_wh', 19), ('u_sales', 20), ('u_viewer', 21), ('u_user', 22),
    ('u_muh', 23), ('u_firma', 24), ('u_sef', 25), ('u_userfirma', 26), ('u_yetim', 27),
    ('v_super', 32), ('v_sales', 33),
    ('r_tek', 48), ('r_sef', 49)
  ) v (t, n);

-- Rol tanımı: moduller.js:39 ROLLER ve :54 YETKI (birebir) + muhasebe (OPS 14 Aralık: Vitrin-ERP hazır rol Muhasebeci).
-- ⚠Migration tohumuyla AYNI olmak zorunda: erp1a-yetki-ayar.test.ts bu satırları migration ve prototip değerleriyle karşılaştırır.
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

-- Tohum (migration tohumunun aynısı; idempotent). Gölgede tenants boşsa migration kimseye yazmamıştır.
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

-- firma_ayar gorunum ve genel tohumu (OPS-718): migration tohumunun AYNI sorgusu, yalnız `where t.id = p_kiraci` ile tek kiracıya daraltılmış.
-- ⚠Sorgu gövdesi migration ile aynı olmak zorunda: erp1a-yetki-ayar.test.ts iki dosyadaki `select t.id, 'gorunum', ... from public.tenants t`
-- ve `select t.id, 'genel', ... from public.tenants t` parçalarını karşılaştırır.
create function pg_temp.firma_tohum(p_kiraci uuid) returns void language plpgsql as $f$
begin
  insert into public.firma_ayar (tenant_id, alan, deger)
  select t.id, 'gorunum',
         jsonb_strip_nulls(jsonb_build_object(
           'birincil_renk', case when char_length(btrim(t.styles ->> 'primaryColor')) between 1 and 64 then btrim(t.styles ->> 'primaryColor') end,
           'ikincil_renk', case when char_length(btrim(t.styles ->> 'secondaryColor')) between 1 and 64 then btrim(t.styles ->> 'secondaryColor') end,
           'logo_yolu', case when char_length(coalesce(nullif(btrim(t.config ->> 'brand_logo_url'), ''), nullif(btrim(t.config ->> 'brandLogoUrl'), ''), nullif(btrim(t.styles ->> 'logoUrl'), ''))) between 1 and 1000
                             then coalesce(nullif(btrim(t.config ->> 'brand_logo_url'), ''), nullif(btrim(t.config ->> 'brandLogoUrl'), ''), nullif(btrim(t.styles ->> 'logoUrl'), '')) end
         ))
    from public.tenants t where t.id = p_kiraci
  on conflict (tenant_id, alan) do nothing;
  insert into public.firma_ayar (tenant_id, alan, deger)
  select t.id, 'genel', jsonb_build_object('varsayilan_dil', 'tr', 'para_birimi', 'TRY')
    from public.tenants t where t.id = p_kiraci
  on conflict (tenant_id, alan) do nothing;
end
$f$;

-- ───────── fixture ─────────
insert into public.tenants (id, name) select id, 'erp1a-' || token from kimlik where token in ('A', 'B', 'C', 'D', 'E');
-- Tohumun kopya mantığını ölçmek için kiracı verisi (fixture değerleri; canlı değil). A: boşluklu renk (btrim); logo için ÜÇ yazımın hepsi var,
-- öncelik brand_logo_url (sonra brandLogoUrl, sonra styles.logoUrl). B: styles/config boş ('{}' → gorunum '{}'). C: uzunluk koruması ve tür:
-- 100 karakterlik renk düşer, JSON sayı dizgeye çevrilip kopyalanır, boşluk-only logo düşer. D: yalnız config.brandLogoUrl. E: yalnız styles.logoUrl.
update public.tenants set
  styles = jsonb_build_object('primaryColor', ' #aa0000 ', 'secondaryColor', '#00aa00', 'logoUrl', 'https://golge.invalid/ucuncu.png'),
  config = jsonb_build_object('brand_logo_url', 'https://golge.invalid/logo.png', 'brandLogoUrl', 'https://golge.invalid/ikinci.png')
 where id = (select id from kimlik where token = 'A');
update public.tenants set
  styles = jsonb_build_object('primaryColor', repeat('x', 100), 'secondaryColor', 5),
  config = jsonb_build_object('brand_logo_url', '   ')
 where id = (select id from kimlik where token = 'C');
update public.tenants set config = jsonb_build_object('brandLogoUrl', 'https://golge.invalid/d.png') where id = (select id from kimlik where token = 'D');
update public.tenants set styles = jsonb_build_object('logoUrl', 'https://golge.invalid/e.png') where id = (select id from kimlik where token = 'E');
-- Yalnız id: betik e-postayı okumaz; depo döküm kapısı (R2) kişisel alan sütununa yazan INSERT'i reddeder.
insert into auth.users (id) select id from kimlik where token like 'u\_%' or token like 'v\_%';

insert into public.user_profiles (id, role, tenant_id)
select k.id, p.rol, (select id from kimlik where token = p.kiraci)
  from (values
    ('u_super', 'super_admin', 'A'), ('u_admin', 'admin', 'A'), ('u_mod', 'moderator', 'A'), ('u_wh', 'warehouse', 'A'),
    ('u_sales', 'sales', 'A'), ('u_viewer', 'viewer', 'A'), ('u_user', 'user', 'A'),
    ('u_muh', 'viewer', 'A'), ('u_firma', 'sales', 'A'), ('u_sef', 'viewer', 'A'), ('u_userfirma', 'user', 'A'),
    ('v_super', 'super_admin', 'B'), ('v_sales', 'sales', 'B')
  ) p (token, rol, kiraci)
  join kimlik k on k.token = p.token;   -- u_yetim: auth.users var, profil YOK (bilerek)

do $$
begin
  perform pg_temp.tohum((select id from pg_temp.kimlik where token = 'A'));
  perform pg_temp.tohum((select id from pg_temp.kimlik where token = 'B'));
end $$;
-- Paket dışı: B kiracısında cari modülü abone değil.
delete from public.tenant_modules where tenant_id = (select id from kimlik where token = 'B') and modul = 'cari';

-- Firma rolleri (A): teknisyen = prototip ONERI (servis g/e/d, stok g, iade g); sef = yalnız onayla eylemi ve servis'i görür.
insert into public.tenant_roles (id, tenant_id, kod, ad, sistem, moduller, eylemler) values
  ((select id from kimlik where token = 'r_tek'), (select id from kimlik where token = 'A'), 'teknisyen', 'Teknisyen', false, '{}', '{}'),
  ((select id from kimlik where token = 'r_sef'), (select id from kimlik where token = 'A'), 'sef', 'Sef', false, '{}', array['onayla']);
insert into public.role_permissions (tenant_id, rol_id, alan, g, e, d, s) values
  ((select id from kimlik where token = 'A'), (select id from kimlik where token = 'r_tek'), 'servis', true, true, true, false),
  ((select id from kimlik where token = 'A'), (select id from kimlik where token = 'r_tek'), 'stok', true, false, false, false),
  ((select id from kimlik where token = 'A'), (select id from kimlik where token = 'r_tek'), 'iade', true, false, false, false),
  ((select id from kimlik where token = 'A'), (select id from kimlik where token = 'r_sef'), 'servis', true, false, false, false);
insert into public.kullanici_rol (tenant_id, kullanici_id, rol_id)
select (select id from kimlik where token = 'A'), (select id from kimlik where token = a.kullanici), a.rol_id
  from (values
    ('u_firma', (select id from kimlik where token = 'r_tek')),
    ('u_sef', (select id from kimlik where token = 'r_sef')),
    ('u_userfirma', (select id from kimlik where token = 'r_tek')),
    ('u_muh', (select id from public.tenant_roles where tenant_id = (select id from kimlik where token = 'A') and kod = 'muhasebe'))
  ) a (kullanici, rol_id);

insert into public.firma_ayar (tenant_id, alan, deger) values
  ((select id from kimlik where token = 'A'), 'cari', '{"v":1}'), ((select id from kimlik where token = 'A'), 'teklif', '{"v":1}'),
  ((select id from kimlik where token = 'A'), 'stok', '{"v":1}'), ((select id from kimlik where token = 'A'), 'donem', '{"v":1}'),
  ((select id from kimlik where token = 'B'), 'stok', '{"v":2}');
-- gorunum ve genel: migration tohumunun aynısı (A, B, C, D, E için; C, D ve E yalnız tohum ölçümü için, kullanıcıları yok).
do $$
begin
  perform pg_temp.firma_tohum((select id from pg_temp.kimlik where token = 'A'));
  perform pg_temp.firma_tohum((select id from pg_temp.kimlik where token = 'B'));
  perform pg_temp.firma_tohum((select id from pg_temp.kimlik where token = 'C'));
  perform pg_temp.firma_tohum((select id from pg_temp.kimlik where token = 'D'));
  perform pg_temp.firma_tohum((select id from pg_temp.kimlik where token = 'E'));
end $$;
insert into public.kullanici_tercih (tenant_id, kullanici_id, anahtar, deger) values
  ((select id from kimlik where token = 'A'), (select id from kimlik where token = 'u_super'), 'tema', '{"v":1}'),
  ((select id from kimlik where token = 'A'), (select id from kimlik where token = 'u_sales'), 'tema', '{"v":1}'),
  ((select id from kimlik where token = 'A'), (select id from kimlik where token = 'u_user'), 'tema', '{"v":1}'),
  ((select id from kimlik where token = 'B'), (select id from kimlik where token = 'v_super'), 'tema', '{"v":1}');

set local session_replication_role = origin;

-- ───────── yardımcılar ─────────
-- dene: p_kim kimlik adı (NULL = oturumsuz), p_rol veritabanı rolü ('postgres' = rol değiştirme). SQL içindeki {A} {B} {u_super} ... kimliğe çevrilir.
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

create function pg_temp.yurut(p_sql text) returns void language plpgsql as $f$
begin
  execute p_sql;
end
$f$;

-- Beklenen matris dizgesi: rol_oracle ∩ paket, katalog çıkar, modülsüz '*' satırları eklenir.
create function pg_temp.beklenen(p_kod text, p_paket text[]) returns text language sql as $f$
  select coalesce(string_agg(k, ',' order by k collate "C"), '')
    from (
      select m || ':' || e as k
        from pg_temp.rol_oracle r, unnest(r.moduller) m, unnest(r.eylemler) e
       where r.kod = p_kod and m = any (p_paket) and m <> 'katalog'
      union all
      select '*:' || e from pg_temp.rol_oracle r, unnest(r.eylemler) e where r.kod = p_kod
    ) x
$f$;

create function pg_temp.fn_acl(p_fn text, p_srv boolean) returns text language sql as $f$
  select 'anon=' || has_function_privilege('anon', p_fn, 'execute')::text
      || ',auth=' || has_function_privilege('authenticated', p_fn, 'execute')::text
      || case when p_srv then ',srv=' || has_function_privilege('service_role', p_fn, 'execute')::text else '' end
      || ',public_kapali=' || (select (p.proacl is not null and not exists (
                          select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE'))::text
                          from pg_proc p where p.oid = p_fn::regprocedure)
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

-- bildirim ekleme yardımcısı: ekler, sayıyı döndürür, satırı temizler (iki kiracıda da).
create function pg_temp.bildirim_ekle(p_kim text, p_kiraci text) returns text language plpgsql as $f$
declare
  v text;
begin
  v := pg_temp.dene(p_kim, 'with i as (insert into public.firma_ayar (tenant_id, alan, deger) values (''{' || p_kiraci || '}'', ''bildirim'', ''{}''::jsonb) returning 1) select count(*)::text from i');
  delete from public.firma_ayar where alan = 'bildirim';
  return v;
end
$f$;

create temp table sonuc (sira int not null, etiket text not null, beklenen text, gozlenen text);

-- Paket dizgeleri
create function pg_temp.paket_a() returns text[] language sql as $f$ select array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[] $f$;
create function pg_temp.paket_b() returns text[] language sql as $f$ select array['satis', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[] $f$;

-- ═════════ K1 · izin matrisi: erp_yetkilerim() her rol için oracle ile birebir (katalog yok, '*' modülsüz) ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (101, 'K1 super_admin matris', pg_temp.beklenen('super_admin', pg_temp.paket_a()), pg_temp.dene('u_super', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (102, 'K1 admin matris', pg_temp.beklenen('admin', pg_temp.paket_a()), pg_temp.dene('u_admin', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (103, 'K1 moderator matris', pg_temp.beklenen('moderator', pg_temp.paket_a()), pg_temp.dene('u_mod', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (104, 'K1 warehouse matris', pg_temp.beklenen('warehouse', pg_temp.paket_a()), pg_temp.dene('u_wh', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (105, 'K1 sales matris', pg_temp.beklenen('sales', pg_temp.paket_a()), pg_temp.dene('u_sales', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (106, 'K1 viewer matris (yalnız modülsüz gor)', pg_temp.beklenen('viewer', pg_temp.paket_a()), pg_temp.dene('u_viewer', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (107, 'K1 user (panelsiz) matris BOŞ', '', pg_temp.dene('u_user', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (108, 'K1 muhasebe (sistem rolü, kullanici_rol ile atanmış; profil rolü viewer)', pg_temp.beklenen('muhasebe', pg_temp.paket_a()), pg_temp.dene('u_muh', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (109, 'K1 firma rolü teknisyen (servis g/e/d, stok g, iade g)', '*:degistir,*:ekle,*:gor,cari:degistir,cari:ekle,cari:gor,satis:gor,servis:degistir,servis:ekle,servis:gor,stok:gor', pg_temp.dene('u_firma', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (110, 'K1 firma rolü sef (onayla + servis g)', '*:gor,*:onayla,cari:gor,cari:onayla,servis:gor,servis:onayla', pg_temp.dene('u_sef', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (111, 'K1 user + firma rolü atanmış: firma rolü YOK SAYILIR', '', pg_temp.dene('u_userfirma', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (112, 'K1 profili olmayan kullanıcı', '', pg_temp.dene('u_yetim', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (113, 'K1 B kiracısı super_admin (cari paket dışı)', pg_temp.beklenen('super_admin', pg_temp.paket_b()), pg_temp.dene('v_super', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$)),
  (114, 'K1 B kiracısı sales (cari paket dışı)', pg_temp.beklenen('sales', pg_temp.paket_b()), pg_temp.dene('v_sales', $q$select coalesce(string_agg(modul || ':' || eylem, ',' order by (modul || ':' || eylem) collate "C"), '') from public.erp_yetkilerim()$q$));

-- ═════════ K2 · nokta kararları, paket dışı, token'a değil tabloya bakma, bilinmeyen girdi kapalı ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (201, 'K2 sales cari gor', 'true', pg_temp.dene('u_sales', $q$select public.erp_yetki_k('cari', 'gor')::text$q$)),
  (202, 'K2 sales stok gor (modül rolde yok)', 'false', pg_temp.dene('u_sales', $q$select public.erp_yetki_k('stok', 'gor')::text$q$)),
  (203, 'K2 sales satis sil (eylem rolde yok)', 'false', pg_temp.dene('u_sales', $q$select public.erp_yetki_k('satis', 'sil')::text$q$)),
  (204, 'K2 warehouse stok ayar (prototipte var)', 'true', pg_temp.dene('u_wh', $q$select public.erp_yetki_k('stok', 'ayar')::text$q$)),
  (205, 'K2 warehouse stok sil', 'false', pg_temp.dene('u_wh', $q$select public.erp_yetki_k('stok', 'sil')::text$q$)),
  (206, 'K2 muhasebe rolü muhasebe gor', 'true', pg_temp.dene('u_muh', $q$select public.erp_yetki_k('muhasebe', 'gor')::text$q$)),
  (207, 'K2 muhasebe rolü muhasebe ayar (YOK, OPS kararı)', 'false', pg_temp.dene('u_muh', $q$select public.erp_yetki_k('muhasebe', 'ayar')::text$q$)),
  (208, 'K2 muhasebe rolü cari gor (cariye giremez)', 'false', pg_temp.dene('u_muh', $q$select public.erp_yetki_k('cari', 'gor')::text$q$)),
  (209, 'K2 super_admin eylem kullanici', 'true', pg_temp.dene('u_super', $q$select public.erp_eylem_k('kullanici')::text$q$)),
  (210, 'K2 admin eylem kullanici (yalnız super_admin)', 'false', pg_temp.dene('u_admin', $q$select public.erp_eylem_k('kullanici')::text$q$)),
  (211, 'K2 super katalog gor: hesaplanır ama erp_yetkilerim göstermez (K1 katalog yok)', 'true', pg_temp.dene('u_super', $q$select public.erp_yetki_k('katalog', 'gor')::text$q$)),
  (212, 'K2 bilinmeyen modül', 'false', pg_temp.dene('u_super', $q$select public.erp_yetki_k('xyz', 'gor')::text$q$)),
  (213, 'K2 NULL modül', 'false', pg_temp.dene('u_super', $q$select public.erp_yetki_k(null, 'gor')::text$q$)),
  (214, 'K2 bilinmeyen eylem', 'false', pg_temp.dene('u_super', $q$select public.erp_yetki_k('satis', 'uc')::text$q$)),
  (215, 'K2 NULL eylem (modülsüz)', 'false', pg_temp.dene('u_super', $q$select public.erp_eylem_k(null)::text$q$)),
  (216, 'K2 B sales cari gor (paket dışı)', 'false', pg_temp.dene('v_sales', $q$select public.erp_yetki_k('cari', 'gor')::text$q$)),
  (217, 'K2 B sales satis gor', 'true', pg_temp.dene('v_sales', $q$select public.erp_yetki_k('satis', 'gor')::text$q$)),
  (218, 'K2 token super_admin + B kiracısı yazsa da rol ve kiracı TABLODAN: sales kullanici eylemi', 'false',
        pg_temp.dene('u_sales', $q$select public.erp_eylem_k('kullanici')::text$q$, 'authenticated', '{"user_role":"super_admin","app_metadata":{"role":"super_admin","tenant_id":"00000000-0000-0000-0000-000000000002"}}'::jsonb)),
  (219, 'K2 aynı token ile erp_kiracim A kalır', (select id::text from kimlik where token = 'A'),
        pg_temp.dene('u_sales', $q$select public.erp_kiracim()::text$q$, 'authenticated', '{"app_metadata":{"tenant_id":"00000000-0000-0000-0000-000000000002"}}'::jsonb)),
  (220, 'K2 oturumsuz erp_kiracim NULL', 'NULL', pg_temp.dene(null, $q$select public.erp_kiracim()::text$q$)),
  (221, 'K2 oturumsuz erp_yetki_k false', 'false', pg_temp.dene(null, $q$select public.erp_yetki_k('satis', 'gor')::text$q$)),
  -- 9. eylem firma_ayar (OPS kararı): yalnız super_admin ve admin; ayar eylemi ise depoda KALIR (stok ayarı).
  (222, 'K2 super_admin eylem firma_ayar', 'true', pg_temp.dene('u_super', $q$select public.erp_eylem_k('firma_ayar')::text$q$)),
  (223, 'K2 admin eylem firma_ayar', 'true', pg_temp.dene('u_admin', $q$select public.erp_eylem_k('firma_ayar')::text$q$)),
  (224, 'K2 warehouse eylem firma_ayar YOK (OPS kararı)', 'false', pg_temp.dene('u_wh', $q$select public.erp_eylem_k('firma_ayar')::text$q$)),
  (225, 'K2 warehouse eylem ayar KALIR (stok ayarı için)', 'true', pg_temp.dene('u_wh', $q$select public.erp_eylem_k('ayar')::text$q$)),
  (226, 'K2 sales, moderator, viewer, muhasebe: eylem firma_ayar yok', '0',
        (select count(*)::text from (values ('u_sales'), ('u_mod'), ('u_viewer'), ('u_muh')) k (kim)
          where pg_temp.dene(k.kim, $q$select public.erp_eylem_k('firma_ayar')::text$q$) <> 'false')),
  (227, 'K2 user (panelsiz) eylem firma_ayar yok', 'false', pg_temp.dene('u_user', $q$select public.erp_eylem_k('firma_ayar')::text$q$));

-- ═════════ K3 · firma rolü ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (301, 'K3 teknisyen servis degistir', 'true', pg_temp.dene('u_firma', $q$select public.erp_yetki_k('servis', 'degistir')::text$q$)),
  (302, 'K3 teknisyen stok ekle (stok alanında yalnız g)', 'false', pg_temp.dene('u_firma', $q$select public.erp_yetki_k('stok', 'ekle')::text$q$)),
  (303, 'K3 teknisyen stok gor', 'true', pg_temp.dene('u_firma', $q$select public.erp_yetki_k('stok', 'gor')::text$q$)),
  (304, 'K3 teknisyen cari ekle (servis alanı cari modülüne de eşlenir)', 'true', pg_temp.dene('u_firma', $q$select public.erp_yetki_k('cari', 'ekle')::text$q$)),
  (305, 'K3 teknisyen satis ekle (iade alanında yalnız g)', 'false', pg_temp.dene('u_firma', $q$select public.erp_yetki_k('satis', 'ekle')::text$q$)),
  (306, 'K3 teknisyen modülsüz ayar (eylemler boş)', 'false', pg_temp.dene('u_firma', $q$select public.erp_eylem_k('ayar')::text$q$)),
  (307, 'K3 teknisyen modülsüz kullanici', 'false', pg_temp.dene('u_firma', $q$select public.erp_eylem_k('kullanici')::text$q$)),
  (308, 'K3 sef servis onayla', 'true', pg_temp.dene('u_sef', $q$select public.erp_yetki_k('servis', 'onayla')::text$q$)),
  (309, 'K3 sef stok onayla (stok modülü açık değil)', 'false', pg_temp.dene('u_sef', $q$select public.erp_yetki_k('stok', 'onayla')::text$q$)),
  (310, 'K3 sef modülsüz onayla', 'true', pg_temp.dene('u_sef', $q$select public.erp_eylem_k('onayla')::text$q$)),
  (311, 'K3 user profil + firma rolü: servis gor', 'false', pg_temp.dene('u_userfirma', $q$select public.erp_yetki_k('servis', 'gor')::text$q$)),
  (312, 'K3 teknisyen sil (hiçbir alanda s yok)', 'false', pg_temp.dene('u_firma', $q$select public.erp_yetki_k('servis', 'sil')::text$q$)),
  (313, 'K3 teknisyen modülsüz firma_ayar (firma rolüne verilmez)', 'false', pg_temp.dene('u_firma', $q$select public.erp_eylem_k('firma_ayar')::text$q$)),
  (314, 'K3 sef modülsüz firma_ayar (firma rolüne verilmez; yalnız onayla var)', 'false', pg_temp.dene('u_sef', $q$select public.erp_eylem_k('firma_ayar')::text$q$));

-- ═════════ K4 · PANELSIZ (user) ve oturumsuz: yetki ve ayar tablolarında 0 satır; anon tümüyle kapalı ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (401, 'K4 user tenant_roles', '0', pg_temp.dene('u_user', $q$select count(*)::text from public.tenant_roles$q$)),
  (402, 'K4 user role_permissions', '0', pg_temp.dene('u_user', $q$select count(*)::text from public.role_permissions$q$)),
  (403, 'K4 user tenant_modules', '0', pg_temp.dene('u_user', $q$select count(*)::text from public.tenant_modules$q$)),
  (404, 'K4 user firma_ayar', '0', pg_temp.dene('u_user', $q$select count(*)::text from public.firma_ayar$q$)),
  (405, 'K4 user kullanici_rol', '0', pg_temp.dene('u_user', $q$select count(*)::text from public.kullanici_rol$q$)),
  (406, 'K4 user kullanici_tercih (kendi satırı fixture''da VAR)', '0', pg_temp.dene('u_user', $q$select count(*)::text from public.kullanici_tercih$q$)),
  (407, 'K4 user erp_kiracim NULL (varsayılan kiracıya düşmez)', 'NULL', pg_temp.dene('u_user', $q$select public.erp_kiracim()::text$q$)),
  (408, 'K4 user + firma rolü atanmış: kullanici_rol satırı görünmez', '0', pg_temp.dene('u_userfirma', $q$select count(*)::text from public.kullanici_rol$q$)),
  (409, 'K4 user + firma rolü: firma_ayar', '0', pg_temp.dene('u_userfirma', $q$select count(*)::text from public.firma_ayar$q$)),
  (410, 'K4 profili olmayan: tenant_roles', '0', pg_temp.dene('u_yetim', $q$select count(*)::text from public.tenant_roles$q$)),
  (411, 'K4 profili olmayan: erp_kiracim NULL', 'NULL', pg_temp.dene('u_yetim', $q$select public.erp_kiracim()::text$q$)),
  (412, 'K4 oturumsuz authenticated: firma_ayar', '0', pg_temp.dene(null, $q$select count(*)::text from public.firma_ayar$q$)),
  (413, 'K4 anon tenant_roles (grant yok)', 'HATA 42501', pg_temp.dene('u_super', $q$select count(*)::text from public.tenant_roles$q$, 'anon')),
  (414, 'K4 anon erp_yetki_k (EXECUTE yok)', 'HATA 42501', pg_temp.dene('u_super', $q$select public.erp_yetki_k('satis', 'gor')::text$q$, 'anon')),
  (415, 'K4 anon firma_ayar', 'HATA 42501', pg_temp.dene(null, $q$select count(*)::text from public.firma_ayar$q$, 'anon')),
  (416, 'K4 anon erp_yetkilerim', 'HATA 42501', pg_temp.dene(null, $q$select count(*)::text from public.erp_yetkilerim()$q$, 'anon'));

-- ═════════ K5 · görünürlük ve kiracılar arası 0 ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (501, 'K5 super tenant_roles (8 sistem + 2 firma)', '10', pg_temp.dene('u_super', $q$select count(*)::text from public.tenant_roles$q$)),
  (502, 'K5 super role_permissions', '4', pg_temp.dene('u_super', $q$select count(*)::text from public.role_permissions$q$)),
  (503, 'K5 super tenant_modules', '9', pg_temp.dene('u_super', $q$select count(*)::text from public.tenant_modules$q$)),
  (504, 'K5 super kullanici_rol (hepsi)', '4', pg_temp.dene('u_super', $q$select count(*)::text from public.kullanici_rol$q$)),
  (505, 'K5 super firma_ayar (cari, teklif, stok, donem, gorunum, genel)', '6',pg_temp.dene('u_super', $q$select count(*)::text from public.firma_ayar$q$)),
  (506, 'K5 admin tenant_roles (kullanici eylemi yok)', '0', pg_temp.dene('u_admin', $q$select count(*)::text from public.tenant_roles$q$)),
  (507, 'K5 sales kullanici_rol (kendi satırı yok)', '0', pg_temp.dene('u_sales', $q$select count(*)::text from public.kullanici_rol$q$)),
  (508, 'K5 firma rolü sahibi kendi kullanici_rol satırını görür', '1', pg_temp.dene('u_firma', $q$select count(*)::text from public.kullanici_rol$q$)),
  (509, 'K5 muhasebe atanmış kullanıcı kendi satırını görür', '1', pg_temp.dene('u_muh', $q$select count(*)::text from public.kullanici_rol$q$)),
  (510, 'K5 sales firma_ayar (cari, teklif + gorunum, genel)', '4', pg_temp.dene('u_sales', $q$select count(*)::text from public.firma_ayar$q$)),
  (511, 'K5 warehouse firma_ayar (stok + gorunum, genel)', '3', pg_temp.dene('u_wh', $q$select count(*)::text from public.firma_ayar$q$)),
  (512, 'K5 viewer firma_ayar (modülü yok; yalnız gorunum, genel: panel kapısı)', '2', pg_temp.dene('u_viewer', $q$select count(*)::text from public.firma_ayar$q$)),
  (513, 'K5 muhasebe rolü firma_ayar (donem + gorunum, genel)', '3', pg_temp.dene('u_muh', $q$select count(*)::text from public.firma_ayar$q$)),
  (514, 'K5 admin firma_ayar', '6', pg_temp.dene('u_admin', $q$select count(*)::text from public.firma_ayar$q$)),
  (515, 'K5 teknisyen firma_ayar (cari, teklif, stok + gorunum, genel)', '5', pg_temp.dene('u_firma', $q$select count(*)::text from public.firma_ayar$q$)),
  (516, 'K5 moderator firma_ayar (yalnız gorunum, genel)', '2', pg_temp.dene('u_mod', $q$select count(*)::text from public.firma_ayar$q$)),
  (517, 'K5 B super tenant_roles (yalnız B)', '8', pg_temp.dene('v_super', $q$select count(*)::text from public.tenant_roles$q$)),
  (518, 'K5 B super tenant_modules (cari yok)', '8', pg_temp.dene('v_super', $q$select count(*)::text from public.tenant_modules$q$)),
  (519, 'K5 B super firma_ayar (stok + gorunum, genel)', '3',pg_temp.dene('v_super', $q$select count(*)::text from public.firma_ayar$q$)),
  (520, 'K5 B sales tenant_roles', '0', pg_temp.dene('v_sales', $q$select count(*)::text from public.tenant_roles$q$)),
  (521, 'K5 A super: B kiracısının tenant_roles satırı', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.tenant_roles where tenant_id = '{B}'$q$)),
  (522, 'K5 A super: B kiracısının firma_ayar satırı', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.firma_ayar where tenant_id = '{B}'$q$)),
  (523, 'K5 A super: B kiracısının kullanici_tercih satırı', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.kullanici_tercih where tenant_id = '{B}'$q$)),
  (524, 'K5 A super: B kiracısının tenant_modules satırı', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.tenant_modules where tenant_id = '{B}'$q$)),
  (525, 'K5 B super: A kiracısının tenant_roles satırı', '0', pg_temp.dene('v_super', $q$select count(*)::text from public.tenant_roles where tenant_id = '{A}'$q$)),
  (526, 'K5 super kullanici_tercih (yalnız kendi)', '1', pg_temp.dene('u_super', $q$select count(*)::text from public.kullanici_tercih$q$)),
  (527, 'K5 sales kullanici_tercih (yalnız kendi)', '1', pg_temp.dene('u_sales', $q$select count(*)::text from public.kullanici_tercih$q$));

-- ═════════ K6 · yazma kapıları ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (601, 'K6 super tenant_roles INSERT (grant yok)', 'HATA 42501', pg_temp.dene('u_super', $q$with i as (insert into public.tenant_roles (tenant_id, kod, ad) values ('{A}', 'zz', 'zz') returning 1) select count(*)::text from i$q$)),
  (602, 'K6 super tenant_modules UPDATE (grant yok)', 'HATA 42501', pg_temp.dene('u_super', $q$with u as (update public.tenant_modules set modul = modul returning 1) select count(*)::text from u$q$)),
  (603, 'K6 super kullanici_rol DELETE (grant yok)', 'HATA 42501', pg_temp.dene('u_super', $q$with d as (delete from public.kullanici_rol returning 1) select count(*)::text from d$q$)),
  (604, 'K6 super kullanici_rol INSERT (grant yok)', 'HATA 42501', pg_temp.dene('u_super', $q$with i as (insert into public.kullanici_rol (tenant_id, kullanici_id, rol_id) values ('{A}', '{u_wh}', '{r_tek}') returning 1) select count(*)::text from i$q$)),
  (605, 'K6 super role_permissions UPDATE (grant yok)', 'HATA 42501', pg_temp.dene('u_super', $q$with u as (update public.role_permissions set g = true returning 1) select count(*)::text from u$q$)),
  (606, 'K6 super firma_ayar DELETE (grant yok)', 'HATA 42501', pg_temp.dene('u_super', $q$with d as (delete from public.firma_ayar returning 1) select count(*)::text from d$q$)),
  (607, 'K6 super firma_ayar tenant_id UPDATE (kolon grant yalnız deger)', 'HATA 42501', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set tenant_id = '{B}' returning 1) select count(*)::text from u$q$)),
  -- firma_ayar UPDATE: alan 'cari' (cari modülünde ayar)
  (611, 'K6 cari ayarını super yazar', '1', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'cari' returning 1) select count(*)::text from u$q$)),
  (612, 'K6 cari ayarını admin yazar', '1', pg_temp.dene('u_admin', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'cari' returning 1) select count(*)::text from u$q$)),
  (613, 'K6 cari ayarını sales yazamaz (cari modülünde ayar eylemi yok)', '0', pg_temp.dene('u_sales', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'cari' returning 1) select count(*)::text from u$q$)),
  (614, 'K6 cari ayarını warehouse yazamaz (cari modülü yok)', '0', pg_temp.dene('u_wh', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'cari' returning 1) select count(*)::text from u$q$)),
  (615, 'K6 cari ayarını muhasebe rolü yazamaz', '0', pg_temp.dene('u_muh', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'cari' returning 1) select count(*)::text from u$q$)),
  (616, 'K6 cari ayarını viewer yazamaz', '0', pg_temp.dene('u_viewer', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'cari' returning 1) select count(*)::text from u$q$)),
  (617, 'K6 cari ayarını user yazamaz', '0', pg_temp.dene('u_user', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'cari' returning 1) select count(*)::text from u$q$)),
  (618, 'K6 cari ayarını teknisyen yazamaz', '0', pg_temp.dene('u_firma', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'cari' returning 1) select count(*)::text from u$q$)),
  (619, 'K6 B super A kiracısının cari ayarını yazamaz', '0', pg_temp.dene('v_super', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'cari' returning 1) select count(*)::text from u$q$)),
  -- alan 'stok' (stok modülünde ayar): warehouse yazar
  (621, 'K6 stok ayarını warehouse yazar', '1', pg_temp.dene('u_wh', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'stok' returning 1) select count(*)::text from u$q$)),
  (622, 'K6 stok ayarını sales yazamaz', '0', pg_temp.dene('u_sales', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'stok' returning 1) select count(*)::text from u$q$)),
  (623, 'K6 stok ayarını teknisyen yazamaz (stok yalnız g)', '0', pg_temp.dene('u_firma', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'stok' returning 1) select count(*)::text from u$q$)),
  -- alan 'donem' (muhasebe modülünde ayar): muhasebe rolünde ayar YOK (OPS: doğru davranış)
  (631, 'K6 donem ayarını admin yazar', '1', pg_temp.dene('u_admin', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'donem' returning 1) select count(*)::text from u$q$)),
  (632, 'K6 donem ayarını muhasebe rolü yazamaz (ayar eylemi yok), okuyabilir (K5-513)', '0', pg_temp.dene('u_muh', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'donem' returning 1) select count(*)::text from u$q$)),
  (633, 'K6 teklif ayarını sales yazamaz', '0', pg_temp.dene('u_sales', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'teklif' returning 1) select count(*)::text from u$q$)),
  (634, 'K6 teklif ayarını super yazar', '1', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"v":9}'::jsonb where tenant_id = '{A}' and alan = 'teklif' returning 1) select count(*)::text from u$q$)),
  -- firma_ayar INSERT: 'bildirim' modülsüz firma_ayar eylemi (YALNIZ super_admin ve admin; OPS kararı); mevcut alana ekleme = RLS geçti ama tekillik (23505)
  (641, 'K6 bildirim ayarı EKLE super', '1', pg_temp.bildirim_ekle('u_super', 'A')),
  (642, 'K6 bildirim ayarı EKLE admin', '1', pg_temp.bildirim_ekle('u_admin', 'A')),
  (643, 'K6 bildirim ayarı EKLE warehouse: YAZAMAZ (OPS kararı: firma_ayar eylemi yalnız super_admin ve admin; depo yalnız stok ayarını yazar)', 'HATA 42501', pg_temp.bildirim_ekle('u_wh', 'A')),
  (644, 'K6 bildirim ayarı EKLE sales', 'HATA 42501', pg_temp.bildirim_ekle('u_sales', 'A')),
  (645, 'K6 bildirim ayarı EKLE muhasebe rolü', 'HATA 42501', pg_temp.bildirim_ekle('u_muh', 'A')),
  (646, 'K6 bildirim ayarı EKLE viewer', 'HATA 42501', pg_temp.bildirim_ekle('u_viewer', 'A')),
  (647, 'K6 bildirim ayarı EKLE user', 'HATA 42501', pg_temp.bildirim_ekle('u_user', 'A')),
  (648, 'K6 A super B kiracısına bildirim EKLEYEMEZ', 'HATA 42501', pg_temp.bildirim_ekle('u_super', 'B')),
  (649, 'K6 admin mevcut cari alanına ekler: RLS geçer, tekillik tutar', 'HATA 23505', pg_temp.dene('u_admin', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'cari', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (650, 'K6 sales mevcut cari alanına ekleyemez: RLS reddeder', 'HATA 42501', pg_temp.dene('u_sales', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'cari', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  -- kullanici_tercih: yalnız satır sahibi, yalnız kendi kiracısı
  (661, 'K6 tercih: kendi satırını ekler', '1', pg_temp.dene('u_super', $q$with i as (insert into public.kullanici_tercih (tenant_id, kullanici_id, anahtar, deger) values ('{A}', '{u_super}', 'yeni', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (662, 'K6 tercih: başkası adına ekleyemez', 'HATA 42501', pg_temp.dene('u_super', $q$with i as (insert into public.kullanici_tercih (tenant_id, kullanici_id, anahtar, deger) values ('{A}', '{u_wh}', 'yeni', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (663, 'K6 tercih: başka kiracıya kendi adına ekleyemez', 'HATA 42501', pg_temp.dene('u_super', $q$with i as (insert into public.kullanici_tercih (tenant_id, kullanici_id, anahtar, deger) values ('{B}', '{u_super}', 'yeni2', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (664, 'K6 tercih: user (panelsiz) kendi adına bile ekleyemez', 'HATA 42501', pg_temp.dene('u_user', $q$with i as (insert into public.kullanici_tercih (tenant_id, kullanici_id, anahtar, deger) values ('{A}', '{u_user}', 'yeni', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (665, 'K6 tercih: kendi satırını günceller', '1', pg_temp.dene('u_super', $q$with u as (update public.kullanici_tercih set deger = '{"v":2}'::jsonb where anahtar = 'tema' returning 1) select count(*)::text from u$q$)),
  (666, 'K6 tercih: başkasının satırını güncelleyemez (görünmez)', '0', pg_temp.dene('u_super', $q$with u as (update public.kullanici_tercih set deger = '{"v":3}'::jsonb where kullanici_id = '{u_sales}' returning 1) select count(*)::text from u$q$)),
  (667, 'K6 tercih: başkasının satırını silemez (görünmez)', '0', pg_temp.dene('u_super', $q$with d as (delete from public.kullanici_tercih where kullanici_id = '{u_sales}' returning 1) select count(*)::text from d$q$)),
  (668, 'K6 tercih: kendi eklediğini siler', '1', pg_temp.dene('u_super', $q$with d as (delete from public.kullanici_tercih where anahtar = 'yeni' returning 1) select count(*)::text from d$q$)),
  (669, 'K6 tercih: kullanici_id kolonu güncellenemez (kolon grant yalnız deger)', 'HATA 42501', pg_temp.dene('u_super', $q$with u as (update public.kullanici_tercih set kullanici_id = '{u_wh}' returning 1) select count(*)::text from u$q$));

-- ═════════ K7 · sayaç: tekillik, tür ayrımı, EXECUTE reddi (postgres = DEFINER çağıranın bağlamı) ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (701, 'K7 sayaç A cari #1', '1', pg_temp.dene('u_super', $q$select public.erp_sayac_al('{A}', 'cari')::text$q$, 'postgres')),
  (702, 'K7 sayaç A cari #2', '2', pg_temp.dene('u_super', $q$select public.erp_sayac_al('{A}', 'cari')::text$q$, 'postgres')),
  (703, 'K7 sayaç A cari #3', '3', pg_temp.dene('u_super', $q$select public.erp_sayac_al('{A}', 'cari')::text$q$, 'postgres')),
  (704, 'K7 sayaç A proje (tür ayrı sayar)', '1', pg_temp.dene('u_super', $q$select public.erp_sayac_al('{A}', 'proje')::text$q$, 'postgres')),
  (705, 'K7 sayaç B cari (kiracı ayrı sayar)', '1', pg_temp.dene('u_super', $q$select public.erp_sayac_al('{B}', 'cari')::text$q$, 'postgres')),
  (706, 'K7 sayaç A yer: ardışık 200 çağrı, 200 tekil değer, en büyük 200', '200,200',
        pg_temp.dene('u_super', $q$select count(distinct s)::text || ',' || max(s)::text from (select public.erp_sayac_al('{A}', 'yer') as s from generate_series(1, 200)) x$q$, 'postgres')),
  (707, 'K7 sayaç geçersiz tür', 'HATA 23514', pg_temp.dene('u_super', $q$select public.erp_sayac_al('{A}', 'xyz')::text$q$, 'postgres')),
  (708, 'K7 sayaç NULL kiracı', 'HATA 22004', pg_temp.dene('u_super', $q$select public.erp_sayac_al(null, 'cari')::text$q$, 'postgres')),
  (709, 'K7 sayaç olmayan kiracı (FK)', 'HATA 23503', pg_temp.dene('u_super', $q$select public.erp_sayac_al('00000000-0000-0000-0000-0000000000ff', 'cari')::text$q$, 'postgres')),
  (710, 'K7 sayaç durumu A', 'cari:3,proje:1,yer:200', pg_temp.dene('u_super', $q$select string_agg(tur || ':' || son, ',' order by tur) from public.erp_sayac where tenant_id = '{A}'$q$, 'postgres')),
  (711, 'K7 authenticated (super_admin bile) erp_sayac_al ÇAĞIRAMAZ', 'HATA 42501', pg_temp.dene('u_super', $q$select public.erp_sayac_al('{A}', 'cari')::text$q$)),
  (712, 'K7 anon erp_sayac_al ÇAĞIRAMAZ', 'HATA 42501', pg_temp.dene(null, $q$select public.erp_sayac_al('{A}', 'cari')::text$q$, 'anon')),
  (713, 'K7 service_role erp_sayac_al ÇAĞIRAMAZ (yalnız tetikler)', 'HATA 42501', pg_temp.dene(null, $q$select public.erp_sayac_al('{A}', 'cari')::text$q$, 'service_role', '{"role":"service_role"}'::jsonb)),
  (714, 'K7 authenticated erp_sayac SELECT (grant yok)', 'HATA 42501', pg_temp.dene('u_super', $q$select count(*)::text from public.erp_sayac$q$)),
  (715, 'K7 authenticated erp_sayac INSERT (grant yok)', 'HATA 42501', pg_temp.dene('u_super', $q$with i as (insert into public.erp_sayac (tenant_id, tur, son) values ('{B}', 'yer', 99) returning 1) select count(*)::text from i$q$)),
  (716, 'K7 sayaç durumu çağrılardan sonra değişmedi (reddedilenler sayacı artırmadı)', 'cari:3,proje:1,yer:200', pg_temp.dene('u_super', $q$select string_agg(tur || ':' || son, ',' order by tur) from public.erp_sayac where tenant_id = '{A}'$q$, 'postgres'));

-- K7b · ⭐restrictive yasak politikası GRANT verilse bile tutar (savunma derinliği; grant bu işlemle geri alınır)
do $$ begin perform pg_temp.yurut('grant all on table public.erp_sayac to authenticated, anon'); end $$;
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (721, 'K7b grant OLSA BİLE authenticated erp_sayac INSERT: restrictive politika reddeder', 'HATA 42501', pg_temp.dene('u_super', $q$with i as (insert into public.erp_sayac (tenant_id, tur, son) values ('{B}', 'yer', 99) returning 1) select count(*)::text from i$q$)),
  (722, 'K7b grant olsa bile authenticated SELECT 0 satır', '0', pg_temp.dene('u_super', $q$select count(*)::text from public.erp_sayac$q$)),
  (723, 'K7b grant olsa bile authenticated UPDATE 0 satır', '0', pg_temp.dene('u_super', $q$with u as (update public.erp_sayac set son = 1 returning 1) select count(*)::text from u$q$)),
  (724, 'K7b grant olsa bile authenticated DELETE 0 satır', '0', pg_temp.dene('u_super', $q$with d as (delete from public.erp_sayac returning 1) select count(*)::text from d$q$)),
  (725, 'K7b grant olsa bile anon SELECT 0 satır', '0', pg_temp.dene(null, $q$select count(*)::text from public.erp_sayac$q$, 'anon')),
  (726, 'K7b grant olsa bile anon INSERT reddedilir', 'HATA 42501', pg_temp.dene(null, $q$with i as (insert into public.erp_sayac (tenant_id, tur, son) values ('{B}', 'yer', 99) returning 1) select count(*)::text from i$q$, 'anon')),
  (727, 'K7b restrictive politikalar sayaç satırlarını DEĞİŞTİRMEDİ (sahip bağlamı)', 'cari:3,proje:1,yer:200', pg_temp.dene('u_super', $q$select string_agg(tur || ':' || son, ',' order by tur) from public.erp_sayac where tenant_id = '{A}'$q$, 'postgres'));
do $$ begin perform pg_temp.yurut('revoke all on table public.erp_sayac from anon, authenticated'); end $$;

-- ═════════ K8 · ACL: fonksiyon ve tablo yetkileri ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (801, 'K8 erp_kiracim ACL (public_kapali=true: PUBLIC EXECUTE yok)', 'anon=false,auth=true,public_kapali=true', pg_temp.fn_acl('public.erp_kiracim()', false)),
  (802, 'K8 erp_yetki_k ACL', 'anon=false,auth=true,public_kapali=true', pg_temp.fn_acl('public.erp_yetki_k(text,text)', false)),
  (803, 'K8 erp_eylem_k ACL', 'anon=false,auth=true,public_kapali=true', pg_temp.fn_acl('public.erp_eylem_k(text)', false)),
  (804, 'K8 erp_yetkilerim ACL', 'anon=false,auth=true,public_kapali=true', pg_temp.fn_acl('public.erp_yetkilerim()', false)),
  (805, 'K8 erp_sayac_al ACL (kimseye açık değil)', 'anon=false,auth=false,srv=false,public_kapali=true', pg_temp.fn_acl('public.erp_sayac_al(uuid,text)', true)),
  (806, 'K8 erp_yetki_ic ACL (kimseye açık değil)', 'anon=false,auth=false,srv=false,public_kapali=true', pg_temp.fn_acl('public.erp_yetki_ic(text,text)', true)),
  (807, 'K8 erp_alan_modul_mu ACL (kimseye açık değil)', 'anon=false,auth=false,srv=false,public_kapali=true', pg_temp.fn_acl('public.erp_alan_modul_mu(text,text)', true)),
  (811, 'K8 erp_sayac tablo ACL', 'anon=false,auth=00000,diger=false', pg_temp.tablo_acl('public.erp_sayac')),
  (812, 'K8 tenant_roles tablo ACL', 'anon=false,auth=10000,diger=false', pg_temp.tablo_acl('public.tenant_roles')),
  (813, 'K8 role_permissions tablo ACL', 'anon=false,auth=10000,diger=false', pg_temp.tablo_acl('public.role_permissions')),
  (814, 'K8 kullanici_rol tablo ACL', 'anon=false,auth=10000,diger=false', pg_temp.tablo_acl('public.kullanici_rol')),
  (815, 'K8 tenant_modules tablo ACL', 'anon=false,auth=10000,diger=false', pg_temp.tablo_acl('public.tenant_modules')),
  (816, 'K8 firma_ayar tablo ACL (insert/update yalnız KOLON düzeyinde)', 'anon=false,auth=10000,diger=false', pg_temp.tablo_acl('public.firma_ayar')),
  (817, 'K8 kullanici_tercih tablo ACL (select + delete; insert/update kolon düzeyinde)', 'anon=false,auth=10010,diger=false', pg_temp.tablo_acl('public.kullanici_tercih')),
  (818, 'K8 firma_ayar kolon grant: deger UPDATE açık, tenant_id UPDATE kapalı', 'true,false',
        (select has_column_privilege('authenticated', 'public.firma_ayar', 'deger', 'update')::text || ',' || has_column_privilege('authenticated', 'public.firma_ayar', 'tenant_id', 'update')::text)),
  (819, 'K8 yedi tabloda RLS açık, FORCE kapalı (sahip RLS''siz okur: özyineleme yok)', '7',
        (select count(*)::text from pg_class where oid in ('public.erp_sayac'::regclass, 'public.tenant_roles'::regclass, 'public.role_permissions'::regclass,
           'public.kullanici_rol'::regclass, 'public.tenant_modules'::regclass, 'public.firma_ayar'::regclass, 'public.kullanici_tercih'::regclass)
           and relrowsecurity and not relforcerowsecurity)),
  (820, 'K8 yedi tabloda tenant_id NOT NULL, DEFAULT yok', '7',
        (select count(*)::text from information_schema.columns where table_schema = 'public' and column_name = 'tenant_id'
            and table_name in ('erp_sayac', 'tenant_roles', 'role_permissions', 'kullanici_rol', 'tenant_modules', 'firma_ayar', 'kullanici_tercih')
            and is_nullable = 'NO' and column_default is null));

-- ═════════ K9 · CHECK ve bileşik FK reddi (postgres ile; RLS aranmaz) ═════════
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (901, 'K9 firma rolü sistem adını (sales) alamaz', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.tenant_roles (tenant_id, kod, ad, sistem) values ('{A}', 'sales', 'x', false) returning 1) select count(*)::text from i$q$, 'postgres')),
  (902, 'K9 firma rolüne kullanici eylemi verilemez', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.tenant_roles (tenant_id, kod, ad, eylemler) values ('{A}', 'zz1', 'x', array['kullanici']) returning 1) select count(*)::text from i$q$, 'postgres')),
  (903, 'K9 firma rolüne moduller yazılamaz (modül alanlardan türer)', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.tenant_roles (tenant_id, kod, ad, moduller) values ('{A}', 'zz2', 'x', array['satis']) returning 1) select count(*)::text from i$q$, 'postgres')),
  (904, 'K9 sistem rolü kümesi dışında sistem=true kod', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.tenant_roles (tenant_id, kod, ad, sistem) values ('{A}', 'zz3', 'x', true) returning 1) select count(*)::text from i$q$, 'postgres')),
  (905, 'K9 bilinmeyen modül adı (mh modül değildir)', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.tenant_modules (tenant_id, modul) values ('{B}', 'mh') returning 1) select count(*)::text from i$q$, 'postgres')),
  (906, 'K9 role_permissions sistem rolüne bağlanamaz (bileşik FK)', 'HATA 23503', pg_temp.dene('u_super', $q$with i as (insert into public.role_permissions (tenant_id, rol_id, alan, g) select '{A}', id, 'servis', true from public.tenant_roles where tenant_id = '{A}' and kod = 'sales' returning 1) select count(*)::text from i$q$, 'postgres')),
  (907, 'K9 role_permissions rol_sistem=true yazılamaz', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.role_permissions (tenant_id, rol_id, rol_sistem, alan, g) select '{A}', id, true, 'servis', true from public.tenant_roles where tenant_id = '{A}' and kod = 'sales' returning 1) select count(*)::text from i$q$, 'postgres')),
  (908, 'K9 role_permissions bilinmeyen alan', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.role_permissions (tenant_id, rol_id, alan, g) values ('{A}', '{r_sef}', 'xx', true) returning 1) select count(*)::text from i$q$, 'postgres')),
  (909, 'K9 kullanici_rol kiracılar arası (B kullanıcısına A rolü: bileşik FK)', 'HATA 23503', pg_temp.dene('u_super', $q$with i as (insert into public.kullanici_rol (tenant_id, kullanici_id, rol_id) values ('{B}', '{v_sales}', '{r_tek}') returning 1) select count(*)::text from i$q$, 'postgres')),
  (910, 'K9 firma_ayar deger nesne olmalı', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{B}', 'cari', '[]'::jsonb) returning 1) select count(*)::text from i$q$, 'postgres')),
  (911, 'K9 firma_ayar bilinmeyen alan', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{B}', 'xx', '{}'::jsonb) returning 1) select count(*)::text from i$q$, 'postgres')),
  (912, 'K9 kullanici_tercih deger 16 KB sınırı', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.kullanici_tercih (tenant_id, kullanici_id, anahtar, deger) values ('{B}', '{v_super}', 'buyuk', jsonb_build_object('k', repeat('x', 20000))) returning 1) select count(*)::text from i$q$, 'postgres')),
  (913, 'K9 erp_sayac son negatif olamaz', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.erp_sayac (tenant_id, tur, son) values ('{B}', 'proje', -1) returning 1) select count(*)::text from i$q$, 'postgres')),
  (914, 'K9 tenant_id NULL (firma_ayar)', 'HATA 23502', pg_temp.dene('u_super', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values (null, 'cari', '{}'::jsonb) returning 1) select count(*)::text from i$q$, 'postgres')),
  (915, 'K9 tenant_id verilmezse DEFAULT yok: NOT NULL ihlali', 'HATA 23502', pg_temp.dene('u_super', $q$with i as (insert into public.firma_ayar (alan, deger) values ('cari', '{}'::jsonb) returning 1) select count(*)::text from i$q$, 'postgres')),
  (917, 'K9 firma rolüne firma_ayar eylemi verilemez (yalnız super_admin ve admin)', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.tenant_roles (tenant_id, kod, ad, eylemler) values ('{A}', 'zz4', 'x', array['firma_ayar']) returning 1) select count(*)::text from i$q$, 'postgres')),
  (918, 'K9 bilinmeyen eylem adı reddedilir (9 eylem kümesi)', 'HATA 23514', pg_temp.dene('u_super', $q$with i as (insert into public.tenant_roles (tenant_id, kod, ad, sistem, eylemler) values ('{A}', 'zz5', 'x', false, array['xx']) returning 1) select count(*)::text from i$q$, 'postgres')),
  (916, 'K9 tenants(id) FK: olmayan kiracıya sayaç satırı', 'HATA 23503', pg_temp.dene('u_super', $q$with i as (insert into public.tenant_modules (tenant_id, modul) values ('00000000-0000-0000-0000-0000000000ff', 'satis') returning 1) select count(*)::text from i$q$, 'postgres'));

-- ═════════ K10 · tohum idempotent (iki kez çağrı; migration dosyasının ikinci uygulaması başlıktaki ayrı komuttur) ═════════
do $$
begin
  perform pg_temp.tohum((select id from pg_temp.kimlik where token = 'A'));
  perform pg_temp.tohum((select id from pg_temp.kimlik where token = 'A'));
end $$;
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1001, 'K10 tohum iki kez: A kiracısı sistem rolü sayısı', '8', pg_temp.dene('u_super', $q$select count(*)::text from public.tenant_roles where tenant_id = '{A}' and sistem$q$, 'postgres')),
  (1002, 'K10 tohum iki kez: A kiracısı modül sayısı', '9', pg_temp.dene('u_super', $q$select count(*)::text from public.tenant_modules where tenant_id = '{A}'$q$, 'postgres')),
  (1003, 'K10 sistem rolleri kodları', 'admin,moderator,muhasebe,sales,super_admin,user,viewer,warehouse',
        pg_temp.dene('u_super', $q$select string_agg(kod, ',' order by kod collate "C") from public.tenant_roles where tenant_id = '{A}' and sistem$q$, 'postgres')),
  (1004, 'K10 muhasebe rolü: modül ve eylem (OPS 14 Aralık)', 'muhasebe|degistir,ekle,gor',
        pg_temp.dene('u_super', $q$select array_to_string(moduller, ',') || '|' || (select string_agg(e, ',' order by e collate "C") from unnest(eylemler) e) from public.tenant_roles where tenant_id = '{A}' and kod = 'muhasebe'$q$, 'postgres'));

-- ═════════ K11 · firma_ayar gorunum ve genel + tenants.abonelik_plani (OPS-718) ═════════
-- (a) tohum: tenants.styles ve tenants.config'ten SORGUYLA kopya (fixture A, B, C: bkz. fixture yorumu); iki kez daha çağrı idempotent.
do $$
begin
  perform pg_temp.firma_tohum((select id from pg_temp.kimlik where token = 'A'));
  perform pg_temp.firma_tohum((select id from pg_temp.kimlik where token = 'A'));
end $$;
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1101, 'K11 gorunum tohumu A: tenants.styles ve tenants.config alanlarından sorguyla kopya, boşluk kırpılır', 'true',
        pg_temp.dene('u_super', $q$select (deger = jsonb_build_object('birincil_renk', '#aa0000', 'ikincil_renk', '#00aa00', 'logo_yolu', 'https://golge.invalid/logo.png'))::text from public.firma_ayar where tenant_id = '{A}' and alan = 'gorunum'$q$, 'postgres')),
  (1102, 'K11 gorunum tohumu B: styles ve config boş, deger boş nesne', 'true',
        pg_temp.dene('u_super', $q$select (deger = '{}'::jsonb)::text from public.firma_ayar where tenant_id = '{B}' and alan = 'gorunum'$q$, 'postgres')),
  (1103, 'K11 gorunum tohumu C: 100 karakterlik renk düşer, JSON sayı dizge olarak kopyalanır, boşluk-only logo düşer', 'true',
        pg_temp.dene('u_super', $q$select (deger = '{"ikincil_renk":"5"}'::jsonb)::text from public.firma_ayar where tenant_id = '{C}' and alan = 'gorunum'$q$, 'postgres')),
  (1104, 'K11 genel tohumu A: varsayilan_dil tr, para_birimi TRY', 'true',
        pg_temp.dene('u_super', $q$select (deger = '{"varsayilan_dil":"tr","para_birimi":"TRY"}'::jsonb)::text from public.firma_ayar where tenant_id = '{A}' and alan = 'genel'$q$, 'postgres')),
  (1105, 'K11 tohum üç kez çağrıldı: A kiracısı gorunum+genel hâlâ 2 satır', '2',
        pg_temp.dene('u_super', $q$select count(*)::text from public.firma_ayar where tenant_id = '{A}' and alan in ('gorunum', 'genel')$q$, 'postgres')),
  (1106, 'K11 tohum: A, B, C, D, E kiracılarının beşi de gorunum ve genel aldı', '10',
        pg_temp.dene('u_super', $q$select count(*)::text from public.firma_ayar where tenant_id in ('{A}', '{B}', '{C}', '{D}', '{E}') and alan in ('gorunum', 'genel')$q$, 'postgres')),
  (1107, 'K11 gorunum tohumu D: yalnız config.brandLogoUrl varsa logo oradan gelir', 'true',
        pg_temp.dene('u_super', $q$select (deger = '{"logo_yolu":"https://golge.invalid/d.png"}'::jsonb)::text from public.firma_ayar where tenant_id = '{D}' and alan = 'gorunum'$q$, 'postgres')),
  (1108, 'K11 gorunum tohumu E: yalnız styles.logoUrl varsa logo oradan gelir', 'true',
        pg_temp.dene('u_super', $q$select (deger = '{"logo_yolu":"https://golge.invalid/e.png"}'::jsonb)::text from public.firma_ayar where tenant_id = '{E}' and alan = 'gorunum'$q$, 'postgres'));

-- (b) okuma: panel kapısı (modülü olmayan viewer de okur); panelsiz, profilsiz, oturumsuz, anon okumaz; kiracılar arası 0.
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1111, 'K11 super gorunum+genel okur', '2', pg_temp.dene('u_super', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1112, 'K11 admin gorunum+genel okur', '2', pg_temp.dene('u_admin', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1113, 'K11 moderator gorunum+genel okur', '2', pg_temp.dene('u_mod', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1114, 'K11 warehouse gorunum+genel okur', '2', pg_temp.dene('u_wh', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1115, 'K11 sales gorunum+genel okur', '2', pg_temp.dene('u_sales', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1116, 'K11 viewer gorunum+genel okur (modülü yok, panel kapısı yeter)', '2', pg_temp.dene('u_viewer', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1117, 'K11 muhasebe rolü gorunum+genel okur', '2', pg_temp.dene('u_muh', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1118, 'K11 teknisyen (firma rolü) gorunum+genel okur', '2', pg_temp.dene('u_firma', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1119, 'K11 user (panelsiz) gorunum+genel OKUYAMAZ', '0', pg_temp.dene('u_user', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1120, 'K11 user + firma rolü atanmış: gorunum+genel OKUYAMAZ', '0', pg_temp.dene('u_userfirma', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1121, 'K11 profili olmayan: gorunum+genel OKUYAMAZ', '0', pg_temp.dene('u_yetim', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1122, 'K11 oturumsuz authenticated: gorunum+genel OKUYAMAZ', '0', pg_temp.dene(null, $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1123, 'K11 anon gorunum (grant yok)', 'HATA 42501', pg_temp.dene(null, $q$select count(*)::text from public.firma_ayar where alan = 'gorunum'$q$, 'anon')),
  (1124, 'K11 B super yalnız kendi gorunum+genel satırlarını okur', '2', pg_temp.dene('v_super', $q$select count(*)::text from public.firma_ayar where alan in ('gorunum', 'genel')$q$)),
  (1125, 'K11 B super: A kiracısının gorunum+genel satırı', '0', pg_temp.dene('v_super', $q$select count(*)::text from public.firma_ayar where tenant_id = '{A}' and alan in ('gorunum', 'genel')$q$));

-- (b2) OPS kararı: depo (warehouse) bildirim, gorunum ve genel'i YAZAMAZ, para birimi değişmez; stok ayarını yazmaya DEVAM eder.
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1126, 'K11 depo para birimini DEĞİŞTİREMEZ (0 satır güncellenir)', '0',
        pg_temp.dene('u_wh', $q$with u as (update public.firma_ayar set deger = jsonb_set(deger, '{para_birimi}', '"USD"') where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$)),
  (1127, 'K11 para birimi hâlâ TRY (depo yazamadı)', 'TRY',
        pg_temp.dene('u_super', $q$select deger ->> 'para_birimi' from public.firma_ayar where tenant_id = '{A}' and alan = 'genel'$q$, 'postgres')),
  (1128, 'K11 depo rengi ve logoyu DEĞİŞTİREMEZ (0 satır güncellenir)', '0',
        pg_temp.dene('u_wh', $q$with u as (update public.firma_ayar set deger = jsonb_set(deger, '{birincil_renk}', '"#000000"') where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1129, 'K11 birincil renk hâlâ tohumdaki (depo yazamadı)', '#aa0000',
        pg_temp.dene('u_super', $q$select deger ->> 'birincil_renk' from public.firma_ayar where tenant_id = '{A}' and alan = 'gorunum'$q$, 'postgres')),
  (1130, 'K11 depo stok ayarını yazmaya DEVAM eder (ayar eylemi, stok alanı)', '1',
        pg_temp.dene('u_wh', $q$with u as (update public.firma_ayar set deger = '{"v":10}'::jsonb where tenant_id = '{A}' and alan = 'stok' returning 1) select count(*)::text from u$q$));

-- (c) yazma (UPDATE): yalnız modülsüz firma_ayar eylemi (super_admin ve admin; depo YAZAMAZ, OPS kararı); diğerleri RLS ile sessiz 0 satır;
-- B super A'nın satırını yazamaz.
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1131, 'K11 gorunum yazar: super', '1', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1132, 'K11 gorunum yazar: admin', '1', pg_temp.dene('u_admin', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1133, 'K11 gorunum yazamaz: warehouse (OPS kararı: firma_ayar eylemi yalnız super_admin ve admin)', '0', pg_temp.dene('u_wh',$q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1134, 'K11 gorunum yazamaz: sales', '0', pg_temp.dene('u_sales', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1135, 'K11 gorunum yazamaz: viewer', '0', pg_temp.dene('u_viewer', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1136, 'K11 gorunum yazamaz: moderator', '0', pg_temp.dene('u_mod', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1137, 'K11 gorunum yazamaz: muhasebe rolü (ayar eylemi yok)', '0', pg_temp.dene('u_muh', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1138, 'K11 gorunum yazamaz: teknisyen (eylemler boş)', '0', pg_temp.dene('u_firma', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1139, 'K11 gorunum yazamaz: sef (yalnız onayla eylemi)', '0', pg_temp.dene('u_sef', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1140, 'K11 gorunum yazamaz: user (panelsiz)', '0', pg_temp.dene('u_user', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1141, 'K11 gorunum yazamaz: user + firma rolü', '0', pg_temp.dene('u_userfirma', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1142, 'K11 gorunum yazamaz: B super A kiracısının satırını', '0', pg_temp.dene('v_super', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$)),
  (1143, 'K11 genel yazar: super', '1', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"varsayilan_dil":"en"}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$)),
  (1144, 'K11 genel yazar: admin', '1', pg_temp.dene('u_admin', $q$with u as (update public.firma_ayar set deger = '{"varsayilan_dil":"en"}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$)),
  (1145, 'K11 genel yazamaz: sales', '0', pg_temp.dene('u_sales', $q$with u as (update public.firma_ayar set deger = '{"varsayilan_dil":"en"}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$)),
  (1146, 'K11 genel yazamaz: muhasebe rolü', '0', pg_temp.dene('u_muh', $q$with u as (update public.firma_ayar set deger = '{"varsayilan_dil":"en"}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$)),
  (1147, 'K11 genel yazamaz: B super A kiracısının satırını', '0', pg_temp.dene('v_super', $q$with u as (update public.firma_ayar set deger = '{"varsayilan_dil":"en"}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$));

-- (d) yazma (INSERT): RLS geçerse mevcut satırla tekillik (23505), geçmezse 42501 (kıyas: 649/650).
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1151, 'K11 gorunum EKLE super: RLS geçer, tekillik tutar', 'HATA 23505', pg_temp.dene('u_super', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'gorunum', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (1152, 'K11 gorunum EKLE admin', 'HATA 23505', pg_temp.dene('u_admin', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'gorunum', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (1153, 'K11 gorunum EKLE warehouse: RLS reddeder (OPS kararı)', 'HATA 42501',pg_temp.dene('u_wh', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'gorunum', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (1154, 'K11 gorunum EKLE sales: RLS reddeder', 'HATA 42501', pg_temp.dene('u_sales', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'gorunum', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (1155, 'K11 gorunum EKLE viewer: RLS reddeder', 'HATA 42501', pg_temp.dene('u_viewer', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'gorunum', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (1156, 'K11 gorunum EKLE muhasebe rolü: RLS reddeder', 'HATA 42501', pg_temp.dene('u_muh', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'gorunum', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (1157, 'K11 gorunum EKLE user (panelsiz): RLS reddeder', 'HATA 42501', pg_temp.dene('u_user', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'gorunum', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (1158, 'K11 gorunum EKLE B super A kiracısına: RLS reddeder', 'HATA 42501', pg_temp.dene('v_super', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'gorunum', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (1159, 'K11 genel EKLE admin: RLS geçer, tekillik tutar', 'HATA 23505', pg_temp.dene('u_admin', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'genel', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (1160, 'K11 genel EKLE sales: RLS reddeder', 'HATA 42501', pg_temp.dene('u_sales', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'genel', '{}'::jsonb) returning 1) select count(*)::text from i$q$)),
  (1161, 'K11 genel EKLE muhasebe rolü: RLS reddeder', 'HATA 42501', pg_temp.dene('u_muh', $q$with i as (insert into public.firma_ayar (tenant_id, alan, deger) values ('{A}', 'genel', '{}'::jsonb) returning 1) select count(*)::text from i$q$));

-- (e) biçim kısıtı (postgres ile; RLS aranmaz): fazla anahtar, JSON null, sayı, boş dizge, uzunluk ve küme dışı değer reddedilir; geçerli biçim kabul edilir.
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1171, 'K11 gorunum fazla anahtar reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"font":"x"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1172, 'K11 gorunum tema JSON sayı reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"tema":5}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1173, 'K11 gorunum tema JSON null reddedilir (NULL sessizce geçmez)', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"tema":null}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1174, 'K11 gorunum tema boş dizge reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"tema":""}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1175, 'K11 gorunum birincil_renk 65 karakter reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = jsonb_build_object('birincil_renk', repeat('x', 65)) where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1176, 'K11 gorunum logo_yolu 1001 karakter reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = jsonb_build_object('logo_yolu', repeat('x', 1001)) where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1177, 'K11 genel varsayilan_dil de reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"varsayilan_dil":"de"}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1178, 'K11 genel varsayilan_dil JSON sayı reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"varsayilan_dil":1}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1179, 'K11 genel para_birimi GBP reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"para_birimi":"GBP"}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1180, 'K11 genel para_birimi küçük harf try reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"para_birimi":"try"}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1181, 'K11 genel para_birimi JSON null reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"para_birimi":null}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1182, 'K11 genel fazla anahtar reddedilir', 'HATA 23514', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"bolge":"x"}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1183, 'K11 gorunum geçerli biçim kabul edilir', '1', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"tema":"koyu","birincil_renk":"#123456","ikincil_renk":"#654321","logo_yolu":"/logo.png"}'::jsonb where tenant_id = '{A}' and alan = 'gorunum' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1184, 'K11 genel geçerli biçim kabul edilir', '1', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"varsayilan_dil":"en","para_birimi":"USD"}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1185, 'K11 genel boş nesne kabul edilir (anahtarlar isteğe bağlı)', '1', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{}'::jsonb where tenant_id = '{A}' and alan = 'genel' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1186, 'K11 diğer alanlar biçim kısıtına takılmaz (cari serbest nesne)', '1', pg_temp.dene('u_super', $q$with u as (update public.firma_ayar set deger = '{"x":1,"y":[1]}'::jsonb where tenant_id = '{A}' and alan = 'cari' returning 1) select count(*)::text from u$q$, 'postgres')),
  (1187, 'K11 firma_ayar_deger_bicim_ck doğrulanmış (VALIDATE yapılmış)', 'true',
        pg_temp.dene('u_super', $q$select convalidated::text from pg_constraint where conname = 'firma_ayar_deger_bicim_ck' and conrelid = 'public.firma_ayar'::regclass$q$, 'postgres'));

-- (f) tenants.abonelik_plani: nullable text, DEFAULT ve CHECK yok, hiçbir satırda değer yok, migration kolon grant'i yazmaz.
-- BİLGİ (1195): tenants'ta tablo düzeyi GRANT ALL ve tenants_select USING (true) olduğundan kolon, kolon grant'i olmadan da anon ve
-- authenticated için okunabilir. Beklenen 'true,true' bir ÖLÇÜMDÜR (sızıntı yolu: plan değeri yazılmadan önce kısıt kararı gerekir); 'IHLAL'
-- çıkarsa tenants grant'leri baseline'dan farklıdır (iyi ya da kötü olabilir), değerlendirilir.
insert into sonuc (sira, etiket, beklenen, gozlenen) values
  (1191, 'K11 tenants.abonelik_plani: tür ve null kabulü', 'text,YES',
        pg_temp.dene('u_super', $q$select data_type || ',' || is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'tenants' and column_name = 'abonelik_plani'$q$, 'postgres')),
  (1192, 'K11 tenants.abonelik_plani: DEFAULT yok', 'true',
        pg_temp.dene('u_super', $q$select (column_default is null)::text from information_schema.columns where table_schema = 'public' and table_name = 'tenants' and column_name = 'abonelik_plani'$q$, 'postgres')),
  (1193, 'K11 tenants.abonelik_plani: hiçbir satırda değer yok', '0',
        pg_temp.dene('u_super', $q$select count(abonelik_plani)::text from public.tenants$q$, 'postgres')),
  (1194, 'K11 tenants.abonelik_plani: CHECK kısıtı yok', '0',
        pg_temp.dene('u_super', $q$select count(*)::text from pg_constraint where conrelid = 'public.tenants'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%abonelik_plani%'$q$, 'postgres')),
  (1195, 'K11 BİLGİ tenants.abonelik_plani: tablo grant''i nedeniyle anon ve authenticated SELECT yapabilir (ölçüm; kısıt kararı plan değeri yazılmadan önce)', 'true,true',
        (select has_column_privilege('anon', 'public.tenants', 'abonelik_plani', 'select')::text || ',' || has_column_privilege('authenticated', 'public.tenants', 'abonelik_plani', 'select')::text));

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
