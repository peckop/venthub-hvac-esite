-- KTL-154 · KATALOG: paket kaynağı `katalog_kategori.sira` yazabilsin
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (OPS onayı 16 Aralık 2026; ölçüm: canlıya kuru koşu, 16 Aralık)
-- ═════════════════════════════════════════════════════════════════════════════
-- Yeni sitenin mega menüsü kategorileri `sira` ile dizer; canlıda her satır 0 olduğu için menü alfabetik çıkıyor (prototipte sıra sabit). `sira` bugün yalnız
-- panel (Y) kümesinde: paket kaynağıyla (`katalog_betigi`) yazım "kolon bu kaynağın yazıcı kümesinde değil: sira (panel kolonu)" diye reddediliyor (12/12 satır).
-- Panelde kategori sıralama ekranı henüz yok. Yazım kapısı taklit edilmez (katalog.cagiran elle ayarlanmaz); kural tablosu değiştirilir (KTL-148 `durum` emsali).
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR (tek işlem, idempotent)
-- ═════════════════════════════════════════════════════════════════════════════
-- katalog_tablo_kurali: YALNIZ katalog_kategori satırının P (paket) listesinin sonuna `,sira` eklenir. Y (panel) listesi DEĞİŞMEZ: `sira` da `durum` gibi iki
-- yazıcılı olur. Başka hiçbir tablo ya da kolon değişmez. Gövde kopyalanmaz; canlıdaki tanımda tek dize değiştirilir (KTL-151 yöntemi), dize tam 1 kez
-- bulunmazsa migration düşer.
--
-- ETKİ ve SINIR: hak yalnız service_role çağrısına açıktır (katalog_yetki_coz). Paket satırı `sira` göndermedikçe `sira` DEĞİŞMEZ (katalog_isle yalnız gelen
-- kolonları günceller); paket üreticisi `sira` göndermiyor, yani yeniden yükleme panelde verilen sırayı ezmez. Veri yazılmaz.
--
-- TİP DOSYASI: değişmez (fonksiyon imzası aynı). ŞEMA TABANI: birleşmeden sonra sema-tabani-uret.yml ile üretilir.
-- KURAL 13: merge = prod'a otomatik uygulama; yalnız Recep onayıyla birleşir.
-- GERİ ALMA: scripts/db/geri-alma/20261216120000_katalog_kategori_sira_paket_yazici.geri-al.sql
-- Cetvel: docs/standards/pim-hatti-standard.md (§3 kolon sahipliği) · docs/standards/migration-safety-standard.md

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $mig$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_def text;
  v_eski constant text := 'kart_kolonlari,kaynak,durum''';
  v_yeni constant text := 'kart_kolonlari,kaynak,durum,sira''';
  v_say int;
begin
  if v_oid is null then
    raise exception 'KTL-154: katalog_tablo_kurali yok (M2 uygulanmamış)';
  end if;
  v_def := pg_get_functiondef(v_oid);
  if position(v_yeni in v_def) > 0 then return; end if; -- zaten uygulanmış (idempotent)
  v_say := (length(v_def) - length(replace(v_def, v_eski, ''))) / length(v_eski);
  if v_say <> 1 then
    raise exception 'KTL-154: katalog_kategori paket listesi % kez bulundu, 1 bekleniyordu; değişiklik yapılmadı', v_say;
  end if;
  execute replace(v_def, v_eski, v_yeni);
end
$mig$;

-- Açık REVOKE (kalıp): iç fonksiyon hiçbir istemci rolüne açık değildir.
revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;

-- bekçi: biri tutmazsa tüm migration geri döner
do $guard$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_kural jsonb := public.katalog_tablo_kurali('katalog_kategori');
  v_ortak text[];
  t text;
begin
  if not (v_kural -> 'p' ? 'sira') or not (v_kural -> 'y' ? 'sira') then
    raise exception 'KTL-154 guard: katalog_kategori.sira hem P hem Y kümesinde olmalı (%)', v_kural;
  end if;
  if v_kural -> 'y' <> '["sira","durum"]'::jsonb then
    raise exception 'KTL-154 guard: katalog_kategori panel kolonları değişmiş (%)', v_kural -> 'y';
  end if;
  -- P ∩ Y: her tabloda yalnız `durum`; tek istisna katalog_kategori.sira.
  foreach t in array public.katalog_tablolar() loop
    v_kural := public.katalog_tablo_kurali(t);
    if v_kural is not null then
      select array_agg(x) into v_ortak from jsonb_array_elements_text(v_kural -> 'p') x
       where v_kural -> 'y' ? x and x <> 'durum' and not (t = 'katalog_kategori' and x = 'sira');
      if v_ortak is not null then
        raise exception 'KTL-154 guard: % tablosunda P ve Y kümeleri beklenmedik biçimde çakışıyor: %', t, v_ortak;
      end if;
    end if;
  end loop;
  if (select p.proconfig from pg_proc p where p.oid = v_oid) is distinct from array['search_path=""']
     or exists (select 1 from pg_proc p where p.oid = v_oid and (p.prosecdef or p.provolatile <> 'i')) then
    raise exception 'KTL-154 guard: katalog_tablo_kurali INVOKER, immutable ve search_path="" olmalı';
  end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute')
     or has_function_privilege('service_role', v_oid, 'execute') then
    raise exception 'KTL-154 guard: katalog_tablo_kurali bir istemci rolüne açık';
  end if;
  if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
              where p.oid = v_oid and a.grantee = 0) then
    raise exception 'KTL-154 guard: katalog_tablo_kurali PUBLIC için açık';
  end if;
end
$guard$;

commit;
