-- ALT-445 · rol yazma sertleştirmesi gölge sınaması. YALNIZ gölge veritabanında koşar.
-- KOŞUM: gölge + 20261225170000_rol_yazma_sertlestirme.sql uygulanmış; psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt445-golge-sinama.sql
-- Süper kullanıcı oturumu + jeton claim'i: tetikler "oturumlu" dalı görür (auth.uid() claim'den). Hata MESAJI eşlenir (tüm raise'ler P0001).
\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$ begin
  if current_database() not like '%golge%' then raise exception 'REDDEDILDI: yalnız gölge veritabanı: %', current_database(); end if;
end $$;

begin;
create temp table sonuc(ad text, ok boolean);
grant all on sonuc to public;

create or replace function public.zz_msg(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'ok'; exception when others then return coalesce(sqlerrm, sqlstate); end $$;
grant execute on function public.zz_msg(text) to public;
create or replace function public.zz_claims(p_uid text, p_tenant text, p_jeton_rol text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid, 'user_role', p_jeton_rol,
    'app_metadata', json_build_object('tenant_id', p_tenant, 'user_role', p_jeton_rol))::text, true) $$;
grant execute on function public.zz_claims(text, text, text) to public;

-- Izole kiracı: gölgedeki mevcut profiller etkilenmesin diye yeni kiracı ve yeni kullanıcılar.
insert into public.tenants (id, name) values ('e4450000-0000-0000-0000-0000000000f1', 'sinama-rol') on conflict do nothing;
insert into auth.users (id) select ('c4450000-0000-0000-0000-0000000000' || n)::uuid from unnest(array['01','02','03','04','05','06']) n on conflict do nothing;
set local session_replication_role = replica;
delete from public.user_profiles where id::text like 'c4450000-0000-0000-0000-0000000000%';
insert into public.user_profiles (id, tenant_id, role) values
  ('c4450000-0000-0000-0000-000000000001', 'e4450000-0000-0000-0000-0000000000f1', 'super_admin'),
  ('c4450000-0000-0000-0000-000000000002', 'e4450000-0000-0000-0000-0000000000f1', 'super_admin'),
  ('c4450000-0000-0000-0000-000000000003', 'e4450000-0000-0000-0000-0000000000f1', 'admin'),
  ('c4450000-0000-0000-0000-000000000004', 'e4450000-0000-0000-0000-0000000000f1', 'admin'),
  ('c4450000-0000-0000-0000-000000000005', 'e4450000-0000-0000-0000-0000000000f1', 'user'),
  ('c4450000-0000-0000-0000-000000000006', 'e4450000-0000-0000-0000-0000000000f1', 'user');
set local session_replication_role = origin;
-- 01,02 super_admin; 03,04 admin; 05 user (jetonu admin diyen); 06 user

-- ── is_admin_user canlı ──
select public.zz_claims('c4450000-0000-0000-0000-000000000003', 'e4450000-0000-0000-0000-0000000000f1', 'user');
insert into sonuc select 'A1 canli profili admin olan, jetonu user diyen kullanici YONETICI sayilir (yeni atanan hemen yetkili)', public.is_admin_user();
select public.zz_claims('c4450000-0000-0000-0000-000000000005', 'e4450000-0000-0000-0000-0000000000f1', 'admin');
insert into sonuc select 'A2 canli profili user olan, jetonu admin diyen kullanici YONETICI SAYILMAZ (karar canli profilden)', not public.is_admin_user();
select public.zz_claims('c4450000-0000-0000-0000-000000000005', 'e4450000-0000-0000-0000-0000000000f1', 'admin');
insert into sonuc select 'A2b is_admin_claim da canli: canli profili user olan icin FALSE (istemci yazma bekcileri)', not public.is_admin_claim();
select public.zz_claims('c4450000-0000-0000-0000-000000000003', 'e4450000-0000-0000-0000-0000000000f1', 'admin');
insert into sonuc select 'A3a admin + dogru jeton: yonetici', public.is_admin_user();
select public.zz_claims('c4450000-0000-0000-0000-000000000003', 'e4450000-0000-0000-0000-0000000000f2', 'admin');
insert into sonuc select 'A3b ayni kullanici baska kiracinin jetonu ile yonetici DEGIL', not public.is_admin_user();
select set_config('request.jwt.claims', '', true);
insert into sonuc select 'A4 oturumsuz (jeton yok): yonetici degil', not public.is_admin_user();
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into sonuc select 'A5 service_role: yonetici (tum kontrolleri atlar)', public.is_admin_user();

-- ── Silme ve düşürme ──
select public.zz_claims('c4450000-0000-0000-0000-000000000003', 'e4450000-0000-0000-0000-0000000000f1', 'admin');
insert into sonuc select 'R1 admin super_admin satirinin rolunu degistiremez',
  public.zz_msg('update public.user_profiles set role = ''admin'' where id = ''c4450000-0000-0000-0000-000000000001''') = 'only super_admin can change a super_admin role';
insert into sonuc select 'R2 admin super_admin satirini SILEMEZ',
  public.zz_msg('delete from public.user_profiles where id = ''c4450000-0000-0000-0000-000000000001''') = 'only super_admin can delete a super_admin';
insert into sonuc select 'R3 profil kimligi degismez',
  public.zz_msg('update public.user_profiles set id = ''c4450000-0000-0000-0000-000000000003'' where id = ''c4450000-0000-0000-0000-000000000001''') = 'profile id cannot change';
insert into sonuc select 'R4 admin kendini veya baskasini super_admin yapamaz',
  public.zz_msg('update public.user_profiles set role = ''super_admin'' where id = ''c4450000-0000-0000-0000-000000000003''') in ('not authorized to change own role', 'only super_admin can grant super_admin')
  and public.zz_msg('update public.user_profiles set role = ''super_admin'' where id = ''c4450000-0000-0000-0000-000000000005''') = 'only super_admin can grant super_admin';
insert into sonuc select 'R5 admin kendi rolunu degistiremez',
  public.zz_msg('update public.user_profiles set role = ''user'' where id = ''c4450000-0000-0000-0000-000000000003''') = 'not authorized to change own role';

-- Canli profili user olan aktor (jetonu admin diyor)
select public.zz_claims('c4450000-0000-0000-0000-000000000005', 'e4450000-0000-0000-0000-0000000000f1', 'admin');
insert into sonuc select 'R6 canli profili yonetici olmayan aktor baskasini admin yapamaz (dogrudan tablo)',
  public.zz_msg('update public.user_profiles set role = ''admin'' where id = ''c4450000-0000-0000-0000-000000000006''') = 'not authorized';
insert into sonuc select 'R7 canli profili yonetici olmayan aktor set_user_admin_role ile de yapamaz',
  public.zz_msg('select public.set_user_admin_role(''c4450000-0000-0000-0000-000000000006'', ''admin'')') = 'not authorized';
insert into sonuc select 'R8 canli profili yonetici olmayan aktor profil silemez (silme kapisi)',
  public.zz_msg('delete from public.user_profiles where id = ''c4450000-0000-0000-0000-000000000006''') = 'not authorized' and exists (select 1 from public.user_profiles where id = 'c4450000-0000-0000-0000-000000000006');

-- Admin rol atar (kural degismez): tek denetim satiri
select public.zz_claims('c4450000-0000-0000-0000-000000000003', 'e4450000-0000-0000-0000-0000000000f1', 'admin');
select public.set_user_admin_role('c4450000-0000-0000-0000-000000000006', 'admin');
insert into sonuc select 'R9 admin baska kullaniciyi admin yapabilir (kural degismez); TEK denetim satiri (role_change)',
  (select role = 'admin' from public.user_profiles where id = 'c4450000-0000-0000-0000-000000000006')
  and (select count(*) = 1 from public.admin_audit_log a where a.row_pk = 'c4450000-0000-0000-0000-000000000006' and a.table_name = 'user_profiles' and a.action = 'role_change')
  and (select count(*) = 0 from public.admin_audit_log a where a.row_pk = 'c4450000-0000-0000-0000-000000000006' and a.action = 'role_insert');
insert into sonuc select 'R10 admin super_admin atayamaz (RPC)',
  public.zz_msg('select public.set_user_admin_role(''c4450000-0000-0000-0000-000000000005'', ''super_admin'')') = 'only super_admin can grant super_admin';

-- Son super_admin
select public.zz_claims('c4450000-0000-0000-0000-000000000001', 'e4450000-0000-0000-0000-0000000000f1', 'super_admin');
insert into sonuc select 'S1 super_admin diger super_admin''i dusurebilir (biri kaliyor)',
  public.zz_msg('update public.user_profiles set role = ''admin'' where id = ''c4450000-0000-0000-0000-000000000002''') = 'ok';
insert into sonuc select 'S2 SON super_admin dusurulemez (kendi rolunu super_admin degistirebilir ama son kisi)',
  public.zz_msg('update public.user_profiles set role = ''admin'' where id = ''c4450000-0000-0000-0000-000000000001''') = 'son super_admin dusurulemez (en az bir super_admin kalmali)';
insert into sonuc select 'S3 SON super_admin silinemez',
  public.zz_msg('delete from public.user_profiles where id = ''c4450000-0000-0000-0000-000000000001''') = 'son super_admin silinemez (en az bir super_admin kalmali)';
select public.set_user_admin_role('c4450000-0000-0000-0000-000000000002', 'super_admin');
insert into sonuc select 'S4 iki super_admin tek ifadede SILINEMEZ (kume tabanli silme, satir satir sayim)',
  public.zz_msg('delete from public.user_profiles where role = ''super_admin'' and tenant_id = ''e4450000-0000-0000-0000-0000000000f1''') <> 'ok'
  and (select count(*) >= 1 from public.user_profiles where role = 'super_admin' and tenant_id = 'e4450000-0000-0000-0000-0000000000f1');
insert into sonuc select 'S5a super_admin bir admin satirini silebilir', public.zz_msg('delete from public.user_profiles where id = ''c4450000-0000-0000-0000-000000000004''') = 'ok';
insert into sonuc select 'S5b oturumlu silme IZ BIRAKIR (role_delete)',
  (select count(*) = 1 from public.admin_audit_log a where a.action = 'role_delete' and a.row_pk = 'c4450000-0000-0000-0000-000000000004');

-- Doğrudan yazma yolu (istemci rolleri)
select public.zz_claims('c4450000-0000-0000-0000-000000000001', 'e4450000-0000-0000-0000-0000000000f1', 'super_admin');
set local role authenticated;
insert into sonuc select 'W1 authenticated user_profiles uzerinde INSERT/UPDATE/DELETE yapamaz (42501)',
  (select public.zz_msg('insert into public.user_profiles (id, tenant_id, role) values (gen_random_uuid(), ''e4450000-0000-0000-0000-0000000000f1'', ''user'')')) like 'permission denied%'
  and (select public.zz_msg('update public.user_profiles set role = ''user''')) like 'permission denied%'
  and (select public.zz_msg('delete from public.user_profiles')) like 'permission denied%';
insert into sonuc select 'W2 authenticated yine OKuyabilir: super_admin kendi kiracisindaki profilleri gorur (>=3)',
  (select count(*) >= 3 from public.user_profiles where tenant_id = 'e4450000-0000-0000-0000-0000000000f1');
reset role;
select public.zz_claims('c4450000-0000-0000-0000-000000000005', 'e4450000-0000-0000-0000-0000000000f1', 'admin');
set local role authenticated;
insert into sonuc select 'W3 canli profili user olan yalniz KENDI profilini gorur (1 satir)',
  (select count(*) = 1 from public.user_profiles where tenant_id = 'e4450000-0000-0000-0000-0000000000f1');
reset role;

-- Yapı
insert into sonuc select 'P1 politikalarda ciplak is_admin_user() KALMADI (hepsi select sarmali)',
  not exists (select 1 from pg_policy p where regexp_replace(coalesce(pg_get_expr(p.polqual, p.polrelid), '') || ' ' || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), ''), '\( SELECT is_admin_user\(\) AS is_admin_user\)', '', 'g') ~ 'is_admin_user\(\)');
