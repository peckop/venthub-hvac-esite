-- ALT-311 — FİNANS TABLOLARINDA DENETİM İZİ SIZINTISI: cari_finans, cari_teminat ve cari_banka denetimi GİZLİ KİPTE
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (plan docs/plans/alt311-finans-denetim-izi-2026-12-15.md v3; cetveller docs/standards/migration-safety-standard.md,
-- docs/standards/denetim-izi-standard.md §9, docs/standards/rls-yetki-karari-standard.md §9; kural 11, 13, 14)
-- ═════════════════════════════════════════════════════════════════════════════
-- ERP-1b (20261215130000_erp1b_cari_proje_yer.sql) finans sınıfı tablolarında (istemciye grant yok, erişim yalnız yetkili DEFINER RPC) cari_finans ve
-- cari_teminat denetimini denetim_izi_yaz() ile bıraktı: INSERT ve DELETE'te tüm satır, UPDATE'te değişen kolonun eski ve yeni değeri
-- admin_audit_log'a AÇIK yazılır. admin_audit_log okuması is_admin_user() (JWT claim) ile yapılır, finans RPC'leri erp_yetki_k() (kullanici_rol ve
-- tenant_roles) ile: iki rol modeli, yani denetim izi okuyucusu finans kapısının alt kümesi DEĞİLDİR (bayat token, claim admin iken daha düşük firma
-- rolü). Bu dosya, finans değerinin denetim izinden okunan ikinci yolunu kapatır. Okuma politikası DEĞİŞMEZ. Prod'da bu tablolarda ve denetim izinde
-- satır YOKTU (15 Aralık ölçümü: 0/0/0/0 ve admin_audit_log'da dokuz ERP tablosu için 0): geriye dönük temizlik gerekmez.
--
-- NE DEĞİŞİR (yeni tablo, kolon ya da fonksiyon imzası YOK; src/types/database.types.ts etkilenmez):
--   1) denetim_izi_maskeli_yaz(): yeni bağımsız değişken acik:<kolon> ve GİZLİ KİP. En az bir acik: varsa, acik ya da maske listesinde OLMAYAN her kolon
--      {"dolu": bool} yazılır (değer ASLA yazılmaz); UPDATE'te gizli kolon için after.<kolon>_degisti = true her değişimde. Fark HAM değerde
--      hesaplanır. Varsayılan gizlidir: tabloya sonradan eklenen kolon hiçbir değişiklik gerekmeden gizli doğar. acik: taşımayan tetik (cari) eski
--      açık kipte AYNEN çalışır. Boş ad, tekrar, acik/maske çakışması, listelenen kolonun satırda olmaması 22023 verir.
--   2) denetim_izi_yaz(): tanımadığı bağımsız değişkeni artık sessizce yok saymaz: bilinmeyen anahtar, boş atla: adı ve yontem:iste dışı değer 22023.
--      Gövde yalnız bu dalla değişir (eski gövde BİREBİR korunur; md5 değişir). atla:<kolon> kolon varlığı çalışma zamanında DOĞRULANMAZ (sonradan
--      düşürülen kolon sıcak tablonun denetimini kırmasın); doğrulama aşağıdaki ön-guard'da ve CI'dadır.
--   3) Üç tetik denetim_izi_maskeli_yaz'a geçer; açık yazılan kolonlar: id, tenant_id, cari_id, created_at, updated_at (kimlik ve tarih damgası, finans
--      değeri değil). cari_banka'da ayrıca iban ilk4_son4 maskeli kalır; banka, sube, para, birincil gizli. cari tetiği DEĞİŞMEZ.
--
-- KAYIP (OPS kararı, kabul edildi): gizli kolonun eski ve yeni değeri hiçbir yerde saklanmaz; denetim izi yalnız alan adı, değişti mi ve dolu mu bilgisini
-- taşır. blokaj ve birincil iki durumlu ve NOT NULL olduğundan dolu hep true'dur: bilgi <kolon>_degisti işaretindedir. Değer gerekirse finans yetkili
-- RPC'den okunur.
--
-- SIRA VE ATOMİKLİK: tek işlem. Ön-guard önce her canlı denetim tetiğinin bağımsız değişkenlerini gramere ve tablo kolonlarına karşı doğrular
-- (denetim_izi_yaz için 49 canlı tetik, 15 Aralık ölçümü); uymayan varsa HİÇBİR ŞEY değişmez. Son-guard sonucu doğrular. Hata yakalayıcı YOK (fail-closed).
-- Uygulanmış ERP-1b dosyası DEĞİŞMEZ (prod defteri dosyayı adıyla tutar); bu dosya yeni migration'dır.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA: scripts/db/geri-alma/20261215150000_alt311_finans_denetim_gizle.geri-al.sql (ELLE; açık onay bayrağı ister: güvenlik gerilemesi,
-- finans değeri yeniden açık yazılır). Tam geri alma sırası geri2 sonra geri1 ise bu dosya geri alınmaz ve denetim_izi_yaz bu dosyanın gövdesinde kalır
-- (zararsız: yalnız bilinmeyen anahtarı reddeder). ledger satırı elle yönetilir.
-- ⚠ scripts/db/rollback/20261208120000_katalog_yukle_m2_geri_al.sql denetim_izi_yaz gövdesini ESKİ tanıma yazar; o dosya bu dosyadan sonra koşulursa bu
-- dosyanın denetim_izi_yaz değişikliğini ezer (M2 geri almasının zaten kapsamı budur; önce bu dosya geri alınır, sonra o).
-- ═════════════════════════════════════════════════════════════════════════════

