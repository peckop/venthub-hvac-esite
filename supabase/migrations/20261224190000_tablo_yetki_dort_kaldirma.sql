-- ALT-408 (STS-68) — kullanılmayan tablo yetkileri kaldırılır: anon ve authenticated için TRUNCATE, TRIGGER, REFERENCES, MAINTAIN + yeni tablolarda varsayılan yetki
--
-- DEĞİŞEN: 26 public tabloda tablo düzeyi REVOKE (24'ünde anon ve authenticated, ikisinde yalnız authenticated); satırlara, tetiklere,
--   politikalara ve SELECT/INSERT/UPDATE/DELETE yetkilerine dokunulmaz. Ek olarak postgres rolünün public şemadaki varsayılan tablo yetkisinden
--   aynı dört yetki anon ve authenticated için çıkarılır (yeni tablolar bu yetkilerle doğmaz).
-- DEĞİŞMEYEN: service_role, postgres, diğer roller, fonksiyon ve dizi yetkileri, supabase_admin'in varsayılan yetkisi (bu rol adına
--   varsayılan yetki değişikliği migration rolünün üyeliğine bağlıdır, burada denenmez; kapı yeni migration dosyalarını ayrıca zorlar).
-- ÖLÇÜM (canlı, 24 Aralık, yalnız SELECT): bu 26 tabloda iki rol için dört yetkinin hepsi vardı (has_table_privilege); public şemasındaki
--   hiçbir işlev gövdesinde TRUNCATE yok; kolon düzeyi grant yalnız products (SELECT, maliyet kolon kilidi) ve data_subject_requests (INSERT) üzerinde var, kaldırılan dört yetkiden hiçbiri kolon düzeyinde değil. Ayrıntı ve gerekçe kartta (ALT-408).
-- SÜRÜM: MAINTAIN yetkisi PostgreSQL 17'de vardır (canlı 17.6); 16 ve altında bu dosya uygulanmaz (STS-67 ile aynı).
-- GERİ ALMA (yalnız acil geri dönüş): scripts/db/geri-alma/20261224190000_tablo_yetki_dort_kaldirma.geri-al.sql
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

revoke truncate, trigger, references, maintain on public.admin_audit_log from anon, authenticated;
revoke truncate, trigger, references, maintain on public.cart_items from anon, authenticated;
revoke truncate, trigger, references, maintain on public.categories from anon, authenticated;
revoke truncate, trigger, references, maintain on public.coupons from anon, authenticated;
revoke truncate, trigger, references, maintain on public.error_groups from anon, authenticated;
revoke truncate, trigger, references, maintain on public.goods_receipts from anon, authenticated;
revoke truncate, trigger, references, maintain on public.inventory_settings from anon, authenticated;
revoke truncate, trigger, references, maintain on public.order_invoices from anon, authenticated;
revoke truncate, trigger, references, maintain on public.order_notes from anon, authenticated;
revoke truncate, trigger, references, maintain on public.pricing_policy from anon, authenticated;
revoke truncate, trigger, references, maintain on public.pricing_rule from anon, authenticated;
revoke truncate, trigger, references, maintain on public.product_families from anon, authenticated;
revoke truncate, trigger, references, maintain on public.product_images from anon, authenticated;
revoke truncate, trigger, references, maintain on public.product_prices from anon, authenticated;
revoke truncate, trigger, references, maintain on public.products from anon, authenticated;
revoke truncate, trigger, references, maintain on public.project_items from anon, authenticated;
revoke truncate, trigger, references, maintain on public.purchase_order_items from anon, authenticated;
revoke truncate, trigger, references, maintain on public.purchase_orders from anon, authenticated;
revoke truncate, trigger, references, maintain on public.shopping_carts from anon, authenticated;
revoke truncate, trigger, references, maintain on public.site_settings from anon, authenticated;
revoke truncate, trigger, references, maintain on public.suppliers from anon, authenticated;
revoke truncate, trigger, references, maintain on public.user_addresses from anon, authenticated;
revoke truncate, trigger, references, maintain on public.user_invoice_profiles from anon, authenticated;
revoke truncate, trigger, references, maintain on public.user_projects from anon, authenticated;
revoke truncate, trigger, references, maintain on public.data_subject_requests from authenticated;
revoke truncate, trigger, references, maintain on public.venthub_returns from authenticated;

