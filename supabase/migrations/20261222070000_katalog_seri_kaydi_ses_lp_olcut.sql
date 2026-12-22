-- ALT-356 (KTL-173 / KTL-171 / KTL-178) · KATALOG: seri sayfası için şema: katalog_aile.seri_kaydi + katalog_aile.olcu_cizimi + katalog_model_kademe.ses_lp_mesafe_m / ses_lp_olcut
--
-- ════════════════════════════════════════════════════════════════════════
-- NİÇİN
-- ════════════════════════════════════════════════════════════════════════
-- Yeni sitenin seri sayfası (hangisi bana göre, yapısı ve parçaları, aksesuarlar, ayrıntılar, SSS blokları, seri düzeyi ses etiketi) bugün bir şema yeri bulamıyor.
-- Seri düzeyi içerik tek jsonb kolonda tutulur (`seri_kaydi`); kademe ses ölçümünün KOŞULU (kaç metrede, nasıl elde edildi) ise ölçülen değerin yanında iki küçük kolondur.
--
-- ════════════════════════════════════════════════════════════════════════
-- NE YAPAR (tek işlem, idempotent; tablo yeniden yazılmaz: null varsayılanlı kolon ekleme meta-veri değişikliğidir)
-- ════════════════════════════════════════════════════════════════════════
--  1) katalog_aile.seri_kaydi jsonb NULL. CHECK: null ya da nesne ve metin boyutu ≤ 65536 bayt (kaba biçim ve şişme kapısı; blok yapısını Katalog betiği doğrular).
--  2) katalog_model_kademe.ses_lp_mesafe_m numeric(3,1) NULL. CHECK: null ya da > 0 (numeric(3,1) üst sınırı 99,9 m'dir).
--  3) katalog_model_kademe.ses_lp_olcut text NULL. CHECK: null ya da 'olculen' | 'hesaplanan' | 'turetilen'.
--  3b) katalog_aile.olcu_cizimi jsonb NULL (KTL-178: seri başına ölçü çizimi ve harf → mm tablosu; Katalog paketi 87 seri, en büyük ~12 KB). CHECK: null ya da nesne ve metin boyutu ≤ 65536 bayt.
--  4) Okuma: katalog tabloları tablo düzeyi SELECT'ten çıkarılıp kolon düzeyi SELECT'le açıldı (katalog_yukle_m2 §11). Yeni kolon anon ve authenticated için OKUNAMAZ olur, bu yüzden
--     dört kolona AÇIK `grant select (...)` verilir; satır görünürlüğü RLS'tedir (yayında ve zincir yayında) ve DEĞİŞMEZ. Yazma hakkı verilmez (yazım yalnız katalog_yukle).
--  5) Paket yazıcısı: katalog_tablo_kurali P (paket) listeleri genişler: katalog_aile `seri_kaydi,olcu_cizimi`, katalog_model_kademe `ses_lp_mesafe_m,ses_lp_olcut`. Y (panel) listesi DEĞİŞMEZ; yani panel bu
--     kolonları yazamaz. Gövde kopyalanmaz; canlıdaki tanımda üç dize değiştirilir (KTL-151/154 yöntemi), her dize tam 1 kez bulunmazsa migration düşer.
--
-- ÖLÇÜLEN (canlı, salt okuma, 22 Aralık 2026): katalog_aile 105 satır, katalog_model_kademe 759 satır; yeni kolonlar NULL olduğundan CHECK'ler mevcut satırlarda trivial doğrudur.
--   katalog_isle ve katalog_satir_dogrula kolon adı SABİT TUTMAZ (kural tablosu + jsonb_populate_record): yeni kolonlar yalnız kural tablosundan geçer. Tazeleme tetikleri
--   (AFTER INSERT / AFTER UPDATE WHEN to_jsonb(new)-'updated_at' farklı) yeni kolonları kendiliğinden kapsar; tetik ve işlev değişmez.
--
-- ETKİ ve SINIR: paket satırı bu kolonları göndermedikçe değerleri DEĞİŞMEZ (katalog_isle yalnız gelen kolonları günceller). Veri yazılmaz. Webhook/ISR: aile ve kademe satırı güncellemesi
--   mevcut kurallarla tazelenir (apps/site/lib/tazeleme/esleme.ts); seri sayfasının kademe ses kolonlarını yeni kolonlardan da okumasının tazeleme bağı o PR'ın (Ürün) işidir.
--
-- TİP DOSYASI: src/types/database.types.ts (URUN alanı) KOLON ekler (Row/Insert/Update); canlıdan üretilir, migration inmeden üretilemez. Sıra: sahibine haber → merge → uygulama yeşil →
--   `pnpm supabase:gen` PR'ı aynı gün. ŞEMA TABANI: birleşmeden sonra sema-tabani-uret.yml ile aynı gün (INV-TABAN-TAZE-1).
-- KURAL 13: merge = prod'a otomatik uygulama; yalnız Recep onayıyla birleşir.
-- GERİ ALMA: scripts/db/geri-alma/20261222070000_katalog_seri_kaydi_ses_lp_olcut.geri-al.sql (kolonlar düşer; DOLU veri varsa önce yedek alınır).
-- Cetvel: docs/standards/migration-safety-standard.md · docs/standards/pim-hatti-standard.md (§3 kolon sahipliği) · docs/standards/rendering-cache-standard.md

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- 1) Kolonlar (meta-veri değişikliği; ACCESS EXCLUSIVE kilit kısa, lock_timeout 5 sn).
alter table public.katalog_aile add column if not exists seri_kaydi jsonb;
alter table public.katalog_aile add column if not exists olcu_cizimi jsonb;
alter table public.katalog_model_kademe add column if not exists ses_lp_mesafe_m numeric(3,1);
alter table public.katalog_model_kademe add column if not exists ses_lp_olcut text;

