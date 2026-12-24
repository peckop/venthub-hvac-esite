-- KTL-225 · KATALOG: tür sayfasındaki seri sırası için şema: katalog_aile.tur_sira (+ paket yazıcısı `sira` ve `tur_sira`)
--
-- ════════════════════════════════════════════════════════════════════════
-- NİÇİN (OPS kararı 23 Aralık 2026; ölçüm: canlı salt okuma, 23 Aralık)
-- ════════════════════════════════════════════════════════════════════════
-- Canlıda yayındaki 107 serinin ve 20 üst ailenin tamamında `sira` 0; seri sırası fiilen kod alfabesine düşüyor. Prototipin tür → seri listesi ile prototipin kendi ızgara
-- (üst aile kartları) sırası, birden çok serisi olan 12 (üst aile, tür) çiftinin 9'unda birbirinin tersi (Lineo, Punto, Vario, Quadro, CA-IN-LINE, CA-MD, QBK-HE,
-- Vorticel Novita, Torrette). Bugünkü okuyucular tek `sira`yı iki liste için kullanıyor (tür sayfası: kategori_id süzmesi; üst aile ızgarası: ust_aile_id süzmesi);
-- tek kolon ikisini birden sağlayamaz. Karar: `sira` anlamı DEĞİŞMEZ (üst aile ızgarasındaki / aile içi sıra); tür sayfasındaki sıra için ayrı kolon `tur_sira`.
--
-- ════════════════════════════════════════════════════════════════════════
-- NE YAPAR (tek işlem, idempotent)
-- ════════════════════════════════════════════════════════════════════════
--  1) katalog_aile.tur_sira integer NOT NULL DEFAULT 0 (sabit varsayılan: tablo yeniden yazılmaz, meta-veri değişikliği; tablo 107+ satır). CHECK tur_sira >= 0.
--     Bugünkü hâl korunur: kolon boşken (hepsi 0) okuyucunun sıralaması `tur_sira, sira, kod` ise bugünkü `sira, kod` sırası AYNEN çıkar (sira zaten 0).
--  2) Okuma: tablo düzeyi SELECT anon için KAPALI (kolon düzeyi SELECT); yeni kolon bu yüzden AÇIK `grant select (tur_sira)` ister. Satır görünürlüğü RLS'tedir ve DEĞİŞMEZ.
--     Yazma hakkı verilmez (yazım yalnız katalog_yukle).
--  3) Paket yazıcısı: katalog_tablo_kurali P listesi katalog_aile için `sira,tur_sira` ile genişler. `tur_sira` yalnız P'dedir. `sira` zaten Y (panel) kümesindedir;
--     P'ye de eklenince `durum` gibi iki yazıcılı olur (KTL-154 emsali katalog_kategori.sira ve katalog_marka.sira). Y listesi DEĞİŞMEZ. Paket satırı `sira`
--     göndermedikçe değer değişmez (katalog_isle yalnız gelen kolonları günceller).
--  4) Tazeleme: katalog_aile üzerindeki AFTER UPDATE tetiği (katalog_tazeleme_kuyrugu_guncelle_tg, WHEN to_jsonb(new)-'updated_at' farklı) yeni kolonu kendiliğinden kapsar
--     (kolon adı sabit değil); tür sayfası ve seri sayfası etiket eşlemesi Ürün'ün işidir.
--
-- ÖLÇÜLEN (canlı, salt okuma, 23 Aralık 2026): katalog_aile P listesi `...,seri_kaydi,olcu_cizimi,kaynak,durum` (dize katalog_tablo_kurali tanımında tam 1 kez), Y listesi
--   `sira,durum`; anon için has_table_privilege(select)=false, kolon düzeyi SELECT açık; tabloda altı tetik (denetim_izi, silme engeli, updated_at, tazeleme kuyruğu ekle/güncelle,
--   doğrulama). Tetik ve işlevler DEĞİŞMEZ.
--
-- TİP DOSYASI: src/types/database.types.ts (URUN alanı) `tur_sira` kolonunu ekler (Row/Insert/Update); migration inmeden canlıdan üretilemez. Sıra: sahibine haber → merge →
--   uygulama yeşil → `pnpm supabase:gen` PR'ı aynı gün; `kategoriSerileri` okuması (Ürün) o PR'la gelir. ŞEMA TABANI: birleşmeden sonra sema-tabani-uret.yml ile aynı gün (INV-TABAN-TAZE-1).
-- KURAL 13: merge = prod'a otomatik uygulama; yalnız Recep onayıyla birleşir.
-- GERİ ALMA: scripts/db/geri-alma/20261223110000_katalog_aile_tur_sira.geri-al.sql (kolon düşer; DOLU veri varsa önce yedek alınır; `sira` P'den çıkar, değerler yerinde kalır).
-- Cetvel: docs/standards/migration-safety-standard.md · docs/standards/product-schema-standard.md · docs/standards/rendering-cache-standard.md · docs/standards/category-taxonomy-standard.md

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- 1) Kolon (sabit varsayılanlı NOT NULL ekleme meta-veri değişikliğidir; ACCESS EXCLUSIVE kilit kısa, lock_timeout 5 sn).
alter table public.katalog_aile add column if not exists tur_sira integer not null default 0;

