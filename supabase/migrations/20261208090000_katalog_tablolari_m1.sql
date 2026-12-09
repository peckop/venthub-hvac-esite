-- ALT-245 M1 — KATALOG TABLOLARI (yalnız tablolar; okuma politikası; doğrudan yazma yolu YOK)
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (karar 413; taslak: docs/plans/yeni-site-katalog-sema-taslak-2026-11-01.md §0, §1, §2, §6 M1 satırı)
-- ═════════════════════════════════════════════════════════════════════════════
-- Yeni site katalog tarafını sıfırdan yeni tablolarla kuruyor. Bu migration (M1) yalnız tabloları, kısıtları,
-- okuma politikalarını ve yetki kapanışını getirir. M2 (ayrı PR, ayrı sahip onayı) doğrulama fonksiyonlarını,
-- doğrulama tetiklerini, katalog_onizle/katalog_yukle RPC'lerini, çağıran ayrımını, denetim tetiklerinin
-- bağlanmasını ve vitrin_fiyat'ı getirir. Bu dosyada FONKSİYON YOKTUR (yalnız mevcut public.set_updated_at() kullanılır),
-- VERİ YOKTUR, eski siteye dokunulmaz (hiçbir mevcut tablo, görünüm ya da fonksiyon değişmez).
-- 26 tablo: 23 okuma açık (anon ve authenticated), 3 kapalı (katalog_model_stok, katalog_fiyat_listesi, katalog_model_fiyat).
--
-- ═════════════════════════════════════════════════════════════════════════════
-- REVİZYON 1 (8 Aralık 2026): kolonlar gerçek kaynak veriyle karşılaştırıldı (KTL-129 ölçüm raporu; ALT-245)
-- ═════════════════════════════════════════════════════════════════════════════
-- Kaynak: Design paketi (katalog, katalog-grup, kart-dili, lineo-quiet, uygulama-alani, adres.json). Eklenen ve değişen her
-- kısıt gölge veritabanında GERÇEK kaynak satırlarıyla bir kabul ve bir ret koluyla ölçüldü; kaldırılan kısıtlarda (model
-- slug, aile seri_kodu, görsel yol_kiraci) kabul kolu, kaynaktaki çakışan ya da uymayan satırların yüklenmesidir. Değişiklikler:
-- · katalog_model: (kiracı, slug_tr) ve (kiracı, slug_en) UNIQUE KALKTI. Kaynakta aynı slug'ı taşıyan 5 grup, 10 model var
--   (örnek vortice-ca-100-v0-d: VRT-16008 ve VRT-16034). Model adresi <slug>-p-<sku> biçimindedir ve (kiracı, sku) tekildir;
--   slug tek başına anahtar değildir. (kiracı, slug, sku) UNIQUE'i koymak ANLAMSIZDIR: (kiracı, sku) zaten tekil olduğundan
--   üst kümesi de her zaman tekildir, ek koruma sağlamaz. Gerçek tekillik adres dizgisidir: (kiracı, slug || '-p-' || lower(sku))
--   TR ve EN için UNIQUE ifade indeksi olarak konuldu (adres.json "benzersiz: (dil, yol) tek" kuralı). Pratikte çakışma yalnız
--   slug içinde '-p-' geçtiğinde mümkündür (kaynakta 7 model): iki farklı (slug, sku) çifti aynı adresi üretebilir.
--   Slug'larda tekil olmayan normal indeks kalır.
-- · katalog_aile: seri_kodu NULL olabilir (kaynakta 104 serinin 56'sında kod yok) ve (marka, seri_kodu) UNIQUE KALKTI
--   (kod eşlenirse LINEO 3, VORTICEL 3, CIL 2, RADON 2 çakışır). Eşleme kuralını Katalog yazar; arama için tekil olmayan
--   indeks (kiracı, marka, seri_kodu) var. Üst aile sayfası bağı: ust_aile_id (aşağıda katalog_ust_aile).
-- · katalog_model_gorsel: foto_turu ('model' | 'seri') NOT NULL eklendi (kaynakta fotografTuru: 'seri-foto' 712, 'model-foto' 21,
--   boş 433; seri fotoğrafı model fotoğrafı gibi sunulmaz). yol_kiraci_ck KALDIRILDI: kaynaktaki 1128 yolun 1128'i mutlak
--   https medya adresidir (kiracı kimliği ile başlamaz). Yerine önce yol ~ '^https://' kondu; EK 2'de medya host desenine
--   daraltıldı (aşağıda). (kiracı, model, yol) UNIQUE KALIYOR: VRT-16258'de 6 girdinin
--   4'ü tekildir; tekrarlı girdiler pakette tekilleştirilir (veritabanı tekrarı reddeder).
-- · katalog_model_kademe: etiket_tr, etiket_en, basinc_turu ('statik' | 'toplam', boş olabilir) eklendi; kaynak text → jsonb
--   (NOT NULL kalır; tek metin, {tr,en} nesnesi ya da formülle üretilen eğri için {"tur":"turetilmis","yontem":...}; boş,
--   JSON null ve boş nesne reddedilir). Kaynak kuralı (hangi eğri hangi biçimle girer) Katalog ile birlikte yazılacak.
--   ses_lw ve ses_lp YALNIZ nesne olabilir (kademe başına {emis, ufleme, govde}; dizi ve skaler reddedilir); egri_pq ve egri_pw yalnız dizi.
-- · katalog_model: ekstra (jsonb dizi) ve kontrol (boş olmayan metin) eklendi. İkisi de kaynakta MODEL düzeyindedir (hız
--   kademesi başına değil); kademe tablosunda tekrarlı yazım olmasın diye model satırında tutulur.
-- · katalog_kategori: baslik (sayfasız başlık düğümü) eklendi; slug_tr ve slug_en yalnız baslik=true satırda boş olabilir
--   (CHECK). katalog_kategori_baglanti ara tablosu eklendi: ust_id birincil ebeveyn kalır, ikinci yerleşim (kaynakta 4 yaprak:
--   frequency-converters, speed-controllers, spare-parts-sensors, mekanik-aksesuar) bu tabloya gider.
-- · katalog_ust_aile (yeni): kaynaktaki aileSayfa (17 üst aile sayfası, 53 seri; her seri tek üst aile altında).
-- · uygulama_mahal: hikaye_* kolonları eklendi (kaynakta 8 mahalde hikaye nesnesi).
-- REVİZYON 1 EK 2 (güvenlik denetçisi bulguları; her kısıt gölgede gerçek kaynak değerleriyle ölçüldü):
-- · katalog_aile.kod (YENİ, NOT NULL, desenli, UNIQUE (kiracı, kod)): kaynaktaki seri kimliği (K.aile ve adres.json aile
--   anahtarı; 104 seride 104 tekil). Değişmeyen iş anahtarıdır: slug değişebilir, upsert hedefi (kiracı, kod) olur.
--   seri_kodu ayrı kalır (ürün kodu eşlemesi, boş olabilir, tekil değil).
-- · MEDYA ADRESİ DESENİ: katalog_model_gorsel.yol, katalog_aile.kapak_gorsel_yol, katalog_kategori.gorsel_yol,
--   katalog_marka.logo_yol ve katalog_marka.foto_yollari (her öğe) ^https://medya\.venthub\.com\.tr/[^\s"'()<>\\]+$
--   desenine uymak zorundadır. Kullanıcı bilgisi hilesi (https://medya.venthub.com.tr@kotu.example/), başka host, hostsuz
--   https:// ve ( ) " ' < > \ ya da boşluk içeren değer reddedilir. Kaynakta 1836 görsel yolunun ve 98 seri kapağının
--   tamamı uyar; kategori görseli için kaynaktaki 29 değerin 29'u uyar (Katalog doğrulaması, 8 Aralık); marka
--   logo/foto için kaynakta değer yoktur (kısıt politika olarak kondu).
--   ⚠Host sabittir: çok kiracılı genişlemede (Faz 2) kiracıya özel medya host'u gelirse bu kısıtlar migration ile değişir.
-- · katalog_marka.web_url: yalnız '^https://' idi; kullanıcı bilgisi hilesi geçiyordu. Host kısmı [A-Za-z0-9.-] ve isteğe
--   bağlı port olacak biçimde daraltıldı (kaynaktaki 5 adresin 5'i uyar).
-- · SİTE İÇİ ADRES: uygulama_alani.adres_tr/en ve uygulama_mahal.adres_tr/en dile göre '/tr/' ya da '/en/' ile başlayan,
--   küçük harf-rakam-tire parçalı yoldur ('//host', mutlak adres, boşluk, büyük harf ve sondaki '/' reddedilir). Gölge
--   yüklemesinde 40 adresin 40'ı uyar (alan 18, mahal 22); Katalog'un adres.json ölçümünde 48'in 48'i uyar (alan 18,
--   mahal 30; fark mahal kaynak kümesinden, 8 Aralık). ⚠uygulama_mahal.hikaye_gorsel'e kısıt KONMADI: kaynaktaki 3 değer prototip
--   göreli yoludur ('../../assets/mekan/fabrika.png', magaza.jpg); paket medya adresine çevirdiğinde kısıt eklenir.
-- · katalog_model tablo yorumuna adres geri çözümü notu eklendi.
-- REVİZYON 1 EK 3 (OPS kararı, 8 Aralık 2026):
-- · vitrin_ayari.satis_kipi: NOT NULL KALKTI; varsayılan ve CHECK yok. Yazıcısı olmayan yer tutucudur; satış kipinin tek
--   kaynağı site_settings.satis_kipi'dir (pim-hatti-standard.md satır 67, satis-kipi-gecis-standard.md). Zorunlu bırakmak,
--   hiçbir yazıcının bilmediği bir değeri her satır için dayatırdı.
-- · vitrin_ayari.stok_gosterimi: NOT NULL kalır, DEFAULT 'gizle' eklendi. CHECK listesi ('sor', 'goster', 'gizle'); 'gizle' en
--   kapalı değerdir (vitrinde hiçbir stok bilgisi gösterilmez, stok adedi görünmez). 'sor' stok adedini göstermez ama "stok sor"
--   çağrısı gösterir, 'goster' adedi açar. Açıkça NULL yazmak yine reddedilir (23502).
-- Bu revizyon KAPSAMINDA DEĞİL (sonraki migration): teklif-sektör eşlemesi ve marka satırı kaynak URL'si. uygulama_alani.durum
-- değişmedi (kaynaktaki 'onayli' eşlemesi yükleme kuralıdır).
--
-- ═════════════════════════════════════════════════════════════════════════════
-- TASARIM
-- ═════════════════════════════════════════════════════════════════════════════
-- · KİRACI (kural 12): her tabloda tenant_id uuid NOT NULL, DEFAULT YOK (karar 413 K2; sabit kiracı yoktur), tenants(id)
--   FK'li. Çocuk tablolar KOMPOZİT FK ile bağlanır: (tenant_id, ebeveyn_id) -> ebeveyn (tenant_id, id). Böylece başka
--   kiracının satırına FK ile bağlanmak yapısal olarak imkansızdır. Bu yüzden katalog_model_stok dışındaki her tabloda
--   unique (tenant_id, id) vardır (stok tablosunun PK'sı model_id'dir; kimliksiz 1:1 yan tablodur).
--   FK'lerde silme kuralı varsayılan (NO ACTION): fiziksel silme yok (taslak §0), cascade yok.
-- · OKUMA: anon ve authenticated yalnız kendi kiracısının durum='yayinda' satırlarını görür:
--   tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda'. jwt_tenant_id() yetkiyi app_metadata'dan okur
--   (kullanıcının düzenleyebildiği meta alanından değil). ⚠KABUL EDİLEN DAVRANIŞ: claim yoksa ya da bozuksa
--   jwt_tenant_id() varsayılan kiracıyı döndürür (mevcut sistem davranışı; products, categories vb. aynı kalıbı
--   kullanır). Yani anon ziyaretçi bugün yalnız varsayılan kiracının yayındaki satırlarını görür. Faz 2 (çok kiracı)
--   açıldığında kiracı çözümü ayrı iştir.
--   Ebeveyn durumu bu politikada denetlenmez (yayındaki çocuk, taslaktaki ebeveyn): "yayında alt satır yayında ebeveyn
--   ister" kuralı M2 doğrulamasındadır. Yönetici panelinin taslak ve arşiv satırlarını okuması taslakta karara
--   bağlanmadı (taslak §0 açık nokta); bu migration o okuma yolunu AÇMAZ.
-- · YAZMA YOLU KAPALI (karar 413 K1): hiçbir tabloda INSERT/UPDATE/DELETE politikası yoktur. Üstelik bu veritabanında
--   varsayılan yetki (pg_default_acl) yeni tabloya anon ve authenticated için TAM yetki veriyor (gölgede ölçüldü:
--   arwdDxtm, TRUNCATE dahil). Bu yüzden her tabloda "revoke all ... from public, anon, authenticated" yazılır; yalnız
--   INSERT/UPDATE/DELETE'i geri almak TRUNCATE (RLS'yi aşar), REFERENCES ve TRIGGER yetkisini açık bırakırdı. Okuma
--   açık tablolara ardından yalnız "grant select" verilir. Üç kapalı tabloda (stok, fiyat listesi, model fiyatı) HİÇ
--   GRANT ve HİÇ politika yoktur: RLS açık ve politikasız, anon ve authenticated için sıfır satır.
-- · ⚠KABUL EDİLEN İSTİSNA: service_role BYPASSRLS taşır ve varsayılan yetkisi tablolarda yazmayı içerir. M1'den M2'ye
--   kadar doğrulama tetiği yoktur; tablolar boştur ve yükleme M2 inmeden başlamaz. "service_role da atlayamaz" güvencesi
--   M2'deki BEFORE INSERT/UPDATE tetikleriyle gelir. Yazma yetkisini service_role'den de geri almak M2 ile birlikte
--   alınacak ayrı karardır; burada alınmadı.
-- · CHECK ve FK'ler CREATE TABLE İÇİNDE (INV-MIGRATION-3): tablolar bu işlemde yaratılıyor ve boş; başka oturum
--   göremez ve satır yoktur. Mevcut tabloya NOT VALID + VALIDATE ayrımının getirdiği kilit kazancı yoktur, bu yüzden
--   emsaldeki (20260923083021_url_takma_adlari.sql) ayrık kalıp gereksizdir. Çapraz satır kuralları (kategori üst+1 ve
--   döngü yok, yaprak kategori, bölüm kalemi kategorisi, satıştaysa fiyat, eğri x artan, ebeveyn yayında) CHECK ile
--   yazılamaz; M2 doğrulamasındadır.
-- · İŞ TEKİLLİKLERİ: iki tablo dışında her tabloda kiracı + doğal anahtar UNIQUE'tir (sku, kod, anahtar ya da ebeveyn
--   bağlarının birleşimi; gölgede pg_constraint'ten sayıldı) ve taslakta yazılı slug tekillikleri de vardır;
--   katalog_yukle'nin ON CONFLICT hedefi olarak M2'nin ihtiyacıdır. İSTİSNALAR: katalog_model_stok (anahtar PK model_id,
--   1:1 yan tablo) ve katalog_kategori_sss (doğal anahtarı YOK: kaynakta soru-cevaplar kategori başına sıralı dizidir,
--   kimliksizdir; yükleme biçimi, kategori başına sil-yaz ya da (kiracı, kategori, sıra) tekilliği, Katalog ile M2'de
--   kararlaştırılır). Kategori, aile, üst aile ve yazı slug tekilliği vardır. MODELDE slug tekilliği YOKTUR (adres dizgisi tekildir, bkz. REVİZYON 1). Aynı URL öneki altındaki
--   (urunler/) kategori, seri, üst aile ve model adreslerinin TABLOLAR ARASI çakışmaması CHECK ya da UNIQUE ile yazılamaz;
--   M2 doğrulamasındadır (adres.json "denetim" kuralı).
-- · YAYINDA CHECK (taslak §4'teki basit satır kuralları): kategori yayında ise EN ad dolu (EN slug, baslik=false satırlar için
--   zaten her durumda zorunludur; bkz. katalog_kategori_baslik_slug_ck); aile ve üst aile yayında ise EN slug dolu (aile
--   ayrıca EN ad); model yayında ise EN ad ve EN slug dolu (katalog_model_yayinda_ad_en_ck, _slug_ck; TR slug her durumda
--   NOT NULL ve desenli, yani boş slug hiçbir modelde yoktur, yayındakinde EN slug da şarttır); kategori SSS
--   yayında ise iki dilde soru ve cevap dolu. Başka tabloya EN zorunluluğu konmadı.
-- · PARA: katalog_model_fiyat.brut = net * (1 + kdv_orani/100) GENERATED STORED, numeric(14,4); yuvarlama saklama
--   sınırında tek kez (docs/standards/pricing-standard.md §6). Fiyat listesinin para birimi fiyat satırına kompozit FK
--   ile bağlıdır (liste ve satır para birimi farklı olamaz).
-- · INDEKS: kompozit FK'lerin çocuk tarafında (tenant_id, ebeveyn_id) indeksi vardır; tenant_id ile başlayan UNIQUE
--   kısıtları kiracı aramasını zaten karşılar.
-- · İDEMPOTENT: create table/index if not exists; politika drop if exists + create; tetik drop if exists + create;
--   revoke/grant/enable row level security tekrar koşulabilir.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA (elle, tek işlem; tablolar boş olduğu sürece veri kaybı yoktur)
-- ═════════════════════════════════════════════════════════════════════════════
-- M2 inmişse ÖNCE M2 geri alınır (doğrulama tetikleri ve fonksiyonlar bu tablolara bağlıdır). Sonra:
--   drop table if exists public.katalog_model_fiyat, public.katalog_fiyat_listesi, public.katalog_model_stok, public.vitrin_ayari, public.icerik_yasal, public.icerik_yazi_aile, public.icerik_yazi, public.uygulama_mahal_parca, public.uygulama_mahal, public.katalog_aile_uygulama, public.uygulama_bolum_kalemi, public.uygulama_bolumu, public.uygulama_alani, public.uygulama_kumesi, public.katalog_ozellik_deger, public.katalog_ozellik, public.katalog_ozellik_grup, public.katalog_model_kademe, public.katalog_model_gorsel, public.katalog_model, public.katalog_aile, public.katalog_ust_aile, public.katalog_marka, public.katalog_kategori_sss, public.katalog_kategori_baglanti, public.katalog_kategori;
-- (tek ifade; CASCADE yok; tablolar birbirine yalnız bu listede bağlıdır). Veri yüklendikten sonra geri alma,
-- yüklenen veriyi siler: önce döküm alınır.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- SONRAKİ ADIMLAR (bu dosyanın dışında)
-- ═════════════════════════════════════════════════════════════════════════════
-- · Tip dosyası (src/types/database.types.ts, URUN) ve şema tabanı (sema-tabani-uret.yml) merge ile birlikte
--   güncellenir (migration-safety-standard.md, tip/taban maddesi).
-- · Kural 13: merge = prod'a otomatik uygulama. Yalnız sahibin açık onayıyla birleştirilir.
-- · M2 doğrulamasına bırakılanlar (REVİZYON 1'den): görsel yolunun izinli host listesi; kategori ağacında ust_id ve
--   katalog_kategori_baglanti kenarları için kademe ve döngü kuralı (baglanti ebeveyni kategorinin kendi ust_id'si olamaz);
--   kategori, seri, üst aile ve model adreslerinin tablolar arası çakışmaması; kademe kaynak jsonb'unun hangi eğri için
--   hangi biçimle girdiği (Katalog ile). Bir serinin üst ailesiyle aynı markada olması M2'ye kalmaz: kompozit FK ile tablo
--   düzeyinde zorunludur (katalog_aile_ust_aile_fk).
-- · Cetvel: docs/standards/migration-safety-standard.md (salt-ekleyici; INV-MIGRATION-1 biçim a) ·
--   docs/standards/pim-hatti-standard.md (kolon sahiplik, taslak) · CLAUDE.md kural 11, 12, 13.

-- ⭐ZAMAN AŞIMLARI (INV-MIGRATION-3): 26 yeni tablo tenants'a FK veriyor (SHARE ROW EXCLUSIVE); kilit beklerse
-- migration hızlı başarısız olsun, vitrin durmasın.
set lock_timeout = '5s';
set statement_timeout = '60s';

BEGIN;

-- ─── katalog_kategori ──────────────────────────────────────────────────────
create table if not exists public.katalog_kategori (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  ust_id uuid,
  kademe smallint not null,
  kod text not null,
  baslik boolean not null default false,
  slug_tr text,
  slug_en text,
  ad_tr text not null,
  ad_en text,
  kisa_ad_tr text,
  kisa_ad_en text,
  ikon text,
  gorsel_yol text,
  aciklama_tr text,
  aciklama_en text,
  kart_kolonlari text[] not null default '{}',
  sira integer not null default 0,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_kategori_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_kategori_tenant_id_uq unique (tenant_id, id),
  constraint katalog_kategori_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_kategori_kademe_ck check (kademe between 1 and 3),
  constraint katalog_kategori_ust_kademe_ck check ((ust_id is null) = (kademe = 1)),
  constraint katalog_kategori_ust_kendisi_degil_ck check (ust_id is distinct from id),
  constraint katalog_kategori_kod_ck check (kod ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_kategori_slug_tr_ck check (slug_tr ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_kategori_slug_en_ck check (slug_en is null or slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_kategori_baslik_slug_ck check (baslik or (slug_tr is not null and slug_en is not null)),
  constraint katalog_kategori_gorsel_yol_medya_ck check (gorsel_yol is null or gorsel_yol ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$'),
  constraint katalog_kategori_yayinda_en_ck check (durum <> 'yayinda' or coalesce(btrim(ad_en), '') <> ''),
  constraint katalog_kategori_kod_uq unique (tenant_id, kod),
  constraint katalog_kategori_slug_tr_uq unique (tenant_id, slug_tr),
  constraint katalog_kategori_slug_en_uq unique (tenant_id, slug_en),
  constraint katalog_kategori_ust_fk foreign key (tenant_id, ust_id) references public.katalog_kategori (tenant_id, id)
);
comment on table public.katalog_kategori is 'Kategori ağacı, 3 kademe (karar 410). Kod kanonik EN; görünen adres dile göre slug_tr/slug_en (karar 407). baslik=true: sayfasız başlık düğümü, slug boş olabilir (yalnız o satırda). Birincil ebeveyn ust_id; ikinci yerleşimler katalog_kategori_baglanti. Slug tekilliği yalnız dolu değerlerde geçerlidir (NULL''lar ayrı sayılır). gorsel_yol doluysa medya.venthub.com.tr adresidir. ALT-245 M1.';
create index if not exists katalog_kategori_ust_idx on public.katalog_kategori (tenant_id, ust_id);
alter table public.katalog_kategori enable row level security;
revoke all on table public.katalog_kategori from public, anon, authenticated;
grant select on table public.katalog_kategori to anon, authenticated;
drop policy if exists katalog_kategori_okuma_yayinda on public.katalog_kategori;
create policy katalog_kategori_okuma_yayinda on public.katalog_kategori
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_kategori_updated_at_tg on public.katalog_kategori;
create trigger katalog_kategori_updated_at_tg before update on public.katalog_kategori
  for each row execute function public.set_updated_at();

-- ─── katalog_kategori_baglanti ─────────────────────────────────────────────
-- Çoklu ebeveyn: ust_id birincil ebeveyn kalır; ikinci yerleşim burada. Kaynakta 4 yaprak iki ebeveyn altındadır
-- (kontrol > frequency-converters, speed-controllers, spare-parts-sensors, mekanik-aksesuar; ikinci yerleşim
-- elektrik-aksesuar ve mekanik-aksesuar-kademe başlık düğümleri). Kademe ve döngü kuralı M2 doğrulamasındadır.
create table if not exists public.katalog_kategori_baglanti (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kategori_id uuid not null,
  ebeveyn_id uuid not null,
  sira integer not null default 0,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_kategori_baglanti_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_kategori_baglanti_tenant_id_uq unique (tenant_id, id),
  constraint katalog_kategori_baglanti_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_kategori_baglanti_kendisi_degil_ck check (kategori_id <> ebeveyn_id),
  constraint katalog_kategori_baglanti_cift_uq unique (tenant_id, kategori_id, ebeveyn_id),
  constraint katalog_kategori_baglanti_kategori_fk foreign key (tenant_id, kategori_id) references public.katalog_kategori (tenant_id, id),
  constraint katalog_kategori_baglanti_ebeveyn_fk foreign key (tenant_id, ebeveyn_id) references public.katalog_kategori (tenant_id, id)
);
comment on table public.katalog_kategori_baglanti is 'Kategorinin ikinci (ve sonraki) ebeveyn yerleşimi; birincil ebeveyn katalog_kategori.ust_id. ALT-245 M1.';
create index if not exists katalog_kategori_baglanti_ebeveyn_idx on public.katalog_kategori_baglanti (tenant_id, ebeveyn_id, sira);
alter table public.katalog_kategori_baglanti enable row level security;
revoke all on table public.katalog_kategori_baglanti from public, anon, authenticated;
grant select on table public.katalog_kategori_baglanti to anon, authenticated;
drop policy if exists katalog_kategori_baglanti_okuma_yayinda on public.katalog_kategori_baglanti;
create policy katalog_kategori_baglanti_okuma_yayinda on public.katalog_kategori_baglanti
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_kategori_baglanti_updated_at_tg on public.katalog_kategori_baglanti;
create trigger katalog_kategori_baglanti_updated_at_tg before update on public.katalog_kategori_baglanti
  for each row execute function public.set_updated_at();

-- ─── katalog_kategori_sss ──────────────────────────────────────────────────
create table if not exists public.katalog_kategori_sss (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kategori_id uuid not null,
  sira integer not null default 0,
  soru_tr text not null,
  soru_en text,
  cevap_tr text not null,
  cevap_en text,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_kategori_sss_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_kategori_sss_tenant_id_uq unique (tenant_id, id),
  constraint katalog_kategori_sss_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_kategori_sss_yayinda_iki_dil_ck check (durum <> 'yayinda' or (coalesce(btrim(soru_en), '') <> '' and coalesce(btrim(cevap_en), '') <> '')),
  constraint katalog_kategori_sss_kategori_fk foreign key (tenant_id, kategori_id) references public.katalog_kategori (tenant_id, id)
);
comment on table public.katalog_kategori_sss is 'Grup (kategori) soru-cevapları. Yayında iki dil de dolu. ALT-245 M1.';
create index if not exists katalog_kategori_sss_kategori_idx on public.katalog_kategori_sss (tenant_id, kategori_id, sira);
alter table public.katalog_kategori_sss enable row level security;
revoke all on table public.katalog_kategori_sss from public, anon, authenticated;
grant select on table public.katalog_kategori_sss to anon, authenticated;
drop policy if exists katalog_kategori_sss_okuma_yayinda on public.katalog_kategori_sss;
create policy katalog_kategori_sss_okuma_yayinda on public.katalog_kategori_sss
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_kategori_sss_updated_at_tg on public.katalog_kategori_sss;
create trigger katalog_kategori_sss_updated_at_tg before update on public.katalog_kategori_sss
  for each row execute function public.set_updated_at();

-- ─── katalog_marka ─────────────────────────────────────────────────────────
create table if not exists public.katalog_marka (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  ad text not null,
  slug text not null,
  logo_yol text,
  foto_yollari text[] not null default '{}',
  mensei_tr text,
  mensei_en text,
  kurulus_yili smallint,
  merkez text,
  grup text,
  web_url text,
  yetkili_distributor boolean not null default false,
  sira integer not null default 0,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_marka_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_marka_tenant_id_uq unique (tenant_id, id),
  constraint katalog_marka_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_marka_kod_ck check (kod ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_marka_slug_ck check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_marka_web_url_https_ck check (web_url is null or web_url ~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[^\s"''()<>\\]*)?$'),
  constraint katalog_marka_logo_yol_medya_ck check (logo_yol is null or logo_yol ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$'),
  constraint katalog_marka_foto_yollari_medya_ck check (
    cardinality(foto_yollari) = 0
    or (
      array_to_string(foto_yollari, E'\n') ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+(\nhttps://medya\.venthub\.com\.tr/[^\s"''()<>\\]+)*$'
      and length(array_to_string(foto_yollari, E'\n')) - length(replace(array_to_string(foto_yollari, E'\n'), E'\n', '')) = cardinality(foto_yollari) - 1
    )
  ),
  constraint katalog_marka_kurulus_yili_ck check (kurulus_yili is null or kurulus_yili between 1800 and 2100),
  constraint katalog_marka_kod_uq unique (tenant_id, kod),
  constraint katalog_marka_slug_uq unique (tenant_id, slug)
);
comment on table public.katalog_marka is 'Marka bilgisi. yetkili_distributor liste gelene kadar hepsi false (taslak §7 madde 5). logo_yol ve foto_yollari (her öğe) medya.venthub.com.tr adresidir; web_url https ve kullanıcı bilgisiz host içerir. ALT-245 M1.';
alter table public.katalog_marka enable row level security;
revoke all on table public.katalog_marka from public, anon, authenticated;
grant select on table public.katalog_marka to anon, authenticated;
drop policy if exists katalog_marka_okuma_yayinda on public.katalog_marka;
create policy katalog_marka_okuma_yayinda on public.katalog_marka
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_marka_updated_at_tg on public.katalog_marka;
create trigger katalog_marka_updated_at_tg before update on public.katalog_marka
  for each row execute function public.set_updated_at();

-- ─── katalog_ust_aile ──────────────────────────────────────────────────────
-- Üst aile sayfası: birden çok seriyi tek sayfada toplar (kaynakta aileSayfa: 17 kayıt, 53 seri; her seri en çok bir üst
-- aile altındadır). Sayfa adresi /tr/urunler/<marka>-<aile>-serisi ↔ /en/products/<marka>-<aile>-range (adres.json, 2+ seri).
-- Seriler bu tabloya katalog_aile.ust_aile_id ile bağlanır; (kiracı, marka, id) kompozit FK'si serinin ve üst ailenin
-- aynı markada olmasını tablo düzeyinde zorunlu kılar.
create table if not exists public.katalog_ust_aile (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  marka_id uuid not null,
  kod text not null,
  ad text not null,
  slug_tr text not null,
  slug_en text,
  sira integer not null default 0,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_ust_aile_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_ust_aile_tenant_id_uq unique (tenant_id, id),
  constraint katalog_ust_aile_tenant_marka_id_uq unique (tenant_id, marka_id, id),
  constraint katalog_ust_aile_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_ust_aile_kod_ck check (kod ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_ust_aile_slug_tr_ck check (slug_tr ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_ust_aile_slug_en_ck check (slug_en is null or slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_ust_aile_yayinda_en_ck check (durum <> 'yayinda' or slug_en is not null),
  constraint katalog_ust_aile_kod_uq unique (tenant_id, kod),
  constraint katalog_ust_aile_slug_tr_uq unique (tenant_id, slug_tr),
  constraint katalog_ust_aile_slug_en_uq unique (tenant_id, slug_en),
  constraint katalog_ust_aile_marka_fk foreign key (tenant_id, marka_id) references public.katalog_marka (tenant_id, id)
);
comment on table public.katalog_ust_aile is 'Üst aile sayfası (çok serili ürün hattı; kaynak aileSayfa). Seriler katalog_aile.ust_aile_id ile bağlanır. ALT-245 M1.';
create index if not exists katalog_ust_aile_marka_idx on public.katalog_ust_aile (tenant_id, marka_id);
alter table public.katalog_ust_aile enable row level security;
revoke all on table public.katalog_ust_aile from public, anon, authenticated;
grant select on table public.katalog_ust_aile to anon, authenticated;
drop policy if exists katalog_ust_aile_okuma_yayinda on public.katalog_ust_aile;
create policy katalog_ust_aile_okuma_yayinda on public.katalog_ust_aile
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_ust_aile_updated_at_tg on public.katalog_ust_aile;
create trigger katalog_ust_aile_updated_at_tg before update on public.katalog_ust_aile
  for each row execute function public.set_updated_at();

-- ─── katalog_aile ──────────────────────────────────────────────────────────
create table if not exists public.katalog_aile (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  marka_id uuid not null,
  kategori_id uuid not null,
  ust_aile_id uuid,
  kod text not null,
  seri_kodu text,
  ad_tr text not null,
  ad_en text,
  kisa_ad_tr text,
  kisa_ad_en text,
  slug_tr text not null,
  slug_en text,
  aciklama_tr text,
  aciklama_en text,
  kapak_gorsel_yol text,
  sira integer not null default 0,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_aile_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_aile_tenant_id_uq unique (tenant_id, id),
  constraint katalog_aile_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_aile_kod_ck check (kod ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_aile_slug_tr_ck check (slug_tr ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_aile_slug_en_ck check (slug_en is null or slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_aile_kapak_gorsel_yol_medya_ck check (kapak_gorsel_yol is null or kapak_gorsel_yol ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$'),
  constraint katalog_aile_yayinda_en_ck check (durum <> 'yayinda' or (coalesce(btrim(ad_en), '') <> '' and slug_en is not null)),
  constraint katalog_aile_kod_uq unique (tenant_id, kod),
  constraint katalog_aile_slug_tr_uq unique (tenant_id, slug_tr),
  constraint katalog_aile_slug_en_uq unique (tenant_id, slug_en),
  constraint katalog_aile_marka_fk foreign key (tenant_id, marka_id) references public.katalog_marka (tenant_id, id),
  constraint katalog_aile_kategori_fk foreign key (tenant_id, kategori_id) references public.katalog_kategori (tenant_id, id),
  constraint katalog_aile_ust_aile_fk foreign key (tenant_id, marka_id, ust_aile_id) references public.katalog_ust_aile (tenant_id, marka_id, id)
);
comment on table public.katalog_aile is 'Seri, vitrin birimi. kod: kaynaktaki seri kimliği, değişmeyen iş anahtarı ve upsert hedefi (kiracı, kod); slug değişebilir. seri_kodu boş olabilir ve tekil DEĞİLDİR (eşleme kuralı Katalog''da; arama indeksi var). ust_aile_id doluysa üst aile aynı markadadır (kompozit FK, MATCH SIMPLE: boşken denetlenmez). Kategori yaprak olmalı kuralı M2 doğrulamasındadır (çapraz satır). ALT-245 M1.';
create index if not exists katalog_aile_marka_seri_idx on public.katalog_aile (tenant_id, marka_id, seri_kodu);
create index if not exists katalog_aile_kategori_idx on public.katalog_aile (tenant_id, kategori_id);
create index if not exists katalog_aile_ust_aile_idx on public.katalog_aile (tenant_id, ust_aile_id);
alter table public.katalog_aile enable row level security;
revoke all on table public.katalog_aile from public, anon, authenticated;
grant select on table public.katalog_aile to anon, authenticated;
drop policy if exists katalog_aile_okuma_yayinda on public.katalog_aile;
create policy katalog_aile_okuma_yayinda on public.katalog_aile
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_aile_updated_at_tg on public.katalog_aile;
create trigger katalog_aile_updated_at_tg before update on public.katalog_aile
  for each row execute function public.set_updated_at();

-- ─── katalog_model ─────────────────────────────────────────────────────────
create table if not exists public.katalog_model (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  aile_id uuid not null,
  sku text not null,
  model_kodu text,
  ad_tr text not null,
  ad_en text,
  kisa_aciklama_tr text,
  kisa_aciklama_en text,
  slug_tr text not null,
  slug_en text,
  teknik jsonb not null default '{}',
  ekstra jsonb,
  kontrol text,
  teklif_modu boolean not null default true,
  kdv_orani numeric(5,2) not null default 20,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_model_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_model_tenant_id_uq unique (tenant_id, id),
  constraint katalog_model_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_model_sku_ck check (sku ~ '^[A-Z0-9-]+$'),
  constraint katalog_model_slug_tr_ck check (slug_tr ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_model_slug_en_ck check (slug_en is null or slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint katalog_model_teknik_nesne_ck check (jsonb_typeof(teknik) = 'object'),
  constraint katalog_model_ekstra_dizi_ck check (ekstra is null or jsonb_typeof(ekstra) = 'array'),
  constraint katalog_model_kontrol_ck check (kontrol is null or btrim(kontrol) <> ''),
  constraint katalog_model_kdv_orani_ck check (kdv_orani between 0 and 100),
  constraint katalog_model_yayinda_ad_en_ck check (durum <> 'yayinda' or coalesce(btrim(ad_en), '') <> ''),
  constraint katalog_model_yayinda_slug_ck check (durum <> 'yayinda' or slug_en is not null),
  constraint katalog_model_sku_uq unique (tenant_id, sku),
  constraint katalog_model_aile_fk foreign key (tenant_id, aile_id) references public.katalog_aile (tenant_id, id)
);
comment on table public.katalog_model is 'SKU. Slug tekil DEĞİLDİR (kaynakta aynı slug''lı modeller var); adres <slug>-p-<sku> ve adres dizgisi (kiracı, slug || ''-p-'' || lower(sku)) TR ve EN için tekildir. Adres slug ve sku''ya bölünmez; arama aynı ifadeyle eşitlik araması yapar (indeks bunu karşılar). teknik anahtarları katalog_ozellik sözlüğündedir. ekstra: katalog tablosundan gelen ek satırlar, dizi olarak [ {tr,en} etiket, değer, birim ] üçlüleri (kaynakta lineo-quiet, model düzeyinde); kontrol: hız kontrol tipi (kaynakta kademeli), boş olmayan metin. Satıştaysa geçerli standart fiyat şartı M2 doğrulamasındadır. ALT-245 M1.';
create index if not exists katalog_model_aile_idx on public.katalog_model (tenant_id, aile_id);
create index if not exists katalog_model_slug_tr_idx on public.katalog_model (tenant_id, slug_tr);
create index if not exists katalog_model_slug_en_idx on public.katalog_model (tenant_id, slug_en);
create unique index if not exists katalog_model_adres_tr_uq on public.katalog_model (tenant_id, (slug_tr || '-p-' || lower(sku)));
create unique index if not exists katalog_model_adres_en_uq on public.katalog_model (tenant_id, (slug_en || '-p-' || lower(sku)));
alter table public.katalog_model enable row level security;
revoke all on table public.katalog_model from public, anon, authenticated;
grant select on table public.katalog_model to anon, authenticated;
drop policy if exists katalog_model_okuma_yayinda on public.katalog_model;
create policy katalog_model_okuma_yayinda on public.katalog_model
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_model_updated_at_tg on public.katalog_model;
create trigger katalog_model_updated_at_tg before update on public.katalog_model
  for each row execute function public.set_updated_at();

-- ─── katalog_model_gorsel ──────────────────────────────────────────────────
create table if not exists public.katalog_model_gorsel (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  model_id uuid not null,
  yol text not null,
  foto_turu text not null,
  sira integer not null default 0,
  alt_tr text,
  alt_en text,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_model_gorsel_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_model_gorsel_tenant_id_uq unique (tenant_id, id),
  constraint katalog_model_gorsel_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_model_gorsel_foto_turu_ck check (foto_turu in ('model', 'seri')),
  constraint katalog_model_gorsel_yol_medya_ck check (yol ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$'),
  constraint katalog_model_gorsel_model_yol_uq unique (tenant_id, model_id, yol),
  constraint katalog_model_gorsel_model_fk foreign key (tenant_id, model_id) references public.katalog_model (tenant_id, id)
);
comment on table public.katalog_model_gorsel is 'Model galerisi. yol mutlak https medya adresidir ve medya.venthub.com.tr host''una sabittir (kullanıcı bilgisi, başka host, hostsuz adres, boşluk ve ( ) " '' < > \ reddedilir; çok kiracılı genişlemede host değişirse kısıt migration ile değişir). foto_turu: model = modelin kendi fotoğrafı, seri = seri fotoğrafı (model fotoğrafı gibi sunulmaz); varsayılanı yoktur. Aynı yol bir modelde bir kez bulunur (kaynaktaki tekrarlar pakette tekilleştirilir). ALT-245 M1.';
create index if not exists katalog_model_gorsel_model_idx on public.katalog_model_gorsel (tenant_id, model_id, sira);
alter table public.katalog_model_gorsel enable row level security;
revoke all on table public.katalog_model_gorsel from public, anon, authenticated;
grant select on table public.katalog_model_gorsel to anon, authenticated;
drop policy if exists katalog_model_gorsel_okuma_yayinda on public.katalog_model_gorsel;
create policy katalog_model_gorsel_okuma_yayinda on public.katalog_model_gorsel
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_model_gorsel_updated_at_tg on public.katalog_model_gorsel;
create trigger katalog_model_gorsel_updated_at_tg before update on public.katalog_model_gorsel
  for each row execute function public.set_updated_at();

-- ─── katalog_model_kademe ──────────────────────────────────────────────────
create table if not exists public.katalog_model_kademe (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  model_id uuid not null,
  kademe_no smallint not null,
  etiket_tr text,
  etiket_en text,
  guc_w numeric(10,2),
  akim_a numeric(8,3),
  devir_dk integer,
  debi_m3h numeric(12,2),
  basinc_pa numeric(12,2),
  ses_lp_dba numeric(5,1),
  egri_pq jsonb,
  egri_pw jsonb,
  ses_lw jsonb,
  ses_lp jsonb,
  basinc_turu text,
  kalite text,
  durum text not null default 'taslak',
  kaynak jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_model_kademe_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_model_kademe_tenant_id_uq unique (tenant_id, id),
  constraint katalog_model_kademe_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_model_kademe_kaynak_ck check ((jsonb_typeof(kaynak) = 'object' and kaynak <> '{}'::jsonb) or (jsonb_typeof(kaynak) = 'string' and btrim(kaynak #>> '{}') <> '')),
  constraint katalog_model_kademe_basinc_turu_ck check (basinc_turu in ('statik', 'toplam')),
  constraint katalog_model_kademe_kademe_no_ck check (kademe_no >= 1),
  constraint katalog_model_kademe_olcu_negatif_degil_ck check (coalesce(guc_w, 0) >= 0 and coalesce(akim_a, 0) >= 0 and coalesce(devir_dk, 0) >= 0 and coalesce(debi_m3h, 0) >= 0 and coalesce(basinc_pa, 0) >= 0 and coalesce(ses_lp_dba, 0) >= 0),
  constraint katalog_model_kademe_egri_dizi_ck check ((egri_pq is null or jsonb_typeof(egri_pq) = 'array') and (egri_pw is null or jsonb_typeof(egri_pw) = 'array')),
  constraint katalog_model_kademe_ses_nesne_ck check ((ses_lw is null or jsonb_typeof(ses_lw) = 'object') and (ses_lp is null or jsonb_typeof(ses_lp) = 'object')),
  constraint katalog_model_kademe_model_kademe_uq unique (tenant_id, model_id, kademe_no),
  constraint katalog_model_kademe_model_fk foreign key (tenant_id, model_id) references public.katalog_model (tenant_id, id)
);
comment on table public.katalog_model_kademe is 'Hız kademesi başına ses ve eğri verisi. kaynak (jsonb) zorunlu: tek metin, {tr,en} nesnesi ya da formülle üretilen eğri için {"tur":"turetilmis","yontem":...}; hangi eğrinin hangi biçimle gireceği kuralı Katalog ile M2 doğrulamasındadır. etiket_tr/etiket_en kademe adı (en düşük, orta, en yüksek). basinc_turu eğri bilgisidir (statik | toplam) ve boş olabilir. ses_lw ve ses_lp yalnız nesnedir ({emis, ufleme, govde}, kademe başına; dizi ve skaler reddedilir); egri_pq ve egri_pw dizidir. Eğri [x,y] x artan kuralı M2 doğrulamasındadır. ALT-245 M1.';
create index if not exists katalog_model_kademe_model_idx on public.katalog_model_kademe (tenant_id, model_id);
alter table public.katalog_model_kademe enable row level security;
revoke all on table public.katalog_model_kademe from public, anon, authenticated;
grant select on table public.katalog_model_kademe to anon, authenticated;
drop policy if exists katalog_model_kademe_okuma_yayinda on public.katalog_model_kademe;
create policy katalog_model_kademe_okuma_yayinda on public.katalog_model_kademe
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_model_kademe_updated_at_tg on public.katalog_model_kademe;
create trigger katalog_model_kademe_updated_at_tg before update on public.katalog_model_kademe
  for each row execute function public.set_updated_at();

-- ─── katalog_ozellik_grup ──────────────────────────────────────────────────
create table if not exists public.katalog_ozellik_grup (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  etiket_tr text not null,
  etiket_en text,
  sira integer not null default 0,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_ozellik_grup_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_ozellik_grup_tenant_id_uq unique (tenant_id, id),
  constraint katalog_ozellik_grup_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_ozellik_grup_kod_ck check (kod ~ '^[a-z0-9]+([-_][a-z0-9]+)*$'),
  constraint katalog_ozellik_grup_kod_uq unique (tenant_id, kod)
);
comment on table public.katalog_ozellik_grup is 'Özellik grup listesi (performans, elektrik, olcu ...). ALT-245 M1.';
alter table public.katalog_ozellik_grup enable row level security;
revoke all on table public.katalog_ozellik_grup from public, anon, authenticated;
grant select on table public.katalog_ozellik_grup to anon, authenticated;
drop policy if exists katalog_ozellik_grup_okuma_yayinda on public.katalog_ozellik_grup;
create policy katalog_ozellik_grup_okuma_yayinda on public.katalog_ozellik_grup
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_ozellik_grup_updated_at_tg on public.katalog_ozellik_grup;
create trigger katalog_ozellik_grup_updated_at_tg before update on public.katalog_ozellik_grup
  for each row execute function public.set_updated_at();

-- ─── katalog_ozellik ───────────────────────────────────────────────────────
create table if not exists public.katalog_ozellik (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  anahtar text not null,
  etiket_tr text not null,
  etiket_en text,
  grup text not null,
  birim text,
  sira integer not null default 0,
  bicim text,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_ozellik_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_ozellik_tenant_id_uq unique (tenant_id, id),
  constraint katalog_ozellik_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_ozellik_anahtar_ck check (anahtar ~ '^[a-z0-9]+([-_][a-z0-9]+)*$'),
  constraint katalog_ozellik_anahtar_uq unique (tenant_id, anahtar),
  constraint katalog_ozellik_grup_fk foreign key (tenant_id, grup) references public.katalog_ozellik_grup (tenant_id, kod)
);
comment on table public.katalog_ozellik is 'Özellik sözlüğü. Kullanımdaki anahtar silinmez (fiziksel silme yok). ALT-245 M1.';
create index if not exists katalog_ozellik_grup_idx on public.katalog_ozellik (tenant_id, grup);
alter table public.katalog_ozellik enable row level security;
revoke all on table public.katalog_ozellik from public, anon, authenticated;
grant select on table public.katalog_ozellik to anon, authenticated;
drop policy if exists katalog_ozellik_okuma_yayinda on public.katalog_ozellik;
create policy katalog_ozellik_okuma_yayinda on public.katalog_ozellik
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_ozellik_updated_at_tg on public.katalog_ozellik;
create trigger katalog_ozellik_updated_at_tg before update on public.katalog_ozellik
  for each row execute function public.set_updated_at();

-- ─── katalog_ozellik_deger ─────────────────────────────────────────────────
create table if not exists public.katalog_ozellik_deger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  ozellik_id uuid not null,
  kod text not null,
  etiket_tr text not null,
  etiket_en text,
  sira integer not null default 0,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_ozellik_deger_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_ozellik_deger_tenant_id_uq unique (tenant_id, id),
  constraint katalog_ozellik_deger_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_ozellik_deger_kod_ck check (kod ~ '^[a-z0-9]+([-_][a-z0-9]+)*$'),
  constraint katalog_ozellik_deger_ozellik_kod_uq unique (tenant_id, ozellik_id, kod),
  constraint katalog_ozellik_deger_ozellik_fk foreign key (tenant_id, ozellik_id) references public.katalog_ozellik (tenant_id, id)
);
comment on table public.katalog_ozellik_deger is 'Kapalı değerli özelliklerin değer sözlüğü (atış yönü, kablo tipi gibi). ALT-245 M1.';
create index if not exists katalog_ozellik_deger_ozellik_idx on public.katalog_ozellik_deger (tenant_id, ozellik_id, sira);
alter table public.katalog_ozellik_deger enable row level security;
revoke all on table public.katalog_ozellik_deger from public, anon, authenticated;
grant select on table public.katalog_ozellik_deger to anon, authenticated;
drop policy if exists katalog_ozellik_deger_okuma_yayinda on public.katalog_ozellik_deger;
create policy katalog_ozellik_deger_okuma_yayinda on public.katalog_ozellik_deger
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_ozellik_deger_updated_at_tg on public.katalog_ozellik_deger;
create trigger katalog_ozellik_deger_updated_at_tg before update on public.katalog_ozellik_deger
  for each row execute function public.set_updated_at();

-- ─── uygulama_kumesi ───────────────────────────────────────────────────────
create table if not exists public.uygulama_kumesi (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  anahtar text,
  onay text,
  notu text,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uygulama_kumesi_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint uygulama_kumesi_tenant_id_uq unique (tenant_id, id),
  constraint uygulama_kumesi_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint uygulama_kumesi_kod_ck check (kod ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint uygulama_kumesi_kod_uq unique (tenant_id, kod)
);
comment on table public.uygulama_kumesi is 'Ana sayfada tek blok olarak gösterilen uygulama alanı kümesi (uygulama-alani.json kumeler). ALT-245 M1.';
alter table public.uygulama_kumesi enable row level security;
revoke all on table public.uygulama_kumesi from public, anon, authenticated;
grant select on table public.uygulama_kumesi to anon, authenticated;
drop policy if exists uygulama_kumesi_okuma_yayinda on public.uygulama_kumesi;
create policy uygulama_kumesi_okuma_yayinda on public.uygulama_kumesi
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists uygulama_kumesi_updated_at_tg on public.uygulama_kumesi;
create trigger uygulama_kumesi_updated_at_tg before update on public.uygulama_kumesi
  for each row execute function public.set_updated_at();

-- ─── uygulama_alani ────────────────────────────────────────────────────────
create table if not exists public.uygulama_alani (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kume_id uuid,
  kod text not null,
  sira integer not null default 0,
  ad_tr text not null,
  ad_en text,
  adres_tr text,
  adres_en text,
  onay text,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uygulama_alani_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint uygulama_alani_tenant_id_uq unique (tenant_id, id),
  constraint uygulama_alani_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint uygulama_alani_kod_ck check (kod ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint uygulama_alani_adres_tr_ck check (adres_tr is null or adres_tr ~ '^/tr/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$'),
  constraint uygulama_alani_adres_en_ck check (adres_en is null or adres_en ~ '^/en/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$'),
  constraint uygulama_alani_kod_uq unique (tenant_id, kod),
  constraint uygulama_alani_kume_fk foreign key (tenant_id, kume_id) references public.uygulama_kumesi (tenant_id, id)
);
comment on table public.uygulama_alani is 'Uygulama alanı (uygulama-alani.json alanlar). Küme bağı isteğe bağlı. adres_tr/adres_en site içi yoldur: /tr/ ya da /en/ ile başlar, küçük harf-rakam-tire parçalı ( //host, mutlak adres ve sondaki / reddedilir). ALT-245 M1.';
create index if not exists uygulama_alani_kume_idx on public.uygulama_alani (tenant_id, kume_id);
alter table public.uygulama_alani enable row level security;
revoke all on table public.uygulama_alani from public, anon, authenticated;
grant select on table public.uygulama_alani to anon, authenticated;
drop policy if exists uygulama_alani_okuma_yayinda on public.uygulama_alani;
create policy uygulama_alani_okuma_yayinda on public.uygulama_alani
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists uygulama_alani_updated_at_tg on public.uygulama_alani;
create trigger uygulama_alani_updated_at_tg before update on public.uygulama_alani
  for each row execute function public.set_updated_at();

-- ─── uygulama_bolumu ───────────────────────────────────────────────────────
create table if not exists public.uygulama_bolumu (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  alan_id uuid not null,
  kod text not null,
  sira integer not null default 0,
  ad_tr text not null,
  ad_en text,
  kural_etiket text,
  kural_tur text[] not null default '{}',
  ana_sayfa boolean not null default false,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uygulama_bolumu_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint uygulama_bolumu_tenant_id_uq unique (tenant_id, id),
  constraint uygulama_bolumu_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint uygulama_bolumu_kod_ck check (kod ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint uygulama_bolumu_alan_kod_uq unique (tenant_id, alan_id, kod),
  constraint uygulama_bolumu_alan_fk foreign key (tenant_id, alan_id) references public.uygulama_alani (tenant_id, id)
);
comment on table public.uygulama_bolumu is 'Uygulama alanının bölümü. kural_etiket ve kural_tur bölümün hangi kategorileri kapsadığını söyler. ALT-245 M1.';
create index if not exists uygulama_bolumu_alan_idx on public.uygulama_bolumu (tenant_id, alan_id, sira);
alter table public.uygulama_bolumu enable row level security;
revoke all on table public.uygulama_bolumu from public, anon, authenticated;
grant select on table public.uygulama_bolumu to anon, authenticated;
drop policy if exists uygulama_bolumu_okuma_yayinda on public.uygulama_bolumu;
create policy uygulama_bolumu_okuma_yayinda on public.uygulama_bolumu
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists uygulama_bolumu_updated_at_tg on public.uygulama_bolumu;
create trigger uygulama_bolumu_updated_at_tg before update on public.uygulama_bolumu
  for each row execute function public.set_updated_at();

-- ─── uygulama_bolum_kalemi ─────────────────────────────────────────────────
create table if not exists public.uygulama_bolum_kalemi (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  bolum_id uuid not null,
  aile_id uuid not null,
  sira integer not null default 0,
  haric boolean not null default false,
  kosul_tr text,
  kosul_en text,
  kosul_kaynak text,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uygulama_bolum_kalemi_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint uygulama_bolum_kalemi_tenant_id_uq unique (tenant_id, id),
  constraint uygulama_bolum_kalemi_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint uygulama_bolum_kalemi_bolum_aile_uq unique (tenant_id, bolum_id, aile_id),
  constraint uygulama_bolum_kalemi_bolum_fk foreign key (tenant_id, bolum_id) references public.uygulama_bolumu (tenant_id, id),
  constraint uygulama_bolum_kalemi_aile_fk foreign key (tenant_id, aile_id) references public.katalog_aile (tenant_id, id)
);
comment on table public.uygulama_bolum_kalemi is 'Bölümün seri kalemi. Kalemin ailesi bölümün kategorisinde olmalı kuralı M2 doğrulamasındadır (çapraz satır). ALT-245 M1.';
create index if not exists uygulama_bolum_kalemi_bolum_idx on public.uygulama_bolum_kalemi (tenant_id, bolum_id, sira);
create index if not exists uygulama_bolum_kalemi_aile_idx on public.uygulama_bolum_kalemi (tenant_id, aile_id);
alter table public.uygulama_bolum_kalemi enable row level security;
revoke all on table public.uygulama_bolum_kalemi from public, anon, authenticated;
grant select on table public.uygulama_bolum_kalemi to anon, authenticated;
drop policy if exists uygulama_bolum_kalemi_okuma_yayinda on public.uygulama_bolum_kalemi;
create policy uygulama_bolum_kalemi_okuma_yayinda on public.uygulama_bolum_kalemi
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists uygulama_bolum_kalemi_updated_at_tg on public.uygulama_bolum_kalemi;
create trigger uygulama_bolum_kalemi_updated_at_tg before update on public.uygulama_bolum_kalemi
  for each row execute function public.set_updated_at();

-- ─── katalog_aile_uygulama ─────────────────────────────────────────────────
create table if not exists public.katalog_aile_uygulama (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  aile_id uuid not null,
  alan_id uuid not null,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_aile_uygulama_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_aile_uygulama_tenant_id_uq unique (tenant_id, id),
  constraint katalog_aile_uygulama_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_aile_uygulama_aile_alan_uq unique (tenant_id, aile_id, alan_id),
  constraint katalog_aile_uygulama_aile_fk foreign key (tenant_id, aile_id) references public.katalog_aile (tenant_id, id),
  constraint katalog_aile_uygulama_alan_fk foreign key (tenant_id, alan_id) references public.uygulama_alani (tenant_id, id)
);
comment on table public.katalog_aile_uygulama is 'Seri ile uygulama alanı etiketi eşlemesi (seri-uygulama-etiket.json). ALT-245 M1.';
create index if not exists katalog_aile_uygulama_alan_idx on public.katalog_aile_uygulama (tenant_id, alan_id);
alter table public.katalog_aile_uygulama enable row level security;
revoke all on table public.katalog_aile_uygulama from public, anon, authenticated;
grant select on table public.katalog_aile_uygulama to anon, authenticated;
drop policy if exists katalog_aile_uygulama_okuma_yayinda on public.katalog_aile_uygulama;
create policy katalog_aile_uygulama_okuma_yayinda on public.katalog_aile_uygulama
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists katalog_aile_uygulama_updated_at_tg on public.katalog_aile_uygulama;
create trigger katalog_aile_uygulama_updated_at_tg before update on public.katalog_aile_uygulama
  for each row execute function public.set_updated_at();

-- ─── uygulama_mahal ────────────────────────────────────────────────────────
create table if not exists public.uygulama_mahal (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  tip text not null,
  ad_tr text not null,
  ad_en text,
  mekanlar text[] not null default '{}',
  baslik_tr text,
  baslik_en text,
  alt_tr text,
  alt_en text,
  adres_tr text,
  adres_en text,
  hikaye_gorsel text,
  hikaye_ust_tr text,
  hikaye_ust_en text,
  hikaye_baslik_tr text,
  hikaye_baslik_en text,
  hikaye_metin_tr text,
  hikaye_metin_en text,
  hikaye_tam boolean not null default false,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uygulama_mahal_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint uygulama_mahal_tenant_id_uq unique (tenant_id, id),
  constraint uygulama_mahal_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint uygulama_mahal_kod_ck check (kod ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint uygulama_mahal_adres_tr_ck check (adres_tr is null or adres_tr ~ '^/tr/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$'),
  constraint uygulama_mahal_adres_en_ck check (adres_en is null or adres_en ~ '^/en/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$'),
  constraint uygulama_mahal_hikaye_baslik_metin_ck check ((hikaye_baslik_tr is null) = (hikaye_metin_tr is null)),
  constraint uygulama_mahal_kod_uq unique (tenant_id, kod)
);
comment on table public.uygulama_mahal is 'Mahal (bina ve mekan) sayfası içeriği (uygulama-alani.json mahaller). hikaye_*: mahal kapak hikayesi (kaynak hikaye nesnesi: gorsel, ust, baslik, metin, tam); hikaye başlığı ve metni birlikte dolu ya da birlikte boştur. adres_tr/adres_en site içi yoldur (/tr/ ya da /en/ ile başlar, küçük harf-rakam-tire parçalı). hikaye_gorsel kısıtsızdır: kaynaktaki 3 değer prototip göreli yoludur, paket medya adresine çevirince kısıt eklenir. ALT-245 M1.';
alter table public.uygulama_mahal enable row level security;
revoke all on table public.uygulama_mahal from public, anon, authenticated;
grant select on table public.uygulama_mahal to anon, authenticated;
drop policy if exists uygulama_mahal_okuma_yayinda on public.uygulama_mahal;
create policy uygulama_mahal_okuma_yayinda on public.uygulama_mahal
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists uygulama_mahal_updated_at_tg on public.uygulama_mahal;
create trigger uygulama_mahal_updated_at_tg before update on public.uygulama_mahal
  for each row execute function public.set_updated_at();

-- ─── uygulama_mahal_parca ──────────────────────────────────────────────────
create table if not exists public.uygulama_mahal_parca (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  mahal_id uuid not null,
  bolum_id uuid not null,
  sira integer not null default 0,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uygulama_mahal_parca_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint uygulama_mahal_parca_tenant_id_uq unique (tenant_id, id),
  constraint uygulama_mahal_parca_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint uygulama_mahal_parca_mahal_bolum_uq unique (tenant_id, mahal_id, bolum_id),
  constraint uygulama_mahal_parca_mahal_fk foreign key (tenant_id, mahal_id) references public.uygulama_mahal (tenant_id, id),
  constraint uygulama_mahal_parca_bolum_fk foreign key (tenant_id, bolum_id) references public.uygulama_bolumu (tenant_id, id)
);
comment on table public.uygulama_mahal_parca is 'Mahalin parçaları: mahal ile uygulama bölümü eşlemesi. ALT-245 M1.';
create index if not exists uygulama_mahal_parca_mahal_idx on public.uygulama_mahal_parca (tenant_id, mahal_id, sira);
create index if not exists uygulama_mahal_parca_bolum_idx on public.uygulama_mahal_parca (tenant_id, bolum_id);
alter table public.uygulama_mahal_parca enable row level security;
revoke all on table public.uygulama_mahal_parca from public, anon, authenticated;
grant select on table public.uygulama_mahal_parca to anon, authenticated;
drop policy if exists uygulama_mahal_parca_okuma_yayinda on public.uygulama_mahal_parca;
create policy uygulama_mahal_parca_okuma_yayinda on public.uygulama_mahal_parca
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists uygulama_mahal_parca_updated_at_tg on public.uygulama_mahal_parca;
create trigger uygulama_mahal_parca_updated_at_tg before update on public.uygulama_mahal_parca
  for each row execute function public.set_updated_at();

-- ─── icerik_yazi ───────────────────────────────────────────────────────────
create table if not exists public.icerik_yazi (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  tur text not null,
  raf text,
  slug_tr text not null,
  slug_en text,
  baslik_tr text not null,
  baslik_en text,
  ozet_tr text,
  ozet_en text,
  govde jsonb,
  sss jsonb,
  vurgu jsonb,
  kaynaklar text[] not null default '{}',
  yayin_tarihi date,
  okuma_dk smallint,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint icerik_yazi_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint icerik_yazi_tenant_id_uq unique (tenant_id, id),
  constraint icerik_yazi_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint icerik_yazi_kod_ck check (kod ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint icerik_yazi_slug_tr_ck check (slug_tr ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint icerik_yazi_slug_en_ck check (slug_en is null or slug_en ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint icerik_yazi_jsonb_dizi_ck check ((govde is null or jsonb_typeof(govde) = 'array') and (sss is null or jsonb_typeof(sss) = 'array') and (vurgu is null or jsonb_typeof(vurgu) = 'array')),
  constraint icerik_yazi_okuma_dk_ck check (okuma_dk is null or okuma_dk > 0),
  constraint icerik_yazi_kod_uq unique (tenant_id, kod),
  constraint icerik_yazi_slug_tr_uq unique (tenant_id, slug_tr),
  constraint icerik_yazi_slug_en_uq unique (tenant_id, slug_en)
);
comment on table public.icerik_yazi is 'Rehber ve blog yazısı. govde, sss ve vurgu jsonb dizidir. ALT-245 M1.';
alter table public.icerik_yazi enable row level security;
revoke all on table public.icerik_yazi from public, anon, authenticated;
grant select on table public.icerik_yazi to anon, authenticated;
drop policy if exists icerik_yazi_okuma_yayinda on public.icerik_yazi;
create policy icerik_yazi_okuma_yayinda on public.icerik_yazi
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists icerik_yazi_updated_at_tg on public.icerik_yazi;
create trigger icerik_yazi_updated_at_tg before update on public.icerik_yazi
  for each row execute function public.set_updated_at();

-- ─── icerik_yazi_aile ──────────────────────────────────────────────────────
create table if not exists public.icerik_yazi_aile (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  yazi_id uuid not null,
  aile_id uuid not null,
  sira integer not null default 0,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint icerik_yazi_aile_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint icerik_yazi_aile_tenant_id_uq unique (tenant_id, id),
  constraint icerik_yazi_aile_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint icerik_yazi_aile_yazi_aile_uq unique (tenant_id, yazi_id, aile_id),
  constraint icerik_yazi_aile_yazi_fk foreign key (tenant_id, yazi_id) references public.icerik_yazi (tenant_id, id),
  constraint icerik_yazi_aile_aile_fk foreign key (tenant_id, aile_id) references public.katalog_aile (tenant_id, id)
);
comment on table public.icerik_yazi_aile is 'Yazı ile seri (aile) bağlantısı. ALT-245 M1.';
create index if not exists icerik_yazi_aile_aile_idx on public.icerik_yazi_aile (tenant_id, aile_id);
create index if not exists icerik_yazi_aile_yazi_idx on public.icerik_yazi_aile (tenant_id, yazi_id, sira);
alter table public.icerik_yazi_aile enable row level security;
revoke all on table public.icerik_yazi_aile from public, anon, authenticated;
grant select on table public.icerik_yazi_aile to anon, authenticated;
drop policy if exists icerik_yazi_aile_okuma_yayinda on public.icerik_yazi_aile;
create policy icerik_yazi_aile_okuma_yayinda on public.icerik_yazi_aile
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists icerik_yazi_aile_updated_at_tg on public.icerik_yazi_aile;
create trigger icerik_yazi_aile_updated_at_tg before update on public.icerik_yazi_aile
  for each row execute function public.set_updated_at();

-- ─── icerik_yasal ──────────────────────────────────────────────────────────
create table if not exists public.icerik_yasal (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  baslik_tr text not null,
  baslik_en text,
  govde_tr text,
  govde_en text,
  surum text not null,
  yururluk date,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint icerik_yasal_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint icerik_yasal_tenant_id_uq unique (tenant_id, id),
  constraint icerik_yasal_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint icerik_yasal_kod_ck check (kod ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint icerik_yasal_surum_ck check (coalesce(btrim(surum), '') <> ''),
  constraint icerik_yasal_kod_surum_uq unique (tenant_id, kod, surum)
);
comment on table public.icerik_yasal is 'Yasal metinler (9 anahtar), sürümlü. Onay kaydı sürüme bağlıdır. ALT-245 M1.';
alter table public.icerik_yasal enable row level security;
revoke all on table public.icerik_yasal from public, anon, authenticated;
grant select on table public.icerik_yasal to anon, authenticated;
drop policy if exists icerik_yasal_okuma_yayinda on public.icerik_yasal;
create policy icerik_yasal_okuma_yayinda on public.icerik_yasal
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists icerik_yasal_updated_at_tg on public.icerik_yasal;
create trigger icerik_yasal_updated_at_tg before update on public.icerik_yasal
  for each row execute function public.set_updated_at();

-- ─── vitrin_ayari ──────────────────────────────────────────────────────────
create table if not exists public.vitrin_ayari (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  garanti_yil smallint,
  stok_gosterimi text not null default 'gizle',
  sirket jsonb not null default '{}',
  yasal_deger jsonb not null default '{}',
  satis_kipi text,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vitrin_ayari_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint vitrin_ayari_tenant_id_uq unique (tenant_id, id),
  constraint vitrin_ayari_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint vitrin_ayari_garanti_yil_ck check (garanti_yil is null or garanti_yil between 0 and 10),
  constraint vitrin_ayari_stok_gosterimi_ck check (stok_gosterimi in ('sor', 'goster', 'gizle')),
  constraint vitrin_ayari_jsonb_nesne_ck check (jsonb_typeof(sirket) = 'object' and jsonb_typeof(yasal_deger) = 'object'),
  constraint vitrin_ayari_tenant_tek_uq unique (tenant_id)
);
comment on table public.vitrin_ayari is 'Kiracı başına tek satır vitrin ayarı. satis_kipi yalnız yer tutucudur, varsayılansız ve kısıtsızdır; tek kaynak satis-kipi-gecis-standard ayarıdır, bu kolon ikinci kaynak değildir: hiçbir yazıcı kümesine girmez, hiçbir okuma yolu ona bakmaz. ALT-245 M1.';
alter table public.vitrin_ayari enable row level security;
revoke all on table public.vitrin_ayari from public, anon, authenticated;
grant select on table public.vitrin_ayari to anon, authenticated;
drop policy if exists vitrin_ayari_okuma_yayinda on public.vitrin_ayari;
create policy vitrin_ayari_okuma_yayinda on public.vitrin_ayari
  for select to anon, authenticated
  using (tenant_id = (select public.jwt_tenant_id()) and durum = 'yayinda');
drop trigger if exists vitrin_ayari_updated_at_tg on public.vitrin_ayari;
create trigger vitrin_ayari_updated_at_tg before update on public.vitrin_ayari
  for each row execute function public.set_updated_at();

-- ─── katalog_model_stok ────────────────────────────────────────────────────
create table if not exists public.katalog_model_stok (
  model_id uuid primary key,
  tenant_id uuid not null,
  stok_adedi integer not null default 0,
  dusuk_stok_esigi integer,
  depo_yeri text,
  barkod text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_model_stok_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_model_stok_model_fk foreign key (tenant_id, model_id) references public.katalog_model (tenant_id, id),
  constraint katalog_model_stok_stok_adedi_ck check (stok_adedi >= 0),
  constraint katalog_model_stok_esik_ck check (dusuk_stok_esigi is null or dusuk_stok_esigi >= 0)
);
comment on table public.katalog_model_stok is 'Yalnız yönetici. Vitrin yalnız RPC üzerinden stokta bool görür (M2). ALT-245 M1.';
create index if not exists katalog_model_stok_tenant_idx on public.katalog_model_stok (tenant_id);
alter table public.katalog_model_stok enable row level security;
revoke all on table public.katalog_model_stok from public, anon, authenticated;
drop trigger if exists katalog_model_stok_updated_at_tg on public.katalog_model_stok;
create trigger katalog_model_stok_updated_at_tg before update on public.katalog_model_stok
  for each row execute function public.set_updated_at();

-- ─── katalog_fiyat_listesi ─────────────────────────────────────────────────
create table if not exists public.katalog_fiyat_listesi (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  segment text,
  para_birimi text not null,
  gecerli_bas timestamptz,
  gecerli_bit timestamptz,
  aktif boolean not null default true,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_fiyat_listesi_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_fiyat_listesi_tenant_id_uq unique (tenant_id, id),
  constraint katalog_fiyat_listesi_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_fiyat_listesi_kod_ck check (kod in ('standart', 'bayi', 'kurumsal')),
  constraint katalog_fiyat_listesi_para_birimi_ck check (para_birimi ~ '^[A-Z]{3}$'),
  constraint katalog_fiyat_listesi_gecerlilik_ck check (gecerli_bit is null or gecerli_bas is null or gecerli_bit > gecerli_bas),
  constraint katalog_fiyat_listesi_kod_segment_para_uq unique nulls not distinct (tenant_id, kod, segment, para_birimi),
  constraint katalog_fiyat_listesi_id_para_uq unique (tenant_id, id, para_birimi)
);
comment on table public.katalog_fiyat_listesi is 'Fiyat listeleri (standart, bayi, kurumsal). Anon ve authenticated için GRANT ve SELECT politikası YOKTUR. ALT-245 M1.';
alter table public.katalog_fiyat_listesi enable row level security;
revoke all on table public.katalog_fiyat_listesi from public, anon, authenticated;
drop trigger if exists katalog_fiyat_listesi_updated_at_tg on public.katalog_fiyat_listesi;
create trigger katalog_fiyat_listesi_updated_at_tg before update on public.katalog_fiyat_listesi
  for each row execute function public.set_updated_at();

-- ─── katalog_model_fiyat ───────────────────────────────────────────────────
create table if not exists public.katalog_model_fiyat (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  model_id uuid not null,
  liste_id uuid not null,
  para_birimi text not null,
  net numeric(14,4) not null,
  kdv_orani numeric(5,2) not null,
  brut numeric(14,4) generated always as (net * (1 + kdv_orani / 100)) stored,
  gecerli_bas timestamptz not null,
  gecerli_bit timestamptz,
  turetilmis boolean not null default false,
  durum text not null default 'taslak',
  kaynak text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint katalog_model_fiyat_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint katalog_model_fiyat_tenant_id_uq unique (tenant_id, id),
  constraint katalog_model_fiyat_durum_ck check (durum in ('taslak', 'yayinda', 'arsiv')),
  constraint katalog_model_fiyat_net_pozitif_ck check (net > 0),
  constraint katalog_model_fiyat_kdv_orani_ck check (kdv_orani between 0 and 100),
  constraint katalog_model_fiyat_para_birimi_ck check (para_birimi ~ '^[A-Z]{3}$'),
  constraint katalog_model_fiyat_gecerlilik_ck check (gecerli_bit is null or gecerli_bit > gecerli_bas),
  constraint katalog_model_fiyat_model_liste_para_bas_uq unique (tenant_id, model_id, liste_id, para_birimi, gecerli_bas),
  constraint katalog_model_fiyat_model_fk foreign key (tenant_id, model_id) references public.katalog_model (tenant_id, id),
  constraint katalog_model_fiyat_liste_fk foreign key (tenant_id, liste_id, para_birimi) references public.katalog_fiyat_listesi (tenant_id, id, para_birimi)
);
comment on table public.katalog_model_fiyat is 'Model fiyatı. net kaynaktır, brut türetilir. Anon ve authenticated için GRANT ve SELECT politikası YOKTUR; görünür fiyatın tek yolu vitrin_fiyat (M2). ALT-245 M1.';
create index if not exists katalog_model_fiyat_model_idx on public.katalog_model_fiyat (tenant_id, model_id);
create index if not exists katalog_model_fiyat_liste_idx on public.katalog_model_fiyat (tenant_id, liste_id);
alter table public.katalog_model_fiyat enable row level security;
revoke all on table public.katalog_model_fiyat from public, anon, authenticated;
drop trigger if exists katalog_model_fiyat_updated_at_tg on public.katalog_model_fiyat;
create trigger katalog_model_fiyat_updated_at_tg before update on public.katalog_model_fiyat
  for each row execute function public.set_updated_at();

COMMIT;