comment on column public.katalog_aile.seri_kaydi is 'Seri sayfası içeriği (hangisi bana göre, yapı ve parçalar, aksesuarlar, ayrıntılar, SSS blokları, seri düzeyi ses etiketi). Nesne, ≤ 65536 bayt; blok yapısı Katalog betiğinde doğrulanır. Yazım yalnız paket kaynağı (katalog_yukle). ALT-356.';
comment on column public.katalog_aile.olcu_cizimi is 'Seri ölçü çizimi ve harf → mm tablosu (KTL-178): {birim, harf[], cizim[{gorsel,kaynakSayfa,modeller}], olcu{sku:{harf:değer}}, kaynak}. Nesne, ≤ 65536 bayt. Yazım yalnız paket kaynağı (katalog_yukle). ALT-356.';
comment on column public.katalog_model_kademe.ses_lp_mesafe_m is 'Ses basıncı (ses_lp_dba) ölçüm mesafesi, metre; null = bilinmiyor. ALT-356.';
comment on column public.katalog_model_kademe.ses_lp_olcut is 'Ses basıncı değerinin kaynağı: olculen | hesaplanan | turetilen; null = belirtilmemiş. ALT-356.';

-- 2) Kısıtlar. Eklenirken NOT VALID, doğrulama bloğun DIŞINDA (squawk INV-MIGRATION-3; aynı işlemde kilit kazancı yoktur, dürüst yorum: tablolar küçük, 105 ve 759 satır, kolonlar null).
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'katalog_aile_seri_kaydi_ck' and conrelid = 'public.katalog_aile'::regclass) then
    alter table public.katalog_aile add constraint katalog_aile_seri_kaydi_ck
      check (seri_kaydi is null or (jsonb_typeof(seri_kaydi) = 'object' and octet_length(seri_kaydi::text) <= 65536)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'katalog_aile_olcu_cizimi_ck' and conrelid = 'public.katalog_aile'::regclass) then
    alter table public.katalog_aile add constraint katalog_aile_olcu_cizimi_ck
      check (olcu_cizimi is null or (jsonb_typeof(olcu_cizimi) = 'object' and octet_length(olcu_cizimi::text) <= 65536)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'katalog_model_kademe_ses_lp_mesafe_ck' and conrelid = 'public.katalog_model_kademe'::regclass) then
    alter table public.katalog_model_kademe add constraint katalog_model_kademe_ses_lp_mesafe_ck
      check (ses_lp_mesafe_m is null or ses_lp_mesafe_m > 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'katalog_model_kademe_ses_lp_olcut_ck' and conrelid = 'public.katalog_model_kademe'::regclass) then
    alter table public.katalog_model_kademe add constraint katalog_model_kademe_ses_lp_olcut_ck
      check (ses_lp_olcut is null or ses_lp_olcut in ('olculen', 'hesaplanan', 'turetilen')) not valid;
  end if;
