-- STS-166 geri alma: quote_toplu_sil işlevi düşer ve venthub_quotes_source_check eski kümeye (pdp, cart, project) döner.
-- ⚠ Silinmiş tekliflerin kendisi GERİ GELMEZ (silme geri alınamaz); işlevi düşürmek yalnız yeni silmeleri durdurur. Silinenlerin kimlikleri admin_audit_log'da
--   (table_name = 'venthub_quotes', action = 'quote_delete') kalır; denetim satırları silinmez.
-- ⚠ source = 'manual' satır VARSA geri alma DURUR (P0001): eski kısıt o değeri reddeder. Önce o satırların kaynağı bilerek düzeltilir (ör. 'pdp'), sonra betik yeniden koşulur; hiçbir veri bu betikte değişmez.
-- ⚠ public._migration_ledger satırı silinmez: CI migration'ı kendiliğinden yeniden uygulamaz; yeniden uygulama elle ve onayla yapılır.
-- Elle koşulur (CI uygulamaz). Önce panelin toplu silme eylemi ve 'manual' yazan panel yolu (varsa) geri alınır; işlev yokken eylem hata döner.
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;

do $g$
declare
  v_say bigint := 0;
begin
  -- Sayım ile kısıt değişimi arasında yeni 'manual' satır girmesin: önce tabloyu kilitle (yazmayı bekletir, okumaya dokunmaz).
  lock table public.venthub_quotes in share row exclusive mode;
  select count(*) into v_say from public.venthub_quotes where source = 'manual';
  if v_say > 0 then
    raise exception 'STS-166 geri alma: venthub_quotes tablosunda source = ''manual'' % satir var; eski kisit bu degeri reddeder. Once kaynaklari bilerek duzeltin.', v_say using errcode = 'P0001';
  end if;
end
$g$;

drop function if exists public.quote_toplu_sil(uuid[]);

alter table public.venthub_quotes drop constraint if exists venthub_quotes_source_check;
alter table public.venthub_quotes
  add constraint venthub_quotes_source_check
  check (source = any (array['pdp'::text, 'cart'::text, 'project'::text])) not valid;
alter table public.venthub_quotes validate constraint venthub_quotes_source_check;

commit;
