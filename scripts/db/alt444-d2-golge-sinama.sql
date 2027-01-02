-- ALT-444 D2 · sipariş yazma işlevleri gölge sınaması. YALNIZ gölge veritabanında koşar.
-- KOŞUM: gölge + 20261225150000_panel_siparis_yazma.sql uygulanmış; psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt444-d2-golge-sinama.sql
-- Tek işlemde now() sabittir: mutasyon ve sonucu okuyan sorgu AYRI ifadelerdedir (aynı ifadede eski anlık görüntü okunur).
\set ON_ERROR_STOP on
set client_min_messages = warning;
do $$ begin
  if current_database() not like '%golge%' then raise exception 'REDDEDILDI: yalnız gölge veritabanı: %', current_database(); end if;
end $$;

begin;
create temp table sonuc(ad text, ok boolean);
grant all on sonuc to public;
create temp table cikti(r jsonb);
grant all on cikti to public;

create or replace function public.zz_do_hata(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'ok'; exception when others then return sqlstate; end $$;
grant execute on function public.zz_do_hata(text) to public;
create or replace function public.zz_claims(p_uid text, p_tenant text, p_rol text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', p_uid,
    'app_metadata', json_build_object('tenant_id', p_tenant, 'user_role', p_rol))::text, true) $$;
grant execute on function public.zz_claims(text, text, text) to public;

insert into public.tenants (id, name) values
  ('e4460000-0000-0000-0000-000000000001', 'sinama-a'), ('e4460000-0000-0000-0000-000000000002', 'sinama-b') on conflict do nothing;
insert into auth.users (id) values ('c4460000-0000-0000-0000-0000000000a1'), ('c4460000-0000-0000-0000-0000000000a2'), ('c4460000-0000-0000-0000-0000000000b1') on conflict do nothing;
set local session_replication_role = replica;
insert into public.user_profiles (id, tenant_id, role) values
  ('c4460000-0000-0000-0000-0000000000a1', 'e4460000-0000-0000-0000-000000000001', 'admin'),
  ('c4460000-0000-0000-0000-0000000000a2', 'e4460000-0000-0000-0000-000000000001', 'user'),
  ('c4460000-0000-0000-0000-0000000000b1', 'e4460000-0000-0000-0000-000000000002', 'admin') on conflict (id) do update set tenant_id = excluded.tenant_id, role = excluded.role;
set local session_replication_role = origin;

