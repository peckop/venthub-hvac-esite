-- ALT-301 · K19 ADIM A — katalog_model_stok.stok_adedi panel ve paket yolundan KAPANIR; dördüncü etiket `stok_hareket`; denetimde atla; service_role TRUNCATE kalkar
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (OPS-726 onayı; plan docs/plans/k19-stok-tek-kaynak-2026-12-14.md §1 madde 4 ve §3 Adım A)
-- ═════════════════════════════════════════════════════════════════════════════
-- K19 kararı: yeni katalogda fiziki stoğun tek kaynağı ileride `stok_hareket` tablosu olacak (Adım B, ERP-2); katalog_model_stok.stok_adedi o tablodan
-- TÜRETİLMİŞ özettir. Bugün (14 Aralık) stok_adedi'ne yazan tek yol katalog_yukle(..., 'panel') idi: katalog_tablo_kurali satırı stok_adedi'ni panel (Y)
-- kolonlarına koyuyordu. Özet kolonuna elle (panelden) yazılırsa hareket toplamıyla ayrışır; bu yüzden yazan yol B gelmeden KAPATILIR. Tablo bugün
-- 0 satırdır (canlı SELECT), kapatmanın taşınacak veriye bedeli yoktur.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR (hepsi tek işlemde, idempotent)
-- ═════════════════════════════════════════════════════════════════════════════
-- 1) katalog_tablo_kurali: yalnız katalog_model_stok satırı değişir. stok_adedi panel kolonlarından çıkar ve `kimse` kümesine (hiçbir kaynağın yazmadığı
--    kolonlar) girer; dusuk_stok_esigi, depo_yeri, barkod panelde KALIR (ayar, özet değil). Paket (P) kümesi zaten boştu (paket stok yazamazdı). Fonksiyonun
--    kalan satırları M2 gövdesiyle BİREBİR aynıdır (statik test iki gövdeyi karşılaştırır: tek satır farkı).
-- 2) katalog_dogrulama_tetik (etiket kapısı): izinli etiket dizisine dördüncü kaynak `stok_hareket` eklenir. Bu etiketle YALNIZ katalog_model_stok
--    tablosunda YALNIZ stok_adedi kolonu yazılabilir; başka tablo ya da başka kolon 42501 ile reddedilir (UPDATE'te stok_adedi ve updated_at dışındaki
--    her kolon eskisiyle aynı kalmalı; INSERT'te model_id, tenant_id, stok_adedi ve varsayılan zaman damgaları dışındaki her kolon NULL olmalı).
--    Etiketi kuracak tetik Adım B'de gelir; bu migration'da etiketi KURAN YOK. Kapı katalog_yetki_coz'a EKLENMEZ: katalog_yukle p_kaynak olarak
--    'stok_hareket' kabul etmez (22023), yani etiketi RPC üzerinden almanın yolu yoktur. Gövdenin kalanı M2 ile birebir aynıdır.
-- 3) Denetim: denetim_izi_katalog_model_stok tetiği `denetim_izi_yaz('atla:stok_adedi')` ile yeniden kurulur (mevcut TG_ARGV sözleşmesi, emsal
--    20260929110000_fiyat_degisiklik_gunlugu.sql). Yalnız stok_adedi'ni (ve updated_at'i) değiştiren UPDATE denetim satırı yazmaz: her hareket zaten
--    kendi defteridir (stok_hareket) ve her harekette ikinci bir admin_audit_log satırı yazılmaz (plan F16). Başka kolonun değişimi eskisi gibi izlenir.
-- 4) `revoke truncate on public.katalog_model_stok from service_role`. TRUNCATE satır tetiğini ateşlemez (etiket kapısı da, denetim de atlanır); özet
--    tablosunu sessizce boşaltabilen tek yol buydu. ALL yetkisinin daraltılması BİLEREK yapılmadı (OPS kararı, Adım B'ye kalır).
-- 5) İki fonksiyonda açık REVOKE yeniden yazılır (Supabase varsayılan yetkileri yeni fonksiyona anon dahil EXECUTE verir; `create or replace` ACL'i korur,
--    ama kalıp gereği açık yazılır) ve migration sonu bekçisi her şeyi doğrular; biri tutmazsa TÜM migration geri döner.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- ÖLÇÜMLER (canlı, salt okuma, 14 Aralık 2026)
-- ═════════════════════════════════════════════════════════════════════════════
-- · katalog_model_stok: 0 satır; RLS açık, politika yok; tablo grant'i YALNIZ postgres ve service_role (service_role: DELETE, INSERT, REFERENCES, SELECT,
--   TRIGGER, TRUNCATE, UPDATE); anon ve authenticated için ne tablo ne kolon grant'i var. Tetikler: denetim_izi_katalog_model_stok (argümansız),
--   katalog_model_stok_silme_engeli_tg, katalog_model_stok_updated_at_tg, zz_katalog_model_stok_dogrula_tg.
-- · Gövde özdeşliği: canlı pg_proc.prosrc md5 değerleri, M2 dosyası gölgede olduğu gibi uygulanınca çıkan değerlerle BİREBİR aynı:
--   katalog_tablo_kurali 070ea9a287ac7cf692b399dff2329bf1 (3833 bayt), katalog_dogrulama_tetik 544533919fd86c4762ee584d4ed8a8c1 (1178 bayt).
--   Bu yüzden M2 gövdesi bu dosyada temel alınır ve aşağıdaki ön-guard aynı iki özeti ister: canlıda elle ya da başka migration'la değişmiş bir gövdeyi
--   sessizce ezmez (migration düşer, ledger'a yazılmaz).
-- · set_config ile katalog.cagiran ayarlayan fonksiyonlar (tüm şemalar, prosrc taraması): yalnız katalog_yukle (p_kaynak katalog_yetki_coz'un kapalı
--   listesinden geçtikten sonra) ve katalog_isle (katalog.silme). Hiçbiri 'stok_hareket' ayarlayamaz.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- KARARLAR VE AÇIK NOKTALAR
-- ═════════════════════════════════════════════════════════════════════════════
-- · ETİKET TAKLİDİ (`stok_hareket` etiketini istemcinin set_config ile kurması): etiket M2'deki üç etiketle AYNI sınıftadır: KAZA KORUMASI, kanıt değildir;
--   ham SQL oturumu (postgres, service_role bağlantı dizesiyle çalışan edge işlevi, MCP, migration) etiketi taklit edebilir ve bu bilinen tabandır.
--   İstemci (anon ve authenticated, yani PostgREST) için korumalar: (i) tabloda onlara hiçbir grant yok (canlı ölçüldü, bekçi aşağıda sürdürür); GUC
--   ayarlamak SQL çalıştırmayı ister, PostgREST bunu sunmaz; (ii) set_config çağıran tek istemci-erişimli işlev katalog_yukle'dir ve yalnız kapalı
--   listedeki üç kaynağı ayarlar, `stok_hareket` bu listede DEĞİLDİR (bu migration katalog_yetki_coz'a dokunmaz); (iii) etiketle bile yazılabilen tek şey
--   stok_adedi'dir (bu migration'ın kapısı). Ölçülemeyen: service_role anahtarını elinde tutanın PostgREST üzerinden GUC ayarlayamadığı (PostgREST istek
--   başına yalnız request.* ayarlar) belgelenmiştir ama bu migration'ın sınaması ayrıca ölçmez; davranış testi kapı mantığını, ACL'i ve RPC reddini ölçer.
-- · INSERT'te stok_hareket: Adım B'nin özet tetiği büyük olasılıkla ilk harekette özet satırını INSERT ... ON CONFLICT DO UPDATE ile yazacak. Kapı bunu
--   karşılar: o INSERT'te dusuk_stok_esigi, depo_yeri, barkod NULL gelir (tablo varsayılanları NULL'dır). B'nin tasarımı başka bir biçim isterse kapı o
--   migration'da genişletilir.
-- · Panel yeni özet satırı yaratabilir (dusuk_stok_esigi/depo_yeri/barkod ile); satır stok_adedi = 0 doğar (tablo varsayılanı). Sonra B'nin tetiği günceller.
-- · Kapı yalnız etiketle gelen yazımı sınırlar; dört etiketli (panel, katalog_betigi, unopim_paketi, stok_hareket) bir ham SQL oturumunun başka bir
--   etiketle stok_adedi yazması tetikte engellenmez (RPC kapsamında kurali engeller). Bu bilinçli dar tutuldu (plan §3: "en dar değişiklik"); sıkılaştırma
--   B'de değerlendirilir.
-- · TİP DOSYASI: değişmez (kolon, imza, tablo yok). ŞEMA TABANI: birleşmeden sonra sema-tabani-uret.yml ile üretilir (bu PR'da taban DEĞİŞMEZ).
-- · KURAL 13: merge = prod'a otomatik uygulama; yalnız Recep onayıyla birleşir.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA
-- ═════════════════════════════════════════════════════════════════════════════
-- scripts/db/geri-alma/20261214114500_k19_stok_adedi_panel_kapali.geri-al.sql (tek işlem): iki fonksiyon M2 gövdesine döner (md5 ile doğrulanır),
-- denetim tetiği argümansız kurulur, service_role'e TRUNCATE geri verilir. Adım B yazıcıları (stok_hareket etiketi) inmişse önce onlar kaldırılır: geri
-- almadan sonra etiket kapısı onu tanımaz.
--
-- Cetvel: docs/standards/migration-safety-standard.md · pim-hatti-standard.md (kolon sahipliği, §3) · CLAUDE.md kural 11, 13, 14.

-- ⭐ZAMAN AŞIMLARI (INV-MIGRATION-3): yalnız fonksiyon değişimi, 0 satırlık tabloda tetik yeniden kurulumu ve bir REVOKE; kilit beklerse migration hızlı düşsün.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ═════════════════════════════════════════════════════════════════════════════
-- 0) ÖN-GUARD: iki fonksiyonun gövdesi ya M2'dekiyle birebir ya da bu migration'ın kendi (K19 işaretli) gövdesi olmalı (idempotent yeniden uygulama).
-- ═════════════════════════════════════════════════════════════════════════════
do $guard_on$
declare
  v_fn text;
  v_govde text;
  v_m2_md5 constant jsonb := jsonb_build_object(
    'public.katalog_tablo_kurali(text)', '070ea9a287ac7cf692b399dff2329bf1',
    'public.katalog_dogrulama_tetik()', '544533919fd86c4762ee584d4ed8a8c1');