-- ⭐ZAMAN AŞIMLARI (INV-MIGRATION-3): tetik ve fonksiyon değişimi kısa kilit alır; kilit beklerse migration hızlı başarısız olsun.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ═════════════════════════════════════════════════════════════════════════════
-- 1) ÖN-GUARD: gövdeler bilinen tanımlardan biri mi; canlı denetim tetiklerinin bağımsız değişkenleri gramere ve kolonlara uyuyor mu
-- ═════════════════════════════════════════════════════════════════════════════
-- Sayımlar mutlak değil, DELTA ile doğrulanır (ikinci uygulamada finans tetikleri zaten maskeli: delta 0). Değerler işlem-yerel ayara kaydedilir.
do $guard$
declare
  v_yaz oid := to_regprocedure('public.denetim_izi_yaz()');
  v_mask oid := to_regprocedure('public.denetim_izi_maskeli_yaz()');
  v_md5 text;
  v_t record;
  v_args text[];
  v_arg text;
  v_kolon text;
  v_ok boolean;
  v_acik text[];
  v_maske text[];
  v_yaz_say integer;
  v_mask_say integer;
  v_gecen integer;
begin
  if v_yaz is null or v_mask is null
     or to_regclass('public.cari_finans') is null or to_regclass('public.cari_teminat') is null or to_regclass('public.cari_banka') is null then
    raise exception 'alt311 guard: once 20261215130000_erp1b_cari_proje_yer.sql uygulanmali (denetim fonksiyonlari ya da finans tablolari yok)' using errcode = 'P0001';
  end if;

  select md5(replace(p.prosrc, E'\r', '')) into v_md5 from pg_proc p where p.oid = v_yaz;
  if v_md5 not in ('b46118fdcbb66253848410facd94e394', '751cba04882c31515056963973f89138') then
    raise exception 'alt311 guard: denetim_izi_yaz govdesi bilinen iki tanimdan biri degil (md5 %)', v_md5 using errcode = 'P0001';
  end if;
  select md5(replace(p.prosrc, E'\r', '')) into v_md5 from pg_proc p where p.oid = v_mask;
  if v_md5 not in ('026f192e67cdf747fe25c172dc33c7f9', '523c4c829e1035ef9f5ee0c341de94e5') then
    raise exception 'alt311 guard: denetim_izi_maskeli_yaz govdesi bilinen iki tanimdan biri degil (md5 %)', v_md5 using errcode = 'P0001';
  end if;

  -- tgargs: encode(.., 'escape') bayt dizisini metne çevirir, bağımsız değişkenler \000 ile ayrılır (convert_from canlıda 22021 verir: KULLANILMAZ).
  for v_t in
    select t.tgrelid, t.tgrelid::regclass::text as tablo, t.tgname, t.tgfoid, t.tgargs
      from pg_trigger t
     where not t.tgisinternal and t.tgnargs > 0 and t.tgfoid in (v_yaz, v_mask)
     order by 2, 3
  loop
    v_args := string_to_array(regexp_replace(encode(v_t.tgargs, 'escape'), '\\000$', ''), '\000');
    v_acik := array[]::text[];
    v_maske := array[]::text[];
    foreach v_arg in array v_args loop
      v_kolon := null;
      if v_arg = 'yontem:iste' then
        v_ok := true;
      elsif v_arg like 'atla:%' then
        v_kolon := substr(v_arg, 6);
        v_ok := v_kolon <> '';
      elsif v_t.tgfoid = v_mask and v_arg like 'acik:%' then
        v_kolon := substr(v_arg, 6);
        v_ok := v_kolon <> '' and not (v_acik @> array[v_kolon]) and not (v_maske @> array[v_kolon]);
        v_acik := v_acik || v_kolon;
      elsif v_t.tgfoid = v_mask and v_arg like 'maske:%' and position('=' in v_arg) > 7 then
        v_kolon := substr(v_arg, 7, position('=' in v_arg) - 7);
        v_ok := substr(v_arg, position('=' in v_arg) + 1) in ('ilk4_son4', 'son4')
                and not (v_acik @> array[v_kolon]) and not (v_maske @> array[v_kolon]);
        v_maske := v_maske || v_kolon;
      else
        v_ok := false;
      end if;
      if v_ok and v_kolon is not null then
        v_ok := exists (select 1 from pg_attribute a
                         where a.attrelid = v_t.tgrelid and a.attname = v_kolon and a.attnum > 0 and not a.attisdropped);
      end if;
      if not v_ok then
        raise exception 'alt311 guard: % tetigi % (%) tanimsiz, bicimsiz, tekrarli ya da kolonu olmayan bagimsiz degisken tasiyor: %',
          case when v_t.tgfoid = v_mask then 'denetim_izi_maskeli_yaz' else 'denetim_izi_yaz' end, v_t.tgname, v_t.tablo, v_arg
          using errcode = '22023';
      end if;
    end loop;
  end loop;

  select count(*) filter (where t.tgfoid = v_yaz), count(*) filter (where t.tgfoid = v_mask)
    into v_yaz_say, v_mask_say
    from pg_trigger t
   where not t.tgisinternal and t.tgfoid in (v_yaz, v_mask);
  select count(*) into v_gecen
    from pg_trigger t
   where not t.tgisinternal and t.tgfoid = v_yaz
     and t.tgrelid in ('public.cari_finans'::regclass, 'public.cari_teminat'::regclass);
  perform set_config('alt311.yaz_sayi', v_yaz_say::text, true);
  perform set_config('alt311.maske_sayi', v_mask_say::text, true);
  perform set_config('alt311.gecen', v_gecen::text, true);
  -- denetim_izi_yaz ACL, sahip ve yapılandırma: create or replace bunları korur; son-guard öncesiyle EŞİT mi bakar (gölgede ACL prod'dan farklı olabilir).
  perform set_config('alt311.yaz_acl', (select coalesce(p.proacl::text, 'NULL') from pg_proc p where p.oid = v_yaz), true);
  perform set_config('alt311.yaz_sahip', (select p.proowner::regrole::text from pg_proc p where p.oid = v_yaz), true);
end
$guard$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 2) denetim_izi_yaz: eski gövde BİREBİR + yalnız bilinmeyen-argüman dalı (22023). security definer ve search_path create or replace'te
-- yazılmazsa DÜŞER; bu yüzden yeniden yazılır. ACL ve sahip create or replace ile korunur (grant ya da revoke YAZILMAZ).
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function public.denetim_izi_yaz()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $f$
declare
  v_eski    jsonb;
  v_yeni    jsonb;
  v_pk      text;
  v_tenant  uuid;
  v_before  jsonb;
  v_after   jsonb;
  v_anahtar text;
  v_atla    text[] := array['updated_at'];
  v_iste    boolean := false;
  v_arg     text;
  v_hdr     text;
  v_yontem  text;
  v_oturum  text;
  v_ek      text;
  v_cagiran text;
