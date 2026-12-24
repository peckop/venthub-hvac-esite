-- ALT-437: geçiş öncesi güvenlik paketi, migration kısmı (STS-68 kalanı + ALT-373 + politika sadeleştirme).
-- KAYNAK/CETVEL: docs/standards/rls-yetki-karari-standard.md, migration-safety-standard.md.
-- Geri alma: scripts/db/geri-alma/20261224235000_guvenlik_paketi_anon_yazma_kayit_tenant.geri-al.sql
--
-- ⚠ MIGRATION İÇERİR: bu dosya prod'a otomatik uygulanır. Yalnız Recep onayıyla birleştirilir.
--
-- 1) STS-68 kalanı. Canlıda (24 Aralık, yalnız SELECT ölçümü) anon rolünde INSERT/UPDATE/DELETE grant'i
--    olan 25 tablo var; hepsinde RLS açık, koşulsuz anon yazma politikası yok. Koruma tek katmanda
--    (politika). Bu migration ikinci katmanı kapatır: anon'dan yazma grant'leri kalkar.
--    Kodda oturumsuz (anon) yazan akış bulunmadı: tarayıcı yazıcıları oturum ister, Edge işlevleri
--    service role ile çalışır. authenticated ve service_role grant'lerine DOKUNULMAZ.
-- 2) ALT-373. handle_new_user_metadata() kayıtta tenant'ı istemcinin gönderdiği user_metadata.tenant_id
--    alanından alıyordu: kayıt olan herkes kendi tenant'ını seçebilirdi. Artık o alan yalnız service_role
--    ya da yönetici çağrısında dikkate alınır (rol alanıyla aynı kural); aksi hâlde varsayılan tenant.
--    Yalnız INSERT tetikler (BEFORE INSERT / AFTER INSERT): var olan üyelerin kaydı DEĞİŞMEZ.
--    Çok kiracılı genel kayıt gerektiğinde tenant sunucuda (service role ile) belirlenip gönderilir.
-- 3) project_items ve user_projects politikalarında auth.uid() yüzlerce kez iç içe (select ...) sarılmıştı
--    (tekrarlanan initplan düzeltmesi). Anlam aynı kalır, tek sarmaya indirilir.
set lock_timeout = '5s';
set statement_timeout = '60s';

-- 1) anon yazma grant'leri
revoke insert, update, delete on table
  public.admin_audit_log,
  public.cart_items,
  public.categories,
  public.coupons,
  public.error_groups,
  public.goods_receipts,
  public.inventory_settings,
  public.order_invoices,
  public.order_notes,
  public.pricing_policy,
  public.pricing_rule,
  public.product_families,
  public.product_images,
  public.product_prices,
  public.products,
  public.project_items,
  public.purchase_order_items,
  public.purchase_orders,
  public.shopping_carts,
  public.site_settings,
  public.suppliers,
  public.user_addresses,
  public.user_invoice_profiles,
  public.user_profiles,
  public.user_projects
from anon;

-- 2) kayıtta tenant sabit kaynaktan
create or replace function public.handle_new_user_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  tenant_id_raw text;
  resolved_tenant_id uuid;
  role_val text;
  ayricalikli boolean;
begin
  ayricalikli := coalesce(auth.role(), '') = 'service_role' or public.is_admin_user();

  -- İstemcinin gönderdiği tenant_id yalnız ayrıcalıklı çağrıda dikkate alınır.
  if ayricalikli then
    tenant_id_raw := new.raw_user_meta_data ->> 'tenant_id';
    begin
      if tenant_id_raw is not null then
        select id into resolved_tenant_id
        from public.tenants
        where id = tenant_id_raw::uuid and is_active = true;
      end if;
    exception when others then
      resolved_tenant_id := null;
    end;
  end if;

  -- Bulunamadı ya da ayrıcalıksız: varsayılan tenant.
  if resolved_tenant_id is null then
    resolved_tenant_id := 'd3b07384-d113-495f-a558-8c38634e0000'::uuid;
  end if;

  role_val := coalesce(new.raw_user_meta_data ->> 'role', 'user');
  if not ayricalikli then
    role_val := 'user';
  end if;

  new.raw_app_meta_data := jsonb_set(
    coalesce(new.raw_app_meta_data, '{}'::jsonb),
    '{tenant_id}',
    to_jsonb(resolved_tenant_id::text)
  );
  new.raw_app_meta_data := jsonb_set(new.raw_app_meta_data, '{user_role}', to_jsonb(role_val));

  new.raw_user_meta_data := jsonb_set(
    coalesce(new.raw_user_meta_data, '{}'::jsonb),
    '{tenant_id}',
    to_jsonb(resolved_tenant_id::text)
  );
  new.raw_user_meta_data := jsonb_set(new.raw_user_meta_data, '{role}', to_jsonb(role_val));

  return new;
end;
$$;

-- Tetik işlevi: yalnız tetik çağırır; istemci rolleri çağıramaz.
revoke all on function public.handle_new_user_metadata() from public, anon, authenticated;

-- 3) politika sadeleştirme (anlam aynı)
alter policy "Users can insert their own projects" on public.user_projects
  with check ((select auth.uid()) = user_id);
alter policy "Users can update their own projects" on public.user_projects
  using ((select auth.uid()) = user_id);
alter policy "Users can delete their own projects" on public.user_projects
  using ((select auth.uid()) = user_id);

alter policy "Users can view their own projects" on public.user_projects
  using ((select auth.uid()) = user_id);
alter policy "Users can view items in their projects" on public.project_items
  using (exists (
    select 1 from public.user_projects up
    where up.id = project_items.project_id and up.user_id = (select auth.uid())
  ));
alter policy "Users can insert items in their projects" on public.project_items
  with check (exists (
    select 1 from public.user_projects up
    where up.id = project_items.project_id and up.user_id = (select auth.uid())
  ));
alter policy "Users can update items in their projects" on public.project_items
  using (exists (
    select 1 from public.user_projects up
    where up.id = project_items.project_id and up.user_id = (select auth.uid())
  ));
alter policy "Users can delete items from their projects" on public.project_items
  using (exists (
    select 1 from public.user_projects up
    where up.id = project_items.project_id and up.user_id = (select auth.uid())
  ));
