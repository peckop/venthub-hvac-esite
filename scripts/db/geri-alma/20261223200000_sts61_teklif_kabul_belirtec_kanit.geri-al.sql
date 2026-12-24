-- STS-61 GERİ ALMA — 20261223200000_sts61_teklif_kabul_belirtec_kanit.sql'i geri alır (elle, tek işlem).
--
-- ÖNKOŞUL: önce kabul/kod uçları (Edge) kapatılmış olmalı; aksi halde uçlar fonksiyon yokken hata verir.
-- VERİ: teklif_kabul_kaniti KANIT ve KİŞİSEL VERİ içerir (depo herkese açıktır). Belirteç/kod ya da buyer_kind verisi doluysa önce depo DIŞINDA dışa aktarın; ardından onay (kanıt SATIRI varsa onay GEÇERSİZDİR, aşağıya bakın):
--   select set_config('sts61.geri_alma_veri_silme_onayi', 'evet', true);   -- `begin;`ten SONRA, aynı oturumda
-- Onay yoksa ve kanıt/belirteç/kod ya da buyer_kind verisi varsa bu dosya HİÇBİR ŞEY yapmadan reddeder (atomik).
-- KANIT SATIRI VARKEN ONAYLA BİLE REDDEDER: kanıt silinerek geri alınmaz (değişmez kayıt; saklama süresi kararı bekliyor). Kanıtlı ortamda
-- geri alma yerine ileri düzeltme migration'ı yazılır; kanıt tablosu ancak ayrıca kararlaştırılan, depo DIŞI bir arşivlemeden sonra boşaltılır.
-- accept_channel = 'link_code' ya da yeni e-posta olayı taşıyan satır varsa onayla bile REDDEDER (eski CHECK onları taşıyamaz): önce o
-- satırların kaderi ayrıca kararlaştırılır.
-- Geri dönen: eski enforce_quote_status_transition (20260826233000 gövdesi, SECURITY INVOKER, hesapsız 'accepted' yeniden kapalı),
-- eski accept_channel ve event CHECK kümeleri, authenticated'ın üç kabul kolonu UPDATE grant'i.
-- UYARI: kolon grant'ini geri vermek istemci kabul kolonlarını yeniden açar; kapı tetiktir (accepted_revision_no / süre kapısı yoktur).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $g$
declare
  v_say bigint := 0;
  v_n bigint;
begin
  if to_regclass('public.teklif_kabul_kaniti') is not null then
    execute 'lock table public.teklif_kabul_kaniti, public.teklif_kabul_belirteci, public.teklif_kabul_kod in access exclusive mode';
    execute 'select count(*) from public.teklif_kabul_kaniti' into v_n;  v_say := v_say + v_n;
    if v_n > 0 then
      raise exception 'STS-61 geri alma: kanit tablosunda % satir var; kanit onayla bile silinmez (ileri duzeltme migration''i yazin)', v_n;
    end if;
    execute 'select count(*) from public.teklif_kabul_belirteci' into v_n;  v_say := v_say + v_n;
    execute 'select count(*) from public.teklif_kabul_kod' into v_n;  v_say := v_say + v_n;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quotes' and column_name = 'buyer_kind') then
    execute 'select count(*) from public.venthub_quotes where buyer_kind is not null' into v_n;  v_say := v_say + v_n;
  end if;
  if v_say > 0 and coalesce(current_setting('sts61.geri_alma_veri_silme_onayi', true), '') <> 'evet' then
    raise exception 'STS-61 geri alma: % satir veri var; veri silme onayi yok (sts61.geri_alma_veri_silme_onayi = evet)', v_say;
  end if;
  if exists (select 1 from public.venthub_quotes where accept_channel = 'link_code') then
    raise exception 'STS-61 geri alma: accept_channel = link_code satiri var; eski CHECK onlari tasiyamaz';
  end if;
  if exists (select 1 from public.quote_email_events where event in ('accept_code_sent', 'accept_recorded', 'accept_request_recorded')) then
    raise exception 'STS-61 geri alma: yeni olay turlu e-posta defteri satiri var; eski CHECK onlari tasiyamaz';
  end if;
end
$g$;

