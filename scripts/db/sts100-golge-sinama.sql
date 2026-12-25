-- STS-100 · firma_ayar_bicim_gecerli üç yeni anahtar gölge sınaması. YALNIZ gölge veritabanında koşar (ad "golge" içermeli).
-- KOŞUM (migration'ın kendi begin/commit satırları atılır; betik sonda ROLLBACK eder, gölge değişmez):
--   sed '/^begin;$/d;/^commit;$/d' supabase/migrations/20261225010000_sts100_firma_satici_alanlari.sql > C:/tmp/sts100-migration.sql
--   psql -v ON_ERROR_STOP=1 -v migration=C:/tmp/sts100-migration.sql -d <golge-db> -f scripts/db/sts100-golge-sinama.sql
-- Geri alma dosyası ayrıca iki kez koşulur (ALT-437 notu): satırda yeni anahtar varken DURMALI, yokken uygulanmalı.
\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$ begin
  if current_database() not like '%golge%' then raise exception 'REDDEDILDI: yalnız gölge veritabanı: %', current_database(); end if;
end $$;

begin;
create temp table sonuc (kod text, tur text, ok boolean, ayrinti text);

-- ÖNCE: yeni anahtarlar reddedilir (hâlâ eski gövde)
insert into sonuc select 'O1', 'migration öncesi kep_adresi reddedilir', not public.firma_ayar_bicim_gecerli('firma', '{"kep_adresi":"a@b.kep.tr"}'::jsonb), 'eski gövde';

-- :migration = migration'ın begin/commit satırları atılmış kopyası (sarmalayıcı işlem rollback edebilsin)
\i :migration

-- SONRA: geçerli değerler
insert into sonuc select 'S1', 'kep_adresi geçerli', public.firma_ayar_bicim_gecerli('firma', '{"kep_adresi":"firma@hs01.kep.tr"}'::jsonb), '';
insert into sonuc select 'S2', 'iade_adresi geçerli', public.firma_ayar_bicim_gecerli('firma', '{"iade_adresi":"Depo, 34000 İstanbul"}'::jsonb), '';
insert into sonuc select 'S3', 'kargo_firmalari geçerli', public.firma_ayar_bicim_gecerli('firma', '{"kargo_firmalari":["Aras","Yurtiçi"]}'::jsonb), '';
insert into sonuc select 'S4', 'üçü birlikte + mevcut anahtar', public.firma_ayar_bicim_gecerli('firma', '{"firma_adi":"X","kep_adresi":"a@b.kep.tr","iade_adresi":"Y","kargo_firmalari":[]}'::jsonb), '';

-- reddedilenler
insert into sonuc select 'R1', 'kep_adresi 201 karakter reddedilir', not public.firma_ayar_bicim_gecerli('firma', jsonb_build_object('kep_adresi', repeat('a', 201))), '';
insert into sonuc select 'R2', 'iade_adresi boş reddedilir', not public.firma_ayar_bicim_gecerli('firma', '{"iade_adresi":""}'::jsonb), '';
insert into sonuc select 'R3', 'iade_adresi 501 karakter reddedilir', not public.firma_ayar_bicim_gecerli('firma', jsonb_build_object('iade_adresi', repeat('a', 501))), '';
insert into sonuc select 'R4', 'kargo_firmalari 11 öğe reddedilir', not public.firma_ayar_bicim_gecerli('firma', jsonb_build_object('kargo_firmalari', (select jsonb_agg('k' || g) from generate_series(1, 11) g))), '';
insert into sonuc select 'R5', 'kargo_firmalari öğe 65 karakter reddedilir', not public.firma_ayar_bicim_gecerli('firma', jsonb_build_object('kargo_firmalari', jsonb_build_array(repeat('a', 65)))), '';
insert into sonuc select 'R6', 'kargo_firmalari dizi değilse reddedilir', not public.firma_ayar_bicim_gecerli('firma', '{"kkargo_firmalari":"Aras"}'::jsonb) and not public.firma_ayar_bicim_gecerli('firma', '{"kargo_firmalari":"Aras"}'::jsonb), '';
insert into sonuc select 'R7', 'kep_adresi sayı reddedilir', not public.firma_ayar_bicim_gecerli('firma', '{"kep_adresi":5}'::jsonb), '';
insert into sonuc select 'R8', 'tanımsız anahtar hâlâ reddedilir', not public.firma_ayar_bicim_gecerli('firma', '{"bilinmeyen":"x"}'::jsonb), '';

-- mevcut davranış değişmedi
insert into sonuc select 'M1', 'MM-3 gb=pk reddi sürer', not public.firma_ayar_bicim_gecerli('firma', '{"gb_etiketi":"urn:mail:a@b.com","pk_etiketi":"URN:MAIL:A@B.COM"}'::jsonb), '';
insert into sonuc select 'M2', 'vkn geçerli/geçersiz sürer', public.firma_ayar_bicim_gecerli('firma', '{"vkn":"1234567890"}'::jsonb) and not public.firma_ayar_bicim_gecerli('firma', '{"vkn":"123"}'::jsonb), '';
insert into sonuc select 'M3', 'magaza ve bayi aynı', public.firma_ayar_bicim_gecerli('magaza', '{"satis_kipi":"teklif"}'::jsonb) and not public.firma_ayar_bicim_gecerli('magaza', '{"kep_adresi":"x"}'::jsonb) and public.firma_ayar_bicim_gecerli('bayi', '{"vade_gun":30}'::jsonb), '';
insert into sonuc select 'M4', 'diğer alanlar serbest', public.firma_ayar_bicim_gecerli('cari', '{"x":1}'::jsonb), '';

-- tablo kısıtı üzerinden: gerçek INSERT yolu
insert into sonuc select 'T1', 'kısıt bu işlevi çağırır', exists (
  select 1 from pg_constraint where conname = 'firma_ayar_deger_bicim_ck' and pg_get_constraintdef(oid) like '%firma_ayar_bicim_gecerli%'), 'firma_ayar_deger_bicim_ck';
do $$ declare v_t uuid; begin
  select id into v_t from public.tenants order by created_at limit 1;
  begin
    insert into public.firma_ayar (tenant_id, alan, deger) values (v_t, 'firma', '{"kep_adresi":"firma@hs01.kep.tr","kargo_firmalari":["Aras"]}'::jsonb);
    insert into pg_temp.sonuc values ('T2', 'tabloya yeni anahtarlar yazılır', true, 'kabul');
  exception when others then
    insert into pg_temp.sonuc values ('T2', 'tabloya yeni anahtarlar yazılır', false, sqlerrm);
  end;
end $$;

-- ACL ve imza
insert into sonuc select 'A1', 'ACL: anon yok, authenticated + service_role var', not has_function_privilege('anon', 'public.firma_ayar_bicim_gecerli(text, jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.firma_ayar_bicim_gecerli(text, jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.firma_ayar_bicim_gecerli(text, jsonb)', 'execute'), '';
insert into sonuc select 'A2', 'imza ve nitelik aynı: immutable, invoker, search_path boş', (select provolatile = 'i' and not prosecdef and 'search_path=""' = any (proconfig) from pg_proc where oid = 'public.firma_ayar_bicim_gecerli(text, jsonb)'::regprocedure), '';

select kod, tur, case when ok then 'PASS' else 'FAIL' end as sonuc, ayrinti from sonuc order by kod;
do $$ begin
  if exists (select 1 from pg_temp.sonuc where not ok) then raise exception 'STS-100 sınaması: FAIL satırı var'; end if;
end $$;

rollback;
