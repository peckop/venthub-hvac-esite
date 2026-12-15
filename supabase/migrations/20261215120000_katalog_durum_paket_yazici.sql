-- KTL-148 · KATALOG: paket kaynağı içerik tablolarında `durum` yazabilsin (yayına alma / "görünür yazım")
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (OPS kararı 15 Aralık 2026; ölçüm: gölge, 15 Aralık)
-- ═════════════════════════════════════════════════════════════════════════════
-- Yeni sitenin katalog_* tabloları paket kaynağıyla (`unopim_paketi`, `katalog_betigi`) yüklenir; bugün `durum` yalnız panel (Y) kümesindedir. Yüklenen
-- satırlar taslak doğar ve anonim okuyucuya yalnız `durum = 'yayinda'` satırı görünür (RLS). Deneme sitesinde ürünlerin DOĞRUDAN görünmesi kararlaştırıldı;
-- ama paket kaynağıyla `durum: yayinda` gönderilince katalog_yukle şunu döndürüyor (gölgede ölçüldü): "kolon bu kaynağın yazıcı kümesinde değil: durum (panel
-- kolonu)". Yani betiğe parametre eklemek yetmez; kural tablosu değişmelidir. Panel henüz katalog yayın ekranı sunmuyor.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR (tek işlem, idempotent)
-- ═════════════════════════════════════════════════════════════════════════════
-- katalog_tablo_kurali: K19 gövdesi (20261214114500) BİREBİR; TEK FARK 19 içerik tablosunun P (paket) kolon listesine `durum` eklenir. Y (panel) listeleri
-- DEĞİŞMEZ: `durum` artık iki yazıcılıdır (panel ve paket kaynakları), ikisi de aynı katalog_yukle kapısından, aynı doğrulama (ebeveyn yayında mı, görsel var mı,
-- etiket var mı) ve aynı kiracı kilidiyle geçer. DEĞİŞMEYENLER: katalog_fiyat_listesi (fiyat panel), vitrin_ayari, katalog_model_stok (stok_adedi kimse), katalog_kategori_sss
-- (durum zaten P). Fiyat, KDV, teklif modu ve sıra kolonları yine yalnız panel. Paket satırları `durum` göndermedikçe (ilk yüklemede göndermez) durum DEĞİŞMEZ:
-- yeniden yükleme yayındaki satırı taslağa çekmez.
--
-- ETKİ ve SINIR: bu hak yalnız service_role çağrısına açıktır (katalog_yetki_coz: unopim_paketi ve katalog_betigi yalnız service_role). İstemci (anon, authenticated)
-- tablolara doğrudan yazamaz ve katalog_yukle'yi 'panel' dışında çağıramaz. Fonksiyon DEFINER değil, ACL kapalı (aşağıdaki REVOKE ve bekçi).
-- Yayına alınan satır herkese açık okunur (RLS) ve adresi dondurulur (cetvel §4); bu yüzden betik yalnız doğrulamayı geçen satırları gönderir (yayinPaketi).
--
-- ═════════════════════════════════════════════════════════════════════════════
-- ÖLÇÜMLER
-- ═════════════════════════════════════════════════════════════════════════════
-- · K19 gövde md5 (aşağıdaki ön-guard): 3691db7b1a06d5e533883ee626f7c7fe. Yeni gövde md5: 7e0a8d236b958bde8d64f2ce86cd0c2b.
-- · Gölgede (K19 uygulanmış şema, 4573 satır yüklü): migration öncesi paket kaynağıyla durum yazımı reddedildi; sonrasında marka satırı taslak → yayinda oldu.
-- · TİP DOSYASI: değişmez. ŞEMA TABANI: birleşmeden sonra sema-tabani-uret.yml ile üretilir.
-- · KURAL 13: merge = prod'a otomatik uygulama; yalnız Recep onayıyla birleşir.
--
-- GERİ ALMA: scripts/db/geri-alma/20261215120000_katalog_durum_paket_yazici.geri-al.sql (K19 gövdesine döner; md5 ile doğrulanır). Yayına alınmış satırlar
-- geri almayla taslağa dönmez (veri değişmez); onlar panelden ya da ayrı bir kararla geri çekilir.
--
-- Cetvel: docs/standards/pim-hatti-standard.md (§3 kolon sahipliği, `durum`) · docs/standards/migration-safety-standard.md · CLAUDE.md kural 11, 13, 14.