end
$c$;

alter table public.katalog_aile validate constraint katalog_aile_seri_kaydi_ck;
alter table public.katalog_aile validate constraint katalog_aile_olcu_cizimi_ck;
alter table public.katalog_model_kademe validate constraint katalog_model_kademe_ses_lp_mesafe_ck;
alter table public.katalog_model_kademe validate constraint katalog_model_kademe_ses_lp_olcut_ck;

-- 3) Okuma: tablo düzeyi SELECT geri alınmış durumda (kolon düzeyi), yeni kolonlara açık grant. Yazma grant'i YOK.
grant select (seri_kaydi, olcu_cizimi) on table public.katalog_aile to anon, authenticated;
grant select (ses_lp_mesafe_m, ses_lp_olcut) on table public.katalog_model_kademe to anon, authenticated;

-- 4) Paket yazıcısı: katalog_tablo_kurali P listeleri. Her dize tam 1 kez bulunmalı (ya da yeni biçim zaten uygulanmışsa atlanır).
do $mig$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_def text;
  v_eski text;
  v_yeni text;
  v_say int;
  v_cift text[][] := array[
    array['kapak_gorsel_yol,kaynak,durum''', 'kapak_gorsel_yol,seri_kaydi,olcu_cizimi,kaynak,durum'''],
    array['basinc_turu,kalite,kaynak,durum''', 'basinc_turu,kalite,ses_lp_mesafe_m,ses_lp_olcut,kaynak,durum''']
  ];
  i int;
begin
  if v_oid is null then
    raise exception 'ALT-356: katalog_tablo_kurali yok (M2 uygulanmamış)';
  end if;
  v_def := pg_get_functiondef(v_oid);
  for i in 1 .. array_length(v_cift, 1) loop
    v_eski := v_cift[i][1];
    v_yeni := v_cift[i][2];
    if position(v_yeni in v_def) > 0 then continue; end if; -- zaten uygulanmış (idempotent)
    v_say := (length(v_def) - length(replace(v_def, v_eski, ''))) / length(v_eski);
    if v_say <> 1 then
      raise exception 'ALT-356: paket listesi dizesi % kez bulundu, 1 bekleniyordu (%); değişiklik yapılmadı', v_say, v_eski;
    end if;
    v_def := replace(v_def, v_eski, v_yeni);
  end loop;
  execute v_def;
end
$mig$;

-- Açık REVOKE (kalıp): iç fonksiyon hiçbir istemci rolüne açık değildir.
revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;

-- 5) Bekçi: biri tutmazsa tüm migration geri döner.
do $guard$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_aile jsonb := public.katalog_tablo_kurali('katalog_aile');
  v_kad jsonb := public.katalog_tablo_kurali('katalog_model_kademe');
  v_ortak text[];
  t text;
