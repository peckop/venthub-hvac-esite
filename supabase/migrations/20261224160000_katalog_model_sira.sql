-- ALT-415 (OPS-888) · ALTYAPI: model sırası için şema: katalog_model.sira (+ paket yazıcısı `sira`)
--
-- ════════════════════════════════════════════════════════════════════════
-- NİÇİN (OPS emri 24 Aralık 2026)
-- ════════════════════════════════════════════════════════════════════════
-- Seri sayfasındaki model listesinin sırası bugün modelin adına/koduna düşer. Sıra bilgisini paket kaynağı verebilsin diye modele isteğe bağlı bir `sira` kolonu gelir.
-- `sira` yalnız SIRALAMA içindir: benzersizlik kısıtı YOKTUR (iki model aynı sırayı taşıyabilir; eşitlikte okuyucu kod/ad ile ayırır).
-- NULL = sıra verilmemiş (bugünkü hâl); mevcut satırlara DEĞER YAZILMAZ (backfill yok).
--
-- ════════════════════════════════════════════════════════════════════════
-- NE YAPAR (tek işlem, idempotent)
-- ════════════════════════════════════════════════════════════════════════
--  1) katalog_model.sira integer NULL (varsayılansız: tablo yeniden yazılmaz, meta-veri değişikliği). CHECK: sira is null or sira > 0.
--  2) Okuma: kolon, tablonun öteki vitrin kolonlarıyla aynı yetkiyi alır (anon, authenticated SELECT). Yazma hakkı verilmez (yazım yalnız katalog_yukle).
--  3) Paket yazıcısı: katalog_tablo_kurali P listesi katalog_model için `sira` ile genişler. Y (panel) listesi DEĞİŞMEZ; P ∩ Y çakışması oluşmaz.
--     Paket satırı `sira` göndermedikçe değer değişmez (katalog_isle yalnız gelen kolonları günceller).
--  4) Tazeleme: katalog_model üzerindeki AFTER UPDATE tetiği (katalog_tazeleme_kuyrugu_guncelle_tg) yeni kolonu kendiliğinden kapsar (kolon adı sabit değil).
--
-- TİP DOSYASI: src/types/database.types.ts (URUN alanı) `sira` kolonunu ekler (Row/Insert/Update); migration inmeden canlıdan üretilemez. Sıra: sahibine haber → merge →
--   uygulama yeşil → tip PR'ı aynı gün. ŞEMA TABANI: birleşmeden sonra sema-tabani-uret.yml ile aynı gün (INV-TABAN-TAZE-1).
-- KURAL 13: merge = prod'a otomatik uygulama; yalnız Recep onayıyla birleşir.
-- GERİ ALMA: scripts/db/geri-alma/20261224160000_katalog_model_sira.geri-al.sql (kolon düşer; DOLU veri varsa önce yedek alınır; `sira` P'den çıkar).
-- Cetvel: docs/standards/migration-safety-standard.md · docs/standards/product-schema-standard.md · docs/standards/yeni-site-standard.md

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- 1) Kolon (varsayılansız null'lanabilir ekleme meta-veri değişikliğidir; ACCESS EXCLUSIVE kilit kısa, lock_timeout 5 sn).
alter table public.katalog_model add column if not exists sira integer;

comment on column public.katalog_model.sira is 'Seri sayfasındaki model sırası; küçük önce. NULL = sıra verilmemiş (bugünkü hâl); dolu ise > 0. YALNIZ sıralama içindir, benzersiz DEĞİLDİR. Yazım yalnız paket kaynağı (katalog_yukle). ALT-415.';

-- 2) Kısıt. Eklenirken NOT VALID, doğrulama bloğun DIŞINDA (squawk INV-MIGRATION-3; aynı işlemde kilit kazancı yoktur, dürüst yorum: yeni kolon tüm satırlarda NULL, kısıt trivial doğrudur).
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'katalog_model_sira_ck' and conrelid = 'public.katalog_model'::regclass) then
    alter table public.katalog_model add constraint katalog_model_sira_ck check (sira is null or sira > 0) not valid;
  end if;
end
$c$;

alter table public.katalog_model validate constraint katalog_model_sira_ck;

-- 3) Okuma: öteki vitrin kolonlarıyla aynı yetki (açık kolon düzeyi grant; tablo düzeyi SELECT durumu ne olursa olsun kolon okunur). Yazma grant'i YOK.
grant select (sira) on table public.katalog_model to anon, authenticated;

