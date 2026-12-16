-- ALT-313 P3 geri alma — 20261216110000_katalog_tazeleme_kuyrugu.sql. ELLE, tek işlem, CASCADE YOK.
--
-- NE GERİ ALINIR: pg_cron işi 'katalog-tazeleme-bosalt', 24 tablodaki 48 tetik (katalog_tazeleme_kuyrugu_ekle_tg ve _guncelle_tg) ile
-- katalog_kategori_sss'teki DELETE tetiği (katalog_tazeleme_kuyrugu_sil_tg), dört fonksiyon (katalog_tazeleme_kuyrukla, _bosalt, _durum,
-- _yeniden_silahlandir) ve katalog_tazeleme_kuyrugu tablosu. NE KALIR: katalog tabloları ve verileri, Vault sırları (supabase_webhook_secret,
-- yeni_site_webhook_url), eski sitenin handle_supabase_webhook tetikleri.
--
-- ⚠ ETKİ: geri alındıktan sonra katalog yazımı yeni sitenin sayfalarını TAZELEMEZ (24 saatlik ISR ömrü ya da elle derleme kalır).
-- ⚠ VERİ: kuyrukta satır varsa (bekleyen tazelemeler) bu dosya işlemi DURDURUR; önce kuyruğun boşaldığı doğrulanır (select public.katalog_tazeleme_durum();)
--   ya da kayıp bilinçli kabul edilir: `set local katalog_tazeleme.geri_alma_veri_silme_onayi = 'evet';` (bu dosya `begin;` ile açılır; onay satırı
--   `begin;`ten SONRA, ön-guard'dan ÖNCE aynı oturumda yazılır; ya da psql -v ile `select set_config('katalog_tazeleme.geri_alma_veri_silme_onayi', 'evet', true);`).
-- Geri alma sonrası: şema tabanı yeniden üretilir (INV-TABAN-TAZE-1, sema-tabani-uret.yml) ve src/types/database.types.ts güncellenir (URUN).
-- Geçiş günü kitabındaki iki satır (Vault URL kopyası ve cron işi) bu dosyayla birlikte geri çekilir.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $geri_on$
declare
  v_say bigint;
begin
  if to_regclass('public.katalog_tazeleme_kuyrugu') is not null then
    select count(*) into v_say from public.katalog_tazeleme_kuyrugu;
    if v_say > 0 and coalesce(current_setting('katalog_tazeleme.geri_alma_veri_silme_onayi', true), '') <> 'evet' then
      raise exception 'ALT-313 geri alma: kuyrukta % satir var (bekleyen tazeleme); veri silme onayi yok (katalog_tazeleme.geri_alma_veri_silme_onayi = evet)', v_say;
    end if;
  end if;
end
$geri_on$;

-- 1) pg_cron işi (guard'lı: pg_cron yoksa atlanır).
do $geri_cron$
begin
  if to_regprocedure('cron.unschedule(text)') is not null
     and to_regclass('cron.job') is not null
     and exists (select 1 from cron.job j where j.jobname = 'katalog-tazeleme-bosalt') then
    perform cron.unschedule('katalog-tazeleme-bosalt');
  end if;
end
$geri_cron$;

-- 2) Tetikler: liste migration'daki v_tablolar ile AYNIDIR (eşlik kapısı ikisini karşılaştırır).
do $geri_tetik$
declare
  v_tablolar constant text[] := array[
    'katalog_model',
    'katalog_aile',
    'katalog_ust_aile',
    'katalog_kategori',
    'katalog_marka',
    'uygulama_alani',
    'uygulama_mahal',
    'icerik_yazi',
    'katalog_model_gorsel',
    'katalog_model_kademe',
    'katalog_kategori_sss',
    'katalog_kategori_baglanti',
    'katalog_kategori_aile_baglanti',
    'katalog_aile_uygulama',
    'icerik_yazi_aile',
    'uygulama_kumesi',
    'uygulama_bolumu',
    'uygulama_bolum_kalemi',
    'uygulama_mahal_parca',
    'katalog_ozellik',
    'katalog_ozellik_deger',
    'katalog_ozellik_grup',
    'icerik_yasal',
    'vitrin_ayari'
  ];
  v_tablo text;
begin
  foreach v_tablo in array v_tablolar loop
    execute format('drop trigger if exists katalog_tazeleme_kuyrugu_ekle_tg on public.%I', v_tablo);
    execute format('drop trigger if exists katalog_tazeleme_kuyrugu_guncelle_tg on public.%I', v_tablo);
  end loop;
end
$geri_tetik$;

drop trigger if exists katalog_tazeleme_kuyrugu_sil_tg on public.katalog_kategori_sss;

-- 3) Fonksiyonlar (tetikler kalktıktan sonra).
drop function if exists public.katalog_tazeleme_bosalt();
drop function if exists public.katalog_tazeleme_durum();
drop function if exists public.katalog_tazeleme_yeniden_silahlandir();
drop function if exists public.katalog_tazeleme_kuyrukla();

-- 4) Tablo (indeks, kısıt ve kimlik sırası birlikte düşer). CASCADE YOK.
drop table if exists public.katalog_tazeleme_kuyrugu;

commit;
