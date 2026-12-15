# ERP-1b şema planı: cari, yer ve proje (15 Aralık 2026, v2)

> Kart: ALT-307 (ERP-1b migration planı). Sahip: ALTYAPI. Bu belge plandır; migration, test ve betik yazılmadı.
> Yöneten cetveller: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §3 (şema kuralları, ERP-1 satırı) ve §2.9-2.10;
> `docs/standards/migration-safety-standard.md`; `docs/standards/rls-yetki-karari-standard.md` (§1.1, §9);
> `docs/standards/quote-standard.md` (§2 ve §2.5: ERP-2a bağı). Ek olarak okunanlar: `docs/standards/denetim-izi-standard.md` (§1, §6, §7),
> `docs/standards/yeni-site-standard.md` (K13), CLAUDE.md kural 11, 12, 13, 14. Yeni cetvel yazılmaz; kalıcı kurallar PR'da
> `yeni-site-standard.md`'ye satır olarak girer (sahibine haber verilir).
> Önceki çalışma: `docs/plans/erp-1-sema-plani-2026-12-14.md` (§4 ve §8 plan-challenger düzeltmeleri; master kopyası ile
> `origin/altyapi/alt276-erp1` kopyası arasında `diff` boş, 200 satır) ve ERP-1a (#2979, `a1a0a4f4c`,
> `supabase/migrations/20261214083243_erp1a_yetki_ayar.sql`). Bu belge o planın 1b bölümünün yerine geçer; 1a bölümü değişmez.
> Sürümler: v1 = `825f7df0e` (ilk plan). v2 = bu belge: plan-challenger çürütme raporu (düzeltmeyle geçer: 2 engelleyici, 7 önemli, 9 küçük) ve OPS'un 15 Aralık kararları işlendi.
> Durum: v2, ikinci tur plan-challenger (yalnız değişen bölümler) öncesi. Her sayı 15 Aralık 2026 ölçümüne ya da `dosya:satır` kaynağına bağlıdır; ölçülmeyenler §14'te.
> Kapı atfı: `INV-TABLO-ANON-YETKI-1` (dal `altyapi/alt309-tablo-anon-kapisi`; 20261214'ten sonraki her migration'da `create table public.X` ile açılan her tablo aynı dosyada `revoke all on table public.X from public, anon, authenticated` taşır). Bu plandaki dokuz tablonun hepsi bu satırı taşır (§3 madde 3); gereken yetkiler sonradan açıkça grant edilir (§6).

## v1 → v2 değişiklik tablosu

"Satır" sütunu bu belgedeki yeri gösterir. Kısaltmalar: E = engelleyici, O = önemli, K = küçük (çürütme raporu numaraları); OPS-1..8 = OPS'un sekiz kararı (15 Aralık); KK-1..3 = OPS'un ardından gelen üç kesin karar.

