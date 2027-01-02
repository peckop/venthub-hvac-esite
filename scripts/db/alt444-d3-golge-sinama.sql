-- ALT-444 D3 · iade_gecis gölge sınaması. YALNIZ gölge veritabanında koşar.
-- KOŞUM: gölge + 20261225160000_panel_iade_gecis.sql uygulanmış; psql -v ON_ERROR_STOP=1 -d <golge-db> -f scripts/db/alt444-d3-golge-sinama.sql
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
  ('e4470000-0000-0000-0000-000000000001', 'sinama-a'), ('e4470000-0000-0000-0000-000000000002', 'sinama-b') on conflict do nothing;
insert into auth.users (id) values ('c4470000-0000-0000-0000-0000000000a1'), ('c4470000-0000-0000-0000-0000000000a2'), ('c4470000-0000-0000-0000-0000000000b1') on conflict do nothing;
set local session_replication_role = replica;
insert into public.user_profiles (id, tenant_id, role) values
  ('c4470000-0000-0000-0000-0000000000a1', 'e4470000-0000-0000-0000-000000000001', 'admin'),
  ('c4470000-0000-0000-0000-0000000000a2', 'e4470000-0000-0000-0000-000000000001', 'user'),
  ('c4470000-0000-0000-0000-0000000000b1', 'e4470000-0000-0000-0000-000000000002', 'admin') on conflict (id) do update set tenant_id = excluded.tenant_id, role = excluded.role;
set local session_replication_role = origin;

-- Sentetik siparis (NOT NULL adres kolonlari icin islem-ici gecici default; rollback ile gider)
alter table public.venthub_orders alter column shipping_address set default '{}'::jsonb, alter column billing_address set default '{}'::jsonb;
insert into public.venthub_orders (id, order_number, user_id, status, total_amount, payment_status, tenant_id, currency) values
  ('d4470000-0000-0000-0000-0000000000a1', 'SIN-R-A', 'c4470000-0000-0000-0000-0000000000a2', 'delivered', 100, 'paid', 'e4470000-0000-0000-0000-000000000001', 'TRY'),
  ('d4470000-0000-0000-0000-0000000000b1', 'SIN-R-B', 'c4470000-0000-0000-0000-0000000000b1', 'delivered', 100, 'paid', 'e4470000-0000-0000-0000-000000000002', 'TRY');
-- Iadeler: r1 requested, r2 requested, r3 requested, r4 approved, r5 in_transit, r6 received, r7 refunded, r8 cancelled, r9 rejected, rb B kiracisi requested
insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id, completed_at) values
  ('a4470000-0000-0000-0000-000000000001', 'c4470000-0000-0000-0000-0000000000a2', 'd4470000-0000-0000-0000-0000000000a1', 'requested', 'sinama', 'e4470000-0000-0000-0000-000000000001', null),
  ('a4470000-0000-0000-0000-000000000002', 'c4470000-0000-0000-0000-0000000000a2', 'd4470000-0000-0000-0000-0000000000a1', 'requested', 'sinama', 'e4470000-0000-0000-0000-000000000001', null),
  ('a4470000-0000-0000-0000-000000000003', 'c4470000-0000-0000-0000-0000000000a2', 'd4470000-0000-0000-0000-0000000000a1', 'requested', 'sinama', 'e4470000-0000-0000-0000-000000000001', null),
  ('a4470000-0000-0000-0000-000000000004', 'c4470000-0000-0000-0000-0000000000a2', 'd4470000-0000-0000-0000-0000000000a1', 'approved', 'sinama', 'e4470000-0000-0000-0000-000000000001', null),
  ('a4470000-0000-0000-0000-000000000005', 'c4470000-0000-0000-0000-0000000000a2', 'd4470000-0000-0000-0000-0000000000a1', 'in_transit', 'sinama', 'e4470000-0000-0000-0000-000000000001', null),
  ('a4470000-0000-0000-0000-000000000006', 'c4470000-0000-0000-0000-0000000000a2', 'd4470000-0000-0000-0000-0000000000a1', 'received', 'sinama', 'e4470000-0000-0000-0000-000000000001', null),
  ('a4470000-0000-0000-0000-000000000007', 'c4470000-0000-0000-0000-0000000000a2', 'd4470000-0000-0000-0000-0000000000a1', 'refunded', 'sinama', 'e4470000-0000-0000-0000-000000000001', now()),
  ('a4470000-0000-0000-0000-000000000008', 'c4470000-0000-0000-0000-0000000000a2', 'd4470000-0000-0000-0000-0000000000a1', 'cancelled', 'sinama', 'e4470000-0000-0000-0000-000000000001', null),
  ('a4470000-0000-0000-0000-000000000009', 'c4470000-0000-0000-0000-0000000000a2', 'd4470000-0000-0000-0000-0000000000a1', 'rejected', 'sinama', 'e4470000-0000-0000-0000-000000000001', null),
  ('a4470000-0000-0000-0000-0000000000b1', 'c4470000-0000-0000-0000-0000000000b1', 'd4470000-0000-0000-0000-0000000000b1', 'requested', 'sinama', 'e4470000-0000-0000-0000-000000000002', null);
