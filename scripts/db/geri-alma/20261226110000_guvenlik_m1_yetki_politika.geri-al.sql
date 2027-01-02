-- ALT-464 M1 + M4(products) geri alma: yetkiler ve politikalar 25 Aralık 2026 şema tabanındaki (koşum 2026-12-27 tabanı) hâle döner. Veri değişikliği yok.
-- Eski tanımlar: taban satırları 18493-18495 (goods_receipts), 18999-19017 (products), 22159-22160, 23799-23800, 23805-23807, 23906-23908, 23926-23927.
set lock_timeout = '5s';
begin;

grant select on table public.suppliers, public.purchase_orders, public.purchase_order_items, public.goods_receipts to anon;
grant insert, update, delete on table public.goods_receipts to authenticated;
grant update, delete on table public.purchase_order_items to authenticated;

-- önce tablo düzeyi REVOKE kolon grant'lerini de siler; sonra tablo grant'i taban hâline döner (kolon grant kalıntısı kalmaz)
revoke select on table public.tenants from anon, authenticated;
grant select on table public.tenants to anon, authenticated;

drop policy if exists goods_receipts_admin_insert on public.goods_receipts;
create policy goods_receipts_admin_insert on public.goods_receipts for insert to authenticated
  with check (
    tenant_id = (select public.jwt_tenant_id())
    and exists (select 1 from public.user_profiles up
      where up.id = (select auth.uid()) and up.role::text = any (array['super_admin', 'admin', 'moderator']))
  );

drop policy if exists prod_admin_insert_opt on public.products;
create policy prod_admin_insert_opt on public.products for insert to authenticated
  with check (exists (select 1 from public.user_profiles
    where user_profiles.id = (select auth.uid()) and user_profiles.role::text = any (array['admin', 'super_admin', 'moderator'])));

drop policy if exists prod_admin_update_opt on public.products;
create policy prod_admin_update_opt on public.products for update to authenticated
  using (exists (select 1 from public.user_profiles
    where user_profiles.id = (select auth.uid()) and user_profiles.role::text = any (array['admin', 'super_admin', 'moderator'])))
  with check (exists (select 1 from public.user_profiles
    where user_profiles.id = (select auth.uid()) and user_profiles.role::text = any (array['admin', 'super_admin', 'moderator'])));

drop policy if exists prod_admin_delete_opt on public.products;
create policy prod_admin_delete_opt on public.products for delete to authenticated
  using (exists (select 1 from public.user_profiles
    where user_profiles.id = (select auth.uid()) and user_profiles.role::text = any (array['admin', 'super_admin', 'moderator'])));

commit;
