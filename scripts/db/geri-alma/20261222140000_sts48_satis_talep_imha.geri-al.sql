-- STS-48 GERİ ALMA — 20261222140000_sts48_satis_talep_imha.sql'i geri alır.
--
-- ETKİ: günlük imha DURUR; süresi geçen satis_talep satırları (kişisel veri) saklama süresinin ötesinde birikmeye başlar (KVKK borcu
-- geri gelir). Geri almadan önce imhanın neden sorun çıkardığı yazılmalı; kalıcı çözüm geri alma değil, düzeltmedir.
-- SİLİNEN TALEP SATIRLARI GERİ GELMEZ (imha SİL'dir; yedek kopyalar ayrı bir konudur).
-- Kaldırılanlar: cron işi 'satis-talep-imha', public.satis_talep_imha(integer, integer), public.satis_talep_sil_iletisim(uuid, text, text, boolean),
-- public.satis_talep_imha_gunlugu (yalnız BOŞSA; imha izi kayıttır, doluyken onay ister), satis_talep_saklama_bitis_idx.
-- satis_talep tablosunun kendisine ve STS-46 nesnelerine DOKUNULMAZ (onların geri alması STS-46 dosyasındadır).
-- Günlük doluysa önce gerekirse depo DIŞINA aktarın (sayılardan ibaret, kişisel veri değil); ardından onay verin:
--   select set_config('sts48.geri_alma_gunluk_silme_onayi', 'evet', true);   -- `begin;`ten SONRA, aynı oturumda
-- Onay yoksa ve günlükte satır varsa bu dosya HİÇBİR ŞEY yapmadan reddeder (atomik).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $cron$
begin
  if to_regprocedure('cron.unschedule(text)') is not null then
    perform cron.unschedule('satis-talep-imha')
      where exists (select 1 from cron.job where jobname = 'satis-talep-imha');
  end if;
end;
$cron$;

do $g$
declare
  v_say bigint;
begin
  if to_regclass('public.satis_talep_imha_gunlugu') is not null then
    -- sayımla silme arasında yeni satır girmesin (LOCK TABLE'ın IF EXISTS biçimi yok; koşul burada)
    execute 'lock table public.satis_talep_imha_gunlugu in access exclusive mode';
    execute 'select count(*) from public.satis_talep_imha_gunlugu' into v_say;
    if v_say > 0 and coalesce(current_setting('sts48.geri_alma_gunluk_silme_onayi', true), '') <> 'evet' then
      raise exception 'STS-48 geri alma: satis_talep_imha_gunlugu tablosunda % satir var; silme onayi yok (sts48.geri_alma_gunluk_silme_onayi = evet)', v_say;
    end if;
  end if;
end
$g$;

drop function if exists public.satis_talep_imha(integer, integer);
drop function if exists public.satis_talep_sil_iletisim(uuid, text, text, boolean);
drop table if exists public.satis_talep_imha_gunlugu;
drop index if exists public.satis_talep_saklama_bitis_idx;

do $g$
begin
  if to_regclass('public.satis_talep_imha_gunlugu') is not null then
    raise exception 'STS-48 geri alma: satis_talep_imha_gunlugu kaldi';
  end if;
  if to_regprocedure('public.satis_talep_imha(integer,integer)') is not null then
    raise exception 'STS-48 geri alma: satis_talep_imha kaldi';
  end if;
  if to_regprocedure('public.satis_talep_sil_iletisim(uuid,text,text,boolean)') is not null then
    raise exception 'STS-48 geri alma: satis_talep_sil_iletisim kaldi';
  end if;
end
$g$;

commit;