grant select on public.venthub_returns to authenticated; -- test yardimi (rollback ile gider)
-- Tam matris: 7 durum x 7 hedef = 49 iade (id, kaynak, hedef); sonuc N3'te.
create temp table matris(id uuid primary key default gen_random_uuid(), s text, h text, u timestamptz);
grant all on matris to public;
insert into matris (s, h) select a, b from unnest(array['requested','approved','rejected','in_transit','received','refunded','cancelled']) a cross join unnest(array['requested','approved','rejected','in_transit','received','refunded','cancelled']) b;
insert into public.venthub_returns (id, user_id, order_id, status, reason, tenant_id) select m.id, 'c4470000-0000-0000-0000-0000000000a2', 'd4470000-0000-0000-0000-0000000000a1', m.s, 'matris', 'e4470000-0000-0000-0000-000000000001' from matris m;
update matris m set u = (select r.updated_at from public.venthub_returns r where r.id = m.id);

select public.zz_claims('c4470000-0000-0000-0000-0000000000a1', 'e4470000-0000-0000-0000-000000000001', 'admin');
set local role authenticated;

-- TAM ILERI ZINCIR: r1 requested -> approved -> in_transit -> received
insert into cikti select public.iade_gecis('a4470000-0000-0000-0000-000000000001', 'approved', 'Uygun', (select updated_at from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000001'));
insert into cikti select public.iade_gecis('a4470000-0000-0000-0000-000000000001', 'in_transit', 'Kargoya verildi', (select updated_at from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000001'));
insert into cikti select public.iade_gecis('a4470000-0000-0000-0000-000000000001', 'received', 'Depoya ulasti', (select updated_at from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000001'));
insert into sonuc select 'Z1 ileri zincir requested->approved->in_transit->received: status received, approved_at ve processed_at dolu, completed_at BOS (dokunulmadi)',
  (select status = 'received' and approved_at is not null and processed_at is not null and completed_at is null from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000001');
insert into sonuc select 'Z2 denetim: uc gecis = uc status_change satiri; ilk satirda before requested after approved + approved_at dolu, neden yazili; son satirda processed_at dolu',
  (select count(*) = 3 from public.admin_audit_log a where a.table_name = 'venthub_returns' and a.action = 'status_change' and a.row_pk = 'a4470000-0000-0000-0000-000000000001' and a.actor = 'c4470000-0000-0000-0000-0000000000a1')
  and (select count(*) = 1 from public.admin_audit_log a where a.row_pk = 'a4470000-0000-0000-0000-000000000001' and a.before ->> 'status' = 'requested' and a.after ->> 'status' = 'approved' and a.after ->> 'approved_at' is not null and a.comment = 'Uygun')
  and (select count(*) = 1 from public.admin_audit_log a where a.row_pk = 'a4470000-0000-0000-0000-000000000001' and a.after ->> 'status' = 'received' and a.after ->> 'processed_at' is not null);

-- DIGER IZINLI GECISLER
insert into cikti select public.iade_gecis('a4470000-0000-0000-0000-000000000002', 'rejected', 'Kosul disi', (select updated_at from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000002'));
insert into cikti select public.iade_gecis('a4470000-0000-0000-0000-000000000003', 'cancelled', 'Musteri vazgecti', (select updated_at from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000003'));
insert into cikti select public.iade_gecis('a4470000-0000-0000-0000-000000000004', 'cancelled', 'Kargo gelmedi', (select updated_at from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000004'));
insert into cikti select public.iade_gecis('a4470000-0000-0000-0000-000000000005', 'cancelled', 'Kayboldu', (select updated_at from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000005'));
insert into sonuc select 'Z3 requested->rejected, requested->cancelled, approved->cancelled, in_transit->cancelled izinli; approved_at/processed_at degismez',
  (select count(*) = 4 from public.venthub_returns where id in ('a4470000-0000-0000-0000-000000000002', 'a4470000-0000-0000-0000-000000000003', 'a4470000-0000-0000-0000-000000000004', 'a4470000-0000-0000-0000-000000000005') and status in ('rejected', 'cancelled'))
  and (select processed_at is null and approved_at is null from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000002');

-- YASAK GECISLER (hepsi P0422): geri, atlama, son durumdan cikis, received->refunded, ayni durum
insert into sonuc select 'N1 yasak gecisler P0422: requested->in_transit/received/refunded (atlama), approved->requested/received/rejected, in_transit->approved (geri), received->refunded (PARA KARARI panelden yok)',
  public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000001'', ''refunded'', ''n'', (select updated_at from public.venthub_returns where id = ''a4470000-0000-0000-0000-000000000001''))') = 'P0422'
  and public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000006'', ''refunded'', ''n'', (select updated_at from public.venthub_returns where id = ''a4470000-0000-0000-0000-000000000006''))') = 'P0422'
  and public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000006'', ''approved'', ''n'', (select updated_at from public.venthub_returns where id = ''a4470000-0000-0000-0000-000000000006''))') = 'P0422'
  and (select status = 'received' from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000006');
insert into sonuc select 'N2 son durumlardan cikis yok: refunded/cancelled/rejected -> herhangi P0422; ayni durum (received->received) P0422',
  public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000007'', ''approved'', ''n'', (select updated_at from public.venthub_returns where id = ''a4470000-0000-0000-0000-000000000007''))') = 'P0422'
  and public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000008'', ''approved'', ''n'', (select updated_at from public.venthub_returns where id = ''a4470000-0000-0000-0000-000000000008''))') = 'P0422'
  and public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000009'', ''approved'', ''n'', (select updated_at from public.venthub_returns where id = ''a4470000-0000-0000-0000-000000000009''))') = 'P0422'
  and public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000006'', ''received'', ''n'', (select updated_at from public.venthub_returns where id = ''a4470000-0000-0000-0000-000000000006''))') = 'P0422'
  and (select status = 'refunded' and completed_at is not null from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000007');
create temp table matris_sonuc as select m.s, m.h, public.zz_do_hata(format('select public.iade_gecis(%L, %L, ''n'', %L)', m.id, m.h, m.u)) as r from matris m;
insert into sonuc select 'N3 49 cift tam matris: yalniz 7 izinli cift ok, kalan 42 cift P0422 (ayni durum dahil)',
  (select count(*) = 7 from matris_sonuc where r = 'ok')
  and (select count(*) = 42 from matris_sonuc where r = 'P0422')
  and not exists (select 1 from matris_sonuc x where x.r = 'ok' and (x.s, x.h) not in (('requested','approved'),('requested','rejected'),('requested','cancelled'),('approved','in_transit'),('approved','cancelled'),('in_transit','received'),('in_transit','cancelled')));

-- GIRDI / KILIT / KIRACI
insert into sonuc select 'G1 girdi: bilinmeyen hedef 22023, bos neden 22023, null hedef 22023, null beklenen 22023; kayit yok P0002; eski kilit P0409; B kiracisi iadesi P0002',
  public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000004'', ''bogus'', ''n'', now())') = '22023'
  and public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000004'', ''in_transit'', '' '', now())') = '22023'
  and public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000004'', null, ''n'', now())') = '22023'
  and public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000004'', ''in_transit'', ''n'', null)') = '22023'
  and public.zz_do_hata('select public.iade_gecis(gen_random_uuid(), ''approved'', ''n'', now())') = 'P0002'
  and public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-0000000000b1'', ''approved'', ''n'', now())') = 'P0002';
insert into sonuc select 'G2 eski kilit P0409 (r1 haric tutuldu: requested bir iade ile)',
  public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000009'', ''approved'', ''n'', now() - interval ''1 hour'')') = 'P0409';
insert into sonuc select 'G3 reddedilen cagrilar denetim BIRAKMAZ: toplam 3 (zincir) + 4 (diger izinli) + 7 (matris izinli) = 14 status_change satiri',
  (select count(*) = 14 from public.admin_audit_log where table_name = 'venthub_returns');
reset role;

-- YETKI
select public.zz_claims('c4470000-0000-0000-0000-0000000000a2', 'e4470000-0000-0000-0000-000000000001', 'user');
set local role authenticated;
insert into sonuc select 'Y1 musteri (user rolu) 42501; dogrudan iade guncelleme 42501 (bekci) ya da 0 satir',
  public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000006'', ''approved'', ''n'', now())') = '42501'
  and public.zz_do_hata('update public.venthub_returns set status = ''refunded'' where id = ''a4470000-0000-0000-0000-000000000006''') in ('42501', 'ok');
reset role;
insert into sonuc select 'Y1b musteri dogrudan yazimi iadeyi DEGISTIRMEDI',
  (select status = 'received' from public.venthub_returns where id = 'a4470000-0000-0000-0000-000000000006');
select public.zz_claims('c4470000-0000-0000-0000-0000000000b1', 'e4470000-0000-0000-0000-000000000002', 'admin');
set local role authenticated;
insert into sonuc select 'Y2 B yoneticisi A iadesine yazamaz (P0002)',
  public.zz_do_hata('select public.iade_gecis(''a4470000-0000-0000-0000-000000000004'', ''in_transit'', ''n'', now())') = 'P0002';
insert into cikti select public.iade_gecis('a4470000-0000-0000-0000-0000000000b1', 'approved', 'B onay', (select updated_at from public.venthub_returns where id = 'a4470000-0000-0000-0000-0000000000b1'));
insert into sonuc select 'Y3 B kendi iadesinde calisir; denetim B kiracisinda',
  (select count(*) = 1 from public.admin_audit_log where table_name = 'venthub_returns' and tenant_id = 'e4470000-0000-0000-0000-000000000002');
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
insert into sonuc select 'Y4 anon cagiramaz (42501)', public.zz_do_hata('select public.iade_gecis(gen_random_uuid(), ''approved'', ''n'', now())') = '42501';
reset role;

insert into sonuc select 'P1 ACL: anon ve PUBLIC EXECUTE yok, authenticated var; SECURITY DEFINER + bos search_path',
  not has_function_privilege('anon', 'public.iade_gecis(uuid,text,text,timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'public.iade_gecis(uuid,text,text,timestamptz)', 'execute')
  and (select count(*) = 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'iade_gecis' and p.prosecdef and p.proconfig @> array['search_path=""'])
  and not exists (select 1 from pg_proc p, aclexplode(p.proacl) a where p.pronamespace = 'public'::regnamespace and p.proname = 'iade_gecis' and a.grantee = 0);
insert into sonuc select 'P2 iade tablosuna yeni tetik EKLENMEDI (iki mevcut tetik)',
  (select count(*) = 2 from pg_trigger t where t.tgrelid = 'public.venthub_returns'::regclass and not t.tgisinternal);

select ad, case when ok then 'PASS' else 'FAIL' end as sonuc from sonuc order by ad;
do $$ begin
  if exists (select 1 from sonuc where not ok) then raise exception 'SINAMA KIRMIZI: % basarisiz', (select string_agg(ad, ' | ') from sonuc where not ok); end if;
end $$;
rollback;
