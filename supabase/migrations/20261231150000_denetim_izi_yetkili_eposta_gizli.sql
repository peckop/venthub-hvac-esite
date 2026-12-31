-- ALT-496 — DENETİM İZİNDE KİŞİSEL İLETİŞİM ALANLARI: cari_yetkili (ad, unvan, tel, eposta) GİZLİ KİPTE, cari.fatura_eposta MASKELİ
--
-- ═════════════════════════════════════════════════════════════════
-- NİÇİN (cetvel docs/standards/denetim-izi-standard.md §9 ve §10; kural 11, 13, 14; ALT-311 emsali 20261215150000)
-- ═════════════════════════════════════════════════════════════════
-- cari_yetkili tetiği düz denetim_izi_yaz() idi: INSERT ve DELETE'te tüm satır, UPDATE'te değişen alanın eski ve yeni değeri admin_audit_log'a AÇIK
-- yazılıyordu; yani yetkili kişinin adı, ünvanı, telefonu ve e-postası denetim izinden okunabiliyordu. cari tetiği de eski açık kipteydi: yalnız
-- vergi_no maskeliydi, fatura_eposta açık yazılıyordu. admin_audit_log okuyucusu is_admin_user() (JWT claim) ile belirlenir; cari yetkisi ise erp_yetki_k()
-- ile: iki rol modeli, yani denetim izi okuyucusu cari okuyucusunun alt kümesi DEĞİLDİR. Bu dosya kişisel iletişim değerinin denetim izinden okunan ikinci
-- yolunu kapatır. Okuma politikası DEĞİŞMEZ. Canlı ölçüm (31 Aralık): admin_audit_log'da cari, cari_yetkili, cari_adres ve yer için 0 satır: geriye
-- dönük temizlik gerekmez; bu dosya o sayıyı uygulama anında YENİDEN sayar ve uyarı olarak yazar (sıfır değilse ayrı karar).
--
-- NE DEĞİŞİR (yeni tablo, kolon ya da fonksiyon imzası YOK; src/types/database.types.ts etkilenmez; denetim fonksiyonlarının gövdesi DEĞİŞMEZ):
--   1) denetim_izi_cari_yetkili: denetim_izi_yaz() yerine denetim_izi_maskeli_yaz GİZLİ KİP. Açık yazılan kolonlar: id, tenant_id, cari_id, birincil,
--      created_at, updated_at (kimlik, bağ ve tarih damgası; birincil iki durumlu bayrak). ad, unvan, tel, eposta değeri ASLA yazılmaz: {"dolu": bool}
--      ve UPDATE'te <kolon>_degisti = true. Tabloya sonradan eklenen kolon gizli doğar.
--   2) denetim_izi_cari: maske:vergi_no=son4 korunur, maske:fatura_eposta=son4 eklenir (açık kip: diğer kolonlar eskisi gibi). Maske biçimi mevcuttur
--      (gövde ve md5 değişmez); son 4 karakter ve uzunluk görünür, kalan karakterler yıldız. Gizli kip DEĞİL: ~30 kolon adına bağlamak, kolon düşen ya da
--      adı değişen migration'da cari yazımını (ve cari_yetkili_ile_olustur'u) 22023 ile durdururdu.
-- KAPSAM DIŞI (bilinçli): cari_adres ve yer posta adresi alanları ALT-312'dedir; şahıs cari adı (unvan, kisa_ad, fatura_unvan) ve serbest metin alanları
--   (aciklama, uyari) cari tetiğinde AÇIK kalır: sınır cetvelde yazılıdır.
--
-- KAYIP (ALT-311 ile aynı kabul): gizli kolonun eski ve yeni değeri hiçbir yerde saklanmaz; denetim izi yalnız alan adı, değişti mi ve dolu mu bilgisini
-- taşır; kim, ne zaman, hangi satır korunur. Değer gerekirse yetkili RPC'den okunur. fatura_eposta için fark HAM değerde hesaplanır; yazılan maskelidir.
--
-- SIRA VE ATOMİKLİK: tek işlem. Ön-guard iki tetiğin ve iki denetim gövdesinin beklenen tanımda olduğunu doğrular; uymuyorsa HİÇBİR ŞEY değişmez.
-- Son-guard sonucu doğrular. Hata yakalayıcı YOK (fail-closed). Uygulanmış ALT-311 ve ERP-1b dosyaları DEĞİŞMEZ.
--
-- ═════════════════════════════════════════════════════════════════
-- GERİ ALMA: scripts/db/geri-alma/20261231150000_denetim_izi_yetkili_eposta_gizli.geri-al.sql (ELLE; açık onay bayrağı ister: güvenlik gerilemesi).
-- ═════════════════════════════════════════════════════════════════

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ═════════════════════════════════════════════════════════════════
-- 1) ÖN-GUARD
-- ═════════════════════════════════════════════════════════════════
do $guard$
declare
  v_yaz oid := to_regprocedure('public.denetim_izi_yaz()');
  v_mask oid := to_regprocedure('public.denetim_izi_maskeli_yaz()');
  v_md5 text;
  v_say integer;
  v_t record;
