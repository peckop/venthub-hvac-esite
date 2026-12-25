-- ALT-458 · iade numarası gölge sınaması. YALNIZ gölge veritabanında koşar.
-- KOŞUM: gölge + (önceden tohumlanmış iadeler) + 20261225190000_iade_numarasi.sql uygulanmış;
--        psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt458-golge-sinama.sql
-- TOHUM (migration ÖNCESİ, src/__tests__/conformance/iade-numarasi-pg.test.ts yazar): kiracı A'da üç iade (oluşturulma sırası a2 < a3 < a1, kimlik sırası a1 < a2 < a3),
--   kiracı B'de bir iade; hepsinin updated_at'i 2026-02-01 10:00 UTC. Sınama sonda ROLLBACK eder (veri değişmez; yeniden koşulabilir).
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

-- Sabit adlar (tohumla aynı): A = e4580000-…-a1, B = e4580000-…-b1; müşteri A c458…01, yönetici A c458…02, müşteri B c458…03, yönetici B c458…04.
-- Siparişler: oA (müşteri A'nın), oB (müşteri B'nin).

-- ── B: geriye dönük numaralama (migration'ın kendi işi) ──
insert into sonuc select 'B1 eski iadeler olusturulma sirasiyla numaralandi: a2=IA00001, a3=IA00002, a1=IA00003 (kimlik sirasi DEGIL)',
  (select iade_no from public.venthub_returns where id = 'd4580000-0000-4000-8000-00000000a002') = 'IA00001'
  and (select iade_no from public.venthub_returns where id = 'd4580000-0000-4000-8000-00000000a003') = 'IA00002'
  and (select iade_no from public.venthub_returns where id = 'd4580000-0000-4000-8000-00000000a001') = 'IA00003';
insert into sonuc select 'B2 kiracı B kendi sirasindan baslar (IA00001), A ile karismaz',
  (select iade_no from public.venthub_returns where id = 'd4580000-0000-4000-8000-00000000b001') = 'IA00001';
insert into sonuc select 'B3 backfill updated_at DEGISTIRMEDI (iade_gecis iyimser kilidi bozulmaz)',
  (select count(*) = 4 from public.venthub_returns where updated_at = timestamptz '2026-02-01 10:00:00+00'
     and id::text like 'd4580000-0000-4000-8000-00000000%');
insert into sonuc select 'B4 sayaclar mevcut iade sayisina esit (A=3, B=1)',
  (select son_no from public.iade_numara_sayaclari where tenant_id = 'e4580000-0000-4000-8000-0000000000a1') = 3
  and (select son_no from public.iade_numara_sayaclari where tenant_id = 'e4580000-0000-4000-8000-0000000000b1') = 1;
insert into sonuc select 'B5 kolon NULLABLE (squawk), CHECK bos degere izin vermez ve dogrulanmis; benzersizlik tanimli',
  (select not attnotnull from pg_attribute where attrelid = 'public.venthub_returns'::regclass and attname = 'iade_no')
  and (select pg_get_constraintdef(oid) like '%iade_no IS NOT NULL%' from pg_constraint where conname = 'venthub_returns_iade_no_bicim')
  and (select convalidated from pg_constraint where conname = 'venthub_returns_iade_no_bicim')
  and exists (select 1 from pg_constraint where conname = 'uq_venthub_returns_tenant_iade_no' and contype = 'u');

-- ── I: yeni kayıtlar ──
with i as (
  insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id, iade_no)
  values ('d4580000-0000-4000-8000-00000000a004', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'sinama',
          'e4580000-0000-4000-8000-0000000000a1', 'IA99999') returning iade_no)
insert into sonuc select 'I1 yeni iade siradaki numarayi alir (IA00004); istemcinin gonderdigi IA99999 EZILIR', iade_no = 'IA00004' from i;
with i as (
  insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id)
  values ('d4580000-0000-4000-8000-00000000b002', 'c4580000-0000-4000-8000-000000000003', 'b4580000-0000-4000-8000-0000000000b1', 'requested', 'sinama',
          'e4580000-0000-4000-8000-0000000000b1') returning iade_no)
insert into sonuc select 'I2 kiracı B ayri sira: ikinci iadesi IA00002', iade_no = 'IA00002' from i;

-- müşteri A (authenticated) kendi siparişi için iade açar; sayaç tablosuna erişimi YOKTUR ama tetik DEFINER olduğu için numara yine basılır
select public.zz_claims('c4580000-0000-4000-8000-000000000001', 'e4580000-0000-4000-8000-0000000000a1', 'user');
set local role authenticated;
insert into sonuc select 'I3 musteri (authenticated) iade acabilir ve numara basilir (tetik DEFINER)',
  public.zz_msg($q$insert into public.venthub_returns (id, user_id, order_id, reason, tenant_id, iade_no)
                   values ('d4580000-0000-4000-8000-00000000a005', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'sinama',
                           'e4580000-0000-4000-8000-0000000000a1', 'IA00001')$q$) = 'ok';