drop trigger if exists trg_teklif_kabul_kaniti_degismez on public.teklif_kabul_kaniti;
drop trigger if exists trg_teklif_kabul_kaniti_truncate on public.teklif_kabul_kaniti;
drop function if exists public.teklif_kabul_kaniti_maskele(uuid, uuid, text, uuid);
drop function if exists public.teklif_kabul_eylem_kaydet(uuid, text, text, text, inet, integer, numeric, text, text, jsonb, text, text, text);
drop function if exists public.teklif_kabul_kod_ver(uuid, text, text, text, text);
drop function if exists public.teklif_kabul_belirtec_ver(uuid, uuid, text, timestamptz);
drop function if exists public.teklif_kabul_kod_kontrol(uuid, text, text);
drop function if exists public.teklif_kabul_kaniti_degismez();
drop table if exists public.teklif_kabul_kaniti;
drop table if exists public.teklif_kabul_kod;
drop table if exists public.teklif_kabul_belirteci;

-- Eski tetik fonksiyonu (20260826233000; INV-QUOTE-1 sözdizimi sözleşmesi aynı).
create or replace function public.enforce_quote_status_transition()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  izinli boolean := false;
begin
  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'requested') then
      raise exception 'giris kilidi: teklif yalnizca draft ya da requested olarak acilabilir (denenen: %)', new.status
        using errcode = 'P0001';
    end if;
    return new;
  end if;

  if old.status = new.status then
    return new;
  end if;

  if old.status = 'requested' and new.status in ('draft', 'rejected') then
    izinli := true;
  end if;
  if old.status = 'draft' and new.status in ('quoted', 'cancelled') then
    izinli := true;
  end if;
  if old.status = 'quoted' and new.status in ('accepted', 'rejected', 'expired', 'superseded', 'cancelled') then
    izinli := true;
  end if;
  if old.status = 'accepted' and new.status in ('converted') then
    izinli := true;
  end if;

  if not izinli then
    raise exception 'gecersiz teklif durum gecisi: % -> %', old.status, new.status
      using errcode = 'P0001';
  end if;

  if new.status in ('accepted', 'converted') and new.user_id is null then
    raise exception 'muhatap kilidi: hesapsiz teklif % durumuna gecemez (cetvel §2.5)', new.status
      using errcode = 'P0001';
  end if;

  if new.status = 'quoted' and (new.valid_until is null or new.currency is null) then
    raise exception 'yayim kapisi: draft -> quoted icin valid_until ve currency zorunlu (cetvel §6/R10)'
      using errcode = 'P0001';
  end if;

  if new.status = 'converted' and new.converted_order_id is null then
    raise exception 'donusum kapisi: converted_order_id olmadan converted yazilamaz (cetvel §10)'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;
alter function public.enforce_quote_status_transition() owner to postgres;
grant execute on function public.enforce_quote_status_transition() to public, anon, authenticated, service_role;

drop function if exists public.teklif_suresi_doldu(timestamptz);
drop function if exists public.teklif_kabul_sinir(text);

alter table public.venthub_quotes drop constraint if exists venthub_quotes_accept_channel_check;
alter table public.venthub_quotes
  add constraint venthub_quotes_accept_channel_check
  check (accept_channel is null or accept_channel in ('site', 'email', 'phone')) not valid;
alter table public.venthub_quotes validate constraint venthub_quotes_accept_channel_check;

alter table public.quote_email_events drop constraint if exists quote_email_events_event_check;
alter table public.quote_email_events
  add constraint quote_email_events_event_check check (event = any (array['request_created', 'quote_published'])) not valid;
alter table public.quote_email_events validate constraint quote_email_events_event_check;

alter table public.venthub_quotes drop constraint if exists venthub_quotes_buyer_kind_ck;
alter table public.venthub_quotes drop column if exists buyer_kind;
alter table public.venthub_quotes drop constraint if exists venthub_quotes_tenant_id_id_uq;

grant update (accepted_at, accept_channel, accepted_revision_no) on public.venthub_quotes to authenticated;

do $g$
begin
  if to_regclass('public.teklif_kabul_kaniti') is not null or to_regclass('public.teklif_kabul_belirteci') is not null then
    raise exception 'STS-61 geri alma: tablolar kaldi';
  end if;
  if to_regprocedure('public.teklif_kabul_eylem_kaydet(uuid,text,text,text,inet,integer,numeric,text,text,jsonb,text,text,text)') is not null then
    raise exception 'STS-61 geri alma: fonksiyonlar kaldi';
  end if;
  if (select prosecdef from pg_proc where oid = 'public.enforce_quote_status_transition()'::regprocedure) then
    raise exception 'STS-61 geri alma: tetik fonksiyonu hala SECURITY DEFINER';
  end if;
  if not has_column_privilege('authenticated', 'public.venthub_quotes', 'accepted_at', 'UPDATE') then
    raise exception 'STS-61 geri alma: accepted_at grant''i donmedi';
  end if;
end
$g$;

commit;
