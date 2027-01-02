-- STS-67 GERİ ALMA — 20261223170000_sts67_tablo_yetki_daraltma_teklif.sql'i geri alır (elle, tek işlem).
-- YALNIZ ACİL GERİ DÖNÜŞ: kaldırılan tablo yetkilerini aynı rollere aynı kümeyle yeniden verir.
-- Önceki yetki kümesi: quote_email_events için anon ve authenticated yedi yetki (INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN);
-- venthub_quote_items için authenticated DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN.
-- SELECT ve kolon grant'leri migration tarafından değiştirilmediği için burada yazılmaz.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

grant insert, update, delete, truncate, trigger, references, maintain on public.quote_email_events to anon, authenticated;

grant delete, truncate, trigger, references, maintain on public.venthub_quote_items to authenticated;

commit;
