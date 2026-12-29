-- STS-154 geri alma: quote_sorumlu_ata işlevi ve venthub_quote_assignments tablosu düşer.
-- ⚠ Verilmiş sorumlu atamaları KAYBOLUR (tablo düşer). Geri almadan önce dışa al (select quote_id, user_id, atayan, atandi_at from public.venthub_quote_assignments).
-- ⚠ admin_audit_log satırları (table_name = 'venthub_quote_assignments') silinmez: denetim izi kalır.
-- ⚠ public._migration_ledger satırı silinmez: CI migration'ı kendiliğinden yeniden uygulamaz; yeniden uygulama elle ve onayla yapılır.
-- Elle koşulur (CI uygulamaz). Önce panelin sorumlu okuyan kodu geri alınır (okuma sorumlu tablosu yokken sorumlu boş döner, liste düşmez).
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;

drop function if exists public.quote_sorumlu_ata(uuid, uuid);
drop table if exists public.venthub_quote_assignments;

commit;
