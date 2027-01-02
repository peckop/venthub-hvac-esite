-- ALT-301 K19 Adım A geri alma — 20261214114500_k19_stok_adedi_panel_kapali.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: (1) katalog_tablo_kurali ve (2) katalog_dogrulama_tetik, M2 gövdelerine (20261208120000_katalog_yukle_m2.sql) BİREBİR döner (md5 ile doğrulanır:
-- 070ea9a287ac7cf692b399dff2329bf1 ve 544533919fd86c4762ee584d4ed8a8c1); (3) denetim_izi_katalog_model_stok argümansız yeniden kurulur; (4) service_role'e
-- katalog_model_stok üzerinde TRUNCATE geri verilir; (5) stok_adedi kolon açıklaması kaldırılır.
-- GERİ ALMA SONRASI: panel yeniden stok_adedi yazabilir (özet kolonu elle yazılabilir; K19 kuralı çiğnenir) ve `stok_hareket` etiketi tanınmaz.
-- VERİ KAYBI YOK: hiçbir satır okunmaz, yazılmaz.
--
-- ÖNKOŞUL: Adım B (stok_hareket tablosu ve özet tetiği) inmişse ÖNCE o geri alınır: aşağıdaki ön-guard `public.stok_hareket` varken işlemi düşürür
-- (B'nin tetiği `stok_hareket` etiketini kullanır; bu geri almadan sonra etiketi tanıyan kapı kalmaz ve her hareket 42501 ile düşerdi).
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $geri_on$
begin
  if to_regclass('public.stok_hareket') is not null then
    raise exception 'ALT-301 geri alma: public.stok_hareket var (Adım B inmiş); önce B geri alınmalı, işlem geri alınır';
  end if;
end
$geri_on$;

-- 1) katalog_tablo_kurali: M2 gövdesi (20261208120000_katalog_yukle_m2.sql satır 203-251).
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
      ('katalog_model_stok', 'model_id', '', 'stok_adedi,dusuk_stok_esigi,depo_yeri,barkod', ''),
      ('katalog_fiyat_listesi', 'kod,segment,para_birimi', '', 'kod,segment,para_birimi,gecerli_bas,gecerli_bit,aktif,durum', 'kaynak')
    ) as k(tablo, anahtar, p, y, kimse)
   where k.tablo = p_tablo
$f$;

-- 2) katalog_dogrulama_tetik: M2 gövdesi (20261208120000_katalog_yukle_m2.sql satır 572-597).
create or replace function public.katalog_dogrulama_tetik()
returns trigger
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_tag text := nullif(current_setting('katalog.cagiran', true), '');
  v_h text[];
  v_t uuid := nullif(to_jsonb(new) ->> 'tenant_id', '')::uuid;
begin
  -- Etiket kapısı (KAZA KORUMASI, kanıt değil): RPC kapsamındaki tablolarda etiketsiz ya da kapalı liste dışı yazım reddedilir; service_role dahil.
  if public.katalog_tablo_kurali(tg_table_name::text) is not null then
    if v_tag is null or v_tag <> all (array['panel', 'katalog_betigi', 'unopim_paketi']) then
      raise exception 'katalog: % tablosuna doğrudan yazım yasak; tek yol katalog_yukle (karar 413)', tg_table_name using errcode = '42501';
    end if;
  end if;
  -- Kiracı başına TEK kilit: bütün katalog yazımları serileşir (ters yön kuralları yarışmaz, satır kilidi sırası kilitlenme doğurmaz).
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || coalesce(v_t::text, ''), 0));
  v_h := public.katalog_satir_dogrula(tg_table_name::text, to_jsonb(new), case when tg_op = 'UPDATE' then to_jsonb(old) end);
  if cardinality(v_h) > 0 then
    raise exception 'katalog: % doğrulaması reddetti: %', tg_table_name, array_to_string(v_h, '; ') using errcode = '23514';
  end if;
  return new;
end
$f$;

revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;
revoke all on function public.katalog_dogrulama_tetik() from public, anon, authenticated, service_role;

-- 3) Denetim tetiği argümansız (M2 hâli).
drop trigger if exists denetim_izi_katalog_model_stok on public.katalog_model_stok;
create trigger denetim_izi_katalog_model_stok after insert or update or delete on public.katalog_model_stok
  for each row execute function public.denetim_izi_yaz();

comment on column public.katalog_model_stok.stok_adedi is null;

-- 4) service_role TRUNCATE geri verilir (M1 öncesi varsayılan: ALL).
grant truncate on public.katalog_model_stok to service_role;

-- 5) Son-guard: gövdeler M2 ile BİREBİR (md5), yetkiler ve tetik M2 hâlinde.
do $geri_son$
declare
  v_md5_kural text;
  v_md5_kapi text;
begin
  select md5(p.prosrc) into v_md5_kural from pg_proc p where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)');
  select md5(p.prosrc) into v_md5_kapi from pg_proc p where p.oid = to_regprocedure('public.katalog_dogrulama_tetik()');
  if v_md5_kural is distinct from '070ea9a287ac7cf692b399dff2329bf1' then
    raise exception 'ALT-301 geri alma: katalog_tablo_kurali gövdesi M2 ile aynı değil (md5 %)', v_md5_kural;
  end if;
  if v_md5_kapi is distinct from '544533919fd86c4762ee584d4ed8a8c1' then
    raise exception 'ALT-301 geri alma: katalog_dogrulama_tetik gövdesi M2 ile aynı değil (md5 %)', v_md5_kapi;
  end if;
  if not has_table_privilege('service_role', 'public.katalog_model_stok', 'truncate') then
    raise exception 'ALT-301 geri alma: service_role TRUNCATE yetkisi geri gelmedi';
  end if;
  if exists (select 1 from pg_trigger g where g.tgrelid = 'public.katalog_model_stok'::regclass and g.tgname = 'denetim_izi_katalog_model_stok'
                and pg_get_triggerdef(g.oid) like '%atla:%') then
    raise exception 'ALT-301 geri alma: denetim tetiği hâlâ atla argümanı taşıyor';
  end if;
  if has_function_privilege('anon', 'public.katalog_tablo_kurali(text)', 'execute') or has_function_privilege('authenticated', 'public.katalog_dogrulama_tetik()', 'execute') then
    raise exception 'ALT-301 geri alma: iç fonksiyonlar bir istemci rolüne açık';
  end if;
end
$geri_son$;

commit;