begin
  if v_yaz is null or v_mask is null or to_regclass('public.cari_yetkili') is null or to_regclass('public.cari') is null then
    raise exception 'alt496 guard: once ERP-1b ve ALT-311 uygulanmali (denetim fonksiyonlari ya da cari tablolari yok)' using errcode = 'P0001';
  end if;
  select md5(replace(p.prosrc, E'\r', '')) into v_md5 from pg_proc p where p.oid = v_mask;
  if v_md5 is distinct from '523c4c829e1035ef9f5ee0c341de94e5' then
    raise exception 'alt496 guard: denetim_izi_maskeli_yaz govdesi ALT-311 tanimi degil (md5 %)', v_md5 using errcode = 'P0001';
  end if;
  select md5(replace(p.prosrc, E'\r', '')) into v_md5 from pg_proc p where p.oid = v_yaz;
  if v_md5 is distinct from '751cba04882c31515056963973f89138' then
    raise exception 'alt496 guard: denetim_izi_yaz govdesi ALT-311 tanimi degil (md5 %)', v_md5 using errcode = 'P0001';
  end if;

  -- Her iki tabloda YALNIZ BİR denetim tetiği, beklenen adla; cari_yetkili'de eski düz tetik, cari'de maskeli (yalnız vergi_no).
  for v_t in
    select t.tgrelid, t.tgname, t.tgfoid, t.tgnargs,
           string_to_array(regexp_replace(encode(t.tgargs, 'escape'), '\\000$', ''), '\000') as args
      from pg_trigger t
     where not t.tgisinternal and t.tgfoid in (v_yaz, v_mask)
       and t.tgrelid in ('public.cari_yetkili'::regclass, 'public.cari'::regclass)
  loop
    if v_t.tgrelid = 'public.cari_yetkili'::regclass then
      if v_t.tgname <> 'denetim_izi_cari_yetkili' or v_t.tgfoid <> v_yaz or v_t.tgnargs <> 0 then
        raise exception 'alt496 guard: cari_yetkili denetim tetigi beklenen eski tanimda degil (%)', v_t.tgname using errcode = 'P0001';
      end if;
    else
      if v_t.tgname <> 'denetim_izi_cari' or v_t.tgfoid <> v_mask or v_t.args is distinct from array['maske:vergi_no=son4'] then
        raise exception 'alt496 guard: cari denetim tetigi beklenen eski tanimda degil (%)', v_t.tgname using errcode = 'P0001';
      end if;
    end if;
  end loop;
  select count(*) into v_say from pg_trigger t
   where not t.tgisinternal and t.tgfoid in (v_yaz, v_mask) and t.tgrelid in ('public.cari_yetkili'::regclass, 'public.cari'::regclass);
  if v_say <> 2 then
    raise exception 'alt496 guard: cari ve cari_yetkili uzerinde % denetim tetigi (beklenen 2)', v_say using errcode = 'P0001';
  end if;
  -- Sayım DELTA ile.
  perform set_config('alt496.yaz_sayi', (select count(*) from pg_trigger t where not t.tgisinternal and t.tgfoid = v_yaz)::text, true);
  perform set_config('alt496.maske_sayi', (select count(*) from pg_trigger t where not t.tgisinternal and t.tgfoid = v_mask)::text, true);
end
$guard$;

