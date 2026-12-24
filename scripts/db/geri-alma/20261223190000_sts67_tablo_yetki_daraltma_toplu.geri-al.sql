-- STS-67 GERİ ALMA — 20261223190000_sts67_tablo_yetki_daraltma_toplu.sql'i geri alır (elle, tek işlem).
-- YALNIZ ACİL GERİ DÖNÜŞ: kaldırılan tablo yetkilerini ölçülen kümeyle yeniden verir ve ws_anon_insert politikasını yeniden yaratır.
-- Önceki yetki kümesi: 18 tablo için anon ve authenticated yedi yazma yetkisi (INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN);
-- venthub_order_items için yalnız authenticated (anon'da yetki yoktu); user_profiles için anon ve authenticated TRUNCATE, TRIGGER, REFERENCES, MAINTAIN;
-- venthub_orders için yalnız authenticated bu dört yetki (anon'da yetki yoktu).
-- Politika: ws_anon_insert, public.wizard_selections, rol anon, komut INSERT, WITH CHECK (tenant_id = public.jwt_tenant_id()).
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
create policy ws_anon_insert on public.wizard_selections as permissive for insert to anon with check (tenant_id = public.jwt_tenant_id());

do $$
declare
  t text;
  r text;
  p text;
begin
  -- geri verilen yetkiler ve politika gerçekten döndü mü
  foreach t in array array['brands', 'category_mapping_rules', 'client_errors', 'currency_rates', 'inventory_movements', 'order_attachments', 'order_email_events', 'order_refund_events', 'organizations', 'payment_transactions', 'price_lists', 'product_authorities', 'refund_attempts', 'returns_webhook_events', 'shipping_email_events', 'shipping_idempotency', 'shipping_webhook_events', 'wizard_selections'] loop
    foreach r in array array['anon', 'authenticated'] loop
      foreach p in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
        if not has_table_privilege(r, 'public.' || t, p) then
          raise exception 'geri alma: % % % icin donmedi', t, p, r;
        end if;
      end loop;
    end loop;
  end loop;
  foreach p in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
    if not has_table_privilege('authenticated', 'public.venthub_order_items', p) then
      raise exception 'geri alma: venthub_order_items % authenticated icin donmedi', p;
    end if;
  end loop;
  foreach r in array array['anon', 'authenticated'] loop
    foreach p in array array['TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
      if not has_table_privilege(r, 'public.user_profiles', p) then
        raise exception 'geri alma: user_profiles % % icin donmedi', p, r;
      end if;
    end loop;
  end loop;
  foreach p in array array['TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
    if not has_table_privilege('authenticated', 'public.venthub_orders', p) then
      raise exception 'geri alma: venthub_orders % authenticated icin donmedi', p;
    end if;
  end loop;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'wizard_selections' and policyname = 'ws_anon_insert') then
    raise exception 'geri alma: ws_anon_insert politikasi donmedi';
  end if;
end $$;

commit;
