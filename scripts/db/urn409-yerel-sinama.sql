-- URN-409 yerel sınama. BOŞ bir PG17 kümesinde (kendi kümen; canlıya ya da paylaşılan gölgeye DEĞİL) depo kökünden koşulur:
--   psql -h 127.0.0.1 -p <port> -U postgres -f scripts/db/urn409-yerel-sinama.sql
-- Saplamalar: auth.uid/role, katalog_yetki_coz (gerçeği canlıda okundu), etiket kapısı. Gerçek denetim/doğrulama tetikleri YOK.
-- Beklenen: (1) ekle taslak+panel (kategori_id döner), (2) ikinci çağrı islem=var ve satır sayısı 1, (3) başka markada aynı ad 23505, (4) hata kodları, (4b) CA 1-50 ve CA 150 ayrı; Lineo+ kod çakışması 23505; LINEO' + ' tekrarı var; Café Élan → cafe-elan + slug_en; arşivli aynı ad 23505; paket etiketiyle panel serisi güncellemesi 42501, panel güncellemesi geçer; (5) etiket sıfır,
-- (6) Türkçe sıra: Cam < Çağrı < Gaz < Göl < Gül < Ilgaz < Işık < İpek < Oya < Ömer < Sema < Şule < Ugur < Üzüm < Zeki,
-- liste: ad = S2 S1 S3 S4 S7 S6 S5, ad desc = tersi, ad_en (en-GB) = S1 S2 S3 S6 S7 S4 S5, seri = S2 S4 S6 S1 S3 S7 S5, geçersiz sıra hata.
-- URN-409 yerel sınama (PG17, boş küme, saplamalarla). Gerçek tetikler (denetim, doğrulama) YOK: onların davranışı canlı kaynak okumasıyla ve CI ile ölçülür.
\set ON_ERROR_STOP on
do $r$ begin
  begin create role anon nologin; exception when duplicate_object then null; end;
  begin create role authenticated nologin; exception when duplicate_object then null; end;
  begin create role service_role nologin; exception when duplicate_object then null; end;
end $r$;
create schema auth;
create function auth.uid() returns uuid language sql as $$ select '11111111-1111-1111-1111-111111111111'::uuid $$;
create function auth.role() returns text language sql as $$ select 'authenticated' $$;

create table public.tenants(id uuid primary key);
create table public.katalog_marka(id uuid, tenant_id uuid, kod text, ad text, primary key(tenant_id,id));
create table public.katalog_kategori(id uuid, tenant_id uuid, kod text, primary key(tenant_id,id));
create table public.katalog_ust_aile(id uuid, tenant_id uuid, marka_id uuid, primary key(tenant_id,id));
create table public.katalog_aile(id uuid primary key default gen_random_uuid(), tenant_id uuid not null, marka_id uuid not null, kategori_id uuid not null, ust_aile_id uuid,
  kod text not null, seri_kodu text, ad_tr text not null, ad_en text, slug_tr text not null, slug_en text, sira int not null default 0, durum text not null default 'taslak', kaynak text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(tenant_id,kod), unique(tenant_id,slug_tr));
create table public.katalog_model(id uuid primary key default gen_random_uuid(), tenant_id uuid, sku text, model_kodu text, ad_tr text, ad_en text, aile_id uuid, durum text default 'taslak',
  teklif_modu boolean default false, kdv_orani numeric default 20, kaynak text, updated_at timestamptz default now());

-- yetki kapısı saplaması: katalog_yetki_coz gerçek tanımı canlıda okundu; burada yalnız dönüş
create function public.katalog_yetki_coz(p_tenant_id uuid, p_kaynak text) returns text language sql as $$ select 'y'::text $$;

