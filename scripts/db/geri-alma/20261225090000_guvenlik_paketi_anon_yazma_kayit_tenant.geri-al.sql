-- Geri alma: 20261225090000_guvenlik_paketi_anon_yazma_kayit_tenant.sql
-- Elle koşulur (CI uygulamaz). Güvenlik gevşetir: yalnız Recep onayıyla ve gerekçeyle.
-- Varsayılan ayrıcalık da eski hâline döner (anon yeni tabloya yeniden arwd alır).
set lock_timeout = '5s';
set statement_timeout = '60s';

-- 1) anon yazma grant'lerini eski hâline döndür
grant insert, update, delete on table
  public.admin_audit_log, public.cart_items, public.categories, public.coupons, public.error_groups,
  public.goods_receipts, public.inventory_settings, public.order_invoices, public.order_notes,
  public.pricing_policy, public.pricing_rule, public.product_families, public.product_images,
  public.product_prices, public.products, public.project_items, public.purchase_order_items,
  public.purchase_orders, public.shopping_carts, public.site_settings, public.suppliers,
  public.user_addresses, public.user_invoice_profiles, public.user_profiles, public.user_projects
to anon;

alter default privileges for role postgres in schema public grant insert, update, delete on tables to anon;

-- 1b) coupons anon okuma politikası geri (24 Aralık canlı tanımı)
create policy coupons_select_anon on public.coupons for select to anon
  using ((tenant_id = (select public.jwt_tenant_id())) and (is_active = true) and ((valid_until is null) or (valid_until > now())));

-- 2) kayıt tetiği işlevini 24 Aralık canlı gövdesine döndür (istemci tenant_id'sine güvenir)
create or replace function public.handle_new_user_metadata()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_catalog'
as $$
declare
  tenant_id_raw text;
  resolved_tenant_id uuid;
  role_val text;
begin
  tenant_id_raw := new.raw_user_meta_data ->> 'tenant_id';
  begin
    if tenant_id_raw is not null then
      select id into resolved_tenant_id from public.tenants where id = tenant_id_raw::uuid and is_active = true;
    end if;
  exception when others then
    resolved_tenant_id := null;
  end;
  if resolved_tenant_id is null then
    resolved_tenant_id := 'd3b07384-d113-495f-a558-8c38634e0000'::uuid;
  end if;
  role_val := coalesce(new.raw_user_meta_data ->> 'role', 'user');
  if not (coalesce(auth.role(), '') = 'service_role' or public.is_admin_user()) then
    role_val := 'user';
  end if;
  new.raw_app_meta_data := jsonb_set(coalesce(new.raw_app_meta_data, '{}'::jsonb), '{tenant_id}', to_jsonb(resolved_tenant_id::text));
  new.raw_app_meta_data := jsonb_set(new.raw_app_meta_data, '{user_role}', to_jsonb(role_val));
  new.raw_user_meta_data := jsonb_set(coalesce(new.raw_user_meta_data, '{}'::jsonb), '{tenant_id}', to_jsonb(resolved_tenant_id::text));
  new.raw_user_meta_data := jsonb_set(new.raw_user_meta_data, '{role}', to_jsonb(role_val));
  return new;
end;
$$;
