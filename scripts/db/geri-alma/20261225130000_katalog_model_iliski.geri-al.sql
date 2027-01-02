-- Geri alma: 20261225130000_katalog_model_iliski.sql (ALT-442 B1)
-- Elle koşulur (CI uygulamaz). Tabloyu düşürür; içinde satır VARSA DURUR (veri silinmez): önce satırlar elle yedeklenip boşaltılmalı.
-- Migration geçmiş kaydını silmez; yeniden uygulama ayrıca ele alınır.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $g$
begin
  -- Doluluk kontrolü ile drop arasında eşzamanlı INSERT yarışı olmasın: önce tabloyu kilitle.
  if to_regclass('public.katalog_model_iliski') is not null then lock table public.katalog_model_iliski in access exclusive mode; end if;
  if to_regclass('public.katalog_model_iliski') is not null and exists (select 1 from public.katalog_model_iliski) then
    raise exception 'geri alma durdu: katalog_model_iliski dolu; önce satırları yedekleyip boşaltın' using errcode = 'P0001';
  end if;
end
$g$;

drop table if exists public.katalog_model_iliski;

commit;