alter default privileges for role postgres in schema public revoke truncate, trigger, references, maintain on tables from anon, authenticated;

do $$
declare
  t text;
  r text;
  p text;
begin
  foreach t in array array['admin_audit_log', 'cart_items', 'categories', 'coupons', 'error_groups', 'goods_receipts', 'inventory_settings', 'order_invoices', 'order_notes', 'pricing_policy', 'pricing_rule', 'product_families', 'product_images', 'product_prices', 'products', 'project_items', 'purchase_order_items', 'purchase_orders', 'shopping_carts', 'site_settings', 'suppliers', 'user_addresses', 'user_invoice_profiles', 'user_projects'] loop
    foreach r in array array['anon', 'authenticated'] loop
      foreach p in array array['TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
        if has_table_privilege(r, 'public.' || t, p) then
          raise exception '% % hala % icin acik', t, p, r;
        end if;
      end loop;
    end loop;
  end loop;

  foreach t in array array['data_subject_requests', 'venthub_returns'] loop
    foreach p in array array['TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
      if has_table_privilege('authenticated', 'public.' || t, p) then
        raise exception '% % hala authenticated icin acik', t, p;
      end if;
    end loop;
  end loop;

  -- hicbir public tabloda anon/authenticated icin bu dort yetkiden biri kalmadi
  if exists (
    select 1
    from pg_class c
    cross join (values ('anon'), ('authenticated')) r(rol)
    cross join (values ('TRUNCATE'), ('TRIGGER'), ('REFERENCES'), ('MAINTAIN')) q(p)
    where c.relnamespace = 'public'::regnamespace
      and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and has_table_privilege(r.rol, c.oid, q.p)
  ) then
    raise exception 'public tablolarinda anon/authenticated icin dort yetkiden biri hala acik';
  end if;

  -- varsayilan yetki: postgres rolunun public tablolari icin anon/authenticated ACL'inde bu dort harf yok (D x t m)
  if exists (
    select 1
    from pg_default_acl d
    cross join lateral aclexplode(d.defaclacl) a
    where d.defaclnamespace = 'public'::regnamespace
      and d.defaclobjtype = 'r'
      and pg_get_userbyid(d.defaclrole) = 'postgres'
      and a.grantee in (select oid from pg_roles where rolname in ('anon', 'authenticated'))
      and a.privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN')
  ) then
    raise exception 'varsayilan yetkide anon/authenticated icin dort yetkiden biri hala var';
  end if;

  -- SELECT degismedi: authenticated icin tablo ya da kolon duzeyinde SELECT her tabloda duruyor
  -- (products yalniz kolon duzeyinde: maliyet kolon kilidi ALT-123; tablo duzeyi SELECT VERILMEZ)
  foreach t in array array['admin_audit_log', 'cart_items', 'categories', 'coupons', 'data_subject_requests', 'error_groups', 'goods_receipts', 'inventory_settings', 'order_invoices', 'order_notes', 'pricing_policy', 'pricing_rule', 'product_families', 'product_images', 'product_prices', 'products', 'project_items', 'purchase_order_items', 'purchase_orders', 'shopping_carts', 'site_settings', 'suppliers', 'user_addresses', 'user_invoice_profiles', 'user_projects', 'venthub_returns'] loop
    if not has_any_column_privilege('authenticated', 'public.' || t, 'SELECT') then
      raise exception '% SELECT authenticated icin kayboldu', t;
    end if;
  end loop;
end
$$;

commit;
