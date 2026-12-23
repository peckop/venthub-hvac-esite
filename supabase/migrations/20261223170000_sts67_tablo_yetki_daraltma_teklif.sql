-- STS-67 — kullanılmayan tablo yetkileri kaldırılır (quote_email_events, venthub_quote_items)
--
-- DEĞİŞEN (yalnız tablo düzeyi REVOKE; satırlara, politikalara, tetiklere dokunulmaz):
--   1) public.quote_email_events: anon ve authenticated için INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN kaldırılır.
--   2) public.venthub_quote_items: authenticated için DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN kaldırılır.
-- DEĞİŞMEYEN: SELECT tablo yetkisi (her iki tabloda), venthub_quote_items üzerindeki KOLON düzeyi INSERT/UPDATE grant'leri (INSERT ve UPDATE
--   bu REVOKE'larda yok; kolon grant'leri bu yüzden kalır, aşağıdaki doğrulama bloğu bunu işlem içinde gösterir), service_role, politikalar.
-- ÖLÇÜM (canlı, 23 Aralık, yalnız SELECT): quote_email_events üzerinde anon ve authenticated için sekiz tablo yetkisinin hepsi var;
--   venthub_quote_items üzerinde authenticated için tablo düzeyinde SELECT, DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN var (INSERT ve UPDATE
--   tablo düzeyinde yok), anon için hiçbir yetki yok; kolon düzeyinde 8 kolonda UPDATE (currency, discount_rate, group_label, line_no,
--   line_total, tax_rate, unit_price, valid_until) ve 8 kolonda INSERT (group_label, line_no, note, product_id, product_name, qty,
--   quote_id, tenant_id) grant'i var.
-- SÜRÜM: MAINTAIN yetkisi PostgreSQL 17'de vardır (canlı 17.6); 16 ve altında bu dosya uygulanmaz.
-- GERİ ALMA (yalnız acil geri dönüş): scripts/db/geri-alma/20261223170000_sts67_tablo_yetki_daraltma_teklif.geri-al.sql (aynı yetkileri aynı rollere GRANT eder).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

revoke insert, update, delete, truncate, trigger, references, maintain on public.quote_email_events from anon, authenticated;

revoke delete, truncate, trigger, references, maintain on public.venthub_quote_items from authenticated;

do $$
declare
  r text;
  p text;
  c text;
begin
  -- quote_email_events: SELECT kalır, diğer yetkiler yok
  foreach r in array array['anon', 'authenticated'] loop
    if not has_table_privilege(r, 'public.quote_email_events', 'SELECT') then
      raise exception 'quote_email_events SELECT % icin kayboldu', r;
    end if;
    foreach p in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
      if has_table_privilege(r, 'public.quote_email_events', p) then
        raise exception 'quote_email_events % hala % icin acik', p, r;
      end if;
    end loop;
  end loop;

  -- venthub_quote_items (authenticated): SELECT kalır; tablo düzeyi yazma yok; kaldırılanlar yok
  if not has_table_privilege('authenticated', 'public.venthub_quote_items', 'SELECT') then
    raise exception 'venthub_quote_items SELECT authenticated icin kayboldu';
  end if;
  foreach p in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
    if has_table_privilege('authenticated', 'public.venthub_quote_items', p) then
      raise exception 'venthub_quote_items % hala authenticated icin tablo duzeyinde acik', p;
    end if;
  end loop;

  -- kolon grant'leri aynen duruyor
  foreach c in array array['currency', 'discount_rate', 'group_label', 'line_no', 'line_total', 'tax_rate', 'unit_price', 'valid_until'] loop
    if not has_column_privilege('authenticated', 'public.venthub_quote_items', c, 'UPDATE') then
      raise exception 'venthub_quote_items.% UPDATE kolon grant kayboldu', c;
    end if;
  end loop;
  foreach c in array array['group_label', 'line_no', 'note', 'product_id', 'product_name', 'qty', 'quote_id', 'tenant_id'] loop
    if not has_column_privilege('authenticated', 'public.venthub_quote_items', c, 'INSERT') then
      raise exception 'venthub_quote_items.% INSERT kolon grant kayboldu', c;
    end if;
  end loop;

  -- service_role değişmez
  foreach p in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
    if not has_table_privilege('service_role', 'public.quote_email_events', p)
       or not has_table_privilege('service_role', 'public.venthub_quote_items', p) then
      raise exception 'service_role % yetkisi degisti', p;
    end if;
  end loop;
end $$;

commit;