insert into sonuc select 'I4 musteri kendi iadesinin numarasini okur: IA00005 (istemci IA00001 dedi, ezildi)',
  (select iade_no from public.venthub_returns where id = 'd4580000-0000-4000-8000-00000000a005') = 'IA00005';
insert into sonuc select 'I5 musteri yonetici kolonlarini ve sayac tablosunu OKUYAMAZ (permission denied)',
  (select public.zz_msg('select admin_notes from public.venthub_returns')) like 'permission denied%'
  and (select public.zz_msg('select refund_amount from public.venthub_returns')) like 'permission denied%'
  and (select public.zz_msg('select * from public.iade_numara_sayaclari')) like 'permission denied%'
  and (select public.zz_msg('insert into public.iade_numara_sayaclari (tenant_id, son_no) values (gen_random_uuid(), 0)')) like 'permission denied%';
insert into sonuc select 'I6 musteri baska musterinin / baska kiracinin iadesinin numarasini GOREMEZ',
  (select count(*) = 0 from public.venthub_returns where id in ('d4580000-0000-4000-8000-00000000b001', 'd4580000-0000-4000-8000-00000000b002'));
insert into sonuc select 'I7 musteri damga isleviyle dogrudan sayac basamaz (EXECUTE yok)',
  (select public.zz_msg('select public.iade_no_damgala()')) like 'permission denied%';
reset role;

-- ── U: değişmezlik ──
insert into sonuc select 'U1 iade_no sonradan DEGISTIRILEMEZ (service/yonetici dahil, 42501)',
  (select public.zz_msg($q$update public.venthub_returns set iade_no = 'IA00009' where id = 'd4580000-0000-4000-8000-00000000a001'$q$)) like '%iade numarasi degistirilemez%';
update public.venthub_returns set description = 'not' where id = 'd4580000-0000-4000-8000-00000000a001';
insert into sonuc select 'U2 baska kolon guncellemesi numarayi korur',
  (select iade_no from public.venthub_returns where id = 'd4580000-0000-4000-8000-00000000a001') = 'IA00003';

-- ── K: kötüye kullanım (güvenlik denetimi bulguları) ──
create temp table sayac_once as select tenant_id, son_no from public.iade_numara_sayaclari;
grant all on sayac_once to public;
select public.zz_claims('c4580000-0000-4000-8000-000000000001', 'e4580000-0000-4000-8000-0000000000a1', 'user');
set local role authenticated;
insert into sonuc select 'K1 musteri baska kiraci adina iade acamaz (kiraci uyusmuyor) ve o kiracinin sayacini TUKETEMEZ',
  (select public.zz_msg($q$insert into public.venthub_returns (id, user_id, order_id, reason, tenant_id)
                           values ('d4580000-0000-4000-8000-00000000d001', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000b1', 'sinama',
                                   'e4580000-0000-4000-8000-0000000000b1')$q$)) like '%kiraci uyusmuyor%';
reset role;
insert into sonuc select 'K2 K1 sonrasi hicbir kiracinin sayaci degismedi',
  not exists (select 1 from public.iade_numara_sayaclari c join sayac_once o using (tenant_id) where c.son_no <> o.son_no);
-- Var olan kimlikle INSERT ... ON CONFLICT DO NOTHING: tetik sayaç tüketmez; satır numarasız kaldığı için CHECK ifadeyi reddeder (hata, sessiz tüketim DEĞİL).
insert into sonuc select 'K3 var olan kimlikle ON CONFLICT DO NOTHING sayac TUKETMEZ (eritme yolu kapali): ifade reddedilir, sayac ayni',
  (select public.zz_msg($q$insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id)
       select id, user_id, order_id, status, reason, tenant_id from public.venthub_returns where id = 'd4580000-0000-4000-8000-00000000a001'
       on conflict (id) do nothing$q$)) like '%venthub_returns_iade_no_bicim%'
  and not exists (select 1 from public.iade_numara_sayaclari c join sayac_once o using (tenant_id) where c.son_no <> o.son_no);
insert into sonuc select 'K4 iadenin kiracisi sonradan DEGISTIRILEMEZ (42501)',
  (select public.zz_msg($q$update public.venthub_returns set tenant_id = 'e4580000-0000-4000-8000-0000000000b1' where id = 'd4580000-0000-4000-8000-00000000a001'$q$)) like '%kiracisi degistirilemez%';