begin
  -- TG_ARGV sözleşmesi: `atla:<kolon>` = diff'ten ele · `yontem:iste` = başlıksızda BILINMIYOR etiketi.
  -- ALT-311: başka her bağımsız değişken (bilinmeyen anahtar, boş atla: adı, yontem: ile başka değer) 22023 verir; eskiden sessizce yok sayılırdı
  -- ve yanlış yazılmış bir tetik ne hata verirdi ne beklenen davranışı sağlardı. atla:<kolon> kolonunun varlığı burada DOĞRULANMAZ (sonradan
  -- düşürülen kolon sıcak tablonun denetimini kırmasın); o doğrulama uygulama anında ön-guard'da ve CI'dadır.
  if tg_nargs > 0 then
    foreach v_arg in array tg_argv loop
      if v_arg like 'atla:%' and length(v_arg) > 5 then
        v_atla := v_atla || substr(v_arg, 6);
      elsif v_arg = 'yontem:iste' then
        v_iste := true;
      else
        raise exception 'denetim_izi_yaz: bilinmeyen ya da bicimsiz bagimsiz degisken' using errcode = '22023';
      end if;
    end loop;
  end if;

  -- Başlıklar (PostgREST `request.headers`, anahtarlar küçük harf). Boş dize / geçersiz JSON / dışı değer = NULL.
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_input_is_valid(v_hdr, 'jsonb') then
    v_yontem := (v_hdr::jsonb) ->> 'x-degisiklik-yontemi';
    v_oturum := (v_hdr::jsonb) ->> 'x-degisiklik-oturumu';
  end if;
  if v_yontem is not null
     and v_yontem not in ('panel', 'liste', 'csv', 'yeniden_hesap', 'maliyet_yenileme', 'sistem') then
    v_yontem := null;
  end if;
  if v_oturum is not null
     and v_oturum !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_oturum := null;
  end if;
  v_ek := case
            when v_yontem is not null then ' | yontem=' || v_yontem
            when v_iste then ' | yontem=BILINMIYOR'
            else ''
          end
       || case when v_oturum is not null then ' | oturum=' || v_oturum else '' end;

  -- ALT-245 M2: katalog_yukle işlem-yerel `katalog.cagiran` ayarını yazar; kapalı listedeki değer cagiran_kaynak kolonuna gider, başka her şey NULL.
  -- KANIT DEĞİL, ATIF YARDIMI: ham SQL oturumu ayarı taklit edebilir. Etiketsiz yazımı REDDETMEK bu fonksiyonun işi değil (kayıtçıdır; ret BEFORE tetikte).
  v_cagiran := nullif(current_setting('katalog.cagiran', true), '');
  if v_cagiran is not null and v_cagiran <> all (array['panel', 'katalog_betigi', 'unopim_paketi']) then
    v_cagiran := null;
  end if;

  v_eski := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_yeni := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;

  -- Satır kimliği ve tenant JSONB üzerinden okunur: olmayan alan hatası doğmaz (REC-292 notu).
  v_pk     := coalesce(v_yeni->>'id', v_eski->>'id',
                       case when tg_table_name = 'katalog_model_stok' then coalesce(v_yeni->>'model_id', v_eski->>'model_id') end);
  v_tenant := nullif(coalesce(v_yeni->>'tenant_id', v_eski->>'tenant_id'), '')::uuid;

  if tg_op = 'UPDATE' then
    -- NO-OP UPDATE ELEMESİ: `ON CONFLICT DO UPDATE` satır değişmese de tetiği ateşler; elenmezse tablo
    -- kendi gürültüsüyle dolar. `updated_at` her tabloda, ek elemeler `atla:` argümanıyla.
    v_before := '{}'::jsonb;
    v_after  := '{}'::jsonb;
    for v_anahtar in select jsonb_object_keys(v_yeni)
    loop
      if v_anahtar <> all (v_atla) and (v_yeni->v_anahtar) is distinct from (v_eski->v_anahtar) then
        v_before := v_before || jsonb_build_object(v_anahtar, v_eski->v_anahtar);
        v_after  := v_after  || jsonb_build_object(v_anahtar, v_yeni->v_anahtar);
      end if;
    end loop;

    -- Anlamlı değişiklik yoksa satır YAZILMAZ. Fail-open DEĞİL: yazılacak bir olgu yok.
    if v_after = '{}'::jsonb then
      return new;
    end if;
  else
    v_before := v_eski;
    v_after  := v_yeni;
  end if;

  -- ⛔Hata yakalayıcı YOK — fail-closed, kasıtlı (REC-292 OPS H1).
  if v_tenant is null then
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, cagiran_kaynak)
    values (
      auth.uid(),
      tg_table_name,
      v_pk,
      tg_op,
      v_before,
      v_after,
      'REC-292 DML tetigi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
        || 'session_user=' || session_user
        || ' | tenant DAMGASI VARSAYILANDIR (tabloda tenant_id yok)'
        || v_ek,
      v_cagiran
    );
  else
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id, cagiran_kaynak)
    values (
      auth.uid(),
      tg_table_name,
      v_pk,
      tg_op,
      v_before,
      v_after,
      'REC-292 DML tetigi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
        || 'session_user=' || session_user
        || v_ek,
      v_tenant,
      v_cagiran
    );
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$f$;
comment on function public.denetim_izi_yaz() is
  'REC-292: DML denetim izi. FAIL-CLOSED (hata yakalayici YOK, kasitli). tenant ve id JSONB uzerinden okunur. REC-412 Faz 0.5: TG_ARGV atla:<kolon> / yontem:iste; istek basligi x-degisiklik-yontemi ve x-degisiklik-oturumu comment alanina yazilir (istemci beyani). TRUNCATE bu tetigi ATESLEMEZ. ALT-245 M2: katalog_yukle islem-yerel katalog.cagiran ayari (panel, katalog_betigi, unopim_paketi) admin_audit_log.cagiran_kaynak kolonuna yazilir; kanit degil atif yardimidir. katalog_model_stok satir kimligi model_id. ALT-311: tanimadigi bagimsiz degiskeni (bilinmeyen anahtar, bos atla: adi, yontem:iste disinda deger) 22023 ile reddeder; atla:<kolon> kolon varligi calisma zamaninda dogrulanmaz (uygulama on-guardi ve CI dogrular). Finans sinifi tablolar (cari_finans, cari_teminat, cari_banka) denetim_izi_maskeli_yaz kullanir.';

