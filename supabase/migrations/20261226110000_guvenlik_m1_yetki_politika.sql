-- ALT-464 M1 + M4(products): satınalma tablolarında gereksiz okuma/yazma yetkileri daraltılır, tenants okuması kolonla sınırlanır,
-- products yazma politikalarına kiracı koşulu eklenir. Veri değişikliği yok; yalnız yetki ve politika.
-- KAYNAK/CETVEL: docs/standards/rls-yetki-karari-standard.md, db-grant-hygiene-standard.md, migration-safety-standard.md, auth-account-standard.md (A10); CLAUDE.md kural 12-13.
-- ÖLÇÜM (26 Aralık 2026, canlı yalnız SELECT): tek kiracı; products 442 satırın hepsi varsayılan kiracıda; irsaliye 0; ürün ile PO kiracısı çapraz satır 0;
--   anon suppliers/purchase_orders/purchase_order_items/goods_receipts SELECT var; authenticated goods_receipts INSERT ve purchase_order_items UPDATE/DELETE var;
--   anon ve authenticated tenants tablo SELECT var; products politikalarında kiracı koşulu yok.
-- ÇAĞIRAN ENVANTERİ: purchasing.service (PO insert/gömülü select/silme; items yalnız insert; irsaliye yazımı process_goods_receipt DEFINER), tenantServer.ts
--   (tenants okuması: id, name, subdomain, custom_domain, is_active, features, styles = aşağıdaki kolon grant'i), edge işlevleri service_role.
-- KULLANICI ETKİSİ: yok (tek kiracı); ikinci kiracıdan önce kapanmış olması şart.
-- GERİ ALMA: scripts/db/geri-alma/20261226110000_guvenlik_m1_yetki_politika.geri-al.sql (grant'ler ve eski politika tanımları).
set lock_timeout = '5s';
set statement_timeout = '60s';

-- 1) satınalma tablolarında anon SELECT (RLS satır vermiyordu; savunma derinliği)
revoke select on table public.suppliers, public.purchase_orders, public.purchase_order_items, public.goods_receipts from anon;

-- 2) irsaliye yazımı yalnız process_goods_receipt (SECURITY DEFINER) ve service_role ile
drop policy if exists goods_receipts_admin_insert on public.goods_receipts;
revoke insert, update, delete on table public.goods_receipts from authenticated;

-- 3) purchase_order_items: istemci yalnız ekler ve okur; qty_received işlevle güncellenir, silme PO cascade ile sürer
revoke update, delete on table public.purchase_order_items from authenticated;

-- 4) tenants: istemci rolleri yalnız ihtiyaç duyulan kolonları okur (config, theme_config, abonelik_plani, created_at kapanır)
revoke select on table public.tenants from anon, authenticated;
grant select (id, name, subdomain, custom_domain, is_active, features, styles) on table public.tenants to anon, authenticated;

-- 5) products: yazma politikalarına kiracı koşulu (select sarmalı: INV-RLS-SARMA-1)
drop policy if exists prod_admin_insert_opt on public.products;
create policy prod_admin_insert_opt on public.products for insert to authenticated
  with check (
    tenant_id = (select public.jwt_tenant_id())
    and exists (select 1 from public.user_profiles up
      where up.id = (select auth.uid()) and up.role::text = any (array['admin', 'super_admin', 'moderator']))
  );

drop policy if exists prod_admin_update_opt on public.products;
create policy prod_admin_update_opt on public.products for update to authenticated
  using (
    tenant_id = (select public.jwt_tenant_id())
    and exists (select 1 from public.user_profiles up
      where up.id = (select auth.uid()) and up.role::text = any (array['admin', 'super_admin', 'moderator']))
  )
  with check (
    tenant_id = (select public.jwt_tenant_id())
    and exists (select 1 from public.user_profiles up
      where up.id = (select auth.uid()) and up.role::text = any (array['admin', 'super_admin', 'moderator']))
  );

drop policy if exists prod_admin_delete_opt on public.products;
create policy prod_admin_delete_opt on public.products for delete to authenticated
  using (
    tenant_id = (select public.jwt_tenant_id())
    and exists (select 1 from public.user_profiles up
      where up.id = (select auth.uid()) and up.role::text = any (array['admin', 'super_admin', 'moderator']))
  );

-- öz-kontrol: beklenen yetki ve politika durumu yoksa migration geri sarılır
do $kontrol$
begin
  if has_table_privilege('anon', 'public.suppliers', 'SELECT')
     or has_table_privilege('anon', 'public.purchase_orders', 'SELECT')
     or has_table_privilege('anon', 'public.purchase_order_items', 'SELECT')
     or has_table_privilege('anon', 'public.goods_receipts', 'SELECT') then
    raise exception 'M1: anon satınalma SELECT hâlâ açık';
  end if;
  if has_table_privilege('authenticated', 'public.goods_receipts', 'INSERT')
     or has_table_privilege('authenticated', 'public.goods_receipts', 'UPDATE')
     or has_table_privilege('authenticated', 'public.goods_receipts', 'DELETE') then
    raise exception 'M1: authenticated goods_receipts yazma hâlâ açık';
  end if;
  if has_table_privilege('authenticated', 'public.purchase_order_items', 'UPDATE')
     or has_table_privilege('authenticated', 'public.purchase_order_items', 'DELETE') then
    raise exception 'M1: authenticated purchase_order_items update/delete hâlâ açık';
  end if;
  if has_table_privilege('anon', 'public.tenants', 'SELECT') or has_table_privilege('authenticated', 'public.tenants', 'SELECT') then
    raise exception 'M1: tenants tablo SELECT hâlâ açık';
  end if;
  if not (has_column_privilege('anon', 'public.tenants', 'id', 'SELECT') and has_column_privilege('authenticated', 'public.tenants', 'is_active', 'SELECT')) then
    raise exception 'M1: tenants kolon grant''i eksik';
  end if;
  if has_column_privilege('anon', 'public.tenants', 'config', 'SELECT') or has_column_privilege('authenticated', 'public.tenants', 'abonelik_plani', 'SELECT') then
    raise exception 'M1: tenants kapalı kolon açık';
  end if;
  if (select count(*) from pg_policy where polrelid = 'public.products'::regclass and polname in ('prod_admin_insert_opt', 'prod_admin_update_opt', 'prod_admin_delete_opt')) <> 3 then
    raise exception 'M1: products yazma politikaları eksik';
  end if;
  if exists (select 1 from pg_policy where polrelid = 'public.goods_receipts'::regclass and polname = 'goods_receipts_admin_insert') then
    raise exception 'M1: goods_receipts_admin_insert düşmedi';
  end if;
end
$kontrol$;
