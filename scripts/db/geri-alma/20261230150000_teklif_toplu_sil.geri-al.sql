-- STS-166 geri alma: quote_toplu_sil işlevi düşer, venthub_quotes_source_check eski kümeye (pdp, cart, project) döner ve quotes_insert politikası ESKİ hâline döner (müşteri kolunda source süzgeci yok).
-- ⚠ Silinmiş tekliflerin kendisi GERİ GELMEZ (silme geri alınamaz); işlevi düşürmek yalnız yeni silmeleri durdurur. Silinenlerin kimlikleri admin_audit_log'da
--   (table_name = 'venthub_quotes', action = 'quote_delete') kalır; denetim satırları silinmez.
-- ⚠ source = 'manual' satır VARSA geri alma DURUR (P0001): eski kısıt o değeri reddeder; betik hiçbir veriyi DEĞİŞTİRMEZ ve kaynağı otomatik düzeltmez. Önce o satırların kimlik listesi KAYDEDİLİR
--   (select id, tenant_id, status, created_at from public.venthub_quotes where source = 'manual'), sonra her satırın akıbeti (kaynak, silme ya da kısıtın korunması) bilinçli ve onayla karara bağlanır; betik ondan sonra yeniden koşulur.
-- ⚠ public._migration_ledger satırı silinmez: CI migration'ı kendiliğinden yeniden uygulamaz; yeniden uygulama elle ve onayla yapılır.
-- Elle koşulur (CI uygulamaz). Önce panelin toplu silme eylemi ve 'manual' yazan panel yolu (varsa) geri alınır; işlev yokken eylem hata döner.
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;

-- Sayım ile kısıt/politika değişimi arasında HİÇBİR yazma girmesin: kilit, işlemin başında ve ilk iş olarak alınır (okumayı da bekletir; lock_timeout 5s sınırı).
lock table public.venthub_quotes in access exclusive mode;

do $g$
declare
  v_say bigint := 0;
begin
  select count(*) into v_say from public.venthub_quotes where source = 'manual';
  if v_say > 0 then
    raise exception 'STS-166 geri alma: venthub_quotes tablosunda source = ''manual'' % satir var; eski kisit bu degeri reddeder. Once kimlik listesini kaydedin, sonra bilincli karar verin.', v_say using errcode = 'P0001';
  end if;
end
$g$;

drop function if exists public.quote_toplu_sil(uuid[]);

alter table public.venthub_quotes drop constraint if exists venthub_quotes_source_check;
alter table public.venthub_quotes
  add constraint venthub_quotes_source_check
  check (source = any (array['pdp'::text, 'cart'::text, 'project'::text])) not valid;
alter table public.venthub_quotes validate constraint venthub_quotes_source_check;

-- quotes_insert: STS-166 öncesi hâl (20261103160000_alt142_perf_advisor_politika_dizin.sql).
drop policy if exists quotes_insert on public.venthub_quotes;
create policy quotes_insert on public.venthub_quotes
  for insert to authenticated
  with check (
    tenant_id = public.jwt_tenant_id()
    and (
      ((select public.is_admin_user()) and status = 'draft')
      or (user_id = (select auth.uid()) and status = 'requested')
    )
  );

commit;