| Bulgu | Ne değişti | Satır |
|---|---|---|
| OPS-1 | Müşteri projesi `user_projects`'te kalır. `proje` yalnız ofis projesidir: `kaynak` kolonu, `kod` CHECK dalı, `kullanici_id`, `kaynak_user_project_id`, `unique(tenant_id,id,kaynak)`, `proje_yer.proje_kaynak`, altı müşteri RPC'si, kod ve kullanıcı-kiracı tetiklerinin proje müşteri dalı ve KVKK'daki müşteri projesi silme satırı ÇIKTI | §4.8 s.243; §6 s.304; §7 s.333; §8.2 s.388 |
| OPS-2 | `proje_taraf` yok; taraf tablosu 2a'da kurulur | §11 s.452 |
| OPS-3 | Cari kodu `C-0001`; `cari.ts`, `cari.test.ts`, `__eslik__/cari.json` aynı PR'da uyarlanır (KAPSAM satırı) | §4.1 s.175; §10 madde 6 s.449 |
| OPS-4 | Finans kapısı onaylı: okuma `cari.onayla` ya da `muhasebe.gor`, yazma `cari.onayla` | §5 s.286 |
| OPS-5, O1 | Banka, teminat ve tevkifat finans sınıfında: `tevkifat` `cari`'den `cari_finans`'a; `cari_banka` ve `cari_teminat` sıfır grant + restrictive politika + DEFINER RPC; `cari_kimlik_oku` eklendi; K4 üç tabloyu da kapsar | §5 s.273-296; §4.5 s.228; §4.6 s.234; §6 s.304; K4 s.422 |
| OPS-6 | `cari_dosya` ALT-308 kartıyla gelir | §4.7 s.238 |
| OPS-7 | Denetim izinin saklama süresi OPS-748 (Mevzuat) kararında: planda "karar bekliyor" işareti | §8.1 s.385; §13.2 s.492 |
| OPS-8 | Plandaki sınırlar kalır (200/2000, dizi ve `p_limit` 200); aynı modelin ikinci kez eklenmesi hatadır (kural `proje_kalem` ile 2a'ya gitti) | §13.1 s.476; §4.10 s.269 |
| KK-1 (O2) | `proje.durum`: yalnız `kazanildi`'dan çıkış yasak; `kaybedildi` ve `iptal` yeniden `acik`'a dönebilir. Dayanak: prototipte (`proje.js:21`) kısıt yok, prototip esastır. Tetik ve K7 buna göre; kural 11 atfı kalktı | §4.8 s.259; §7 s.341; K7 s.425 |
| KK-2 (K-1) | `vergi_no` (şahıs carinin TCKN'si) denetim izine IBAN ile aynı mekanizmadan maskeli yazılır (ilk 4 ve son 4 kalır); `maske:iban` ve `maske:vergi_no`; K12 tam TCKN'nin de görünmediğini sınar | §8.1 s.376; §7 s.344-345; K12 s.430 |
| KK-3 (E2) | `proje_kalem` 1b'den çıktı, 2a'ya bırakıldı; `katalog_model` bağımlılığı ve CI taban blokları sadeleşti | §4.10 s.269; §9.2 s.411 |
| E1 | IBAN maskeleme mekanizması tasarlandı: `erp_maske_ilk4_son4`, `denetim_izi_maskeli_yaz`; `denetim_izi_yaz`'a dokunulmaz | §8.1 s.376; §7 s.344-345 |
| O3 | Ağaç döngü tetiğine `pg_advisory_xact_lock`; K6'ya iki bağlantılı kol ve kilit sabotajı | §7 s.340; K6 s.424 |
| O4 | FK destek indeksleri eklendi (yetkili, adres, banka, teminat, `yer.ust_id`, `proje_yer.yer_id`). Aynı mantıkla `cari.kullanici_id` tekil indeksi `(tenant_id, kullanici_id)` yerine `(kullanici_id)`'e alındı (v1'deki sıra FK aramasını karşılamıyordu; çürütme bunu saymamıştı, bu pencerede eklendi, ikinci turda gözden geçirilmeli) | §4.3 s.216; §4.4 s.223; §4.5 s.228; §4.6 s.234; §4.9 s.263; §4.1 s.191 |
| O5 | `fatura_eposta` biçim CHECK'i kalktı (TS ile parite, ';' ile çoklu alıcı); K11 | §4.1 s.190; K11 s.429 |
| O6 | RPC'lerde kiracı süzgeci ve `p_limit` sınırı yazıldı; K2b | §7 s.335, s.346-355; K2b s.420 |
| O7 | KVKK davranış kolu (gerçek gövde, asgari tablolarla); rapor anahtarı `bag_koparilan`; saklama dayanağı OPS-748 | §8.2 s.388; K9 s.427; §9.2 s.411 |
| K-2 | İkinci migration adı `_kvkk_` içermez (`…_erp1b_anonimlestirme_govde.sql`) | §10 madde 1 s.444 |
| K-3 | K16 ve geri alma md5 doğrulaması LF'ye normalize | K16 s.434; §10 madde 4 s.447 |
| K-4 | İkinci migration'da `lock_timeout` ve `statement_timeout` | §3 madde 1 s.155; §10 madde 1 s.444 |
| K-5 | Finans yazma RPC'lerinde `updated_at` karşılaştırması (iyimser kilit), çakışma 40001 | §5 s.298; §7 s.348; K8 s.426 |
| K-6 | Satışçı yeni caride finans alanı yazamaz: ekran ve servis sözleşmesi | §5 s.300 |
| K-7 | §11 madde 1 atfı düzeltildi (e-posta eşleşmesi teklif ↔ hesap içindir; cari için anahtarı 2a seçer) | §11 madde 1 s.461 |
| K-8 | `kod` biçimi 4-9 hane, tetik biçimi `::integer` öncesi doğrular (22003 taşması kapandı) | §4.1 s.175; §7 s.339; K5 s.423 |
| K-9 | `onayla` firma rolünde genel bayrak: bilgi notu | §5 s.294 |
| Bayat yerler | §0, §2, §4.8, §4.9, §6, §7, §8.2, §9 (K3, K8-K11), §13 tek geçişte temizlendi | tüm belge |
| §14 | ERP-1a defteri düzeltildi: doğru defter `public._migration_ledger`; 7/7 fonksiyon gövdesi canlı = repo | §1.1 s.90-91; §14 s.501 |
| Bilgi | `INV-TABLO-ANON-YETKI-1` atfı; `user_projects` açıkları yalnız atıf (ALT-282; genel TRUNCATE hijyeni ALT-309) | başlık s.14; §3 madde 3 s.157; §9.1 s.406; §1.2 `user_projects` satırı s.100 |

## 0. Özet

ERP-1b dokuz tablo ekler: `cari`, `cari_finans`, `cari_yetkili`, `cari_adres`, `cari_banka`, `cari_teminat`, `yer`, `proje`, `proje_yer`.
On dokuz yeni fonksiyon gelir: altı tetik fonksiyonu, bir saf yardımcı (`erp_maske_ilk4_son4`), on bir RPC, bir iç fonksiyon (`erp_kvkk_temizle`) (§7).
Mevcut hiçbir tablo değişmez; değişen tek mevcut nesne `anonymize_user_personal_data` gövdesidir (üç ekleme noktası, KVKK kapsamı, ayrı migration dosyası).
Tüm tablolar ERP-1a kalıbını izler (tenant_id NOT NULL DEFAULT'suz, bileşik FK, RLS + kolon grant, `revoke`, `(select …)` initplan politikası,
CHECK'ler CREATE TABLE içinde, açık ACL'li DEFINER fonksiyonlar, denetim tetiği, geri alma dosyası, CI davranış testi).
Müşteri (site) tarafı bu işte YOKTUR: müşteri projesi `user_projects`'te kalır, `proje` yalnız ofisin Satış Projesidir.

ERP-1 planından bilerek ayrılan yerler (OPS onaylı, 15 Aralık):

| # | ERP-1 planı | Bu plan | Neden (özet) |
|---|---|---|---|
| 1 | Cari finans kolonları `cari` içinde, panel UPDATE grant'inde yok | **`cari_finans` ayrı tablo; `tevkifat` oraya taşındı; `cari_banka` ve `cari_teminat` da aynı sınıfta: istemciye hiçbir grant yok, restrictive yasak politikası, erişim yalnız DEFINER RPC** | Kolon grant'i rol ayıramaz (hepsi `authenticated`); okumayı da gizlemek gerekiyor (§5) |
| 2 | `cari_dosya` tablosu | **Çıkarıldı**, ALT-308 kartıyla gelir | Kovası ve politikası yok; serbest `depo_yolu` başka kiracının dosyasına işaret edebilir (§4.7) |
| 3 | `proje_taraf` tablosu | **Çıkarıldı**; taraf tablosu 2a'da | OPS ERP-2a'da `satis_proje_tarafi` kuracak (§11) |
| 4 | Müşteri projesi `proje.kullanici_id`, iki RPC | **Çıkarıldı**: müşteri projesi `user_projects`'te kalır | OPS kararı; `proje` yalnız ofis (§4.8) |
| 5 | `proje_kalem` | **Çıkarıldı**, 2a'ya | Tek bağı müşteri projesiydi; ofis kalemi 2a teklif kalemleriyle çakışır (§4.10) |
| 6 | Cari kodu `C-0001` | **`C-0001` kesin**; `cari.ts` aynı PR'da uyarlanır | OPS kararı (§10 madde 6) |
| 7 | Tek PR | **İki PR, 1b ikinci** (plan §8 2.11) | Cetvel: her ERP-n ayrı PR ve ayrı Recep sözü (`yeni-site-ortak-temel-2026-12-10.md:280,325-326`); 1a canlıda doğrulandı (§1.1) |
| 8 | `denetim_izi_yaz()` her yeni tabloda | **`cari` ve `cari_banka`'da maskeli ikinci tetik fonksiyonu** | `denetim_izi_yaz` IBAN ve TCKN'yi açık yazar; maskeleme mekanizması yoktu (§8.1) |

## 1. Ölçülen gerçekler

Canlı ölçüm: Supabase MCP `execute_sql`, proje `tnofewwkwlyjsqgwjjga`, 15 Aralık 2026, yalnız SELECT. Master: `9bd094b7d`.

### 1.1 ERP-1a canlıda (1b'nin dayandığı nesneler)

| Ölçüm | Sonuç |
|---|---|
| Yedi 1a tablosu (`erp_sayac`, `tenant_roles`, `role_permissions`, `kullanici_rol`, `tenant_modules`, `firma_ayar`, `kullanici_tercih`) | Hepsi var; RLS açık, FORCE kapalı (`pg_class.relrowsecurity/relforcerowsecurity`) |
| Satır sayıları | `tenants` 1; `tenant_roles` 8 (hepsi `sistem`, firma rolü 0); `tenant_modules` 9; `firma_ayar` 2 (`gorunum`, `genel`); `kullanici_rol` 0; `erp_sayac` 0 |
| Rol çizelgesi (canlı satırlar) | `super_admin` 9 eylem (`kullanici`, `firma_ayar` dahil); `admin` 8 (`firma_ayar` var, `kullanici` yok); `sales` `{gor,ekle,degistir}` modül `{satis,cari,servis}`; `muhasebe` `{gor,ekle,degistir}` modül `{muhasebe}` |
| `user_profiles_role_check` | 7 rol (`muhasebe` yok; 8. sistem rolü `tenant_roles`'ta, `kullanici_rol` ile atanır) |
| `user_profiles` | 3 satır: `super_admin` 2, `user` 1; `tenant_id` varsayılanlı (`NOT NULL DEFAULT`) |
| Fonksiyonlar (imza, güvenlik, ACL) | `erp_kiracim()`, `erp_yetki_k(text,text)`, `erp_eylem_k(text)`, `erp_yetkilerim()`: DEFINER, STABLE, `search_path=""`, EXECUTE yalnız postgres, service_role, authenticated. `erp_yetki_ic(text,text)` DEFINER, `erp_sayac_al(uuid,text)` DEFINER: EXECUTE yalnız postgres. `erp_alan_modul_mu(text,text)` INVOKER, IMMUTABLE: EXECUTE yalnız postgres |
| `has_function_privilege` | `anon`+`erp_yetki_k` false; `authenticated`+`erp_yetki_k`/`erp_eylem_k`/`erp_kiracim` true; `authenticated` ve `service_role`+`erp_sayac_al` false; `authenticated`+`erp_yetki_ic` false |
| `erp_sayac` | restrictive politika sayısı 1; `authenticated` SELECT yok; `erp_sayac_tur_ck` yalnız `cari`, `proje`, `yer` (migration :354); `son integer` (migration :349; `erp_sayac_al` `son + 1`, :329) |
| `firma_ayar_deger_bicim_ck` | `convalidated = true` |
| Uygulanma defteri | Doğru defter `public._migration_ledger` (`name`, `applied_at`): `20261214083243_erp1a_yetki_ayar.sql` 2026-12-14 11:06:32 UTC (bu pencerede SELECT ile ölçüldü). Sıra ada göre değil uygulanma saatine göredir: `20261214114500_k19_stok_adedi_panel_kapali.sql` 14:02, `20261214113311_secim_baglami.sql` 14:07 |
| Fonksiyon gövdeleri | ERP-1a'nın yedi fonksiyonu canlı = repo, md5 7/7 eşit (altyapi-curutucu ölçümü, ALT-307 çürütme raporu, 15 Aralık; bu pencerede yeniden ölçülmedi) |

`supabase_migrations.schema_migrations` bu iş için yanlış defterdir: son sürümü `20260430204538` gösterir ve ERP-1a orada görünmez (iki defter durumu, T073); uygulanma kanıtı yukarıdaki `_migration_ledger` ve nesnelerin varlığıdır.

### 1.2 1b'nin dokunacağı ya da bağlanacağı mevcut nesneler

| Konu | Ölçüm |
|---|---|
| `cari`, `cari_*`, `yer`, `proje`, `proje_yer`, `proje_kalem`, `proje_taraf` | Hiçbiri yok (`information_schema.tables`); adında `cari`, `proje`, `yer` geçen tablolar yalnız `user_projects` ve `project_items` |
| `user_projects`, `project_items` | Müşteri projesi bu iki tabloda KALIR (OPS kararı); 1b dokunmaz ve yeniden kullanmaz. Tablolardaki açıklar (kiracı kolonu yok, kullanıcı başına sınır yok, tablo düzeyi yetkiler) 1b'de kapanmaz: ALT-282; genel TRUNCATE yetki hijyeni ALT-309. Canlıda 1 ve 2 satır |
| `venthub_quotes` | `sales_project_id uuid` ve `party_role text` VAR, `sales_project_id` üzerinde FK YOK; 1 satır, `sales_project_id` dolu satır 0. `source_project_id` → `user_projects(id)` ON DELETE SET NULL. `venthub_quotes` ve `venthub_orders`'ta adında `cari` geçen kolon yok |
| `admin_audit_log` | 11 kolon (`id`, `at`, `actor`, `table_name`, `row_pk`, `action`, `before`, `after`, `comment`, `tenant_id`, `cagiran_kaynak`); politikalar: `insert_v2` (jwt tenant + `is_admin_user()` + actor), `select_v2` (jwt tenant + `is_admin_user()`), `service_role` |
| `is_admin_user()` | INVOKER; JWT `user_role` ya da `app_metadata.user_role` yalnız `admin` ve `super_admin` için true; service_role true (`20260818081500_role_source_single_authority.sql:66-100` okundu). Yani denetim satırlarını yalnız `admin` ve `super_admin` okur; `muhasebe` okuyamaz |
| `denetim_izi_yaz()` | DEFINER, sahibi postgres, `search_path=public, pg_temp`, gövde md5 `b46118fdcbb66253848410facd94e394` (tek gövde tanımı `20260929110000_fiyat_degisiklik_gunlugu.sql:88`); `AFTER INSERT OR DELETE OR UPDATE … FOR EACH ROW`; `row_pk` kolon `id`'den okunur; `atla:<kolon>` yalnız UPDATE farkından eler; INSERT ve DELETE tüm satırı, UPDATE farklı kolonların eski ve yeni değerini AÇIK yazar; maskeleme yoktur; hata yakalayıcı yoktur (fail-closed) |
| Canlı kapı regex'i | `scripts/db/checks/lib/denetim-izi-hukum.mjs:67`: denetim tetiği = adı `^denetim_izi` ile başlayan tetik; fail-closed kolu bu tetiklerin fonksiyon gövdesinde `exception` yakalayıcısı arar |
| `anonymize_user_personal_data(uuid,uuid,boolean)` | DEFINER, `search_path=public`, EXECUTE postgres ve service_role, gövde 5184 karakter, md5 `e78aa5b47c1e2b1a57ce44fd2bfe8413`; tek gövde tanımı `20260816120000_kvkk_data_subject_requests.sql:82-217`; hata yakalayıcısı yoktur (bir ifade düşerse işlem geri alınır); `user_projects` satırlarını SİLER ve sayar; rapor `silinen`, `anonimlestirilen`, `saklanan` bloklarını taşır; gövdenin dokunduğu tablolar: `venthub_orders`, `user_addresses`, `user_invoice_profiles`, `shopping_carts`, `user_projects`, `wizard_selections`, `contact_messages`, `user_profiles`, `data_subject_requests`, `admin_audit_log`, `auth.users` ve `is_admin_user()` |
| Uzantılar, sürüm | `pg_trgm` var; `unaccent` ve `btree_gist` yok; canlı PG 17.6, CI `postgres:16` |
| Stok | `stok_hareket` ve `depo` yok (K19 Adım B inmedi); K19 Adım A migration metninde `anonymize`, `cari`, `proje` geçmiyor (grep sayım 0) |

### 1.3 Kaynak dosyalar (master ve Design-Arsiv; prototip depo dışıdır)

| Kaynak | Ne okundu |
|---|---|
| `apps/site/lib/alan/cari.ts` | `Cari` :61-100, `CariYetkili` :52, `CARI_AYAR0` :156, `cariKod` :170, `bicimHata` :179, `vergiGecerli` :206, `riskTL` :233, `bosCari` :246, `yeniCariAlanlari` :295, `riskKullanimi` :324 |
| `apps/site/lib/alan/cari.test.ts`, `__eslik__/cari.json` | `cariKod` vakaları: `cari.test.ts:60-63` (`C0001`, `C0042`, `C9999`, `C10000`); eşlik dosyası `__eslik__/cari.json:5` `C0001` |
| `apps/site/lib/yetki/**` | Modül ve eylem adları TS'te yok (`roller.ts` yalnız 7 rol ve `PANEL_ROLLERI`); tek kaynak DB (`erp_yetkilerim()`) |
| Prototip `_kart/proje.js` (33 satır) | Yer türleri :9, proje aşamaları :14, taraf rolleri :15, durumlar :21 (geçiş kısıtı yok), `silinir` kuralları :30-31 |
| Prototip `_kart/cari.js`, `kayit.js`, `moduller.js` | Cari alan listeleri :11-18; kod üretimi `kayit.js:23` (önek + `-` + 4 hane: `C-0001`, `P-0001`, `Y-0001`); `moduller.js` ROLLER :39, ALAN_MODUL :42, YETKI :54 |
| `quote-standard.md` §2 | Satış Projesi, muhatap rolleri `isveren / ana_yuklenici / alt_yuklenici / kiraci`; Satış Projesi ≠ `user_projects` (kural 1) |

Kod biçimi çelişkisi KAPANDI (OPS, 15 Aralık): `C-0001`. `cari.ts:169-171`, `cari.test.ts:60-63` ve `__eslik__/cari.json:5` bugün `C0001` biçimini üretiyor ve bekliyor; aynı PR'da uyarlanır (§10 madde 6).

## 2. Girdiler ve kararlar (1b'yi ilgilendirenler)

| Kaynak | Karar | Bu planda nerede |
|---|---|---|
| OPS 14 Aralık | Proje ve yer `satis` modülünün yetkisinde | §6 |
| OPS 14 Aralık (düzeltme) | Cari finans kolonlarını (`risk_limiti`, `blokaj`, `blokaj_neden`, `vade_gun`, `odeme`, `muhasebe_kodu`) yalnız super_admin ve admin DEĞİŞTİRİR; ayrı DEFINER RPC; panel UPDATE grant'inde yok | §5 |
| OPS (ALT-307 emri, 15 Aralık) | Finans kolonlarını super_admin, admin ve muhasebe GÖREBİLİR | §5 (okuma kapısı) |
| OPS-718 | `muhasebe` = `tenant_roles` 8. sistem rolü; `user_profiles_role_check` 7'de kalır | §5, §6 |
| OPS 15 Aralık, karar 1 | Müşteri projesi `user_projects`'te kalır. `proje` yalnız ofis projesidir; `kaynak`, `kod` CHECK dalı, `kullanici_id`, `kaynak_user_project_id` ve altı müşteri RPC'si çıkar. (`yeni-site-ortak-temel-2026-12-10.md` §3'teki "yeniden kullanılmaz" satırı bu karar nedeniyle değişir; PR'da sahibine haber verilir) | §4.8 |
| OPS 15 Aralık, karar 2 | `proje_taraf` yok; taraf tablosu 2a'da kurulur | §11 |
| OPS 15 Aralık, karar 3 | Cari kodu `C-0001`; `cari.ts` ve testleri aynı PR'da bu biçime uyarlanır | §4.1, §10 madde 6 |
| OPS 15 Aralık, karar 4 | Finans kapısı: okuma `cari.onayla` ya da `muhasebe.gor`, yazma `cari.onayla`. Banka, teminat ve tevkifat da finans sayılır | §5 |
| OPS 15 Aralık, karar 5 | `cari_dosya` ayrı kartla gelir: ALT-308 | §4.7 |
| OPS 15 Aralık, karar 6 | Denetim izinin saklama süresi Mevzuat kararıdır (OPS-748): **karar bekliyor** | §8.1, §13 |
| OPS 15 Aralık, karar 7 | IBAN denetim izine maskeli yazılır | §8.1 |
| OPS 15 Aralık, karar 8 | Plandaki sınırlar kalır; aynı model ikinci kez eklenince hata verilir (kural 2a'daki `proje_kalem` içindir) | §4.1 sonu, §4.10 |
| OPS 15 Aralık, kesin 1 | `proje.durum`: yalnız `kazanildi` durumundan çıkış yasak; `kaybedildi` ve `iptal` yeniden `acik`'a dönebilir. Dayanak: prototipte (`proje.js:21`) böyle bir kısıt yok, prototip esastır | §4.8, §7, K7 |
| OPS 15 Aralık, kesin 2 | Şahıs carinin `vergi_no` (TCKN) alanı denetim izine IBAN ile aynı mekanizmadan, maskeli yazılır (ilk 4 ve son 4 karakter kalır); maske argümanı `iban` ve `vergi_no` kolonlarını kapsar | §8.1, K12 |
| OPS 15 Aralık, kesin 3 | `proje_kalem` 1b'den çıkar, 2a'ya bırakılır | §4.10 |
| OPS 15 Aralık | ERP-2a `satis_proje_tarafi.cari_id` için bileşik FK `(tenant_id, cari_id)` → `cari(tenant_id, id)`; `cari`'de `unique(tenant_id, id)` şart | §4.1, §11 |
| Challenger 2.3 | Çağıranı kapalı her fonksiyonda `revoke all … from public, anon, authenticated`; bekçi `anon-definer-yetki.test.ts` | §7, §9 |
| Challenger 2.4 | `kod` hiçbir rolün grant'inde yok; yalnız tetik; verilmiş kodda sayaç `greatest` | §4.1, §7 |
| Challenger 2.5, 2.6 | Panelsiz önce; NULL kiracıda fail-closed | 1a'da `erp_kiracim()` ve `erp_yetki_ic` içinde zaten var; 1b politikaları onlara dayanır, 1b RPC'leri ayrıca NULL kiracıda 42501 verir |
| Challenger 2.8 | `not` ayrılmış sözcük: DB kolonu `aciklama` | §4 |
| Challenger 2.9 | Politikada satır argümanı yok; initplan kalıbı; gölgede 10 bin satır `EXPLAIN ANALYZE` | §6, §9 (K14) |
| Challenger 2.10 | Gölgede `auth.uid()` claim okur | 1a betiği :51-73 kalıbı aynen |
| Challenger 2.12 | Denetim izi; KVKK kapsamı (`anonymize_user_personal_data`, `kullanici_tercih`, `cari.kullanici_id`) | §8 |
| Challenger (düşük) | `sorumlu_id` → `user_profiles(id)`; CHECK kalıbı M1 ile aynı | §4 |
| Çürütme (v1 raporu, 15 Aralık) | E1, E2, O1-O7, K-1..K-9 | Bu belgenin başındaki değişiklik tablosu |

## 3. Ortak kalıp (1a'dan çıkarılan; 1b aynen izler)

1. `set lock_timeout = '5s'; set statement_timeout = '60s'; begin; … commit;` (1a :95-98). **İki migration dosyasının ikisi de bu başlığı taşır** (squawk `require-timeout-settings`; ikinci dosya tek fonksiyon değiştirse bile). `do $guard$` nöbetçisi uygulama anında ACL, tablo sayısı ve RLS durumunu denetler (1a :721-764).
2. Sıra: önce fonksiyonlar, sonra tablolar ve politikalar (politika başvurduğu fonksiyonun var olmasını ister; 1a :62-63).
3. Her tablo: `tenant_id uuid not null` DEFAULT YOK, `tenants(id)` FK; id'li tabloda `unique (tenant_id, id)`; çocuklarda bileşik FK `(tenant_id, parent_id)`; `enable row level security`; **aynı dosyada `revoke all on table public.X from public, anon, authenticated`** (INV-TABLO-ANON-YETKI-1; dokuz tablonun hepsinde); `authenticated`'a yalnız gereken kolonlar için kolon grant'i; anon'a hiçbir şey (1a :56-57).
4. CHECK ve FK'ler `CREATE TABLE` içinde (tablolar bu işlemde yaratılıyor ve boş; INV-MIGRATION-3 yalnız mevcut tabloya `ALTER … ADD CONSTRAINT` için NOT VALID ister, 1a :58-59). Mevcut tabloya kısıt eklenmez.
5. Politikalar `(select public.erp_kiracim())` ve `(select public.erp_yetki_k('<modül>','<eylem>'))` biçiminde; satır argümanı yok (1a :47, emsal `20261103180000_alt146_dsr_insert_initplan.sql`).
6. `created_at`, `updated_at` + `set_updated_at()` tetiği (1a :364-366).
7. Her yeni fonksiyon `security definer`, `set search_path = ''`, tam nitelikli adlar, `revoke all … from public, anon, authenticated, service_role`, çağıranı olan RPC için açık `grant execute … to authenticated` (1a :120-121, :255).
8. Geri alma: ERP-1a geri almayı migration başlığına yorum olarak yazdı (1a :76-91; `scripts/db/geri-alma/` altında dosyası yok). 1b K19 emsalini izler: `scripts/db/geri-alma/<damga>_<ad>.geri-al.sql` (elle, tek işlem, ön-guard, gövde md5 doğrulaması), ayrıca migration başlığında özet.

## 4. Tablolar

Tür sütunundaki `text` alanların her biri: isteğe bağlıysa `check (col is null or btrim(col) <> '')`. Boş dize yerine NULL saklanır; `''` ↔ NULL eşlemesi servis katmanındadır (TS tarafı `''` kullanıyor, `bosCari()` :246-279).
Uzunluk üst sınırları (kısa alan 200, uzun metin 2000 karakter) kaynak değil güvenlik önlemidir; OPS 15 Aralık: sınırlar kalır.

### 4.1 `cari` (kaynak: `cari.ts:61-100`, `cari.js:11-18`)

| Kolon | Tür ve kısıt | Not |
|---|---|---|
| `id` | `uuid` PK `default gen_random_uuid()` | |
| `tenant_id` | `uuid not null`, DEFAULT yok, FK `tenants(id)` | |
| `kod` | `text not null`; `check (kod ~ '^C-[0-9]{4,9}$')` | Yalnız tetik yazar; `unique (tenant_id, kod)`. Dokuz hane üst sınırı `erp_sayac.son integer` (üst sınır 2147483647) taşmasın diye: 9 hane en çok 999999999 verir (K-8) |
| `tur` | `text not null default 'tuzel'`; `in ('tuzel','sahis')` | `cari.ts:64` |
| `unvan` | `text not null`, `btrim <> ''` | |
| `kisa_ad`, `vergi_dairesi`, `sektor`, `web`, `uyari`, `grup`, `etiket`, `aciklama` | `text null` | `aciklama` = TS `not` (challenger 2.8). `grup` fiyat grubu; FK yok (Fiyatlar tablosu karar bekler) |
| `vergi_no` | `text null`; `check (vergi_no ~ '^[0-9]{10,11}$')` | `bicimHata` :182 "kaydı durdurur" (:173-178 yorumu); servis yalnız rakamı saklar (TS boşluklu kabul ediyor). Şahıs carinin TCKN'si burada: denetim izine MASKELİ yazılır (§8.1) |
| `efatura`, `e_irsaliye`, `bayi` | `boolean not null default false` | `e_irsaliye` ve `bayi` yalnız `cari.ts`'de (`cari.js` yok); `cari.ts` daha yeni |
| `senaryo` | `text not null default 'ticari'` | Değer kümesi için kaynak yok, CHECK konmadı (Soru 8) |
| `ana_cari_id` | `uuid null`; bileşik FK `(tenant_id, ana_cari_id)` → `cari(tenant_id, id)`; `check (ana_cari_id <> id)` | Döngü tetiği (§7) |
| `kanal` | `text[] not null default '{}'`; `kanal <@ array['eposta','telefon','whatsapp']` | `cari.js:15` |
| `teslim` | `text null`; `in ('fabrika','depo','santiye')` | `cari.js:16` |
| `roller` | `text[] not null default '{musteri}'`; `roller <@ array['musteri','tedarikci','muteahhit','mekanik','musavir','isletmeci']` | `cari.js:11` |
| `para` | `text not null default 'TRY'`; `in ('TRY','USD','EUR')` | `cari.js:14` |
| `sorumlu_id` | `uuid null`, FK `user_profiles(id)` ON DELETE SET NULL | Kiracı tetiği (§7) |
| `pasif` | `boolean not null default false` | Cari silinmez, pasiflenir; DELETE grant'i yok |
| `fatura_unvan`, `fatura_etiket` | `text null` | `cari.ts` `fatura{}` |
| `fatura_eposta` | `text null`; yalnız genel kural (`btrim <> ''`) ve uzun-metin sınırı (2000); **biçim CHECK'i yok** | `bicimHata` `fatura.eposta`'yı denetlemiyor (yalnız yetkili e-postasını :186); e-faturada ';' ile çoklu alıcı yaygın; CHECK TS'ten sıkı olamaz (O5) |
| `kullanici_id` | `uuid null`, FK `user_profiles(id)` ON DELETE SET NULL; `unique (kullanici_id) where kullanici_id is not null` (kullanıcı tek kiracıya aittir ve kiracı tetiği bunu zorlar; tekil indeks aynı zamanda FK destek indeksidir: v1'deki `(tenant_id, kullanici_id)` sırası `kullanici_id` aramasını karşılamıyordu) | Site müşterisi ↔ cari bağı (ortak temel §3). **Hiçbir panel rolünün INSERT/UPDATE grant'inde yok:** bağlama akışı ERP-2a'dadır (hangi anahtarla eşleşeceği 2a'nın kararı, §11 madde 1); ona kadar yalnız `service_role` yazar. Tekillik sıkı başlar (gevşetmek bir DROP INDEX) |
| `created_at`, `updated_at` | `timestamptz not null default now()` | |

`cari_finans`'a taşınan alanlar (§4.2) bu tabloda YOKTUR: `vade`, `odeme`, `risk`, `blokaj`, `blokaj_neden`, `muhasebe_kodu`, `tevkifat`.
`bakiye` hiçbir tabloda saklanmaz: ekstre bakiyesi ERP-3 ön muhasebesinden türetilir (`riskKullanimi` :324 girdisi); türetilmiş değeri saklamak ikinci kaynak olur.
Benzersizlik: `unique (tenant_id, id)` (ERP-2a bileşik FK'si için şart), `unique (tenant_id, kod)`. `vergi_no` tekil DEĞİL (prototip mükerrerde yalnız uyarır, `cari.js:36 benzer`); mükerrer arama için `(tenant_id, vergi_no) where vergi_no is not null` indeksi.
İndeksler: `(tenant_id, ana_cari_id) where ana_cari_id is not null`, `(sorumlu_id) where sorumlu_id is not null`; `kullanici_id` için yukarıdaki kısmi tekil indeks yeter. Metin arama indeksi bu işte YOK (tablo boş, ölçülecek veri yok; 10 bin satır ölçümünden sonra ayrı iş).

### 4.2 `cari_finans` (kaynak: OPS kararı; `cari.ts` `vade`, `odeme`, `risk`, `blokaj`, `blokajNeden`, `fatura.muhasebeKodu`, `fatura.tevkifat`)

| Kolon | Tür ve kısıt | Not |
|---|---|---|
| `id` | `uuid` PK `default gen_random_uuid()` | Denetim satırı `row_pk` alsın diye (§8.1) |
| `tenant_id`, `cari_id` | `uuid not null`; `unique (tenant_id, cari_id)`; bileşik FK → `cari(tenant_id, id)` ON DELETE CASCADE | 1:1 |
| `vade_gun` | `integer null`; `>= 0` | TS `vade` metin/sayı; `bicimHata` :183 yalnız rakam. 0 = peşin (`cari.ts:238`, `:293`) |
| `odeme` | `text null`; `in ('pesin','havale','cek','senet','kart')` | `cari.js:12` |
| `risk_limiti` | `numeric(18,4) null`; `> 0` | TL cinsinden. NULL = limit yok (`riskTL` :233 sıfır ve geçersizi 0 yani "limit yok" sayar; servis 0 → NULL eşler) |
| `blokaj` | `boolean not null default false` | |
| `blokaj_neden` | `text null` | |
| `muhasebe_kodu` | `text null` | TS `fatura.muhasebeKodu` |
| `tevkifat` | `text null` | TS `fatura.tevkifat`; `cari`'den buraya taşındı (OPS kararı: tevkifat finans sayılır) |
| `created_at`, `updated_at` | `timestamptz not null default now()` | `updated_at` iyimser kilit karşılaştırmasının tek kaynağıdır (§5) |

Satırı `cari` INSERT'inden sonra bir tetik oluşturur (§7); satır yoksa "cari var, finansı yok" durumu doğmaz. İstemci bu tabloyu hiçbir koldan okuyamaz ve yazamaz (§5).

### 4.3 `cari_yetkili` (kaynak: `cari.ts:52`, `cari.js` `yeniYetkili`)

`id`, `tenant_id`, `cari_id` (bileşik FK → `cari`, ON DELETE CASCADE), `ad`, `unvan`, `tel`, `eposta`, `birincil boolean not null default false`, zaman damgaları.
`eposta ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'`; `tel ~ '^[0-9[:space:]()+-]+$' and length(regexp_replace(tel, '[^0-9]', '', 'g')) >= 10` (`bicimHata` :186-187).
`unique (tenant_id, id)`; kısmi tekil `(tenant_id, cari_id) where birincil`; **destek indeksi `(tenant_id, cari_id)`** (O4: kısmi tekil indeks `where birincil` her cari sorgusunu karşılamaz; bileşik FK ve CASCADE tarama ister).
Servis sözleşmesi (ADMIN): birincili değiştirirken önce eskiyi düşürüp sonra yenisini işaretler (kısmi tekil indeks ertelenemez).

### 4.4 `cari_adres`

`id`, `tenant_id`, `cari_id` (CASCADE), `tur` (`fatura`, `sevk`, `santiye`; `cari.js:13`), `ad`, `adres`, `posta_kodu`, `ilce`, `il`, `ulke default 'Türkiye'`, `birincil`, zaman damgaları.
Kısmi tekil `(tenant_id, cari_id) where birincil` (cari başına tek birincil: `cari.js` `sehir()` birincili ya da ilkini alır; tür başına birincil için kaynak yok, Soru 8); **destek indeksi `(tenant_id, cari_id)`** (O4).

### 4.5 `cari_banka` (finans sınıfı: istemciye grant yok, §5)

`id`, `tenant_id`, `cari_id` (CASCADE), `banka`, `sube`, `iban` (`char_length <= 34`, ISO 13616 üst sınırı; sağlama toplamı doğrulaması yok, TS'te de yok), `para` (3 değer), `birincil`, zaman damgaları.
Kısmi tekil `(tenant_id, cari_id) where birincil`; **destek indeksi `(tenant_id, cari_id)`** (O4). IBAN tablodaki satırda TAM saklanır (ödeme için gerekir) ve yetkili RPC çağıranına tam döner; maskeleme yalnız denetim izindedir (§8.1).
Satıra yalnız RPC ile erişilir (§7): birincili RPC kendisi düşürüp yenisini işaretler (aynı işlemde).

### 4.6 `cari_teminat` (finans sınıfı: istemciye grant yok, §5)

`id`, `tenant_id`, `cari_id` (CASCADE), `tur` (`cek`, `senet`, `mektup`, `nakit`, `ipotek`; `cari.js:18`), `tutar numeric(18,4) null check (tutar is null or tutar >= 0)`, `para` (3 değer), `vade date null`, `aciklama` (TS `not`), zaman damgaları. **Destek indeksi `(tenant_id, cari_id)`** (O4; v1'de bu tabloda hiç indeks yoktu).

### 4.7 Çıkarılan: `cari_dosya` (ALT-308)

ERP-1 planında vardı (`depo_yolu text`, `yukleyen_id`). Prototipte yalnız `dosyalar: []` var (`cari.js:17`); depolama kovası ve politikası bu işte yok. Kova olmadan tablo yalnız serbest bir yol alanıdır: bir kullanıcı başka kiracının nesne yolunu kendi kaydına yazabilir ve ileride o yoldan imzalı adres üreten ilk kod başka kiracının dosyasını verir.
OPS kararı: ayrı kartla gelir (ALT-308); `check (depo_yolu like tenant_id::text || '/%')` ve kova politikası o kartın kapsamıdır.

### 4.8 `proje` (kaynak: `proje.js:14-21`; yalnız ofis Satış Projesi)

Müşterinin yaşayan proje listesi `user_projects`'te kalır (OPS kararı); bu tablo yalnız ofisin Satış Projesidir (`quote-standard.md` §2). `kaynak`, `kullanici_id`, `kaynak_user_project_id` kolonları ve müşteri RPC'leri yoktur.

| Kolon | Tür ve kısıt | Not |
|---|---|---|
| `id`, `tenant_id` | uzun kalıp (§3) | `unique (tenant_id, id)` (ERP-2a bileşik FK'si için) |
| `kod` | `text not null`; `check (kod ~ '^P-[0-9]{4,9}$')` | `unique (tenant_id, kod)`. Yalnız tetik yazar; her satır koda sahiptir |
| `ad` | `text not null`, `btrim <> ''` | |
| `aciklama` | `text null` | prototip `not` |
| `asama` | `text not null default 'ihale'`; `in ('ihale','tasarim','uygulama','tamamlandi')` | `proje.js:14`. Evredir, geri gidebilir (kısıt yok) |
| `durum` | `text not null default 'acik'`; `in ('acik','kazanildi','kaybedildi','iptal')` | `proje.js:21`. Geçiş tetiği (§7): yalnız `kazanildi`'dan çıkış yasak |
| `sorumlu_id` | `uuid null`, FK `user_profiles(id)` ON DELETE SET NULL | Kiracı tetiği (§7) |
| `kapanis` | `date null` | |
| `created_at`, `updated_at` | | |

**Durum kuralı (OPS 15 Aralık, kesin):** `kazanildi`'dan başka duruma geçiş yasaktır. `kaybedildi` ve `iptal` yeniden `acik`'a dönebilir; yanlış girilmiş bir sonuç düzeltilebilir. Dayanak: prototipte (`proje.js:21`) durum geçişi kısıtı yoktur ve prototip esastır. CLAUDE.md kural 11 sipariş ve iade durumları içindir, proje durumuna uygulanmaz. Kuralın sonucu olan kenarlar (örneğin `kaybedildi` → `kazanildi`, `iptal` → `kaybedildi`) yasak değildir; daraltmak için tetik geçiş tablosuna satır eklenir. Yeniden açılan projeye yeni teklif açılabilirliği 2a'nın kuralıdır (§11).
İndeksler: `(tenant_id, durum)`, `(sorumlu_id) where sorumlu_id is not null`.
Silme: **1b'de `proje` için hiçbir istemci rolüne DELETE grant'i yok.** Prototip kuralı "teklifi olan proje silinmez" (`proje.js:30`) teklif bağı gelmeden uygulanamaz (`venthub_quotes.sales_project_id` üzerinde FK yok, §1.2); silme yerine `durum = 'iptal'` kullanılır. ERP-2a FK'yi `ON DELETE RESTRICT` kurunca silme açılması ayrı karardır.

### 4.9 `yer` ve `proje_yer` (kaynak: `proje.js:9-13`)

`yer`: `id`, `tenant_id`, `kod` (`Y-0001` biçimi; `check (kod ~ '^Y-[0-9]{4,9}$')`, tetik), `ad not null`, `tur` (`avm`, `otel`, `restoran`, `ofis`, `hastane`, `fabrika`, `konut`, `okul`, `diger`), `ust_id` (bileşik FK `(tenant_id, ust_id)` → `yer(tenant_id, id)` ON DELETE RESTRICT; `check (ust_id <> id)`; döngü tetiği), `il`, `ilce`, `adres`, `aciklama`, zaman damgaları. `unique (tenant_id, id)`, `unique (tenant_id, kod)`; **destek indeksi `(tenant_id, ust_id) where ust_id is not null`** (O4: RESTRICT denetimi ve ağaç sorgusu).
Silme: `proje.js:31` "içinde yer ya da projesi olan yer silinmez": `ust_id` kendi FK'si ve `proje_yer.yer_id` FK'si RESTRICT; DELETE grant'i `satis` `sil` eylemine bağlı (§6).
`proje_yer`: `id` (denetim satırı `row_pk` alsın diye), `tenant_id`, `proje_id` (bileşik FK → `proje(tenant_id, id)`, ON DELETE CASCADE), `yer_id` (bileşik FK → `yer`, RESTRICT), `unique (tenant_id, proje_id, yer_id)` (proje bazlı aramayı karşılar); **destek indeksi `(tenant_id, yer_id)`** (O4: `yer` silinirken RESTRICT denetimi taranmasın).

### 4.10 Çıkarılan: `proje_kalem` (2a'ya)

OPS 15 Aralık: `proje_kalem` 1b'den çıkar, 2a'ya bırakılır. Gerekçe (çürütme E2): v1'deki tek bağı müşteri projesine (`proje_kaynak = 'musteri'` bileşik FK) ve tek erişimi müşteri RPC'lerine dayanıyordu; ikisi de çıktı. Ofis projesinin kalemi 2a'daki teklif kalemleriyle çakışır; iki kalem tablosu açılmaz, kalem kavramını 2a kurar. Müşteri projesinin kalemleri `project_items`'ta kalır (ALT-282 kapsamı, yalnız atıf). Sonuçları: 1b `katalog_model` ve `katalog_*` tablolarına bağımlı DEĞİLDİR; CI taban blokları o kadar küçülür (§9.2). 2a planı için not (kural değil, hatırlatma): aynı modelin aynı projeye ikinci kez eklenmesi OPS kararıyla hatadır (adet toplanmaz).

## 5. Finans verisinin gizlenmesi: seçenekler ve karar

İstenen: finans verisini yalnız super_admin, admin ve muhasebe görsün; yalnız super_admin ve admin değiştirsin (OPS 14-15 Aralık). Finans verisi: `cari_finans` satırı (vade, ödeme, risk limiti, blokaj, blokaj nedeni, muhasebe kodu, tevkifat), `cari_banka` ve `cari_teminat` (OPS 15 Aralık: banka, teminat ve tevkifat finans sayılır).

| Seçenek | Çalışır mı | Gerekçe |
|---|---|---|
| (a) `cari` kolonlarında kolon grant'i | **Hayır, tek başına** | Postgres grant'i rol bazlıdır; super_admin, admin, sales, muhasebe hepsi `authenticated`'dır (challenger 2.1). Grant'i `authenticated`'dan kaldırırsan admin de okuyamaz. Ek olarak kolon grant'li tabloda `select *` hata verir; liste ekranları açık kolon listesine mecbur kalır |
| (b) Ayrı tablo + okuma/yazma RLS politikası (RPC'siz) | Çalışır | RLS satır gizler, finans satırı yetkisize görünmez. Ama OPS kararı DEFINER RPC diyor; ayrıca bir ileri politika hatası (permissive `using (true)`) bütün finansı açar |
| **(c) Ayrı tablo + istemciye SIFIR grant + restrictive yasak politikası + yalnız DEFINER RPC** | **Seçilen** (`cari_finans`, `cari_banka`, `cari_teminat`) | OPS kararına uyar; ERP-1a'nın `erp_sayac` kalıbıyla aynı ve ALT-173 bekçisi (`restrictive-izin-listesi.test.ts`) zaten bu sınıfı sınıyor. İleride biri yanlışlıkla permissive politika ya da grant eklese bile restrictive `false` tutar. Bedel: liste ekranında finans verisi görmek RPC çağrısıdır |
| (d) `security_invoker` görünüm | Hayır | Görünüm de aynı rolle çalışır; satır içi rol ayrımı yoktur |

v1'de banka ve teminat için (b) benimsenmişti ve cari_finans için (b) reddedilen gerekçe onlar için de geçerliydi; çürütme O1 bunu yakaladı, v2 üç tabloyu da (c)'ye taşır.

**Karar kapıları** (DEFINER RPC içinde, ERP-1a fonksiyonlarını çağırarak; yeni karar fonksiyonu yok):

| İşlem | Kapı | 1a tohumuna göre kimler |
|---|---|---|
| Okuma | `erp_yetki_k('cari','onayla') or erp_yetki_k('muhasebe','gor')` | super_admin, admin (ikisinde `cari` modülü ve `onayla` var); `muhasebe` rolü (`muhasebe` modülünde `gor`); firma rolü yalnız `onayla` eylemi ve cari'ye eşlenen alanda `g` taşıyorsa ya da `fatura` alanında `g` varsa. `sales`, `moderator`, `warehouse`, `viewer`, `user`: hayır |
| Yazma | `erp_yetki_k('cari','onayla')` | super_admin, admin; muhasebe YAZAMAZ (14 Aralık düzeltmesi: Cari'ye giremez); firma rolü yalnız `onayla` eylemi tanımlıysa |

Neden `onayla`: prototipte `onayla` ve `maliyet` yalnız super_admin ve admin'dedir (`moduller.js:52-54` yorumu ve YETKI tablosu); risk limiti, vade, blokaj ve banka hesabı iç onay sınıfı bir karardır. Neden okumada `muhasebe.gor` ile birleşim: muhasebe rolünün `cari` modülü yoktur, ama finans verisini görmesi istendi; paket kapısı için de `cari` modülü açık olmayan kiracıda super_admin'in `onayla` kolu çalışmaz, `muhasebe` kolu çalışır.
**K-9 (bilgi):** `onayla` firma rolünde modülden bağımsız genel bir eylem bayrağıdır; kapı yalnız rolün `cari`'ye eşlenen bir alanı görebilmesini ister (`erp_yetki_ic` firma dalı: 1a :222-250, `onayla` kolu :238-250). Bir firma rolüne örneğin teklif onayı için `onayla` verilir ve rol cari alanını görürse o rol risk limiti, blokaj, vade ve banka hesabını da yazabilir. OPS kararı (finans kapıları onaylı) bunu kabul eder: firma rolüne `onayla` bilinçli bir iç onay yetkisidir.

**`cari` kimliği ve muhasebe:** muhasebe `cari` tablosuna giremediği için finans RPC'leri satırın sahibini kendi dönüşünde taşır (`kod`, `unvan`). Banka ve teminat listesinde satırın hangi cariye ait olduğunu bilmek için ayrıca `cari_kimlik_oku(p_cari_idler)` RPC'si eklendi (finans okuma kapısı; yalnız `cari_id`, `kod`, `unvan` döner; ham `cari` satırı dönmez). Vergi no, vergi dairesi ve adres ERP-3 fatura servisinin işidir (DEFINER, ERP-3 kapsamı).

**Eşzamanlılık (K-5):** finans yazma RPC'leri (`cari_finans_yaz`, `cari_banka_yaz`, `cari_teminat_yaz`) çağıranın okuduğu `updated_at` değerini `p_beklenen` olarak ister; satırın güncel `updated_at`'i farklıysa güncelleme yapılmadan çakışma hatası (SQLSTATE 40001) verilir. Böylece iki yetkilinin aynı karta eşzamanlı yazması sessizce üst üste binmez. 40001 1a hata sözlüğünde yoktur; bu plan önerisidir (§7).

**Satışçı ve yeni cari (K-6, ekran sözleşmesi):** satışçı (`sales`) yeni cari açabilir ama finans alanı yazamaz; satır `erp_cari_finans_tohumu` ile ayar değerlerinden (vade 30, ödeme havale; `CARI_AYAR0` :156) doğar. Bu yüzden `cari.ts` `yeniCariAlanlari` :295'in "verilen vade ve ödeme korunur" davranışı satışçı yolunda DB tarafından yok sayılır. Sözleşme (kod bu işin dışında, ADMIN/URUN): yeni-cari formu vade, ödeme, risk, blokaj, muhasebe kodu ve tevkifat alanlarını yalnız finans okuma/yazma yetkisi taşıyana gösterir; satışçıda gizli; `Cari` TS tipi (finans alanları, `bankalar`, `teminatlar`) üç kaynaktan (satır, finans RPC'si, banka ve teminat RPC'si) yetkiye göre birleşir, yetkisizde eksik alanlar boş kalır.

Satışçının blokajı bilmesi gerekir (teklif hazırlarken uyarı): yalnız `blokaj` bayrağını döndüren `cari_blokaj_mi(p_cari_id)` RPC'si `cari.gor` yetkisiyle açılır (başka finans alanı dönmez). Risk karar mantığı (`riskKullanimi` :324) ERP-2a/3'te sunucuda DEFINER fonksiyonla koşar ve istemciye yalnız karar döner; `cari_finans` ham değeri satışçıya gitmez.

## 6. Politikalar ve kolon grant'leri

Ortak ilk koşul her politikada: `tenant_id = (select public.erp_kiracim())`. `erp_kiracim()` panelsiz (`user`), oturumsuz ve profilsiz çağıran için NULL döner, yani müşteri hiçbir ERP tablosunda satır görmez (1a :105-121).
`X(m,e)` = `(select public.erp_yetki_k('m','e'))`. İstemci DELETE ve TRUNCATE hiçbir tabloda grant edilmez, aksi yazılmadıkça.

| Tablo | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `cari` | `X(cari,gor)` | `X(cari,ekle)` | `X(cari,degistir)` | yok (pasiflenir) |
| `cari_finans`, `cari_banka`, `cari_teminat` | grant yok | grant yok | grant yok | grant yok; her birinde restrictive `for all to anon, authenticated using (false) with check (false)` (üç politika) |
| `cari_yetkili`, `cari_adres` | `X(cari,gor)` | `X(cari,ekle)` | `X(cari,degistir)` | `X(cari,degistir)` (kartı düzenlerken satır çıkarmak; `sil` eylemi varlık silmedir) |
| `yer` | `X(satis,gor)` | `X(satis,ekle)` | `X(satis,degistir)` | `X(satis,sil)` (FK RESTRICT içindekini korur) |
| `proje` | `X(satis,gor)` | `X(satis,ekle)` | `X(satis,degistir)` | yok (§4.8) |
| `proje_yer` | `X(satis,gor)` | `X(satis,ekle)` | yok (sil-ekle) | `X(satis,degistir)` |

Üç finans tablosunda politika yalnız restrictive yasaktır; erişim RPC kapılarıyla (§5) yürür. Bu üç tabloda tablo grant'i ve permissive politika YOKTUR (1a `erp_sayac` kalıbı).

**Kolon grant'leri** (`authenticated`'a; yazılmayan kolon grant dışıdır):

| Tablo | INSERT kolonları | UPDATE kolonları |
|---|---|---|
| `cari` | `tenant_id, tur, unvan, kisa_ad, vergi_dairesi, vergi_no, efatura, senaryo, e_irsaliye, bayi, sektor, web, ana_cari_id, kanal, teslim, uyari, roller, grup, para, sorumlu_id, etiket, aciklama, pasif, fatura_unvan, fatura_eposta, fatura_etiket` | aynı liste, `tenant_id` hariç. **`id`, `kod`, `kullanici_id`, zaman damgaları grant dışı; `tevkifat` bu tabloda yok (finans)** |
| `cari_yetkili` | `tenant_id, cari_id, ad, unvan, tel, eposta, birincil` | `ad, unvan, tel, eposta, birincil` |
| `cari_adres` | `tenant_id, cari_id, tur, ad, adres, posta_kodu, ilce, il, ulke, birincil` | `tur, ad, adres, posta_kodu, ilce, il, ulke, birincil` |
| `yer` | `tenant_id, tur, ad, ust_id, il, ilce, adres, aciklama` | `tur, ad, ust_id, il, ilce, adres, aciklama` |
| `proje` | `tenant_id, ad, aciklama, asama, sorumlu_id, kapanis` | `ad, aciklama, asama, durum, sorumlu_id, kapanis` (**`kod` grant dışı**) |
| `proje_yer` | `tenant_id, proje_id, yer_id` | yok |

Müşteri (`user` rolü) bu tablolara doğrudan erişmez ve 1b'de müşteriye açık hiçbir RPC yoktur.

## 7. Fonksiyonlar, tetikler ve ACL

Hepsi `security definer` (aksi belirtilmedikçe), sahibi postgres, `set search_path = ''`, tam nitelikli adlar. "Kimseye açık değil" = `revoke all … from public, anon, authenticated, service_role`. Her RPC işe `v_kiraci := public.erp_kiracim()` ile başlar; NULL ise 42501 (fail-closed), tüm sorgular `tenant_id = v_kiraci` süzgeçlidir (DEFINER RLS'i atlar; ALT-136 emsali). Kimlik dizisi alan RPC'lerde dizi boyutu 1..200 dışında ya da NULL ise 22023 (200: kaynaksız sınır, OPS: kalır).

| Fonksiyon | Tür | Ne yapar | ACL |
|---|---|---|---|
| `erp_kod_tetigi()` | tetik: BEFORE INSERT ve BEFORE UPDATE OF kod, `cari`, `yer`, `proje` (`tg_argv[0]` = tur) | INSERT'te `kod` boşsa `erp_sayac_al(tenant_id, tur)` ile `C-0001`, `P-0001`, `Y-0001` biçiminde üretir. Kod verilmişse (yalnız service_role içe aktarımı): **önce biçimi doğrular** (`^[CPY]-[0-9]{4,9}$`; bozuksa 23514; BEFORE tetik CHECK'ten önce çalıştığı için sayıya çevirme kontrolsüz yapılsaydı 10+ haneli koddan 22003 taşması doğardı, K-8), sonra sayacı `greatest(son, koddaki sayı)` yapar. Çağıran uygulama kullanıcısıysa (`auth.uid()` dolu) `new.tenant_id = erp_kiracim()` değilse sayaca dokunmadan 42501 verir (BEFORE tetik WITH CHECK'ten önce çalışır; başka kiracının sayaç satırı kilitlenmesin; K5'te ölçülecek varsayım). UPDATE'te `kod` değişirse hata | kimseye açık değil |
| `erp_agac_dongu_kapisi()` | tetik: BEFORE INSERT/UPDATE OF `ana_cari_id` (`cari`), `ust_id` (`yer`) | Üst değer NULL değilse önce `pg_advisory_xact_lock(hashtextextended(new.tenant_id::text \|\| ':' \|\| tg_table_name \|\| ':agac', 0))` alır (READ COMMITTED'de A.ust=B ve B.ust=A yazan iki işlemin birbirini görmeden geçmesini engeller; kilit işlem sonuna kadar sürer; tablo adı anahtarda, `cari` ve `yer` ağaçları birbirini bekletmez). Sonra özyinelemeli CTE ile atalarda kendisi var mı bakar; varsa 23514. Dinamik SQL yok, iki dal | kimseye açık değil |
| `erp_proje_durum_tetigi()` | tetik: BEFORE UPDATE, `proje` | `durum`: eski değer `kazanildi` iken yeni değer farklıysa reddeder (23514); diğer tüm geçişler serbesttir (KK-1). `tenant_id` değişimi reddedilir | kimseye açık değil |
| `erp_kullanici_kiraci_kapisi()` | tetik: BEFORE INSERT/UPDATE, `cari` (`sorumlu_id`, `kullanici_id`), `proje` (`sorumlu_id`) | Verilen kullanıcı `user_profiles.tenant_id` ile satırın kiracısında değilse 23514. `user_profiles`'a `unique(tenant_id,id)` eklenemediği için (dokunulmaz) FK yerine tetik | kimseye açık değil |
| `erp_cari_finans_tohumu()` | tetik: AFTER INSERT, `cari` | `cari_finans` satırını `firma_ayar` `cari` alanındaki `vade` ve `odeme` ile, yoksa `CARI_AYAR0` değerleriyle (`cari.ts:156`: vade 30, odeme havale) açar. Bozuk ayar değeri hata değil, sabit değere düşer (cari açılışı ayar yüzünden durmaz) | kimseye açık değil |
| `erp_maske_ilk4_son4(p_deger text)` | saf yardımcı: SQL, IMMUTABLE, SECURITY INVOKER (DEFINER kuralının tek istisnası; 1a `erp_alan_modul_mu` emsali) | Boşlukları siler, büyük harfe çevirir; NULL → NULL; 8 karakter ve altı → hepsi `*`; aksi hâlde ilk 4 + `*` tekrarı + son 4 (26 haneli IBAN'da 18 yıldız, 11 haneli TCKN'de 3 yıldız) | kimseye açık değil (yalnız aşağıdaki tetik fonksiyonu çağırır) |
| `denetim_izi_maskeli_yaz()` | tetik: AFTER INSERT OR UPDATE OR DELETE, `cari` (`maske:vergi_no`), `cari_banka` (`maske:iban`) | §8.1. Adı `denetim_izi_` ile başlar; tetik adları `denetim_izi_cari`, `denetim_izi_cari_banka` (canlı kapının `^denetim_izi` regex'i) | kimseye açık değil |
| `cari_finans_oku(p_cari_idler uuid[])` | RPC | `(cari_id, kod, unvan, vade_gun, odeme, risk_limiti, blokaj, blokaj_neden, muhasebe_kodu, tevkifat, updated_at)` döner. Kapı: finans okuma (§5). Yalnız çağıranın kiracısındaki cariler döner; başka kiracının kimliği sessizce 0 satırdır (varlık sızdırmaz) | `grant execute … to authenticated` |
| `cari_finans_liste(p_limit integer, p_sonra_kod text)` | RPC | Aynı kolonlar; `kod` sırasıyla (`collate "C"`, anahtar kümeli sayfalama; sıra sayısal değil sözlüksel: `C-10000`, `C-9999`'dan önce gelir ve bu tutarlıdır). `p_limit` NULL, 1'den küçük ya da 200'den büyükse 22023. Kiracı süzgeci zorunlu. Muhasebe rolünün cari listesine girememesi yüzünden finans listesinin kendisidir | authenticated |
| `cari_finans_yaz(p_cari_id uuid, p_beklenen timestamptz, p_vade_gun integer, p_odeme text, p_risk_limiti numeric, p_blokaj boolean, p_blokaj_neden text, p_muhasebe_kodu text, p_tevkifat text)` | RPC | Tüm finans formunu tek birim olarak yazar (NULL = alanı boşalt); kapı: `cari.onayla`; değer doğrulamaları RPC içinde de (CHECK'in yanında, böylece ihlal PG günlüğüne satır dökmeden 22023 olur); `cari_finans.updated_at <> p_beklenen` ise 40001; cari yok ya da başka kiracıda ise P0002; güncellenen satırı döner. Denetim tetiği değişikliği `admin_audit_log`'a yazar | authenticated |
| `cari_blokaj_mi(p_cari_id uuid)` | RPC | Yalnız `boolean`; kapı: `cari.gor`; cari bu kiracıda yoksa NULL | authenticated |
| `cari_kimlik_oku(p_cari_idler uuid[])` | RPC | `(cari_id, kod, unvan)`; kapı: finans okuma; yalnız çağıranın kiracısı | authenticated |
| `cari_banka_oku(p_cari_id uuid)` | RPC | `(id, banka, sube, iban, para, birincil, updated_at)`; kapı: finans okuma; IBAN tam döner | authenticated |
| `cari_banka_yaz(p_cari_id uuid, p_id uuid, p_beklenen timestamptz, p_banka text, p_sube text, p_iban text, p_para text, p_birincil boolean)` | RPC | `p_id` NULL ise ekler, dolu ise günceller (`p_beklenen` zorunlu, uyuşmazlık 40001); kapı: `cari.onayla`; `p_birincil` ise aynı işlemde cari'nin diğer birincilini düşürür; IBAN uzunluğu ve para değeri RPC içinde de doğrulanır | authenticated |
| `cari_banka_sil(p_id uuid)` | RPC | Satırı siler; kapı `cari.onayla`; satır yoksa ya da başka kiracıda ise P0002 | authenticated |
| `cari_teminat_oku`, `cari_teminat_yaz`, `cari_teminat_sil` | RPC (üç) | Banka üçlüsüyle aynı sözleşme (`tur`, `tutar`, `para`, `vade`, `aciklama`; birincil yok) | authenticated |
| `erp_kvkk_temizle(p_user_id uuid, p_dry_run boolean)` | iç | §8.2 | kimseye açık değil (yalnız `anonymize_user_personal_data` çağırır) |

Hata kodları 1a ile aynı sözlük: yetki 42501, geçersiz girdi 22023, kayıt yok P0002, boş zorunlu argüman 22004; **ek (bu plan önerisi): eşzamanlı değişiklik çakışması 40001.**
Yeni tablolar için tetikler: `set_updated_at` (hepsi), denetim tetiği (§8.1: `cari` ve `cari_banka` maskeli, diğer yedi tabloda `denetim_izi_yaz()`), kod, ağaç, durum, kullanıcı-kiracı, finans tohumu.
`anon-definer-yetki.test.ts`'e (`anon-definer-yetki.test.ts:341-342` yorumu: "ERP-1a'da tetik fonksiyonu YOK … ERP-1b'de gelir ve o PR bu listeye eklenir") altı tetik fonksiyonu, bir yardımcı, on bir RPC ve `erp_kvkk_temizle` kolları eklenir: `anon` ve `PUBLIC` EXECUTE false; tetik, yardımcı ve iç fonksiyonlarda `authenticated` ve `service_role` da false; RPC'lerde `authenticated` true.

## 8. Denetim izi ve KVKK

### 8.1 Denetim izi

Cetvel `denetim-izi-standard.md` §1: veriyi kim değiştirirse değiştirsin değişiklik `admin_audit_log`'a düşer ve düşmediği hâl kırmızıdır.
Hedef tablo ölçüldü (§1.2): mevcut `admin_audit_log` yeterli; yeni olay tablosu açılmaz. Her tabloda yalnız BİR denetim tetiği durur (çift satır olmasın):

| Tablo | Tetik (ad → fonksiyon) |
|---|---|
| `cari` | `denetim_izi_cari` → `denetim_izi_maskeli_yaz('maske:vergi_no')` |
| `cari_banka` | `denetim_izi_cari_banka` → `denetim_izi_maskeli_yaz('maske:iban')` |
| `cari_finans`, `cari_yetkili`, `cari_adres`, `cari_teminat`, `yer`, `proje`, `proje_yer` | `denetim_izi_<tablo>` → `denetim_izi_yaz()` (mevcut; katalog tabloları aynı kalıbı kullanıyor, §1.2) |

`row_pk` kolon `id`'den okunduğu için `proje_yer` ve `cari_finans`'a da `id` konuldu (§4.9, §4.2); aksi hâlde bu tablolarda `row_pk` NULL kalırdı.

**Maskeli tetik fonksiyonu (E1, KK-2).** `denetim_izi_yaz()` INSERT ve DELETE'te tüm satırı, UPDATE'te değişen kolonların eski ve yeni değerini açık yazar; `atla:<kolon>` argümanı maskelemez, değişimi denetim satırından DÜŞÜRÜR (cetvel §1 sessiz kayıp) ve `admin_audit_log` ekleme-yalnız olduğundan açık yazılmış değer sonradan geri alınamaz. Bu yüzden `denetim_izi_yaz` gövdesine DOKUNULMAZ (md5 `b46118fd…` sabit; canlı kapı ve katalog tabloları ona bağlı) ve ayrı bir fonksiyon yazılır:

1. `erp_maske_ilk4_son4(text)` (§7): ilk 4 ve son 4 karakter kalır, geri kalanı yıldız; boşluklar silinip büyük harfe çevrildikten sonra maskelenir, yani aynı IBAN boşluklu ya da boşluksuz yazılsa aynı maskeyi verir.
2. `denetim_izi_maskeli_yaz()` `denetim_izi_yaz` ile AYNI sözleşmeyi izler: `atla:<kolon>`, `yontem:iste`, `request.headers` başlıkları (`x-degisiklik-yontemi`, `x-degisiklik-oturumu`), `row_pk` ve `tenant_id` JSONB'den, hata yakalayıcı YOK (fail-closed; canlı kapının gövde taraması `exception` arar). Farklar: (i) `search_path = ''` ve tam nitelikli adlar (`public.admin_audit_log`, `pg_catalog.pg_input_is_valid`); (ii) ek bağımsız değişken `maske:<kolon>` (birden çok verilebilir): yazılan `before` ve `after` JSON'unda o anahtarların değeri `erp_maske_ilk4_son4` ile maskelenir; (iii) **UPDATE farkı HAM değerler üzerinde hesaplanır**, yazılan değer maskelidir: iki farklı IBAN aynı maskeyi verse bile değişiklik satırı düşmez; maskeler eşit ama ham değerler farklıysa `after` nesnesine `<kolon>_degisti: true` anahtarı eklenir (aksi hâlde "IBAN değişti" olgusu denetimde görünmezdi); (iv) kolon NULL ise NULL yazılır.
3. Kapsam: `cari.vergi_no` (şahıs carinin TCKN'si, OPS kesin kararı) ve `cari_banka.iban` (OPS kararı). Diğer kolonlar açık yazılır.
4. İki fonksiyonun ortak davranışı (başlık eki, `row_pk`, tenant, no-op UPDATE elemesi) K12'de eşlik testiyle bağlanır: aynı başlıklarla `cari_yetkili` (açık) ve `cari_banka` (maskeli) satırlarının `comment` ekleri aynı biçimdedir.

Fail-closed korunur (`denetim-izi-standard.md` §6 madde 3 ve §4): fonksiyon hata yakalamaz; `cari` ya da `cari_banka` yazımı denetim yazamazsa düşer.
Finans değerleri (`cari_finans`: risk limiti, blokaj, muhasebe kodu, tevkifat; `cari_teminat.tutar`) denetim satırlarında açık yazılır; satırları `is_admin_user()` yalnız `admin` ve `super_admin`'e okutur (§1.2), yani finans okuma kapısının alt kümesidir; muhasebe denetim izini okuyamaz.
**Kabul kayıtları:** (a) CHECK ihlalinde PostgreSQL sunucu günlüğü "Failing row contains …" satırı yazar ve satırın açık IBAN ya da TCKN'sini taşıyabilir; banka yazımı yalnız RPC'den geçtiği ve RPC değerleri CHECK'ten önce doğruladığı için (22023) bu yol `cari_banka`'da fiilen kapalıdır, ama `cari.vergi_no` doğrudan PostgREST INSERT ile CHECK'e takılırsa günlüğe düşer; sunucu günlüğü ayarı bu planın dışındadır. (b) Maske ilk 4 ve son 4 karakteri bırakır: 11 haneli TCKN'de 3 hane gizlenir ve TCKN sağlama kuralları o 3 haneyi daraltır (aday sayısı hesaplanmadı); yani maske tam gizleme değil, açıktan okunmayı önleyen bir azaltmadır. OPS kararı 4+4; artık risk bilgi olarak kayıtlıdır. (c) Şahıs carinin unvanı, `cari_yetkili` (ad, tel, e-posta) ve `cari_adres` açık yazılır; saklama süresi ve imha **karar bekliyor: OPS-748 (Mevzuat)**.
`proje_kalem` bu işte yok (§4.10), dolayısıyla kalem gürültüsü sorusu 2a'ya geçti.

### 8.2 KVKK

`anonymize_user_personal_data` bugün `user_projects` satırlarını siler (§1.2) ve müşteri projesi `user_projects`'te kaldığı için bu davranış DEĞİŞMEZ. Yeni tablolarda kullanıcıya bağlı iki alan var; kapsam:

| Alan | İşlem |
|---|---|
| `cari.kullanici_id = p_user_id` | NULL yap (cari ticari kayıttır, saklama yükümlülüğü; silinmez). Bu bir bağ kopartmadır, anonimleştirme değil; raporda `bag_koparilan` anahtarıyla görünür |
| `kullanici_tercih` (`kullanici_id = p_user_id`) | SİL (1a "ERP-1b'de kapsar" ertelemesi, 1a :635); raporda `silinen.kullanici_tercih` |

"Cari ticari kayıttır" saklama dayanağı repoda kaynaklı değildir: **karar bekliyor, OPS-748 (Mevzuat)**. Karar çıkana kadar yukarıdaki işlem (silmeme, bağ koparma) en dar ve geri alınabilir davranıştır.
Yapı: iç fonksiyon `erp_kvkk_temizle(p_user_id, p_dry_run)` işlemi yapar ve sayıları jsonb döner (`{cari_kullanici_id: n, kullanici_tercih: m}`; dry-run yazmaz). `anonymize_user_personal_data` yeni migration dosyasında `create or replace` ile **üç ekleme noktası** eklenmiş tam gövdeyle yeniden yazılır (`20260816120000…:82` gövdesi taban; ACL ve sahip `create or replace` ile korunur): (1) bildirim ve dry-run sayımı: `v_erp := public.erp_kvkk_temizle(p_user_id, true)`; (2) rapor: `silinen` bloğuna `kullanici_tercih`, yeni `bag_koparilan` bloğuna `cari_kullanici_id` (mevcut `anonimlestirilen` bloğu DEĞİŞMEZ); (3) dry-run dalından sonra silmelerin yanında `perform public.erp_kvkk_temizle(p_user_id, false)`. Fonksiyonu iki parçaya bölmek eski gövdeyi değiştirme alanını üç noktaya indirir; gövde ayna testi (§9, K16) "eski gövde + yalnız bu üç ekleme" ilkesini ölçer.
Gövdede hata yakalayıcı olmadığı için `erp_kvkk_temizle` bir ifadede düşerse çağıranın işlemi tümüyle geri alınır (kısmi silme kalmaz); bu K9'da davranış olarak sınanır.
Açık: `cari_yetkili` ve `cari_adres` satırları iş ilişkisi içindeki üçüncü kişi verisidir; `kullanici_id` bağı kopsa da satırlar kalır. Saklama kararı yok (OPS-748).

## 9. Kapılar ve testler (aynı PR)

### 9.1 Metin bekçileri (CI'da veritabanı gerekmez)

`src/__tests__/conformance/erp1b-cari-proje.test.ts` (emsal `erp1a-yetki-ayar.test.ts`): migration'daki HER yeni tablo için genel kural (beklenen 9 tablo listesiyle eşleşme); `tenant_id uuid not null` DEFAULT'suz; `unique (tenant_id, id)`; çocuklarda bileşik FK; `enable row level security`; `revoke all … from public, anon, authenticated` (INV-TABLO-ANON-YETKI-1 ile aynı satır); DELETE grant'i olmayan tablolar; `cari_finans`, `cari_banka`, `cari_teminat` için grant yokluğu; `tevkifat` kolonunun `cari` grant listelerinde bulunmaması; her fonksiyonda `set search_path = ''` ve `revoke`; her `references` FK'si için destek indeksi (O4: altı yeni indeks, `cari.kullanici_id` tekil indeksi dahil); politikalarda `(select public.…)` sarması; CHECK değer kümelerinin kaynak listelerle eşitliği (cari ve yer türleri, roller, kanal, ödeme, aşama, durum; prototipten bağımsız yazılmış değerler); `kod` grant dışı; `kod` CHECK biçimi (`^C-[0-9]{4,9}$`) ile TS `cariKod`'un aynası: TS `cariKod(1) = 'C-0001'` (OPS kararı sonrası) ve sayı 9 haneyi aşınca CHECK dışı kalma uyarısı; TS ayna: `CARI_AYAR0` (`cari.ts:156`) ile `erp_cari_finans_tohumu` sabitleri, `Cari` arayüzünün her alanının DB kolonuna eşlenmesi ya da açık dışlama listesinde olması (`vade`, `odeme`, `risk`, `blokaj`, `blokajNeden`, `fatura.muhasebeKodu`, `fatura.tevkifat` → `cari_finans`; `bankalar` → `cari_banka`; `teminatlar` → `cari_teminat`; `dosyalar` → ALT-308), `proje.durum` geçiş listesi (TS `lib/alan/proje.ts` yok; durum listesi test dosyasında yazılır, plan §2.9 ayna kalıbı).
`restrictive-izin-listesi.test.ts` IZIN_LISTESI'ne `cari_finans`, `cari_banka` ve `cari_teminat` (`sinif: 'yasak'`, `komutlar: ['all']`) girer: **üç satır**.
`anon-definer-yetki.test.ts` §7 sonu.
`rls-politika-sarma` kapısı: politikalar 1a'daki sarma kalıbını kullandığı için değişiklik gerekmez (ölçülmedi, uygulayıcı doğrular).

### 9.2 CI davranış hattı (postgres:16): `erp1b-cari-proje-pg.test.ts` + `scripts/db/checks/erp1b_cari_proje.sql`

Kalıp 1a ile aynıdır (`siparis-tetik-pg.yml`'e beşinci adım: bugün dört adım var, :120, :124, :129, :134; `VENTHUB_TEST_PG_ZORUNLU=1`, geçici "golge" veritabanları, betik tek işlem ve `rollback`, "IHLAL 0"). Kurulum sırası: önsöz, Supabase varsayılan yetkileri, taban blokları (`tenants`, `user_profiles`, `set_updated_at`, `admin_audit_log`, `admin_audit_log_cagiran_kapisi`, `denetim_izi_yaz`, `is_admin_user`), **ERP-1a migration'ı OLDUĞU GİBİ**, sonra 1b migration'ları. `proje_kalem` çıktığı için `katalog_*` taban blokları GEREKMEZ (v1'de gerekiyordu). Taban bağımlılık zincirinin tam listesi uygulayıcı tarafından çıkarılır (ölçülmedi).
K9 için `anonymize_user_personal_data`'nın gerçek gövdesi, gövdenin dokunduğu asgari kopya tablolarla (yalnız gövdede geçen kolonlarla) kurulur: `venthub_orders`, `user_addresses`, `user_invoice_profiles`, `shopping_carts`, `user_projects`, `wizard_selections`, `contact_messages`, `data_subject_requests`, `auth.users` (e-posta), ve `is_admin_user` yolu; `user_profiles` ve `admin_audit_log` zaten tabandadır. Bu kopyalar tabanın tam tabloları değildir (yalnız `select count(*)`, `delete`, `update` ifadelerinin ihtiyaç duyduğu kolonlar); gerçek tablo şemasıyla farkı K16 metin kolunda ve uygulayıcının kolon karşılaştırmasında bağlanır (ölçülmedi).

| Kol | Ölçtüğü | Bilerek bozulmuş kopya (before-proof) |
|---|---|---|
| K1 İzin matrisi | 8 sistem rolü ve bir firma rolü × 9 tablo × 4 komut; beklenen matris §6'dan bağımsız yazılır; oturumsuz (`anon`) ve yetim kullanıcı dahil | `cari_okuma`'dan `erp_kiracim()` koşulunu sök |
| K2 Kiracılar arası | A kiracısı kullanıcısı B satırlarını 9 tabloda 0 görür; B'nin `tenant_id`'siyle INSERT 42501; bileşik FK ihlalleri 23503 (`cari_yetkili.cari_id`, `yer.ust_id`, `proje_yer.yer_id` başka kiracı); sayaç tetiği başka kiracının sayacını kilitlemeden reddeder | Bileşik FK'yi düz FK yap; tetikteki kiracı kapısını sök |
| K2b RPC kiracı süzgeci (O6) | A kiracısının yetkili kullanıcısı B'nin kimlikleriyle: `cari_finans_oku`, `cari_kimlik_oku` 0 satır; `cari_finans_liste` yalnız A'nın satırları; `cari_finans_yaz`, `cari_banka_yaz/sil`, `cari_teminat_yaz/sil` P0002; `cari_blokaj_mi` NULL (var olmayan ile aynı yanıt); `cari_banka_oku`/`cari_teminat_oku` B'nin cari kimliğiyle 0 satır. `cari_finans_liste` `p_limit` NULL, 0, -1, 201 → 22023; dizi parametreleri NULL, boş, 201 elemanlı → 22023 | Bir RPC gövdesinden `tenant_id = v_kiraci` süzgecini sök (her RPC için ayrı kopya) |
| K3 Panelsiz ve oturumsuz | `user` rolü ve oturumsuz: 9 tabloda 0 satır; on bir RPC'nin hepsi 42501 | `user` kapısını sök (1a `erp_kiracim` kalıbı) |
| K4 Finans gizleme | sales, moderator, warehouse, viewer, user: `cari_finans`, `cari_banka`, `cari_teminat` doğrudan okuma/yazma 42501 ve finans RPC'leri (`cari_finans_oku`, `cari_finans_liste`, `cari_kimlik_oku`, `cari_banka_oku`, `cari_teminat_oku`) 42501; muhasebe okur ama `*_yaz` ve `*_sil` 42501; admin ve super_admin okur ve yazar; yalnız `onayla` taşıyan firma rolü yazar (K-9); `tevkifat` yalnız `cari_finans`'ta (`cari` üzerinde kolon yok, grant yok); `cari` üzerinde `kod`, `kullanici_id` UPDATE/INSERT 42501 (kolon grant); permissive politika + grant verilse bile restrictive tutar (1a K7b emsali); `cari_blokaj_mi` `cari.gor` ile çalışır, başka finans alanı dönmez | `cari_banka`'ya `authenticated` SELECT grant'i ekle; yazma kapısını `gor`'a indir; `tevkifat`'ı `cari` grant listesine ekle |
| K5 Kod sayacı | 200 ardışık cari: `C-0001…C-0200` tekil ve boşluksuz; kiracılar ve türler bağımsız; savepoint geri alınınca sayaç geri döner; service_role `C-0500` verirse sonraki `C-0501`; **service_role 10 haneli kod verirse 23514 (22003 DEĞİL)**; kod değişimi reddedilir; `proje` ve `yer` de `P-0001`, `Y-0001` | Kod tetiğini sök; `greatest`'i düşür; biçim doğrulamasını sök (22003 görülmeli) |
| K6 Ağaç | `yer` A→B→A reddi (23514), kendi kendinin atası reddi, 5 derinlik; `cari.ana_cari_id` aynı. **İki bağlantılı kol** (betik dışında, TS testi iki ayrı istemci açar): bağlantı 1 `A.ust = B` yazıp açık bekler, bağlantı 2 `B.ust = A` yazmaya kalkar ve kilitte bekler; bağlantı 1 commit edince bağlantı 2 23514 alır | Döngü tetiğini sök; yalnız kilidi (`pg_advisory_xact_lock`) sök: iki işlem de geçer ve döngü doğar, test kırmızı vermeli |
| K7 Proje durumu | 4×4 çift: yalnız `kazanildi → acik/kaybedildi/iptal` reddedilir (23514); diğer 12 çift (kendinden kendine dahil) geçer, özellikle `kaybedildi → acik` ve `iptal → acik`; `asama` geri gidebilir; `tenant_id` değişimi reddedilir | Durum tetiğini sök (yasak çiftler geçmeli); tetiği "sonuç durumlarından hiçbir çıkış yok" yap (`kaybedildi → acik` reddedilmeli, test kırmızı) |
| K8 Finans RPC eşzamanlılığı | `p_beklenen` eski `updated_at` ise 40001 ve satır değişmez; güncel ise yazılır; iki bağlantılı kol: ikisi aynı `p_beklenen` ile yazar, ikincisi 40001 alır | `updated_at` karşılaştırmasını sök |
| K9 KVKK (gerçek gövde, asgari tablolar) | `anonymize_user_personal_data` dry-run: yazmaz (`cari.kullanici_id`, `kullanici_tercih`, `user_addresses` değişmez; `admin_audit_log` satırı oluşmaz), rapor sayıları doğru (`silinen.kullanici_tercih`, `bag_koparilan.cari_kullanici_id`; `anonimlestirilen` bloğunda yeni anahtar yok); gerçek çağrı: `cari.kullanici_id` NULL olur ve cari satırı KALIR, `kullanici_tercih` silinir, başka kullanıcılar ve cariler etkilenmez; çağıran yönetici değilse 'forbidden'; **hata atomikliği:** `kullanici_tercih` DELETE'ine test-only hata fırlatan tetik koyulur, çağrı savepoint içinde düşer, `user_addresses` kanarya satırı ve `cari.kullanici_id` yerinde kalır | `erp_kvkk_temizle(…, false)` çağrısını gövdeden çıkar; dry-run dalına yazım ekle |
| K10 ACL | Her yeni fonksiyon ve tablo için `has_function_privilege` / `has_table_privilege` matrisi (public, anon, authenticated, service_role); restrictive politika sayısı **3** (`cari_finans`, `cari_banka`, `cari_teminat`) | `revoke`'u sök; `anon` EXECUTE'u geri ver |
| K11 CHECK ve kısıt reddi | `vergi_no` 9 hane, küme dışı rol/kanal/tür/ödeme/aşama/durum/para, kötü e-posta (yetkili) ve telefon, `ana_cari_id = id`, kısmi tekil birincil ihlalleri; **`fatura_eposta = 'a@x.com;b@y.com'` KABUL, `'   '` ret (O5)**; `kod` biçim CHECK'i (`C-123` ret, `C-1234` kabul) | İlgili CHECK'i sök |
| K12 Denetim izi ve maske | 9 tabloda INSERT, UPDATE, DELETE `admin_audit_log` satırı üretir (`table_name`, `tenant_id` doğru; RPC yoluyla yazımda `actor = auth.uid()`); `updated_at`-yalnız UPDATE satır üretmez; **`cari_banka`: `before`/`after`'da tam IBAN HİÇBİR kolonda yok (JSON metni içinde `iban` değerinin tamamı aranır), maske ilk 4 + son 4; IBAN değişimi aynı maskeyi verse bile satır düşer ve `after.iban_degisti = true`; `cari`: aynısı `vergi_no` için (11 haneli TCKN'nin tamamı hiçbir satırda yok; 10 haneli VKN maskeli); boş/NULL değerler; `denetim_izi_yaz` paritesi: aynı başlıkla `comment` ekleri aynı biçim** | Bir tabloda tetiği sök; `cari_banka` tetiğini `denetim_izi_yaz()`'a çevir (tam IBAN görünmeli, test kırmızı); UPDATE farkını maskeli değerler üzerinden hesapla (eşit maskeli değişim satırı düşmeli, test kırmızı); `cari` tetiğini `denetim_izi_yaz()`'a çevir |
| K13 İdempotency | Migration ikinci kez uygulanır, hatasız; politika, kısıt, ACL özeti değişmez | — (1a `durumOzeti` kalıbı) |
| K14 Başarım | Bir kiracıda 10 bin `cari` satırı; `authenticated` claim'iyle `select count(*)`: politikadaki `erp_yetki_k`/`erp_kiracim` çağrı sayısı sabit (satır sayısından bağımsız; araç: `track_functions = 'all'` ve işlem içi `pg_stat_get_xact_function_calls`, kurulum uygulayıcıda doğrulanır; yedek: `EXPLAIN (ANALYZE)` planında InitPlan düğümü) | Politikada `(select …)` sarmasını kaldır: çağrı sayısı satır sayısına yaklaşmalı |
| K15 Finans tohumu | Ayar yokken 30 gün / havale; `firma_ayar.cari` `vade=45, odeme=cek` iken 45 / cek; bozuk ayar (`vade='abc'`) sabit değere düşer, cari açılışı hata vermez | Tetiği sök |
| K16 Gövde ayna (metin) | Yeni `anonymize_user_personal_data` gövdesi = `20260816120000…:82` gövdesi + yalnız §8.2'deki üç ekleme noktası (satır farkı sınanır); karşılaştırma ve md5 **LF'ye normalize edilmiş metin üzerinde** yapılır (çalışma kopyası CRLF olabilir, K-3; LF md5 canlı değerle `e78aa5b47c1e2b1a57ce44fd2bfe8413` eşleşir) | Bir ekstra satır sil |

Sabotaj mekanizması 1a ile aynı: migration metni ayrı geçici veritabanlarında bozulur (`boz(metin, hedef, yerine, adet)`: hedef tam beklenen kez geçmiyorsa test düşer), betik ya `IHLAL` verir ya da `do $guard$` nöbetçisi uygulamayı atomik olarak düşürür. Kapının kırmızı verdiği bilerek bozuk girdiyle görülür, geri alınır (hafıza notu: sessiz kapı kanıt değildir).

### 9.3 Mevcut kapılara eklenecek satırlar

`siparis-tetik-pg.yml`'e beşinci adım ve `paths` listesine yeni test ve betik (`siparis-tetik-pg.yml:47-48, 61-62` kalıbı); `siparis-tetik-pg-is-akisi.test.ts` (1a PR'ında değişen dosya: 28 satır) yeni adımı sayar. `scripts/db/checks/*.sql` yeni betiği INV-ARAC-1 envanterine girmez (yalnız `.cjs .mjs .js .py .ps1 .sh .ts`). Canlı kapı `denetim-izi-tetik-kapisi.mjs` KAPSAM'ı (`lib/denetim-izi-hukum.mjs:34`) şimdi 11 tablodur; katalog tabloları da orada değil; ERP tablolarını oraya eklemek ayrı iştir ve önerilir (tetik DROP edilirse yakalanır; iki yeni tetik adı da `^denetim_izi` ile başladığı için kapının tanıdığı sınıftadır).

## 10. Sıra, tip dosyası, şema tabanı, geri alma

1. **PR sırası:** 1b ayrı PR (iki migration dosyası, tek Recep sözü, kural 13). Önkoşul olan 1a canlıda doğrulandı (§1.1). Damga: 14 hane, `20261214114500`'den (master'ın en yenisi) büyük, yazım günü verilir. Dosyalar: `<damga>_erp1b_cari_proje_yer.sql` (tablolar, tetikler, RPC'ler, `erp_kvkk_temizle`) ve `<damga+n>_erp1b_anonimlestirme_govde.sql` (`anonymize_user_personal_data` gövdesi). **İkinci dosya adı `_kvkk_` İÇERMEZ (K-2):** `kvkk-request-ledger.test.ts:38-41` glob'u `/supabase/migrations/*_kvkk_*.sql` toplar ve `:115` `Object.values(MIGRATIONS)[0]` ile ilk eşleşmeyi `request_type` CHECK'iyle karşılaştırır; ikinci dosya `_kvkk_` taşırsa o test yanlış dosyayı okuyabilir. KVKK dosyası ayrı: mevcut canlı bir DEFINER fonksiyonun gövdesini değiştirir, ayrı incelenir ve ayrı geri alınır. **İkisinde de `set lock_timeout = '5s'; set statement_timeout = '60s'` bulunur (K-4, §3 madde 1).**
2. **Tip dosyası:** yeni tablolar ve RPC imzaları `src/types/database.types.ts`'i değiştirir (`apps/site` bunu `@db/database.types` ile okur: `apps/site/tsconfig.json:33-35` → `src/types/*`). Sıra: PR açıklamasında "tip takibi: URUN", URUN'a merge'ten ÖNCE haber; merge; `supabase-migrate.yml` yeşil; URUN `pnpm supabase:gen` PR'ı. Yoksa INV-TIP-DRIFT-1 bütün şeritlerde kırmızıya döner (migration-safety-standard :123-135).
3. **Şema tabanı:** aynı gün `sema-tabani-uret.yml` (INV-TABAN-TAZE-1). Son taban `2026-12-09`; 1a'dan sonra yenilenip yenilenmediği bu planda ölçülmedi (taban dizininde 2026-12-09 en yeni dosya) ve ERP-1b PG testi tabanı kurulum için kullanır.
4. **Geri alma:** `scripts/db/geri-alma/<damga>_erp1b_cari_proje_yer.geri-al.sql` ve `…_erp1b_anonimlestirme_govde.geri-al.sql`, K19 emsali: elle, tek işlem, `lock_timeout`; ön-guard: ERP-2a nesneleri (ör. `satis_proje_tarafi`, `venthub_quotes` üzerinde `proje` ya da `cari` FK'si) varsa işlemi düşürür; ikinci dosya `anonymize_user_personal_data` gövdesini `e78aa5b47c1e2b1a57ce44fd2bfe8413` md5'li önceki gövdeye geri döndürür ve md5 doğrular; **md5 hesabı `\r\n` → `\n` normalize edilmiş metin üzerinde yapılır (K-3)**. Önce KVKK geri alınır, sonra tablolar `drop table … cascade` YERİNE tek tek ters sırayla düşürülür (CASCADE yok, 1a :89). Veri girildiyse drop veri kaybıdır: döküm alınır.
5. **Yeni-site-standard satırları (PR'da):** (i) istemciye gizlenecek kolon ya da satır grubu ayrı tablo + restrictive politika + DEFINER RPC (finans); (ii) kimlik niteliğindeki alan (IBAN, TCKN) denetim izine yalnız maskeli yazılır; ayrı tetik fonksiyonuyla.
6. **Aynı PR'ın kod kapsamı (KAPSAM satırı, OPS kararı `C-0001`):** `apps/site/lib/alan/cari.ts` `cariKod` (:170) `'C-' + String(sira).padStart(4, '0')` biçimine ve :169 yorumu; `apps/site/lib/alan/cari.test.ts:60-63` beklenen değerler (`C-0001`, `C-0042`, `C-9999`, `C-10000`); `apps/site/lib/alan/__eslik__/cari.json:5` `cariKod` vakaları (eşlik dosyasının üretim yolu ölçülmedi: üretici varsa onunla, yoksa elle). Başka dosya değişmez.
7. **Kapsam dışı, ayrı kart gerekir (kural 14: ilgisiz iş ayrı kayıt, numarası raporda):** finans alanlarının servis ve ekran tarafı (`Cari` bileşik nesnesi, satışçıda finans alanlarını gizleme: §5 K-6 sözleşmesi); müşteri projesinin yeni `proje` yerine `user_projects`'te kalması nedeniyle ALT-282 kapsamı (yalnız atıf); ALT-308 (`cari_dosya`); ALT-309 (tablo düzeyi TRUNCATE yetki hijyeni).

## 11. ERP-2a bağı

Bilinenler (OPS 15 Aralık, `quote-standard.md` §2):
- `cari`'de `unique (tenant_id, id)` VAR (§4.1): `satis_proje_tarafi.cari_id` bileşik FK `(tenant_id, cari_id)` → `cari(tenant_id, id)` kurulabilir. Taraf tablosu 2a'da kurulur (OPS kararı), 1b'de `proje_taraf` yok.
- `proje`'de `unique (tenant_id, id)` VAR (§4.8) ve `proje` yalnız ofis projesidir: `venthub_quotes.sales_project_id` (bugün FK'siz, §1.2) doğrudan `(tenant_id, sales_project_id)` → `proje(tenant_id, id)` bileşik FK ile bağlanabilir (v1'deki kaynak ayrımı ve `unique(tenant_id, id, kaynak)` gereksizdir ve yoktur).
- `venthub_quotes.source_project_id` hâlâ `user_projects(id)`'ye FK (§1.2); müşteri projesi tekliflerinin akıbeti ALT-282 ve 2a'nın işidir. 1b bunu değiştirmez.
- `venthub_quote_items` üzerinde `unique (tenant_id, id)` ve teklif satırı → sipariş satırı bağı (`source_quote_item_id`, canlıda yok) 2a'nın işidir; 1b dokunmaz.

2a'nın cari için başka beklentileri (kaynaklı olanlar ve çıkarımlar):
1. **Muhatap hesapsız olabilir** (quote-standard §2.5: kimlik şart, hesap şart değil): hesapsız muhatap `cari`'dir; `cari.kullanici_id` boş kalır, sonra bir eşleşmeyle dolar. Dikkat (K-7): `quote-standard.md:120` e-posta eşleşmesini `venthub_quotes.contact_email` → hesap (`user_id`) bağı için tanımlar, cari için değil; `cari`'de üst düzey e-posta kolonu yoktur (e-postalar `cari_yetkili.eposta` ve `fatura_eposta`'dadır). 2a, `cari.kullanici_id` bağlamasının anahtarını (hangi e-posta, hangi kural) seçmelidir. Bağlama 1b'de hiçbir panel rolüne grant edilmedi (§4.1); 2a bir DEFINER RPC (`cari_kullanici_bagla`) ya da hesap açılışı tetiği ile yazacaktır. Alan 1b'de hazırdır.
2. **Risk ve blokaj kontrolü:** teklif gönderme yolu `cari_finans`'ı DEFINER fonksiyondan doğrudan okur (sahip postgres, RLS'siz, FORCE yok) ve istemciye yalnız karar döner; ham değer satışçıya gitmez (§5). `cari_blokaj_mi` bugünkü satışçı uyarısıdır.
3. **Pasif cari:** `pasif = true` cariye yeni teklif açılmaz (2a kuralı; 1b'de veri alanı hazır).
4. **Proje durumu:** `kazanildi` geri dönüşsüzdür; `kaybedildi` ve `iptal` projeler `acik`'a döner (KK-1). 2a "kapalı projeye yeni teklif" kuralını kurarken yeniden açma yolunun var olduğunu bilmelidir.
5. **Silme:** 2a'daki FK'ler `ON DELETE RESTRICT` kurulur; zaten `cari` DELETE grant'i yok.
6. **Çatışma uyarısı** (aynı projede başka canlı teklif, `quote-standard.md` §9): `cari` ve `proje` tabloları bunu okur; indeks ihtiyacı 2a'da ölçülür.
7. **Proje kavramı:** `proje` (1b) ile Satış Projesi (2a, quote-standard §2) aynı kavramdır (prototip `proje.js` başlığı: "aynı iş için açılan tekliflerin dosyası"). 2a ikinci bir proje tablosu açmaz; `satis_proje_tarafi` rol sözlüğü (4 değer) ile prototip taraf rolleri (5 değer, yalnız `isveren` ortak) uzlaştırılması 2a'nın işidir.
8. **Proje kalemi:** 2a kurar (§4.10); katalog modeline bağı ve "aynı model ikinci kez eklenirse hata" kuralı onun planına girer.

## 12. K19 / Adım B ile çakışma

Çakışma yok (ölçüldü): K19 Adım A migration'ı (`20261214114500_k19_stok_adedi_panel_kapali.sql`) `anonymize`, `cari`, `proje`, `yer` sözcüklerini içermiyor; 1b stok tablolarına, `katalog_model_stok`'a, `katalog_yukle` ya da `katalog_dogrulama_tetik`'e dokunmaz ve `proje_kalem` çıktığı için `katalog_*` tablolarına bağı da yoktur. `stok_hareket` ve `depo` canlıda yok (§1.2); Adım B ayrı migration'dır. Ortak nesneler yalnız yeniden KULLANILIR, yeniden tanımlanmaz: `set_updated_at`, `denetim_izi_yaz`, `erp_sayac_al`. 1b `denetim_izi_yaz()` gövdesini değiştirmez (md5 §1.2); Adım B de değiştirirse sıralamayı o PR'ın yazarı kontrol eder.

## 13. Sorular

### 13.1 Kapanan (OPS 15 Aralık)

| # | Konu | Karar |
|---|---|---|
| 1 | `proje` = Satış Projesi mi; `proje_taraf` | `proje` yalnız ofis Satış Projesi; `proje_taraf` yok, taraf tablosu 2a'da |
| 2 | Kod biçimi | `C-0001` (ve `P-0001`, `Y-0001`); `cari.ts` aynı PR'da |
| 3 | Finans kapısı | Okuma `cari.onayla` ya da `muhasebe.gor`, yazma `cari.onayla`; firma rolü `onayla` bilinçli yetkidir |
| 4 | Muhasebe rolünün cari kimliği | Finans RPC dönüşü (`kod`, `unvan`) + `cari_kimlik_oku`; vergi no, dairesi, adres ERP-3 servisinin işi |
| 5 | Banka, teminat, tevkifat finans mı | Evet |
| 6 | `cari_dosya` | ALT-308 |
| 7 | Kaynaksız sınırlar; aynı model tekrarı | Sınırlar kalır (metin 200/2000, dizi ve `p_limit` 200); aynı model tekrarı hata (2a'daki kalem tablosunda) |
| 10 | Müşteri projesi nerede | `user_projects`'te kalır |
| O2 | `proje.durum` geri dönüşü | Yalnız `kazanildi`'dan çıkış yasak |
| K-1 | TCKN denetim izinde | Maskeli (ilk 4, son 4) |
| E2 | `proje_kalem` | 2a'ya |

### 13.2 Kalan açık (OPS'a)

| # | Soru | Önerim | Etkisi |
|---|---|---|---|
| 8 | `senaryo` (e-fatura) değer kümesi ve `cari_adres` birincil kuralı (cari başına tek mi, tür başına mı): kaynak yok | Değer kümesi MUHASEBE ve MEVZUAT'tan; birincil cari başına tek (prototip `sehir()`) | CHECK ve kısmi indeks değişir; 1b'de `senaryo` serbest metin kalır |
| 9 | Denetim satırlarına, `cari_yetkili`/`cari_adres` üçüncü kişi verisine ve cari kayıtlarına saklama ve imha süresi (OPS-748, Mevzuat): **karar bekliyor** | Karar çıkana kadar planın davranışı: silmeme, TCKN ve IBAN maskeli, `bag_koparilan` | KVKK kapsamı (§8.2) ve `admin_audit_log` saklaması |
| 11 | Çakışma hata kodu 40001 (iyimser kilit) 1a hata sözlüğüne eklensin mi? | Evet; `serialization_failure` anlamına en yakın standart kod | Kod değişirse yalnız RPC'ler ve K8 etkilenir |
| 12 | Finans alanlarının servis ve ekran tarafı (`Cari` bileşik nesnesi, satışçıda gizleme) için kart | Ayrı kart (ADMIN/URUN); 1b yalnız DB sözleşmesini verir | Kart açılmazsa satışçı yolunda tohum değerler görünmez ama yazılamaz davranışı ekrana yansımaz |

## 14. Ölçemediklerim

- ERP-1a fonksiyon gövdelerinin canlı ile repo karşılaştırması bu pencerede yapılmadı: sonuç (7/7 md5 eşit) altyapi-curutucu'nun ölçümüdür (§1.1). Doğru uygulanma defteri bu pencerede SELECT ile ölçüldü (`public._migration_ledger`).
- `erp_yetki_k` davranışının canlıda bir kullanıcı jetonuyla ölçümü: yapılmadı (yalnız SELECT, jeton yok); §5'teki "kimler" sütunu 1a tohum satırlarından türetildi, davranış K4'te ölçülür.
- Gölge veritabanı (Supabase imajı, bellek) ve CI `postgres:16` koşumu: bu oturumda hiçbir test koşulmadı (bellek, `pnpm install` yasak, worktree'de `node_modules` yok); BEFORE tetiğin RLS `WITH CHECK`'ten önce çalıştığı, `pg_stat_get_xact_function_calls` ile sayımın çalıştığı ve iki bağlantılı advisory kilit kollarının CI'da güvenilir zamanlanabildiği varsayımları K5, K6, K8 ve K14'te doğrulanır.
- K9'daki asgari kopya tabloların gerçek şemayla kolon uyumu (gövdenin dokunduğu kolonlar tek tek karşılaştırılmadı).
- INV-TABAN-TAZE-1'in mevcut durumu (taban 2026-12-09, migration'lar 2026-12-14 damgalı): kapı koşturulmadı. Çürütme raporu `taban-tazeligi-dunya.test.ts:121` master push kolunun bugün kırmızı olabileceğini söylüyor; ölçülmedi.
- `src/types/database.types.ts` içeriği ve URUN'un `supabase:gen` programı: okunmadı.
- `proje.js`, `cari.js`, `moduller.js`, `kayit.js` Design-Arsiv'deki (depo dışı, 2026-11-15) kopyadan okundu; o tarihten sonra prototipin değişip değişmediği bilinmiyor.
- `__eslik__/cari.json` eşlik dosyasının üretim yolu (üretici betik var mı) ölçülmedi.
- TCKN maskesinin (ilk 4, son 4) sağlama kurallarıyla bıraktığı aday sayısı hesaplanmadı (§8.1 kabul kaydı b).
- `rls-politika-sarma`, `alt142-perf-advisor` ve `INV-TABLO-ANON-YETKI-1` kapılarının yeni tablolarla sonucu: koşturulmadı (INV-TABLO-ANON-YETKI-1 henüz kendi dalında, `altyapi/alt309-tablo-anon-kapisi`).
- Prototipin 15 Kasım sonrası değişiklikleri; `git fetch` (DNS) bu pencerede yapılmadı, taban yerel `origin/master`.

## 15. Geri alma (özet)

Yalnız yeni nesne yaratılır; tek istisna `anonymize_user_personal_data` gövdesidir (md5 ile geri alınır, LF normalize, §10). Mevcut `user_projects`, `project_items`, `user_profiles`, `tenants`, `katalog_*` tablolarına dokunulmaz. Geri alma sırası: önce ERP-2a nesneleri (varsa), sonra KVKK dosyası, sonra tablolar (ters bağımlılık sırası), sonra fonksiyonlar. Veri girildikten sonra drop veri kaybıdır; geri alma yalnız tablolar boşken ya da dökümle yapılır.