-- ═════════════════════════════════════════════════════════════════════════════
-- 3) denetim_izi_maskeli_yaz: acik:<kolon> ve gizli kip (A1-A10, plan §5.1). Eski sözleşme (atla:, yontem:iste, maske:, başlıklar, row_pk, tenant,
-- comment, no-op UPDATE elemesi, fail-closed) AYNEN; yeni: acik:, gizli kip, <kolon>_degisti, tekrar ve çakışma reddi.
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function public.denetim_izi_maskeli_yaz()
returns trigger
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_eski jsonb;
  v_yeni jsonb;
  v_eski_m jsonb;
  v_yeni_m jsonb;
  v_pk text;
  v_tenant uuid;
  v_before jsonb;
  v_after jsonb;
  v_anahtar text;
  v_atla text[] := array['updated_at'];
  v_maske jsonb := '{}'::jsonb;
  v_acik text[] := array[]::text[];
  v_gizli boolean := false;
  v_iste boolean := false;
  v_arg text;
  v_kolon text;
  v_bicim text;
  v_hdr text;
  v_yontem text;
  v_oturum text;
  v_ek text;
begin
  -- Bağımsız değişken sözleşmesi: atla:<kolon> · yontem:iste · maske:<kolon>=<biçim> · acik:<kolon> (ALT-311). Başka her şey, boş ad,
  -- tekrar ve acik/maske çakışması 22023 verir (yazım hatası yazımı durdurur; değer açık yazılmaz).
  if tg_nargs > 0 then
    foreach v_arg in array tg_argv loop
      if v_arg like 'atla:%' and length(v_arg) > 5 then
        v_atla := v_atla || substr(v_arg, 6);
      elsif v_arg = 'yontem:iste' then
        v_iste := true;
      elsif v_arg like 'acik:%' then
        v_kolon := substr(v_arg, 6);
        if v_kolon = '' or v_acik @> array[v_kolon] or v_maske ? v_kolon then
          raise exception 'denetim_izi_maskeli_yaz: bos, tekrarlanan ya da cakisan acik bagimsiz degiskeni' using errcode = '22023';
        end if;
        v_acik := v_acik || v_kolon;
      elsif v_arg like 'maske:%' and position('=' in v_arg) > 6 then
        v_kolon := substr(v_arg, 7, position('=' in v_arg) - 7);
        v_bicim := substr(v_arg, position('=' in v_arg) + 1);
        if v_kolon = '' or v_bicim not in ('ilk4_son4', 'son4') then
          raise exception 'denetim_izi_maskeli_yaz: bilinmeyen maske bicimi' using errcode = '22023';
        end if;
        if v_maske ? v_kolon or v_acik @> array[v_kolon] then
          raise exception 'denetim_izi_maskeli_yaz: tekrarlanan ya da cakisan maske bagimsiz degiskeni' using errcode = '22023';
        end if;
        v_maske := v_maske || jsonb_build_object(v_kolon, v_bicim);
      else
        raise exception 'denetim_izi_maskeli_yaz: bilinmeyen ya da bicimsiz bagimsiz degisken' using errcode = '22023';
      end if;
    end loop;
  end if;

  -- GİZLİ KİP: en az bir acik:<kolon> varsa, acik ya da maske listesinde OLMAYAN her kolon {"dolu": bool} yazılır (varsayılan gizli: tabloya sonradan
  -- eklenen kolon hiçbir değişiklik gerekmeden gizli doğar). acik: yoksa eski kip: listede olmayan her kolon ham yazılır (cari tetiği).
  v_gizli := cardinality(v_acik) > 0;

  -- Başlıklar (PostgREST request.headers, anahtarlar küçük harf). Boş dize / geçersiz JSON / dışı değer = NULL.
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_catalog.pg_input_is_valid(v_hdr, 'jsonb') then
    v_yontem := (v_hdr::jsonb) ->> 'x-degisiklik-yontemi';
    v_oturum := (v_hdr::jsonb) ->> 'x-degisiklik-oturumu';
  end if;
  if v_yontem is not null
     and v_yontem not in ('panel', 'liste', 'csv', 'yeniden_hesap', 'maliyet_yenileme', 'sistem') then
    v_yontem := null;
  end if;
  if v_oturum is not null
     and v_oturum !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_oturum := null;
  end if;
  v_ek := case
            when v_yontem is not null then ' | yontem=' || v_yontem
            when v_iste then ' | yontem=BILINMIYOR'
            else ''
          end
       || case when v_oturum is not null then ' | oturum=' || v_oturum else '' end;

  v_eski := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_yeni := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;

  -- Listelenen her kolon (acik ve maske) satırda bulunmalı: yazım hatası değerin açık yazılmasına ya da sessizce atlanmasına yol açmasın.
  for v_kolon in select jsonb_object_keys(v_maske) union all select unnest(v_acik)
  loop
    if not (coalesce(v_yeni, v_eski) ? v_kolon) then
      raise exception 'denetim_izi_maskeli_yaz: listelenen kolon satirda yok' using errcode = '22023';
    end if;
  end loop;

  -- Maskeli kopyalar: ham JSON ile aynı, yalnız maske kolonları maskeli. jsonb_set katıdır: to_jsonb(NULL::text) SQL NULL verir ve
  -- tüm nesneyi NULL yapardı; bu yüzden NULL kolon açıkça JSON null olur.
  v_eski_m := v_eski;
  v_yeni_m := v_yeni;
  for v_kolon, v_bicim in select m.key, m.value from jsonb_each_text(v_maske) m
  loop
    if v_eski is not null then
      v_eski_m := jsonb_set(v_eski_m, array[v_kolon],
        coalesce(to_jsonb(case v_bicim
                            when 'ilk4_son4' then public.erp_maske_ilk4_son4(v_eski ->> v_kolon)
                            else public.erp_maske_son4(v_eski ->> v_kolon)
                          end), 'null'::jsonb));
    end if;
    if v_yeni is not null then
      v_yeni_m := jsonb_set(v_yeni_m, array[v_kolon],
        coalesce(to_jsonb(case v_bicim
                            when 'ilk4_son4' then public.erp_maske_ilk4_son4(v_yeni ->> v_kolon)
                            else public.erp_maske_son4(v_yeni ->> v_kolon)
                          end), 'null'::jsonb));
    end if;
  end loop;

  -- Gizli kipte listede olmayan kolonun değeri yazılmaz: yalnız dolu mu. dolu = SQL NULL ya da JSON null DEĞİL ve (metinse) boşluktan
  -- ibaret DEĞİL (boolean false ve 0 dolu sayılır: blokaj gibi iki durumlu alanlarda bilgi <kolon>_degisti işaretindedir). jsonb_set'in
  -- üçüncü argümanı hiçbir zaman SQL NULL olmaz.
  if v_gizli then
    for v_kolon in select jsonb_object_keys(coalesce(v_yeni, v_eski))
    loop
      if v_acik @> array[v_kolon] or v_maske ? v_kolon then
        continue;
      end if;
      if v_eski is not null then
        v_eski_m := jsonb_set(v_eski_m, array[v_kolon], jsonb_build_object('dolu', coalesce(
          case
            when (v_eski -> v_kolon) is null then false
            when jsonb_typeof(v_eski -> v_kolon) = 'null' then false
            when jsonb_typeof(v_eski -> v_kolon) = 'string' then (v_eski ->> v_kolon) ~ '[^[:space:]]'
            else true
          end, false)));
      end if;
      if v_yeni is not null then
        v_yeni_m := jsonb_set(v_yeni_m, array[v_kolon], jsonb_build_object('dolu', coalesce(
          case
            when (v_yeni -> v_kolon) is null then false
            when jsonb_typeof(v_yeni -> v_kolon) = 'null' then false
            when jsonb_typeof(v_yeni -> v_kolon) = 'string' then (v_yeni ->> v_kolon) ~ '[^[:space:]]'
            else true
          end, false)));
      end if;
    end loop;
  end if;

  -- Satır kimliği ve tenant JSONB üzerinden okunur.
  v_pk := coalesce(v_yeni ->> 'id', v_eski ->> 'id');
  v_tenant := nullif(coalesce(v_yeni ->> 'tenant_id', v_eski ->> 'tenant_id'), '')::uuid;

  if tg_op = 'UPDATE' then
    -- Fark HAM değerlerde hesaplanır; yazılan değer maskeli ya da gizlidir. Anlamlı değişiklik yoksa satır YAZILMAZ (no-op UPDATE elemesi).
    -- Maske kolonunda maskeler eşit ama ham farklıysa <kolon>_degisti; gizli kolonda HER değişimde <kolon>_degisti (dolu iki yanda aynı çıkabilir).
    v_before := '{}'::jsonb;
    v_after := '{}'::jsonb;
    for v_anahtar in select jsonb_object_keys(v_yeni)
    loop
      if v_anahtar <> all (v_atla) and (v_yeni -> v_anahtar) is distinct from (v_eski -> v_anahtar) then
        v_before := v_before || jsonb_build_object(v_anahtar, v_eski_m -> v_anahtar);
        v_after := v_after || jsonb_build_object(v_anahtar, v_yeni_m -> v_anahtar);
        if v_maske ? v_anahtar then
          if (v_eski_m -> v_anahtar) is not distinct from (v_yeni_m -> v_anahtar) then
            v_after := v_after || jsonb_build_object(v_anahtar || '_degisti', true);
          end if;
        elsif v_gizli and not (v_acik @> array[v_anahtar]) then
          v_after := v_after || jsonb_build_object(v_anahtar || '_degisti', true);
        end if;
      end if;
    end loop;
    if v_after = '{}'::jsonb then
      return new;
    end if;
  else
    v_before := v_eski_m;
    v_after := v_yeni_m;
  end if;

  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).
  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (
    auth.uid(),
    tg_table_name,
    v_pk,
    tg_op,
    v_before,
    v_after,
    'REC-292 DML tetigi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
      || 'session_user=' || session_user
      || v_ek,
    v_tenant
  );

  return case when tg_op = 'DELETE' then old else new end;
