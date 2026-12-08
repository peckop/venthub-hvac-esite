-- ALT-245 M2 — KATALOG YÜKLEME KAPISI: katalog_yukle / katalog_onizle, doğrulama tetikleri, çağıran ayrımı, çocuk görünürlüğü, iç kolon kilidi
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (karar 413; taslak: docs/plans/yeni-site-katalog-sema-taslak-2026-11-01.md §4, §4.1, §6 M2 satırı)
-- ═════════════════════════════════════════════════════════════════════════════
-- M1 katalog tablolarını yazma yolu OLMADAN kurdu (anon ve authenticated yazamaz). Bu migration (M2) tek yazma yolunu getirir:
-- katalog_yukle (yazar; kuru koşu varsayılan) ve katalog_onizle (hiç yazmaz). Üç kaynaktan biri çağırır: 'panel' (oturumlu yönetici),
-- 'katalog_betigi' ve 'unopim_paketi' (yalnız service_role). Doğrulama tablonun kendisindedir: her katalog tablosunda BEFORE INSERT/UPDATE
-- tetiği katalog_satir_dogrula'yı çağırır ve etiketsiz (RPC dışı) yazımı reddeder; bu yüzden service_role doğrudan yazarak da atlayamaz.
-- Kolon sahipliği (cetvel docs/standards/pim-hatti-standard.md §3, PR 2808 sürümü): P (paket) kolonları yalnız katalog_betigi ve unopim_paketi,
-- Y (panel) kolonları yalnız panel yazar; S (sistem) ve F (fiyat motoru) kolonlarını hiçbir kaynak yazamaz. Ayrıntı: katalog_tablo_kurali().
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR
-- ═════════════════════════════════════════════════════════════════════════════
-- 1) Yeni tablo katalog_kategori_aile_baglanti (Katalog kararı: seri ile ikinci kategori yerleşimi; M1 deseni) ve katalog_model'e dört kolon:
--    hiz_profili, isi_egrisi (jsonb dizi) ile her birinin kaynağı (hiz_profili_kaynak, isi_egrisi_kaynak jsonb); profil doluysa kaynağı da dolu
--    olmak zorundadır (CHECK; kaynak biçimi katalog_model_kademe.kaynak ile aynı). Ayrıca iki M1 tablosuna kısıt: katalog_kategori_sss UNIQUE
--    (kiracı, kategori, sıra) ve uygulama_mahal.hikaye_gorsel medya adresi deseni (boş serbest; paket göreli yolu medya adresine çevirir).
-- 2) Fonksiyonlar (hepsi search_path=''): katalog_tablolar, katalog_tablo_kurali (tek sahiplik kaynağı), katalog_ic_kolon, katalog_yetki_coz
--    (tek yetki kapısı), katalog_satir_dogrula (iş kuralları), katalog_dogrulama_tetik, katalog_silme_engeli, katalog_isle (motor),
--    katalog_yukle, katalog_onizle. Yalnız katalog_yukle ve katalog_onizle dışa açıktır (authenticated ve service_role); gerisinde
--    public, anon, authenticated ve service_role için EXECUTE AÇIKÇA geri alınmıştır (Supabase varsayılan yetkileri yeni fonksiyona verir).
-- 3) Her katalog tablosuna (27) üç tetik: zz_<tablo>_dogrula_tg (BEFORE INSERT OR UPDATE; 'zz_' = BEFORE tetikleri arasında en son koşar), <tablo>_silme_engeli_tg (BEFORE DELETE: fiziksel silme yok,
--    taslak §0) ve denetim_izi_<tablo> (AFTER, kural 11).
-- 4) Çağıran ayrımı (taslak §4.1): RPC işlem-yerel katalog.cagiran ayarını yazar; denetim_izi_yaz bunu admin_audit_log.cagiran_kaynak kolonuna
--    (yeni, nullable) yazar. Diğer tablolarda kolon NULL kalır, bütün eski davranış aynıdır. İstemci (authenticated INSERT hakkı vardır) kolona sahte
--    değer yazamaz: admin_audit_log_cagiran_kapisi_tg yalnız katalog.cagiran ayarıyla aynı değere izin verir; değer kümesi CHECK ile sınırlıdır.
-- 5) Çocuk görünürlüğü: 13+ çocuk tablonun okuma politikası, ebeveynin yayında olmasını da ister (FK kenarları pg_constraint'ten üretilir).
-- 6) İç kolonlar (kaynak ve *_kaynak; uygulama_kumesi.anahtar/onay/notu; uygulama_alani.onay; vitrin_ayari.sirket/yasal_deger/satis_kipi):
--    tablo düzeyi SELECT geri alınır, iç kolonlar HARİÇ kolon düzeyi SELECT anon ve authenticated'a verilir (emsal 20261101150000_alt73).
--
-- ═════════════════════════════════════════════════════════════════════════════
-- KARARLAR VE AÇIK NOKTALAR (her biri raporda da yazılıdır)
-- ═════════════════════════════════════════════════════════════════════════════
-- · ETİKETSİZ YAZIM: doğrulama tetiğinde (BEFORE) REDDEDİLİR (42501); denetim tetiği saf kayıtçı kalır (fail-closed, REC-292 H1). Etiket
--   (katalog.cagiran) KAZA KORUMASIDIR, kanıt değildir: ham SQL oturumu onu taklit edebilir; PostgREST üzerinden taklit yolu yoktur.
--   cagiran_kaynak atıf yardımıdır. Bedeli: elle veri düzeltmesi (migration, MCP) de etiket ister.
-- · KAPSAM: etiket kapısı ve RPC yazımı 23 tabloda (cetvelde sütunu olanlar). katalog_model_fiyat (yazıcı fiyat motoru F) ve icerik_yazi,
--   icerik_yazi_aile, icerik_yasal (cetvelde sütun yok; dil bölünmesi başka kararda) RPC kapsamı DIŞINDADIR ve etiket şartına tabi değildir:
--   meşru yazma yolları henüz yok, kilitlemek yerine dokunulmadı. Üçü de denetim, silme engeli ve doğrulama tetiğine bağlıdır.
-- · vitrin_ayari.satis_kipi hiçbir yazıcı kümesinde değildir, hiçbir doğrulama ya da okuma yolu ona bakmaz (OPS hükmü). M1 ek 3'ten (a89cace61) beri kolon
--   boşaltılabilirdir ve stok_gosterimi varsayılanı 'gizle'dir; bu yüzden panel RPC'si vitrin_ayari'na satırı satis_kipi olmadan açabilir
--   (gölgede ölçüldü). Satırda satis_kipi anahtarı gelirse her kaynakta reddedilir.
-- · KATALOG_KATEGORI_SSS: yazıcı YALNIZ paket (P), panel yazamaz (Katalog kararı); durum ve sıra bu tabloda paketle gelir. Yükleme biçimi kategori başına
--   SİL-YAZ: partideki her kategorinin mevcut satırları silinir, parti satırları eklenir (kimlikler her yüklemede yenilenir; "değişmez" raporlanmaz).
--   Bu, fiziksel silmeye tek istisnadır: katalog_silme_engeli yalnız katalog.silme ayarı + paket etiketi birlikteyken geçirir; silinen satırlar denetim
--   izine DELETE olarak düşer. Kuru koşu raporu ozet.sil ve silinecek_kategoriler alanlarıyla neyin silineceğini söyler. Çağrı bütünlüğü: hata varsa
--   (başka kategorinin satırı dahil) hiçbir şey silinmez ya da yazılmaz.
-- · SATIR TAVANI çağrı başına: panel 200, paket 500. PostgREST bağlantısında statement_timeout 8 sn'dir (gölge imajında authenticator 8s, anon 3s,
--   authenticated 8s; canlı ayar ölçülmedi). Gölgede ölçülen hız (satır başına): paket yazımı 5-8 ms, panel yayına alma 5-13 ms, değişmeyen satır 2 ms.
--   Daha büyük yükleme çağıran tarafta parçalanır; her parça kendi işlemidir (parçalar arası bütünlük çağıranın işidir).
-- · ÜST AİLE BAĞI seri kaydından gelir (katalog_aile.ust_aile_id); aileSayfa.seriler yalnız denetimdir: katalog_ust_aile satırında 'seriler' anahtarı
--   (seri kodları, katalog_aile.kod) saklanmaz, kayıtla uyuşmazsa katalog_yukle/katalog_onizle raporunda UYARI sınıfı olur (ret değil).
-- · HEDEF SÜRÜM: M1 ucu a89cace61. M1 tekrar değişirse katalog_tablo_kurali() kolon listeleri ve katalog_tablolar() güncellenir; aşağıdaki bekçi
--   bloğu sınıflanmamış kolonda migration'ı DÜŞÜRÜR (sessiz kayma yok).
-- · TRUNCATE: satır tetiği ateşlemez; service_role'de TRUNCATE yetkisi KALIR (taslak §6 yükleme geri alması TRUNCATE'e dayanır). `revoke truncate`
--   önerisi OPS kararıdır.
-- · KAPSAM DIŞI (yazılmadı, adıyla): vitrin_fiyat ve vitrin RPC'leri (taslak §6 M2 satırı bunları M2'ye koyar; görev listesinde yok), fiyat
--   geçerlilik süresinin kendiliğinden bozulması (okuma tarafı), teknik TİP denetimi (katalog_ozellik.bicim sözlüğü tanımsız; yalnız anahtar varlığı),
--   uygulama_bolum_kalemi 'aile bölümün kategorisinde olmalı' (kural_tur/kural_etiket → kategori eşlemesi tanımsız), parti içi ters-yön çakışması
--   (kuru koşuda görünmez; yazımda tetik yakalar ve çağrı bütünüyle düşer).
-- · Kilit: tüm katalog yazımları kiracı başına TEK advisory kilit (katalog:<kiracı>) altında serileşir; böylece ters yön kuralları (yaprak kategori,
--   son görsel) yarışmaz ve satır kilidi sırası kilitlenme doğurmaz.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA
-- ═════════════════════════════════════════════════════════════════════════════
-- scripts/db/rollback/20261208120000_katalog_yukle_m2_geri_al.sql (tek işlem). SIRA ÖNEMLİ: önce denetim_izi_yaz 20260929 gövdesine döner
-- (cagiran_kaynak'a yazan gövde gitmeli), sonra tetikler, politikalar, grant'ler, kısıtlar, fonksiyonlar. DÜŞÜRÜLMEZ: yeni tablo ve katalog_model dört kolonu
-- (veri taşıyabilir; M1 geri alması tabloyu düşürür); admin_audit_log.cagiran_kaynak kolonu, CHECK'i ve sahte atıf kapısının tetiği + fonksiyonu (atıf kanıtı
-- korunur, geri almadan sonra da istemci sahte atıf yazamaz). Geri almada katalog_model'in iki iç kolonu (hiz_profili_kaynak, isi_egrisi_kaynak) kapalı kalır.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- SONRAKİ ADIMLAR (bu dosyanın dışında)
-- ═════════════════════════════════════════════════════════════════════════════
-- · Tip dosyası (src/types/database.types.ts; URUN): admin_audit_log.cagiran_kaynak, katalog_model dört kolon, yeni tablo, iki RPC imzası; şema tabanı aynı gün
--   (migration-safety-standard.md). · Kural 13: merge = prod'a otomatik uygulama; yalnız sahibin açık onayıyla. · M1 revizyonu inerse
--   katalog_tablo_kurali() kolon listeleri ve katalog_tablolar() güncellenir; migration sonundaki bekçi bloğu eksik sınıflandırmayı DÜŞÜRÜR.
-- · Cetvel: docs/standards/migration-safety-standard.md · docs/standards/pim-hatti-standard.md · CLAUDE.md kural 11, 12, 13, 14.

