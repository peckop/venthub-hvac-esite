-- STS-56 GERİ ALMA — 20261223122518_sts56_tablo_yetki_daraltma.sql'i geri alır (elle, tek işlem).
-- YALNIZ ACİL GERİ DÖNÜŞ: kaldırılan tablo yetkilerini aynı rollere aynı kümeyle yeniden verir.
-- Önceki durum (canlı ölçümü, 23 Aralık): tenants üzerinde anon ve authenticated yedi yazma/yönetim yetkisine sahipti;
-- venthub_quotes üzerinde authenticated DELETE, TRUNCATE, TRIGGER, REFERENCES, MAINTAIN yetkisine sahipti.
-- SELECT ve kolon grant'leri migration tarafından değiştirilmediği için burada yazılmaz.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

grant insert, update, delete, truncate, trigger, references, maintain on public.tenants to anon, authenticated;

grant delete, truncate, trigger, references, maintain on public.venthub_quotes to authenticated;

commit;