insert into sonuc select 'P2 user_profiles politikalarinda is_admin_claim KALMADI',
  not exists (select 1 from pg_policy p where p.polrelid = 'public.user_profiles'::regclass and (coalesce(pg_get_expr(p.polqual, p.polrelid), '') || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '')) ~ 'is_admin_claim');
insert into sonuc select 'P3 tetikler: enforce_role_change, silme korumasi, updated_at (uc); silme isleve PUBLIC/authenticated EXECUTE yok',
  (select count(*) = 3 from pg_trigger t where t.tgrelid = 'public.user_profiles'::regclass and not t.tgisinternal)
  and not has_function_privilege('authenticated', 'public.user_profiles_silme_korumasi()', 'execute')
  and not has_function_privilege('anon', 'public.user_profiles_silme_korumasi()', 'execute');
insert into sonuc select 'P4 service_role TRUNCATE yetkisi yok; authenticated/anon yazma grant''i yok',
  not exists (select 1 from information_schema.role_table_grants g where g.table_schema = 'public' and g.table_name = 'user_profiles'
              and ((g.grantee = 'service_role' and g.privilege_type = 'TRUNCATE') or (g.grantee in ('anon', 'authenticated') and g.privilege_type in ('INSERT', 'UPDATE', 'DELETE'))));

select ad, case when ok then 'PASS' else 'FAIL' end as sonuc from sonuc order by ad;
do $$ begin
  if exists (select 1 from sonuc where not ok) then raise exception 'SINAMA KIRMIZI: % basarisiz', (select string_agg(ad, ' | ') from sonuc where not ok); end if;
end $$;
rollback;