-- ⭐ZAMAN AŞIMLARI (INV-MIGRATION-3): yeni tablo + tetik kurulumu; kilit beklerse migration hızlı başarısız olsun, vitrin durmasın.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ═════════════════════════════════════════════════════════════════════════════
-- 1) YENİ TABLO ve katalog_model KOLONLARI (Katalog kararları)
-- ═════════════════════════════════════════════════════════════════════════════
create table if not exists public.katalog_kategori_aile_baglanti (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kategori_id uuid not null,
  aile_id uuid not null,
  sira integer not null default 0,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_kategori_aile_baglanti_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_kategori_aile_baglanti_tenant_id_uq unique (tenant_id, id),
  constraint katalog_kategori_aile_baglanti_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_kategori_aile_baglanti_uq unique (tenant_id, kategori_id, aile_id),
  constraint katalog_kategori_aile_baglanti_kategori_fk foreign key (tenant_id, kategori_id) references public.katalog_kategori (tenant_id, id),
  constraint katalog_kategori_aile_baglanti_aile_fk foreign key (tenant_id, aile_id) references public.katalog_aile (tenant_id, id)
);
comment on table public.katalog_kategori_aile_baglanti is 'Serinin ikinci (ve sonraki) kategori yerleşimi; birincil kategori katalog_aile.kategori_id (kaynakta atex-fans: avens-nimax ve avens-nimus). Yazıcı kümesi P. ALT-245 M2.';
create index if not exists katalog_kategori_aile_baglanti_aile_idx on public.katalog_kategori_aile_baglanti (tenant_id, aile_id);
create index if not exists katalog_kategori_aile_baglanti_kategori_idx on public.katalog_kategori_aile_baglanti (tenant_id, kategori_id, sira);
alter table public.katalog_kategori_aile_baglanti enable row level security;
revoke all on table public.katalog_kategori_aile_baglanti from public, anon, authenticated;
drop trigger if exists katalog_kategori_aile_baglanti_updated_at_tg on public.katalog_kategori_aile_baglanti;
create trigger katalog_kategori_aile_baglanti_updated_at_tg before update on public.katalog_kategori_aile_baglanti
  for each row execute function public.set_updated_at();

alter table public.katalog_model
  add column if not exists hiz_profili jsonb,
  add column if not exists hiz_profili_kaynak jsonb,
  add column if not exists isi_egrisi jsonb,
  add column if not exists isi_egrisi_kaynak jsonb;
comment on column public.katalog_model.hiz_profili is 'Hava perdesi hız profili: nokta dizisi (m, m/s). Doluysa hiz_profili_kaynak da dolu olmak zorundadır. ALT-245 M2.';
comment on column public.katalog_model.isi_egrisi is 'Isı eğrisi: nokta dizisi. Doluysa isi_egrisi_kaynak da dolu olmak zorundadır. ALT-245 M2.';