-- Siparişler (id son hane = durum): a1 confirmed+paid, a2 confirmed+pending(ödenmemiş onaylı), a3 shipped+takip+taşıyıcı, a4 shipped takipsiz,
-- a5 pending+pending token yok, a6 pending+failed token yok, a7 pending+pending TOKENLİ, a8 pending+paid (anormal), a9 shipped yalnız eski kolonlar (tracking_number/carrier), b1 B kiracısı pending.
-- Sentetik siparisler: NOT NULL adres kolonlari icin islem-ici gecici default (rollback ile gider; gercek adres verisi yok).
alter table public.venthub_orders alter column shipping_address set default '{}'::jsonb, alter column billing_address set default '{}'::jsonb;
insert into public.venthub_orders (id, order_number, user_id, status, total_amount, payment_status, payment_token, shipping_tracking_number, shipping_carrier, tracking_number, carrier, tenant_id, currency, created_at) values
  ('d4460000-0000-0000-0000-0000000000a1', 'SIN-A1', 'c4460000-0000-0000-0000-0000000000a2', 'confirmed', 100, 'paid', null, null, null, null, null, 'e4460000-0000-0000-0000-000000000001', 'TRY', now() - interval '1 hour'),
  ('d4460000-0000-0000-0000-0000000000a2', 'SIN-A2', 'c4460000-0000-0000-0000-0000000000a2', 'confirmed', 100, 'pending', null, null, null, null, null, 'e4460000-0000-0000-0000-000000000001', 'TRY', now() - interval '1 hour'),
  ('d4460000-0000-0000-0000-0000000000a3', 'SIN-A3', 'c4460000-0000-0000-0000-0000000000a2', 'shipped', 100, 'paid', null, 'TK123', 'Yurtici', null, null, 'e4460000-0000-0000-0000-000000000001', 'TRY', now() - interval '1 hour'),
  ('d4460000-0000-0000-0000-0000000000a4', 'SIN-A4', 'c4460000-0000-0000-0000-0000000000a2', 'shipped', 100, 'paid', null, null, 'Yurtici', null, null, 'e4460000-0000-0000-0000-000000000001', 'TRY', now() - interval '1 hour'),
  ('d4460000-0000-0000-0000-0000000000a5', 'SIN-A5', 'c4460000-0000-0000-0000-0000000000a2', 'pending', 100, 'pending', null, null, null, null, null, 'e4460000-0000-0000-0000-000000000001', 'TRY', now() - interval '1 hour'),
  ('d4460000-0000-0000-0000-0000000000a6', 'SIN-A6', 'c4460000-0000-0000-0000-0000000000a2', 'pending', 100, 'failed', null, null, null, null, null, 'e4460000-0000-0000-0000-000000000001', 'TRY', now() - interval '1 hour'),
  ('d4460000-0000-0000-0000-0000000000a7', 'SIN-A7', 'c4460000-0000-0000-0000-0000000000a2', 'pending', 100, 'pending', 'tok-1', null, null, null, null, 'e4460000-0000-0000-0000-000000000001', 'TRY', now() - interval '1 hour'),
  ('d4460000-0000-0000-0000-0000000000a8', 'SIN-A8', 'c4460000-0000-0000-0000-0000000000a2', 'pending', 100, 'paid', null, null, null, null, null, 'e4460000-0000-0000-0000-000000000001', 'TRY', now() - interval '1 hour'),
  ('d4460000-0000-0000-0000-0000000000a9', 'SIN-A9', 'c4460000-0000-0000-0000-0000000000a2', 'shipped', 100, 'paid', null, null, null, 'ESKI-9', 'Aras', 'e4460000-0000-0000-0000-000000000001', 'TRY', now() - interval '1 hour'),
  ('d4460000-0000-0000-0000-0000000000b1', 'SIN-B1', 'c4460000-0000-0000-0000-0000000000b1', 'pending', 100, 'pending', null, null, null, null, null, 'e4460000-0000-0000-0000-000000000002', 'TRY', now() - interval '1 hour');

-- Test yardimi (islem sonunda rollback): authenticated'in tablo SELECT'i yok; sinama sorgulari okuyabilsin diye gecici grant.
grant select on public.venthub_orders to authenticated;
-- a10: taze (simdi olusturulmus) pending siparis; a11: eski ama PAYMENT_ORDER_MISMATCH kayitli pending siparis.
insert into public.venthub_orders (id, order_number, user_id, status, total_amount, payment_status, tenant_id, currency, created_at) values
  ('d4460000-0000-0000-0000-0000000000a0', 'SIN-A10', 'c4460000-0000-0000-0000-0000000000a2', 'pending', 100, 'pending', 'e4460000-0000-0000-0000-000000000001', 'TRY', now()),
  ('d4460000-0000-0000-0000-0000000000aa', 'SIN-A11', 'c4460000-0000-0000-0000-0000000000a2', 'pending', 100, 'pending', 'e4460000-0000-0000-0000-000000000001', 'TRY', now() - interval '1 hour');
insert into public.client_errors (message, env, extra) values
  ('sinama', 'edge', '{"fn":"iyzico-callback","code":"PAYMENT_ORDER_MISMATCH","order_id":"d4460000-0000-0000-0000-0000000000aa"}'),
  ('sinama-sahte', 'web', '{"fn":"iyzico-callback","code":"PAYMENT_ORDER_MISMATCH","order_id":"d4460000-0000-0000-0000-0000000000a6"}');
