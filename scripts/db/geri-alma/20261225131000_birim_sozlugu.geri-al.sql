-- Geri alma: 20261225131000_birim_sozlugu.sql (ALT-442 B2)
-- Elle koşulur (CI uygulamaz). Görünümü ve tabloyu düşürür; tabloda satır VARSA DURUR (veri silinmez): önce satırlar elle yedeklenip boşaltılmalı.
-- Migration geçmiş kaydını silmez; yeniden uygulama ayrıca ele alınır.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $g$
begin
  -- Doluluk kontrolü ile drop arasında eşzamanlı INSERT yarışı olmasın: önce tabloyu kilitle.
  if to_regclass('public.birim_sozlugu') is not null then lock table public.birim_sozlugu in access exclusive mode; end if;
  if to_regclass('public.birim_sozlugu') is not null and exists (select 1 from public.birim_sozlugu) then
    raise exception 'geri alma durdu: birim_sozlugu dolu; önce satırları yedekleyip boşaltın' using errcode = 'P0001';
  end if;
end
$g$;

drop view if exists public.birim_sozlugu_kullanim;
drop table if exists public.birim_sozlugu;

commit;
