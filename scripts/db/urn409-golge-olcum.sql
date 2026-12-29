-- URN-409 işlem günlüğü ölçümü: "N satır yazımı N günlük kaydı bırakıyor mu, hepsi aynı kiracıda mı".
-- Ortam: prod şema tabanı (supabase/baselines/2026-12-27_public_schema.sql) boş PG17 kümesine yüklenmiş + 20261229120500 migration'ı uygulanmış
-- (gerçek tetikler: denetim_izi_katalog_aile, katalog_dogrulama_tetik, tazeleme kuyruğu). auth.uid()/role() JWT claim saplamasıdır. Depo kökünden:
--   psql -h 127.0.0.1 -p <port> -U postgres -d <taban-kumesi> -v ON_ERROR_STOP=1 -f scripts/db/urn409-golge-olcum.sql
-- Beklenen çıktı en altta.
\set ON_ERROR_STOP on
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);  -- tohum: ayrıcalıklı rol ataması oturum ister
insert into public.tenants (id, name) values ('00000000-0000-0000-0000-0000000000a1', 'olcum-A'), ('00000000-0000-0000-0000-0000000000a2', 'olcum-B') on conflict do nothing;
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000e1') on conflict do nothing;
insert into public.user_profiles (id, role, tenant_id) values ('00000000-0000-0000-0000-0000000000e1', 'admin', '00000000-0000-0000-0000-0000000000a1') on conflict (id) do update set role = 'admin', tenant_id = excluded.tenant_id;
select set_config('katalog.cagiran', 'katalog_betigi', true);  -- tohum yazımı (ölçüm dışı); etiket yalnız bu işlemde
insert into public.katalog_marka (id, tenant_id, kod, ad, slug) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'olcum', 'Olcum', 'olcum');
insert into public.katalog_kategori (id, tenant_id, kademe, kod, ad_tr, slug_tr, slug_en) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 1, 'olcum-grup', 'Olcum Grup', 'olcum-grup', 'olcum-group');
select set_config('katalog.cagiran', '', true);
-- Ölçüm: küme boş taban olduğu için katalog_aile ve katalog_model günlük satırlarının tamamı bu betikten gelir (admin_audit_log.at işlem başlangıcıdır, ayırt etmez).

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","app_metadata":{"tenant_id":"00000000-0000-0000-0000-0000000000a1"}}', true);

\echo '== N=3 seri yazımı (katalog_seri_ekle)'
select (public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1', 'Olcum Seri ' || n))->>'islem' as islem from generate_series(1, 3) n;
\echo '== ikinci çağrı: yazım yok (islem=var)'
select (public.katalog_seri_ekle('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000c1', 'olcum seri 1'))->>'islem' as islem;
\echo '== N=2 model ekle (teslim_gun dahil) + 1 güncelle'
select (public.katalog_urun_ekle('00000000-0000-0000-0000-0000000000a1', jsonb_build_object(
  'aile_id', (select id from public.katalog_aile where kod = 'olcum-seri-1'), 'sku', 'OLC-' || n, 'model_kodu', 'OLC' || n, 'ad_tr', 'Olcum Model ' || n,
  'slug_tr', 'olcum-model-' || n, 'teknik', '{}'::jsonb, 'teslim_gun', 5 * n)))->>'islem' as islem from generate_series(1, 2) n;
select (public.katalog_urun_guncelle('00000000-0000-0000-0000-0000000000a1', (select id from public.katalog_model where sku = 'OLC-1'), '{"teslim_gun": 9}'::jsonb,
  (select updated_at::text from public.katalog_model where sku = 'OLC-1')))->>'islem' as islem;

\echo '== liste RPC (gerçek zincir): satır sayısı ve teslim_gun alanı; sıra ad / ad_en / seri çalışıyor'
select (r->>'toplam')::int as toplam, r->'satirlar'->0->>'teslim_gun' as ilk_teslim from (select public.katalog_panel_model_liste('00000000-0000-0000-0000-0000000000a1', p_sirala => 'ad') r) s;
select jsonb_array_length(public.katalog_panel_model_liste('00000000-0000-0000-0000-0000000000a1', p_sirala => 'ad_en')->'satirlar') as ad_en_satir,
       jsonb_array_length(public.katalog_panel_model_liste('00000000-0000-0000-0000-0000000000a1', p_sirala => 'seri', p_yon => 'desc')->'satirlar') as seri_satir;

reset role;
\echo '== SONUÇ: günlük satırları tablo/işlem/kiracı/kaynak'
select l.table_name, l.action, l.tenant_id, l.cagiran_kaynak, count(*) as satir, count(l.actor) as actor_dolu
  from public.admin_audit_log l where l.table_name in ('katalog_aile', 'katalog_model') group by 1, 2, 3, 4 order by 1, 2;
\echo '== SONUÇ: başka kiracıya (B) sızan günlük satırı sayısı (0 beklenir)'
select count(*) as baska_kiraci from public.admin_audit_log l
 where l.tenant_id is distinct from '00000000-0000-0000-0000-0000000000a1'::uuid and l.table_name in ('katalog_aile', 'katalog_model');
\echo '== SONUÇ: teslim_gun değerleri (OLC-1=9, OLC-2=10)'
select sku, teslim_gun from public.katalog_model where sku like 'OLC-%' order by sku;
rollback;  -- hiçbir ölçüm verisi kalmaz
-- Beklenen: katalog_aile INSERT 3 satır (3 yazım = 3 kayıt, kiracı A, kaynak panel, actor dolu); katalog_model INSERT 2 + UPDATE 1; ikinci çağrı kayıt bırakmaz; baska_kiraci 0.
