-- KTL-148 geri alma — 20261215120000_katalog_durum_paket_yazici.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: katalog_tablo_kurali, K19 gövdesine (20261214114500_k19_stok_adedi_panel_kapali.sql) BİREBİR döner (md5 3691db7b1a06d5e533883ee626f7c7fe ile doğrulanır).
-- GERİ ALMA SONRASI: paket kaynağı `durum` yazamaz (yalnız panel); yayına alma betiği (--yayinla) "panel kolonu" hatasıyla durur, hiçbir şey yazmaz.
-- VERİ KAYBI YOK: hiçbir satır okunmaz ya da yazılmaz. Bu migration'dan sonra paketle yayına alınmış satırlar yayında KALIR (geri çekmek ayrı karar: panel).
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ön-guard: yalnız KTL-148 gövdesi geri alınır; sonradan başka migration fonksiyonu değiştirdiyse onu ezme
do $on$
begin
  if md5((select p.prosrc from pg_proc p where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)'))) is distinct from '7e0a8d236b958bde8d64f2ce86cd0c2b' then
    raise exception 'geri alma ön-guard: katalog_tablo_kurali gövdesi KTL-148 gövdesi değil (md5 7e0a8d236b958bde8d64f2ce86cd0c2b beklenir); başka değişiklik ezilmesin';
  end if;
end
$on$;

create or replace function public.katalog_tablo_kurali(p_tablo text)
returns jsonb
language sql
immutable
set search_path = ''
as $f$
  select jsonb_build_object(
           'anahtar', to_jsonb(coalesce(string_to_array(nullif(k.anahtar, ''), ','), '{}'::text[])),
           'p', to_jsonb(coalesce(string_to_array(nullif(k.p, ''), ','), '{}'::text[])),
           'y', to_jsonb(coalesce(string_to_array(nullif(k.y, ''), ','), '{}'::text[])),
           'kimse', to_jsonb(coalesce(string_to_array(nullif(k.kimse, ''), ','), '{}'::text[])))
    from (values
      ('katalog_kategori', 'kod',
        'ust_id,kademe,kod,baslik,slug_tr,slug_en,ad_tr,ad_en,kisa_ad_tr,kisa_ad_en,ikon,gorsel_yol,aciklama_tr,aciklama_en,kart_kolonlari,kaynak',
        'sira,durum', ''),
      ('katalog_kategori_baglanti', 'kategori_id,ebeveyn_id', 'kategori_id,ebeveyn_id,sira,kaynak', 'durum', ''),
      ('katalog_kategori_aile_baglanti', 'kategori_id,aile_id', 'kategori_id,aile_id,sira,kaynak', 'durum', ''),
      -- SSS: panel YAZAMAZ (Katalog kararı); sıra ve durum paketle gelir. Yükleme biçimi kategori başına SİL-YAZ (katalog_isle).
      ('katalog_kategori_sss', 'kategori_id,sira', 'kategori_id,sira,soru_tr,soru_en,cevap_tr,cevap_en,durum,kaynak', '', ''),
      ('katalog_marka', 'kod', 'kod,ad,slug,logo_yol,foto_yollari,mensei_tr,mensei_en,kurulus_yili,merkez,grup,web_url,kaynak', 'yetkili_distributor,sira,durum', ''),
      ('katalog_ust_aile', 'kod', 'marka_id,kod,ad,slug_tr,slug_en,kaynak', 'sira,durum', ''),
      ('katalog_aile', 'kod',
        'marka_id,kategori_id,ust_aile_id,kod,seri_kodu,ad_tr,ad_en,kisa_ad_tr,kisa_ad_en,slug_tr,slug_en,aciklama_tr,aciklama_en,kapak_gorsel_yol,kaynak',
        'sira,durum', ''),
      ('katalog_model', 'sku',
        'aile_id,sku,model_kodu,ad_tr,ad_en,kisa_aciklama_tr,kisa_aciklama_en,slug_tr,slug_en,teknik,ekstra,kontrol,hiz_profili,hiz_profili_kaynak,isi_egrisi,isi_egrisi_kaynak,kaynak',
        'teklif_modu,kdv_orani,durum', ''),
      ('katalog_model_gorsel', 'model_id,yol', 'model_id,yol,foto_turu,sira,alt_tr,alt_en,kaynak', 'durum', ''),
      ('katalog_model_kademe', 'model_id,kademe_no',
        'model_id,kademe_no,etiket_tr,etiket_en,guc_w,akim_a,devir_dk,debi_m3h,basinc_pa,ses_lp_dba,egri_pq,egri_pw,ses_lw,ses_lp,basinc_turu,kalite,kaynak',
        'durum', ''),
      ('katalog_ozellik_grup', 'kod', 'kod,etiket_tr,etiket_en,sira,kaynak', 'durum', ''),
      ('katalog_ozellik', 'anahtar', 'anahtar,etiket_tr,etiket_en,grup,birim,sira,bicim,kaynak', 'durum', ''),
      ('katalog_ozellik_deger', 'ozellik_id,kod', 'ozellik_id,kod,etiket_tr,etiket_en,sira,kaynak', 'durum', ''),
      ('uygulama_kumesi', 'kod', 'kod,anahtar,onay,notu,kaynak', 'durum', ''),
      ('uygulama_alani', 'kod', 'kume_id,kod,sira,ad_tr,ad_en,adres_tr,adres_en,onay,kaynak', 'durum', ''),
      ('uygulama_bolumu', 'alan_id,kod', 'alan_id,kod,sira,ad_tr,ad_en,kural_etiket,kural_tur,ana_sayfa,kaynak', 'durum', ''),
      ('uygulama_bolum_kalemi', 'bolum_id,aile_id', 'bolum_id,aile_id,sira,haric,kosul_tr,kosul_en,kosul_kaynak,kaynak', 'durum', ''),
      ('katalog_aile_uygulama', 'aile_id,alan_id', 'aile_id,alan_id,kaynak', 'durum', ''),
      ('uygulama_mahal', 'kod',
        'kod,tip,ad_tr,ad_en,mekanlar,baslik_tr,baslik_en,alt_tr,alt_en,adres_tr,adres_en,hikaye_gorsel,hikaye_ust_tr,hikaye_ust_en,hikaye_baslik_tr,hikaye_baslik_en,hikaye_metin_tr,hikaye_metin_en,hikaye_tam,kaynak',
        'durum', ''),
      ('uygulama_mahal_parca', 'mahal_id,bolum_id', 'mahal_id,bolum_id,sira,kaynak', 'durum', ''),
      ('vitrin_ayari', '', '', 'garanti_yil,stok_gosterimi,sirket,yasal_deger,durum', 'kaynak,satis_kipi'),
      -- K19 (ALT-301): stok_adedi TÜRETİLMİŞ özettir; panel ve paket yazamaz (kimse). Yazan tek yol Adım B'nin stok_hareket tetiğidir (etiket `stok_hareket`).
      ('katalog_model_stok', 'model_id', '', 'dusuk_stok_esigi,depo_yeri,barkod', 'stok_adedi'),
      ('katalog_fiyat_listesi', 'kod,segment,para_birimi', '', 'kod,segment,para_birimi,gecerli_bas,gecerli_bit,aktif,durum', 'kaynak')
    ) as k(tablo, anahtar, p, y, kimse)
   where k.tablo = p_tablo
$f$;

revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;

do $geri_son$
declare
  v_govde text;
begin
  select p.prosrc into v_govde from pg_proc p where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)');
  if md5(v_govde) is distinct from '3691db7b1a06d5e533883ee626f7c7fe' then
    raise exception 'KTL-148 geri alma: gövde K19 gövdesine dönmedi (md5 %)', md5(v_govde);
  end if;
  if public.katalog_tablo_kurali('katalog_model') -> 'p' ? 'durum' then
    raise exception 'KTL-148 geri alma: katalog_model paket kümesinde hâlâ durum var';
  end if;
end
$geri_son$;

commit;
