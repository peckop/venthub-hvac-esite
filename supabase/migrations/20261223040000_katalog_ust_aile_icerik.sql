-- KTL-224 (OPS-825 / Ürün URN-312) · KATALOG: seri ailesi sayfası için şema: katalog_ust_aile.icerik
--
-- ════════════════════════════════════════════════════════════════════════
-- NİÇİN
-- ════════════════════════════════════════════════════════════════════════
-- Yeni sitenin seri ailesi sayfası (aile kipi: iddia, seri başına özet metni ve sınır, kaynak satırı, 6 SSS, katalog modu metinleri; şartname AL-15..AL-45) bugün bir şema yeri bulamıyor:
-- katalog_ust_aile'de yalnız ad, slug, sıra ve durum var. Aile düzeyi içerik tek jsonb kolonda tutulur (`icerik`); biçim seri_kaydi kalıbıdır (her metin {tr,en}; blok yapısını Katalog betiği doğrular).
--
-- ════════════════════════════════════════════════════════════════════════
-- NE YAPAR (tek işlem, idempotent; tablo yeniden yazılmaz: null varsayılanlı kolon ekleme meta-veri değişikliğidir)
-- ════════════════════════════════════════════════════════════════════════
--  1) katalog_ust_aile.icerik jsonb NULL. CHECK: null ya da nesne ve metin boyutu ≤ 65536 bayt (kaba biçim ve şişme kapısı).
--  2) Okuma: katalog tabloları tablo düzeyi SELECT'ten çıkarılıp kolon düzeyi SELECT'le açıldı (anon için tablo düzeyi SELECT KAPALI; ölçüldü). Yeni kolon bu yüzden anon ve authenticated için
--     OKUNAMAZ olur: AÇIK `grant select (icerik)` verilir. Satır görünürlüğü RLS'tedir (katalog_ust_aile_okuma_yayinda) ve DEĞİŞMEZ. Yazma hakkı verilmez (yazım yalnız katalog_yukle).
--  3) Paket yazıcısı: katalog_tablo_kurali P (paket) listesi genişler: katalog_ust_aile `icerik`. Y (panel) listesi DEĞİŞMEZ; yani panel bu kolonu yazamaz. Gövde kopyalanmaz; canlıdaki
--     tanımda tek dize değiştirilir (ALT-356 yöntemi), dize tam 1 kez bulunmazsa migration düşer.
--
-- ÖLÇÜLEN (canlı, salt okuma, 23 Aralık 2026): katalog_ust_aile 17 satır; `marka_id,kod,ad,slug_tr,slug_en,kaynak,durum'` dizesi katalog_tablo_kurali tanımında tam 1 kez; anon için
--   has_table_privilege(select)=false, kolon düzeyi SELECT açık; tabloda altı tetik: denetim_izi, tazeleme kuyruğu (AFTER INSERT ve AFTER UPDATE WHEN to_jsonb(new)-'updated_at' farklı),
--   silme engeli, updated_at, doğrulama. Yeni kolon null olduğundan CHECK mevcut satırlarda trivial doğrudur. Tetik ve işlevler DEĞİŞMEZ.
--
-- ETKİ ve SINIR: paket satırı `icerik` göndermedikçe değer DEĞİŞMEZ (katalog_isle yalnız gelen kolonları günceller). Veri yazılmaz (vortice-lineo ailesinin içeriği ayrı, özet kilitli paket).
--   Tazeleme: ust_aile satırı güncellemesi mevcut tetikle katalog_tazeleme_kuyrugu'na girer (kolon adı sabit değil, to_jsonb farkı); aile sayfasının tag eşlemesi (apps/site/lib/tazeleme/esleme.ts)
--   Ürün'ün işidir.
--
-- TİP DOSYASI: src/types/database.types.ts (URUN alanı) `icerik` kolonu ekler (Row/Insert/Update); migration inmeden canlıdan üretilemez. Sıra: sahibine haber → merge → uygulama yeşil →
--   `pnpm supabase:gen` PR'ı aynı gün. ŞEMA TABANI: birleşmeden sonra sema-tabani-uret.yml ile aynı gün (INV-TABAN-TAZE-1).
-- KURAL 13: merge = prod'a otomatik uygulama; yalnız Recep onayıyla birleşir.
-- GERİ ALMA: scripts/db/geri-alma/20261223040000_katalog_ust_aile_icerik.geri-al.sql (kolon düşer; DOLU veri varsa önce yedek alınır).
-- Cetvel: docs/standards/migration-safety-standard.md · docs/standards/product-schema-standard.md · docs/standards/rendering-cache-standard.md

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- 1) Kolon (meta-veri değişikliği; ACCESS EXCLUSIVE kilit kısa, lock_timeout 5 sn).
alter table public.katalog_ust_aile add column if not exists icerik jsonb;

comment on column public.katalog_ust_aile.icerik is 'Seri ailesi sayfası içeriği (iddia, seri kodu başına özet metni ve sınır, kaynak satırı, SSS, katalog modu metinleri; her metin {tr,en}). Nesne, ≤ 65536 bayt; blok yapısı Katalog betiğinde doğrulanır. Yazım yalnız paket kaynağı (katalog_yukle). KTL-224.';

-- 2) Kısıt. Eklenirken NOT VALID, doğrulama bloğun DIŞINDA (squawk INV-MIGRATION-3; aynı işlemde kilit kazancı yoktur, dürüst yorum: tablo küçük, 17 satır, kolon null).
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'katalog_ust_aile_icerik_ck' and conrelid = 'public.katalog_ust_aile'::regclass) then
    alter table public.katalog_ust_aile add constraint katalog_ust_aile_icerik_ck
      check (icerik is null or (jsonb_typeof(icerik) = 'object' and octet_length(icerik::text) <= 65536)) not valid;
  end if;
