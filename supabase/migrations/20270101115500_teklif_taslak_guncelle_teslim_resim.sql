-- STS-175 (Dosya 1a) · ELLE TEKLİF TASLAĞI: teslim tarihi, resimleri gizle, bölüm etiketi (group_label) yazımı ve MEVCUT taslağı güncelleyen işlev.
--
-- ⚠ MIGRATION İÇERİR: birleşince supabase-migrate.yml canlıya OTOMATİK uygular (kural 13); yalnız Recep onayıyla birleştirilir. security-reviewer okuması zorunlu.
-- KAYNAK/CETVEL: docs/standards/quote-standard.md (§3.2, §2.5), migration-safety-standard.md (INV-MIGRATION-3), rls-yetki-karari-standard.md, db-grant-hygiene-standard.md, denetim-izi-standard.md.
--   PLAN: STS-172/173 veritabanı planı, sürüm 2 (§3 madde 2-4 ve 1a-ek, §7 ikinci tur çürütme: çelişirse §7 kazanır). Tabanı: 20261231122000_teklif_cari_baglama.sql (quote_manual_taslak_olustur'un son tanımı).
--
-- NE DEĞİŞİR (tek cümle): teklif başlığına ve kalemine teslim tarihi, başlığa resimleri-gizle bayrağı eklenir; elle taslak açan işlevin YENİ bir aşırı yüklemesi bunları (ve kalemde bölüm etiketini) yazar; mevcut taslağı
--   güncelleyen yeni bir işlev eklenir; ikisi ortak iç doğrulayıcıları paylaşır. Site kodu bu PR'da DEĞİŞMEZ.
--
-- 1) KOLONLAR (hepsi NULL olabilir, varsayılansız: tablo yeniden yazılmaz, eski satırlar NULL okunur; istemciye yazma grant'ı VERİLMEZ, yalnız aşağıdaki DEFINER işlevler yazar):
--      venthub_quotes.teslim_tarihi      date     belge düzeyi teslim tarihi
--      venthub_quotes.resimleri_gizle    boolean  belge düzeyi; NULL = FİRMA VARSAYILANI (firma_ayar alan='teklif', deger jsonb içinde: o alanın biçim kısıtı yok (ELSE true), yeni tablo ve
--                                                 bu dosyada firma_ayar değişikliği GEREKMEZ; okuyan kod (yayım/PDF/portal) site tarafındadır: ÖLÇÜLMEDİ)
--      venthub_quote_items.teslim_tarihi date     satır düzeyi teslim tarihi
--    Kısıt: teslim_tarihi NULL ya da >= 2000-01-01 (iki tabloda), NOT VALID eklenir, VALIDATE AYRI İŞLEMDE (dosya sonu): ADD COLUMN ve ADD CONSTRAINT kilidi ilk işlemde biter, tarama kilit tutmadan (SHARE UPDATE EXCLUSIVE) koşar.
--    group_label kolonu ZATEN vardır (20260826233000); bu dosya yalnız YAZIM yolunu açar (en çok 100 karakter, denetim karakteri yok; boş = NULL).
--
-- 2) İŞLEVLER
--    a) quote_manual_taslak_olustur(p_baslik jsonb, p_kalemler jsonb, p_istek_kimligi uuid)  YENİ AŞIRI YÜKLEME (GENİŞLET-DARALT: ESKİ İKİ PARAMETRELİ İMZA BU DOSYADA DÜŞMEZ, gövdesi DEĞİŞMEZ; sonraki dosyada düşer).
--       ⚠ SAPMA (ölçüldü 2027-01-01, PG 17.4): üçüncü parametre `default null` OLSAYDI, iki parametreli her çağrı (mevcut site kodu, PostgREST adlandırılmış bağımsız değişkenleri dahil) "function is not unique"
--       hatası verirdi, yani genişlet-daralt ilk saniyede kırılırdı. Bu yüzden üçüncü parametrenin varsayılanı YOKTUR: iki anahtarlı çağrı eski imzaya, üç anahtarlı çağrı (p_istek_kimligi null olabilir) yeni imzaya gider.
--       p_istek_kimligi bu dosyada YER TUTUCUDUR: hiçbir şey yapmaz (istek kimliği tablosu, saklama süresi, hız sınırı STS-173 / Dosya 2'nin işidir). Kimlik opsiyonel olduğu için korumanın atlatılabilmesi BİLİNÇLİ karardır.
--       Davranış: eski imzayla BİREBİR (aynı doğrulamalar, aynı hata kodları ve iletileri, aynı denetim satırı) + p_baslik'te teslim_tarihi ve resimleri_gizle, kalemde teslim_tarihi ve group_label.
--    b) quote_manual_taslak_guncelle(p_teklif uuid, p_baslik jsonb, p_kalemler jsonb, p_beklenen_surum timestamptz, p_istek_kimligi uuid default null) RETURNS jsonb {teklif_id, surum}  YENİ. Kapı: erp_yetki_alan_k('teklif','degistir') ('ekle' DEĞİL: yalnız ekle yetkili rol güncelleyemez);
--       kiracı canlı profilden; başlık satırı SELECT ... FOR UPDATE (erken ret ve 55000 hata kodu; yayım sonrası toplam sapmasını başlık UPDATE'inin status='draft' koşulu önler); yalnız source=manual ve status=draft; yönetici (profil admin/super_admin) ya da teklifin SORUMLUSU güncelleyebilir
--       (quote_sorumlu_ata ile aynı kural); var olmayan ve başka kiracının teklifi AYNI hatayı verir (P0002).
--       DEĞİŞEBİLİR BAŞLIK ALANLARI (açık liste; başka anahtar 22023):
--         her teklifte: currency, teslim_tarihi, resimleri_gizle
--         cari yolundaki teklifte (cari_id dolu): yetkili_id, proje_id, yer_id, teklif_turu, gecerlilik_gun (+ cari_id yalnız AYNI değerle kabul edilir)
--         cari yolunda olmayan (eski yol) teklifte: contact_name, contact_email, contact_phone
--       DEĞİŞMEYENLER: cari_id (cari değiştirilemez), sorumlu (sorumlu_id BU İŞLEVDE YOK: quote_sorumlu_ata yolu, yönetici ya da mevcut sorumlu), status/numara/toplam/kaynak. Cari yolunda contact_* sunucuda yetkiliden/cariden
--       doldurulur; istemci contact_* gönderirse 22023 (oluştururken YOK SAYILIR, güncellerken açıkça reddedilir). Bir alanın JSON null gönderilmesi onu temizler (yetkili_id null = carinin birincil yetkilisi çözülür); İSTİSNA: currency ve gecerlilik_gun için null = "değişmez" (dokunma).
--       KOŞULLU ÇÖZÜMLEME: cari yolunda yetkili_id/iletişim ve cari (pasif mi) YALNIZ istemci cari_id ya da yetkili_id gönderdiyse yeniden çözülür; eski yolda contact_* yalnız contact_* gönderildiyse doğrulanır. Yalnız
--       teslim_tarihi/resimleri_gizle/currency/kalemler gelirse başlığın kalanı dokunulmadan kalır (silinmiş yetkili, değişen yetkili e-postası ya da pasif cari bu düzeltmeyi bozmaz).
--       DEĞİŞİKLİK YOKSA (başlık ve kalem mevcutla aynı) hiçbir şey yazılmaz: updated_at ilerlemez, denetim satırı düşmez.
--       KALEMLER: p_kalemler null = kalemler değişmez; dizi = TAM liste (1..50), sıraya göre YERİNDE güncellenir (aynı sıradaki satırın kimliği korunur; fazla satır silinir, eksik satır eklenir: sil-yeniden-ekle DEĞİL);
--       ürün değişen satırda selection_context ve kalem valid_until, değişen fiyat/adetli satırda line_total sıfırlanır. Başlık para birimi değişirse kalemlerin para birimi aynı işlemde eşitlenir.
--       SÜRÜM (p_beklenen_surum, ZORUNLU, varsayılansız): istemcinin okuduğu venthub_quotes.updated_at; for update'ten SONRA, kilit altında karşılaştırılır; uyuşmazsa hiçbir şey yazılmaz (PT409).
--       Dönüş jsonb {teklif_id, surum}: surum başarılı yazımdan sonraki updated_at (istemci sonraki kayıtta kullanır); değişiklik-yok erken dönüşünde mevcut sürüm (değişmez). Sürüm kontrolü erken dönüşten ÖNCE yapılır.
--
-- KURAL TABLOSU (quote_manual_taslak_guncelle; hatalı girdide hiçbir iz kalmaz):
--   kural                                                              ihlalde
--   cari değişmez (cari_id başka değerle gönderilemez)                   22023
--   group_label en çok 100 karakter, denetim karakteri yok               22023 (kalem doğrulayıcı)
--   kalem listesi 1..50 satır                                            22023 (kalem doğrulayıcı)
--   iskonto yalnız 0 (STS-172 indirim dilimine kadar): gelen kalemde 0 olmayan    PT422 iskonto_henuz_yok
--   iskonto yalnız 0: taslakta iskontolu kalem var + kalem listesi gönderildi       PT422 iskonto_mevcut_kalem   (kalem göndermeyen güncelleme GEÇER)
--   iskonto aralık dışı / sayı değil                                     22023 (kalem doğrulayıcı)
--
-- HATA KODLARI (quote_manual_taslak_guncelle):
--   kod    anlam                                                        ileti anahtarı / not
--   42501  yetkisiz (kapı, sahiplik)                                     'yetkisiz...'
--   22023  geçersiz girdi (tip, alan, aralık, sürüm NULL, cari_id değişti, elle açılmamış teklif)
--   P0002  teklif yok ya da başka kiracının                              'teklif bulunamadi'
--   55000  taslak değil (yayımlanmış)                                    'yalniz taslak guncellenir'
--   PT409  sürüm uyuşmadı (teklif bu arada değişti; HTTP 409)            'teklif_degisti'
--   PT422  iskonto henüz yok / iskontolu kalem var (HTTP 422)            'iskonto_henuz_yok' | 'iskonto_mevcut_kalem'
--   P0001  beklenmeyen: başlık satırı yazılamadı (olmamalı)
--   55000  (kalem tetiği) 'teklif_kilitli': kalem yazımı sırasında başlık yayımlandı/kilitlendi (yayım yarışı); işlem geri alınır, hiçbir şey yazılmaz (doğrudan kalem yazan yollar alır)
--   40P01  deadlock_detected (HTTP 500): aynı teklifin kalemi aynı anda başka yoldan yazılıyordu; bu çağrıdan hiçbir şey yazılmadı.
--   NOT: doğrudan kalem yazan istemci (kolon grant'lı UPDATE/INSERT) 55000 'teklif_kilitli' için HTTP 500 görebilir (PostgREST'in 55000 eşlemesi ÖLÇÜLMEDİ); ekran 55000'i de tanımalı.
--
-- İSTEMCİ SÖZLEŞMESİ (sürüm): sürüm METİN olarak okunur ve AYNEN geri yollanır (PostgREST'in ISO metni ya da dönen jsonb 'surum'). JS Date'e ÇEVİRME: updated_at mikrosaniyelidir,
--   Date milisaniyede keser ve sahte PT409 üretir. Ekran PT409 alınca "teklif bu arada değişti, yenileyin" der, teklifi yeniden okuyup yeni sürümle dener.
--   40P01 (deadlock_detected, HTTP 500): aynı teklifin kalemi aynı anda başka yoldan yazılıyordu; bu çağrıdan hiçbir şey yazılmadı. İstemci HTTP koduna değil code alanına bakar,
--   aynı sürümle en çok bir kez yeniden dener; ikinci deneme PT409 verirse 'teklif bu arada değişti, yenileyin' der.
--   SINIR (bilinçli): doğrudan kalem yazan yollar (kolon grant'lı UPDATE/INSERT) önce kalem satırını, sonra tetikte başlığı kilitler; quote_manual_taslak_guncelle önce başlığı, sonra kalemi kilitler.
--   Ters sıra aynı teklifte deadlock üretebilir (PostgreSQL birini 40P01 ile geri alır). Kalıcı çözüm: doğrudan fiyat yazımını başlığı ÖNCE kilitleyen bir RPC'ye taşımak (ayrı kart, bu dosyada yok).
--
-- SÜRÜM KAYNAĞI: venthub_quotes.updated_at (BEFORE UPDATE tetiği set_updated_at: now() = İŞLEM BAŞLANGICI). Kalemi değiştiren her yol başlık damgasını şu şekilde ilerletir
-- (ölçüm 2027-01-01: 2026-12-31 şema tabanı + migrations/** + supabase/functions/** + src/ + apps/site; venthub_quote_items yazanlar):
--   yol                                                   kim                       taslakta    başlık damgası (bu dosyadan ÖNCE → SONRA)
--   quote_manual_taslak_guncelle                          authenticated (degistir)  evet        açık UPDATE → aynı (tetik aynı değeri yazar)
--   quote_manual_taslak_olustur (2 ve 3 parametreli)      authenticated (ekle)      yeni teklif sürüm okunmadan önce yok; INSERT başlığı
--   create_quote_with_items / quote-request-guest (Edge)  musteri, service_role     requested   yeni teklif; n/a
--   (damga YALNIZ status='draft' başlıkta ilerler; requested başlıkta DEĞİŞMEZ; draft/requested dışı başlıkta kalem yazımı 55000 teklif_kilitli ile geri alınır)
--   doğrudan INSERT (kolon grant + quote_items_insert)    admin (draft), sahip (requested)  evet  İLERLETMİYORDU → tetik ilerletir (draft); requested'de değişmez
--   doğrudan UPDATE (unit_price, currency, valid_until, line_no, discount_rate, tax_rate, line_total, group_label;
--     politika quote_items_update_admin; QuotesTableBody.tsx fiyat kaydı)  admin            evet        İLERLETMİYORDU → tetik ilerletir
--   doğrudan DELETE                                       authenticated: DELETE grant'ı YOK (yalnız SELECT + kolon INSERT/UPDATE), service_role: GRANT ALL   evet (service_role)  İLERLETMİYORDU → tetik ilerletir
--   FK products ON DELETE SET NULL                        sistem                    KAPALI      product_id NOT NULL: kullanılan ürünün silinmesi 23502 ile reddedilir (ölçüldü), kalem değişmez
--   FK venthub_quotes ON DELETE CASCADE / teklif_toplu_sil                sistem/admin              başlık da gider; damga anlamsız
--   admin_publish_quote ve durum işlevleri                authenticated/admin       kalem yazmaz; başlığı yazar (status değişir): damga zaten ilerler
-- Çözüm: 3d bölümü, venthub_quote_items üzerinde ifade düzeyinde üç AFTER tetik (damga yalnız draft başlık; draft/requested dışı başlıkta 55000). Sınav: teklif-taslak-guncelle-pg.test.ts "kalem öteki yoldan".
--       Denetim: admin_audit_log 'quote_manual_update' (yalnız alan ADLARI ve sayılar; ad, e-posta, telefon, tutar, uuid YAZILMAZ). Hatada 22023, yetkisizde 42501, taslak dışında 55000, bulunamazsa P0002.
--    c) İÇ DOĞRULAYICILAR (hiçbir role açık DEĞİL): quote_manual_baslik_dogrula, quote_manual_kalem_dogrula, quote_manual_tarih_coz. Yeni aşırı yükleme ve güncelleme işlevi AYNI doğrulayıcıyı çağırır (~350 satır kopya olmaz).
--
-- GRANT MATRİSİ (işlev × rol; hepsinde `revoke all ... from public, anon` AÇIK yazıldı; INV-AUTH-DEFINER-ANON-1):
--   işlev                                               kip        public  anon  authenticated  service_role
--   quote_manual_taslak_olustur(jsonb,jsonb,uuid)       DEFINER    -       -     EXECUTE        -
--   quote_manual_taslak_guncelle(uuid,jsonb,jsonb,timestamptz,uuid) DEFINER    -       -     EXECUTE        -
--   quote_manual_baslik_dogrula(jsonb,uuid,uuid,text,boolean) DEFINER   -       -     -              -      (yalnız yukarıdaki iki DEFINER çağırır)
--   quote_manual_kalem_dogrula(jsonb,uuid,text)         DEFINER    -       -     -              -
--   quote_manual_tarih_coz(jsonb,text,text)             INVOKER    -       -     -              -      (saf, tablo okumaz)
--   quote_manual_taslak_olustur(jsonb,jsonb)  ESKİ      DEĞİŞMEDİ (yetkileri ve gövdesi 20261231122000 ile aynı)
--
-- ÖN-GUARD (işlev × dosya × beklenen md5; md5(replace(prosrc, E'\r','')): CRLF ile gelen gövde aynı karmayı verir, BOŞLUK ya da satır sonu eklenmiş gövde farklı verir):
--   işlev                                      kaynak dosya                                     beklenen md5                        NEDEN
--   public.quote_manual_taslak_olustur(jsonb, jsonb)  20261231122000_teklif_cari_baglama.sql     72c94f3e3be02e3315acb8b32fbc235b    yeni aşırı yüklemenin KOPYA kaynağı (davranış eşliği bu gövdeye göre)
--   public.quote_sorumlu_ata(uuid, uuid)               20261229124600 (+ sonraki tanım, tabanda)   7fe2da3dd79785b46a0ff811ff34d048    güncelleme işlevinin sahiplik kuralı buradan alındı
--   public.quote_items_durum_kilidi()                  tabanda                                        f2396da6168fd0327a08f62b4d753e8f    kalem yazımının requested/draft kilidine dayanır
--   Değerler 2026-12-31 şema tabanındaki (= canlı anlık görüntü) gövdelerden ve 20261231122000 dosyasındaki gövdeden bağımsız ÜRETİLDİ (ikisi aynı çıktı). CANLIDA beklenenle aynı mı: birleştirme öncesi salt-okuma sorguyla
--   doğrulanır (müdür OPS'a iletir). Guard başarısızlığı otomatik uygulamayı durdurur; onarım: dosya düzeltilir, ledger'a dokunulmaz. Hata yakalayıcı YOK (fail-closed).
--
-- ATOMİKLİK: iki işlem. 1) guard + kolonlar + kısıtlar(NOT VALID) + işlevler + son-guard; 2) VALIDATE. İkinci işlem düşerse ilk işlem kalır (kolonlar ve işlevler yerindedir, kısıtlar NOT VALID): dosya yeniden koşulabilir (idempotent).
-- GERİ ALMA: scripts/db/geri-alma/20270101115500_teklif_taslak_guncelle_teslim_resim.geri-al.sql (ELLE, tek işlem). ⚠ 1a kolonlarında dolu satır varsa DURUR (veri kaybı guard'ı).
--   Geri alma SIRASI (ters): Dosya 2 → 1b-2 → 1b-1 → 1a. Önce yeni imzaları ve güncelleme işlevini çağıran site kodu geri alınır.
-- DOĞRULAMA (birleşme sonrası, salt okuma):
--   select column_name from information_schema.columns where table_schema='public' and ((table_name='venthub_quotes' and column_name in ('teslim_tarihi','resimleri_gizle')) or (table_name='venthub_quote_items' and column_name='teslim_tarihi'));  → 3 satır
--   select to_regprocedure('public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid)'), to_regprocedure('public.quote_manual_taslak_olustur(jsonb, jsonb, uuid)');  → ikisi dolu
--   select count(*) from pg_constraint where conname in ('venthub_quotes_teslim_tarihi_ck','venthub_quote_items_teslim_tarihi_ck') and convalidated;  → 2
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ═════════════════════════════════════════════════════════════════
-- 1) ÖN-GUARD
-- ═════════════════════════════════════════════════════════════════
do $guard$
declare
  -- işlev × beklenen md5 (başlıktaki tablo ile aynı)
  v_beklenen constant jsonb := jsonb_build_object(
    'public.quote_manual_taslak_olustur(jsonb, jsonb)', '72c94f3e3be02e3315acb8b32fbc235b',
    'public.quote_sorumlu_ata(uuid, uuid)', '7fe2da3dd79785b46a0ff811ff34d048',
    'public.quote_items_durum_kilidi()', 'f2396da6168fd0327a08f62b4d753e8f'
  );
  v_imza text;
  v_oid oid;
  v_md5 text;
begin
  if to_regclass('public.venthub_quotes') is null or to_regclass('public.venthub_quote_items') is null or to_regclass('public.venthub_quote_assignments') is null
     or to_regclass('public.cari') is null or to_regclass('public.cari_yetkili') is null or to_regclass('public.admin_audit_log') is null then
    raise exception 'sts175 guard: once teklif ve cari tablolari (20261231122000 dahil) uygulanmali' using errcode = 'P0001';
  end if;
  if to_regprocedure('public.erp_yetki_alan_k(text, text)') is null or to_regprocedure('public.erp_yetki_k(text, text)') is null or to_regprocedure('public.erp_kiracim()') is null then
    raise exception 'sts175 guard: erp yetki islevleri yok' using errcode = 'P0001';
  end if;
  -- Kolonlar ve yeni imzalar YOKSA ya da bu dosyanın kendi tanımıysa devam (idempotent); ama kolon adı başka tiple doluysa dur.
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quotes' and column_name = 'teslim_tarihi' and data_type <> 'date')
     or exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quotes' and column_name = 'resimleri_gizle' and data_type <> 'boolean')
     or exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'venthub_quote_items' and column_name = 'teslim_tarihi' and data_type <> 'date') then
    raise exception 'sts175 guard: teslim_tarihi / resimleri_gizle kolonu beklenmeyen tipte' using errcode = 'P0001';
  end if;

  for v_imza in select k from jsonb_object_keys(v_beklenen) as k loop
    v_oid := to_regprocedure(v_imza);
    if v_oid is null then
      raise exception 'sts175 guard: % yok', v_imza using errcode = 'P0001';
    end if;
    select md5(replace(p.prosrc, E'\r', '')) into v_md5 from pg_proc p where p.oid = v_oid;
    if v_md5 is distinct from (v_beklenen ->> v_imza) then
      raise exception 'sts175 guard: % govdesi beklenen tanim degil (md5 %, beklenen %)', v_imza, v_md5, (v_beklenen ->> v_imza) using errcode = 'P0001';
    end if;
  end loop;
end
$guard$;

-- ═════════════════════════════════════════════════════════════════
-- 2) KOLONLAR VE KISITLAR (idempotent; kısıtlar NOT VALID, VALIDATE dosya sonunda ayrı işlemde)
-- ═════════════════════════════════════════════════════════════════
alter table public.venthub_quotes
  add column if not exists teslim_tarihi date,
  add column if not exists resimleri_gizle boolean;

alter table public.venthub_quote_items
  add column if not exists teslim_tarihi date;

do $d$
begin
  if not exists (select 1 from pg_constraint where conname = 'venthub_quotes_teslim_tarihi_ck' and conrelid = 'public.venthub_quotes'::regclass) then
    alter table public.venthub_quotes
      add constraint venthub_quotes_teslim_tarihi_ck check (teslim_tarihi is null or teslim_tarihi >= date '2000-01-01') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'venthub_quote_items_teslim_tarihi_ck' and conrelid = 'public.venthub_quote_items'::regclass) then
    alter table public.venthub_quote_items
      add constraint venthub_quote_items_teslim_tarihi_ck check (teslim_tarihi is null or teslim_tarihi >= date '2000-01-01') not valid;
  end if;
end
$d$;

comment on column public.venthub_quotes.teslim_tarihi is 'STS-175: belge duzeyi teslim tarihi (NULL = belirtilmedi). Yalniz quote_manual_taslak_olustur/guncelle yazar; istemci grant''i yok.';
comment on column public.venthub_quotes.resimleri_gizle is 'STS-175: belge duzeyi resimleri gizle; NULL = firma varsayilani (firma_ayar alan teklif). Yalniz quote_manual_taslak_olustur/guncelle yazar; istemci grant''i yok.';
comment on column public.venthub_quote_items.teslim_tarihi is 'STS-175: satir duzeyi teslim tarihi (NULL = belge tarihi). Yalniz quote_manual_taslak_olustur/guncelle yazar; istemci grant''i yok.';

-- ═════════════════════════════════════════════════════════════════
-- 3) İÇ DOĞRULAYICILAR (hiçbir role açık değil)
-- ═════════════════════════════════════════════════════════════════

-- 3a) Tarih çözücü: JSON null → NULL; 'YYYY-AA-GG' metni → date; başka her şey 22023 (geçersiz takvim günü ve 2000-01-01 öncesi dahil).
create or replace function public.quote_manual_tarih_coz(p_ham jsonb, p_alan text, p_islev text)
returns date
language plpgsql
stable
security invoker
set search_path = ''
as $f$
declare
  v_d date;
begin
  if p_ham is null or jsonb_typeof(p_ham) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_ham) <> 'string' or (p_ham #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception '%: % YYYY-AA-GG metni olmali', p_islev, p_alan using errcode = '22023';
  end if;
  begin
    v_d := (p_ham #>> '{}')::date;
  exception when invalid_datetime_format or datetime_field_overflow then
    raise exception '%: % gecerli bir takvim gunu olmali', p_islev, p_alan using errcode = '22023';
  end;
  if v_d < date '2000-01-01' then
    raise exception '%: % 2000-01-01 ya da sonrasi olmali', p_islev, p_alan using errcode = '22023';
  end if;
  return v_d;
end
$f$;

comment on function public.quote_manual_tarih_coz(jsonb, text, text) is 'STS-175: IC YARDIMCI (hicbir role acik degil). JSON tarih metnini date yapar; gecersiz 22023.';

-- 3b) Başlık doğrulayıcı: quote_manual_taslak_olustur(jsonb,jsonb) gövdesinin başlık bölümü (iki dal: cari yolu / eski yol) + teslim_tarihi ve resimleri_gizle. Normalleştirilmiş değerleri jsonb döner.
-- p_iletisim_coz: true = cari/yetkili/iletişim ÇÖZÜLÜR (oluşturma; güncellemede cari ilişkili anahtar gönderildiyse). false = yalnız öteki alanlar (proje, yer, tür, gün, para, teslim, resim) doğrulanır; cari (pasif mi),
--   yetkili ve iletişim kopyasına DOKUNULMAZ (güncelleme yalnız teslim/resim/para/kalem gönderiyorsa sunucudaki mevcut iletişim ve yetkili aynen kalır; pasif cari bu düzeltmeyi kilitlemez). Dönüşte o alanlar NULL'dur.
create or replace function public.quote_manual_baslik_dogrula(p_baslik jsonb, p_kiraci uuid, p_aktor uuid, p_islev text, p_iletisim_coz boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_ham      jsonb;
  v_yeni     boolean;
  v_ad       text;
  v_eposta   text;
  v_tel      text;
  v_para     text;
  v_cari     uuid;
  v_cunvan   text;
  v_cpara    text;
  v_cposta   text;
  v_cpasif   boolean;
  v_yetkili  uuid;
  v_yad      text;
  v_ytel     text;
  v_yposta   text;
  v_proje    uuid;
  v_yer      uuid;
  v_tur      text := 'satis';
  v_gun      int;
  v_sorumlu  uuid;
  v_yonetici boolean;
  v_teslim   date;
  v_gizle    boolean;
begin
  if p_baslik is null or jsonb_typeof(p_baslik) <> 'object' then
    raise exception '%: baslik nesne olmali', p_islev using errcode = '22023';
  end if;

  -- Dal seçimi: cari_id (null olmayan) varlığı. Varsa YENİ yol; yoksa ESKİ yol aynen.
  v_ham := p_baslik -> 'cari_id';
  v_yeni := v_ham is not null and jsonb_typeof(v_ham) <> 'null';

  if v_yeni then
    -- ── B) CARİ YOLU ────────────────────────────────────────────────────────
    -- Ek kapı: cari modülü okuma (işlev cari verisini teklife kopyalar; cari modülü olmayan rol bu yolla cari okuyamasın).
    if p_iletisim_coz and not coalesce(public.erp_yetki_k('cari', 'gor'), false) then
      raise exception 'yetkisiz' using errcode = '42501';
    end if;

    if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception '%: cari_id uuid olmali', p_islev using errcode = '22023';
    end if;
    v_cari := (v_ham #>> '{}')::uuid;

    -- Cari: aynı kiracıda ve pasif değil. Başka kiracının / olmayan cari AYNI hatayı verir. (p_iletisim_coz = false: cari çözülmez.)
    if p_iletisim_coz then
      select c.unvan, c.para, c.fatura_eposta, c.pasif into v_cunvan, v_cpara, v_cposta, v_cpasif
        from public.cari c where c.id = v_cari and c.tenant_id = p_kiraci;
      if not found then
        raise exception '%: cari bulunamadi', p_islev using errcode = '22023';
      end if;
      if v_cpasif then
        raise exception '%: cari pasif', p_islev using errcode = '22023';
      end if;
    end if;

    -- Yetkili: verilmişse o cariye ait olmalı; verilmezse carinin birincil yetkilisi (varsa). (p_iletisim_coz = false: atlanır.)
    v_ham := p_baslik -> 'yetkili_id';
    if p_iletisim_coz then
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception '%: yetkili_id uuid olmali', p_islev using errcode = '22023';
      end if;
      v_yetkili := (v_ham #>> '{}')::uuid;
      select y.ad, y.tel, y.eposta into v_yad, v_ytel, v_yposta
        from public.cari_yetkili y where y.id = v_yetkili and y.tenant_id = p_kiraci and y.cari_id = v_cari;
      if not found then
        raise exception '%: yetkili bulunamadi', p_islev using errcode = '22023';
      end if;
    else
      select y.id, y.ad, y.tel, y.eposta into v_yetkili, v_yad, v_ytel, v_yposta
        from public.cari_yetkili y where y.cari_id = v_cari and y.tenant_id = p_kiraci and y.birincil limit 1;
      if not found then
        v_yetkili := null; v_yad := null; v_ytel := null; v_yposta := null;
      end if;
    end if;
    end if;

    -- Proje (opsiyonel): aynı kiracıda. sales_project_id'de FK yoktur; doğrulama burada.
    v_ham := p_baslik -> 'proje_id';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception '%: proje_id uuid olmali', p_islev using errcode = '22023';
      end if;
      v_proje := (v_ham #>> '{}')::uuid;
      if not exists (select 1 from public.proje p where p.id = v_proje and p.tenant_id = p_kiraci) then
        raise exception '%: proje bulunamadi', p_islev using errcode = '22023';
      end if;
    end if;

    -- Yer (opsiyonel): aynı kiracıda; proje de verilmişse o projenin yeri (proje_yer).
    v_ham := p_baslik -> 'yer_id';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception '%: yer_id uuid olmali', p_islev using errcode = '22023';
      end if;
      v_yer := (v_ham #>> '{}')::uuid;
      if not exists (select 1 from public.yer y where y.id = v_yer and y.tenant_id = p_kiraci) then
        raise exception '%: yer bulunamadi', p_islev using errcode = '22023';
      end if;
      if v_proje is not null and not exists (
        select 1 from public.proje_yer py where py.tenant_id = p_kiraci and py.proje_id = v_proje and py.yer_id = v_yer
      ) then
        raise exception '%: yer bu projeye ait degil', p_islev using errcode = '22023';
      end if;
    end if;

    -- Tür: satis | servis | bakim | kesif (varsayılan satis).
    v_ham := p_baslik -> 'teklif_turu';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') not in ('satis', 'servis', 'bakim', 'kesif') then
        raise exception '%: teklif_turu satis, servis, bakim ya da kesif olmali', p_islev using errcode = '22023';
      end if;
      v_tur := v_ham #>> '{}';
    end if;

    -- Geçerlilik: gün sayısı 1..365; verilmezse NULL döner (çağıran varsayılanı uygular: oluştururken 30, güncellerken değişmez).
    v_ham := p_baslik -> 'gecerlilik_gun';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'number' or (v_ham #>> '{}')::numeric <> trunc((v_ham #>> '{}')::numeric) or (v_ham #>> '{}')::numeric < 1 or (v_ham #>> '{}')::numeric > 365 then
        raise exception '%: gecerlilik_gun 1..365 tamsayi olmali', p_islev using errcode = '22023';
      end if;
      v_gun := (v_ham #>> '{}')::int;
    end if;

    -- Para birimi: TRY | USD | EUR (varsayılan carinin para birimi).
    v_ham := p_baslik -> 'currency';
    if v_ham is null or jsonb_typeof(v_ham) = 'null' then
      v_para := v_cpara;
    elsif jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') not in ('TRY', 'USD', 'EUR') then
      raise exception '%: currency TRY, USD ya da EUR olmali', p_islev using errcode = '22023';
    else
      v_para := v_ham #>> '{}';
    end if;

    -- Sorumlu (OPS-1005): yönetici başkasını seçebilir; yönetici olmayan yalnız kendini; yalnız VERİLMİŞSE döner (çağıran varsayılanı uygular).
    v_ham := p_baslik -> 'sorumlu_id';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception '%: sorumlu_id uuid olmali', p_islev using errcode = '22023';
      end if;
      v_sorumlu := (v_ham #>> '{}')::uuid;
      if v_sorumlu is distinct from p_aktor then
        select exists (
          select 1 from public.user_profiles up where up.id = p_aktor and up.tenant_id = p_kiraci and up.role in ('admin', 'super_admin')
        ) into v_yonetici;
        if not coalesce(v_yonetici, false) then
          raise exception 'yetkisiz: sorumlu yalniz yonetici tarafindan baskasina verilir' using errcode = '42501';
        end if;
        if not exists (
          select 1 from public.user_profiles up
           where up.id = v_sorumlu and up.tenant_id = p_kiraci
             and up.role in ('super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer')
        ) then
          raise exception '%: sorumlu bu kiracinin personeli degil', p_islev using errcode = '22023';
        end if;
      end if;
    end if;

    -- İletişim kopyası SUNUCUDA doldurulur (istemcinin contact_* değerleri YOK SAYILIR). Denetim karakterleri (C0, DEL, C1) boşluğa çevrilir. Ad en çok 200, telefon en çok 40 karakter. (p_iletisim_coz = false: atlanır.)
    if p_iletisim_coz then
    v_ad := coalesce(
      nullif(btrim(regexp_replace(coalesce(v_yad, ''), '[\u0001-\u001f\u007f-\u009f]', ' ', 'g')), ''),
      nullif(btrim(regexp_replace(coalesce(v_cunvan, ''), '[\u0001-\u001f\u007f-\u009f]', ' ', 'g')), ''),
      'Belirtilmedi');
    v_ad := left(v_ad, 200);
    v_eposta := nullif(btrim(regexp_replace(coalesce(v_yposta, ''), '[\u0001-\u001f\u007f-\u009f]', ' ', 'g')), '');
    if v_eposta is null and v_cposta is not null
       and char_length(btrim(v_cposta)) <= 254 and btrim(v_cposta) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      v_eposta := btrim(v_cposta);
    end if;
    -- v_eposta boş kalabilir: kolon NULL alır (yer tutucu adres yok; STS-171).
    v_tel := left(coalesce(nullif(btrim(regexp_replace(coalesce(v_ytel, ''), '[\u0001-\u001f\u007f-\u009f]', ' ', 'g')), ''), 'Belirtilmedi'), 40);
    end if;
  else
    -- ── A) ESKİ YOL (20261231100000 ile birebir) ───────────────────────────
    -- Başlık: tip denetimi sıkıdır (metin olmayan değer sessizce metne çevrilmez). (p_iletisim_coz = false: iletişim alanları doğrulanmaz, mevcutlar aynen kalır.)
    if p_iletisim_coz then
    v_ham := p_baslik -> 'contact_name';
    if v_ham is null or jsonb_typeof(v_ham) <> 'string' then
      raise exception '%: contact_name zorunlu', p_islev using errcode = '22023';
    end if;
    v_ad := btrim(v_ham #>> '{}');
    if char_length(v_ad) < 1 or char_length(v_ad) > 200 or v_ad !~ '[^[:space:]]' or v_ad ~ '[[:cntrl:]]' then
      raise exception '%: contact_name 1..200 karakter olmali (bosluk ve denetim karakteri disinda)', p_islev using errcode = '22023';
    end if;

    -- E-posta ve telefon ZORUNLUDUR (quote-standard §2.5 / R16: kimliksiz teklif olmaz).
    v_ham := p_baslik -> 'contact_email';
    if v_ham is null or jsonb_typeof(v_ham) <> 'string' then
      raise exception '%: contact_email zorunlu', p_islev using errcode = '22023';
    end if;
    v_eposta := btrim(v_ham #>> '{}');
    if char_length(v_eposta) > 254 or v_eposta !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      raise exception '%: contact_email gecersiz', p_islev using errcode = '22023';
    end if;

    v_ham := p_baslik -> 'contact_phone';
    if v_ham is null or jsonb_typeof(v_ham) <> 'string' then
      raise exception '%: contact_phone zorunlu', p_islev using errcode = '22023';
    end if;
    v_tel := btrim(v_ham #>> '{}');
    if char_length(v_tel) < 1 or char_length(v_tel) > 40 or v_tel !~ '[^[:space:]]' or v_tel ~ '[[:cntrl:]]' then
      raise exception '%: contact_phone 1..40 karakter olmali (bosluk ve denetim karakteri disinda)', p_islev using errcode = '22023';
    end if;
    end if;

    v_ham := p_baslik -> 'currency';
    if v_ham is null or jsonb_typeof(v_ham) = 'null' then
      v_para := 'TRY';
    elsif jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~ '^[A-Z]{3}$' then
      raise exception '%: currency 3 buyuk harf olmali', p_islev using errcode = '22023';
    else
      v_para := v_ham #>> '{}';
    end if;
  end if;

  -- ── ORTAK (iki dal): belge düzeyi teslim tarihi ve resimleri gizle ──
  v_teslim := public.quote_manual_tarih_coz(p_baslik -> 'teslim_tarihi', 'teslim_tarihi', p_islev);
  v_ham := p_baslik -> 'resimleri_gizle';
  if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
    if jsonb_typeof(v_ham) <> 'boolean' then
      raise exception '%: resimleri_gizle true ya da false olmali', p_islev using errcode = '22023';
    end if;
    v_gizle := (v_ham #>> '{}')::boolean;
  end if;

  return jsonb_build_object(
    'dal', case when v_yeni then 'cari' else 'eski' end,
    'cari_id', v_cari, 'yetkili_id', v_yetkili, 'proje_id', v_proje, 'yer_id', v_yer,
    'teklif_turu', v_tur, 'gecerlilik_gun', v_gun, 'currency', v_para, 'sorumlu_id', v_sorumlu,
    'contact_name', v_ad, 'contact_email', v_eposta, 'contact_phone', v_tel,
    'teslim_tarihi', v_teslim, 'resimleri_gizle', v_gizle
  );
end
$f$;

comment on function public.quote_manual_baslik_dogrula(jsonb, uuid, uuid, text, boolean) is 'STS-175: IC YARDIMCI (hicbir role acik degil). Elle teklif basligini dogrular ve normallestirir (cari yolu / eski yol, teslim_tarihi, resimleri_gizle); quote_manual_taslak_olustur(jsonb,jsonb) basligiyla ayni kurallar. p_iletisim_coz=false: cari/yetkili/iletisim cozulmez (donuste NULL). Yalniz olustur ve guncelle cagirir.';

-- 3c) Kalem doğrulayıcı: quote_manual_taslak_olustur(jsonb,jsonb) gövdesinin kalem döngüsü + kalemde teslim_tarihi ve group_label. Normalleştirilmiş kalem dizisini (line_no sırasıyla) jsonb döner.
create or replace function public.quote_manual_kalem_dogrula(p_kalemler jsonb, p_kiraci uuid, p_islev text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_adet   int;
  k        jsonb;
  s        bigint;
  v_pid    uuid;
  v_urun   text;
  v_qty    numeric;
  v_fiyat  numeric;
  v_kdv    numeric;
  v_isk    numeric;
  v_not    text;
  v_grup   text;
  v_teslim date;
  v_toplam numeric := 0;
  v_cikti  jsonb := '[]'::jsonb;
begin
  if p_kalemler is null or jsonb_typeof(p_kalemler) <> 'array' then
    raise exception '%: kalemler dizi olmali', p_islev using errcode = '22023';
  end if;
  v_adet := jsonb_array_length(p_kalemler);
  if v_adet < 1 or v_adet > 50 then
    raise exception '%: kalem sayisi 1..50 olmali', p_islev using errcode = '22023';
  end if;

  for k, s in select e.value, e.ordinality from jsonb_array_elements(p_kalemler) with ordinality as e(value, ordinality) loop
    if jsonb_typeof(k) <> 'object' then
      raise exception '%: kalem nesne olmali', p_islev using errcode = '22023';
    end if;

    if jsonb_typeof(k -> 'product_id') is distinct from 'string' or (k ->> 'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception '%: product_id uuid olmali', p_islev using errcode = '22023';
    end if;
    v_pid := (k ->> 'product_id')::uuid;

    if jsonb_typeof(k -> 'qty') is distinct from 'number' then
      raise exception '%: qty sayi olmali', p_islev using errcode = '22023';
    end if;
    v_qty := (k ->> 'qty')::numeric;
    if v_qty <> trunc(v_qty) or v_qty < 1 or v_qty > 9999 then
      raise exception '%: qty 1..9999 tamsayi olmali', p_islev using errcode = '22023';
    end if;

    v_fiyat := null;
    if jsonb_typeof(k -> 'unit_price') = 'number' then
      v_fiyat := (k ->> 'unit_price')::numeric;
      if v_fiyat < 0 or v_fiyat > 9999999999.99 or v_fiyat <> round(v_fiyat, 2) then
        raise exception '%: unit_price 0..9999999999.99 (en cok iki ondalik) olmali', p_islev using errcode = '22023';
      end if;
    elsif k -> 'unit_price' is not null and jsonb_typeof(k -> 'unit_price') <> 'null' then
      raise exception '%: unit_price sayi olmali', p_islev using errcode = '22023';
    end if;
    -- Toplam sınırı: yayımda total_amount = round(sum(qty * unit_price), 2) numeric(12,2)'ye yazılır; sığmayan taslak yayımlanamaz.
    if v_fiyat is not null then
      v_toplam := v_toplam + v_qty * v_fiyat;
      if v_toplam > 9999999999.99 then
        raise exception '%: kalem toplami 9999999999.99 sinirini asiyor', p_islev using errcode = '22023';
      end if;
    end if;

    v_kdv := null;
    if jsonb_typeof(k -> 'tax_rate') = 'number' then
      v_kdv := (k ->> 'tax_rate')::numeric;
      if v_kdv < 0 or v_kdv > 100 or v_kdv <> round(v_kdv, 2) then
        raise exception '%: tax_rate 0..100 olmali', p_islev using errcode = '22023';
      end if;
    elsif k -> 'tax_rate' is not null and jsonb_typeof(k -> 'tax_rate') <> 'null' then
      raise exception '%: tax_rate sayi olmali', p_islev using errcode = '22023';
    end if;

    v_isk := null;
    if jsonb_typeof(k -> 'discount_rate') = 'number' then
      v_isk := (k ->> 'discount_rate')::numeric;
      if v_isk < 0 or v_isk > 100 or v_isk <> round(v_isk, 2) then
        raise exception '%: discount_rate 0..100 olmali', p_islev using errcode = '22023';
      end if;
      -- Yayım iskontolu kalemi şimdilik reddeder (quote_yayim_sunucu): yayımlanamayacak taslak açılmasın. Yalnız 0 kabul.
      if v_isk > 0 then
        raise exception '%: discount_rate simdilik yalniz 0 (iskontolu kalem yayimlanamaz)', p_islev using errcode = '22023';
      end if;
    elsif k -> 'discount_rate' is not null and jsonb_typeof(k -> 'discount_rate') <> 'null' then
      raise exception '%: discount_rate sayi olmali', p_islev using errcode = '22023';
    end if;

    v_not := null;
    if jsonb_typeof(k -> 'note') = 'string' then
      if (k ->> 'note') <> '' and (k ->> 'note') !~ '[^[:space:]]' then
        raise exception '%: note yalniz bosluk olamaz', p_islev using errcode = '22023';
      end if;
      v_not := nullif(btrim(k ->> 'note'), '');
      if char_length(v_not) > 500 then
        raise exception '%: note en cok 500 karakter', p_islev using errcode = '22023';
      end if;
    elsif k -> 'note' is not null and jsonb_typeof(k -> 'note') <> 'null' then
      raise exception '%: note metin olmali', p_islev using errcode = '22023';
    end if;

    -- YENİ: bölüm etiketi (group_label): en çok 100 karakter, denetim karakteri (C0, DEL, C1) yok; boş metin NULL olur.
    v_grup := null;
    if jsonb_typeof(k -> 'group_label') = 'string' then
      v_grup := nullif(btrim(k ->> 'group_label'), '');
      if v_grup is not null and (char_length(v_grup) > 100 or v_grup ~ '[\u0001-\u001f\u007f-\u009f]') then
        raise exception '%: group_label en cok 100 karakter olmali (denetim karakteri yok)', p_islev using errcode = '22023';
      end if;
    elsif k -> 'group_label' is not null and jsonb_typeof(k -> 'group_label') <> 'null' then
      raise exception '%: group_label metin olmali', p_islev using errcode = '22023';
    end if;

    -- YENİ: satır düzeyi teslim tarihi.
    v_teslim := public.quote_manual_tarih_coz(k -> 'teslim_tarihi', 'teslim_tarihi', p_islev);

    -- Ürün AYNI kiracıda, var, silinmemiş ve arşivde olmayan olmalı (draft KABUL); başka kiracının, olmayan, silinmiş ya da arşivli ürün AYNI hatayı alır (sızıntı yok). Ad canlı üründen gelir.
    select p.name into v_urun from public.products p where p.id = v_pid and p.tenant_id = p_kiraci and p.deleted_at is null and p.status <> 'archived';
    if not found then
      raise exception '%: urun bulunamadi', p_islev using errcode = '22023';
    end if;

    v_cikti := v_cikti || jsonb_build_array(jsonb_build_object(
      'product_id', v_pid, 'product_name', v_urun, 'qty', v_qty::int, 'unit_price', v_fiyat, 'tax_rate', v_kdv,
      'discount_rate', v_isk, 'note', v_not, 'group_label', v_grup, 'teslim_tarihi', v_teslim, 'line_no', s::int));
  end loop;

  return v_cikti;
end
$f$;

comment on function public.quote_manual_kalem_dogrula(jsonb, uuid, text) is 'STS-175: IC YARDIMCI (hicbir role acik degil). Elle teklif kalemlerini dogrular ve normallestirir (1..50 kalem, urun kiracida, qty, fiyat, KDV, iskonto 0, not, group_label, teslim_tarihi); quote_manual_taslak_olustur(jsonb,jsonb) kalem dongusuyle ayni kurallar.';

revoke all on function public.quote_manual_tarih_coz(jsonb, text, text) from public, anon, authenticated, service_role;
revoke all on function public.quote_manual_baslik_dogrula(jsonb, uuid, uuid, text, boolean) from public, anon, authenticated, service_role;
revoke all on function public.quote_manual_kalem_dogrula(jsonb, uuid, text) from public, anon, authenticated, service_role;

-- 3d) KALEM DEĞİŞİMİ → BAŞLIK SÜRÜMÜ. quote_manual_taslak_guncelle'nin sürüm kaynağı venthub_quotes.updated_at'tir; kalemi başlığa dokunmadan değiştiren her yol sürümü
--     ilerletmezse ekran bayat kalemle kayıt yapabilirdi (yol tablosu: docs/plans değil, bu dosyanın sonundaki "SÜRÜM KAYNAĞI" notu).
--     Çözüm: venthub_quote_items üzerinde İFADE düzeyinde (statement-level) üç AFTER tetik; her biri etkilenen başlıkların updated_at'ini ilerletir, YALNIZ status='draft' başlıklarda
--     (müşterinin requested teklifinde bekleme sayacı sıfırlanmaz; quote_sorumlu_ata da bu saati bilerek oynatmaz). Kalem zaten yalnız draft/requested'de değişebilir (trg_quote_items_durum_kilidi).
--     Başlık UPDATE'i iki tetik ateşler (zararsız): trg_enforce_quote_status_transition (durum değişmez, geçer) ve trg_venthub_quotes_updated_at; yayım/bildirim tetikleri `draft -> quoted` koşulludur, ateşlenmez.
--     Özyineleme yok (başlık UPDATE'i kalemi değiştirmez). quote_manual_taslak_guncelle başlığı zaten aynı işlemde yazar: now() işlem başlangıcıdır, değer aynı kalır, sürüm dönüşü bozulmaz.
--     Sürüm EŞİTLİKLE karşılaştırılır (büyük/küçük diye değil): now() işlem başlangıcı olduğundan uzun işlem daha eski bir damga yazabilir, yine de farklı değerdir.
--     YAYIM YARIŞI: admin_publish_quote açıkken (başlık kilitli, toplam kalemlerden damgalanıyor) başka oturumun doğrudan kalem yazımı kilitsiz durum okuyup geçer; bu tetikteki başlık UPDATE'i bekler,
--     yayım commit olunca başlık quoted'dır ve UPDATE 0 satır yazar. Bu yüzden UPDATE'ten SONRA (yeni ifade anlık görüntüsüyle) etkilenen başlıklardan durumu draft/requested OLMAYAN varsa 55000
--     'teklif_kilitli' ile işlem GERİ ALINIR (kalem yazımı commit olmaz, toplam kalemlerle tutarlı kalır). Başlık yoksa (CASCADE silme) geçer.
--     tenant_id eşleşmesi YALNIZ damga UPDATE'indedir (başka kiracının başlığına dokunulmasın; kalem ile başlık arasında bileşik FK YOKTUR, yani kiracısı uyuşmayan kalem satırı mümkündür).
--     55000 kilit sayımı ise yalnız `q.id = d.quote_id` ile yapılır (FAIL-CLOSED: kiracısı uyuşmayan kalem kontrolü atlatamaz).
--     requested PENCERESİ (kabul edilen risk): requested başlıkta kontrol KİLİTSİZ okumadır; requested→draft→quoted iki commit boyunca açık kalan bir kalem yazımı için dar pencere açık kalır
--     (tek ifadelik yazımda milisaniyeler). Kalıcı çözüm: fiyat yazımını başlığı kilitleyen bir RPC'ye taşımak (ayrı kart).
--     UPDATE tetiği ESKİ geçiş tablosunu da okur (quote_id değişirse eski başlığın da damgası).
create or replace function public.quote_items_baslik_surumu()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kilitli int;
begin
  if tg_op = 'UPDATE' then
    update public.venthub_quotes q
       set updated_at = now()
      from (select x.quote_id, x.tenant_id from degisen x union select y.quote_id, y.tenant_id from eski y) d
     where q.id = d.quote_id and q.tenant_id = d.tenant_id and q.status = 'draft';
    select count(*)::int into v_kilitli
      from public.venthub_quotes q
      join (select x.quote_id, x.tenant_id from degisen x union select y.quote_id, y.tenant_id from eski y) d on q.id = d.quote_id
     where q.status not in ('draft', 'requested');
  else
    update public.venthub_quotes q
       set updated_at = now()
      from (select distinct x.quote_id, x.tenant_id from degisen x) d
     where q.id = d.quote_id and q.tenant_id = d.tenant_id and q.status = 'draft';
    select count(*)::int into v_kilitli
      from public.venthub_quotes q
      join (select distinct x.quote_id, x.tenant_id from degisen x) d on q.id = d.quote_id
     where q.status not in ('draft', 'requested');
  end if;
  if v_kilitli > 0 then
    raise exception 'teklif_kilitli' using errcode = '55000';
  end if;
  return null;
end
$f$;

comment on function public.quote_items_baslik_surumu() is 'STS-175: TETIK FONKSIYONU (hicbir role acik degil). venthub_quote_items degisince etkilenen DRAFT basligin updated_at degerini ilerletir (quote_manual_taslak_guncelle surum kapisi icin); etkilenen baslik draft/requested disindaysa (yayim yarisi) 55000 teklif_kilitli ile islemi geri alir.';
revoke all on function public.quote_items_baslik_surumu() from public, anon, authenticated, service_role;

create or replace trigger trg_quote_items_surum_ekle
  after insert on public.venthub_quote_items
  referencing new table as degisen
  for each statement execute function public.quote_items_baslik_surumu();
create or replace trigger trg_quote_items_surum_guncelle
  after update on public.venthub_quote_items
  referencing old table as eski new table as degisen
  for each statement execute function public.quote_items_baslik_surumu();
create or replace trigger trg_quote_items_surum_sil
  after delete on public.venthub_quote_items
  referencing old table as degisen
  for each statement execute function public.quote_items_baslik_surumu();

-- ═════════════════════════════════════════════════════════════════
-- 4) quote_manual_taslak_olustur(jsonb, jsonb, uuid): YENİ AŞIRI YÜKLEME (eski iki parametreli imza DÜŞMEZ)
-- ═════════════════════════════════════════════════════════════════
create or replace function public.quote_manual_taslak_olustur(p_baslik jsonb, p_kalemler jsonb, p_istek_kimligi uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci   uuid := public.erp_kiracim();
  v_aktor    uuid := (select auth.uid());
  v_b        jsonb;
  v_kalemler jsonb;
  v_teklif   uuid;
  v_adet     int;
  e          jsonb;
  v_yeni     boolean;
  v_gecerli  timestamptz;
  v_sorumlu  uuid;
begin
  -- Kapı ERP yetki sistemindedir: ALAN düzeyi: 'teklif' alanında 'ekle'. Kiracı canlı profilden; çözülemezse ya da yetki NULL/false ise KAPALI.
  -- p_istek_kimligi: bu dosyada YER TUTUCU (hiçbir şey yapmaz; istek kimliği mekanizması STS-173 / Dosya 2).
  if v_aktor is null or v_kiraci is null or not coalesce(public.erp_yetki_alan_k('teklif', 'ekle'), false) then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;

  if p_baslik is null or jsonb_typeof(p_baslik) <> 'object' then
    raise exception 'quote_manual_taslak_olustur: baslik nesne olmali' using errcode = '22023';
  end if;
  if p_kalemler is null or jsonb_typeof(p_kalemler) <> 'array' then
    raise exception 'quote_manual_taslak_olustur: kalemler dizi olmali' using errcode = '22023';
  end if;

  v_b := public.quote_manual_baslik_dogrula(p_baslik, v_kiraci, v_aktor, 'quote_manual_taslak_olustur', true);
  v_kalemler := public.quote_manual_kalem_dogrula(p_kalemler, v_kiraci, 'quote_manual_taslak_olustur');
  v_adet := jsonb_array_length(v_kalemler);
  v_yeni := (v_b ->> 'dal') = 'cari';
  -- Geçerlilik yalnız cari yolunda yazılır (varsayılan 30 gün); eski yolda NULL.
  v_gecerli := case when v_yeni then now() + make_interval(days => coalesce((v_b ->> 'gecerlilik_gun')::int, 30)) else null end;
  v_sorumlu := coalesce((v_b ->> 'sorumlu_id')::uuid, v_aktor);

  -- Başlık: numarasız taslak. quote_no, sent_at ve yayım alanlarına DOKUNULMAZ.
  insert into public.venthub_quotes (tenant_id, source, status, user_id, contact_name, contact_email, contact_phone, currency,
                                     cari_id, yetkili_id, yer_id, teklif_turu, valid_until, sales_project_id, teslim_tarihi, resimleri_gizle)
  values (v_kiraci, 'manual', 'draft', null, v_b ->> 'contact_name', v_b ->> 'contact_email', v_b ->> 'contact_phone', v_b ->> 'currency',
          (v_b ->> 'cari_id')::uuid, (v_b ->> 'yetkili_id')::uuid, (v_b ->> 'yer_id')::uuid, v_b ->> 'teklif_turu', v_gecerli, (v_b ->> 'proje_id')::uuid,
          (v_b ->> 'teslim_tarihi')::date, (v_b ->> 'resimleri_gizle')::boolean)
  returning id into v_teklif;

  -- Sorumlu yazılır (okuma politikası "kendi" kuralını buradan okur). Atayan = açan; aynı işlem, kiracı canlı profilden.
  insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id, atayan)
  values (v_teklif, v_kiraci, v_sorumlu, v_aktor);

  for e in select x.value from jsonb_array_elements(v_kalemler) as x(value) loop
    -- line_total bilerek NULL (şemada kalem tutarı yazan DB işlevi yok; belge hesabı istemcidedir).
    insert into public.venthub_quote_items (quote_id, tenant_id, product_id, product_name, qty, note, unit_price, currency, discount_rate, tax_rate, line_no, group_label, teslim_tarihi)
    values (v_teklif, v_kiraci, (e ->> 'product_id')::uuid, e ->> 'product_name', (e ->> 'qty')::int, e ->> 'note', (e ->> 'unit_price')::numeric, v_b ->> 'currency',
            (e ->> 'discount_rate')::numeric, (e ->> 'tax_rate')::numeric, (e ->> 'line_no')::int, e ->> 'group_label', (e ->> 'teslim_tarihi')::date);
  end loop;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (v_aktor, 'venthub_quotes', v_teklif::text, 'quote_manual_create', null,
          jsonb_build_object('kalem_sayisi', v_adet, 'source', 'manual', 'para', v_b ->> 'currency', 'sorumlu_yazildi', true,
                             'cari_baglandi', v_yeni, 'teklif_turu', v_b ->> 'teklif_turu'),
          'elle teklif taslagi', v_kiraci);

  return v_teklif;
end
$f$;

comment on function public.quote_manual_taslak_olustur(jsonb, jsonb, uuid) is
  'STS-175: quote_manual_taslak_olustur(jsonb, jsonb) ile ayni davranis (kapi erp_yetki_alan_k(teklif, ekle); cari yolu / eski yol; kalem kurallari; denetim satiri) + teslim_tarihi, resimleri_gizle (baslik), teslim_tarihi ve group_label (kalem). p_istek_kimligi YER TUTUCU (STS-173); varsayilani YOK (iki parametreli cagri eski imzaya gider). Ortak ic dogrulayicilari kullanir.';

revoke all on function public.quote_manual_taslak_olustur(jsonb, jsonb, uuid) from public, anon, service_role;
grant execute on function public.quote_manual_taslak_olustur(jsonb, jsonb, uuid) to authenticated;

-- ═════════════════════════════════════════════════════════════════
-- 5) quote_manual_taslak_guncelle: MEVCUT taslağı günceller
-- ═════════════════════════════════════════════════════════════════
create or replace function public.quote_manual_taslak_guncelle(p_teklif uuid, p_baslik jsonb, p_kalemler jsonb, p_beklenen_surum timestamptz, p_istek_kimligi uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci    uuid := public.erp_kiracim();
  v_aktor     uuid := (select auth.uid());
  v_q         public.venthub_quotes%rowtype;
  v_sorumlu   uuid;
  v_yonetici  boolean;
  v_anahtar   text;
  v_baslik_var boolean;
  v_kalem_var  boolean;
  v_dal       text;
  v_etkin     jsonb;
  v_b         jsonb;
  v_kalemler  jsonb;
  v_gecerli   timestamptz;
  v_para      text;
  v_eski_adet int;
  v_yeni_adet int;
  v_idler     uuid[];
  v_fazla     uuid[];
  v_say       int;
  e           jsonb;
  s           bigint;
  v_degisen   text[] := '{}';
  v_coz       boolean := false;
  v_ek        jsonb;
  v_ad        text;
  v_eposta    text;
  v_tel       text;
  v_yetkili   uuid;
  v_mevcut    jsonb;
  v_surum     timestamptz;
begin
  -- Kapı ERP yetki sistemindedir: ALAN düzeyi: 'teklif' alanında 'degistir' ('ekle' DEĞİL). Kiracı canlı profilden; çözülemezse ya da yetki NULL/false ise KAPALI.
  -- p_istek_kimligi: bu dosyada YER TUTUCU (hiçbir şey yapmaz; istek kimliği ve hız sınırı STS-173 / Dosya 2).
  if v_aktor is null or v_kiraci is null or not coalesce(public.erp_yetki_alan_k('teklif', 'degistir'), false) then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;

  if p_teklif is null then
    raise exception 'quote_manual_taslak_guncelle: teklif zorunlu' using errcode = '22023';
  end if;
  -- Sürüm ZORUNLU (ekran, okuduğu updated_at değerini geri yollar; boş gelirse kör yazım olurdu): NULL reddedilir, hiçbir şey yazılmaz.
  if p_beklenen_surum is null then
    raise exception 'quote_manual_taslak_guncelle: beklenen_surum zorunlu (teklifin okunan updated_at degeri)' using errcode = '22023';
  end if;
  if p_baslik is not null and jsonb_typeof(p_baslik) not in ('object', 'null') then
    raise exception 'quote_manual_taslak_guncelle: baslik nesne olmali' using errcode = '22023';
  end if;
  if p_kalemler is not null and jsonb_typeof(p_kalemler) not in ('array', 'null') then
    raise exception 'quote_manual_taslak_guncelle: kalemler dizi olmali' using errcode = '22023';
  end if;
  v_baslik_var := p_baslik is not null and jsonb_typeof(p_baslik) = 'object' and p_baslik <> '{}'::jsonb;
  v_kalem_var := p_kalemler is not null and jsonb_typeof(p_kalemler) = 'array';
  if not v_baslik_var and not v_kalem_var then
    raise exception 'quote_manual_taslak_guncelle: degisiklik yok (baslik alani ya da kalem listesi gerekli)' using errcode = '22023';
  end if;

  -- Değişebilir başlık alanları AÇIK liste (başlıktaki açıklama): sorumlu_id ve başka her anahtar reddedilir.
  if v_baslik_var then
    for v_anahtar in select k from jsonb_object_keys(p_baslik) as k loop
      if v_anahtar not in ('cari_id', 'yetkili_id', 'proje_id', 'yer_id', 'teklif_turu', 'gecerlilik_gun', 'currency', 'contact_name', 'contact_email', 'contact_phone', 'teslim_tarihi', 'resimleri_gizle') then
        raise exception 'quote_manual_taslak_guncelle: baslik alani taninmiyor ya da bu islevle degistirilemez (sorumlu icin quote_sorumlu_ata)' using errcode = '22023';
      end if;
    end loop;
  end if;

  -- Başlık satırı KİLİTLENİR. Gerekçe (ölçüldü 2027-01-01, testte "yarış" kolları): yayım sonrası toplamın kalemlerden sapmasını başlık UPDATE'inin
  -- `status = 'draft'` koşulu önler (for update olmadan da veri korunur). for update'in sağladığı: yayımlayan önce kilitlediyse güncelleme
  -- erken ve anlaşılır bir hata kodu (55000) ile döner; kalem kilidi de bu işlevde yalnız başlık kilidinden SONRA alınır (doğrudan kalem yazan yollar ters sırada kilitler: ayrı kart; bkz. İSTEMCİ SÖZLEŞMESİ, 40P01). Var olmayan ve başka kiracının teklifi AYNI hatayı verir.
  select * into v_q from public.venthub_quotes q where q.id = p_teklif and q.tenant_id = v_kiraci for update;
  if not found then
    raise exception 'quote_manual_taslak_guncelle: teklif bulunamadi' using errcode = 'P0002';
  end if;

  -- Sahiplik (quote_sorumlu_ata ile aynı kural): yönetici (canlı profil admin/super_admin) ya da teklifin SORUMLUSU. Sahipsiz teklifi yalnız yönetici günceller.
  select a.user_id into v_sorumlu from public.venthub_quote_assignments a where a.quote_id = p_teklif and a.tenant_id = v_kiraci;
  select exists (
    select 1 from public.user_profiles up where up.id = v_aktor and up.tenant_id = v_kiraci and up.role in ('admin', 'super_admin')
  ) into v_yonetici;
  if not coalesce(v_yonetici, false) and v_sorumlu is distinct from v_aktor then
    raise exception 'yetkisiz: taslagi yalniz yonetici ya da teklifin sorumlusu degistirir' using errcode = '42501';
  end if;

  if v_q.source <> 'manual' then
    raise exception 'quote_manual_taslak_guncelle: yalniz elle acilan teklif guncellenir' using errcode = '22023';
  end if;
  if v_q.status <> 'draft' then
    raise exception 'quote_manual_taslak_guncelle: yalniz taslak guncellenir (mevcut durum: %)', v_q.status using errcode = '55000';
  end if;

  -- SÜRÜM KONTROLÜ (kilit ALTINDA, for update'ten sonra): okunandan sonra başkası yazdıysa HİÇBİR ŞEY yazılmaz; ayrı tanınır hata PT409 (PostgREST: HTTP 409),
  -- ileti sabit anahtar 'teklif_degisti' (ekran "teklif bu arada degisti, yenileyin" der). Değişiklik-yok erken dönüşünden ÖNCE yapılır.
  if v_q.updated_at is distinct from p_beklenen_surum then
    raise exception 'teklif_degisti' using errcode = 'PT409';
  end if;

  -- İSKONTO (STS-172 indirim dilimine kadar yalnız 0): sessiz olmaz, AYRI kodlu hata (PT422, PostgREST: HTTP 422), sabit ileti anahtarı.
  --   iskonto_henuz_yok   : gelen kalemlerden biri 0 olmayan (0..100 aralığında) iskonto taşıyor (aralık dışı / tip hatası yine 22023: kalem doğrulayıcı).
  --   iskonto_mevcut_kalem: taslakta iskontolu kalem var ve kalem listesi gönderildi (yerinde yazım iskontoyu sessizce sıfırlardı). Kalem göndermeyen güncelleme GEÇER.
  if v_kalem_var then
    if exists (select 1 from jsonb_array_elements(p_kalemler) x(value)
                where jsonb_typeof(x.value) = 'object' and jsonb_typeof(x.value -> 'discount_rate') = 'number'
                  -- sayı olmayan değer numeric'e çevrilmesin: çevirme CASE içinde (planlayıcı sırası garantisi yok)
                  and (case when jsonb_typeof(x.value -> 'discount_rate') = 'number' then (x.value ->> 'discount_rate')::numeric end) <> 0
                  and (case when jsonb_typeof(x.value -> 'discount_rate') = 'number' then (x.value ->> 'discount_rate')::numeric end) between 0 and 100) then
      raise exception 'iskonto_henuz_yok' using errcode = 'PT422';
    end if;
    if exists (select 1 from public.venthub_quote_items i where i.quote_id = p_teklif and i.tenant_id = v_kiraci and coalesce(i.discount_rate, 0) <> 0) then
      raise exception 'iskonto_mevcut_kalem' using errcode = 'PT422';
    end if;
  end if;

  -- ── BAŞLIK: mevcut değerler + istemcinin gönderdikleri = etkin başlık; oluşturmadaki AYNI doğrulayıcıdan geçer ──
  -- İletişim/yetkili/cari YALNIZ ilgili anahtar gönderildiyse yeniden çözülür (v_coz). Yalnız teslim/resim/para/kalem gelirse başlığın kalanı
  -- (contact_*, yetkili_id) dokunulmadan kalır; pasif cari ya da silinmiş yetkili bu düzeltmeyi kilitlemez.
  v_para := v_q.currency::text;
  v_dal := case when v_q.cari_id is not null then 'cari' else 'eski' end;
  if v_dal = 'cari' then
    v_coz := v_baslik_var and (p_baslik ? 'cari_id' or p_baslik ? 'yetkili_id');
    if v_baslik_var and (p_baslik ? 'contact_name' or p_baslik ? 'contact_email' or p_baslik ? 'contact_phone') then
      raise exception 'quote_manual_taslak_guncelle: cari yolundaki teklifte iletisim bilgisi sunucuda cariden/yetkiliden doldurulur, gonderilemez' using errcode = '22023';
    end if;
    if v_baslik_var and p_baslik ? 'cari_id' and lower(coalesce(p_baslik ->> 'cari_id', '')) is distinct from v_q.cari_id::text then
      raise exception 'quote_manual_taslak_guncelle: cari degistirilemez' using errcode = '22023';
    end if;
    v_etkin := jsonb_build_object('cari_id', v_q.cari_id, 'yetkili_id', v_q.yetkili_id, 'proje_id', v_q.sales_project_id, 'yer_id', v_q.yer_id,
                                  'teklif_turu', v_q.teklif_turu, 'currency', v_q.currency, 'teslim_tarihi', v_q.teslim_tarihi, 'resimleri_gizle', v_q.resimleri_gizle);
  else
    v_coz := v_baslik_var and (p_baslik ? 'contact_name' or p_baslik ? 'contact_email' or p_baslik ? 'contact_phone');
    if v_baslik_var and (p_baslik ? 'cari_id' or p_baslik ? 'yetkili_id' or p_baslik ? 'proje_id' or p_baslik ? 'yer_id' or p_baslik ? 'teklif_turu' or p_baslik ? 'gecerlilik_gun') then
      raise exception 'quote_manual_taslak_guncelle: cari yolunda olmayan teklifte cari, yetkili, proje, yer, tur ve gecerlilik alani degistirilemez' using errcode = '22023';
    end if;
    v_etkin := jsonb_build_object('contact_name', v_q.contact_name, 'contact_email', v_q.contact_email, 'contact_phone', v_q.contact_phone,
                                  'currency', v_q.currency, 'teslim_tarihi', v_q.teslim_tarihi, 'resimleri_gizle', v_q.resimleri_gizle);
  end if;
  if v_baslik_var then
    v_ek := p_baslik - 'cari_id';
    -- currency ve gecerlilik_gun için JSON null = "değişmez" (alanı temizlemez; mevcut para birimi korunur, geçerlilik yeniden hesaplanmaz).
    if jsonb_typeof(v_ek -> 'currency') = 'null' then
      v_ek := v_ek - 'currency';
    end if;
    v_etkin := v_etkin || v_ek;
  end if;
  v_b := public.quote_manual_baslik_dogrula(v_etkin, v_kiraci, v_aktor, 'quote_manual_taslak_guncelle', v_coz);
  v_para := v_b ->> 'currency';
  -- v_coz = false: iletişim ve yetkili çözülmedi; sunucudaki mevcut değerler aynen kalır.
  v_ad := case when v_coz then v_b ->> 'contact_name' else v_q.contact_name end;
  v_eposta := case when v_coz then v_b ->> 'contact_email' else v_q.contact_email end;
  v_tel := case when v_coz then v_b ->> 'contact_phone' else v_q.contact_phone end;
  v_yetkili := case when v_coz then (v_b ->> 'yetkili_id')::uuid else v_q.yetkili_id end;

  v_gecerli := v_q.valid_until;
  if v_dal = 'cari' and v_baslik_var and p_baslik ? 'gecerlilik_gun' and jsonb_typeof(p_baslik -> 'gecerlilik_gun') <> 'null' then
    v_gecerli := now() + make_interval(days => (v_b ->> 'gecerlilik_gun')::int);
  end if;

  -- ── KALEMLER (yalnız gönderildiyse): doğrulama yazmadan ÖNCE ──
  if v_kalem_var then
    v_kalemler := public.quote_manual_kalem_dogrula(p_kalemler, v_kiraci, 'quote_manual_taslak_guncelle');
  end if;

  -- Değişen başlık alanlarının ADLARI (değerler denetime yazılmaz).
  -- (dizi eklemede array_append: `text[] || 'metin'` sabiti DİZİ sabiti sanılır ve "malformed array literal" verir; 2027-01-01 ölçümü)
  if (v_b ->> 'currency') is distinct from v_q.currency::text then v_degisen := array_append(v_degisen, 'currency'); end if;
  if v_yetkili is distinct from v_q.yetkili_id then v_degisen := array_append(v_degisen, 'yetkili_id'); end if;
  if (v_b ->> 'proje_id') is distinct from v_q.sales_project_id::text then v_degisen := array_append(v_degisen, 'proje_id'); end if;
  if (v_b ->> 'yer_id') is distinct from v_q.yer_id::text then v_degisen := array_append(v_degisen, 'yer_id'); end if;
  if (v_b ->> 'teklif_turu') is distinct from coalesce(v_q.teklif_turu, 'satis') then v_degisen := array_append(v_degisen, 'teklif_turu'); end if;
  if v_gecerli is distinct from v_q.valid_until then v_degisen := array_append(v_degisen, 'gecerlilik'); end if;
  if (v_b ->> 'teslim_tarihi') is distinct from v_q.teslim_tarihi::text then v_degisen := array_append(v_degisen, 'teslim_tarihi'); end if;
  if (v_b ->> 'resimleri_gizle')::boolean is distinct from v_q.resimleri_gizle then v_degisen := array_append(v_degisen, 'resimleri_gizle'); end if;
  if v_ad is distinct from v_q.contact_name or v_eposta is distinct from v_q.contact_email or v_tel is distinct from v_q.contact_phone then
    v_degisen := array_append(v_degisen, 'iletisim');
  end if;

  -- DEĞİŞİKLİK YOKSA (başlıkta fark yok; kalem gönderilmediyse ya da gönderilen liste mevcutla birebir ve para birimi aynıysa) hiçbir şey yazılmaz:
  -- updated_at ilerlemez, denetim satırı düşmez (quote_sorumlu_ata ile aynı erken dönüş). gecerlilik_gun gönderilirse now()+N her zaman "değişiklik" sayılır.
  if coalesce(array_length(v_degisen, 1), 0) = 0 then
    if not v_kalem_var then
      return jsonb_build_object('teklif_id', p_teklif, 'surum', v_q.updated_at);
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('product_id', i.product_id, 'product_name', i.product_name, 'qty', i.qty, 'unit_price', i.unit_price,
                                                 'tax_rate', i.tax_rate, 'discount_rate', i.discount_rate, 'note', i.note, 'group_label', i.group_label,
                                                 'teslim_tarihi', i.teslim_tarihi, 'line_no', i.line_no)
                                order by i.line_no nulls last, i.created_at, i.id), '[]'::jsonb)
      into v_mevcut
      from public.venthub_quote_items i where i.quote_id = p_teklif and i.tenant_id = v_kiraci;
    if v_mevcut = v_kalemler
       and not exists (select 1 from public.venthub_quote_items i where i.quote_id = p_teklif and i.tenant_id = v_kiraci and i.currency is distinct from v_para) then
      return jsonb_build_object('teklif_id', p_teklif, 'surum', v_q.updated_at);
    end if;
  end if;

  update public.venthub_quotes
     set contact_name = v_ad, contact_email = v_eposta, contact_phone = v_tel,
         currency = v_b ->> 'currency', yetkili_id = v_yetkili, yer_id = (v_b ->> 'yer_id')::uuid,
         teklif_turu = v_b ->> 'teklif_turu', valid_until = v_gecerli, sales_project_id = (v_b ->> 'proje_id')::uuid,
         teslim_tarihi = (v_b ->> 'teslim_tarihi')::date, resimleri_gizle = (v_b ->> 'resimleri_gizle')::boolean
   where id = p_teklif and tenant_id = v_kiraci and status = 'draft' and source = 'manual';
  get diagnostics v_say = row_count;
  if v_say <> 1 then
    raise exception 'quote_manual_taslak_guncelle: baslik yazilamadi (satir eslesmedi)' using errcode = 'P0001';
  end if;

  select count(*)::int into v_eski_adet from public.venthub_quote_items i where i.quote_id = p_teklif and i.tenant_id = v_kiraci;
  v_yeni_adet := v_eski_adet;

  if v_kalem_var then
    -- Sıraya göre YERİNDE güncelleme: mevcut satırlar (line_no, created_at, id) sırasıyla numaralanır; aynı sıradaki satırın kimliği korunur; fazlası silinir, eksiği eklenir.
    select coalesce(array_agg(x.id order by x.line_no nulls last, x.created_at, x.id), '{}'::uuid[]) into v_idler
      from (select i.id, i.line_no, i.created_at from public.venthub_quote_items i where i.quote_id = p_teklif and i.tenant_id = v_kiraci for update) x;
    v_yeni_adet := jsonb_array_length(v_kalemler);

    for e, s in select x.value, x.ordinality from jsonb_array_elements(v_kalemler) with ordinality as x(value, ordinality) loop
      if s <= coalesce(array_length(v_idler, 1), 0) then
        update public.venthub_quote_items i
           set selection_context = case when i.product_id = (e ->> 'product_id')::uuid then i.selection_context else null end,
               -- Ürün değişen satırda önceki ürünün kalem geçerliliği de taşınmaz (selection_context ile aynı kural).
               valid_until = case when i.product_id = (e ->> 'product_id')::uuid then i.valid_until else null end,
               line_total = case when i.qty = (e ->> 'qty')::int and i.unit_price is not distinct from (e ->> 'unit_price')::numeric
                                      and i.discount_rate is not distinct from (e ->> 'discount_rate')::numeric then i.line_total else null end,
               product_id = (e ->> 'product_id')::uuid, product_name = e ->> 'product_name', qty = (e ->> 'qty')::int, note = e ->> 'note',
               unit_price = (e ->> 'unit_price')::numeric, currency = v_para, discount_rate = (e ->> 'discount_rate')::numeric,
               tax_rate = (e ->> 'tax_rate')::numeric, line_no = (e ->> 'line_no')::int, group_label = e ->> 'group_label',
               teslim_tarihi = (e ->> 'teslim_tarihi')::date
         where i.id = v_idler[s::int] and i.quote_id = p_teklif and i.tenant_id = v_kiraci;
      else
        insert into public.venthub_quote_items (quote_id, tenant_id, product_id, product_name, qty, note, unit_price, currency, discount_rate, tax_rate, line_no, group_label, teslim_tarihi)
        values (p_teklif, v_kiraci, (e ->> 'product_id')::uuid, e ->> 'product_name', (e ->> 'qty')::int, e ->> 'note', (e ->> 'unit_price')::numeric, v_para,
                (e ->> 'discount_rate')::numeric, (e ->> 'tax_rate')::numeric, (e ->> 'line_no')::int, e ->> 'group_label', (e ->> 'teslim_tarihi')::date);
      end if;
    end loop;

    if coalesce(array_length(v_idler, 1), 0) > v_yeni_adet then
      v_fazla := v_idler[v_yeni_adet + 1 : array_length(v_idler, 1)];
      delete from public.venthub_quote_items i where i.id = any(v_fazla) and i.quote_id = p_teklif and i.tenant_id = v_kiraci;
    end if;
    v_degisen := array_append(v_degisen, 'kalemler');
  end if;

  -- Başlık para birimi değiştiyse (kalemler gönderilmese de) kalemlerin para birimi AYNI işlemde eşitlenir (yayım kapısı para birimi farkını reddeder).
  update public.venthub_quote_items i set currency = v_para
   where i.quote_id = p_teklif and i.tenant_id = v_kiraci and i.currency is distinct from v_para;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (v_aktor, 'venthub_quotes', p_teklif::text, 'quote_manual_update',
          jsonb_build_object('kalem_sayisi', v_eski_adet, 'currency', v_q.currency::text),
          jsonb_build_object('degisen_alanlar', to_jsonb(v_degisen), 'kalem_sayisi', v_yeni_adet, 'kalem_gonderildi', v_kalem_var, 'currency', v_para),
          'elle teklif taslagi guncelleme', v_kiraci);

  -- Yeni sürüm (başlık UPDATE'i tetikle updated_at'i ilerletti): istemci sonraki kayıtta bunu p_beklenen_surum olarak yollar.
  select q.updated_at into v_surum from public.venthub_quotes q where q.id = p_teklif and q.tenant_id = v_kiraci;
  return jsonb_build_object('teklif_id', p_teklif, 'surum', v_surum);
end
$f$;

comment on function public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid) is
  'STS-175: mevcut elle teklif taslagini gunceller. Kapi icerde: erp_yetki_alan_k(teklif, degistir) (ekle degil), kiraci canli profilden, baslik satiri FOR UPDATE; yalniz source manual ve status draft (baska durumda 55000); yonetici ya da teklifin sorumlusu. p_baslik: yalniz currency, teslim_tarihi, resimleri_gizle; cari yolunda yetkili_id, proje_id, yer_id, teklif_turu, gecerlilik_gun; eski yolda contact_name, contact_email, contact_phone (cari ve sorumlu degismez: sorumlu icin quote_sorumlu_ata). p_kalemler null = degismez, dizi = tam liste (yerinde). Denetim satiri yalniz alan adlari. p_istek_kimligi YER TUTUCU (STS-173). SURUM: p_beklenen_surum ZORUNLU (teklifin okunan updated_at degeri; NULL 22023); uyusmazsa hicbir sey yazilmaz, PT409 ileti teklif_degisti. Donus jsonb {teklif_id, surum}: surum yeni updated_at. ISTEMCI SOZLESMESI: surumu METIN olarak geri yolla; JS Date a cevirme (updated_at mikrosaniyelidir, Date milisaniyede keser: sahte PT409). Iskonto: 0 olmayan gelen kalem PT422 iskonto_henuz_yok; iskontolu mevcut kalem + kalem listesi PT422 iskonto_mevcut_kalem. Hatada 22023, yetkisizde 42501, bulunamazsa P0002, taslak degilse 55000.';

revoke all on function public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid) from public, anon, service_role;
grant execute on function public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid) to authenticated;

-- ═════════════════════════════════════════════════════════════════
-- 6) SON-GUARD (işlem içinde; düşerse yukarıdaki her şey geri sarılır)
-- ═════════════════════════════════════════════════════════════════
do $son$
declare
  v_say int;
  v_md5 text;
  v_imza text;
  v_acik text[] := array['public.quote_manual_taslak_olustur(jsonb, jsonb, uuid)', 'public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid)'];
  v_kapali text[] := array['public.quote_manual_baslik_dogrula(jsonb, uuid, uuid, text, boolean)', 'public.quote_manual_kalem_dogrula(jsonb, uuid, text)', 'public.quote_manual_tarih_coz(jsonb, text, text)', 'public.quote_items_baslik_surumu()'];
begin
  -- Eski imza yerinde ve gövdesi DEĞİŞMEDİ (beklenen karma ön-guard ile aynı).
  select md5(replace(p.prosrc, E'\r', '')) into v_md5 from pg_proc p where p.oid = to_regprocedure('public.quote_manual_taslak_olustur(jsonb, jsonb)');
  if v_md5 is distinct from '72c94f3e3be02e3315acb8b32fbc235b' then
    raise exception 'sts175 son-guard: eski quote_manual_taslak_olustur(jsonb, jsonb) govdesi degismis (md5 %)', v_md5 using errcode = 'P0001';
  end if;
  foreach v_imza in array v_acik || v_kapali loop
    if to_regprocedure(v_imza) is null then
      raise exception 'sts175 son-guard: % yok', v_imza using errcode = 'P0001';
    end if;
    -- PUBLIC (grantee 0), anon ve service_role HİÇBİR işlevde EXECUTE almaz.
    select count(*)::int into v_say from pg_proc p, lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid = to_regprocedure(v_imza) and (a.grantee = 0 or a.grantee = 'anon'::regrole or a.grantee = 'service_role'::regrole) and a.privilege_type = 'EXECUTE';
    if v_say <> 0 then
      raise exception 'sts175 son-guard: % PUBLIC/anon/service_role icin acik', v_imza using errcode = 'P0001';
    end if;
  end loop;
  foreach v_imza in array v_acik loop
    if not has_function_privilege('authenticated', to_regprocedure(v_imza), 'execute') then
      raise exception 'sts175 son-guard: % authenticated icin KAPALI', v_imza using errcode = 'P0001';
    end if;
  end loop;
  foreach v_imza in array v_kapali loop
    if has_function_privilege('authenticated', to_regprocedure(v_imza), 'execute') then
      raise exception 'sts175 son-guard: ic yardimci % authenticated icin ACIK', v_imza using errcode = 'P0001';
    end if;
  end loop;
  -- Üç kolon yerinde.
  select count(*)::int into v_say from information_schema.columns
   where table_schema = 'public' and ((table_name = 'venthub_quotes' and column_name in ('teslim_tarihi', 'resimleri_gizle')) or (table_name = 'venthub_quote_items' and column_name = 'teslim_tarihi'));
  if v_say <> 3 then
    raise exception 'sts175 son-guard: kolon sayisi % (beklenen 3)', v_say using errcode = 'P0001';
  end if;
  -- quote_manual_taslak_guncelle adlı işlev TAM 1 tane (eski 4 parametreli imza bir ortamda kalmışsa sürümsüz kör yazım yolu olurdu).
  select count(*)::int into v_say from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'quote_manual_taslak_guncelle';
  if v_say <> 1 then
    raise exception 'sts175 son-guard: quote_manual_taslak_guncelle sayisi % (beklenen 1)', v_say using errcode = 'P0001';
  end if;
  -- Üç sürüm tetiği yerinde (kalem değişimi başlık sürümünü ilerletir).
  select count(*)::int into v_say from pg_trigger t
   where t.tgrelid = 'public.venthub_quote_items'::regclass and not t.tgisinternal
     and t.tgfoid = 'public.quote_items_baslik_surumu()'::regprocedure and t.tgenabled = 'O'
     and (t.tgtype & 3) = 0  -- ifade düzeyi (ROW biti yok) ve AFTER (BEFORE biti yok)
     and ((t.tgname = 'trg_quote_items_surum_ekle'     and (t.tgtype & 28) = 4  and t.tgnewtable = 'degisen' and t.tgoldtable is null)
       or (t.tgname = 'trg_quote_items_surum_guncelle' and (t.tgtype & 28) = 16 and t.tgnewtable = 'degisen' and t.tgoldtable = 'eski')
       or (t.tgname = 'trg_quote_items_surum_sil'      and (t.tgtype & 28) = 8  and t.tgoldtable = 'degisen' and t.tgnewtable is null));
  if v_say <> 3 then
    raise exception 'sts175 son-guard: surum tetigi sayisi % (beklenen 3)', v_say using errcode = 'P0001';
  end if;
end
$son$;

commit;

-- ═════════════════════════════════════════════════════════════════
-- 7) İKİNCİ İŞLEM: VALIDATE (ADD COLUMN/ADD CONSTRAINT kilidi yukarıda bitti; tarama kilit tutmadan koşar, yazmaları engellemez).
--    Bu işlem düşerse kısıtlar NOT VALID kalır (yeni satırlar yine denetlenir); dosya yeniden koşulabilir.
-- ═════════════════════════════════════════════════════════════════
begin;

alter table public.venthub_quotes validate constraint venthub_quotes_teslim_tarihi_ck;
alter table public.venthub_quote_items validate constraint venthub_quote_items_teslim_tarihi_ck;

commit;