-- ── S: boşluksuzluk (iade geri alınırsa sayaç da geri alınır) ──
savepoint s1;
-- Geçici iade IA00006'yı alır ve geri alınır (sonuç satırı da savepoint ile geri gideceğinden burada SAYILMAZ; S1 kanıtlar).
insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id)
values ('d4580000-0000-4000-8000-00000000a006', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'sinama',
        'e4580000-0000-4000-8000-0000000000a1');
rollback to savepoint s1;
with i as (
  insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id)
  values ('d4580000-0000-4000-8000-00000000a007', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'sinama',
          'e4580000-0000-4000-8000-0000000000a1') returning iade_no)
insert into sonuc select 'S1 geri alinan (savepoint) iadenin numarasi atlanmaz: sonraki yine IA00006 (bosluksuz)', iade_no = 'IA00006' from i;

-- ── O: taşma ──
select set_config('request.jwt.claims', '', true);  -- süper kullanıcı (service_role benzeri) oturumu: jeton yok
update public.iade_numara_sayaclari set son_no = 99999 where tenant_id = 'e4580000-0000-4000-8000-0000000000b1';
insert into sonuc select 'O1 99999 sonrasi iade acilamaz: tasma adiyla durur (sessiz genisleme/basa donme YOK)',
  (select public.zz_msg($q$insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id)
                           values ('d4580000-0000-4000-8000-00000000b003', 'c4580000-0000-4000-8000-000000000003', 'b4580000-0000-4000-8000-0000000000b1', 'requested', 'sinama',
                                   'e4580000-0000-4000-8000-0000000000b1')$q$)) like '%iade numarasi tasti%';
insert into sonuc select 'O2 tasma sayaci ilerletmez (99999 kalir)',
  (select son_no from public.iade_numara_sayaclari where tenant_id = 'e4580000-0000-4000-8000-0000000000b1') = 99999;
update public.iade_numara_sayaclari set son_no = 2 where tenant_id = 'e4580000-0000-4000-8000-0000000000b1';

-- ── C: kısıtlar (tetik devre dışı: kısıt TEK BAŞINA tutar) ──
set local session_replication_role = replica;
insert into sonuc select 'C1 ayni kiracida ayni numara tekrar edemez (UNIQUE)',
  (select public.zz_msg($q$insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id, iade_no)
                           values ('d4580000-0000-4000-8000-00000000c001', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'sinama',
                                   'e4580000-0000-4000-8000-0000000000a1', 'IA00001')$q$)) like '%uq_venthub_returns_tenant_iade_no%';
insert into sonuc select 'C2 biçimsiz ve bos numara reddedilir (CHECK): bos, kucuk harf, 4 hane, 6 hane',
  (select public.zz_msg($q$insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id, iade_no)
                           values ('d4580000-0000-4000-8000-00000000c002', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'sinama',
                                   'e4580000-0000-4000-8000-0000000000a1', '')$q$)) like '%venthub_returns_iade_no_bicim%'
  and (select public.zz_msg($q$insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id, iade_no)
                           values ('d4580000-0000-4000-8000-00000000c003', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'sinama',
                                   'e4580000-0000-4000-8000-0000000000a1', 'ia00007')$q$)) like '%venthub_returns_iade_no_bicim%'
  and (select public.zz_msg($q$insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id, iade_no)
                           values ('d4580000-0000-4000-8000-00000000c004', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'sinama',
                                   'e4580000-0000-4000-8000-0000000000a1', 'IA0007')$q$)) like '%venthub_returns_iade_no_bicim%'
  and (select public.zz_msg($q$insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id, iade_no)
                           values ('d4580000-0000-4000-8000-00000000c005', 'c4580000-0000-4000-8000-000000000001', 'b4580000-0000-4000-8000-0000000000a1', 'requested', 'sinama',
                                   'e4580000-0000-4000-8000-0000000000a1', 'IA000007')$q$)) like '%venthub_returns_iade_no_bicim%';
insert into sonuc select 'C3 ayni numara FARKLI kiracida serbest (UNIQUE kiracı kapsamlı)',
  (select public.zz_msg($q$insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id, iade_no)
                           values ('d4580000-0000-4000-8000-00000000c006', 'c4580000-0000-4000-8000-000000000003', 'b4580000-0000-4000-8000-0000000000b1', 'requested', 'sinama',
                                   'e4580000-0000-4000-8000-0000000000b1', 'IA00003')$q$)) = 'ok';
set local session_replication_role = origin;