-- ⭐ZAMAN AŞIMLARI (INV-MIGRATION-3): yalnız fonksiyon değişimi ve bir REVOKE; kilit beklerse migration hızlı düşsün.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ═════════════════════════════════════════════════════════════════════════════
-- 0) ÖN-GUARD: gövde ya K19'dakiyle birebir ya da bu migration'ın kendi (KTL-148 işaretli) gövdesi olmalı (idempotent yeniden uygulama).
-- ═════════════════════════════════════════════════════════════════════════════
do $guard_on$
declare
  v_govde text;
begin
  select p.prosrc into v_govde from pg_proc p where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)');
  if v_govde is null then
    raise exception 'KTL-148 ön-guard: katalog_tablo_kurali yok (M2/K19 uygulanmamış)';
  end if;
  if md5(v_govde) is distinct from '3691db7b1a06d5e533883ee626f7c7fe' and md5(v_govde) is distinct from '7e0a8d236b958bde8d64f2ce86cd0c2b' then
    raise exception 'KTL-148 ön-guard: katalog_tablo_kurali gövdesi K19 gövdesi değil ve KTL-148 işaretli de değil (md5 %, beklenen 3691db7b1a06d5e533883ee626f7c7fe); başka bir değişiklik ezilmesin diye migration düşer',
      md5(v_govde);
  end if;
end
$guard_on$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 1) katalog_tablo_kurali: K19 gövdesi birebir; TEK FARK 19 tabloda P kümesine `durum` eklenmesi (+ işaret satırı)
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function public.katalog_tablo_kurali(p_tablo text)
returns jsonb
language sql
immutable
set search_path = ''
as $f$
  -- KTL-148 (durum paket yazıcısı): paket kaynağı (katalog_betigi, unopim_paketi) içerik tablolarında `durum` yazabilir; Y (panel) hakkı DEĞİŞMEZ.
  select jsonb_build_object(
           'anahtar', to_jsonb(coalesce(string_to_array(nullif(k.anahtar, ''), ','), '{}'::text[])),
           'p', to_jsonb(coalesce(string_to_array(nullif(k.p, ''), ','), '{}'::text[])),
           'y', to_jsonb(coalesce(string_to_array(nullif(k.y, ''), ','), '{}'::text[])),
           'kimse', to_jsonb(coalesce(string_to_array(nullif(k.kimse, ''), ','), '{}'::text[])))
    from (values
      ('katalog_kategori', 'kod',
        'ust_id,kademe,kod,baslik,slug_tr,slug_en,ad_tr,ad_en,kisa_ad_tr,kisa_ad_en,ikon,gorsel_yol,aciklama_tr,aciklama_en,kart_kolonlari,kaynak,durum',
        'sira,durum', ''),
      ('katalog_kategori_baglanti', 'kategori_id,ebeveyn_id', 'kategori_id,ebeveyn_id,sira,kaynak,durum', 'durum', ''),
      ('katalog_kategori_aile_baglanti', 'kategori_id,aile_id', 'kategori_id,aile_id,sira,kaynak,durum', 'durum', ''),
      -- SSS: panel YAZAMAZ (Katalog kararı); sıra ve durum paketle gelir. Yükleme biçimi kategori başına SİL-YAZ (katalog_isle).
      ('katalog_kategori_sss', 'kategori_id,sira', 'kategori_id,sira,soru_tr,soru_en,cevap_tr,cevap_en,durum,kaynak', '', ''),
      ('katalog_marka', 'kod', 'kod,ad,slug,logo_yol,foto_yollari,mensei_tr,mensei_en,kurulus_yili,merkez,grup,web_url,kaynak,durum', 'yetkili_distributor,sira,durum', ''),
      ('katalog_ust_aile', 'kod', 'marka_id,kod,ad,slug_tr,slug_en,kaynak,durum', 'sira,durum', ''),
      ('katalog_aile', 'kod',
        'marka_id,kategori_id,ust_aile_id,kod,seri_kodu,ad_tr,ad_en,kisa_ad_tr,kisa_ad_en,slug_tr,slug_en,aciklama_tr,aciklama_en,kapak_gorsel_yol,kaynak,durum',
        'sira,durum', ''),
      ('katalog_model', 'sku',
        'aile_id,sku,model_kodu,ad_tr,ad_en,kisa_aciklama_tr,kisa_aciklama_en,slug_tr,slug_en,teknik,ekstra,kontrol,hiz_profili,hiz_profili_kaynak,isi_egrisi,isi_egrisi_kaynak,kaynak,durum',
        'teklif_modu,kdv_orani,durum', ''),
      ('katalog_model_gorsel', 'model_id,yol', 'model_id,yol,foto_turu,sira,alt_tr,alt_en,kaynak,durum', 'durum', ''),
      ('katalog_model_kademe', 'model_id,kademe_no',
        'model_id,kademe_no,etiket_tr,etiket_en,guc_w,akim_a,devir_dk,debi_m3h,basinc_pa,ses_lp_dba,egri_pq,egri_pw,ses_lw,ses_lp,basinc_turu,kalite,kaynak,durum',
        'durum', ''),
      ('katalog_ozellik_grup', 'kod', 'kod,etiket_tr,etiket_en,sira,kaynak,durum', 'durum', ''),
      ('katalog_ozellik', 'anahtar', 'anahtar,etiket_tr,etiket_en,grup,birim,sira,bicim,kaynak,durum', 'durum', ''),
      ('katalog_ozellik_deger', 'ozellik_id,kod', 'ozellik_id,kod,etiket_tr,etiket_en,sira,kaynak,durum', 'durum', ''),
      ('uygulama_kumesi', 'kod', 'kod,anahtar,onay,notu,kaynak,durum', 'durum', ''),
      ('uygulama_alani', 'kod', 'kume_id,kod,sira,ad_tr,ad_en,adres_tr,adres_en,onay,kaynak,durum', 'durum', ''),
      ('uygulama_bolumu', 'alan_id,kod', 'alan_id,kod,sira,ad_tr,ad_en,kural_etiket,kural_tur,ana_sayfa,kaynak,durum', 'durum', ''),
      ('uygulama_bolum_kalemi', 'bolum_id,aile_id', 'bolum_id,aile_id,sira,haric,kosul_tr,kosul_en,kosul_kaynak,kaynak,durum', 'durum', ''),
      ('katalog_aile_uygulama', 'aile_id,alan_id', 'aile_id,alan_id,kaynak,durum', 'durum', ''),
      ('uygulama_mahal', 'kod',
        'kod,tip,ad_tr,ad_en,mekanlar,baslik_tr,baslik_en,alt_tr,alt_en,adres_tr,adres_en,hikaye_gorsel,hikaye_ust_tr,hikaye_ust_en,hikaye_baslik_tr,hikaye_baslik_en,hikaye_metin_tr,hikaye_metin_en,hikaye_tam,kaynak,durum',
        'durum', ''),
      ('uygulama_mahal_parca', 'mahal_id,bolum_id', 'mahal_id,bolum_id,sira,kaynak,durum', 'durum', ''),
      ('vitrin_ayari', '', '', 'garanti_yil,stok_gosterimi,sirket,yasal_deger,durum', 'kaynak,satis_kipi'),
      -- K19 (ALT-301): stok_adedi TÜRETİLMİŞ özettir; panel ve paket yazamaz (kimse). Yazan tek yol Adım B'nin stok_hareket tetiğidir (etiket `stok_hareket`).
      ('katalog_model_stok', 'model_id', '', 'dusuk_stok_esigi,depo_yeri,barkod', 'stok_adedi'),
      ('katalog_fiyat_listesi', 'kod,segment,para_birimi', '', 'kod,segment,para_birimi,gecerli_bas,gecerli_bit,aktif,durum', 'kaynak')
    ) as k(tablo, anahtar, p, y, kimse)
   where k.tablo = p_tablo