-- ═════════════════════════════════════════════════════════════════
-- 2) İKİ TETİK
-- ═════════════════════════════════════════════════════════════════
drop trigger if exists denetim_izi_cari_yetkili on public.cari_yetkili;
create trigger denetim_izi_cari_yetkili after insert or update or delete on public.cari_yetkili
  for each row execute function public.denetim_izi_maskeli_yaz('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:birincil', 'acik:created_at', 'acik:updated_at');

drop trigger if exists denetim_izi_cari on public.cari;
create trigger denetim_izi_cari after insert or update or delete on public.cari
  for each row execute function public.denetim_izi_maskeli_yaz('maske:vergi_no=son4', 'maske:fatura_eposta=son4');

-- ═════════════════════════════════════════════════════════════════
-- 3) SON-GUARD
-- ═════════════════════════════════════════════════════════════════
do $guard$
declare
  v_yaz oid := to_regprocedure('public.denetim_izi_yaz()');
  v_mask oid := to_regprocedure('public.denetim_izi_maskeli_yaz()');
  v_t record;
  v_ad text;
  v_say integer;
  v_beklenen text[];
  v_yaz_son integer;
  v_mask_son integer;
begin
  foreach v_ad in array array['cari_yetkili', 'cari'] loop
    select count(*) into v_say from pg_trigger t
     where t.tgrelid = ('public.' || v_ad)::regclass and not t.tgisinternal and t.tgfoid in (v_yaz, v_mask);
    if v_say <> 1 then
      raise exception 'alt496 son-guard: % tablosunda denetim tetigi sayisi % (beklenen 1)', v_ad, v_say using errcode = 'P0001';
    end if;
    select t.tgname, t.tgfoid, t.tgtype, t.tgenabled,
           string_to_array(regexp_replace(encode(t.tgargs, 'escape'), '\\000$', ''), '\000') as args
      into v_t
      from pg_trigger t
     where t.tgrelid = ('public.' || v_ad)::regclass and not t.tgisinternal and t.tgfoid in (v_yaz, v_mask);
    v_beklenen := case v_ad
      when 'cari_yetkili' then array['acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:birincil', 'acik:created_at', 'acik:updated_at']
      else array['maske:vergi_no=son4', 'maske:fatura_eposta=son4']
    end;
    -- tgtype 29 = ROW (1) + INSERT (4) + DELETE (8) + UPDATE (16), AFTER
    if v_t.tgfoid <> v_mask or v_t.tgname <> 'denetim_izi_' || v_ad or v_t.tgtype <> 29 or v_t.tgenabled <> 'O'
       or v_t.args is distinct from v_beklenen then
      raise exception 'alt496 son-guard: % denetim tetigi beklenen tanimda degil', v_ad using errcode = 'P0001';
    end if;
  end loop;

  select count(*) filter (where t.tgfoid = v_yaz), count(*) filter (where t.tgfoid = v_mask)
    into v_yaz_son, v_mask_son from pg_trigger t where not t.tgisinternal and t.tgfoid in (v_yaz, v_mask);
  -- cari_yetkili düz tetikten maskeliye geçti: denetim_izi_yaz bir azalır, maskeli bir artar.
  if v_yaz_son <> current_setting('alt496.yaz_sayi')::integer - 1 or v_mask_son <> current_setting('alt496.maske_sayi')::integer + 1 then
    raise exception 'alt496 son-guard: tetik sayilari beklenmeyen (denetim_izi_yaz % -> %, maskeli % -> %)',
      current_setting('alt496.yaz_sayi'), v_yaz_son, current_setting('alt496.maske_sayi'), v_mask_son using errcode = 'P0001';
  end if;

  -- Bilgi (engellemez): dört tablonun eski (açık yazılmış olabilecek) denetim satırları. Sıfır beklenir (31 Aralık ölçümü); sıfır değilse geçmiş satırlar
  -- için AYRI karar gerekir (geriye dönük satır imal edilmez, sahip rolüyle yazım Recep kapısıdır).
  select count(*) into v_say from public.admin_audit_log where table_name in ('cari', 'cari_yetkili', 'cari_adres', 'yer');
  raise warning 'alt496 bilgi: admin_audit_log cari/cari_yetkili/cari_adres/yer satir sayisi % (sifir beklenir)', v_say;
end
$guard$;

commit;
