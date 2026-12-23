-- STS-67 GERİ ALMA — 20261223190000_sts67_tablo_yetki_daraltma_toplu.sql'i geri alır (elle, tek işlem).
-- YALNIZ ACİL GERİ DÖNÜŞ: kaldırılan tablo yetkilerini ölçülen kümeyle yeniden verir ve ws_anon_insert politikasını yeniden yaratır.
-- Önceki yetki kümesi: 18 tablo için anon ve authenticated yedi yazma yetkisi (INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN);
-- venthub_order_items için yalnız authenticated (anon'da yetki yoktu); user_profiles için anon ve authenticated TRUNCATE, TRIGGER, REFERENCES, MAINTAIN;
-- venthub_orders için yalnız authenticated bu dört yetki (anon'da yetki yoktu).
-- Politika: ws_anon_insert, public.wizard_selections, rol anon, komut INSERT, WITH CHECK (tenant_id = jwt_tenant_id()).
-- SELECT migration tarafından değiştirilmediği için burada yazılmaz.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

grant insert, update, delete, truncate, trigger, references, maintain on public.brands to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.category_mapping_rules to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.client_errors to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.currency_rates to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.inventory_movements to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.order_attachments to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.order_email_events to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.order_refund_events to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.organizations to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.payment_transactions to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.price_lists to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.product_authorities to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.refund_attempts to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.returns_webhook_events to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.shipping_email_events to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.shipping_idempotency to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.shipping_webhook_events to anon, authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.venthub_order_items to authenticated;
grant insert, update, delete, truncate, trigger, references, maintain on public.wizard_selections to anon, authenticated;

grant truncate, trigger, references, maintain on public.user_profiles to anon, authenticated;
grant truncate, trigger, references, maintain on public.venthub_orders to authenticated;

drop policy if exists ws_anon_insert on public.wizard_selections;
create policy ws_anon_insert on public.wizard_selections as permissive for insert to anon with check (tenant_id = jwt_tenant_id());

commit;
