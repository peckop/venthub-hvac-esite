-- STS-81 GERİ ALMA — 20261224150000_sts81_satis_talep_pazarlama_izni.sql'i geri alır.
--
-- ÖNKOŞUL: önce pazarlama iznini yazan uç ve onu okuyan kod kaldırılmış olmalı; aksi halde uç kolon yokken hata verir.
-- VERİ: izin kanıtı (pazarlama_izni = true ya da geri alınmış satırlar) kolonlarla birlikte SİLİNİR ve geri getirilemez. Böyle satır varsa önce depo DIŞINDA
-- dışa aktarın; ardından onay verin:
--   select set_config('sts81.geri_alma_veri_silme_onayi', 'evet', true);   -- `begin;`ten SONRA, aynı oturumda
-- Onay yoksa ve izni true olan ya da geri alınmış (pazarlama_izni_geri_alindi_at dolu) satır varsa bu dosya HİÇBİR ŞEY yapmadan reddeder (atomik).
-- Yalnız hiç izin verilmemiş satırlar için onay gerekmez (kolonlarda saklanan bilgi varsayılan değerdir).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $g$
declare
  v_say bigint := 0;
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'satis_talep' and column_name = 'pazarlama_izni'
  ) then
    -- sayımla silme arasında yeni satır girmesin
    execute 'lock table public.satis_talep in access exclusive mode';
    execute 'select count(*) from public.satis_talep where pazarlama_izni or pazarlama_izni_geri_alindi_at is not null' into v_say;
    if v_say > 0 and coalesce(current_setting('sts81.geri_alma_veri_silme_onayi', true), '') <> 'evet' then
      raise exception 'STS-81 geri alma: satis_talep tablosunda % izinli ya da geri alinmis satir var; veri silme onayi yok (sts81.geri_alma_veri_silme_onayi = evet)', v_say;
    end if;
  end if;
end
$g$;

alter table public.satis_talep drop constraint if exists satis_talep_pazarlama_izni_kanit_ck;
alter table public.satis_talep drop constraint if exists satis_talep_pazarlama_izni_surum_ck;
alter table public.satis_talep drop constraint if exists satis_talep_pazarlama_izni_dil_ck;
alter table public.satis_talep drop column if exists pazarlama_izni;
alter table public.satis_talep drop column if exists pazarlama_izni_at;
alter table public.satis_talep drop column if exists pazarlama_izni_metin_surumu;
alter table public.satis_talep drop column if exists pazarlama_izni_dil;
alter table public.satis_talep drop column if exists pazarlama_izni_geri_alindi_at;

do $g$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'satis_talep' and column_name like 'pazarlama_izni%'
  ) then
    raise exception 'STS-81 geri alma: pazarlama_izni kolonlari kaldi';
  end if;
  if exists (select 1 from pg_constraint where conname like 'satis_talep_pazarlama_izni%') then
    raise exception 'STS-81 geri alma: pazarlama_izni kisitlari kaldi';
  end if;
end
$g$;

commit;
