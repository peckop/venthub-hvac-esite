-- STS-48 GERİ ALMA — 20261222140000_sts48_satis_talep_imha.sql'i geri alır.
--
-- ETKİ: günlük imha DURUR; süresi geçen satis_talep satırları (kişisel veri) saklama süresinin ötesinde birikmeye başlar (KVKK borcu
-- geri gelir). Geri almadan önce imhanın neden sorun çıkardığı yazılmalı; kalıcı çözüm geri alma değil, düzeltmedir.
-- SİLİNEN TALEP SATIRLARI GERİ GELMEZ (imha SİL'dir; yedek kopyalar ayrı bir konudur).
-- Kaldırılanlar: cron işi 'satis-talep-imha', public.satis_talep_imha(integer, integer, numeric),
-- public.satis_talep_sil_iletisim(uuid, text, text, boolean, integer, uuid, uuid), public.satis_talep_imha_gunlugu ve public.satis_talep_silme_gunlugu
-- (ikisi yalnız BOŞSA; iz kayıttır, doluyken onay ister), satis_talep_saklama_bitis_idx.
-- satis_talep tablosunun kendisine ve STS-46 nesnelerine DOKUNULMAZ (onların geri alması STS-46 dosyasındadır).
-- Günlük tabloları doluysa (sayılardan ibaret, kişisel veri değil) onay verin, AYNI OTURUMDA bu dosyayı koşmadan ÖNCE:
--   select set_config('sts48.geri_alma_gunluk_silme_onayi', 'evet', false);   -- false = oturum düzeyi
-- (is_local = true OLMAZ: bu dosya kendi `begin;`ini açar; `begin;`ten ÖNCE verilen yerel ayar işlem bitince düşer, SONRA verilen ise
-- dosyayı bölmeyi gerektirir. Oturum düzeyi ayar ikisini de aşar.) Koşumdan sonra: reset sts48.geri_alma_gunluk_silme_onayi;
-- Onay yoksa ve günlüklerde satır varsa bu dosya HİÇBİR ŞEY yapmadan reddeder (atomik; cron kaldırma da geri döner).
-- Son denetim: cron işi KALMAMIŞ olmalı; kaldıysa dosya düşer.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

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
  v_say bigint := 0;
  v_n   bigint;
begin
  -- sayımla silme arasında yeni satır girmesin (LOCK TABLE'ın IF EXISTS biçimi yok; koşul burada)
  if to_regclass('public.satis_talep_imha_gunlugu') is not null then
    execute 'lock table public.satis_talep_imha_gunlugu in access exclusive mode';
    execute 'select count(*) from public.satis_talep_imha_gunlugu' into v_n;
    v_say := v_say + v_n;
  end if;
  if to_regclass('public.satis_talep_silme_gunlugu') is not null then
    execute 'lock table public.satis_talep_silme_gunlugu in access exclusive mode';
    execute 'select count(*) from public.satis_talep_silme_gunlugu' into v_n;
    v_say := v_say + v_n;
  end if;
  if v_say > 0 and coalesce(current_setting('sts48.geri_alma_gunluk_silme_onayi', true), '') <> 'evet' then
    raise exception 'STS-48 geri alma: gunluk tablolarinda (imha + silme) toplam % satir var; silme onayi yok (sts48.geri_alma_gunluk_silme_onayi = evet)', v_say;
  end if;
end
$g$;

drop function if exists public.satis_talep_imha(integer, integer, numeric);
drop function if exists public.satis_talep_sil_iletisim(uuid, text, text, boolean, integer, uuid, uuid);
drop table if exists public.satis_talep_imha_gunlugu;
drop table if exists public.satis_talep_silme_gunlugu;
drop index if exists public.satis_talep_saklama_bitis_idx;

do $g$
begin
  if to_regclass('public.satis_talep_imha_gunlugu') is not null then
    raise exception 'STS-48 geri alma: satis_talep_imha_gunlugu kaldi';
  end if;
  if to_regclass('public.satis_talep_silme_gunlugu') is not null then
    raise exception 'STS-48 geri alma: satis_talep_silme_gunlugu kaldi';
  end if;
  if to_regprocedure('public.satis_talep_imha(integer,integer,numeric)') is not null then
    raise exception 'STS-48 geri alma: satis_talep_imha kaldi';
  end if;
  if to_regprocedure('public.satis_talep_sil_iletisim(uuid,text,text,boolean,integer,uuid,uuid)') is not null then
    raise exception 'STS-48 geri alma: satis_talep_sil_iletisim kaldi';
  end if;
  -- ayrı iç `if`: tek ifadede olsaydı cron şeması yokken çözümleme daha dal seçilmeden düşerdi
  if to_regclass('cron.job') is not null then
    if exists (select 1 from cron.job where jobname = 'satis-talep-imha') then
      raise exception 'STS-48 geri alma: cron isi satis-talep-imha kaldi';
    end if;
  end if;
end
$g$;

commit;