begin
  for v_fn in select jsonb_object_keys(v_m2_md5) loop
    select p.prosrc into v_govde from pg_proc p where p.oid = to_regprocedure(v_fn);
    if v_govde is null then
      raise exception 'K19 ön-guard: % yok (M2 uygulanmamış)', v_fn;
    end if;
    if md5(v_govde) is distinct from (v_m2_md5 ->> v_fn) and v_govde not like '%K19 (ALT-301)%' then
      raise exception 'K19 ön-guard: % gövdesi M2 gövdesi değil ve K19 işaretli de değil (md5 %, beklenen %); başka bir değişiklik ezilmesin diye migration düşer',
        v_fn, md5(v_govde), v_m2_md5 ->> v_fn;
    end if;
  end loop;
end
$guard_on$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 1) katalog_tablo_kurali: M2 gövdesi birebir; TEK FARK katalog_model_stok satırı (stok_adedi Y'den çıkar, kimse'ye girer).
-- ═════════════════════════════════════════════════════════════════════════════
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

-- ═════════════════════════════════════════════════════════════════════════════
-- 2) katalog_dogrulama_tetik: M2 gövdesi birebir; FARK yalnız etiket kapısı (dördüncü etiket) ve stok_hareket kısıt bloğu.
-- ═════════════════════════════════════════════════════════════════════════════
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
  -- K19 (ALT-301): dördüncü etiket `stok_hareket` listeye eklendi; yalnız Adım B'nin stok_hareket tetiği kurar. Kapsamı aşağıdaki blokla dardır.
  if public.katalog_tablo_kurali(tg_table_name::text) is not null then
    if v_tag is null or v_tag <> all (array['panel', 'katalog_betigi', 'unopim_paketi', 'stok_hareket']) then
      raise exception 'katalog: % tablosuna doğrudan yazım yasak; tek yol katalog_yukle (karar 413)', tg_table_name using errcode = '42501';
    end if;
  end if;
  -- K19 (ALT-301): `stok_hareket` etiketi YALNIZ katalog_model_stok.stok_adedi içindir. Her tabloda (kural kapsamı dışındakiler dahil) başka tablo ya da
  -- başka kolon 42501. UPDATE: stok_adedi ve updated_at (updated_at BEFORE tetiğiyle kendiliğinden değişir) dışındaki her kolon eskisiyle aynı kalmalı.
  -- INSERT: özet satırının anahtarı (model_id, tenant_id), stok_adedi ve varsayılan zaman damgaları dışındaki her kolon NULL olmalı (yeni kolonlar da
  -- varsayılan olarak kapalı: eklenen kolon NULL dışı gelirse reddedilir).
  if v_tag = 'stok_hareket' then
    if tg_table_name <> 'katalog_model_stok' then
      raise exception 'katalog: stok_hareket etiketi yalnız katalog_model_stok tablosunda geçerli (% için kullanıldı)', tg_table_name using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' then
      if (to_jsonb(new) - 'stok_adedi' - 'updated_at') is distinct from (to_jsonb(old) - 'stok_adedi' - 'updated_at') then
        raise exception 'katalog: stok_hareket etiketiyle yalnız stok_adedi yazılabilir (katalog_model_stok)' using errcode = '42501';
      end if;
    elsif exists (select 1 from jsonb_each(to_jsonb(new) - 'model_id' - 'tenant_id' - 'stok_adedi' - 'created_at' - 'updated_at') e where e.value <> 'null'::jsonb) then
      raise exception 'katalog: stok_hareket etiketiyle yalnız stok_adedi yazılabilir (katalog_model_stok yeni satır)' using errcode = '42501';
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