comment on column public.katalog_aile.tur_sira is 'Tür (kategori) sayfasındaki seri sırası; küçük önce, eşitlikte sira ve kod. 0 = sıra verilmemiş (bugünkü hâl). `sira` aile içi / üst aile ızgarası sırası olarak kalır. Yazım yalnız paket kaynağı (katalog_yukle). KTL-225.';

-- 2) Kısıt. Eklenirken NOT VALID, doğrulama bloğun DIŞINDA (squawk INV-MIGRATION-3; aynı işlemde kilit kazancı yoktur, dürüst yorum: tablo küçük, ≈107 satır, tüm satırlar 0).
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'katalog_aile_tur_sira_ck' and conrelid = 'public.katalog_aile'::regclass) then
    alter table public.katalog_aile add constraint katalog_aile_tur_sira_ck check (tur_sira >= 0) not valid;
  end if;
end
$c$;

alter table public.katalog_aile validate constraint katalog_aile_tur_sira_ck;

-- 3) Okuma: tablo düzeyi SELECT kapalı (kolon düzeyi), yeni kolona açık grant. Yazma grant'i YOK.
grant select (tur_sira) on table public.katalog_aile to anon, authenticated;

-- 4) Paket yazıcısı: katalog_tablo_kurali P listesi (katalog_aile). Dize tam 1 kez bulunmalı (ya da yeni biçim zaten uygulanmışsa atlanır).
do $mig$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_def text;
  v_eski text;
  v_yeni text;
  v_say int;
  v_cift text[][] := array[
    array['seri_kaydi,olcu_cizimi,kaynak,durum''', 'seri_kaydi,olcu_cizimi,kaynak,durum,sira,tur_sira''']
  ];
  i int;
begin
  if v_oid is null then
    raise exception 'KTL-225: katalog_tablo_kurali yok (M2 uygulanmamış)';
  end if;
  v_def := pg_get_functiondef(v_oid);
  for i in 1 .. array_length(v_cift, 1) loop
    v_eski := v_cift[i][1];
    v_yeni := v_cift[i][2];
    if position(v_yeni in v_def) > 0 then continue; end if; -- zaten uygulanmış (idempotent)
    v_say := (length(v_def) - length(replace(v_def, v_eski, ''))) / length(v_eski);
    if v_say <> 1 then
      raise exception 'KTL-225: paket listesi dizesi % kez bulundu, 1 bekleniyordu (%); değişiklik yapılmadı', v_say, v_eski;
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
  v_ortak text[];
  t text;
  v_kural jsonb;