select public.zz_claims('c4460000-0000-0000-0000-0000000000a1', 'e4460000-0000-0000-0000-000000000001', 'admin');
set local role authenticated;

-- HAZIRLANIYOR
insert into cikti select public.siparis_hazirlaniyor('d4460000-0000-0000-0000-0000000000a1', 'Depo hazirlik', (select updated_at from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a1'));
insert into sonuc select 'H1 hazirlaniyor: confirmed+paid -> processing; denetim mark_processing tek satir (before confirmed, after processing, neden yazili)',
  (select status = 'processing' from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a1')
  and (select count(*) = 1 from public.admin_audit_log a where a.table_name = 'venthub_orders' and a.action = 'mark_processing' and a.row_pk = 'd4460000-0000-0000-0000-0000000000a1'
        and a.before = '{"status":"confirmed"}'::jsonb and a.after = '{"status":"processing"}'::jsonb and a.comment = 'Depo hazirlik' and a.actor = 'c4460000-0000-0000-0000-0000000000a1');
insert into sonuc select 'H2 hazirlaniyor ret: odenmemis onayli P0422, tekrar (artik processing) P0422, eski kilit P0409, bos neden 22023, kayit yok P0002, B kiracisi siparisi P0002',
  public.zz_do_hata('select public.siparis_hazirlaniyor(''d4460000-0000-0000-0000-0000000000a2'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a2''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_hazirlaniyor(''d4460000-0000-0000-0000-0000000000a1'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a1''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_hazirlaniyor(''d4460000-0000-0000-0000-0000000000a2'', ''n'', now() - interval ''1 hour'')') = 'P0409'
  and public.zz_do_hata('select public.siparis_hazirlaniyor(''d4460000-0000-0000-0000-0000000000a2'', '' '', now())') = '22023'
  and public.zz_do_hata('select public.siparis_hazirlaniyor(gen_random_uuid(), ''n'', now())') = 'P0002'
  and public.zz_do_hata('select public.siparis_hazirlaniyor(''d4460000-0000-0000-0000-0000000000b1'', ''n'', now())') = 'P0002'
  and public.zz_do_hata('select public.siparis_hazirlaniyor(null, ''n'', now())') = '22023'
  and (select status = 'confirmed' from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a2');

-- TESLİM
insert into cikti select public.siparis_teslim_edildi('d4460000-0000-0000-0000-0000000000a3', 'Musteri teyit', (select updated_at from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a3'));
insert into cikti select public.siparis_teslim_edildi('d4460000-0000-0000-0000-0000000000a9', 'Eski kolonlar', (select updated_at from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a9'));
insert into sonuc select 'T1 teslim: shipped+takip+tasiyici -> delivered ve delivered_at dolu; denetim mark_delivered (before delivered_at null); yalniz eski kolonlari (tracking_number/carrier) dolu siparis de kabul',
  (select status = 'delivered' and delivered_at is not null from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a3')
  and (select status = 'delivered' from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a9')
  and (select count(*) = 1 from public.admin_audit_log a where a.table_name = 'venthub_orders' and a.action = 'mark_delivered' and a.row_pk = 'd4460000-0000-0000-0000-0000000000a3'
        and a.before ->> 'status' = 'shipped' and a.after ->> 'status' = 'delivered' and a.before -> 'delivered_at' = 'null'::jsonb and a.comment = 'Musteri teyit');
insert into sonuc select 'T2 teslim ret: takipsiz shipped P0422, confirmed siparis P0422, tekrar P0422, eski kilit P0409, bos neden 22023, B kiracisi P0002',
  public.zz_do_hata('select public.siparis_teslim_edildi(''d4460000-0000-0000-0000-0000000000a4'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a4''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_teslim_edildi(''d4460000-0000-0000-0000-0000000000a2'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a2''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_teslim_edildi(''d4460000-0000-0000-0000-0000000000a3'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a3''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_teslim_edildi(''d4460000-0000-0000-0000-0000000000a4'', ''n'', now() - interval ''1 hour'')') = 'P0409'
  and public.zz_do_hata('select public.siparis_teslim_edildi(''d4460000-0000-0000-0000-0000000000a4'', '''', now())') = '22023'
  and public.zz_do_hata('select public.siparis_teslim_edildi(''d4460000-0000-0000-0000-0000000000b1'', ''n'', now())') = 'P0002'
  and (select status = 'shipped' from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a4');

-- İPTAL (ödenmemiş)
insert into cikti select public.siparis_iptal_odenmemis('d4460000-0000-0000-0000-0000000000a5', 'Musteri vazgecti', (select updated_at from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a5'));
insert into cikti select public.siparis_iptal_odenmemis('d4460000-0000-0000-0000-0000000000a6', 'Odeme basarisiz', (select updated_at from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a6'));
insert into sonuc select 'I1 iptal: pending+pending ve pending+failed (jetonsuz) -> cancelled + payment_status failed; denetim cancel_unpaid iki satir (before/after durum+odeme)',
  (select count(*) = 2 from public.venthub_orders where id in ('d4460000-0000-0000-0000-0000000000a5', 'd4460000-0000-0000-0000-0000000000a6') and status = 'cancelled' and payment_status = 'failed')
  and (select count(*) = 2 from public.admin_audit_log a where a.table_name = 'venthub_orders' and a.action = 'cancel_unpaid' and a.after = '{"status":"cancelled","payment_status":"failed"}'::jsonb)
  and (select count(*) = 1 from public.admin_audit_log a where a.action = 'cancel_unpaid' and a.row_pk = 'd4460000-0000-0000-0000-0000000000a5' and a.before = '{"status":"pending","payment_status":"pending"}'::jsonb and a.comment = 'Musteri vazgecti');
insert into sonuc select 'I2 iptal ret: JETONLU siparis P0422 ve DEGISMEZ (pending, pending, token duruyor); pending+paid P0422; confirmed P0422; shipped P0422; zaten iptal P0422; eski kilit P0409; B kiracisi P0002; bos neden 22023',
  public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a7'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a7''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a8'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a8''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a2'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a2''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a4'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a4''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a5'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a5''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a7'', ''n'', now() - interval ''1 hour'')') = 'P0409'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000b1'', ''n'', now())') = 'P0002'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a7'', '' '', now())') = '22023'
  and (select status = 'pending' and payment_status = 'pending' and payment_token = 'tok-1' from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a7')
  and (select status = 'pending' and payment_status = 'paid' from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a8');
insert into sonuc select 'I2b iptal ret: 10 dakikadan taze siparis P0422; PAYMENT_ORDER_MISMATCH kayitli siparis P0422; web ortamindan yazilmis (sahte) kayit iptali ENGELLEMEZ (a6 daha once iptal edildi: P0422 durum nedeniyle, kayit nedeniyle degil)',
  public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a0'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000a0''))') = 'P0422'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000aa'', ''n'', (select updated_at from public.venthub_orders where id = ''d4460000-0000-0000-0000-0000000000aa''))') = 'P0422'
  and (select count(*) = 2 from public.venthub_orders where id in ('d4460000-0000-0000-0000-0000000000a0', 'd4460000-0000-0000-0000-0000000000aa') and status = 'pending' and payment_status = 'pending');
insert into sonuc select 'I3 reddedilen cagrilar denetim BIRAKMAZ: toplam 1 mark_processing + 2 mark_delivered + 2 cancel_unpaid',
  (select count(*) = 5 from public.admin_audit_log where table_name = 'venthub_orders');
reset role;

-- YETKİ
select public.zz_claims('c4460000-0000-0000-0000-0000000000a2', 'e4460000-0000-0000-0000-000000000001', 'user');
set local role authenticated;
insert into sonuc select 'Y1 musteri (user rolu) uc islevde 42501; dogrudan orders update RLS/bekci ile reddedilir (42501) ya da 0 satir',
  public.zz_do_hata('select public.siparis_hazirlaniyor(''d4460000-0000-0000-0000-0000000000a2'', ''n'', now())') = '42501'
  and public.zz_do_hata('select public.siparis_teslim_edildi(''d4460000-0000-0000-0000-0000000000a4'', ''n'', now())') = '42501'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a7'', ''n'', now())') = '42501'
  and public.zz_do_hata('update public.venthub_orders set status = ''cancelled'' where id = ''d4460000-0000-0000-0000-0000000000a7''') in ('42501', 'ok');
reset role;
insert into sonuc select 'Y1b musteri dogrudan yazimi siparisi DEGISTIRMEDI',
  (select status = 'pending' and payment_token = 'tok-1' from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000a7');
select public.zz_claims('c4460000-0000-0000-0000-0000000000b1', 'e4460000-0000-0000-0000-000000000002', 'admin');
set local role authenticated;
insert into sonuc select 'Y2 B yoneticisi A siparisine yazamaz (P0002) ve kendi kiracisinda iptal eder; A siparisi etkilenmez',
  public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a5'', ''n'', now())') = 'P0002'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(''d4460000-0000-0000-0000-0000000000a7'', ''n'', now())') = 'P0002';
insert into cikti select public.siparis_iptal_odenmemis('d4460000-0000-0000-0000-0000000000b1', 'B iptal', (select updated_at from public.venthub_orders where id = 'd4460000-0000-0000-0000-0000000000b1'));
insert into sonuc select 'Y3 B iptali yalniz B kiracisinda denetlendi',
  (select count(*) = 1 from public.admin_audit_log where table_name = 'venthub_orders' and tenant_id = 'e4460000-0000-0000-0000-000000000002' and action = 'cancel_unpaid');
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
insert into sonuc select 'Y4 anon uc islevi de cagiramaz (42501)',
  public.zz_do_hata('select public.siparis_hazirlaniyor(gen_random_uuid(), ''n'', now())') = '42501'
  and public.zz_do_hata('select public.siparis_teslim_edildi(gen_random_uuid(), ''n'', now())') = '42501'
  and public.zz_do_hata('select public.siparis_iptal_odenmemis(gen_random_uuid(), ''n'', now())') = '42501';
reset role;

insert into sonuc select 'P1 ACL: anon ve PUBLIC EXECUTE yok, authenticated var; SECURITY DEFINER + bos search_path',
  not has_function_privilege('anon', 'public.siparis_hazirlaniyor(uuid,text,timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.siparis_teslim_edildi(uuid,text,timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.siparis_iptal_odenmemis(uuid,text,timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'public.siparis_iptal_odenmemis(uuid,text,timestamptz)', 'execute')
  and (select count(*) = 3 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('siparis_hazirlaniyor', 'siparis_teslim_edildi', 'siparis_iptal_odenmemis')
         and p.prosecdef and p.proconfig @> array['search_path=""'])
  and not exists (select 1 from pg_proc p, aclexplode(p.proacl) a where p.pronamespace = 'public'::regnamespace
         and p.proname in ('siparis_hazirlaniyor', 'siparis_teslim_edildi', 'siparis_iptal_odenmemis') and a.grantee = 0);
insert into sonuc select 'P2 siparis tablosuna yeni tetik EKLENMEDI (alti mevcut tetik; cift denetim olmaz)',
  (select count(*) = 6 from pg_trigger t where t.tgrelid = 'public.venthub_orders'::regclass and not t.tgisinternal);

select ad, case when ok then 'PASS' else 'FAIL' end as sonuc from sonuc order by ad;
do $$ begin
  if exists (select 1 from sonuc where not ok) then raise exception 'SINAMA KIRMIZI: % basarisiz', (select string_agg(ad, ' | ') from sonuc where not ok); end if;
end $$;
rollback;
