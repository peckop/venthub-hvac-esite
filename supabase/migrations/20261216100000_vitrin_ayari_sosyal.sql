-- KTL-151 · KATALOG: vitrin_ayari.sosyal jsonb (kiracının sosyal hesap bağlantıları, dizi) — Ürün URN-200 için, OPS emri 15 Aralık 2026
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN
-- ═════════════════════════════════════════════════════════════════════════════
-- Vitrin altbilgisi ve iletişim sayfası şirketin sosyal hesap bağlantılarını gösterecek. Kaynak: prototipte Mağaza › Site bilgileri ayarı; prototip yalnız
-- https kabul eder. Bağlantı kiracı başına tek satırdaki vitrin ayarının parçasıdır (M1 vitrin_ayari_tenant_tek_uq), kendi tablosu yoktur.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR (tek işlem, idempotent)
-- ═════════════════════════════════════════════════════════════════════════════
-- 1) vitrin_ayari.sosyal jsonb not null default '[]'. TEK CHECK (vitrin_ayari_sosyal_ck), sabit platform listesi YOK (Recep isteği, 15 Aralık: kiracı istediği kadar bağlantı ekler):
--    · değer bir DİZİDİR (sıra dizi sırasıdır), en çok 12 öğe;
--    · her öğe yalnız `ad` ve `url` anahtarlı nesnedir, ikisi de metin;
--    · `ad`: 1-40 karakter, yalnız harf (ASCII + Türkçe harfler), rakam, boşluk ve . _ + ( ) & -; `<`, `>`, tırnak, ters bölü ve görünmez karakter giremez;
--    · `url`: küçük harfli `https://` ile başlar, ana makine adı boş değil, yalnız yazdırılabilir ASCII (Türkçe harfli adres yüzde kodlamalı yazılır), en çok 255 karakter,
--      `kullanıcı:parola@` (kullanıcı bilgisi; yetki bölümünde ilk `/`, `?` ya da `#` öncesi `@`) ve boşluk içermez; yoldaki `@` (ör. /@hesap) serbesttir;
--    · tüm değerde `<`, `>`, `'` ve `\` yok (okuyan tarafta betik enjeksiyonu yüzeyini daraltır).
--    Mevcut satırlarda kolon henüz yoktu (bu migration kolonu getirir); varsayılan [] geçerlidir.
-- 2) Okuma: `grant select (sosyal)` anon ve authenticated'a (M2 §11: tablo düzeyi SELECT geri alınmıştı, kolon düzeyi yetki kolon kolon verilir; yeni kolon kendiliğinden
--    görünmez). Kiracı ve yayında süzgecini mevcut RLS politikası (vitrin_ayari_okuma_yayinda) uygular; politika değişmez. İç kolonlar (sirket, yasal_deger, satis_kipi)
--    HÂLÂ anon için kapalıdır. Tabloya yeni yetki verilmez: tablo ACL'si (relacl) uygulamadan önce ve sonra karşılaştırılır, farklıysa işlem düşer.
-- 3) Yazım: katalog_tablo_kurali içinde vitrin_ayari panel (Y) listesine `sosyal` eklenir (paket P listesinde değil: ayarı panel yazar, Mağaza › Site bilgileri).
--    Sınıflanmamış kolon bekçisi (M2) ve P/Y çakışma bekçisi bu migration'ın kendi bekçisinde yeniden ölçülür. Gövde, KTL-148 gövdesinin (md5 7e0a8d23…) tek bir
--    dizesi değiştirilerek kurulur; sapma varsa migration düşer ve hiçbir şeyi ezmez.
--
-- ETKİ ve SINIR: veri yazılmaz (varsayılan {} mevcut satırı geçerli kılar). Doğrulama CHECK'tedir (tek otorite); katalog_yukle bir CHECK ihlalini hata olarak
-- döndürür ve partide "hiçbir satır yazılmadı" kuralı geçerlidir. Ek RLS, tetik ya da fonksiyon yok. anon ve authenticated için tablo düzeyi yetki YOK; yalnız kolon düzeyi
-- SELECT(sosyal) eklenir.
--
-- GERİ ALMA: scripts/db/geri-alma/20261216100000_vitrin_ayari_sosyal.geri-al.sql (kolon ve kısıtlar düşer; kolondaki veri GİDER, yeniden yazılabilir).
-- KURAL 13: merge = prod'a otomatik uygulama; yalnız Recep onayıyla birleşir. TİP DOSYASI: apps/site tipleri Ürün'ün işidir (URN-200); şema tabanı
-- birleşmeden sonra sema-tabani-uret.yml ile üretilir.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ön-guard: tablo ve fonksiyon var; gövde ya KTL-148 gövdesi (md5) ya da bu migration'ın ikinci uygulaması (sosyal zaten sınıflı)
do $on$
declare
  v_govde text;
begin
  if to_regclass('public.vitrin_ayari') is null then
    raise exception 'KTL-151 ön-guard: vitrin_ayari yok (M1 uygulanmamış)';
  end if;
  select p.prosrc into v_govde from pg_proc p where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)');
  if v_govde is null then
    raise exception 'KTL-151 ön-guard: katalog_tablo_kurali yok (M2 uygulanmamış)';
  end if;
  if md5(v_govde) is distinct from '7e0a8d236b958bde8d64f2ce86cd0c2b'
     and v_govde !~ '''vitrin_ayari'', '''', '''', ''garanti_yil,stok_gosterimi,sirket,yasal_deger,durum,sosyal'', ''kaynak,satis_kipi''' then
    raise exception 'KTL-151 ön-guard: katalog_tablo_kurali gövdesi KTL-148 gövdesi değil (md5 %, beklenen 7e0a8d236b958bde8d64f2ce86cd0c2b); başka bir değişiklik ezilmesin diye migration durdu', md5(v_govde);
  end if;
end
$on$;

create temp table if not exists _ktl151_acl on commit drop as
  select c.relacl::text as tablo_acl from pg_class c where c.oid = 'public.vitrin_ayari'::regclass;

-- 1) kolon ve kısıtlar
alter table public.vitrin_ayari add column if not exists sosyal jsonb not null default '[]';
alter table public.vitrin_ayari alter column sosyal set default '[]';

alter table public.vitrin_ayari drop constraint if exists vitrin_ayari_sosyal_nesne_ck;
alter table public.vitrin_ayari drop constraint if exists vitrin_ayari_sosyal_https_ck;
alter table public.vitrin_ayari drop constraint if exists vitrin_ayari_sosyal_ck;
alter table public.vitrin_ayari add constraint vitrin_ayari_sosyal_ck
  check (case when jsonb_typeof(sosyal) = 'array'
    then jsonb_array_length(sosyal) <= 12
         and not jsonb_path_exists(sosyal, 'strict $[*] ? (@.type() != "object")')
         and not jsonb_path_exists(sosyal, '$[*] ? (@.type() != "object" || !(@.ad.type() == "string") || !(@.url.type() == "string") || exists(@.keyvalue() ? (@.key != "ad" && @.key != "url")) || !(@.ad like_regex "^[A-Za-z0-9ÇçĞğİıÖöŞşÜü ._+()&-]{1,40}$") || !(@.url like_regex "^.{1,255}$") || !(@.url like_regex "^[ -~]*$") || !(@.url like_regex "^https://[^/@?#[:space:][:cntrl:]]+([/?#][^[:space:][:cntrl:]]*)?$"))')
         and sosyal::text !~ '[<>\\'']'
    else false end) not valid;
-- validate COMMIT'ten SONRA (dosya sonu): aynı işlemde not valid + validate, doğrulama süresince okumayı kilitler (INV-MIGRATION-3).

comment on column public.vitrin_ayari.sosyal is 'Sosyal hesap bağlantıları (KTL-151): en çok 12 öğelik dizi, sıra dizi sırasıdır; öğe {"ad": görünen platform adı (1-40 karakter, harf rakam boşluk . _ + ( ) & -), "url": https:// ile başlayan ASCII adres, en çok 255 karakter, kullanıcı:parola@ yok} (CHECK). Anon okuyabilir (kolon düzeyi SELECT); yazıcı panel (Mağaza > Site bilgileri).';

-- 2) okuma: yalnız bu kolon (tablo düzeyi yetki değişmez)
grant select (sosyal) on table public.vitrin_ayari to anon, authenticated;

-- 3) sınıflama: vitrin_ayari panel (Y) listesine sosyal
do $mig$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_def text;
  v_eski constant text := '(''vitrin_ayari'', '''', '''', ''garanti_yil,stok_gosterimi,sirket,yasal_deger,durum'', ''kaynak,satis_kipi'')';
  v_yeni constant text := '(''vitrin_ayari'', '''', '''', ''garanti_yil,stok_gosterimi,sirket,yasal_deger,durum,sosyal'', ''kaynak,satis_kipi'')';
  v_say int;
begin
  v_def := pg_get_functiondef(v_oid);
  v_say := (length(v_def) - length(replace(v_def, v_eski, ''))) / length(v_eski);
  if v_say = 0 then
    if position(v_yeni in v_def) > 0 then return; end if; -- zaten sınıflı (idempotent)
    raise exception 'KTL-151: katalog_tablo_kurali içinde vitrin_ayari satırı beklenen biçimde bulunamadı, değişiklik yapılmadı';
  elsif v_say <> 1 then
    raise exception 'KTL-151: vitrin_ayari satırı % kez bulundu, 1 bekleniyordu', v_say;
  end if;
  execute replace(v_def, v_eski, v_yeni);
end
$mig$;

-- bekçi
do $guard$
declare
  v_kural jsonb := public.katalog_tablo_kurali('vitrin_ayari');
  v_eksik text[];
  v_acl_once text := (select tablo_acl from _ktl151_acl);
  v_acl_sonra text := (select c.relacl::text from pg_class c where c.oid = 'public.vitrin_ayari'::regclass);
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
begin
  -- sınıflama: sosyal yalnız Y'de; P ve Y çakışmaz; tablodaki her kolon sınıflı; kuraldaki her kolon tabloda var
  if not (v_kural -> 'y' ? 'sosyal') then raise exception 'bekçi: sosyal panel (Y) listesinde değil'; end if;
  if v_kural -> 'p' ? 'sosyal' then raise exception 'bekçi: sosyal paket (P) listesinde olmamalı'; end if;
  select array_agg(a.attname::text) into v_eksik
    from pg_attribute a
   where a.attrelid = 'public.vitrin_ayari'::regclass and a.attnum > 0 and not a.attisdropped
     and a.attname::text <> all (array['id', 'tenant_id', 'created_at', 'updated_at'])
     and not (v_kural -> 'p' ? a.attname::text) and not (v_kural -> 'y' ? a.attname::text) and not (v_kural -> 'kimse' ? a.attname::text);
  if v_eksik is not null then raise exception 'bekçi: vitrin_ayari sınıflanmamış kolon: %', v_eksik; end if;
  -- tablo ACL'i değişmedi: yeni yetki yalnız kolon düzeyinde
  if v_acl_once is distinct from v_acl_sonra then
    raise exception 'bekçi: vitrin_ayari tablo ACL''i değişti (önce %, sonra %)', v_acl_once, v_acl_sonra;
  end if;
  if has_table_privilege('anon', 'public.vitrin_ayari', 'select') or has_table_privilege('authenticated', 'public.vitrin_ayari', 'select') then
    raise exception 'bekçi: anon/authenticated tablo düzeyi SELECT almamalı (iç kolonlar kapalı kalır)';
  end if;
  if has_table_privilege('anon', 'public.vitrin_ayari', 'insert,update,delete') or has_table_privilege('authenticated', 'public.vitrin_ayari', 'insert,update,delete') then
    raise exception 'bekçi: anon/authenticated yazma yetkisi almamalı';
  end if;
  if has_column_privilege('anon', 'public.vitrin_ayari', 'sosyal', 'insert,update') or has_column_privilege('authenticated', 'public.vitrin_ayari', 'sosyal', 'insert,update') then
    raise exception 'bekçi: sosyal kolonuna anon/authenticated yazamamalı';
  end if;
  if not has_column_privilege('anon', 'public.vitrin_ayari', 'sosyal', 'select') or not has_column_privilege('authenticated', 'public.vitrin_ayari', 'sosyal', 'select') then
    raise exception 'bekçi: sosyal kolonu anon/authenticated okuyabilmeli';
  end if;
  if has_column_privilege('anon', 'public.vitrin_ayari', 'sirket', 'select') or has_column_privilege('anon', 'public.vitrin_ayari', 'yasal_deger', 'select')
     or has_column_privilege('anon', 'public.vitrin_ayari', 'satis_kipi', 'select')
     or has_column_privilege('authenticated', 'public.vitrin_ayari', 'sirket', 'select') or has_column_privilege('authenticated', 'public.vitrin_ayari', 'yasal_deger', 'select')
     or has_column_privilege('authenticated', 'public.vitrin_ayari', 'satis_kipi', 'select') then
    raise exception 'bekçi: iç kolonlar (sirket, yasal_deger, satis_kipi) anon için kapalı kalmalı';
  end if;
  -- fonksiyon ACL'i kapalı, INVOKER
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') or has_function_privilege('service_role', v_oid, 'execute') then
    raise exception 'bekçi: katalog_tablo_kurali ACL kapalı olmalı';
  end if;
  if (select p.prosecdef from pg_proc p where p.oid = v_oid) then raise exception 'bekçi: katalog_tablo_kurali DEFINER olmamalı'; end if;
end
$guard$;

commit;

-- Ayrı işlem: kolon yeni olduğu için satırlar varsayılan [] taşır; doğrulama başarısız olursa migration kırmızı olur, yeniden koşum güvenlidir.
set lock_timeout = '5s';
set statement_timeout = '60s';
alter table public.vitrin_ayari validate constraint vitrin_ayari_sosyal_ck;