-- ── R: yönetici okuma işlevleri ──
create temp table beklenen_a as select id, iade_no from public.venthub_returns where tenant_id = 'e4580000-0000-4000-8000-0000000000a1';
grant all on beklenen_a to public;
select public.zz_claims('c4580000-0000-4000-8000-000000000002', 'e4580000-0000-4000-8000-0000000000a1', 'admin');
set local role authenticated;
insert into sonuc select 'R1 yonetici A listesi yalniz A iadelerini numarasiyla doner (ne eksik ne fazla)',
  (select count(*) from public.admin_iade_listesi(null, 200, 0)) = (select count(*) from beklenen_a)
  and not exists (select 1 from public.admin_iade_listesi(null, 200, 0) l
                   where not exists (select 1 from beklenen_a b where b.id = l.id and b.iade_no = l.iade_no));
insert into sonuc select 'R2 detay: kendi kiracisinin iadesi numarasiyla doner, baska kiracinin iadesi BOS',
  (select iade_no from public.admin_iade_detay('d4580000-0000-4000-8000-00000000a002')) = 'IA00001'
  and (select count(*) = 0 from public.admin_iade_detay('d4580000-0000-4000-8000-00000000b001'));
reset role;
select public.zz_claims('c4580000-0000-4000-8000-000000000001', 'e4580000-0000-4000-8000-0000000000a1', 'user');
set local role authenticated;
insert into sonuc select 'R3 yonetici olmayan oturum iki islevi de cagiramaz (yetkisiz)',
  (select public.zz_msg('select * from public.admin_iade_listesi()')) like '%yetkisiz%'
  and (select public.zz_msg($q$select * from public.admin_iade_detay('d4580000-0000-4000-8000-00000000a002')$q$)) like '%yetkisiz%';
reset role;
set local role anon;
insert into sonuc select 'R4 anon iki islevi de cagiramaz; damga isleviyle sayaca da erisemez',
  (select public.zz_msg('select * from public.admin_iade_listesi()')) like 'permission denied%'
  and (select public.zz_msg($q$select * from public.admin_iade_detay('d4580000-0000-4000-8000-00000000a002')$q$)) like 'permission denied%'
  and (select public.zz_msg('select * from public.iade_numara_sayaclari')) like 'permission denied%';
reset role;

-- ── G: yapı ──
insert into sonuc select 'G1 tetik sirasi: iade_istemci_kayit_bekcisi, iade_no_damgala, trg_venthub_returns_updated_at (alfabetik = calisma sirasi)',
  (select string_agg(t.tgname, ',' order by t.tgname) from pg_trigger t where t.tgrelid = 'public.venthub_returns'::regclass and not t.tgisinternal)
    = 'iade_istemci_kayit_bekcisi,iade_no_damgala,trg_venthub_returns_updated_at';
insert into sonuc select 'G2 sayac tablosu: RLS acik, deny_all RESTRICTIVE politika var, anon/authenticated yetkisi yok, service_role tam yetkili',
  (select relrowsecurity from pg_class where oid = 'public.iade_numara_sayaclari'::regclass)
  and exists (select 1 from pg_policy where polrelid = 'public.iade_numara_sayaclari'::regclass and polname = 'iade_numara_sayaclari_deny_all' and not polpermissive)
  and not has_table_privilege('anon', 'public.iade_numara_sayaclari', 'select')
  and not has_table_privilege('authenticated', 'public.iade_numara_sayaclari', 'select')
  and has_table_privilege('service_role', 'public.iade_numara_sayaclari', 'insert');
insert into sonuc select 'G3 damga islevi DEFINER, sabit search_path, anon/authenticated/PUBLIC EXECUTE yok',
  (select prosecdef and coalesce(proconfig::text, '') like '%search_path%' from pg_proc where oid = 'public.iade_no_damgala()'::regprocedure)
  and not has_function_privilege('anon', 'public.iade_no_damgala()', 'execute')
  and not has_function_privilege('authenticated', 'public.iade_no_damgala()', 'execute');
insert into sonuc select 'G4 authenticated yalniz iade_no kolonunu kazandi: yonetici kolonlari KAPALI kalir',
  has_column_privilege('authenticated', 'public.venthub_returns', 'iade_no', 'select')
  and not has_column_privilege('authenticated', 'public.venthub_returns', 'admin_notes', 'select')
  and not has_column_privilege('authenticated', 'public.venthub_returns', 'refund_amount', 'select')
  and not has_column_privilege('anon', 'public.venthub_returns', 'iade_no', 'select');

select ad, case when ok then 'PASS' else 'FAIL' end as sonuc from sonuc order by ad;
do $$ begin
  if exists (select 1 from sonuc where not ok) then raise exception 'SINAMA KIRMIZI: % basarisiz', (select string_agg(ad, ' | ') from sonuc where not ok); end if;
end $$;
rollback;