-- Açık REVOKE (kalıp): iç fonksiyonlar hiçbir istemci rolüne açık değildir (bekçi: anon-definer-yetki.test.ts).
revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;
revoke all on function public.katalog_dogrulama_tetik() from public, anon, authenticated, service_role;

-- ═════════════════════════════════════════════════════════════════════════════
-- 3) DENETİM: stok_adedi diff'ten ELENİR (mevcut TG_ARGV `atla:<kolon>` sözleşmesi; denetim_izi_yaz gövdesi DEĞİŞMEZ).
-- ═════════════════════════════════════════════════════════════════════════════
drop trigger if exists denetim_izi_katalog_model_stok on public.katalog_model_stok;
create trigger denetim_izi_katalog_model_stok after insert or update or delete on public.katalog_model_stok
  for each row execute function public.denetim_izi_yaz('atla:stok_adedi');

comment on column public.katalog_model_stok.stok_adedi is
  'TÜRETİLMİŞ ÖZET (K19, ALT-301): panel ve paket yazamaz. Tek yazan, Adım B''de stok_hareket tetiğinin çağıracağı fonksiyondur (katalog.cagiran = stok_hareket). Denetim izine atla:stok_adedi ile yazılmaz; her hareket kendi defteridir.';

-- ═════════════════════════════════════════════════════════════════════════════
-- 4) service_role TRUNCATE kalkar (satır tetiği ve etiket kapısı TRUNCATE'te ateşlenmez; ALL daraltması bu migration'da YOK).
-- ═════════════════════════════════════════════════════════════════════════════
revoke truncate on public.katalog_model_stok from service_role;

