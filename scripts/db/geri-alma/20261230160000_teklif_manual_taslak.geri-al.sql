-- STS-130 PR-B geri alma: quote_manual_taslak_olustur işlevi düşer; trg_notify_quote_request_created tetiği WHEN'siz eski tanımına (20261115213000 ve baseline ile aynı), notify_quote_request_created
-- gövdesi 'manual' süzgecinden ÖNCEKİ hâline döner. Açılmış source = 'manual' taslaklara DOKUNMAZ (silinmez, kaynağı değişmez): onlar #4144'ün quote_toplu_sil işleviyle silinir ya da kalır.
-- ⚠ SIRA: önce PR-C (ekran bağlantısı) geri alınır; sonra bu betik; sonra (gerekirse) #4144'ün geri alması (source kısıtı 'manual' satır barındırdıkça düşmez).
-- ⚠ Bu betik koşunca 'manual' kaynaklı YENİ bir satır eklenirse (başka bir yoldan) talep bildirimi yeniden tetiklenir ve ileti denenir; bu yüzden işlev önce düşer ve yazan yol kapanmış olmalıdır.
-- ⚠ Edge süzgeci (supabase/functions/quote-notification-webhook/index.ts) bu betikle gitmez: yalnız git revert ile döner; revert master'a girince deploy-functions kendiliğinden tetiklenir. Süzgeç kalsa da zararsızdır.
-- ⚠ Süzgeç, 'manual' satırlar ve yazma yolu (işlev, PR-C ekranı) DURDUKÇA bu betik ÇALIŞTIRILMAZ: tetik süzgeçsiz kurulur, kalan 'manual' satır ya da yazan yol ileti ürettirir.
-- ⚠ public._migration_ledger satırı silinmez: CI migration'ı kendiliğinden yeniden uygulamaz; yeniden uygulama elle ve onayla yapılır.
-- Elle koşulur (CI uygulamaz).
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;

drop function if exists public.quote_manual_taslak_olustur(jsonb, jsonb);

-- Gövde: 20261115213000_webhook_gonderen_imzali_base64.sql ile birebir (süzgeçsiz).
create or replace function public.notify_quote_request_created()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault'
as $function$
declare
  webhook_url text;
  webhook_secret text;
  req_id bigint;
  v_govde jsonb;
  v_olay text;
  v_zaman text;
  v_imza text;
begin
  -- Vault'tan okunur (SECURITY DEFINER erişimi var). Düz metin sır KOYULMAZ:
  -- fonksiyon gövdesi pg_proc'ta okunabilir olduğu için sır oraya yazılamaz (#584 dersi).
  select decrypted_secret into webhook_secret
  from vault.decrypted_secrets
  where name = 'quote_webhook_secret'
  limit 1;

  select decrypted_secret into webhook_url
  from vault.decrypted_secrets
  where name = 'quote_webhook_url'
  limit 1;

  if webhook_secret is null or webhook_secret = '' or webhook_url is null or webhook_url = '' then
    raise warning '[notify_quote_request_created] Vault kaydi eksik (quote_webhook_secret/url) — bildirim ATLANDI, teklif kaydi %s korundu', new.id;
    return new;
  end if;

  v_govde := jsonb_build_object('quote_id', new.id, 'record', to_jsonb(new));
  v_olay := gen_random_uuid()::text;
  v_zaman := (extract(epoch from now()) * 1000)::bigint::text;
  v_imza := encode(
    extensions.hmac(v_zaman || '.' || v_olay || '.' || v_govde::text, webhook_secret, 'sha256'),
    'base64'
  );

  select net.http_post(
    url := webhook_url,
    body := v_govde,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-signature', v_imza,
      'x-timestamp', v_zaman,
      'x-event-id', v_olay
    ),
    timeout_milliseconds := 5000
  ) into req_id;

  return new;
end;
$function$;

drop trigger if exists trg_notify_quote_request_created on public.venthub_quotes;
create trigger trg_notify_quote_request_created
  after insert on public.venthub_quotes
  for each row
  execute function public.notify_quote_request_created();

commit;
