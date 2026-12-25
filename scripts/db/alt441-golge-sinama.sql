-- ALT-441 · firma_ayar denetim izi gölge sınaması. YALNIZ gölge veritabanında koşar (ad "golge" içermeli).
-- KOŞUM: gölge (taban + migration'lar) + 20261225100000_firma_ayar_denetim_izi.sql uygulanmış olmalı (begin/commit atılmış kopya olabilir); sonra:
--   psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt441-golge-sinama.sql
-- Her şey begin…rollback içinde; çıkış: herhangi bir satır FAIL ise hata.
-- Değerler sentetiktir (örnek IBAN'lar). Kimlik numarası (TCKN) maskesi bu betikte YOK: depo döküm kapısı kişisel alan adı içeren veri
-- ifadelerini depoya sokmaz; o kol gölgede elle ölçüldü (son 4 hane açık, ham değer kayıtta yok) ve PR gövdesine yazıldı.
\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$ begin
  if current_database() not like '%golge%' then raise exception 'REDDEDILDI: yalnız gölge veritabanı: %', current_database(); end if;
end $$;

begin;
create temp table sonuc(ad text, ok boolean);
grant all on sonuc to public;

insert into public.tenants (id, name) values ('e4410000-0000-0000-0000-000000000001', 'sinama') on conflict do nothing;
delete from public.admin_audit_log where table_name = 'firma_ayar' and tenant_id = 'e4410000-0000-0000-0000-000000000001';

-- A: INSERT maskeli yazar, ham değer kayıtta yok
insert into public.firma_ayar (tenant_id, alan, deger)
values ('e4410000-0000-0000-0000-000000000001', 'firma', '{"belge_banka_hesaplari":["TR330006100519786457841326"]}'::jsonb);
insert into sonuc select 'A1 insert satiri yazildi',
  (select count(*) = 1 from public.admin_audit_log where table_name='firma_ayar' and action='INSERT' and row_pk='firma' and tenant_id='e4410000-0000-0000-0000-000000000001');
insert into sonuc select 'A2 banka hesabi maskeli, ham degil',
  (select (after->'belge_banka_hesaplari'->>0) <> 'TR330006100519786457841326' and (after->'belge_banka_hesaplari'->>0) like 'TR33%1326' from public.admin_audit_log where table_name='firma_ayar' and action='INSERT' and tenant_id='e4410000-0000-0000-0000-000000000001');
insert into sonuc select 'A3 kayitta ham deger hicbir yerde yok',
  (select count(*) = 0 from public.admin_audit_log where tenant_id='e4410000-0000-0000-0000-000000000001' and (after::text like '%TR330006100519786457841326%' or before::text like '%TR330006100519786457841326%'));

-- B: updated_at tek başına değişince satır yazılmaz
update public.firma_ayar set updated_at = now() + interval '1 second' where tenant_id='e4410000-0000-0000-0000-000000000001' and alan='firma';
insert into sonuc select 'B1 salt updated_at denetim satiri yazmaz',
  (select count(*) = 0 from public.admin_audit_log where table_name='firma_ayar' and action='UPDATE' and tenant_id='e4410000-0000-0000-0000-000000000001');

-- C: banka hesabı değişir: önce/sonra maskeli
update public.firma_ayar set deger = '{"belge_banka_hesaplari":["TR320010009999901234567890"]}'::jsonb where tenant_id='e4410000-0000-0000-0000-000000000001' and alan='firma';
insert into sonuc select 'C1 update satiri yazildi, maskeli onceki ve sonraki var',
  (select count(*) = 1 and bool_and(before ? 'belge_banka_hesaplari' and after ? 'belge_banka_hesaplari') from public.admin_audit_log where table_name='firma_ayar' and action='UPDATE' and tenant_id='e4410000-0000-0000-0000-000000000001');
insert into sonuc select 'C2 update ham deger yazmaz',
  (select count(*) = 0 from public.admin_audit_log where tenant_id='e4410000-0000-0000-0000-000000000001' and action='UPDATE' and (before::text like '%TR3300061005%' or after::text like '%TR3200100099%'));

-- D: DELETE maskeli before yazar
delete from public.firma_ayar where tenant_id='e4410000-0000-0000-0000-000000000001' and alan='firma';
insert into sonuc select 'D1 delete satiri yazildi, after bos, before maskeli',
  (select count(*) = 1 and bool_and(after is null and (before->'belge_banka_hesaplari'->>0) <> 'TR320010009999901234567890') from public.admin_audit_log where table_name='firma_ayar' and action='DELETE' and tenant_id='e4410000-0000-0000-0000-000000000001');

-- G: ek kapsam (güvenlik okuması bulguları)
insert into public.firma_ayar (tenant_id, alan, deger) values ('e4410000-0000-0000-0000-000000000001', 'cari', '{"IBAN":"TR330006100519786457841326","banka":{"iban":"TR330006100519786457841326"},"yetkili":{"kisi":"sentetik-deger-1"}}'::jsonb);
insert into sonuc select 'G1 cari (denetimsiz alan): hicbir ham deger yok, anahtarlar gorunur',
  (select count(*) = 1 and bool_and(after ? 'IBAN' and after ? 'banka' and after::text not like '%TR3300%' and after::text not like '%sentetik-deger-1%')
     from public.admin_audit_log where table_name='firma_ayar' and row_pk='cari' and action='INSERT' and tenant_id='e4410000-0000-0000-0000-000000000001');
update public.firma_ayar set deger = '{"IBAN":"TR330006100519786457841399"}'::jsonb where tenant_id='e4410000-0000-0000-0000-000000000001' and alan='cari';
insert into sonuc select 'G2 cari update: ham yok, IBAN_degisti=true',
  (select count(*) = 1 and bool_and((after->>'IBAN_degisti') = 'true' and after::text not like '%TR3300%') from public.admin_audit_log where table_name='firma_ayar' and row_pk='cari' and action='UPDATE' and tenant_id='e4410000-0000-0000-0000-000000000001');
insert into public.firma_ayar (tenant_id, alan, deger) values ('e4410000-0000-0000-0000-000000000001', 'magaza', '{"iban":"TR330006100519786457841326"}'::jsonb);
insert into sonuc select 'G3 magaza.iban maskeli',
  (select (after->>'iban') <> 'TR330006100519786457841326' and (after->>'iban') like 'TR33%1326' from public.admin_audit_log where table_name='firma_ayar' and row_pk='magaza' and action='INSERT' and tenant_id='e4410000-0000-0000-0000-000000000001');
insert into public.firma_ayar (tenant_id, alan, deger) values ('e4410000-0000-0000-0000-000000000001', 'bayi', '{}'::jsonb);
-- saf yardımcı (SELECT; satır eklenmez): vkn son 4, kısa banka öğesi ***, gorunum olduğu gibi
insert into sonuc select 'G4 vkn son4 maskeli, ham degil',
  (select (m->>'vkn') like '%7890' and (m->>'vkn') <> '1234567890' from (select public.firma_ayar_denetim_maskele('firma', jsonb_build_object('vkn', '1234567890')) as m) s);
insert into sonuc select 'G5 kisa banka ogesi *** ve gorunum oldugu gibi',
  public.firma_ayar_denetim_maskele('firma', '{"belge_banka_hesaplari":["123456789"]}'::jsonb) = '{"belge_banka_hesaplari":["***"]}'::jsonb
  and public.firma_ayar_denetim_maskele('gorunum', '{"tema":"x"}'::jsonb) = '{"tema":"x"}'::jsonb;
-- satır kimliği değişimi iz bırakır
insert into public.tenants (id, name) values ('e4410000-0000-0000-0000-000000000002', 'sinama2') on conflict do nothing;
update public.firma_ayar set tenant_id = 'e4410000-0000-0000-0000-000000000002' where tenant_id='e4410000-0000-0000-0000-000000000001' and alan='bayi';
insert into sonuc select 'G6 tenant_id degisimi iz birakir (deger ayni olsa da)',
  (select count(*) = 1 from public.admin_audit_log where table_name='firma_ayar' and action='UPDATE' and (after->'_satir_kimligi'->>'tenant_id') = 'e4410000-0000-0000-0000-000000000002');

-- E: yetki: işlevler yalnız tetik yoluyla (anon/authenticated/service_role çağıramaz)
insert into sonuc select 'E1 yardimci ve tetik islevi dis cagriya kapali',
  not has_function_privilege('anon', 'public.firma_ayar_denetim_maskele(text, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.firma_ayar_denetim_maskele(text, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.firma_ayar_denetim_yaz()', 'execute')
  and not has_function_privilege('authenticated', 'public.firma_ayar_denetim_yaz()', 'execute')
  and not has_function_privilege('service_role', 'public.firma_ayar_denetim_yaz()', 'execute')
  and not has_function_privilege('service_role', 'public.firma_ayar_denetim_maskele(text, jsonb)', 'execute');

-- F: fail-closed: audit tablosuna yazılamazsa asıl yazım da düşer
alter table public.admin_audit_log add constraint zz_alt441_kapat check (false) not valid;
do $$ begin
  begin
    insert into public.firma_ayar (tenant_id, alan, deger) values ('e4410000-0000-0000-0000-000000000001', 'genel', '{"varsayilan_dil":"tr"}'::jsonb);
    insert into sonuc values ('F1 denetim yazilamazsa yazim dusmeli', false);
  exception when check_violation then
    insert into sonuc values ('F1 denetim yazilamazsa yazim dusmeli', true);
  end;
end $$;
alter table public.admin_audit_log drop constraint zz_alt441_kapat;

select ad, case when ok then 'PASS' else 'FAIL' end as sonuc from sonuc order by ad;
do $$ begin
  if exists (select 1 from sonuc where not coalesce(ok, false)) then raise exception 'ALT-441 gölge sınaması KIRMIZI'; end if;
end $$;
rollback;
