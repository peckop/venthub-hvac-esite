-- STS-67 — kullanılmayan tablo yazma yetkileri kaldırılır (toplu: 19 tablo + 2 tablo) ve wizard_selections anon INSERT politikası düşürülür
--
-- DEĞİŞEN (tablo düzeyi REVOKE; satırlara ve tetiklere dokunulmaz; bu tablolarda kolon grant'i yok, ölçüldü):
--   1) 19 tablo (public): brands, category_mapping_rules, client_errors, currency_rates, inventory_movements, order_attachments,
--      order_email_events, order_refund_events, organizations, payment_transactions, price_lists, product_authorities, refund_attempts,
--      returns_webhook_events, shipping_email_events, shipping_idempotency, shipping_webhook_events, venthub_order_items, wizard_selections:
--      anon ve authenticated için INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN kaldırılır.
--   2) user_profiles ve venthub_orders: anon ve authenticated için yalnız TRUNCATE, TRIGGER, REFERENCES, MAINTAIN kaldırılır
--      (INSERT, UPDATE, DELETE bu tablolarda aynen kalır).
--   3) public.wizard_selections: ws_anon_insert politikası düşürülür (satırlara dokunulmaz).
-- DEĞİŞMEYEN: SELECT tablo yetkisi (tüm tablolar), service_role, diğer politikalar.
-- ÖLÇÜM (canlı, 23 Aralık, yalnız SELECT): kolon düzeyi grant yok (pg_attribute.attacl boş); ölçülmüş yetki kümesi STS-67 kartındadır.
--   Doğrulama bloğu bu ölçüme birebir uyar: venthub_order_items üzerinde anon hiçbir yetkiye sahip değildir; anon SELECT yalnız brands,
--   currency_rates, price_lists, refund_attempts üzerinde vardır; venthub_orders üzerinde anon hiçbir yetkiye sahip değildir.
-- SÜRÜM: MAINTAIN yetkisi PostgreSQL 17'de vardır (canlı 17.6); 16 ve altında bu dosya uygulanmaz.
-- GERİ ALMA (yalnız acil geri dönüş): scripts/db/geri-alma/20261223190000_sts67_tablo_yetki_daraltma_toplu.geri-al.sql (yetkileri ve politikayı geri verir).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

revoke insert, update, delete, truncate, trigger, references, maintain on public.brands from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.category_mapping_rules from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.client_errors from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.currency_rates from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.inventory_movements from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.order_attachments from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.order_email_events from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.order_refund_events from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.organizations from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.payment_transactions from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.price_lists from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.product_authorities from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.refund_attempts from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.returns_webhook_events from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.shipping_email_events from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.shipping_idempotency from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.shipping_webhook_events from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.venthub_order_items from anon, authenticated;
revoke insert, update, delete, truncate, trigger, references, maintain on public.wizard_selections from anon, authenticated;

revoke truncate, trigger, references, maintain on public.user_profiles from anon, authenticated;
revoke truncate, trigger, references, maintain on public.venthub_orders from anon, authenticated;

drop policy if exists ws_anon_insert on public.wizard_selections;

do $$
declare
  t text;
  r text;
  p text;
begin
  -- 19 tablo: anon ve authenticated için yedi yazma yetkisi yok; authenticated SELECT duruyor
  foreach t in array array['brands', 'category_mapping_rules', 'client_errors', 'currency_rates', 'inventory_movements', 'order_attachments', 'order_email_events', 'order_refund_events', 'organizations', 'payment_transactions', 'price_lists', 'product_authorities', 'refund_attempts', 'returns_webhook_events', 'shipping_email_events', 'shipping_idempotency', 'shipping_webhook_events', 'venthub_order_items', 'wizard_selections'] loop
    foreach r in array array['anon', 'authenticated'] loop
      foreach p in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
        if has_table_privilege(r, 'public.' || t, p) then
          raise exception '% % hala % icin acik', t, p, r;
        end if;
      end loop;
    end loop;
    if not has_table_privilege('authenticated', 'public.' || t, 'SELECT') then
      raise exception '% SELECT authenticated icin kayboldu', t;
    end if;
  end loop;

  -- anon SELECT yalnız ölçülen dört tabloda vardı ve duruyor
  foreach t in array array['brands', 'currency_rates', 'price_lists', 'refund_attempts'] loop
    if not has_table_privilege('anon', 'public.' || t, 'SELECT') then
      raise exception '% SELECT anon icin kayboldu', t;
    end if;
  end loop;

  -- anon SELECT yalnız yukarıdaki dört tabloda var; diğer 15 tabloda ve user_profiles, venthub_orders'ta yok
  foreach t in array array['category_mapping_rules', 'client_errors', 'inventory_movements', 'order_attachments', 'order_email_events', 'order_refund_events', 'organizations', 'payment_transactions', 'product_authorities', 'returns_webhook_events', 'shipping_email_events', 'shipping_idempotency', 'shipping_webhook_events', 'venthub_order_items', 'wizard_selections', 'user_profiles', 'venthub_orders'] loop
    if has_table_privilege('anon', 'public.' || t, 'SELECT') then
      raise exception '% SELECT anon icin ortaya cikti', t;
    end if;
  end loop;

  -- user_profiles ve venthub_orders: dört yetki yok; SELECT duruyor
  foreach t in array array['user_profiles', 'venthub_orders'] loop
    foreach r in array array['anon', 'authenticated'] loop
      foreach p in array array['TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
        if has_table_privilege(r, 'public.' || t, p) then
          raise exception '% % hala % icin acik', t, p, r;
        end if;
      end loop;
    end loop;
    if not has_table_privilege('authenticated', 'public.' || t, 'SELECT') then
      raise exception '% SELECT authenticated icin kayboldu', t;
    end if;
  end loop;

  -- INSERT, UPDATE, DELETE ölçülen durumda aynen duruyor (user_profiles: anon ve authenticated var; venthub_orders: yalnız authenticated)
  foreach p in array array['INSERT', 'UPDATE', 'DELETE'] loop
    if not has_table_privilege('anon', 'public.user_profiles', p) then
      raise exception 'user_profiles % anon icin kayboldu', p;
    end if;
    if not has_table_privilege('authenticated', 'public.user_profiles', p) then
      raise exception 'user_profiles % authenticated icin kayboldu', p;
    end if;
    if not has_table_privilege('authenticated', 'public.venthub_orders', p) then
      raise exception 'venthub_orders % authenticated icin kayboldu', p;
    end if;
    if has_table_privilege('anon', 'public.venthub_orders', p) then
      raise exception 'venthub_orders % anon icin ortaya cikti', p;
    end if;
  end loop;

  -- service_role değişmez
  foreach t in array array['brands', 'category_mapping_rules', 'client_errors', 'currency_rates', 'inventory_movements', 'order_attachments', 'order_email_events', 'order_refund_events', 'organizations', 'payment_transactions', 'price_lists', 'product_authorities', 'refund_attempts', 'returns_webhook_events', 'shipping_email_events', 'shipping_idempotency', 'shipping_webhook_events', 'venthub_order_items', 'wizard_selections', 'user_profiles', 'venthub_orders'] loop
    foreach p in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
      if not has_table_privilege('service_role', 'public.' || t, p) then
        raise exception 'service_role % yetkisi % icin degisti', p, t;
      end if;
    end loop;
  end loop;

  -- politika düştü
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'wizard_selections' and policyname = 'ws_anon_insert') then
    raise exception 'ws_anon_insert politikasi hala var';
  end if;
end $$;

commit;