-- ═════════════════════════════════════════════════════════════════════════════
-- 5) BEKÇİ (migration kendini doğrular; biri tutmazsa TÜM migration geri döner)
-- ═════════════════════════════════════════════════════════════════════════════
do $guard$
declare
  t text;
  v_kural jsonb;
  v_eksik text[];
  v_fazla text[];
begin
  -- (a) katalog_model_stok kuralı: stok_adedi yalnız kimse'de; panel kolonları kaldı; paket kümesi boş; anahtar model_id.
  v_kural := public.katalog_tablo_kurali('katalog_model_stok');
  if not (v_kural -> 'kimse' ? 'stok_adedi') or (v_kural -> 'y' ? 'stok_adedi') or (v_kural -> 'p' ? 'stok_adedi') then
    raise exception 'K19 guard: stok_adedi yalnız kimse kümesinde olmalı (%)', v_kural;
  end if;
  if v_kural -> 'y' <> '["dusuk_stok_esigi","depo_yeri","barkod"]'::jsonb or v_kural -> 'p' <> '[]'::jsonb or v_kural -> 'anahtar' <> '["model_id"]'::jsonb then
    raise exception 'K19 guard: katalog_model_stok kuralı beklenen değil (%)', v_kural;
  end if;

  -- (b) M2 bekçisinin (b) maddesi TÜM tablolar için yeniden: her kolon sınıflı, P ve Y ayrık, kümedeki her kolon gerçekten var (fonksiyonun kalan satırları bozulmadı).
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
        raise exception 'K19 guard: % tablosunda sınıflanmamış kolon: %', t, v_eksik;
      end if;
      select array_agg(x) into v_fazla
        from (select jsonb_array_elements_text(v_kural -> 'p') x union all select jsonb_array_elements_text(v_kural -> 'y')
              union all select jsonb_array_elements_text(v_kural -> 'anahtar') union all select jsonb_array_elements_text(v_kural -> 'kimse')) s
       where not exists (select 1 from pg_attribute a where a.attrelid = ('public.' || quote_ident(t))::regclass and a.attname = s.x and not a.attisdropped);
      if v_fazla is not null then
        raise exception 'K19 guard: % kuralında tabloda olmayan kolon: %', t, v_fazla;
      end if;
      if exists (select 1 from jsonb_array_elements_text(v_kural -> 'p') x where v_kural -> 'y' ? x) then
        raise exception 'K19 guard: % tablosunda P ve Y kümeleri çakışıyor', t;
      end if;
    end if;
  end loop;
