-- STS-56 — kullanılmayan tablo yetkileri kaldırılır (tenants, venthub_quotes)
--
-- DEĞİŞEN (yalnız tablo düzeyi REVOKE; satırlara, politikalara, tetiklere dokunulmaz):
--   1) public.tenants: anon ve authenticated için INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN kaldırılır.
--   2) public.venthub_quotes: authenticated için DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN kaldırılır.
-- DEĞİŞMEYEN: SELECT tablo yetkisi (her iki tabloda), venthub_quotes üzerindeki KOLON düzeyi INSERT/UPDATE grant'leri (INSERT ve UPDATE
--   bu REVOKE'larda yok; kolon grant'leri bu yüzden kalır, aşağıdaki doğrulama bloğu bunu işlem içinde gösterir), service_role, politikalar.
-- ÖLÇÜM (canlı, 23 Aralık, yalnız SELECT): venthub_quotes üzerinde authenticated için tablo düzeyinde INSERT/UPDATE yok; 4 kolonda UPDATE
--   (accept_channel, accepted_at, accepted_revision_no, status) ve 8 kolonda INSERT (contact_email, contact_name, contact_phone, source,
--   source_project_id, status, tenant_id, user_id) kolon grant'i var.
-- SÜRÜM: MAINTAIN yetkisi PostgreSQL 17'de vardır (canlı 17.6); 16 ve altında bu dosya uygulanmaz.
-- GERİ ALMA (yalnız acil geri dönüş): scripts/db/geri-alma/20261223122518_sts56_tablo_yetki_daraltma.geri-al.sql (aynı yetkileri aynı rollere GRANT eder).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

revoke insert, update, delete, truncate, trigger, references, maintain on public.tenants from anon, authenticated;

revoke delete, truncate, trigger, references, maintain on public.venthub_quotes from authenticated;

do $$
declare
  r text;
  p text;
  c text;
begin
  -- tenants: SELECT kalır, diğer yetkiler yok
  foreach r in array array['anon', 'authenticated'] loop
    if not has_table_privilege(r, 'public.tenants', 'SELECT') then
      raise exception 'tenants SELECT % icin kayboldu', r;
    end if;
    foreach p in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
      if has_table_privilege(r, 'public.tenants', p) then
        raise exception 'tenants % hala % icin acik', p, r;
      end if;
    end loop;
  end loop;

  -- venthub_quotes (authenticated): SELECT kalır; tablo düzeyi yazma yok; kaldırılanlar yok
  if not has_table_privilege('authenticated', 'public.venthub_quotes', 'SELECT') then
    raise exception 'venthub_quotes SELECT authenticated icin kayboldu';
  end if;
  foreach p in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN'] loop
    if has_table_privilege('authenticated', 'public.venthub_quotes', p) then
      raise exception 'venthub_quotes % hala authenticated icin tablo duzeyinde acik', p;
    end if;
  end loop;

  -- kolon grant'leri aynen duruyor
  foreach c in array array['accept_channel', 'accepted_at', 'accepted_revision_no', 'status'] loop
    if not has_column_privilege('authenticated', 'public.venthub_quotes', c, 'UPDATE') then
      raise exception 'venthub_quotes.% UPDATE kolon grant kayboldu', c;
    end if;
  end loop;
  foreach c in array array['contact_email', 'contact_name', 'contact_phone', 'source', 'source_project_id', 'status', 'tenant_id', 'user_id'] loop
    if not has_column_privilege('authenticated', 'public.venthub_quotes', c, 'INSERT') then
      raise exception 'venthub_quotes.% INSERT kolon grant kayboldu', c;
    end if;
  end loop;

  -- service_role değişmez
  foreach p in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
    if not has_table_privilege('service_role', 'public.tenants', p)
       or not has_table_privilege('service_role', 'public.venthub_quotes', p) then
      raise exception 'service_role % yetkisi degisti', p;
    end if;
  end loop;
end $$;

commit;
