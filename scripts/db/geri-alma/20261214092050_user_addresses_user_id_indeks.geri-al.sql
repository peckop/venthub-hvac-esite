-- ALT-299 geri alma — 20261214092050_user_addresses_user_id_indeks.sql (tek indeks düşer). ELLE, tek işlem.
-- Veri kaybı yok: indeks veri taşımaz. Geri aldıktan sonra user_id süzgeçleri yeniden tam tablo tarar.
-- DROP INDEX (CONCURRENTLY'siz) kısa süreli ACCESS EXCLUSIVE alır; lock_timeout 5 sn.
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

drop index if exists public.idx_user_addresses_user_id;

do $geri_al$
begin
  if exists (select 1 from pg_indexes
              where schemaname = 'public' and tablename = 'user_addresses'
                and indexname = 'idx_user_addresses_user_id') then
    raise exception 'ALT-299 geri alma: idx_user_addresses_user_id hala duruyor; islem geri alinir';
  end if;
end
$geri_al$;

commit;
