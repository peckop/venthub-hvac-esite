-- STS-46 PR-A GERİ ALMA — 20261222100000_sts46_satis_talep.sql'i geri alır.
--
-- ÖNKOŞUL: önce Edge `satis-talep-guest` (PR-B) kaldırılmış ve site gönderim bayrağı kapatılmış olmalı; aksi halde tablo yokken
-- uç 503 döner.
-- VERİ: satis_talep KİŞİSEL VERİ içerir ve depo herkese açıktır. Tablo doluysa önce depo DIŞINDA dışa aktarın; ardından onay verin:
--   select set_config('sts46.geri_alma_veri_silme_onayi', 'evet', true);   -- `begin;`ten SONRA, aynı oturumda
-- Onay yoksa ve tabloda satır varsa bu dosya HİÇBİR ŞEY yapmadan reddeder (atomik).
-- firma_ayar('teklif').talep_saklama_ay anahtarı da kaldırılır (satır kendisi kalır; başka anahtarlar olabilir).
-- Mevcut erp_* fonksiyonlarına dokunulmadığı için onlar geri alınmaz.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $g$
declare
  v_say bigint;
begin
  if to_regclass('public.satis_talep') is not null then
    -- sayımla silme arasında yeni satır girmesin (LOCK TABLE'ın IF EXISTS biçimi yok; koşul burada)
    execute 'lock table public.satis_talep in access exclusive mode';
    execute 'select count(*) from public.satis_talep' into v_say;
    if v_say > 0 and coalesce(current_setting('sts46.geri_alma_veri_silme_onayi', true), '') <> 'evet' then
      raise exception 'STS-46 geri alma: satis_talep tablosunda % satir var; veri silme onayi yok (sts46.geri_alma_veri_silme_onayi = evet)', v_say;
    end if;
  end if;
end
$g$;

drop table if exists public.satis_talep;
drop function if exists public.erp_yetki_alan_k(text, text);

update public.firma_ayar
   set deger = deger - 'talep_saklama_ay'
 where alan = 'teklif' and deger -> 'talep_saklama_ay' = '24'::jsonb; -- yalnız tohum değeri; yöneticinin girdiği başka değer kalır

do $g$
begin
  if to_regclass('public.satis_talep') is not null then
    raise exception 'STS-46 geri alma: satis_talep kaldi';
  end if;
  if to_regprocedure('public.erp_yetki_alan_k(text,text)') is not null then
    raise exception 'STS-46 geri alma: erp_yetki_alan_k kaldi';
  end if;
end
$g$;

commit;