end
$guard$;

do $guard2$
declare
  v_govde text;
  v_ayar text[];
  v_def text;
  v_sayi int;
begin
  -- (c) kapı gövdesi: stok_hareket etiketi var, DEFINER, search_path boş; tablo kuralı gövdesi K19 işaretli ve immutable.
  select p.prosrc, p.proconfig into v_govde, v_ayar from pg_proc p where p.oid = to_regprocedure('public.katalog_dogrulama_tetik()');
  if v_govde not like '%''stok_hareket''%' or v_govde not like '%K19 (ALT-301)%' then
    raise exception 'K19 guard: katalog_dogrulama_tetik stok_hareket kapısını taşımıyor';
  end if;
  if not exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.katalog_dogrulama_tetik()') and p.prosecdef) or v_ayar is distinct from array['search_path=""'] then
    raise exception 'K19 guard: katalog_dogrulama_tetik DEFINER ve search_path="" olmalı (%)', v_ayar;
  end if;
  select p.proconfig into v_ayar from pg_proc p where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)');
  if v_ayar is distinct from array['search_path=""'] or exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.katalog_tablo_kurali(text)') and (p.prosecdef or p.provolatile <> 'i')) then
    raise exception 'K19 guard: katalog_tablo_kurali INVOKER, immutable ve search_path="" olmalı';
  end if;
  -- katalog_yetki_coz'un kapalı listesi DEĞİŞMEDİ: stok_hareket RPC üzerinden alınamaz.
  select p.prosrc into v_govde from pg_proc p where p.oid = to_regprocedure('public.katalog_yetki_coz(uuid,text)');
  if v_govde like '%stok_hareket%' then
    raise exception 'K19 guard: katalog_yetki_coz stok_hareket kabul ediyor (etiket RPC üzerinden alınamamalı)';
  end if;

  -- (d) EXECUTE: iki fonksiyon hiçbir istemci rolüne ve PUBLIC'e açık değil.
  if has_function_privilege('anon', 'public.katalog_tablo_kurali(text)', 'execute') or has_function_privilege('authenticated', 'public.katalog_tablo_kurali(text)', 'execute')
     or has_function_privilege('service_role', 'public.katalog_tablo_kurali(text)', 'execute')
     or has_function_privilege('anon', 'public.katalog_dogrulama_tetik()', 'execute') or has_function_privilege('authenticated', 'public.katalog_dogrulama_tetik()', 'execute')
     or has_function_privilege('service_role', 'public.katalog_dogrulama_tetik()', 'execute') then
    raise exception 'K19 guard: katalog_tablo_kurali ya da katalog_dogrulama_tetik bir istemci rolüne açık';
  end if;
  if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
              where p.oid in (to_regprocedure('public.katalog_tablo_kurali(text)'), to_regprocedure('public.katalog_dogrulama_tetik()'))
                and a.grantee = 0 and a.privilege_type = 'EXECUTE') then
    raise exception 'K19 guard: katalog_tablo_kurali ya da katalog_dogrulama_tetik PUBLIC için açık';
  end if;

  -- (e) tetikler: tam bir doğrulama, bir silme engeli, bir denetim tetiği; denetim tetiği atla:stok_adedi taşır.
  select count(*) into v_sayi from pg_trigger g where g.tgrelid = 'public.katalog_model_stok'::regclass and not g.tgisinternal
     and g.tgname in ('zz_katalog_model_stok_dogrula_tg', 'katalog_model_stok_silme_engeli_tg', 'denetim_izi_katalog_model_stok');
  if v_sayi <> 3 then
    raise exception 'K19 guard: katalog_model_stok üç katalog tetiği taşımıyor (%)', v_sayi;
  end if;
  select pg_get_triggerdef(g.oid) into v_def from pg_trigger g where g.tgrelid = 'public.katalog_model_stok'::regclass and g.tgname = 'denetim_izi_katalog_model_stok';
  if v_def not like '%denetim_izi_yaz(''atla:stok_adedi'')%' then
    raise exception 'K19 guard: denetim tetiği atla:stok_adedi taşımıyor (%)', v_def;
  end if;

  -- (f) tablo yetkileri: anon ve authenticated hiçbir tablo ya da kolon yetkisi taşımaz (istemciden etiket taklidine karşı birinci koruma);
  --     service_role TRUNCATE'siz ama diğer yetkileriyle durur (ALL daraltması bu migration'da YOK).
  if has_table_privilege('anon', 'public.katalog_model_stok', 'select, insert, update, delete, truncate, references, trigger')
     or has_table_privilege('authenticated', 'public.katalog_model_stok', 'select, insert, update, delete, truncate, references, trigger')
     or exists (select 1 from pg_attribute a where a.attrelid = 'public.katalog_model_stok'::regclass and a.attnum > 0 and not a.attisdropped
                  and (has_column_privilege('anon', 'public.katalog_model_stok', a.attnum, 'select, insert, update, references')
                       or has_column_privilege('authenticated', 'public.katalog_model_stok', a.attnum, 'select, insert, update, references'))) then
    raise exception 'K19 guard: anon ya da authenticated katalog_model_stok üzerinde yetki taşıyor';
  end if;
  if has_table_privilege('service_role', 'public.katalog_model_stok', 'truncate') then
    raise exception 'K19 guard: service_role hâlâ TRUNCATE yetkili';
  end if;
  if not (has_table_privilege('service_role', 'public.katalog_model_stok', 'select')
          and has_table_privilege('service_role', 'public.katalog_model_stok', 'insert')
          and has_table_privilege('service_role', 'public.katalog_model_stok', 'update')
          and has_table_privilege('service_role', 'public.katalog_model_stok', 'delete')) then
    raise exception 'K19 guard: service_role ALL daraltıldı (bu migration yalnız TRUNCATE alır)';
  end if;
end
$guard2$;

commit;