begin
  if not (v_aile -> 'p' ? 'seri_kaydi') or not (v_aile -> 'p' ? 'olcu_cizimi') or v_aile -> 'y' ? 'seri_kaydi' or v_aile -> 'y' ? 'olcu_cizimi' then
    raise exception 'ALT-356 guard: katalog_aile.seri_kaydi ve olcu_cizimi yalnız P kümesinde olmalı (%)', v_aile;
  end if;
  if not (v_kad -> 'p' ? 'ses_lp_mesafe_m') or not (v_kad -> 'p' ? 'ses_lp_olcut') or v_kad -> 'y' ? 'ses_lp_mesafe_m' or v_kad -> 'y' ? 'ses_lp_olcut' then
    raise exception 'ALT-356 guard: kademe ses_lp_mesafe_m ve ses_lp_olcut yalnız P kümesinde olmalı (%)', v_kad;
  end if;
  if v_aile -> 'y' <> '["sira","durum"]'::jsonb or v_kad -> 'y' <> '["durum"]'::jsonb then
    raise exception 'ALT-356 guard: panel (Y) kolonları değişmiş (% / %)', v_aile -> 'y', v_kad -> 'y';
  end if;
  -- P ∩ Y: her tabloda yalnız `durum`; istisna katalog_kategori.sira ve katalog_marka.sira (KTL-154).
  foreach t in array public.katalog_tablolar() loop
    v_aile := public.katalog_tablo_kurali(t);
    if v_aile is not null then
      select array_agg(x) into v_ortak from jsonb_array_elements_text(v_aile -> 'p') x
       where v_aile -> 'y' ? x and x <> 'durum' and not (t in ('katalog_kategori', 'katalog_marka') and x = 'sira');
      if v_ortak is not null then
        raise exception 'ALT-356 guard: % tablosunda P ve Y kümeleri beklenmedik biçimde çakışıyor: %', t, v_ortak;
      end if;
    end if;
  end loop;
  -- Okuma: üç kolon anon ve authenticated için seçilebilir; tablo düzeyi SELECT geri gelmemiş; yazma yok.
  if not has_column_privilege('anon', 'public.katalog_aile', 'seri_kaydi', 'select')
     or not has_column_privilege('authenticated', 'public.katalog_aile', 'seri_kaydi', 'select')
     or not has_column_privilege('anon', 'public.katalog_aile', 'olcu_cizimi', 'select')
     or not has_column_privilege('authenticated', 'public.katalog_aile', 'olcu_cizimi', 'select')
     or not has_column_privilege('anon', 'public.katalog_model_kademe', 'ses_lp_mesafe_m', 'select')
     or not has_column_privilege('anon', 'public.katalog_model_kademe', 'ses_lp_olcut', 'select')
     or not has_column_privilege('authenticated', 'public.katalog_model_kademe', 'ses_lp_mesafe_m', 'select')
     or not has_column_privilege('authenticated', 'public.katalog_model_kademe', 'ses_lp_olcut', 'select') then
    raise exception 'ALT-356 guard: yeni kolonlar anon/authenticated için okunamıyor';
  end if;
  if has_table_privilege('anon', 'public.katalog_aile', 'select') or has_table_privilege('anon', 'public.katalog_model_kademe', 'select') then
    raise exception 'ALT-356 guard: tablo düzeyi SELECT anon için açık (iç kolon kilidi bozulmuş)';
  end if;
  if has_column_privilege('anon', 'public.katalog_aile', 'seri_kaydi', 'insert,update')
     or has_column_privilege('authenticated', 'public.katalog_aile', 'seri_kaydi', 'insert,update')
     or has_column_privilege('anon', 'public.katalog_aile', 'olcu_cizimi', 'insert,update')
     or has_column_privilege('authenticated', 'public.katalog_aile', 'olcu_cizimi', 'insert,update')
     or has_column_privilege('anon', 'public.katalog_model_kademe', 'ses_lp_olcut', 'insert,update')
     or has_column_privilege('authenticated', 'public.katalog_model_kademe', 'ses_lp_mesafe_m', 'insert,update') then
    raise exception 'ALT-356 guard: yeni kolonlarda istemci yazma yetkisi var';
  end if;
  -- Kısıtlar doğrulanmış ve yerinde.
  if (select count(*) from pg_constraint where conname in ('katalog_aile_seri_kaydi_ck', 'katalog_aile_olcu_cizimi_ck', 'katalog_model_kademe_ses_lp_mesafe_ck', 'katalog_model_kademe_ses_lp_olcut_ck') and convalidated) <> 4 then
    raise exception 'ALT-356 guard: dört CHECK kısıtının dördü de doğrulanmış olmalı';
  end if;
  if (select p.proconfig from pg_proc p where p.oid = v_oid) is distinct from array['search_path=""']
     or exists (select 1 from pg_proc p where p.oid = v_oid and (p.prosecdef or p.provolatile <> 'i')) then
    raise exception 'ALT-356 guard: katalog_tablo_kurali INVOKER, immutable ve search_path="" olmalı';
  end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute')
     or has_function_privilege('service_role', v_oid, 'execute') then
    raise exception 'ALT-356 guard: katalog_tablo_kurali bir istemci rolüne açık';
  end if;
  if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
              where p.oid = v_oid and a.grantee = 0) then
    raise exception 'ALT-356 guard: katalog_tablo_kurali PUBLIC için açık';
  end if;
end
$guard$;

commit;