-- 4) Paket yazıcısı: katalog_tablo_kurali P listesi (katalog_model). Dize tam 1 kez bulunmalı (ya da yeni biçim zaten uygulanmışsa atlanır).
do $mig$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_def text;
  v_eski text;
  v_yeni text;
  v_say int;
  v_cift text[][] := array[
    array['hiz_profili_kaynak,isi_egrisi,isi_egrisi_kaynak,kaynak,durum''', 'hiz_profili_kaynak,isi_egrisi,isi_egrisi_kaynak,kaynak,durum,sira''']
  ];
  i int;
begin
  if v_oid is null then
    raise exception 'ALT-415: katalog_tablo_kurali yok (M2 uygulanmamış)';
  end if;
  v_def := pg_get_functiondef(v_oid);
  for i in 1 .. array_length(v_cift, 1) loop
    v_eski := v_cift[i][1];
    v_yeni := v_cift[i][2];
    if position(v_yeni in v_def) > 0 then continue; end if; -- zaten uygulanmış (idempotent)
    v_say := (length(v_def) - length(replace(v_def, v_eski, ''))) / length(v_eski);
    if v_say <> 1 then
      raise exception 'ALT-415: paket listesi dizesi % kez bulundu, 1 bekleniyordu (%); değişiklik yapılmadı', v_say, v_eski;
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
  v_model jsonb := public.katalog_tablo_kurali('katalog_model');
  v_ortak text[];
  t text;
  v_kural jsonb;
begin
  if not (v_model -> 'p' ? 'sira') or v_model -> 'y' ? 'sira' then
    raise exception 'ALT-415 guard: katalog_model.sira yalnız P kümesinde olmalı (%)', v_model;
  end if;
  if v_model -> 'y' <> '["teklif_modu","kdv_orani","durum"]'::jsonb then
    raise exception 'ALT-415 guard: katalog_model panel (Y) kolonları değişmiş (%)', v_model -> 'y';
  end if;
  -- P ∩ Y: her tabloda yalnız `durum`; istisna katalog_kategori.sira, katalog_marka.sira (KTL-154) ve katalog_aile.sira (KTL-225); katalog_model.sira Y'de olmadığından istisna gerekmez.
  foreach t in array public.katalog_tablolar() loop
    v_kural := public.katalog_tablo_kurali(t);
    if v_kural is not null then
      select array_agg(x) into v_ortak from jsonb_array_elements_text(v_kural -> 'p') x
       where v_kural -> 'y' ? x and x <> 'durum'
         and not (t in ('katalog_kategori', 'katalog_marka', 'katalog_aile') and x = 'sira');
      if v_ortak is not null then
        raise exception 'ALT-415 guard: % tablosunda P ve Y kümeleri beklenmedik biçimde çakışıyor: %', t, v_ortak;
      end if;
    end if;
  end loop;
  -- Okuma: anon ve authenticated için seçilebilir; yazma yok.
  if not has_column_privilege('anon', 'public.katalog_model', 'sira', 'select')
     or not has_column_privilege('authenticated', 'public.katalog_model', 'sira', 'select') then
    raise exception 'ALT-415 guard: sira kolonu anon/authenticated için okunamıyor';
  end if;
  if has_column_privilege('anon', 'public.katalog_model', 'sira', 'insert,update')
     or has_column_privilege('authenticated', 'public.katalog_model', 'sira', 'insert,update') then
    raise exception 'ALT-415 guard: sira kolonunda istemci yazma yetkisi var';
  end if;
  -- Kısıt doğrulanmış ve yerinde; bugünkü hâl: tüm satırlar NULL (değer yazılmadı).
  if (select count(*) from pg_constraint where conname = 'katalog_model_sira_ck' and conrelid = 'public.katalog_model'::regclass and convalidated) <> 1 then
    raise exception 'ALT-415 guard: katalog_model_sira_ck doğrulanmış olmalı';
  end if;
  if exists (select 1 from public.katalog_model where sira is not null) then
    raise exception 'ALT-415 guard: yeni kolon NULL dışında bir değerle başlamamalı';
  end if;
  if (select p.proconfig from pg_proc p where p.oid = v_oid) is distinct from array['search_path=""']
     or exists (select 1 from pg_proc p where p.oid = v_oid and (p.prosecdef or p.provolatile <> 'i')) then
    raise exception 'ALT-415 guard: katalog_tablo_kurali INVOKER, immutable ve search_path="" olmalı';
  end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute')
     or has_function_privilege('service_role', v_oid, 'execute') then
    raise exception 'ALT-415 guard: katalog_tablo_kurali bir istemci rolüne açık';
  end if;
  if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
              where p.oid = v_oid and a.grantee = 0) then
    raise exception 'ALT-415 guard: katalog_tablo_kurali PUBLIC için açık';
  end if;
end
$guard$;

commit;
