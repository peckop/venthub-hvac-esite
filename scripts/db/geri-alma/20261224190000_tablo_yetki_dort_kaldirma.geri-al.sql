-- ALT-408 GERİ ALMA — 20261224190000_tablo_yetki_dort_kaldirma.sql'i geri alır (elle, tek işlem).
-- YALNIZ ACİL GERİ DÖNÜŞ: kaldırılan dört yetkiyi ölçülen kümeyle yeniden verir ve postgres rolünün varsayılan tablo yetkisine geri koyar.
-- Önceki küme (24 Aralık ölçümü): 24 tabloda anon ve authenticated, data_subject_requests ve venthub_returns'te yalnız authenticated; hepsinde
-- TRUNCATE, TRIGGER, REFERENCES, MAINTAIN. SELECT/INSERT/UPDATE/DELETE migration tarafından değiştirilmediği için burada yazılmaz.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

grant truncate, trigger, references, maintain on public.admin_audit_log to anon, authenticated;
grant truncate, trigger, references, maintain on public.cart_items to anon, authenticated;
grant truncate, trigger, references, maintain on public.categories to anon, authenticated;
grant truncate, trigger, references, maintain on public.coupons to anon, authenticated;
grant truncate, trigger, references, maintain on public.error_groups to anon, authenticated;
grant truncate, trigger, references, maintain on public.goods_receipts to anon, authenticated;
grant truncate, trigger, references, maintain on public.inventory_settings to anon, authenticated;
grant truncate, trigger, references, maintain on public.order_invoices to anon, authenticated;
grant truncate, trigger, references, maintain on public.order_notes to anon, authenticated;
grant truncate, trigger, references, maintain on public.pricing_policy to anon, authenticated;
grant truncate, trigger, references, maintain on public.pricing_rule to anon, authenticated;
grant truncate, trigger, references, maintain on public.product_families to anon, authenticated;
grant truncate, trigger, references, maintain on public.product_images to anon, authenticated;
grant truncate, trigger, references, maintain on public.product_prices to anon, authenticated;
grant truncate, trigger, references, maintain on public.products to anon, authenticated;
grant truncate, trigger, references, maintain on public.project_items to anon, authenticated;
grant truncate, trigger, references, maintain on public.purchase_order_items to anon, authenticated;
grant truncate, trigger, references, maintain on public.purchase_orders to anon, authenticated;
grant truncate, trigger, references, maintain on public.shopping_carts to anon, authenticated;
grant truncate, trigger, references, maintain on public.site_settings to anon, authenticated;
grant truncate, trigger, references, maintain on public.suppliers to anon, authenticated;
grant truncate, trigger, references, maintain on public.user_addresses to anon, authenticated;
grant truncate, trigger, references, maintain on public.user_invoice_profiles to anon, authenticated;
grant truncate, trigger, references, maintain on public.user_projects to anon, authenticated;
grant truncate, trigger, references, maintain on public.data_subject_requests to authenticated;
grant truncate, trigger, references, maintain on public.venthub_returns to authenticated;

alter default privileges for role postgres in schema public grant truncate, trigger, references, maintain on tables to anon, authenticated;

commit;