-- CHECK ekleme kalıbı (INV-MIGRATION-3, emsal 20260923083021_url_takma_adlari.sql): ekleme NOT VALID, VALIDATE bloğun dışında. Dürüst yorum: aynı
-- migration işleminde kilit kazancı yoktur; katalog_model bu işlemde yeni ve boştur (M1'den beri veri yüklenmedi, yükleme M2 inmeden başlamaz).
do $f$
begin
  if not exists (select 1 from pg_constraint where conname = 'katalog_model_hiz_profili_dizi_ck') then
    alter table public.katalog_model
      add constraint katalog_model_hiz_profili_dizi_ck check (hiz_profili is null or jsonb_typeof(hiz_profili) = 'array') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'katalog_model_isi_egrisi_dizi_ck') then
    alter table public.katalog_model
      add constraint katalog_model_isi_egrisi_dizi_ck check (isi_egrisi is null or jsonb_typeof(isi_egrisi) = 'array') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'katalog_model_hiz_profili_kaynak_ck') then
    alter table public.katalog_model
      add constraint katalog_model_hiz_profili_kaynak_ck check (hiz_profili is null or (hiz_profili_kaynak is not null and ((jsonb_typeof(hiz_profili_kaynak) = 'object' and hiz_profili_kaynak <> '{}'::jsonb) or (jsonb_typeof(hiz_profili_kaynak) = 'string' and btrim(hiz_profili_kaynak #>> '{}') <> '')))) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'katalog_model_isi_egrisi_kaynak_ck') then
    alter table public.katalog_model
      add constraint katalog_model_isi_egrisi_kaynak_ck check (isi_egrisi is null or (isi_egrisi_kaynak is not null and ((jsonb_typeof(isi_egrisi_kaynak) = 'object' and isi_egrisi_kaynak <> '{}'::jsonb) or (jsonb_typeof(isi_egrisi_kaynak) = 'string' and btrim(isi_egrisi_kaynak #>> '{}') <> '')))) not valid;
  end if;
end
$f$;
alter table public.katalog_model validate constraint katalog_model_hiz_profili_dizi_ck;
alter table public.katalog_model validate constraint katalog_model_isi_egrisi_dizi_ck;
alter table public.katalog_model validate constraint katalog_model_hiz_profili_kaynak_ck;
alter table public.katalog_model validate constraint katalog_model_isi_egrisi_kaynak_ck;

-- (a) SSS sıra tekilliği (Katalog kararı): soru-cevapların doğal anahtarı yok; kategori başına sıralı dizidir, yükleme biçimi SİL-YAZ (katalog_isle).
-- (b) uygulama_mahal.hikaye_gorsel medya deseni (M1'deki diğer görsel kolonlarla aynı); paket göreli yolları medya adresine çevirir. Boş (NULL) serbest.
-- İki tablo da M1'den bu deploy'da gelir ve boştur; UNIQUE ekleme ve CHECK ekleme kalıpları (INV-MIGRATION-3) DO bloğunda, VALIDATE bloğun dışındadır.
do $f$
begin
  if not exists (select 1 from pg_constraint where conname = 'katalog_kategori_sss_sira_uq') then
    alter table public.katalog_kategori_sss add constraint katalog_kategori_sss_sira_uq unique (tenant_id, kategori_id, sira);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'uygulama_mahal_hikaye_gorsel_medya_ck') then
    alter table public.uygulama_mahal
      add constraint uygulama_mahal_hikaye_gorsel_medya_ck check (hikaye_gorsel is null or hikaye_gorsel ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$') not valid;
  end if;
end
$f$;
alter table public.uygulama_mahal validate constraint uygulama_mahal_hikaye_gorsel_medya_ck;
comment on column public.uygulama_mahal.hikaye_gorsel is 'Mahal kapak hikayesi görseli: doluysa medya.venthub.com.tr adresidir (kısıt uygulama_mahal_hikaye_gorsel_medya_ck, ALT-245 M2). Paket göreli prototip yolunu medya adresine çevirir.';
-- M1 tablo yorumundaki "hikaye_gorsel kısıtsızdır" cümlesi bu kısıtla eskir; M1 değişmez, cümle burada yerinde yenilenir (bulunmazsa dokunulmaz).
do $f$
declare
  v text := obj_description('public.uygulama_mahal'::regclass, 'pg_class');
  v_eski constant text := 'hikaye_gorsel kısıtsızdır: kaynaktaki 3 değer prototip göreli yoludur, paket medya adresine çevirince kısıt eklenir.';
begin
  if v is not null and position(v_eski in v) > 0 then
    execute format('comment on table public.uygulama_mahal is %L', replace(v, v_eski, 'hikaye_gorsel doluysa medya.venthub.com.tr adresidir (kısıt M2''de eklendi).'));
  end if;
end
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 2) SAHİPLİK KAYNAĞI (tek yer): tablolar, yazıcı kümeleri, iç kolonlar
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function public.katalog_tablolar()
returns text[]
language sql
immutable
set search_path = ''
as $f$
  select array[
    'katalog_kategori', 'katalog_kategori_baglanti', 'katalog_kategori_aile_baglanti', 'katalog_kategori_sss', 'katalog_marka',
    'katalog_ust_aile', 'katalog_aile', 'katalog_model', 'katalog_model_gorsel', 'katalog_model_kademe',
    'katalog_ozellik_grup', 'katalog_ozellik', 'katalog_ozellik_deger',
    'uygulama_kumesi', 'uygulama_alani', 'uygulama_bolumu', 'uygulama_bolum_kalemi', 'katalog_aile_uygulama', 'uygulama_mahal', 'uygulama_mahal_parca',
    'icerik_yazi', 'icerik_yazi_aile', 'icerik_yasal', 'vitrin_ayari',
    'katalog_model_stok', 'katalog_fiyat_listesi', 'katalog_model_fiyat'
  ]
$f$;

-- anahtar: satırı tanımlayan iş anahtarı (M1 UNIQUE kısıtları). p: paket kolonları. y: panel kolonları. kimse: hiçbir kaynağın yazmadığı kolonlar.
-- S (id, tenant_id, created_at, updated_at) ve F (katalog_model_fiyat) hiçbir kümede yoktur. Cetvel pim-hatti-standard §3 + ortak satır (kaynak=P, durum=Y)
-- + Katalog cevapları (stok PK model_id; kademe.model_id P; fiyat anahtar kolonları F; ozellik ve uygulama tablolarının bütün kolonları P, sira dahil).
-- Cetvelde OLMAYAN ve burada VARSAYILAN seçilen satırlar raporda "belirsizlik" olarak listelidir (baslik, kategori_baglanti, ust_aile, aile iş anahtarı).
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

create or replace function public.katalog_ic_kolon(p_tablo text, p_kolon text)
returns boolean
language sql
immutable
set search_path = ''
as $f$
  select coalesce(
    p_kolon = 'kaynak'
    or p_kolon like '%\_kaynak'
    or (p_tablo, p_kolon) in (
         ('uygulama_kumesi', 'anahtar'), ('uygulama_kumesi', 'onay'), ('uygulama_kumesi', 'notu'),
         ('uygulama_alani', 'onay'),
         ('vitrin_ayari', 'sirket'), ('vitrin_ayari', 'yasal_deger'), ('vitrin_ayari', 'satis_kipi')),
    false)
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 3) TEK YETKİ KAPISI (fail-closed; her RPC bunu çağırır). Dönüş: yazıcı sınıfı 'p' (paket) ya da 'y' (panel).
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function public.katalog_yetki_coz(p_tenant_id uuid, p_kaynak text)
returns text
language plpgsql
set search_path = ''
as $f$
declare
  v_rol text := coalesce(auth.role(), '');
  v_ham text;
  v_claims jsonb := '{}'::jsonb;
  v_ct text;
begin
  if p_tenant_id is null then
    raise exception 'katalog: p_tenant_id boş' using errcode = '22004';
  end if;
  if p_kaynak is null or p_kaynak <> all (array['panel', 'katalog_betigi', 'unopim_paketi']) then
    raise exception 'katalog: p_kaynak kapalı listede değil (panel, katalog_betigi, unopim_paketi)' using errcode = '22023';
  end if;

  if p_kaynak = 'panel' then
    -- Panel: oturumlu (authenticated) gerçek yönetici. service_role 'panel' diye çağıramaz: is_admin_user() service_role için TRUE döner.
    if v_rol is distinct from 'authenticated' or auth.uid() is null then
      raise exception 'katalog: panel çağrısı oturumlu yönetici ister' using errcode = '42501';
    end if;
    if not coalesce(public.is_admin_user(), false) then
      raise exception 'katalog: yönetici değil' using errcode = '42501';
    end if;
    -- Kiracı claim'i ZORUNLU: jwt_tenant_id() claim yokken varsayılan kiracıya düşer, yazma kapısında bu kabul edilemez (kural 12).
    v_ham := nullif(current_setting('request.jwt.claims', true), '');
    if v_ham is not null and pg_input_is_valid(v_ham, 'jsonb') then
      v_claims := v_ham::jsonb;
    end if;
    v_ct := v_claims -> 'app_metadata' ->> 'tenant_id';
    if v_ct is null or not pg_input_is_valid(v_ct, 'uuid') or v_ct::uuid is distinct from p_tenant_id then
      raise exception 'katalog: yetkisiz (kiracı)' using errcode = '42501';
    end if;
    -- Veritabanı gerçeği: token'daki rol bayat olabilir (indirgenmiş yönetici). user_profiles rol ve kiracıyı doğrular.
    if not exists (
      select 1 from public.user_profiles up
       where up.id = auth.uid() and up.role in ('admin', 'super_admin') and up.tenant_id = p_tenant_id
    ) then
      raise exception 'katalog: yetkisiz (profil)' using errcode = '42501';
    end if;
  else
    if v_rol is distinct from 'service_role' then
      raise exception 'katalog: % yalnız service_role ile çağrılır', p_kaynak using errcode = '42501';
    end if;
  end if;

  if not exists (select 1 from public.tenants t where t.id = p_tenant_id) then
    raise exception 'katalog: kiracı yok' using errcode = '23503';
  end if;
  return case when p_kaynak = 'panel' then 'y' else 'p' end;
end
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 4) İŞ KURALLARI (tek doğruluk kaynağı): hem doğrulama tetiği hem RPC çağırır.
--    p_satir: satırın TAM hâli (tetikte to_jsonb(new); RPC'de tür dönüşümlü aday). p_eski: güncellemede önceki satır, eklemede NULL.
--    Dönüş: hata iletileri (boş dizi = geçerli). İletiler yalnız kolon ve kural adı taşır, başka kiracının değerini taşımaz.
--    Her arama tenant_id ile bağlıdır (DEFINER çağrı RLS'yi atlar; kiracı süzgeci burada elle yazılıdır).
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function public.katalog_satir_dogrula(p_tablo text, p_satir jsonb, p_eski jsonb default null)
returns text[]
language plpgsql
set search_path = ''
as $f$
declare
  v_h text[] := '{}'::text[];
  v_t uuid := nullif(p_satir ->> 'tenant_id', '')::uuid;
  v_id uuid := nullif(p_satir ->> 'id', '')::uuid;
  v_rel regclass := to_regclass('public.' || quote_ident(p_tablo));
  v_yayin boolean := coalesce(p_satir ->> 'durum' = 'yayinda', false);
  v_eski_yayin boolean := coalesce(p_eski ->> 'durum' = 'yayinda', false);
  v_gecis boolean;
  k record;
  v_n int;
  v_dd text;
  v_where text;
  v_degisti boolean;
  v_kol text;
  v_en text;
  v_liste text[];
  v_pt jsonb;
  v_x numeric;
  v_prev numeric;
  v_ust uuid;
  v_kd int;
  v_ukd int;
begin
  if v_rel is null or v_t is null then
    return array['doğrulama: tablo ya da tenant_id yok'];
  end if;
  v_gecis := v_yayin and not v_eski_yayin;

  -- (A) FK kenarları pg_constraint'ten: ebeveyn VAR mı (kiracı bağlı) ve yayına geçişte ebeveyn YAYINDA mı. MATCH SIMPLE: FK kolonlarından biri
  -- boşsa denetlenmez (ust_aile_id, kume_id gibi isteğe bağlılar).
  for k in
    select c.conname,
           c.confrelid = c.conrelid as kendine,
           c.confrelid::regclass::text as ebeveyn,
           (select array_agg(a.attname::text order by u.ord) from unnest(c.conkey) with ordinality u(n, ord)
              join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.n) as cks,
           (select array_agg(a.attname::text order by u.ord) from unnest(c.confkey) with ordinality u(n, ord)
              join pg_attribute a on a.attrelid = c.confrelid and a.attnum = u.n) as pks
      from pg_constraint c
     where c.contype = 'f' and c.conrelid = v_rel and c.confrelid <> 'public.tenants'::regclass
     order by c.conname
  loop
    -- Kendine referans (kategori.ust_id): politikada kendine başvuru özyineleme verir, bu yüzden görünürlük kuralı YAZMA tarafındadır: satır yayından
    -- çekilirken yayında çocuğu varsa reddedilir. Satırın kendi FK kolonları boş olsa da (kademe-1 kategori) çocukları olabilir: MATCH SIMPLE atlamasından ÖNCE.
    if k.kendine and v_eski_yayin and not v_yayin and p_eski is not null then
      v_where := (select string_agg(format('c.%I = (jsonb_populate_record(null::%s, $1)).%I', ck, v_rel::text, pk), ' and ')
                    from unnest(k.pks, k.cks) u(pk, ck));
      execute format('select count(*) from %s c where %s and c.durum = ''yayinda''', v_rel::text, v_where) into v_n using p_eski;
      if v_n > 0 then
        v_h := v_h || 'yayında çocuk satırı olan satır yayından çekilemez (önce çocuklar)'::text;
      end if;
    end if;
    -- MATCH SIMPLE: herhangi bir FK kolonu boşsa atla
    if exists (select 1 from unnest(k.cks) ck where p_satir -> ck is null or jsonb_typeof(p_satir -> ck) = 'null') then
      continue;
    end if;
    v_where := (select string_agg(format('p.%I = (jsonb_populate_record(null::%s, $1)).%I', pk, v_rel::text, ck), ' and ')
                  from unnest(k.pks, k.cks) u(pk, ck));
    execute format('select count(*), max(p.durum) from %s p where %s', k.ebeveyn, v_where) into v_n, v_dd using p_satir;
    if v_n = 0 then
      v_h := v_h || ('ebeveyn kaydı yok: ' || array_to_string(array(select ck from unnest(k.cks) ck where ck <> 'tenant_id'), ', '));
      continue;
    end if;
    if p_tablo <> 'katalog_model_fiyat' and v_yayin then
      v_degisti := p_eski is not null and exists (
        select 1 from unnest(k.cks) ck where (p_eski ->> ck) is distinct from (p_satir ->> ck));
      if (v_gecis or v_degisti) and v_dd is distinct from 'yayinda' then
        v_h := v_h || ('yayındaki satırın ebeveyni yayında değil: ' || array_to_string(array(select ck from unnest(k.cks) ck where ck <> 'tenant_id'), ', '));
      end if;
    end if;
  end loop;

  -- (B) Yayında EN etiket ve ad zorunlu (karar 413; taslakta boş kalabilir).
  v_en := case p_tablo
            when 'katalog_kategori' then 'ad_en' when 'katalog_aile' then 'ad_en' when 'katalog_model' then 'ad_en'
            when 'uygulama_alani' then 'ad_en' when 'uygulama_bolumu' then 'ad_en' when 'uygulama_mahal' then 'ad_en'
            when 'katalog_ozellik_grup' then 'etiket_en' when 'katalog_ozellik' then 'etiket_en' when 'katalog_ozellik_deger' then 'etiket_en'
            else null end;
  if v_yayin and v_en is not null and btrim(coalesce(p_satir ->> v_en, '')) = '' then
    v_h := v_h || ('yayında ' || v_en || ' zorunlu');
  end if;

  -- (C) Adres dondurma (cetvel §4): yayındaki satırın slug'ı değiştirilemez (boştan dolduruma izin).
  if v_eski_yayin and p_eski is not null then
    foreach v_kol in array case p_tablo
        when 'katalog_marka' then array['slug']
        when 'katalog_kategori' then array['slug_tr', 'slug_en'] when 'katalog_ust_aile' then array['slug_tr', 'slug_en']
        when 'katalog_aile' then array['slug_tr', 'slug_en'] when 'katalog_model' then array['slug_tr', 'slug_en']
        else '{}'::text[] end
    loop
      if (p_eski ->> v_kol) is not null and (p_satir ->> v_kol) is distinct from (p_eski ->> v_kol) then
        v_h := v_h || ('yayındaki satırın adresi (slug) değiştirilemez: ' || v_kol);
      end if;
    end loop;
  end if;

  -- (D) Tabloya özgü kurallar
  if p_tablo = 'katalog_kategori' then
    v_ust := nullif(p_satir ->> 'ust_id', '')::uuid;
    if v_ust is not null then
      select c.kademe into v_ukd from public.katalog_kategori c where c.tenant_id = v_t and c.id = v_ust;
      if v_ukd is not null and (p_satir ->> 'kademe')::int <> v_ukd + 1 then
        v_h := v_h || 'kademe, üst kategorinin kademesi + 1 olmalı'::text;
      end if;
      if exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.kategori_id = v_ust)
         or exists (select 1 from public.katalog_kategori_aile_baglanti b where b.tenant_id = v_t and b.kategori_id = v_ust) then
        v_h := v_h || 'üst kategoride seri var: yaprak kategorinin altına kategori eklenemez'::text;
      end if;
    end if;
    if p_eski is not null and v_id is not null
       and ((p_eski ->> 'kademe') is distinct from (p_satir ->> 'kademe') or (p_eski ->> 'ust_id') is distinct from (p_satir ->> 'ust_id'))
       and (exists (select 1 from public.katalog_kategori c where c.tenant_id = v_t and c.ust_id = v_id)
            or exists (select 1 from public.katalog_kategori_baglanti b where b.tenant_id = v_t and (b.ebeveyn_id = v_id or b.kategori_id = v_id))) then
      v_h := v_h || 'altında ya da bağlantısında kategori olan kategorinin kademesi ve üstü değiştirilemez'::text;
    end if;

  elsif p_tablo = 'katalog_kategori_baglanti' then
    select c.kademe, c.ust_id into v_kd, v_ust from public.katalog_kategori c
     where c.tenant_id = v_t and c.id = nullif(p_satir ->> 'kategori_id', '')::uuid;
    select c.kademe into v_ukd from public.katalog_kategori c
     where c.tenant_id = v_t and c.id = nullif(p_satir ->> 'ebeveyn_id', '')::uuid;
    if v_kd is not null and v_ukd is not null and v_kd <> v_ukd + 1 then
      v_h := v_h || 'bağlantı: kategorinin kademesi ebeveynin kademesi + 1 olmalı'::text;
    end if;
    if v_ust is not null and v_ust = nullif(p_satir ->> 'ebeveyn_id', '')::uuid then
      v_h := v_h || 'bağlantı: ebeveyn zaten birincil ebeveyn (ust_id)'::text;
    end if;
    if exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.kategori_id = nullif(p_satir ->> 'ebeveyn_id', '')::uuid) then
      v_h := v_h || 'bağlantı: ebeveyn kategoride seri var'::text;
    end if;

  elsif p_tablo = 'katalog_aile' then
    if exists (select 1 from public.katalog_kategori c where c.tenant_id = v_t and c.ust_id = nullif(p_satir ->> 'kategori_id', '')::uuid)
       or exists (select 1 from public.katalog_kategori_baglanti b where b.tenant_id = v_t and b.ebeveyn_id = nullif(p_satir ->> 'kategori_id', '')::uuid) then
      v_h := v_h || 'kategori yaprak değil: seri yalnız yaprak kategoriye bağlanır'::text;
    end if;
    if v_gecis and not exists (select 1 from public.katalog_aile_uygulama u
                                where u.tenant_id = v_t and u.aile_id = v_id and u.durum <> 'arsiv') then
      v_h := v_h || 'yayına geçen serinin uygulama etiketi yok (katalog_aile_uygulama)'::text;
    end if;

  elsif p_tablo = 'katalog_kategori_aile_baglanti' then
    if exists (select 1 from public.katalog_kategori c where c.tenant_id = v_t and c.ust_id = nullif(p_satir ->> 'kategori_id', '')::uuid)
       or exists (select 1 from public.katalog_kategori_baglanti b where b.tenant_id = v_t and b.ebeveyn_id = nullif(p_satir ->> 'kategori_id', '')::uuid) then
      v_h := v_h || 'kategori yaprak değil: seri yalnız yaprak kategoriye bağlanır'::text;
    end if;
    if exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.id = nullif(p_satir ->> 'aile_id', '')::uuid
                  and a.kategori_id = nullif(p_satir ->> 'kategori_id', '')::uuid) then
      v_h := v_h || 'seri zaten bu kategoride (birincil kategori)'::text;
    end if;

  elsif p_tablo = 'katalog_model' then
    select array_agg(x order by x) into v_liste
      from jsonb_object_keys(coalesce(p_satir -> 'teknik', '{}'::jsonb)) x
     where not exists (select 1 from public.katalog_ozellik o where o.tenant_id = v_t and o.anahtar = x);
    if v_liste is not null then
      v_h := v_h || ('katalog_ozellik sözlüğünde olmayan teknik anahtar: ' || array_to_string(v_liste[1:5], ', '));
    end if;
    if v_gecis and not exists (select 1 from public.katalog_model_gorsel g where g.tenant_id = v_t and g.model_id = v_id and g.durum <> 'arsiv') then
      v_h := v_h || 'yayına geçen modelin görseli yok (katalog_model_gorsel)'::text;
    end if;
    -- Satıştaki model (yayında ve teklif modu kapalı): geçerli standart fiyat şart. Geçiş anında denetlenir; fiyatın sonradan sona ermesi okuma tarafıdır.
    if v_yayin and coalesce((p_satir ->> 'teklif_modu')::boolean, true) = false
       and (v_gecis or (p_eski ->> 'teklif_modu') is distinct from (p_satir ->> 'teklif_modu'))
       and not exists (
         select 1 from public.katalog_model_fiyat f
           join public.katalog_fiyat_listesi l on l.tenant_id = f.tenant_id and l.id = f.liste_id
          where f.tenant_id = v_t and f.model_id = v_id and l.kod = 'standart' and l.aktif and l.durum <> 'arsiv'
            and f.durum <> 'arsiv' and f.net > 0 and f.gecerli_bas <= now() and (f.gecerli_bit is null or f.gecerli_bit > now())) then
      v_h := v_h || 'satıştaki modelin geçerli standart fiyatı yok'::text;
    end if;

  elsif p_tablo = 'katalog_model_gorsel' then
    -- Medya host kısıtı M1'de CHECK olarak durur (katalog_model_gorsel_yol_medya_ck); motor onu pg_constraint'ten türetir, burada yinelenmez.
    -- Yayındaki modelin son görseli arşive çekilemez.
    if p_eski is not null and (p_eski ->> 'durum') <> 'arsiv' and (p_satir ->> 'durum') = 'arsiv'
       and exists (select 1 from public.katalog_model m where m.tenant_id = v_t and m.id = nullif(p_satir ->> 'model_id', '')::uuid and m.durum = 'yayinda')
       and not exists (select 1 from public.katalog_model_gorsel g
                        where g.tenant_id = v_t and g.model_id = nullif(p_satir ->> 'model_id', '')::uuid and g.id <> v_id and g.durum <> 'arsiv') then
      v_h := v_h || 'yayındaki modelin son görseli arşive çekilemez'::text;
    end if;

  elsif p_tablo = 'katalog_aile_uygulama' then
    if p_eski is not null and (p_eski ->> 'durum') <> 'arsiv' and (p_satir ->> 'durum') = 'arsiv'
       and exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.id = nullif(p_satir ->> 'aile_id', '')::uuid and a.durum = 'yayinda')
       and not exists (select 1 from public.katalog_aile_uygulama u
                        where u.tenant_id = v_t and u.aile_id = nullif(p_satir ->> 'aile_id', '')::uuid and u.id <> v_id and u.durum <> 'arsiv') then
      v_h := v_h || 'yayındaki serinin son uygulama etiketi arşive çekilemez'::text;
    end if;

  elsif p_tablo = 'katalog_model_kademe' then
    foreach v_kol in array array['egri_pq', 'egri_pw'] loop
      if jsonb_typeof(p_satir -> v_kol) = 'array' then
        v_prev := null;
        for v_pt in select e from jsonb_array_elements(p_satir -> v_kol) e loop
          -- (plpgsql IF ... THEN gövdesinde CASE'in kendi THEN'i ayrıştırmayı bozar; koşul parantez içinde)
          if not (case when jsonb_typeof(v_pt) = 'array'
                       then jsonb_array_length(v_pt) = 2 and jsonb_typeof(v_pt -> 0) = 'number' and jsonb_typeof(v_pt -> 1) = 'number'
                       else false end) then
            v_h := v_h || (v_kol || ': her nokta [x, y] sayı çifti olmalı');
            exit;
          end if;
          v_x := (v_pt ->> 0)::numeric;
          if v_prev is not null and v_x <= v_prev then
            v_h := v_h || (v_kol || ': x değerleri artan olmalı');
            exit;
          end if;
          v_prev := v_x;
        end loop;
      end if;
    end loop;

  elsif p_tablo in ('uygulama_alani', 'uygulama_mahal') then
    -- A12 (adres-semasi-standard): (dil, yol) benzersizliği uygulama-alanlari/ önekinde mekân (mahal) ve bina (alan) birlikte.
    foreach v_kol in array array['adres_tr', 'adres_en'] loop
      if btrim(coalesce(p_satir ->> v_kol, '')) <> '' then
        execute format(
          'select (select count(*) from public.uygulama_alani a where a.tenant_id = $1 and a.%1$I = $2 and not ($3 = ''uygulama_alani'' and a.id is not distinct from $4))'
          ' + (select count(*) from public.uygulama_mahal m where m.tenant_id = $1 and m.%1$I = $2 and not ($3 = ''uygulama_mahal'' and m.id is not distinct from $4))', v_kol)
          into v_n using v_t, p_satir ->> v_kol, p_tablo, v_id;
        if v_n > 0 then
          v_h := v_h || ('adres çakışması (A12, dil ve yol benzersiz): ' || v_kol);
        end if;
      end if;
    end loop;
  end if;

  return v_h;
end
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 5) TETİKLER: doğrulama + etiket kapısı (BEFORE INSERT/UPDATE) ve silme engeli (BEFORE DELETE)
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

create or replace function public.katalog_silme_engeli()
returns trigger
language plpgsql
set search_path = ''
as $f$
begin
  -- TEK istisna: katalog_kategori_sss, paket kaynaklarının kategori başına SİL-YAZ yüklemesi (Katalog kararı; soru-cevapların doğal anahtarı yoktur).
  -- İzin iki işlem-yerel ayara bağlıdır; ikisini de yalnız katalog_isle yazar. Ham SQL oturumu ikisini de taklit edebilir (kaza koruması, kanıt değil).
  if tg_table_name = 'katalog_kategori_sss'
     and current_setting('katalog.silme', true) = 'katalog_kategori_sss'
     and current_setting('katalog.cagiran', true) = any (array['katalog_betigi', 'unopim_paketi']) then
    return old;
  end if;
  raise exception 'katalog: % tablosunda fiziksel silme yok (taslak §0); satırı arşive çekin', tg_table_name using errcode = '42501';
  return null;
end
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 6) MOTOR: önce doğrula (hiç DML yok), hata yoksa ve yazım isteniyorsa yaz. Hata varsa HİÇ satır yazılmaz.
--    Doğruluk: CHECK, NOT NULL, UNIQUE (kısıt ve ifade indeksleri; parti içi + veritabanı), FK ve iş kuralları katalogdan okunup aday satıra uygulanır.
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function public.katalog_isle(p_tenant_id uuid, p_tablo text, p_satirlar jsonb, p_sinif text, p_yaz boolean)
returns jsonb
language plpgsql
set search_path = ''
as $f$
declare
  v_kural jsonb := public.katalog_tablo_kurali(p_tablo);
  v_rel regclass := to_regclass('public.' || quote_ident(p_tablo));
  v_p text[]; v_y text[]; v_k text[]; v_w text[];
  v_sistem constant text[] := array['id', 'tenant_id', 'created_at', 'updated_at'];
  v_kolonlar text[]; v_notnull text[];
  v_pk text;
  v_varsayilan jsonb := '{}'::jsonb;
  v_check_sql text;
  v_uniq jsonb;
  v_toplam int; v_i int; v_j int;
  v_satir jsonb; v_h text[]; v_u text[]; v_islem text; v_fark jsonb; v_anahtar jsonb; v_eski jsonb; v_aday jsonb; v_norm jsonb; v_payload jsonb;
  v_arr jsonb; v_where text; v_kolon text; v_ihlal text[]; v_vals text[]; v_key text; v_ifadeler text[]; v_dup boolean;
  v_satirlar jsonb := '[]'::jsonb; v_yazilacak jsonb := '[]'::jsonb; v_gorulen jsonb := '{}'::jsonb;
  v_ekle int := 0; v_guncelle int := 0; v_degismez int := 0; v_hata int := 0; v_uyari int := 0;
  r record; u jsonb; w jsonb; v_cols text; v_db text[]; v_gelen text[];
  v_tavan int;
  v_sil uuid[] := '{}'::uuid[]; v_silinecek jsonb := '[]'::jsonb; v_silinen int := 0; v_haric text := '';
begin
  if v_kural is null or v_rel is null then
    raise exception 'katalog: % tablosu bu RPC kapsamında değil', p_tablo using errcode = '22023';
  end if;
  if p_satirlar is null or jsonb_typeof(p_satirlar) <> 'array' then
    raise exception 'katalog: p_satirlar bir JSON dizisi olmalı' using errcode = '22023';
  end if;
  v_toplam := jsonb_array_length(p_satirlar);
  -- Satır tavanı çağrı süresine göre: PostgREST bağlantısında statement_timeout 8 sn (gölge imajı: authenticator 8s, anon 3s, authenticated 8s).
  -- Gölgede ölçülen hız (satır başına): paket yazımı 5-8 ms, panel yayına alma 5-13 ms, değişmeyen satır 2 ms → tavanlar ~2x pay bırakır.
  -- Daha büyük yükleme çağıran tarafta parçalanır (her parça kendi işlemidir; parçalar arası bütünlük çağıranın işidir).
  v_tavan := case p_sinif when 'y' then 200 else 500 end;
  if v_toplam > v_tavan then
    raise exception 'katalog: en çok % satır (verilen %)', v_tavan, v_toplam using errcode = '54000';
  end if;
  -- Bayt tavanı: satır sayısı küçük kalıp tek satıra dev yük bindirmeyi (teknik içinde binlerce anahtar) kesin sınırlar.
  if octet_length(p_satirlar::text) > 4194304 then
    raise exception 'katalog: p_satirlar en çok 4 MB' using errcode = '54000';
  end if;
  v_p := array(select jsonb_array_elements_text(v_kural -> 'p'));
  v_y := array(select jsonb_array_elements_text(v_kural -> 'y'));
  v_k := array(select jsonb_array_elements_text(v_kural -> 'anahtar'));
  v_w := case p_sinif when 'p' then v_p else v_y end;
  if cardinality(v_w) = 0 then
    raise exception 'katalog: % tablosu bu kaynağın yazabildiği bir tablo değil', p_tablo using errcode = '42501';
  end if;

  -- Kiracı kilidi YAZIM bloğunda alınır (doğrulama bitip hata kalmadıktan sonra): geçersiz çağrılar kilidi hiç tutmaz (security-reviewer, 8 Aralık).
  -- Doğrulama kilitsiz okur; yarış ya tetikte (aynı kilit altında yeniden doğrulama) ya da veritabanı kısıtlarında kapanır.

  -- SSS: kategori başına SİL-YAZ. Partideki kategorilerin mevcut satırlarının tümü silinir, parti satırları eklenir. Mevcut satırlar
  -- veritabanı çakışması denetiminden ve anahtar eşlemesinden hariç tutulur (silinecekler); kimlikler her yüklemede yenilenir.
  if p_tablo = 'katalog_kategori_sss' then
    v_sil := array(select distinct (e ->> 'kategori_id')::uuid from jsonb_array_elements(p_satirlar) e
                    where jsonb_typeof(e) = 'object' and pg_input_is_valid(e ->> 'kategori_id', 'uuid'));
    v_haric := ' and t.kategori_id <> all ($4)';
    select coalesce(jsonb_agg(jsonb_build_object('kategori_id', k.kategori_id, 'mevcut', k.n) order by k.kategori_id), '[]'::jsonb), coalesce(sum(k.n), 0)::int
      into v_silinecek, v_silinen
      from (select s.kategori_id, count(*) n from public.katalog_kategori_sss s
             where s.tenant_id = p_tenant_id and s.kategori_id = any (v_sil) group by s.kategori_id) k;
  end if;

  select array_agg(a.attname::text order by a.attnum) into v_kolonlar
    from pg_attribute a where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
  select array_agg(a.attname::text order by a.attnum) into v_notnull
    from pg_attribute a where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attnotnull;
  v_pk := case when 'id' = any (v_kolonlar) then 'id' else 'model_id' end;

  for r in
    select a.attname::text as ad, pg_get_expr(d.adbin, d.adrelid) as ifade
      from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
  loop
    execute 'select to_jsonb(' || r.ifade || ')' into w;
    v_varsayilan := v_varsayilan || jsonb_build_object(r.ad, w);
  end loop;

  select 'select array_remove(array[' || string_agg(
           format('case when %s is false then %L end', substring(pg_get_constraintdef(c.oid) from '^CHECK (.*?)( NOT VALID)?$'), c.conname), ', ')
           || ']::text[], null) from jsonb_populate_record(null::' || v_rel::text || ', $1)'
    into v_check_sql
    from pg_constraint c where c.conrelid = v_rel and c.contype = 'c';

  -- UNIQUE: kısıt ve ifade indeksleri (pg_index). 'id' içerenler (kiracı+kimlik) ve birincil anahtar atlanır.
  select coalesce(jsonb_agg(jsonb_build_object('ad', ic.relname, 'ifadeler', x.ifadeler, 'nnd', coalesce(i.indnullsnotdistinct, false))), '[]'::jsonb)
    into v_uniq
    from pg_index i
    join pg_class ic on ic.oid = i.indexrelid
    cross join lateral (select jsonb_agg(pg_get_indexdef(i.indexrelid, kk, true) order by kk) as ifadeler from generate_series(1, i.indnkeyatts) kk) x
   where i.indrelid = v_rel and i.indisunique and not i.indisprimary and i.indisvalid
     and i.indpred is null
     and not (x.ifadeler ? 'id');

  for v_i in 0 .. v_toplam - 1 loop
    v_satir := p_satirlar -> v_i;
    v_h := '{}'::text[]; v_u := '{}'::text[]; v_islem := null; v_fark := '{}'::jsonb; v_anahtar := '{}'::jsonb; v_eski := null; v_norm := null; v_payload := '{}'::jsonb;
    begin
      if jsonb_typeof(v_satir) <> 'object' then
        v_h := array['satır bir JSON nesnesi olmalı'];
      else
        if v_satir ? 'tenant_id' then
          v_h := v_h || 'tenant_id satırda olamaz: kiracı yalnız p_tenant_id parametresinden gelir'::text;
        end if;
        for v_kolon in select jsonb_object_keys(v_satir) loop
          if v_kolon = 'tenant_id' then
            continue;
          elsif v_kolon = 'seriler' and p_tablo = 'katalog_ust_aile' then
            continue;  -- aileSayfa.seriler: yalnız denetim içindir, saklanmaz
          elsif v_kolon = any (v_sistem) then
            v_h := v_h || ('sistem kolonu yazılamaz: ' || v_kolon);
          elsif v_kolon = 'satis_kipi' and p_tablo = 'vitrin_ayari' then
            v_h := v_h || 'satis_kipi hiçbir kaynaktan yazılamaz (OPS hükmü; tek kaynak satis-kipi-gecis-standard)'::text;
          elsif not (v_kolon = any (v_kolonlar)) then
            v_h := v_h || ('bilinmeyen ya da yazılamayan kolon: ' || v_kolon);
          elsif v_kolon = any (v_w) or v_kolon = any (v_k) then
            null;  -- yazıcı kümesinde ya da arama anahtarı
          else
            v_h := v_h || ('kolon bu kaynağın yazıcı kümesinde değil: ' || v_kolon
                           || case when v_kolon = any (v_p) then ' (paket kolonu)' when v_kolon = any (v_y) then ' (panel kolonu)' else ' (hiçbir kaynak yazamaz)' end);
          end if;
        end loop;
        foreach v_kolon in array v_k loop
          -- Boş bırakılabilir anahtar kolonu (ör. fiyat listesi segment, NULLS NOT DISTINCT) gönderilmezse NULL sayılır; NOT NULL olanlar açıkça gelmeli.
          if not (v_satir ? v_kolon) and v_kolon = any (v_notnull) then
            v_h := v_h || ('anahtar kolon eksik: ' || v_kolon);
          end if;
        end loop;

        if cardinality(v_h) = 0 then
          v_anahtar := coalesce((select jsonb_object_agg(kk, v_satir -> kk) from unnest(v_k) kk), '{}'::jsonb);
          v_where := case when cardinality(v_k) = 0 then 'true'
                          else (select string_agg(format('t.%1$I is not distinct from (jsonb_populate_record(null::%2$s, $2)).%1$I', kk, v_rel::text), ' and ') from unnest(v_k) kk) end;
          if p_tablo = 'katalog_kategori_sss' then
            v_arr := '[]'::jsonb;   -- sil-yaz: her parti satırı yeni satırdır
          else
            execute format('select coalesce(jsonb_agg(x), ''[]''::jsonb) from (select to_jsonb(t) as x from %s t where t.tenant_id = $1 and %s limit 2) s', v_rel::text, v_where)
              into v_arr using p_tenant_id, v_satir;
          end if;
          if jsonb_array_length(v_arr) > 1 then
            v_h := v_h || 'anahtar birden çok satırı eşliyor'::text;
          elsif jsonb_array_length(v_arr) = 1 then
            v_eski := v_arr -> 0;
          end if;
        end if;

        if cardinality(v_h) = 0 then
          v_payload := coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(v_satir) e where e.key = any (v_kolonlar) and e.key <> 'tenant_id'), '{}'::jsonb);
          if v_eski is null then
            -- Yeni satır: bütün kolonlar yazıcı kümesinde olmalı (arama anahtarı yalnız küme boşsa kabul: panel P tablosunda satır yaratamaz).
            foreach v_kolon in array array(select jsonb_object_keys(v_payload)) loop
              if not (v_kolon = any (v_w)) and not (v_kolon = any (v_k) and cardinality(v_p) = 0) then
                v_h := v_h || ('yeni satır yaratılamaz: kolon bu kaynağın kümesinde değil: ' || v_kolon);
              end if;
            end loop;
            v_aday := v_varsayilan || v_payload || jsonb_build_object('tenant_id', p_tenant_id);
            if 'id' = any (v_kolonlar) then
              v_aday := v_aday || jsonb_build_object('id', gen_random_uuid());
            end if;
          else
            v_aday := v_eski || v_payload;
          end if;
          execute format('select to_jsonb(jsonb_populate_record(null::%s, $1))', v_rel::text) into v_norm using v_aday;

          for v_kolon in select jsonb_object_keys(v_payload) loop
            if v_eski is null then
              v_fark := v_fark || jsonb_build_object(v_kolon, jsonb_build_object('yeni', v_norm -> v_kolon));
            elsif (v_eski -> v_kolon) is distinct from (v_norm -> v_kolon) then
              v_fark := v_fark || jsonb_build_object(v_kolon, jsonb_build_object('eski', v_eski -> v_kolon, 'yeni', v_norm -> v_kolon));
            end if;
          end loop;
          v_islem := case when v_eski is null then 'ekle' when v_fark = '{}'::jsonb then 'degismez' else 'guncelle' end;

          if v_islem <> 'degismez' and cardinality(v_h) = 0 then
            -- NOT NULL
            foreach v_kolon in array v_notnull loop
              if (v_norm -> v_kolon) is null or jsonb_typeof(v_norm -> v_kolon) = 'null' then
                v_h := v_h || ('zorunlu kolon boş: ' || v_kolon);
              end if;
            end loop;
            -- CHECK
            if v_check_sql is not null then
              execute v_check_sql into v_ihlal using v_norm;
              v_h := v_h || coalesce(array(select 'kısıt ihlali: ' || x from unnest(v_ihlal) x), '{}'::text[]);
            end if;
            -- UNIQUE (parti içi ve veritabanı) ve iş anahtarı tekrarı
            v_key := 'anahtar|' || (select coalesce(jsonb_agg(v_norm -> kk), '[]'::jsonb)::text from unnest(v_k) kk);
            if cardinality(v_k) > 0 then
              if v_gorulen ? v_key then
                v_h := v_h || ('parti içi tekrar: aynı anahtar satır ' || (v_gorulen ->> v_key) || ' ile aynı');
              else
                v_gorulen := v_gorulen || jsonb_build_object(v_key, v_i + 1);
              end if;
            end if;
            for u in select e from jsonb_array_elements(v_uniq) e loop
              v_ifadeler := array(select jsonb_array_elements_text(u -> 'ifadeler'));
              execute format('select array[%s]::text[] from jsonb_populate_record(null::%s, $1)',
                             (select string_agg(format('(%s)::text', x), ', ') from unnest(v_ifadeler) x), v_rel::text)
                into v_vals using v_norm;
              if (u ->> 'nnd')::boolean or not exists (select 1 from unnest(v_vals) z where z is null) then
                v_key := (u ->> 'ad') || '|' || v_vals::text;
                if v_gorulen ? v_key then
                  v_h := v_h || ('parti içi çakışma: ' || (u ->> 'ad') || ' (satır ' || (v_gorulen ->> v_key) || ' ile aynı)');
                else
                  v_gorulen := v_gorulen || jsonb_build_object(v_key, v_i + 1);
                end if;
                v_where := (select string_agg(format('(%s)::text is not distinct from $2[%s]', x, ord), ' and ') from unnest(v_ifadeler) with ordinality ux(x, ord));
                execute format('select exists (select 1 from %s t where t.tenant_id = $1 and %s and t.%I is distinct from (jsonb_populate_record(null::%s, $3)).%I%s)',
                               v_rel::text, v_where, v_pk, v_rel::text, v_pk, v_haric)
                  into v_dup using p_tenant_id, v_vals, v_norm, v_sil;
                if v_dup then
                  v_h := v_h || ('veritabanı çakışması: ' || (u ->> 'ad'));
                end if;
              end if;
            end loop;
            -- İş kuralları (FK dahil)
            v_h := v_h || public.katalog_satir_dogrula(p_tablo, v_norm, v_eski);
          end if;

          -- Uyarı sınıfı (ret değil): aileSayfa.seriler ile seri kayıtlarındaki ust_aile_id uyuşmuyorsa
          if p_tablo = 'katalog_ust_aile' and v_satir ? 'seriler' and v_eski is not null then
            if jsonb_typeof(v_satir -> 'seriler') = 'array' then
              v_gelen := array(select jsonb_array_elements_text(v_satir -> 'seriler') order by 1);
              v_db := array(select a.kod from public.katalog_aile a
                             where a.tenant_id = p_tenant_id and a.ust_aile_id = (v_eski ->> 'id')::uuid and a.durum <> 'arsiv' order by 1);
              if v_gelen is distinct from v_db then
                v_u := v_u || ('aileSayfa.seriler ile seri kayıtlarındaki ust_aile_id uyuşmuyor (uyarı; ret değil): yalnız listede: '
                               || coalesce(array_to_string(array(select x from unnest(v_gelen) x where x <> all (v_db)), ', '), '')
                               || ' | yalnız kayıtta: ' || coalesce(array_to_string(array(select x from unnest(v_db) x where x <> all (v_gelen)), ', '), ''));
              end if;
            else
              v_h := v_h || 'seriler bir dizi olmalı'::text;
            end if;
          end if;
        end if;
      end if;
    exception when others then
      v_h := v_h || ('satır işlenemedi: ' || sqlerrm);
    end;

    if cardinality(v_h) > 0 then
      v_hata := v_hata + 1;
    elsif v_islem = 'ekle' then v_ekle := v_ekle + 1;
    elsif v_islem = 'guncelle' then v_guncelle := v_guncelle + 1;
    else v_degismez := v_degismez + 1;
    end if;
    if cardinality(v_u) > 0 then v_uyari := v_uyari + 1; end if;
    v_satirlar := v_satirlar || jsonb_build_array(jsonb_build_object(
      'sira', v_i + 1, 'islem', case when cardinality(v_h) > 0 then 'hata' else coalesce(v_islem, 'hata') end, 'niyet', v_islem,
      'anahtar', v_anahtar, 'hatalar', to_jsonb(v_h), 'uyarilar', to_jsonb(v_u), 'fark', v_fark));
    if p_yaz and cardinality(v_h) = 0 and v_islem in ('ekle', 'guncelle') then
      v_yazilacak := v_yazilacak || jsonb_build_array(jsonb_build_object(
        'islem', v_islem, 'payload', v_payload, 'fark', v_fark, 'pk', v_eski ->> v_pk));
    end if;
  end loop;

  -- YAZIM: yalnız istendiyse ve sıfır hata varsa. EXCEPTION bloğu yoktur: herhangi bir hata çağrıyı bütünüyle düşürür.
  if p_yaz and v_hata = 0 then
    -- Kiracı başına TEK kilit (doğrulama tetiğiyle aynı anahtar; aynı oturumda yeniden alınabilir).
    perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));
    if p_tablo = 'katalog_kategori_sss' and cardinality(v_sil) > 0 then
      perform set_config('katalog.silme', p_tablo, true);
      delete from public.katalog_kategori_sss s where s.tenant_id = p_tenant_id and s.kategori_id = any (v_sil);
      perform set_config('katalog.silme', '', true);
    end if;
    for v_j in 0 .. jsonb_array_length(v_yazilacak) - 1 loop
      w := v_yazilacak -> v_j;
      if w ->> 'islem' = 'ekle' then
        v_cols := (select string_agg(quote_ident(kk), ', ') from (select jsonb_object_keys(w -> 'payload') kk union select 'tenant_id') s);
        execute format('insert into %s (%s) select %s from jsonb_populate_record(null::%s, $1)', v_rel::text, v_cols, v_cols, v_rel::text)
          using (w -> 'payload') || jsonb_build_object('tenant_id', p_tenant_id);
      else
        v_cols := (select string_agg(quote_ident(kk), ', ') from jsonb_object_keys(w -> 'fark') kk);
        execute format('update %s t set (%s) = (select %s from jsonb_populate_record(null::%s, $1)) where t.tenant_id = $2 and t.%I = $3::uuid',
                       v_rel::text, v_cols, v_cols, v_rel::text, v_pk)
          using w -> 'payload', p_tenant_id, w ->> 'pk';
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'tablo', p_tablo, 'tenant_id', p_tenant_id, 'sinif', p_sinif, 'kuru_kosu', not p_yaz,
    'ok', v_hata = 0, 'yazildi', p_yaz and v_hata = 0,
    'ozet', jsonb_build_object('toplam', v_toplam, 'ekle', v_ekle, 'guncelle', v_guncelle, 'degismez', v_degismez, 'hata', v_hata, 'uyari', v_uyari, 'sil', v_silinen),
    'silinecek_kategoriler', v_silinecek,
    'satirlar', v_satirlar);