begin
  if not (v_aile -> 'p' ? 'tur_sira') or v_aile -> 'y' ? 'tur_sira' then
    raise exception 'KTL-225 guard: katalog_aile.tur_sira yalnız P kümesinde olmalı (%)', v_aile;
  end if;
  if not (v_aile -> 'p' ? 'sira') or not (v_aile -> 'y' ? 'sira') then
    raise exception 'KTL-225 guard: katalog_aile.sira hem P hem Y kümesinde olmalı (%)', v_aile;
  end if;
  if v_aile -> 'y' <> '["sira","durum"]'::jsonb then
    raise exception 'KTL-225 guard: panel (Y) kolonları değişmiş (%)', v_aile -> 'y';
  end if;
  -- P ∩ Y: her tabloda yalnız `durum`; istisna katalog_kategori.sira, katalog_marka.sira (KTL-154) ve katalog_aile.sira (KTL-225).
  foreach t in array public.katalog_tablolar() loop
    v_kural := public.katalog_tablo_kurali(t);
    if v_kural is not null then
      select array_agg(x) into v_ortak from jsonb_array_elements_text(v_kural -> 'p') x
       where v_kural -> 'y' ? x and x <> 'durum'
         and not (t in ('katalog_kategori', 'katalog_marka', 'katalog_aile') and x = 'sira');
      if v_ortak is not null then
        raise exception 'KTL-225 guard: % tablosunda P ve Y kümeleri beklenmedik biçimde çakışıyor: %', t, v_ortak;
      end if;
    end if;
  end loop;
  -- Okuma: anon ve authenticated için seçilebilir; tablo düzeyi SELECT geri gelmemiş; yazma yok.
  if not has_column_privilege('anon', 'public.katalog_aile', 'tur_sira', 'select')
     or not has_column_privilege('authenticated', 'public.katalog_aile', 'tur_sira', 'select') then
    raise exception 'KTL-225 guard: tur_sira kolonu anon/authenticated için okunamıyor';
  end if;
  if has_table_privilege('anon', 'public.katalog_aile', 'select') then
    raise exception 'KTL-225 guard: tablo düzeyi SELECT anon için açık (iç kolon kilidi bozulmuş)';
  end if;
  if has_column_privilege('anon', 'public.katalog_aile', 'tur_sira', 'insert,update')
     or has_column_privilege('authenticated', 'public.katalog_aile', 'tur_sira', 'insert,update') then
    raise exception 'KTL-225 guard: tur_sira kolonunda istemci yazma yetkisi var';
  end if;
  -- Kısıt doğrulanmış ve yerinde; bugünkü hâl: tüm satırlar 0.
  if (select count(*) from pg_constraint where conname = 'katalog_aile_tur_sira_ck' and conrelid = 'public.katalog_aile'::regclass and convalidated) <> 1 then
    raise exception 'KTL-225 guard: katalog_aile_tur_sira_ck doğrulanmış olmalı';
  end if;
  if exists (select 1 from public.katalog_aile where tur_sira <> 0) then
    raise exception 'KTL-225 guard: yeni kolon 0 dışında bir değerle başlamamalı';
  end if;
  -- Tazeleme tetiği yerinde (yeni kolon güncellemesi kuyruğa girer).
  if not exists (select 1 from pg_trigger where tgrelid = 'public.katalog_aile'::regclass and tgname = 'katalog_tazeleme_kuyrugu_guncelle_tg' and not tgisinternal) then
    raise exception 'KTL-225 guard: katalog_aile tazeleme tetiği yok';
  end if;
  if (select p.proconfig from pg_proc p where p.oid = v_oid) is distinct from array['search_path=""']
     or exists (select 1 from pg_proc p where p.oid = v_oid and (p.prosecdef or p.provolatile <> 'i')) then
    raise exception 'KTL-225 guard: katalog_tablo_kurali INVOKER, immutable ve search_path="" olmalı';
  end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute')
     or has_function_privilege('service_role', v_oid, 'execute') then
    raise exception 'KTL-225 guard: katalog_tablo_kurali bir istemci rolüne açık';
  end if;
  if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
              where p.oid = v_oid and a.grantee = 0) then
    raise exception 'KTL-225 guard: katalog_tablo_kurali PUBLIC için açık';
  end if;
end
$guard$;

commit;