end;
$f$;
comment on function public.denetim_izi_maskeli_yaz() is
  'ALT-307 ERP-1b: denetim_izi_yaz ile ayni sozlesme + maske:<kolon>=<bicim> (ilk4_son4: IBAN, son4: TCKN/VKN). Fark ham degerde, yazilan maskeli; <kolon>_degisti isareti; NULL kolon JSON null; bilinmeyen arguman 22023. FAIL-CLOSED. ALT-311: acik:<kolon> GIZLI KIP: en az bir acik: varsa acik ya da maske listesinde olmayan her kolon {"dolu": bool} yazilir (varsayilan gizli; yeni kolon otomatik gizli); guncellemede gizli kolon icin <kolon>_degisti her degisimde; bos, tekrarlanan ve cakisan acik/maske 22023.';
revoke all on function public.denetim_izi_maskeli_yaz() from public, anon, authenticated, service_role;

-- ═════════════════════════════════════════════════════════════════════════════
-- 4) ÜÇ TETİK: finans sınıfı tablolar gizli kipte denetlenir (başka tetik yok: her tabloda YALNIZ BİR denetim tetiği)
-- ═════════════════════════════════════════════════════════════════════════════
drop trigger if exists denetim_izi_cari_finans on public.cari_finans;
create trigger denetim_izi_cari_finans after insert or update or delete on public.cari_finans
  for each row execute function public.denetim_izi_maskeli_yaz('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at');