-- gerçek katalog_arama_norm (20261225120000)
create function public.katalog_arama_norm(p_metin text) returns text language sql immutable parallel safe set search_path = '' as $f$
  select regexp_replace(lower(translate(coalesce(p_metin, ''), 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu')), '[^a-z0-9]', '', 'g') $f$;

-- etiket kapısı saplaması (gerçek tetik ayrı): etiketsiz INSERT düşer
create function public.stub_etiket() returns trigger language plpgsql as $$ begin
  if coalesce(nullif(current_setting('katalog.cagiran', true), ''), '') <> 'panel' then raise exception 'etiketsiz' using errcode='42501'; end if; return new; end $$;
create trigger t_etiket before insert on public.katalog_aile for each row execute function public.stub_etiket();

\i supabase/migrations/20261229120500_katalog_seri_ekle_liste_sira.sql

\set ON_ERROR_STOP off
insert into public.tenants values ('00000000-0000-0000-0000-0000000000a1');
insert into public.katalog_marka values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1','vortice','Vortice'),
  ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a1','seat','SEAT');
insert into public.katalog_kategori values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1','kanal');
\echo '== 1 ekle'
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','  Vortice   Yeni Çığ Seri ');
\echo '== 2 ikinci kez (islem=var, satir sayisi 1 kalmali)'
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','vortice yeni cig seri');
select count(*) as satir, max(kod) kod, max(durum) durum, max(kaynak) kaynak from public.katalog_aile;
\echo '== 3 baska marka ayni ad -> 23505 (kod cakisir)'
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000c1','Vortice Yeni Çığ Seri');
\echo '== 4 hatalar: marka yok / ad bos / simge / uzun / kategori yok'
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000ff','00000000-0000-0000-0000-0000000000c1','X1');
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','   ');
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','---');
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1',repeat('a',201));
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000ff','Z9');
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1',null,'00000000-0000-0000-0000-0000000000c1','Z9');
\echo '== 4b ayirici korunur: CA 1-50 / CA 150 / Lineo / Lineo+ ayri seri; Cafe Elan aksan; ad_en -> slug_en; arsiv -> 23505; paket yazamaz'
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','CA 1-50')->>'islem' a;
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','CA 150')->>'islem' a;
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','Lineo')->>'islem' a;
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','Lineo+')->>'islem' a;
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','LINEO ')->>'islem' a;
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','Café Élan', 'Cafe Elan Series')->>'kod' a;
select kod, slug_tr, slug_en from public.katalog_aile where kod like 'cafe%';
update public.katalog_aile set durum='arsiv' where kod='lineo';
select public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','Lineo');
select set_config('katalog.cagiran','unopim_paketi',false);
update public.katalog_aile set ad_tr='Ezildi' where kod='lineo';
select set_config('katalog.cagiran','',false);
update public.katalog_aile set ad_tr='Panel guncelledi' where kod='lineo';
select ad_tr from public.katalog_aile where kod='lineo';
\echo '== 5 etiket sifirlandi mi'
select coalesce(current_setting('katalog.cagiran', true),'NULL') as etiket;
\echo '== 6 Turkce siralama: coalesce(ad) collate tr-TR-x-icu vs eski en-US(C)'
select string_agg(a, ' < ' order by a collate "tr-TR-x-icu") yeni, string_agg(a, ' < ' order by a) eski from unnest(array['Çağrı','Cam','Zeki','Ömer','Oya','Işık','İpek','Ilgaz','Şule','Sema','Ugur','Üzüm','Gül','Göl','Gaz']) a;

\set ON_ERROR_STOP on
drop trigger t_etiket on public.katalog_aile;
alter table public.katalog_kategori add column kademe int default 1, add column ust_id uuid, add column ad_tr text, add column ad_en text;
alter table public.katalog_aile add column ad_en2 int;
alter table public.katalog_aile add column marka_id2 int;
create table public.katalog_model_stok(model_id uuid, tenant_id uuid, stok_adedi int, barkod text, dusuk_stok_esigi int);
create table public.katalog_model_gorsel(id uuid default gen_random_uuid(), tenant_id uuid, model_id uuid, foto_turu text, durum text, sira int, yol text);
create table public.katalog_model_fiyat(tenant_id uuid, model_id uuid, durum text, brut numeric, net numeric, kdv_orani numeric, para_birimi text);
insert into public.katalog_aile (tenant_id, marka_id, kategori_id, kod, ad_tr, slug_tr, kaynak) values
 ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','seri-z','Zeta Serisi','seri-z','x'),
 ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1','seri-a','Ağ Serisi','seri-a','x');
insert into public.katalog_model (tenant_id, sku, ad_tr, ad_en, aile_id) select '00000000-0000-0000-0000-0000000000a1', v.sku, v.ad, v.en, (select id from public.katalog_aile where kod = v.ak) from (values
 ('S1','Çağrı Fan','Call Fan','seri-z'),('S2','Cam Fan',null,'seri-a'),('S3','Işık Fan','Light','seri-z'),('S4','İpek Fan','Silk','seri-a'),('S5',null,'Zed','seri-z'),('S6','Ömer Fan',null,'seri-a'),('S7','Oya Fan',null,'seri-z')) v(sku,ad,en,ak);
\echo '== ad (TR)'
select string_agg(r->>'sku', ' ' order by ord) from jsonb_array_elements(public.katalog_panel_model_liste('00000000-0000-0000-0000-0000000000a1')->'satirlar') with ordinality t(r,ord);
\echo '== ad desc'
select string_agg(r->>'sku', ' ' order by ord) from jsonb_array_elements(public.katalog_panel_model_liste('00000000-0000-0000-0000-0000000000a1', p_yon => 'desc')->'satirlar') with ordinality t(r,ord);
\echo '== ad_en'
select string_agg(r->>'sku', ' ' order by ord) from jsonb_array_elements(public.katalog_panel_model_liste('00000000-0000-0000-0000-0000000000a1', p_sirala => 'ad_en')->'satirlar') with ordinality t(r,ord);
\echo '== seri'
select string_agg(r->>'sku', ' ' order by ord) from jsonb_array_elements(public.katalog_panel_model_liste('00000000-0000-0000-0000-0000000000a1', p_sirala => 'seri')->'satirlar') with ordinality t(r,ord);
\echo '== sku, gecersiz'
select string_agg(r->>'sku', ' ' order by ord) from jsonb_array_elements(public.katalog_panel_model_liste('00000000-0000-0000-0000-0000000000a1', p_sirala => 'sku')->'satirlar') with ordinality t(r,ord);
\set ON_ERROR_STOP off
select public.katalog_panel_model_liste('00000000-0000-0000-0000-0000000000a1', p_sirala => 'x; drop table y');