$f$;

-- Açık REVOKE (kalıp): iç fonksiyon hiçbir istemci rolüne açık değildir (bekçi: anon-definer-yetki.test.ts).
revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;

-- ═════════════════════════════════════════════════════════════════════════════
-- 2) BEKÇİ (migration kendini doğrular; biri tutmazsa TÜM migration geri döner)
-- ═════════════════════════════════════════════════════════════════════════════
do $guard$
declare
  t text;
  v_kural jsonb;
  v_eksik text[];
  v_fazla text[];
  v_ortak text[];
  v_durumlu constant text[] := array[
    'katalog_kategori',
    'katalog_kategori_baglanti',
    'katalog_kategori_aile_baglanti',
    'katalog_marka',
    'katalog_ust_aile',
    'katalog_aile',
    'katalog_model',
    'katalog_model_gorsel',
    'katalog_model_kademe',
    'katalog_ozellik_grup',
    'katalog_ozellik',
    'katalog_ozellik_deger',
    'uygulama_kumesi',
    'uygulama_alani',
    'uygulama_bolumu',
    'uygulama_bolum_kalemi',
    'katalog_aile_uygulama',
    'uygulama_mahal',
    'uygulama_mahal_parca'];
begin
  -- (a) 19 içerik tablosunda `durum` hem P hem Y kümesinde; başka hiçbir kolon iki kümede birden değil.
  foreach t in array v_durumlu loop
    v_kural := public.katalog_tablo_kurali(t);
    if not (v_kural -> 'p' ? 'durum') or not (v_kural -> 'y' ? 'durum') then
      raise exception 'KTL-148 guard: % tablosunda durum hem P hem Y kümesinde olmalı (%)', t, v_kural;
    end if;
  end loop;
  -- (b) Değişmemesi gerekenler: durumu panelde kalan fiyat listesi ve vitrin ayarı P'de durum taşımaz; stok_adedi kimse'de; SSS durumu zaten P'de.
  foreach t in array array['katalog_fiyat_listesi', 'vitrin_ayari', 'katalog_model_stok'] loop
    if public.katalog_tablo_kurali(t) -> 'p' ? 'durum' then
      raise exception 'KTL-148 guard: % tablosunda durum paket kümesine girmemeli', t;
    end if;
  end loop;
  if not (public.katalog_tablo_kurali('katalog_model_stok') -> 'kimse' ? 'stok_adedi') then
    raise exception 'KTL-148 guard: stok_adedi kimse kümesinden çıkmış';
  end if;
  if public.katalog_tablo_kurali('katalog_model') -> 'y' <> '["teklif_modu","kdv_orani","durum"]'::jsonb then
    raise exception 'KTL-148 guard: katalog_model panel kolonları değişmiş (%)', public.katalog_tablo_kurali('katalog_model') -> 'y';
  end if;

  -- (c) M2/K19 bekçisinin (b) maddesi TÜM tablolar için yeniden: her kolon sınıflı, kümedeki her kolon gerçekten var, P∩Y yalnız `durum` olabilir.
  foreach t in array public.katalog_tablolar() loop
    v_kural := public.katalog_tablo_kurali(t);
    if v_kural is not null then
      select array_agg(a.attname::text) into v_eksik
        from pg_attribute a
       where a.attrelid = ('public.' || quote_ident(t))::regclass and a.attnum > 0 and not a.attisdropped
         and a.attname::text <> all (array['id', 'tenant_id', 'created_at', 'updated_at'])
         and not (v_kural -> 'p' ? a.attname::text) and not (v_kural -> 'y' ? a.attname::text) and not (v_kural -> 'kimse' ? a.attname::text)
         and not (t = 'katalog_model_stok' and a.attname = 'model_id');
      if v_eksik is not null then
        raise exception 'KTL-148 guard: % tablosunda sınıflanmamış kolon: %', t, v_eksik;
      end if;
      select array_agg(x) into v_fazla
        from (select jsonb_array_elements_text(v_kural -> 'p') x union all select jsonb_array_elements_text(v_kural -> 'y')
              union all select jsonb_array_elements_text(v_kural -> 'anahtar') union all select jsonb_array_elements_text(v_kural -> 'kimse')) s
       where not exists (select 1 from pg_attribute a where a.attrelid = ('public.' || quote_ident(t))::regclass and a.attname = s.x and not a.attisdropped);
      if v_fazla is not null then
        raise exception 'KTL-148 guard: % kuralında tabloda olmayan kolon: %', t, v_fazla;
      end if;
      select array_agg(x) into v_ortak from jsonb_array_elements_text(v_kural -> 'p') x where v_kural -> 'y' ? x;
      if v_ortak is not null and v_ortak <> array['durum'] then
        raise exception 'KTL-148 guard: % tablosunda P ve Y kümeleri durum dışında çakışıyor: %', t, v_ortak;
      end if;
    end if;
  end loop;

  -- (d) ACL ve nitelikler: INVOKER, immutable, search_path="" ve hiçbir istemci rolüne ya da PUBLIC'e açık değil.
  if (select p.proconfig from pg_proc p where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)')) is distinct from array['search_path=""']
     or exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)') and (p.prosecdef or p.provolatile <> 'i')) then
    raise exception 'KTL-148 guard: katalog_tablo_kurali INVOKER, immutable ve search_path="" olmalı';
  end if;
  if has_function_privilege('anon', 'public.katalog_tablo_kurali(text)', 'execute') or has_function_privilege('authenticated', 'public.katalog_tablo_kurali(text)', 'execute')
     or has_function_privilege('service_role', 'public.katalog_tablo_kurali(text)', 'execute') then
    raise exception 'KTL-148 guard: katalog_tablo_kurali bir istemci rolüne açık';
  end if;
  if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
              where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)') and a.grantee = 0) then
    raise exception 'KTL-148 guard: katalog_tablo_kurali PUBLIC için açık';
  end if;
end
$guard$;

commit;
