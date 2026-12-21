-- OPS-780 / ALT-332 — Disk IO bütçesi tükenmesine karşı iki küçük yük azaltma (Recep onaylı, 21 Aralık 2026).
--
-- NİÇİN (ölçüldü, 21 Aralık 2026, yalnız salt okuma):
--   · Disk 20 Aralık 14Z'den beri kısık: checkpoint 4 tampon (32 KB) yazarken write süresi 8-60 sn (normal 0,4 sn).
--   · katalog-tazeleme-bosalt dakikada bir koşuyor (günde 1440 koşu); 24 saatte 267'si "job startup timeout" ile düştü,
--     bir koşu 10-11 sn'ye çıktı. Her koşu cron.job_run_details'e satır ve WAL yazar.
--   · supabase_realtime yayınında yalnız client_errors ve error_groups var (migration 20250908_enable_realtime_error_tables).
--     DİKKAT: iki admin sayfası bu tablolara abone (src/views/admin/ErrorGroupsTableBody.tsx, ErrorsTableBody.tsx; 400 ms
--     debounce'lu yeniden yükleme). Yayından çıkınca bu iki sayfa canlı yenilenmez; sayfa ve hata yazımı çalışır.
--
-- NE YAPAR (üç adım, hepsi tekrar koşulabilir):
--   1) client_errors ve error_groups supabase_realtime yayınından çıkarılır (yayın ya da tablo yoksa dokunmaz).
--   2) katalog-tazeleme-bosalt 10 dakikada bir koşar (cron.alter_job; iş ya da pg_cron yoksa uyarı verir, düşmez).
--      arama-kuyrugu-bosalt DEĞİŞMEZ.
--   3) cron.job_run_details'te 7 günden eski satırlar silinir (kısıtlı DELETE; tablo yoksa atlanır).
--      cron.log_run DEĞİŞTİRİLMEZ (ALTER SYSTEM gerektirir).
--
-- GERİ ALMA (elle, bu dosyanın sonundaki yorum bloğu): yayına iki tabloyu geri ekle, işi '* * * * *' yap.
-- Silinen job_run_details satırları geri gelmez (günlük kaydıdır, iş mantığı kullanmaz).
--
-- BEDEL: katalog tazelemesi (vitrin önbelleği) en kötü 10 dakika gecikir; kapı zaten 60 sn sessizlik + 10 dk azami bekleme
-- uygular (katalog_tazeleme_bosalt), yani toplu yazımda gecikme 10 dk'ya yakın sürebilir.

begin;

-- 1) Realtime yayını -------------------------------------------------------------------------------------------------
do $realtime$
declare
  v_tablo text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice '[OPS-780] supabase_realtime yayini yok: atlandi';
    return;
  end if;
  foreach v_tablo in array array['client_errors', 'error_groups'] loop
    if exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_tablo
    ) then
      execute format('alter publication supabase_realtime drop table public.%I', v_tablo);
    end if;
  end loop;
end
$realtime$;

-- 2) Tazeleme işi 10 dakikada bir ------------------------------------------------------------------------------------
do $cron$
declare
  v_id bigint;
begin
  if to_regprocedure('cron.alter_job(bigint,text,text,text,text,boolean)') is null then
    raise warning '[OPS-780] pg_cron/cron.alter_job YOK: katalog-tazeleme-bosalt sikligi degismedi';
    return;
  end if;
  select j.jobid into v_id from cron.job j where j.jobname = 'katalog-tazeleme-bosalt';
  if v_id is null then
    raise warning '[OPS-780] katalog-tazeleme-bosalt isi YOK: siklik degismedi';
    return;
  end if;
  perform cron.alter_job(v_id, schedule := '*/10 * * * *');
end
$cron$;

-- 3) Eski cron günlüğü (7 günden eski) -------------------------------------------------------------------------------
do $temizle$
begin
  if to_regclass('cron.job_run_details') is not null then
    delete from cron.job_run_details where end_time < now() - interval '7 days';
  end if;
end
$temizle$;

commit;

-- GERİ ALMA (elle koşulur, migration değildir):
--   alter publication supabase_realtime add table public.client_errors, public.error_groups;
--   select cron.alter_job((select jobid from cron.job where jobname = 'katalog-tazeleme-bosalt'), schedule := '* * * * *');