end
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 7) DIŞA AÇIK RPC'LER
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function public.katalog_yukle(p_tenant_id uuid, p_tablo text, p_satirlar jsonb, p_kaynak text, p_kuru_kosu boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_sinif text;
  v_yaz boolean;
  v_rapor jsonb;
begin
  v_sinif := public.katalog_yetki_coz(p_tenant_id, p_kaynak);
  v_yaz := not coalesce(p_kuru_kosu, true);   -- NULL = kuru koşu (fail-closed)
  perform set_config('katalog.cagiran', p_kaynak, true);
  v_rapor := public.katalog_isle(p_tenant_id, p_tablo, p_satirlar, v_sinif, v_yaz);
  perform set_config('katalog.cagiran', '', true);
  if v_yaz and not (v_rapor ->> 'ok')::boolean then
    raise exception 'katalog_yukle: % satır reddedildi, hiçbir satır yazılmadı', v_rapor -> 'ozet' ->> 'hata'
      using errcode = '23514',
            detail = (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select x from jsonb_array_elements(v_rapor -> 'satirlar') x
                       where jsonb_array_length(x -> 'hatalar') > 0 limit 50) s)::text;
  end if;
  return v_rapor;
end
$f$;

create or replace function public.katalog_onizle(p_tenant_id uuid, p_tablo text, p_satirlar jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_sinif text;
begin
  -- Yazıcı sınıfı çağıran role göre: service_role paket, oturumlu yönetici panel. Yetki kapısı yukle ile aynıdır.
  v_sinif := public.katalog_yetki_coz(p_tenant_id, case when coalesce(auth.role(), '') = 'service_role' then 'katalog_betigi' else 'panel' end);
  return public.katalog_isle(p_tenant_id, p_tablo, p_satirlar, v_sinif, false);
end
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 8) YETKİLER: yeni fonksiyona Supabase varsayılan yetkileri anon dahil EXECUTE verir; her biri AÇIKÇA kapatılır.
-- ═════════════════════════════════════════════════════════════════════════════
revoke all on function public.katalog_yukle(uuid, text, jsonb, text, boolean) from public, anon;
grant execute on function public.katalog_yukle(uuid, text, jsonb, text, boolean) to authenticated, service_role;
revoke all on function public.katalog_onizle(uuid, text, jsonb) from public, anon;
grant execute on function public.katalog_onizle(uuid, text, jsonb) to authenticated, service_role;
revoke all on function public.katalog_isle(uuid, text, jsonb, text, boolean) from public, anon, authenticated, service_role;
revoke all on function public.katalog_yetki_coz(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.katalog_satir_dogrula(text, jsonb, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.katalog_dogrulama_tetik() from public, anon, authenticated, service_role;
revoke all on function public.katalog_silme_engeli() from public, anon, authenticated, service_role;
revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;
revoke all on function public.katalog_tablolar() from public, anon, authenticated, service_role;
revoke all on function public.katalog_ic_kolon(text, text) from public, anon, authenticated, service_role;

-- ═════════════════════════════════════════════════════════════════════════════
-- 9) TETİKLER (27 tablo): doğrulama + silme engeli + denetim (kural 11)
-- ═════════════════════════════════════════════════════════════════════════════
do $f$
declare
  t text;
begin
  foreach t in array public.katalog_tablolar() loop
    -- Ad 'zz_' ile başlar: PostgreSQL aynı olayın BEFORE tetiklerini ada göre sırayla çalıştırır; doğrulama, NEW'i değiştiren diğer BEFORE tetiklerinden
    -- (ör. M1'in <tablo>_updated_at_tg'si) SONRA koşar ve son hâli doğrular (security-reviewer, 8 Aralık).
    execute format('drop trigger if exists %I on public.%I', t || '_dogrula_tg', t);   -- eski ad (bu dosyanın önceki sürümü)
    execute format('drop trigger if exists %I on public.%I', 'zz_' || t || '_dogrula_tg', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.katalog_dogrulama_tetik()', 'zz_' || t || '_dogrula_tg', t);
    execute format('drop trigger if exists %I on public.%I', t || '_silme_engeli_tg', t);
    execute format('create trigger %I before delete on public.%I for each row execute function public.katalog_silme_engeli()', t || '_silme_engeli_tg', t);
    execute format('drop trigger if exists %I on public.%I', 'denetim_izi_' || t, t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.denetim_izi_yaz()', 'denetim_izi_' || t, t);
  end loop;
end
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 10) ÇOCUK GÖRÜNÜRLÜĞÜ: okuma politikası ebeveynin de yayında olmasını ister.
--     Kenarlar pg_constraint'ten üretilir (M1 revizyonu kenar eklerse otomatik gelir). Alt sorgu çağıranın RLS'i altında koşar: zincir geçişlidir.
--     Kendine referans (kategori.ust_id) politikada özyineleme verir; kuralı yazma tarafındadır (katalog_satir_dogrula).
-- ═════════════════════════════════════════════════════════════════════════════
do $f$
declare
  t text;
  r record;
  v_kosul text;
  v_ex text;
  v_bos text;
begin
  foreach t in array public.katalog_tablolar() loop
    if t = any (array['katalog_model_stok', 'katalog_fiyat_listesi', 'katalog_model_fiyat']) then
      continue;
    end if;
    v_kosul := 'tenant_id = (select public.jwt_tenant_id()) and durum = ''yayinda''';
    for r in
      select (select quote_ident(n.nspname) || '.' || quote_ident(cl.relname) from pg_class cl join pg_namespace n on n.oid = cl.relnamespace where cl.oid = c.confrelid) as ebeveyn,
             c.confrelid,
             (select array_agg(a.attname::text order by u.ord) from unnest(c.conkey) with ordinality u(n, ord) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.n) as cks,
             (select array_agg(a.attname::text order by u.ord) from unnest(c.confkey) with ordinality u(n, ord) join pg_attribute a on a.attrelid = c.confrelid and a.attnum = u.n) as pks
        from pg_constraint c
       where c.contype = 'f' and c.conrelid = ('public.' || quote_ident(t))::regclass
         and c.confrelid <> c.conrelid and c.confrelid <> 'public.tenants'::regclass
       order by c.conname
    loop
      continue when not exists (select 1 from pg_attribute a where a.attrelid = r.confrelid and a.attname = 'durum' and not a.attisdropped);
      v_ex := (select string_agg(format('p.%I = %I.%I', pk, t, ck), ' and ') from unnest(r.pks, r.cks) u(pk, ck));
      v_bos := (select string_agg(format('%I.%I is null', t, a.attname), ' or ')
                  from pg_attribute a where a.attrelid = ('public.' || quote_ident(t))::regclass and a.attname = any (r.cks) and not a.attnotnull);
      v_kosul := v_kosul || format(' and (%sexists (select 1 from %s p where %s and p.durum = ''yayinda''))',
                                   case when v_bos is not null then '(' || v_bos || ') or ' else '' end, r.ebeveyn, v_ex);
    end loop;
    execute format('drop policy if exists %I on public.%I', t || '_okuma_yayinda', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (%s)', t || '_okuma_yayinda', t, v_kosul);
  end loop;
end
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 11) İÇ KOLON KİLİDİ: tablo düzeyi SELECT geri alınır, iç kolonlar HARİÇ kolon düzeyi SELECT verilir (emsal alt73; liste katalogdan üretilir).
--     ⚠BEDELİ: bu tablolara sonradan eklenen her kolon anon ve authenticated için OKUNAMAZ olur (kolon grant'i taşımalı); `select *` 42501 verir.
-- ═════════════════════════════════════════════════════════════════════════════
do $f$
declare
  t text;
  v_cols text;
begin
  foreach t in array public.katalog_tablolar() loop
    if t = any (array['katalog_model_stok', 'katalog_fiyat_listesi', 'katalog_model_fiyat']) then
      continue;
    end if;
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols
      from pg_attribute a
     where a.attrelid = ('public.' || quote_ident(t))::regclass and a.attnum > 0 and not a.attisdropped
       and not public.katalog_ic_kolon(t, a.attname::text);
    execute format('revoke select on table public.%I from anon, authenticated', t);
    execute format('grant select (%s) on table public.%I to anon, authenticated', v_cols, t);
  end loop;
end
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 12) BEKÇİ (migration kendini doğrular; biri tutmazsa TÜM migration geri döner)
-- ═════════════════════════════════════════════════════════════════════════════
do $f$
declare
  t text;
  v_kural jsonb;
  v_sayi int;
  v_eksik text[];
  v_fazla text[];
begin
  -- (a) Tablo listesi M1+M2 katalog tablolarıyla BİREBİR (M1 sonradan tablo eklerse bu düşer; listeyi güncelle).
  select array_agg(c.relname::text order by c.relname) into v_fazla
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'
     and (c.relname like 'katalog\_%' or c.relname like 'uygulama\_%' or c.relname like 'icerik\_%' or c.relname = 'vitrin_ayari')
     and c.relname <> all (public.katalog_tablolar());
  if v_fazla is not null then
    raise exception 'M2 bekçi: katalog_tablolar() listesinde olmayan tablo(lar): %', v_fazla;
  end if;
  foreach t in array public.katalog_tablolar() loop
    if to_regclass('public.' || quote_ident(t)) is null then
      raise exception 'M2 bekçi: tablo yok: %', t;
    end if;
    -- (b) Her yazılabilir tablonun HER kolonu sınıflı: S ∪ P ∪ Y ∪ kimse; P ile Y ayrık; kümedeki her kolon gerçekten var.
    v_kural := public.katalog_tablo_kurali(t);
    if v_kural is not null then
      select array_agg(a.attname::text) into v_eksik
        from pg_attribute a
       where a.attrelid = ('public.' || quote_ident(t))::regclass and a.attnum > 0 and not a.attisdropped
         and a.attname::text <> all (array['id', 'tenant_id', 'created_at', 'updated_at'])
         and not (v_kural -> 'p' ? a.attname::text) and not (v_kural -> 'y' ? a.attname::text) and not (v_kural -> 'kimse' ? a.attname::text)
         and not (t = 'katalog_model_stok' and a.attname = 'model_id');
      if v_eksik is not null then
        raise exception 'M2 bekçi: % tablosunda sınıflanmamış kolon: % (katalog_tablo_kurali güncellenmeli)', t, v_eksik;
      end if;
      select array_agg(x) into v_fazla
        from (select jsonb_array_elements_text(v_kural -> 'p') x union all select jsonb_array_elements_text(v_kural -> 'y')
              union all select jsonb_array_elements_text(v_kural -> 'anahtar') union all select jsonb_array_elements_text(v_kural -> 'kimse')) s
       where not exists (select 1 from pg_attribute a where a.attrelid = ('public.' || quote_ident(t))::regclass and a.attname = s.x and not a.attisdropped);
      if v_fazla is not null then
        raise exception 'M2 bekçi: % kuralında tabloda olmayan kolon: %', t, v_fazla;
      end if;
      if exists (select 1 from jsonb_array_elements_text(v_kural -> 'p') x where v_kural -> 'y' ? x) then
        raise exception 'M2 bekçi: % tablosunda P ve Y kümeleri çakışıyor', t;
      end if;
    end if;
    -- (c) Üç tetik her tabloda tam birer tane.
    select count(*) into v_sayi from pg_trigger g where g.tgrelid = ('public.' || quote_ident(t))::regclass and not g.tgisinternal
       and g.tgname in ('zz_' || t || '_dogrula_tg', t || '_silme_engeli_tg', 'denetim_izi_' || t);
    if v_sayi <> 3 then
      raise exception 'M2 bekçi: % tablosunda üç tetik yok (%)', t, v_sayi;
    end if;
    -- Doğrulama tetiği INSERT/UPDATE BEFORE satır tetikleri arasında ada göre EN SON koşandır (NEW'i değiştiren başka tetik doğrulanmamış değer yazamaz).
    if (select max(g.tgname::text collate "C") from pg_trigger g
         where g.tgrelid = ('public.' || quote_ident(t))::regclass and not g.tgisinternal
           and (g.tgtype & 2) = 2 and (g.tgtype & 1) = 1 and (g.tgtype & 20) <> 0) is distinct from 'zz_' || t || '_dogrula_tg' then
      raise exception 'M2 bekçi: % tablosunda doğrulama tetiği son BEFORE tetiği değil', t;
    end if;
  end loop;
  -- (d) İç kolonlar anon ve authenticated için KAPALI, diğerleri AÇIK (açık tablolarda).
  foreach t in array public.katalog_tablolar() loop
    if t = any (array['katalog_model_stok', 'katalog_fiyat_listesi', 'katalog_model_fiyat']) then
      if has_table_privilege('anon', 'public.' || quote_ident(t), 'select') or has_table_privilege('authenticated', 'public.' || quote_ident(t), 'select') then
        raise exception 'M2 bekçi: kapalı tablo okunabiliyor: %', t;
      end if;
      continue;
    end if;
    if exists (
      select 1 from pg_attribute a
       where a.attrelid = ('public.' || quote_ident(t))::regclass and a.attnum > 0 and not a.attisdropped
         and (has_column_privilege('anon', ('public.' || quote_ident(t))::regclass, a.attnum, 'select')
              or has_column_privilege('authenticated', ('public.' || quote_ident(t))::regclass, a.attnum, 'select'))
         and public.katalog_ic_kolon(t, a.attname::text)
    ) then
      raise exception 'M2 bekçi: iç kolon anon ya da authenticated için açık: %', t;
    end if;
    if exists (
      select 1 from pg_attribute a
       where a.attrelid = ('public.' || quote_ident(t))::regclass and a.attnum > 0 and not a.attisdropped
         and not public.katalog_ic_kolon(t, a.attname::text)
         and not has_column_privilege('anon', ('public.' || quote_ident(t))::regclass, a.attnum, 'select')
    ) then
      raise exception 'M2 bekçi: açık olması gereken kolon anon için kapalı: %', t;
    end if;
  end loop;
  -- (e) Çocuk politikaları ebeveyn kenarı taşıyor (aile, model, gorsel, kademe örneği).
  select count(*) into v_sayi from pg_policies where schemaname = 'public' and policyname like '%\_okuma\_yayinda' and qual ilike '%exists%';
  if v_sayi < 14 then
    raise exception 'M2 bekçi: ebeveyn koşullu politika sayısı beklenenden az (%)', v_sayi;
  end if;
end
$f$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 13) ÇAĞIRAN AYRIMI: SONDA (kilit süresi kısa): admin_audit_log.cagiran_kaynak + denetim_izi_yaz (20260929 gövdesinden TÜRETİLDİ; farklar yorumlu)
-- ═════════════════════════════════════════════════════════════════════════════
alter table public.admin_audit_log add column if not exists cagiran_kaynak text;
comment on column public.admin_audit_log.cagiran_kaynak is 'Katalog yazımının çağıranı (panel, katalog_betigi, unopim_paketi); katalog_yukle işlem-yerel ayarından. Diğer tablolarda NULL. KANIT DEĞİL, atıf yardımıdır. ALT-245 M2.';

-- İSTEMCİDEN SAHTE ATIF KAPATILIR (security-reviewer, 8 Aralık): authenticated rolünün admin_audit_log üzerinde INSERT hakkı vardır (K5 politikası
-- yalnız kiracı, yönetici ve actor=auth.uid() ister; yeni kolonu sınırlamaz). Bir yönetici POST ile cagiran_kaynak='unopim_paketi' satırı yazıp
-- paket yazımı gibi görünen sahte kayıt üretebilirdi. Başka bir migration'ın politikasını değiştirmek yerine kolon kendi kapısını taşır:
-- cagiran_kaynak yalnız işlem-yerel katalog.cagiran ayarıyla AYNI değerde yazılabilir (ayarı yalnız katalog_yukle yazar; denetim tetiği DEFINER).
create or replace function public.admin_audit_log_cagiran_kapisi()
returns trigger
language plpgsql
set search_path = ''
as $f$
begin
  if new.cagiran_kaynak is not null
     and (tg_op = 'INSERT' or new.cagiran_kaynak is distinct from old.cagiran_kaynak)
     and new.cagiran_kaynak is distinct from nullif(current_setting('katalog.cagiran', true), '') then
    raise exception 'admin_audit_log.cagiran_kaynak yalnız katalog_yukle tarafından yazılır' using errcode = '42501';
  end if;
  return new;
end
$f$;
revoke all on function public.admin_audit_log_cagiran_kapisi() from public, anon, authenticated, service_role;
drop trigger if exists admin_audit_log_cagiran_kapisi_tg on public.admin_audit_log;
create trigger admin_audit_log_cagiran_kapisi_tg before insert or update on public.admin_audit_log
  for each row execute function public.admin_audit_log_cagiran_kapisi();
-- Değer kümesi kısıtı. NOT VALID BİLEREK doğrulanmaz: mevcut satırların hepsi NULL'dır (kolon yeni), VALIDATE sıcak denetim tablosunda boş yere tam tarama
-- olurdu; kısıt yeni satırlara uygulanır (INV-MIGRATION-3: ekleme NOT VALID).
do $f$
begin
  if not exists (select 1 from pg_constraint where conname = 'admin_audit_log_cagiran_kaynak_ck') then
    alter table public.admin_audit_log
      add constraint admin_audit_log_cagiran_kaynak_ck check (cagiran_kaynak is null or cagiran_kaynak in ('panel', 'katalog_betigi', 'unopim_paketi')) not valid;
  end if;
end
$f$;

create or replace function public.denetim_izi_yaz()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
  if tg_nargs > 0 then
    foreach v_arg in array tg_argv loop
      if v_arg like 'atla:%' then
        v_atla := v_atla || substr(v_arg, 6);
      elsif v_arg = 'yontem:iste' then
        v_iste := true;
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
$$;

comment on function public.denetim_izi_yaz() is
  'REC-292: DML denetim izi. FAIL-CLOSED (hata yakalayici YOK, kasitli). tenant ve id JSONB uzerinden okunur. '
  'REC-412 Faz 0.5: TG_ARGV atla:<kolon> / yontem:iste; istek basligi x-degisiklik-yontemi ve '
  'x-degisiklik-oturumu comment alanina yazilir (istemci beyani). TRUNCATE bu tetigi ATESLEMEZ. '
  'ALT-245 M2: katalog_yukle islem-yerel katalog.cagiran ayari (panel, katalog_betigi, unopim_paketi) admin_audit_log.cagiran_kaynak kolonuna yazilir; '
  'kanit degil atif yardimidir. katalog_model_stok satir kimligi model_id.';

commit;