end
$c$;

alter table public.katalog_ust_aile validate constraint katalog_ust_aile_icerik_ck;

-- 3) Okuma: tablo düzeyi SELECT kapalı (kolon düzeyi), yeni kolona açık grant. Yazma grant'i YOK.
grant select (icerik) on table public.katalog_ust_aile to anon, authenticated;

-- 4) Paket yazıcısı: katalog_tablo_kurali P listesi. Dize tam 1 kez bulunmalı (ya da yeni biçim zaten uygulanmışsa atlanır).
do $mig$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_def text;
  v_eski text;
  v_yeni text;
  v_say int;
  v_cift text[][] := array[
    array['marka_id,kod,ad,slug_tr,slug_en,kaynak,durum''', 'marka_id,kod,ad,slug_tr,slug_en,icerik,kaynak,durum''']
  ];
  i int;
begin
  if v_oid is null then
    raise exception 'KTL-224: katalog_tablo_kurali yok (M2 uygulanmamış)';
  end if;
  v_def := pg_get_functiondef(v_oid);
  for i in 1 .. array_length(v_cift, 1) loop
    v_eski := v_cift[i][1];
    v_yeni := v_cift[i][2];
    if position(v_yeni in v_def) > 0 then continue; end if; -- zaten uygulanmış (idempotent)
    v_say := (length(v_def) - length(replace(v_def, v_eski, ''))) / length(v_eski);
    if v_say <> 1 then
      raise exception 'KTL-224: paket listesi dizesi % kez bulundu, 1 bekleniyordu (%); değişiklik yapılmadı', v_say, v_eski;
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
  v_ust jsonb := public.katalog_tablo_kurali('katalog_ust_aile');
  v_ortak text[];
  t text;
  v_kural jsonb;
begin
  if not (v_ust -> 'p' ? 'icerik') or v_ust -> 'y' ? 'icerik' then
    raise exception 'KTL-224 guard: katalog_ust_aile.icerik yalnız P kümesinde olmalı (%)', v_ust;
  end if;
  if v_ust -> 'y' <> '["sira","durum"]'::jsonb then
    raise exception 'KTL-224 guard: panel (Y) kolonları değişmiş (%)', v_ust -> 'y';
  end if;
  -- P ∩ Y: her tabloda yalnız `durum`; istisna katalog_kategori.sira ve katalog_marka.sira (KTL-154); katalog_ust_aile.sira (Y ve P'de) önceden vardır.
  foreach t in array public.katalog_tablolar() loop
    v_kural := public.katalog_tablo_kurali(t);
    if v_kural is not null then
      select array_agg(x) into v_ortak from jsonb_array_elements_text(v_kural -> 'p') x
       where v_kural -> 'y' ? x and x <> 'durum' and not (t in ('katalog_kategori', 'katalog_marka') and x = 'sira');
      if v_ortak is not null then
        raise exception 'KTL-224 guard: % tablosunda P ve Y kümeleri beklenmedik biçimde çakışıyor: %', t, v_ortak;
      end if;
    end if;
  end loop;
  -- Okuma: anon ve authenticated için seçilebilir; tablo düzeyi SELECT geri gelmemiş; yazma yok.
  if not has_column_privilege('anon', 'public.katalog_ust_aile', 'icerik', 'select')
     or not has_column_privilege('authenticated', 'public.katalog_ust_aile', 'icerik', 'select') then
    raise exception 'KTL-224 guard: icerik kolonu anon/authenticated için okunamıyor';
  end if;
  if has_table_privilege('anon', 'public.katalog_ust_aile', 'select') then
    raise exception 'KTL-224 guard: tablo düzeyi SELECT anon için açık (iç kolon kilidi bozulmuş)';
  end if;
  if has_column_privilege('anon', 'public.katalog_ust_aile', 'icerik', 'insert,update')
     or has_column_privilege('authenticated', 'public.katalog_ust_aile', 'icerik', 'insert,update') then
    raise exception 'KTL-224 guard: icerik kolonunda istemci yazma yetkisi var';
  end if;
  -- Kısıt doğrulanmış ve yerinde.
  if (select count(*) from pg_constraint where conname = 'katalog_ust_aile_icerik_ck' and conrelid = 'public.katalog_ust_aile'::regclass and convalidated) <> 1 then
    raise exception 'KTL-224 guard: katalog_ust_aile_icerik_ck doğrulanmış olmalı';
  end if;
  -- Tazeleme tetiği yerinde (yeni kolon güncellemesi kuyruğa girer).
  if not exists (select 1 from pg_trigger where tgrelid = 'public.katalog_ust_aile'::regclass and tgname = 'katalog_tazeleme_kuyrugu_guncelle_tg' and not tgisinternal) then
    raise exception 'KTL-224 guard: katalog_ust_aile tazeleme tetiği yok';
  end if;
  if (select p.proconfig from pg_proc p where p.oid = v_oid) is distinct from array['search_path=""']
     or exists (select 1 from pg_proc p where p.oid = v_oid and (p.prosecdef or p.provolatile <> 'i')) then
    raise exception 'KTL-224 guard: katalog_tablo_kurali INVOKER, immutable ve search_path="" olmalı';
  end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute')
     or has_function_privilege('service_role', v_oid, 'execute') then
    raise exception 'KTL-224 guard: katalog_tablo_kurali bir istemci rolüne açık';
  end if;
  if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
              where p.oid = v_oid and a.grantee = 0) then
    raise exception 'KTL-224 guard: katalog_tablo_kurali PUBLIC için açık';
  end if;
end
$guard$;

commit;