drop trigger if exists denetim_izi_cari_teminat on public.cari_teminat;
create trigger denetim_izi_cari_teminat after insert or update or delete on public.cari_teminat
  for each row execute function public.denetim_izi_maskeli_yaz('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at');

drop trigger if exists denetim_izi_cari_banka on public.cari_banka;
create trigger denetim_izi_cari_banka after insert or update or delete on public.cari_banka
  for each row execute function public.denetim_izi_maskeli_yaz('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at', 'maske:iban=ilk4_son4');

-- ═════════════════════════════════════════════════════════════════════════════
-- 5) SON-GUARD: sonucu doğrular; uymazsa migration atomik düşer
-- ═════════════════════════════════════════════════════════════════════════════
do $guard$
declare
  v_yaz oid := to_regprocedure('public.denetim_izi_yaz()');
  v_mask oid := to_regprocedure('public.denetim_izi_maskeli_yaz()');
  v_p record;
  v_t record;
  v_ad text;
  v_say integer;
  v_yaz_son integer;
  v_mask_son integer;
  v_beklenen text[];
begin
  select p.prosecdef, p.proconfig, md5(replace(p.prosrc, E'\r', '')) as md5, replace(p.prosrc, E'\r', '') as kaynak
    into v_p from pg_proc p where p.oid = v_mask;
  if not v_p.prosecdef or v_p.proconfig is distinct from array['search_path=""'] then
    raise exception 'alt311 son-guard: denetim_izi_maskeli_yaz security definer ya da search_path ayari dustu' using errcode = 'P0001';
  end if;
  if v_p.md5 <> '523c4c829e1035ef9f5ee0c341de94e5' or v_p.kaynak ~* 'exception\s+when' then
    raise exception 'alt311 son-guard: denetim_izi_maskeli_yaz govdesi beklenen tanim degil ya da hata yakalayici iceriyor (md5 %)', v_p.md5 using errcode = 'P0001';
  end if;
  if has_function_privilege('anon', v_mask, 'execute') or has_function_privilege('authenticated', v_mask, 'execute')
     or has_function_privilege('service_role', v_mask, 'execute') then
    raise exception 'alt311 son-guard: denetim_izi_maskeli_yaz istemci ya da service_role icin acik' using errcode = '42501';
  end if;

  select p.prosecdef, p.proconfig, md5(replace(p.prosrc, E'\r', '')) as md5, replace(p.prosrc, E'\r', '') as kaynak,
         coalesce(p.proacl::text, 'NULL') as acl, p.proowner::regrole::text as sahip
    into v_p from pg_proc p where p.oid = v_yaz;
  if not v_p.prosecdef or v_p.proconfig is distinct from array['search_path=public, pg_temp'] then
    raise exception 'alt311 son-guard: denetim_izi_yaz security definer ya da search_path ayari dustu' using errcode = 'P0001';
  end if;
  if v_p.md5 <> '751cba04882c31515056963973f89138' or v_p.kaynak ~* 'exception\s+when' then
    raise exception 'alt311 son-guard: denetim_izi_yaz govdesi beklenen tanim degil ya da hata yakalayici iceriyor (md5 %)', v_p.md5 using errcode = 'P0001';
  end if;
  if v_p.acl is distinct from current_setting('alt311.yaz_acl') or v_p.sahip is distinct from current_setting('alt311.yaz_sahip') then
    raise exception 'alt311 son-guard: denetim_izi_yaz ACL ya da sahip degisti (oncesi % / %, sonrasi % / %)',
      current_setting('alt311.yaz_acl'), current_setting('alt311.yaz_sahip'), v_p.acl, v_p.sahip using errcode = '42501';
  end if;

  -- Her finans tablosunda YALNIZ BİR denetim tetiği, fonksiyonu denetim_izi_maskeli_yaz, bağımsız değişkenler beklenen küme.
  foreach v_ad in array array['cari_finans', 'cari_teminat', 'cari_banka'] loop
    select count(*) into v_say
      from pg_trigger t
     where t.tgrelid = ('public.' || v_ad)::regclass and not t.tgisinternal and t.tgfoid in (v_yaz, v_mask);
    if v_say <> 1 then
      raise exception 'alt311 son-guard: % tablosunda denetim tetigi sayisi % (beklenen 1)', v_ad, v_say using errcode = 'P0001';
    end if;
    select t.tgname, t.tgfoid, t.tgtype, t.tgenabled,
           string_to_array(regexp_replace(encode(t.tgargs, 'escape'), '\\000$', ''), '\000') as args
      into v_t
      from pg_trigger t
     where t.tgrelid = ('public.' || v_ad)::regclass and not t.tgisinternal and t.tgfoid in (v_yaz, v_mask);
    v_beklenen := array['acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at'];
    if v_ad = 'cari_banka' then
      v_beklenen := array_append(v_beklenen, 'maske:iban=ilk4_son4');
    end if;
    -- tgtype 29 = ROW (1) + INSERT (4) + DELETE (8) + UPDATE (16), AFTER (zamanlama biti yok)
    if v_t.tgfoid <> v_mask or v_t.tgname <> 'denetim_izi_' || v_ad or v_t.tgtype <> 29 or v_t.tgenabled <> 'O'
       or v_t.args is distinct from v_beklenen then
      raise exception 'alt311 son-guard: % denetim tetigi beklenen tanimda degil (fonksiyon maskeli mi, ad, tur, etkin, bagimsiz degiskenler)', v_ad using errcode = 'P0001';
    end if;
  end loop;

  -- Sayım DELTA ile: denetim_izi_yaz tetiği geçen finans tablosu sayısı kadar azalır, maskeli o kadar artar.
  select count(*) filter (where t.tgfoid = v_yaz), count(*) filter (where t.tgfoid = v_mask)
    into v_yaz_son, v_mask_son
    from pg_trigger t
   where not t.tgisinternal and t.tgfoid in (v_yaz, v_mask);
  if v_yaz_son <> current_setting('alt311.yaz_sayi')::integer - current_setting('alt311.gecen')::integer
     or v_mask_son <> current_setting('alt311.maske_sayi')::integer + current_setting('alt311.gecen')::integer then
    raise exception 'alt311 son-guard: tetik sayilari beklenmeyen (denetim_izi_yaz % -> %, maskeli % -> %, gecen %)',
      current_setting('alt311.yaz_sayi'), v_yaz_son, current_setting('alt311.maske_sayi'), v_mask_son, current_setting('alt311.gecen') using errcode = 'P0001';
  end if;

  -- Bilgi (engellemez): finans tablolarının eski (açık yazılmış) denetim satırları. Sıfır beklenir (15 Aralık ölçümü); sıfır değilse geçmiş satırlar
  -- için AYRI karar gerekir (plan §7: geriye dönük satır imal edilmez, sahip rolüyle yazım Recep kapısıdır).
  select count(*) into v_say from public.admin_audit_log where table_name in ('cari_finans', 'cari_teminat', 'cari_banka');
  raise warning 'alt311 bilgi: admin_audit_log finans tablolari satir sayisi % (sifir beklenir)', v_say;
