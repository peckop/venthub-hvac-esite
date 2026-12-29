-- STS-154 geri alma: quote_sorumlu_ata işlevi ve venthub_quote_assignments tablosu düşer.
-- ⚠ Tabloda satır VARSA ve onay ayarı "evet" değilse DURUR (veri silinmez). Önce atamalar dışa alınır
--   (select quote_id, user_id, atayan, atandi_at from public.venthub_quote_assignments); bilerek silinecekse onay, `begin;`ten SONRA ve aynı oturumda:
--   select set_config('sts154.geri_alma_veri_silme_onayi', 'evet', true);
-- ⚠ admin_audit_log satırları (table_name = 'venthub_quote_assignments') silinmez: denetim izi kalır.
-- ⚠ public._migration_ledger satırı silinmez: CI migration'ı kendiliğinden yeniden uygulamaz; yeniden uygulama elle ve onayla yapılır.
-- Elle koşulur (CI uygulamaz). Önce panelin sorumlu okuyan kodu geri alınır (okuma sorumlu tablosu yokken sorumlu boş döner, liste düşmez).
-- Emsal: 20261225130000_katalog_model_iliski.geri-al.sql (doluluk kapısı), 20261222100000_sts46 geri-al (onay ayarı).
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;

do $g$
declare
  v_say bigint := 0;
begin
  -- Doluluk kontrolü ile drop arasında eşzamanlı yazım olmasın: önce tabloyu kilitle.
  if to_regclass('public.venthub_quote_assignments') is not null then
    lock table public.venthub_quote_assignments in access exclusive mode;
    select count(*) into v_say from public.venthub_quote_assignments;
    if v_say > 0 and coalesce(current_setting('sts154.geri_alma_veri_silme_onayi', true), '') <> 'evet' then
      raise exception 'STS-154 geri alma: venthub_quote_assignments tablosunda % satir var; veri silme onayi yok (sts154.geri_alma_veri_silme_onayi = evet)', v_say using errcode = 'P0001';
    end if;
  end if;
end
$g$;

drop function if exists public.quote_sorumlu_ata(uuid, uuid);
drop table if exists public.venthub_quote_assignments;

commit;
