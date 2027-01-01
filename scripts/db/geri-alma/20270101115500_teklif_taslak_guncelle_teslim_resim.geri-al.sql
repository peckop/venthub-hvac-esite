-- STS-175 (Dosya 1a) geri alma — 20270101115500_teklif_taslak_guncelle_teslim_resim.sql. ELLE, tek işlem. CI uygulamaz; public._migration_ledger satırı silinmez (elle yönetilir).
--
-- NE GERİ ALINIR: yeni aşırı yükleme quote_manual_taslak_olustur(jsonb, jsonb, uuid), quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid) , üç kalem sürüm tetiği (trg_quote_items_surum_ekle/guncelle/sil) ve tetik işlevi quote_items_baslik_surumu() ve üç iç yardımcı (quote_manual_baslik_dogrula,
-- quote_manual_kalem_dogrula, quote_manual_tarih_coz) düşer; iki kısıt ve üç kolon (venthub_quotes.teslim_tarihi, venthub_quotes.resimleri_gizle, venthub_quote_items.teslim_tarihi) düşer.
-- ESKİ İKİ PARAMETRELİ quote_manual_taslak_olustur(jsonb, jsonb) bu dosyada hiç değişmediği için DOKUNULMAZ; yerinde değilse betik DURUR (yoksa elle teklif açan hiçbir işlev kalmazdı).
-- group_label kolonu bu migration'a ait değildir (20260826233000): DÜŞMEZ; yalnız yazım yolu (yeni aşırı yükleme) gider.
--
-- ⚠ VERİ KAYBI GUARD'I: üç kolondan biri DOLU satır taşıyorsa betik DURUR, hiçbir şey değişmez (tüm betik tek işlem). Önce yedek:
--   select id, teslim_tarihi, resimleri_gizle from public.venthub_quotes where teslim_tarihi is not null or resimleri_gizle is not null;
--   select id, quote_id, teslim_tarihi from public.venthub_quote_items where teslim_tarihi is not null;
-- sonra (işletme kararıyla) o değerler NULL'lanır ve betik yeniden koşulur. Değer UYDURULMAZ.
-- ⚠ SIRA: bu betik 1a'nın betiğidir; Dosya 1b-1, 1b-2 ve Dosya 2 uygulanmışsa ÖNCE onların geri alma betikleri koşulur (ters sıra: 2 → 1b-2 → 1b-1 → 1a) ve yeni imzaları ya da güncelleme işlevini çağıran
-- site kodu geri alınır; aksi hâlde site PGRST202 alır. Dosya 2 eski iki parametreli imzayı düşürmüşse bu betik eski imza guard'ında durur.
-- İdempotent: ikinci koşu (her şey zaten geri alınmış) hatasız biter.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- Sayım ile kolon düşürme arasında yeni yazım girmesin: iki tablo sayımdan ÖNCE kilitlenir (kilit işlem sonuna kadar; lock_timeout 5 sn aşılırsa betik düşer).
lock table public.venthub_quotes, public.venthub_quote_items in access exclusive mode;

do $geri_on$
declare
  v_say bigint := 0;
  v_toplam bigint := 0;
begin
  if to_regprocedure('public.quote_manual_taslak_olustur(jsonb, jsonb)') is null then
    raise exception 'STS-175 geri alma: eski quote_manual_taslak_olustur(jsonb, jsonb) yok; once o imza geri getirilmeli (aksi hâlde elle teklif acan islev kalmaz)' using errcode = 'P0001';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quotes' and column_name = 'teslim_tarihi') then
    execute 'select count(*) from public.venthub_quotes where teslim_tarihi is not null' into v_say;
    v_toplam := v_toplam + v_say;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quotes' and column_name = 'resimleri_gizle') then
    execute 'select count(*) from public.venthub_quotes where resimleri_gizle is not null' into v_say;
    v_toplam := v_toplam + v_say;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quote_items' and column_name = 'teslim_tarihi') then
    execute 'select count(*) from public.venthub_quote_items where teslim_tarihi is not null' into v_say;
    v_toplam := v_toplam + v_say;
  end if;
  if v_toplam > 0 then
    raise exception 'STS-175 geri alma durdu: % dolu teslim_tarihi/resimleri_gizle degeri var (veri kaybi); once yedekleyin ve NULL''layin (betik basligi)', v_toplam using errcode = 'P0001';
  end if;
end
$geri_on$;

drop trigger if exists trg_quote_items_surum_ekle on public.venthub_quote_items;
drop trigger if exists trg_quote_items_surum_guncelle on public.venthub_quote_items;
drop trigger if exists trg_quote_items_surum_sil on public.venthub_quote_items;
drop function if exists public.quote_items_baslik_surumu();
drop function if exists public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid);
drop function if exists public.quote_manual_taslak_olustur(jsonb, jsonb, uuid);
drop function if exists public.quote_manual_baslik_dogrula(jsonb, uuid, uuid, text, boolean);
drop function if exists public.quote_manual_kalem_dogrula(jsonb, uuid, text);
drop function if exists public.quote_manual_tarih_coz(jsonb, text, text);

alter table public.venthub_quotes drop constraint if exists venthub_quotes_teslim_tarihi_ck;
alter table public.venthub_quote_items drop constraint if exists venthub_quote_items_teslim_tarihi_ck;
alter table public.venthub_quotes drop column if exists teslim_tarihi;
alter table public.venthub_quotes drop column if exists resimleri_gizle;
alter table public.venthub_quote_items drop column if exists teslim_tarihi;

do $geri_son$
declare
  v_say int;
begin
  select count(*)::int into v_say from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('quote_items_baslik_surumu', 'quote_manual_taslak_guncelle', 'quote_manual_baslik_dogrula', 'quote_manual_kalem_dogrula', 'quote_manual_tarih_coz');
  if v_say <> 0 then
    raise exception 'STS-175 geri alma son-guard: % islev hala duruyor', v_say using errcode = 'P0001';
  end if;
  if to_regprocedure('public.quote_manual_taslak_olustur(jsonb, jsonb, uuid)') is not null or to_regprocedure('public.quote_manual_taslak_olustur(jsonb, jsonb)') is null then
    raise exception 'STS-175 geri alma son-guard: quote_manual_taslak_olustur imzalari beklenmeyen' using errcode = 'P0001';
  end if;
  select count(*)::int into v_say from information_schema.columns
   where table_schema = 'public' and ((table_name = 'venthub_quotes' and column_name in ('teslim_tarihi', 'resimleri_gizle')) or (table_name = 'venthub_quote_items' and column_name = 'teslim_tarihi'));
  if v_say <> 0 then
    raise exception 'STS-175 geri alma son-guard: % kolon hala duruyor', v_say using errcode = 'P0001';
  end if;
end
$geri_son$;

commit;