end
$guard$;

commit;

-- Merge ÖNCESİ salt-okuma ölçüm (aynı gün; sıfır değilse migration yine uygulanır, geçmiş satırlar için ayrı karar):
--   select count(*) from public.admin_audit_log where table_name in ('cari','cari_finans','cari_teminat','cari_banka','cari_yetkili','cari_adres','yer','proje','proje_yer');
--   select (select count(*) from public.cari) c, (select count(*) from public.cari_finans) f, (select count(*) from public.cari_teminat) t, (select count(*) from public.cari_banka) b;
--   select p.proname, md5(replace(p.prosrc, E'\r', '')), p.prosecdef, p.proconfig, p.proacl::text from pg_proc p
--    where p.pronamespace = 'public'::regnamespace and p.proname in ('denetim_izi_yaz', 'denetim_izi_maskeli_yaz');
-- Merge SONRASI canlı doğrulama (salt-okuma):
--   select p.proname, md5(replace(p.prosrc, E'\r', '')), p.prosecdef, p.proconfig, p.proacl::text from pg_proc p
--    where p.pronamespace = 'public'::regnamespace and p.proname in ('denetim_izi_yaz', 'denetim_izi_maskeli_yaz');
--      -- denetim_izi_yaz 751cba04882c31515056963973f89138, denetim_izi_maskeli_yaz 523c4c829e1035ef9f5ee0c341de94e5; ACL (yaz) merge öncesindekiyle AYNI
--   select t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t
--    where t.tgrelid in ('public.cari_finans'::regclass, 'public.cari_teminat'::regclass, 'public.cari_banka'::regclass) and not t.tgisinternal and t.tgname like 'denetim_izi%';
--   select t.tgfoid::regproc, count(*) from pg_trigger t where not t.tgisinternal and t.tgfoid in ('public.denetim_izi_yaz()'::regprocedure, 'public.denetim_izi_maskeli_yaz()'::regprocedure) group by 1;
--      -- denetim_izi_yaz 47, denetim_izi_maskeli_yaz 4 (merge öncesi 49 ve 2)
