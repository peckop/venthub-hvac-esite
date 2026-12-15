# ERP-1b şema planı: cari, yer, proje ve proje kalemi (15 Aralık 2026)

> Kart: ALT-307 (ERP-1b migration planı). Sahip: ALTYAPI. Bu belge plandır; migration, test ve betik yazılmadı.
> Yöneten cetveller: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §3 (şema kuralları, ERP-1 satırı) ve §2.9-2.10;
> `docs/standards/migration-safety-standard.md`; `docs/standards/rls-yetki-karari-standard.md` (§1.1, §9);
> `docs/standards/quote-standard.md` (§2 ve §2.5: ERP-2a bağı). Ek olarak okunanlar: `docs/standards/denetim-izi-standard.md` (§1, §6, §7),
> `docs/standards/yeni-site-standard.md` (K13), CLAUDE.md kural 11, 12, 13, 14. Yeni cetvel yazılmaz; kalıcı kurallar PR'da
> `yeni-site-standard.md`'ye satır olarak girer (sahibine haber verilir).
> Önceki çalışma: `docs/plans/erp-1-sema-plani-2026-12-14.md` (§4 ve §8 plan-challenger düzeltmeleri; master kopyası ile
> `origin/altyapi/alt276-erp1` kopyası arasında `diff` boş, 200 satır) ve ERP-1a (#2979, `a1a0a4f4c`,
> `supabase/migrations/20261214083243_erp1a_yetki_ayar.sql`). Bu belge o planın 1b bölümünün yerine geçer; 1a bölümü değişmez.
> Durum: TASLAK, plan-challenger öncesi. Her sayı 15 Aralık 2026 ölçümüne ya da `dosya:satır` kaynağına bağlıdır; ölçülmeyenler §14'te.

## 0. Özet

ERP-1b on tablo ekler: `cari`, `cari_finans`, `cari_yetkili`, `cari_adres`, `cari_banka`, `cari_teminat`, `yer`, `proje`, `proje_yer`, `proje_kalem`.
Mevcut hiçbir tablo değişmez; değişen tek mevcut nesne `anonymize_user_personal_data` gövdesidir (üç satır, KVKK kapsamı, ayrı migration dosyası).
Tüm tablolar ERP-1a kalıbını izler (tenant_id NOT NULL DEFAULT'suz, bileşik FK, RLS + kolon grant, `revoke`, `(select …)` initplan politikası,
CHECK'ler CREATE TABLE içinde, açık ACL'li DEFINER fonksiyonlar, denetim tetiği, geri alma dosyası, CI davranış testi).

ERP-1 planından bilerek ayrılan yerler (her biri gerekçeli, §13'te OPS onayına sunuldu):

| # | ERP-1 planı | Bu plan | Neden (özet) |
|---|---|---|---|
| 1 | Cari finans kolonları `cari` içinde, panel UPDATE grant'inde yok | **`cari_finans` ayrı tablo, istemciye hiçbir grant yok, restrictive yasak politikası, erişim yalnız DEFINER RPC** | Kolon grant'i rol ayıramaz (hepsi `authenticated`); okumayı da gizlemek gerekiyor (§5) |
| 2 | `cari_dosya` tablosu | **Çıkarıldı** (depolama kartıyla gelir) | Kovası ve politikası yok; serbest `depo_yolu` başka kiracının dosyasına işaret edebilir (§4.7) |
| 3 | `proje_taraf` tablosu | **Çıkarıldı, karar bekliyor** | OPS ERP-2a'da `satis_proje_tarafi` kuracak; rol sözlükleri çelişiyor (§11, Soru 1) |
| 4 | Müşteri projesi `proje.kullanici_id`, iki RPC | **`kaynak` kolonu, altı RPC, müşteri projesinde `kod` yok, `proje_kalem` yalnız RPC** | Müşteri kalem işlemleri de RPC ister; sayaç sıcak satırı herkese açık uçta kilit yaratır (§4.8, §4.10) |
| 5 | Cari kodu `C-0001` | **Biçim karar bekliyor** (prototip `C-0001`, `cari.ts` `C0001` üretiyor) | İki kaynak çelişiyor (§1, Soru 2) |
| 6 | `kaynak_user_project_id` FK | **Düz uuid, FK yok** | Eski tablo emekli olacak, tenant'sız, KVKK ile siliniyor (§4.8) |
| 7 | Tek PR | **İki PR, 1b ikinci** (plan §8 2.11) | Cetvel: her ERP-n ayrı PR ve ayrı Recep sözü (`yeni-site-ortak-temel-2026-12-10.md:280,325-326`); 1a canlıda doğrulandı (§1.1) |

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
| `erp_sayac` | restrictive politika sayısı 1; `authenticated` SELECT yok; `erp_sayac_tur_ck` yalnız `cari`, `proje`, `yer` (migration :354) |
| `firma_ayar_deger_bicim_ck` | `convalidated = true` |

Uygulanma kanıtı nesnelerin varlığıdır. `supabase_migrations.schema_migrations` son sürümü `20260430204538` gösteriyor; ERP-1a bu defterde görünmüyor (iki defter durumu, T073). Fonksiyon gövdelerinin canlı ile repo karşılaştırması yapılmadı (§14).

### 1.2 1b'nin dokunacağı ya da bağlanacağı mevcut nesneler

| Konu | Ölçüm |
|---|---|
| `cari`, `cari_*`, `yer`, `proje`, `proje_yer`, `proje_kalem`, `proje_taraf` | Hiçbiri yok (`information_schema.tables`); adında `cari`, `proje`, `yer` geçen tablolar yalnız `user_projects` ve `project_items` |
| `user_projects` | 6 kolon (`id`, `user_id` → `auth.users` ON DELETE CASCADE, `name`, `description`, `created_at`, `updated_at`), `tenant_id` yok, 1 satır (sahibi `super_admin` rolünde), RLS açık/FORCE kapalı |
| `project_items` | 7 kolon (`id`, `project_id` → `user_projects` CASCADE, `product_id` → `products` CASCADE, `quantity > 0`, `notes`, iki zaman damgası), `unique(project_id, product_id)`, 2 satır |
| Eski iki tablonun ACL'i | `anon` ve `authenticated` için tablo düzeyi INSERT/UPDATE/DELETE/TRUNCATE var (`role_table_grants`); politikalar `public` rolüne, `auth.uid() = user_id`. Bu bu işin dışındadır (denetim-izi cetveli §7.2 TRUNCATE kalemi); 1b bu tablolara dokunmaz ve yeniden kullanmaz |
| `katalog_model` | 24 kolon; `id uuid` PK; `unique(tenant_id, id)` adı `katalog_model_tenant_id_uq`; `unique(tenant_id, sku)`; **0 satır**; `katalog_aile` 0 satır. `proje_kalem`'e bağlanacak model bugün yok |
| `katalog_model` anon politikası | Yalnız `durum = 'yayinda'` ve bağlı `katalog_aile.durum = 'yayinda'` (kalem RPC'si aynı süzgeci uygular, §4.10) |
| `venthub_quotes` | `sales_project_id uuid` ve `party_role text` VAR, `sales_project_id` üzerinde FK YOK; 1 satır, `sales_project_id` dolu satır 0. `source_project_id` → `user_projects(id)` ON DELETE SET NULL. `venthub_quotes` ve `venthub_orders`'ta adında `cari` geçen kolon yok |
| `admin_audit_log` | 11 kolon (`id`, `at`, `actor`, `table_name`, `row_pk`, `action`, `before`, `after`, `comment`, `tenant_id`, `cagiran_kaynak`); politikalar: `insert_v2` (jwt tenant + `is_admin_user()` + actor), `select_v2` (jwt tenant + `is_admin_user()`), `service_role` |
| `denetim_izi_yaz()` | DEFINER, sahibi postgres, `search_path=public, pg_temp`, gövde md5 `b46118fdcbb66253848410facd94e394`; katalog tablolarında `AFTER INSERT OR DELETE OR UPDATE … FOR EACH ROW`; `row_pk` kolon `id`'den okunur; `atla:<kolon>` bağımsız değişkeni yalnız UPDATE farkından eler (INSERT ve DELETE tüm satırı yazar) |
| `anonymize_user_personal_data(uuid,uuid,boolean)` | DEFINER, `search_path=public`, EXECUTE postgres ve service_role, gövde 5184 karakter, md5 `e78aa5b47c1e2b1a57ce44fd2bfe8413`; `user_projects` satırlarını SİLER ve sayar; tek gövde tanımı `20260816120000_kvkk_data_subject_requests.sql:82`, sonraki migration'lar yalnız ACL değiştirdi |
| Uzantılar, sürüm | `pg_trgm` var; `unaccent` ve `btree_gist` yok; canlı PG 17.6, CI `postgres:16` |
| Stok | `stok_hareket` ve `depo` yok (K19 Adım B inmedi); K19 Adım A migration metninde `anonymize`, `cari`, `proje` geçmiyor (grep sayım 0) |

### 1.3 Kaynak dosyalar (master ve Design-Arsiv; prototip depo dışıdır)

| Kaynak | Ne okundu |
|---|---|
| `apps/site/lib/alan/cari.ts` | `Cari` :61-100, `CariYetkili` :52, `CARI_AYAR0` :156, `cariKod` :170, `bicimHata` :179, `vergiGecerli` :206, `riskTL` :233, `bosCari` :246, `yeniCariAlanlari` :295, `riskKullanimi` :324 |
| `apps/site/lib/hesap/proje.ts` | Site müşterisinin bugünkü proje servisi: liste, oluştur, sil, kalemleri listele, ürün ekle, ürün çıkar (6 işlem; `PROJE_OKUNAN_KOLONLAR` :21-25); tablolara doğrudan RLS ile erişir |
| `apps/site/lib/yetki/**` | Modül ve eylem adları TS'te yok (`roller.ts` yalnız 7 rol ve `PANEL_ROLLERI`); tek kaynak DB (`erp_yetkilerim()`) |
| Prototip `_kart/proje.js` (33 satır) | Yer türleri :9, proje aşamaları :14, taraf rolleri :15, durumlar :21, `silinir` kuralları :30-31 |
| Prototip `_kart/cari.js`, `kayit.js`, `moduller.js` | Cari alan listeleri :11-18; kod üretimi `kayit.js:23` (önek + `-` + 4 hane); `moduller.js` ROLLER :39, ALAN_MODUL :42, YETKI :54 |
| `quote-standard.md` §2 | Satış Projesi, muhatap rolleri `isveren / ana_yuklenici / alt_yuklenici / kiraci`; Satış Projesi ≠ `user_projects` (kural 1) |

Bulunan çelişki (karar bekliyor): prototip kod biçimi `C-0001` (`kayit.js:23`), `cari.ts:170` ve `cari.test.ts:60-62` `C0001` üretiyor
(`__eslik__/cari.json` de `C0001`). Eşlik dosyası prototipten üretilmişti; prototip sonradan değişmiş olabilir. Hangisinin doğru olduğu bu planda belirlenemedi (Soru 2).

## 2. Girdiler ve kararlar (1b'yi ilgilendirenler)

| Kaynak | Karar | Bu planda nerede |
|---|---|---|
| OPS 14 Aralık | Proje ve yer `satis` modülünün yetkisinde | §6 |
| OPS 14 Aralık (düzeltme) | Cari finans kolonlarını (`risk_limiti`, `blokaj`, `blokaj_neden`, `vade_gun`, `odeme`, `muhasebe_kodu`) yalnız super_admin ve admin DEĞİŞTİRİR; ayrı DEFINER RPC; panel UPDATE grant'inde yok | §5 |
| OPS (ALT-307 emri, 15 Aralık) | Finans kolonlarını super_admin, admin ve muhasebe GÖREBİLİR | §5 (okuma kapısı) |
| OPS 14 Aralık | `proje_kalem` 1b'de, `katalog_model`'e bağlı; eski `product_id` yalnız kaynak alanı | §4.10 |
| OPS-718 | `muhasebe` = `tenant_roles` 8. sistem rolü; `user_profiles_role_check` 7'de kalır | §5, §6 |
| Ortak temel §3 | `user_projects`, `project_items`, `site_settings` yeniden kullanılmaz; yeni tablo + kaynak alanı | §4.8, §4.10 |
| OPS 15 Aralık | ERP-2a `satis_proje_tarafi.cari_id` için bileşik FK `(tenant_id, cari_id)` → `cari(tenant_id, id)`; `cari`'de `unique(tenant_id, id)` şart | §4.1, §11 |
| Challenger 2.1 | Müşteri hiçbir ERP tablosuna doğrudan erişmez; yazım ve okuma DEFINER RPC; proje durumu `acik` sabit, en çok 50 proje | §4.8, §7 |
| Challenger 2.3 | Çağıranı kapalı her fonksiyonda `revoke all … from public, anon, authenticated`; bekçi `anon-definer-yetki.test.ts` | §7, §9 |
| Challenger 2.4 | `kod` hiçbir rolün grant'inde yok; yalnız tetik; verilmiş kodda sayaç `greatest` | §4.1, §7 |
| Challenger 2.5, 2.6 | Panelsiz önce; NULL kiracıda fail-closed | 1a'da `erp_kiracim()` ve `erp_yetki_ic` içinde zaten var; 1b politikaları onlara dayanır |
| Challenger 2.8 | `not` ayrılmış sözcük: DB kolonu `aciklama` | §4 |
| Challenger 2.9 | Politikada satır argümanı yok; initplan kalıbı; gölgede 10 bin satır `EXPLAIN ANALYZE` | §6, §9 (K14) |
| Challenger 2.10 | Gölgede `auth.uid()` claim okur | 1a betiği :51-73 kalıbı aynen |
| Challenger 2.12 | Denetim izi; KVKK kapsamı (`anonymize_user_personal_data` `kullanici_tercih`, `proje.kullanici_id`, `cari.kullanici_id`); `kullanici_id` FK `on delete set null` | §8 |
| Challenger (düşük) | `sorumlu_id`, `yukleyen_id` → `user_profiles(id)`; CHECK kalıbı M1 ile aynı | §4 |

## 3. Ortak kalıp (1a'dan çıkarılan; 1b aynen izler)

1. `set lock_timeout = '5s'; set statement_timeout = '60s'; begin; … commit;` (1a :95-98). `do $guard$` nöbetçisi uygulama anında ACL, tablo sayısı ve RLS durumunu denetler (1a :721-764).
2. Sıra: önce fonksiyonlar, sonra tablolar ve politikalar (politika başvurduğu fonksiyonun var olmasını ister; 1a :62-63).
3. Her tablo: `tenant_id uuid not null` DEFAULT YOK, `tenants(id)` FK; id'li tabloda `unique (tenant_id, id)`; çocuklarda bileşik FK `(tenant_id, parent_id)`; `enable row level security`; `revoke all on table … from public, anon, authenticated`; `authenticated`'a yalnız gereken kolonlar için kolon grant'i; anon'a hiçbir şey (1a :56-57).
4. CHECK ve FK'ler `CREATE TABLE` içinde (tablolar bu işlemde yaratılıyor ve boş; INV-MIGRATION-3 yalnız mevcut tabloya `ALTER … ADD CONSTRAINT` için NOT VALID ister, 1a :58-59). Mevcut tabloya kısıt eklenmez.
5. Politikalar `(select public.erp_kiracim())` ve `(select public.erp_yetki_k('<modül>','<eylem>'))` biçiminde; satır argümanı yok (1a :47, emsal `20261103180000_alt146_dsr_insert_initplan.sql`).
6. `created_at`, `updated_at` + `set_updated_at()` tetiği (1a :364-366).
7. Her yeni fonksiyon `security definer`, `set search_path = ''`, tam nitelikli adlar, `revoke all … from public, anon, authenticated, service_role`, çağıranı olan RPC için açık `grant execute … to authenticated` (1a :120-121, :255).
8. Geri alma: ERP-1a geri almayı migration başlığına yorum olarak yazdı (1a :76-91; `scripts/db/geri-alma/` altında dosyası yok). 1b K19 emsalini izler: `scripts/db/geri-alma/<damga>_<ad>.geri-al.sql` (elle, tek işlem, ön-guard, gövde md5 doğrulaması), ayrıca migration başlığında özet.

## 4. Tablolar

Tür sütunundaki `text` alanların her biri: isteğe bağlıysa `check (col is null or btrim(col) <> '')`. Boş dize yerine NULL saklanır; `''` ↔ NULL eşlemesi servis katmanındadır (TS tarafı `''` kullanıyor, `bosCari()` :246-279).
Uzunluk üst sınırları (kısa alan 200, uzun metin 2000 karakter) kaynak değil güvenlik önlemidir ve Soru 7'de onaya sunulur.

### 4.1 `cari` (kaynak: `cari.ts:61-100`, `cari.js:11-18`)

| Kolon | Tür ve kısıt | Not |
|---|---|---|
| `id` | `uuid` PK `default gen_random_uuid()` | |
| `tenant_id` | `uuid not null`, DEFAULT yok, FK `tenants(id)` | |
| `kod` | `text not null`; `check (kod ~ '^C-[0-9]{4,}$')` (biçim Soru 2) | Yalnız tetik yazar; `unique (tenant_id, kod)` |
| `tur` | `text not null default 'tuzel'`; `in ('tuzel','sahis')` | `cari.ts:64` |
| `unvan` | `text not null`, `btrim <> ''` | |
| `kisa_ad`, `vergi_dairesi`, `sektor`, `web`, `uyari`, `grup`, `etiket`, `aciklama` | `text null` | `aciklama` = TS `not` (challenger 2.8). `grup` fiyat grubu; FK yok (Fiyatlar tablosu karar bekler) |
| `vergi_no` | `text null`; `check (vergi_no ~ '^[0-9]{10,11}$')` | `bicimHata` :182 "kaydı durdurur" (:173-178 yorumu); servis yalnız rakamı saklar (TS boşluklu kabul ediyor) |
| `efatura`, `e_irsaliye`, `bayi` | `boolean not null default false` | `e_irsaliye` ve `bayi` yalnız `cari.ts`'de (`cari.js` yok); `cari.ts` daha yeni |
| `senaryo` | `text not null default 'ticari'` | Değer kümesi için kaynak yok, CHECK konmadı (Soru 8) |
| `ana_cari_id` | `uuid null`; bileşik FK `(tenant_id, ana_cari_id)` → `cari(tenant_id, id)`; `check (ana_cari_id <> id)` | Döngü tetiği (§7) |
| `kanal` | `text[] not null default '{}'`; `kanal <@ array['eposta','telefon','whatsapp']` | `cari.js:15` |
| `teslim` | `text null`; `in ('fabrika','depo','santiye')` | `cari.js:16` |
| `roller` | `text[] not null default '{musteri}'`; `roller <@ array['musteri','tedarikci','muteahhit','mekanik','musavir','isletmeci']` | `cari.js:11` |
| `para` | `text not null default 'TRY'`; `in ('TRY','USD','EUR')` | `cari.js:14` |
| `sorumlu_id` | `uuid null`, FK `user_profiles(id)` ON DELETE SET NULL | Kiracı tetiği (§7) |
| `pasif` | `boolean not null default false` | Cari silinmez, pasiflenir; DELETE grant'i yok |
| `fatura_unvan`, `fatura_etiket`, `tevkifat` | `text null` | `cari.ts` `fatura{}`; `tevkifat` finans listesinde YOK (Soru 5) |
| `fatura_eposta` | `text null`; `~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'` | `bicimHata` :186 yetkili e-postası ile aynı kural |
| `kullanici_id` | `uuid null`, FK `user_profiles(id)` ON DELETE SET NULL; `unique (tenant_id, kullanici_id) where kullanici_id is not null` | Site müşterisi ↔ cari bağı (ortak temel §3). **Hiçbir panel rolünün INSERT/UPDATE grant'inde yok:** bağlama akışı (hesap açılışında e-posta eşleşmesi, quote-standard §2.5) ERP-2a'dadır; ona kadar yalnız `service_role` yazar. Tekillik sıkı başlar (gevşetmek bir DROP INDEX) |
| `created_at`, `updated_at` | `timestamptz not null default now()` | |

`cari_finans`'a taşınan alanlar (§4.2) bu tabloda YOKTUR: `vade`, `odeme`, `risk`, `blokaj`, `blokaj_neden`, `muhasebe_kodu`.
`bakiye` hiçbir tabloda saklanmaz: ekstre bakiyesi ERP-3 ön muhasebesinden türetilir (`riskKullanimi` :324 girdisi); türetilmiş değeri saklamak ikinci kaynak olur.
Benzersizlik: `unique (tenant_id, id)` (ERP-2a bileşik FK'si için şart), `unique (tenant_id, kod)`. `vergi_no` tekil DEĞİL (prototip mükerrerde yalnız uyarır, `cari.js:36 benzer`); mükerrer arama için `(tenant_id, vergi_no) where vergi_no is not null` indeksi.
İndeksler: `(tenant_id, ana_cari_id) where ana_cari_id is not null`, `(sorumlu_id) where sorumlu_id is not null`, `(kullanici_id)` kısmi tekil indeksi zaten karşılar. Metin arama indeksi bu işte YOK (tablo boş, ölçülecek veri yok; 10 bin satır ölçümünden sonra ayrı iş).

### 4.2 `cari_finans` (kaynak: OPS kararı; `cari.ts` `vade`, `odeme`, `risk`, `blokaj`, `blokajNeden`, `fatura.muhasebeKodu`)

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
| `created_at`, `updated_at` | `timestamptz not null default now()` | |

Satırı `cari` INSERT'inden sonra bir tetik oluşturur (§7); satır yoksa "cari var, finansı yok" durumu doğmaz. İstemci bu tabloyu hiçbir koldan okuyamaz ve yazamaz (§5).

### 4.3 `cari_yetkili` (kaynak: `cari.ts:52`, `cari.js` `yeniYetkili`)

`id`, `tenant_id`, `cari_id` (bileşik FK → `cari`, ON DELETE CASCADE), `ad`, `unvan`, `tel`, `eposta`, `birincil boolean not null default false`, zaman damgaları.
`eposta ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'`; `tel ~ '^[0-9[:space:]()+-]+$' and length(regexp_replace(tel, '[^0-9]', '', 'g')) >= 10` (`bicimHata` :186-187).
`unique (tenant_id, id)`; kısmi tekil `(tenant_id, cari_id) where birincil`.
Servis sözleşmesi (ADMIN): birincili değiştirirken önce eskiyi düşürüp sonra yenisini işaretler (kısmi tekil indeks ertelenemez).

### 4.4 `cari_adres`

`id`, `tenant_id`, `cari_id` (CASCADE), `tur` (`fatura`, `sevk`, `santiye`; `cari.js:13`), `ad`, `adres`, `posta_kodu`, `ilce`, `il`, `ulke default 'Türkiye'`, `birincil`, zaman damgaları.
Kısmi tekil `(tenant_id, cari_id) where birincil` (cari başına tek birincil: `cari.js` `sehir()` birincili ya da ilkini alır; tür başına birincil için kaynak yok, Soru 8).

### 4.5 `cari_banka` (finans kapısı, §6)

`id`, `tenant_id`, `cari_id` (CASCADE), `banka`, `sube`, `iban` (`char_length <= 34`, ISO 13616 üst sınırı; sağlama toplamı doğrulaması yok, TS'te de yok), `para` (3 değer), `birincil`, zaman damgaları. Kısmi tekil `(tenant_id, cari_id) where birincil`.

### 4.6 `cari_teminat` (finans kapısı, §6)

`id`, `tenant_id`, `cari_id` (CASCADE), `tur` (`cek`, `senet`, `mektup`, `nakit`, `ipotek`; `cari.js:18`), `tutar numeric(18,4) null check (tutar is null or tutar >= 0)`, `para` (3 değer), `vade date null`, `aciklama` (TS `not`), zaman damgaları.

### 4.7 Çıkarılan: `cari_dosya`

ERP-1 planında vardı (`depo_yolu text`, `yukleyen_id`). Prototipte yalnız `dosyalar: []` var (`cari.js:17`); depolama kovası ve politikası bu işte yok. Kova olmadan tablo yalnız serbest bir yol alanıdır: bir kullanıcı başka kiracının nesne yolunu kendi kaydına yazabilir ve ileride o yoldan imzalı adres üreten ilk kod başka kiracının dosyasını verir.
Öneri: depolama kartıyla birlikte, `check (depo_yolu like tenant_id::text || '/%')` ve kova politikasıyla gelir. OPS isterse 1b'ye eklenir (bu kısıtla, Soru 6).

### 4.8 `proje` (kaynak: `proje.js:14-21`; `user_projects` ölçümü §1.2)

| Kolon | Tür ve kısıt | Not |
|---|---|---|
| `id`, `tenant_id` | uzun kalıp (§3) | `unique (tenant_id, id)` ve `unique (tenant_id, id, kaynak)` (alt tablonun bileşik FK'si için) |
| `kaynak` | `text not null default 'ofis'`; `in ('ofis','musteri')` | Panelin açtığı Satış Projesi mi, site müşterisinin yaşayan listesi mi. Değişmez (tetik). Panel INSERT grant'inde yok: panel yalnız `ofis` yazar (varsayılan) |
| `kod` | `text null`; `check ((kaynak = 'ofis') = (kod is not null))`; `kod ~ '^P-[0-9]{4,}$'` | `unique (tenant_id, kod)`. Yalnız `ofis` satırı koda sahiptir. Müşteri projesi sayaç almaz: sayaç satırı işlem sonuna kadar kilitli kalır (1a :64-66); herkese açık uçta kiracı çapında kilit ve personelin görmediği kodlarla boşluk üretirdi |
| `ad` | `text not null`, `btrim <> ''` | |
| `aciklama` | `text null` | `user_projects.description` ve prototip `not` |
| `asama` | `text not null default 'ihale'`; `in ('ihale','tasarim','uygulama','tamamlandi')` | `proje.js:14`. Evredir, geri gidebilir (kural 11 durum için) |
| `durum` | `text not null default 'acik'`; `in ('acik','kazanildi','kaybedildi','iptal')` | `proje.js:21`. Monoton tetik (§7) |
| `sorumlu_id` | `uuid null`, FK `user_profiles(id)` ON DELETE SET NULL | |
| `kapanis` | `date null` | |
| `kullanici_id` | `uuid null`, FK `user_profiles(id)` **ON DELETE CASCADE**; `check ((kaynak = 'musteri') = (kullanici_id is not null))` | Müşteri listesi kullanıcının kendi verisidir (eski `user_projects.user_id` → `auth.users` da CASCADE). `ofis` satırında NULL |
| `kaynak_user_project_id` | `uuid null`, FK YOK; `unique` kısmi (`where kaynak_user_project_id is not null`) | Eski kayıttan aktarımın izi (1 proje, 2 kalem; aktarım ayrı karar, canlı veri yazımı). FK konmaz: eski tablo emekli olacak (FK `drop table`'ı engeller), tenant'sızdır (kiracıyı doğrulayamaz) ve KVKK ile satırı siliniyor |
| `created_at`, `updated_at` | | |

Alt tablo `proje_yer` ve `proje_kalem`, `(tenant_id, proje_id, proje_kaynak)` bileşik FK'siyle `proje(tenant_id, id, kaynak)`'a bağlanır ve `proje_kaynak` sabitidir (1a `role_permissions.rol_sistem` hilesi, migration :416-438): kalem yalnız müşteri projesine, yer yalnız ofis projesine bağlanabilir; politikada alt sorgu gerekmez.
İndeksler: `(tenant_id, kaynak, durum)`, `(sorumlu_id) where sorumlu_id is not null`, `(kullanici_id) where kullanici_id is not null`.
Silme: **1b'de `proje` için hiçbir istemci rolüne DELETE grant'i yok.** Prototip kuralı "teklifi olan proje silinmez" (`proje.js:30`) teklif bağı gelmeden uygulanamaz (`venthub_quotes.sales_project_id` üzerinde FK yok, §1.2); silme yerine `durum = 'iptal'` kullanılır. ERP-2a FK'yi `ON DELETE RESTRICT` kurunca silme açılması ayrı karardır. Müşteri projesinin silinmesi RPC ile (`proje_musteri_sil`).

### 4.9 `yer` ve `proje_yer` (kaynak: `proje.js:9-13`)

`yer`: `id`, `tenant_id`, `kod` (`Y-0001` biçimi; `check (kod ~ '^Y-[0-9]{4,}$')`, tetik), `ad not null`, `tur` (`avm`, `otel`, `restoran`, `ofis`, `hastane`, `fabrika`, `konut`, `okul`, `diger`), `ust_id` (bileşik FK `(tenant_id, ust_id)` → `yer(tenant_id, id)` ON DELETE RESTRICT; `check (ust_id <> id)`; döngü tetiği), `il`, `ilce`, `adres`, `aciklama`, zaman damgaları. `unique (tenant_id, id)`, `unique (tenant_id, kod)`.
Silme: `proje.js:31` "içinde yer ya da projesi olan yer silinmez": `ust_id` kendi FK'si ve `proje_yer.yer_id` FK'si RESTRICT; DELETE grant'i `satis` `sil` eylemine bağlı (§6).
`proje_yer`: `id` (denetim satırı `row_pk` alsın diye), `tenant_id`, `proje_id`, `proje_kaynak` (`check (proje_kaynak = 'ofis')`, `default 'ofis'`), `yer_id` (bileşik FK → `yer`, RESTRICT), `unique (tenant_id, proje_id, yer_id)`; proje silinince (service_role) CASCADE.

### 4.10 `proje_kalem` (kaynak: OPS 14 Aralık; `project_items` ölçümü §1.2)

| Kolon | Tür ve kısıt | Not |
|---|---|---|
| `id` | `uuid` PK | |
| `tenant_id` | `uuid not null`, FK `tenants(id)` | |
| `proje_id`, `proje_kaynak` | bileşik FK `(tenant_id, proje_id, proje_kaynak)` → `proje(tenant_id, id, kaynak)` ON DELETE CASCADE; `proje_kaynak default 'musteri' check (proje_kaynak = 'musteri')` | Yalnız müşteri projesine |
| `katalog_model_id` | `uuid not null`; bileşik FK `(tenant_id, katalog_model_id)` → `katalog_model(tenant_id, id)` ON DELETE RESTRICT | `katalog_model_tenant_id_uq` canlıda var (§1.2) |
| `adet` | `integer not null default 1 check (adet > 0)` | `project_items.quantity > 0` ile aynı; üst sınır için kaynak yok (Soru 7) |
| `aciklama` | `text null` | `project_items.notes` |
| `kaynak_product_id` | `uuid null`, FK YOK | Eski `product_id` yalnız aktarım izi (OPS kararı). Eski `products.id` ile `katalog_model.id` arasında eşleme tablosu yok; aktarım ayrı karar |
| `created_at`, `updated_at` | | |

`unique (tenant_id, proje_id, katalog_model_id)` (eski `unique(project_id, product_id)` karşılığı). Kalem canlı liste satırıdır: donmuş kopya (ad, sku) tutulmaz; katalog modeli arşive alınsa da FK satırı korur.
Tabloya istemci erişimi YOKTUR: grant yok, restrictive yasak politikası (ALT-173 kalıbı), okuma ve yazma yalnız müşteri RPC'leri. Kalem denetim izine alınmaz (§8). Bugün `katalog_model` 0 satır olduğundan tablo canlıda boş kalacaktır; kalem RPC'sinin gerçek sınaması gölgede tohumlu modelle yapılır.

## 5. Finans kolonlarının gizlenmesi: seçenekler ve karar

İstenen: finans kolonlarını yalnız super_admin, admin ve muhasebe görsün; yalnız super_admin ve admin değiştirsin (OPS 14-15 Aralık).

| Seçenek | Çalışır mı | Gerekçe |
|---|---|---|
| (a) `cari` kolonlarında kolon grant'i | **Hayır, tek başına** | Postgres grant'i rol bazlıdır; super_admin, admin, sales, muhasebe hepsi `authenticated`'dır (challenger 2.1). Grant'i `authenticated`'dan kaldırırsan admin de okuyamaz. Ek olarak kolon grant'li tabloda `select *` hata verir; liste ekranları açık kolon listesine mecbur kalır |
| (b) Ayrı tablo + okuma/yazma RLS politikası (RPC'siz) | Çalışır | RLS satır gizler, `cari_finans` satırı yetkisize görünmez. Ama OPS kararı DEFINER RPC diyor; ayrıca bir ileri politika hatası (permissive `using (true)`) bütün finansı açar |
| **(c) Ayrı tablo + istemciye SIFIR grant + restrictive yasak politikası + yalnız DEFINER RPC** | **Seçilen** | OPS kararına uyar; ERP-1a'nın `erp_sayac` kalıbıyla aynı ve ALT-173 bekçisi (`restrictive-izin-listesi.test.ts`) zaten bu sınıfı sınıyor. İleride biri yanlışlıkla permissive politika ya da grant eklese bile restrictive `false` tutar. Bedel: liste ekranında finans kolonu görmek RPC çağrısıdır (sayfa için kimlik dizisi verilir) |
| (d) `security_invoker` görünüm | Hayır | Görünüm de aynı rolle çalışır; satır içi rol ayrımı yoktur |

**Karar kapıları** (DEFINER RPC içinde, ERP-1a fonksiyonlarını çağırarak; yeni karar fonksiyonu yok):

| İşlem | Kapı | 1a tohumuna göre kimler |
|---|---|---|
| Okuma | `erp_yetki_k('cari','onayla') or erp_yetki_k('muhasebe','gor')` | super_admin, admin (ikisinde `cari` modülü ve `onayla` var); `muhasebe` rolü (`muhasebe` modülünde `gor`); firma rolü yalnız `onayla` eylemi ve cari'ye eşlenen alanda `g` taşıyorsa ya da `fatura` alanında `g` varsa. `sales`, `moderator`, `warehouse`, `viewer`, `user`: hayır |
| Yazma | `erp_yetki_k('cari','onayla')` | super_admin, admin; muhasebe YAZAMAZ (14 Aralık düzeltmesi: Cari'ye giremez); firma rolü yalnız `onayla` eylemi tanımlıysa |

Neden `onayla`: prototipte `onayla` ve `maliyet` yalnız super_admin ve admin'dedir (`moduller.js:52-54` yorumu ve YETKI tablosu); risk limiti, vade ve blokaj iç onay sınıfı bir karardır. Neden okumada `muhasebe.gor` ile birleşim: muhasebe rolünün `cari` modülü yoktur, ama finans verisini görmesi istendi; paket kapısı için de `cari` modülü açık olmayan kiracıda super_admin'in `onayla` kolu çalışmaz, `muhasebe` kolu çalışır.
Sonuç: muhasebe `cari` tablosuna giremediği için finans RPC'si cari kimliğini (`kod`, `unvan`) kendi dönüşünde taşır; ham `cari` satırı dönmez. ERP-3 belge servisleri cari kimliğini DEFINER ile getirir (Soru 4).

`cari_banka` ve `cari_teminat` ayrı tablolardır, kolon gizleme sorunu yoktur; politikaları aynı finans kapılarını kullanır (okuma: yukarıdaki okuma kapısı; yazma: `cari.onayla`). OPS bu iki tabloyu finans saymıyorsa `cari.gor/ekle/degistir`'e indirilir (Soru 5).

Satışçının blokajı bilmesi gerekir (teklif hazırlarken uyarı): finans tablosu kapalı olduğundan yalnız `blokaj` bayrağını döndüren `cari_blokaj_mi(p_cari_id)` RPC'si `cari.gor` yetkisiyle açılır (başka finans alanı dönmez). Risk karar mantığı (`riskKullanimi` :324) ERP-2a/3'te sunucuda DEFINER fonksiyonla koşar ve istemciye yalnız karar döner; `cari_finans` ham değeri satışçıya gitmez.

## 6. Politikalar ve kolon grant'leri

Ortak ilk koşul her politikada: `tenant_id = (select public.erp_kiracim())`. `erp_kiracim()` panelsiz (`user`), oturumsuz ve profilsiz çağıran için NULL döner, yani müşteri hiçbir ERP tablosunda satır görmez (1a :105-121).
`X(m,e)` = `(select public.erp_yetki_k('m','e'))`. İstemci DELETE ve TRUNCATE hiçbir tabloda grant edilmez, aksi yazılmadıkça.

| Tablo | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `cari` | `X(cari,gor)` | `X(cari,ekle)` | `X(cari,degistir)` | yok (pasiflenir) |
| `cari_finans` | grant yok | grant yok | grant yok | grant yok; restrictive `for all to anon, authenticated using (false) with check (false)` |
| `cari_yetkili`, `cari_adres` | `X(cari,gor)` | `X(cari,ekle)` | `X(cari,degistir)` | `X(cari,degistir)` (kartı düzenlerken satır çıkarmak; `sil` eylemi varlık silmedir) |
| `cari_banka`, `cari_teminat` | `X(cari,onayla)` ya da `X(muhasebe,gor)` | `X(cari,onayla)` | `X(cari,onayla)` | `X(cari,onayla)` |
| `yer` | `X(satis,gor)` | `X(satis,ekle)` | `X(satis,degistir)` | `X(satis,sil)` (FK RESTRICT içindekini korur) |
| `proje` | `kaynak = 'ofis'` ve `X(satis,gor)` | `X(satis,ekle)` | `kaynak = 'ofis'` ve `X(satis,degistir)` | yok (§4.8) |
| `proje_yer` | `X(satis,gor)` | `X(satis,ekle)` | yok (sil-ekle) | `X(satis,degistir)` |
| `proje_kalem` | grant yok | grant yok | grant yok | grant yok; restrictive yasak politikası |

**Kolon grant'leri** (`authenticated`'a; yazılmayan kolon grant dışıdır):

| Tablo | INSERT kolonları | UPDATE kolonları |
|---|---|---|
| `cari` | `tenant_id, tur, unvan, kisa_ad, vergi_dairesi, vergi_no, efatura, senaryo, e_irsaliye, bayi, sektor, web, ana_cari_id, kanal, teslim, uyari, roller, grup, para, sorumlu_id, etiket, aciklama, pasif, fatura_unvan, fatura_eposta, fatura_etiket, tevkifat` | aynı liste, `tenant_id` hariç. **`id`, `kod`, `kullanici_id`, zaman damgaları grant dışı** |
| `cari_yetkili` | `tenant_id, cari_id, ad, unvan, tel, eposta, birincil` | `ad, unvan, tel, eposta, birincil` |
| `cari_adres` | `tenant_id, cari_id, tur, ad, adres, posta_kodu, ilce, il, ulke, birincil` | `tur, ad, adres, posta_kodu, ilce, il, ulke, birincil` |
| `cari_banka` | `tenant_id, cari_id, banka, sube, iban, para, birincil` | `banka, sube, iban, para, birincil` |
| `cari_teminat` | `tenant_id, cari_id, tur, tutar, para, vade, aciklama` | `tur, tutar, para, vade, aciklama` |
| `yer` | `tenant_id, tur, ad, ust_id, il, ilce, adres, aciklama` | `tur, ad, ust_id, il, ilce, adres, aciklama` |
| `proje` | `tenant_id, ad, aciklama, asama, sorumlu_id, kapanis` | `ad, aciklama, asama, durum, sorumlu_id, kapanis` (**`kaynak`, `kod`, `kullanici_id`, `kaynak_user_project_id` grant dışı**) |
| `proje_yer` | `tenant_id, proje_id, yer_id` | yok |

Müşteri (`user` rolü) bu tablolara doğrudan erişmez; müşteri verisi §7'deki RPC'lerle yürür. Müşterinin cari okuması 1b'de YOK (kaynakta ihtiyaç yok, challenger 2.1).

## 7. Fonksiyonlar, tetikler ve ACL

Hepsi `security definer`, sahibi postgres, `set search_path = ''`, tam nitelikli adlar. "Kimseye açık değil" = `revoke all … from public, anon, authenticated, service_role`.

| Fonksiyon | Tür | Ne yapar | ACL |
|---|---|---|---|
| `erp_kod_tetigi()` | tetik: BEFORE INSERT ve BEFORE UPDATE OF kod, `cari`, `yer`, `proje` (`tg_argv[0]` = tur) | INSERT'te `kod` boşsa `erp_sayac_al(tenant_id, tur)` ile `C-0001` biçiminde üretir; kod verilmişse (yalnız service_role içe aktarımı) sayacı `greatest(son, koddaki sayı)` yapar; `proje.kaynak = 'musteri'` için hiçbir şey yapmaz. Çağıran uygulama kullanıcısıysa (`auth.uid()` dolu) `new.tenant_id = erp_kiracim()` değilse sayaca dokunmadan 42501 verir (BEFORE tetik WITH CHECK'ten önce çalışır; başka kiracının sayaç satırı kilitlenmesin; K5'te ölçülecek varsayım). UPDATE'te `kod` değişirse hata | kimseye açık değil |
| `erp_agac_dongu_kapisi()` | tetik: BEFORE INSERT/UPDATE OF `ana_cari_id` (`cari`), `ust_id` (`yer`) | Özyinelemeli CTE ile atalarda kendisi var mı bakar; varsa 23514. Dinamik SQL yok, iki dal | kimseye açık değil |
| `erp_proje_durum_tetigi()` | tetik: BEFORE UPDATE, `proje` | `durum`: `acik` → `kazanildi`, `kaybedildi`, `iptal`; sonuç durumlarından çıkış yok (kural 11). `kaynak`, `kullanici_id`, `tenant_id` değişimi reddedilir | kimseye açık değil |
| `erp_kullanici_kiraci_kapisi()` | tetik: BEFORE INSERT/UPDATE, `cari` (`sorumlu_id`, `kullanici_id`), `proje` (`sorumlu_id`, `kullanici_id`) | Verilen kullanıcı `user_profiles.tenant_id` ile satırın kiracısında değilse 23514. `user_profiles`'a `unique(tenant_id,id)` eklenemediği için (dokunulmaz) FK yerine tetik | kimseye açık değil |
| `erp_cari_finans_tohumu()` | tetik: AFTER INSERT, `cari` | `cari_finans` satırını `firma_ayar` `cari` alanındaki `vade` ve `odeme` ile, yoksa `CARI_AYAR0` değerleriyle (`cari.ts:156`: vade 30, odeme havale) açar. Bozuk ayar değeri hata değil, sabit değere düşer (cari açılışı ayar yüzünden durmaz) | kimseye açık değil |
| `cari_finans_oku(p_cari_idler uuid[])` | RPC | `(cari_id, kod, unvan, vade_gun, odeme, risk_limiti, blokaj, blokaj_neden, muhasebe_kodu, updated_at)` döner. Kapı: finans okuma (§5). Her kimlik çağıranın kiracısında doğrulanır (DEFINER RLS'i atlar; ALT-136 emsali). Dizi boyutu üst sınırı (öneri 200, kaynak yok, Soru 7) | `grant execute … to authenticated` |
| `cari_finans_liste(p_limit integer, p_sonra_kod text)` | RPC | Aynı kolonlar, `kod` sırasıyla anahtar kümeli sayfalama. Muhasebe rolünün cari listesine girememesi yüzünden finans listesinin kendisidir | authenticated |
| `cari_finans_yaz(p_cari_id, p_vade_gun, p_odeme, p_risk_limiti, p_blokaj, p_blokaj_neden, p_muhasebe_kodu)` | RPC | Tüm finans formunu tek birim olarak yazar; kapı: `cari.onayla`; değer doğrulamaları RPC içinde de (CHECK'in yanında); güncellenen satırı döner. Denetim tetiği değişikliği `admin_audit_log`'a yazar | authenticated |
| `cari_blokaj_mi(p_cari_id uuid)` | RPC | Yalnız `boolean`; kapı: `cari.gor`; cari bu kiracıda yoksa NULL | authenticated |
| `proje_musteri_kaydet(p_ad text, p_aciklama text)` | RPC | `kaynak='musteri'`, `kullanici_id = auth.uid()`, `durum='acik'` sabit, `kod` NULL; ad kırpılır, boş reddedilir; kullanıcı başına en çok 50 proje (challenger 2.1; kullanıcı başına `pg_advisory_xact_lock` ile eşzamanlı aşım yok). Kiracı `user_profiles.tenant_id`'den okunur (`erp_kiracim()` panelsizde NULL döner, müşteri için kullanılamaz) | authenticated |
| `proje_musteri_listesi()` | RPC | Çağıranın projeleri: `id, ad, aciklama` (bugünkü `PROJE_OKUNAN_KOLONLAR` karşılığı) | authenticated |
| `proje_musteri_sil(p_proje_id uuid)` | RPC | Yalnız çağıranın `musteri` projesi; kalemler CASCADE; satır yoksa "bulunamadi" | authenticated |
| `proje_musteri_kalemleri(p_proje_id uuid)` | RPC | `id, katalog_model_id, adet`; proje çağıranın değilse "bulunamadi" (boş liste ile karışmaz) | authenticated |
| `proje_musteri_kalem_ekle(p_proje_id, p_katalog_model_id, p_adet)` | RPC | `adet` pozitif tamsayı; model **yayında ve bağlı aile yayında** olmalı (anon politikasıyla aynı süzgeç); aksi durumda yok olan modelle AYNI hata (taslak model kimliği için varlık sorgusu yapılamaz); aynı model tekrar eklenirse tekillik hatası ya da adet toplamı (karar: Soru 7) | authenticated |
| `proje_musteri_kalem_cikar(p_proje_id, p_katalog_model_id)` | RPC | Çağıranın projesinden siler; yoksa "bulunamadi" | authenticated |
| `erp_kvkk_temizle(p_user_id uuid, p_dry_run boolean)` | iç | §8 | kimseye açık değil (yalnız `anonymize_user_personal_data` çağırır) |

Hata kodları 1a ile aynı sözlük: yetki 42501, geçersiz girdi 22023, kayıt yok P0002, boş zorunlu argüman 22004.
Yeni tablolar için tetikler: `set_updated_at` (hepsi), `denetim_izi_yaz()` (§8), kod, ağaç, durum, kullanıcı-kiracı, finans tohumu.
`anon-definer-yetki.test.ts`'e (`anon-definer-yetki.test.ts:341-342` yorumu: "ERP-1a'da tetik fonksiyonu YOK … ERP-1b'de gelir ve o PR bu listeye eklenir") beş tetik fonksiyonu, on RPC ve `erp_kvkk_temizle` kolları eklenir: `anon` ve `PUBLIC` EXECUTE false; tetik ve iç fonksiyonlarda `authenticated` ve `service_role` da false; RPC'lerde `authenticated` true.

## 8. Denetim izi ve KVKK

### 8.1 Denetim izi

Cetvel `denetim-izi-standard.md` §1: veriyi kim değiştirirse değiştirsin değişiklik `admin_audit_log`'a düşer ve düşmediği hâl kırmızıdır.
Hedef tablo ölçüldü (§1.2): mevcut `admin_audit_log` ve mevcut `denetim_izi_yaz()` yeterli; yeni olay tablosu açılmaz.
`AFTER INSERT OR UPDATE OR DELETE … FOR EACH ROW EXECUTE FUNCTION public.denetim_izi_yaz()` tetiği şu tablolara konur: `cari`, `cari_finans`, `cari_yetkili`, `cari_adres`, `cari_banka`, `cari_teminat`, `yer`, `proje`, `proje_yer`. (Katalog tabloları aynı kalıbı kullanıyor, §1.2.) `row_pk` kolon `id`'den okunduğu için (§1.2) `proje_yer` ve `cari_finans`'a da `id` konuldu (§4.9, §4.2); aksi hâlde bu tablolarda `row_pk` NULL kalırdı.
**`proje_kalem` denetim izine alınmaz:** müşterinin kendi yaşayan listesidir, her ekle-çıkar `admin_audit_log`'a yazılırsa tablo gürültüyle dolar (cetvel §7.2 "okunmayan alarm alarm değildir" emsali: stok/rezervasyon yazımları dışarıda). Cetvel §7.2'ye bu satır PR'da eklenir (cetvelin sahibine haber verilir).
Fail-closed korunur: tetik fonksiyonu hata yakalamaz (`denetim-izi-standard.md` §6 madde 3 ve §4), `cari` yazımı denetim yazamazsa düşer.
**Kişisel veri notu:** `before`/`after` JSON'u satırın tamamını taşır; `cari` (şahıs carinin unvanı ve `vergi_no`'su), `cari_yetkili` (ad, tel, e-posta), `cari_banka` (IBAN) alanları ilk kez `admin_audit_log`'a girer. Okuma `is_admin_user()` ile sınırlı; saklama süresi ve imha kararı yok (Soru 9, MEVZUAT). `denetim_izi_yaz` INSERT ve DELETE'te maskeleme yapmaz; maskeli ikinci bir tetik fonksiyonu bu planın kapsamı dışındadır.

### 8.2 KVKK

`anonymize_user_personal_data` bugün `user_projects` satırlarını siler (§1.2). Yeni tablolarda kullanıcıya bağlı üç alan var; kapsam:

| Alan | İşlem |
|---|---|
| `proje` (`kaynak = 'musteri'`, `kullanici_id = p_user_id`) | SİL (kalemleri CASCADE ile gider); `ofis` projeler kalır |
| `cari.kullanici_id = p_user_id` | NULL yap (cari ticari kayıttır, saklama yükümlülüğü; silinmez) |
| `kullanici_tercih` (`kullanici_id = p_user_id`) | SİL (1a "ERP-1b'de kapsar" ertelemesi, 1a :635) |

Yapı: yeni iç fonksiyon `erp_kvkk_temizle(p_user_id, p_dry_run)` işlemi yapar ve sayıları jsonb döner. `anonymize_user_personal_data` yeni migration dosyasında `create or replace` ile üç satır eklenmiş tam gövdeyle yeniden yazılır (`20260816120000…:82` gövdesi taban; ACL ve sahip `create or replace` ile korunur): rapor kurulurken `erp_kvkk_temizle(…, true)` sayıları `silinen` ve `anonimlestirilen` bloklarına girer, dry-run dalından sonra `erp_kvkk_temizle(…, false)` çağrılır. Fonksiyonu iki parçaya bölmek eski gövdeyi değiştirme alanını üç satıra indirir; gövde ayna testi (§9, K16) "eski gövde + yalnız bu üç ekleme" ilkesini ölçer.
Açık: `cari_yetkili` ve `cari_adres` satırları iş ilişkisi içindeki üçüncü kişi verisidir; `kullanici_id` bağı kopsa da satırlar kalır. Saklama kararı yok (Soru 9).

## 9. Kapılar ve testler (aynı PR)

### 9.1 Metin bekçileri (CI'da veritabanı gerekmez)

`src/__tests__/conformance/erp1b-cari-proje.test.ts` (emsal `erp1a-yetki-ayar.test.ts`): migration'daki HER yeni tablo için genel kural (beklenen 10 tablo listesiyle eşleşme); `tenant_id uuid not null` DEFAULT'suz; `unique (tenant_id, id)`; çocuklarda bileşik FK; `enable row level security`; `revoke all … from public, anon, authenticated`; DELETE grant'i olmayan tablolar; `cari_finans` ve `proje_kalem` için grant yokluğu; her fonksiyonda `set search_path = ''` ve `revoke`; politikalarda `(select public.…)` sarması; CHECK değer kümelerinin kaynak listelerle eşitliği (cari ve yer türleri, roller, kanal, ödeme, aşama, durum; prototipten bağımsız yazılmış değerler); `kod` ve `kaynak` grant dışı; TS ayna: `CARI_AYAR0` (`cari.ts:156`) ile `erp_cari_finans_tohumu` sabitleri, `Cari` arayüzünün her alanının DB kolonuna eşlenmesi ya da açık dışlama listesinde olması, `proje.durum` geçiş listesi (TS `lib/alan/proje.ts` yok; durum listesi test dosyasında yazılır, plan §2.9 ayna kalıbı).
`restrictive-izin-listesi.test.ts` IZIN_LISTESI'ne `cari_finans` ve `proje_kalem` (`sinif: 'yasak'`, `komutlar: ['all']`) girer.
`anon-definer-yetki.test.ts` §7 sonu.
`rls-politika-sarma` kapısı: politikalar 1a'daki sarma kalıbını kullandığı için değişiklik gerekmez (ölçülmedi, uygulayıcı doğrular).

### 9.2 CI davranış hattı (postgres:16): `erp1b-cari-proje-pg.test.ts` + `scripts/db/checks/erp1b_cari_proje.sql`

Kalıp 1a ile aynıdır (`siparis-tetik-pg.yml`'e beşinci adım: bugün dört adım var, :120, :124, :129, :134; `VENTHUB_TEST_PG_ZORUNLU=1`, geçici "golge" veritabanları, betik tek işlem ve `rollback`, "IHLAL 0"). Kurulum sırası: önsöz, Supabase varsayılan yetkileri, taban blokları (`tenants`, `user_profiles`, `set_updated_at`, `admin_audit_log`, `denetim_izi_yaz`, `admin_audit_log_cagiran_kapisi`, `katalog_kategori`, `katalog_marka`, `katalog_ust_aile`, `katalog_aile`, `katalog_model` ve FK/UNIQUE ifadeleri), **ERP-1a migration'ı OLDUĞU GİBİ**, sonra 1b migration'ları. Taban bağımlılık zincirinin tam listesi uygulayıcı tarafından çıkarılır (yalnız FK hedefleri çekildi: `katalog_aile` → `katalog_kategori`, `katalog_marka`, `katalog_ust_aile`; bunun ötesi ölçülmedi). Ayrıca `anonymize_user_personal_data` için `data_subject_requests`, `user_addresses`, `user_invoice_profiles`, `shopping_carts`, `wizard_selections`, `contact_messages`, `venthub_orders` tabloları gerekir; bu bağımlılık maliyeti yüzünden gövde ayna testi (K16) metin kolunda, davranış kolu ise yalnız `erp_kvkk_temizle`'yi (bağımlılıksız) sınar.

| Kol | Ölçtüğü | Bilerek bozulmuş kopya (before-proof) |
|---|---|---|
| K1 İzin matrisi | 8 sistem rolü ve bir firma rolü × 10 tablo × 4 komut; beklenen matris §6'dan bağımsız yazılır; oturumsuz (`anon`) ve yetim kullanıcı dahil | `cari_okuma`'dan `erp_kiracim()` koşulunu sök |
| K2 Kiracılar arası | A kiracısı kullanıcısı B satırlarını 10 tabloda 0 görür; B'nin `tenant_id`'siyle INSERT 42501; bileşik FK ihlalleri 23503 (`cari_yetkili.cari_id`, `yer.ust_id`, `proje_kalem.katalog_model_id` başka kiracı); sayaç tetiği başka kiracının sayacını kilitlemeden reddeder | Bileşik FK'yi düz FK yap; tetikteki kiracı kapısını sök |
| K3 Panelsiz ve oturumsuz | `user` rolü ve oturumsuz: 10 tabloda 0 satır; müşteri RPC'leri yalnız kendi satırlarını görür | `user` kapısını sök (1a `erp_kiracim` kalıbı) |
| K4 Finans gizleme | sales, moderator, warehouse, viewer, user: `cari_finans` okuma/yazma 42501, `cari_finans_oku` 42501; muhasebe okur ama `cari_finans_yaz` 42501; admin ve super_admin okur ve yazar; yalnız `onayla` taşıyan firma rolü yazar; `cari` üzerinde `kod`, `kullanici_id`, `kaynak` UPDATE/INSERT 42501 (kolon grant); permissive politika + grant verilse bile restrictive tutar (1a K7b emsali) | `cari_finans`'a `authenticated` SELECT grant'i ekle; yazma kapısını `gor`'a indir |
| K5 Kod sayacı | 200 ardışık cari: `C-0001…C-0200` tekil ve boşluksuz; kiracılar ve türler bağımsız; savepoint geri alınınca sayaç geri döner; service_role `C-0500` verirse sonraki `C-0501`; kod değişimi reddedilir; `proje` müşteri satırı sayaç tüketmez | Kod tetiğini sök; `greatest`'i düşür |
| K6 Ağaç | `yer` A→B→A reddi (23514), kendi kendinin atası reddi, 5 derinlik; `cari.ana_cari_id` aynı | Döngü tetiğini sök |
| K7 Proje durumu | `acik`→üç sonuç geçer; sonuçtan çıkış reddedilir; `asama` geri gidebilir; `kaynak` değişimi reddedilir | Durum tetiğini sök |
| K8 Müşteri RPC | 51. proje reddi; başkasının projesi "bulunamadi" (boş liste değil); yayında olmayan ve olmayan model AYNI hata; `adet <= 0` reddi; `durum` her zaman `acik`; `kod` NULL; silince kalemler gider; `proje_kalem` doğrudan SELECT 42501 | Yayın süzgecini sök; sahiplik kontrolünü sök |
| K9 KVKK | `erp_kvkk_temizle` dry-run sayar ve yazmaz; gerçek çağrı yalnız o kullanıcının müşteri projelerini ve tercihlerini siler, `ofis` projeler ve başka kullanıcılar kalır, `cari.kullanici_id` NULL olur | Silme ifadesini çıkar |
| K10 ACL | Her yeni fonksiyon ve tablo için `has_function_privilege` / `has_table_privilege` matrisi (public, anon, authenticated, service_role); restrictive politika sayısı 2 (`cari_finans`, `proje_kalem`) | `revoke`'u sök; `anon` EXECUTE'u geri ver |
| K11 CHECK ve kısıt reddi | `vergi_no` 9 hane, küme dışı rol/kanal/tür/ödeme/aşama/durum/para, kötü e-posta ve telefon, `proje` `kaynak`/`kod`/`kullanici_id` tutarlılık CHECK'leri, `ana_cari_id = id` | İlgili CHECK'i sök |
| K12 Denetim izi | 9 tabloda INSERT, UPDATE, DELETE `admin_audit_log` satırı üretir (`table_name`, `tenant_id` doğru); `proje_kalem` üretmez; `updated_at`-yalnız UPDATE satır üretmez | Bir tabloda tetiği sök |
| K13 İdempotency | Migration ikinci kez uygulanır, hatasız; politika, kısıt, ACL özeti değişmez | — (1a `durumOzeti` kalıbı) |
| K14 Başarım | Bir kiracıda 10 bin `cari` satırı; `authenticated` claim'iyle `select count(*)`: politikadaki `erp_yetki_k`/`erp_kiracim` çağrı sayısı sabit (satır sayısından bağımsız; araç: `track_functions = 'all'` ve işlem içi `pg_stat_get_xact_function_calls`, kurulum uygulayıcıda doğrulanır; yedek: `EXPLAIN (ANALYZE)` planında InitPlan düğümü) | Politikada `(select …)` sarmasını kaldır: çağrı sayısı satır sayısına yaklaşmalı |
| K15 Finans tohumu | Ayar yokken 30 gün / havale; `firma_ayar.cari` `vade=45, odeme=cek` iken 45 / cek; bozuk ayar (`vade='abc'`) sabit değere düşer, cari açılışı hata vermez | Tetiği sök |
| K16 Gövde ayna (metin) | Yeni `anonymize_user_personal_data` gövdesi = `20260816120000…:82` gövdesi + yalnız §8.2'deki üç ekleme (satır farkı sınanır) | Bir ekstra satır sil |

Sabotaj mekanizması 1a ile aynı: migration metni ayrı geçici veritabanlarında bozulur (`boz(metin, hedef, yerine, adet)`: hedef tam beklenen kez geçmiyorsa test düşer), betik ya `IHLAL` verir ya da `do $guard$` nöbetçisi uygulamayı atomik olarak düşürür. Kapının kırmızı verdiği bilerek bozuk girdiyle görülür, geri alınır (hafıza notu: sessiz kapı kanıt değildir).

### 9.3 Mevcut kapılara eklenecek satırlar

`siparis-tetik-pg.yml`'e beşinci adım ve `paths` listesine yeni test ve betik (`siparis-tetik-pg.yml:47-48, 61-62` kalıbı); `siparis-tetik-pg-is-akisi.test.ts` (1a PR'ında değişen dosya: 28 satır) yeni adımı sayar. `scripts/db/checks/*.sql` yeni betiği INV-ARAC-1 envanterine girmez (yalnız `.cjs .mjs .js .py .ps1 .sh .ts`). Canlı kapı `denetim-izi-tetik-kapisi.mjs` KAPSAM'ı (`lib/denetim-izi-hukum.mjs:34`) şimdi 11 tablodur; katalog tabloları da orada değil; ERP tablolarını oraya eklemek ayrı iştir ve önerilir (tetik DROP edilirse yakalanır).

## 10. Sıra, tip dosyası, şema tabanı, geri alma

1. **PR sırası:** 1b ayrı PR (iki migration dosyası, tek Recep sözü, kural 13). Önkoşul olan 1a canlıda doğrulandı (§1.1). Damga: 14 hane, `20261214114500`'den (master'ın en yenisi) büyük, yazım günü verilir. Dosyalar: `<damga>_erp1b_cari_proje_yer.sql` (tablolar, tetikler, RPC'ler, `erp_kvkk_temizle`) ve `<damga+n>_erp1b_kvkk_anonimlestirme.sql` (`anonymize_user_personal_data` gövdesi). KVKK dosyası ayrı: mevcut canlı bir DEFINER fonksiyonun gövdesini değiştirir, ayrı incelenir ve ayrı geri alınır.
2. **Tip dosyası:** yeni tablolar ve RPC imzaları `src/types/database.types.ts`'i değiştirir (`apps/site` bunu `@db/database.types` ile okur: `apps/site/tsconfig.json:33-35` → `src/types/*`). Sıra: PR açıklamasında "tip takibi: URUN", URUN'a merge'ten ÖNCE haber; merge; `supabase-migrate.yml` yeşil; URUN `pnpm supabase:gen` PR'ı. Yoksa INV-TIP-DRIFT-1 bütün şeritlerde kırmızıya döner (migration-safety-standard :123-135).
3. **Şema tabanı:** aynı gün `sema-tabani-uret.yml` (INV-TABAN-TAZE-1). Son taban `2026-12-09`; 1a'dan sonra yenilenip yenilenmediği bu planda ölçülmedi (taban dizininde 2026-12-09 en yeni dosya) ve ERP-1b PG testi tabanı kurulum için kullanır.
4. **Geri alma:** `scripts/db/geri-alma/<damga>_erp1b_cari_proje_yer.geri-al.sql` ve `…_erp1b_kvkk_anonimlestirme.geri-al.sql`, K19 emsali: elle, tek işlem, `lock_timeout`; ön-guard: ERP-2a nesneleri (ör. `satis_proje_tarafi`, `venthub_quotes` üzerinde `proje` ya da `cari` FK'si) varsa işlemi düşürür; ikinci dosya `anonymize_user_personal_data` gövdesini `e78aa5b47c1e2b1a57ce44fd2bfe8413` md5'li önceki gövdeye geri döndürür ve md5 doğrular. Önce KVKK geri alınır, sonra tablolar `drop table … cascade` YERİNE tek tek ters sırayla düşürülür (CASCADE yok, 1a :89). Veri girildiyse drop veri kaybıdır: döküm alınır.
5. **Yeni-site-standard satırları (PR'da):** (i) müşteri ERP tablolarına doğrudan erişmez, yalnız DEFINER RPC; (ii) istemciye gizlenecek kolon grubu ayrı tablo + restrictive politika + RPC; (iii) müşteri kaynaklı kayıt sayaçtan kod almaz.

## 11. ERP-2a bağı

Bilinenler (OPS 15 Aralık, `quote-standard.md` §2):
- `cari`'de `unique (tenant_id, id)` VAR (§4.1): `satis_proje_tarafi.cari_id` bileşik FK `(tenant_id, cari_id)` → `cari(tenant_id, id)` kurulabilir.
- `proje`'de `unique (tenant_id, id)` ve `unique (tenant_id, id, kaynak)` var (§4.8): `venthub_quotes.sales_project_id` (bugün FK'siz, §1.2) bileşik FK ile `proje`'ye bağlanabilir. Dikkat: FK tek başına `musteri` kaynaklı projeye de izin verir; teklif yalnız `ofis` projeye bağlanmalı (tetik ya da kaynak kolonlu bileşik FK; 2a karar verir).
- `venthub_quotes.source_project_id` hâlâ `user_projects(id)`'ye FK (§1.2); müşteri projesi tekliflerinin yeni `proje`'ye (kaynak `musteri`) taşınması ALT-282 ve 2a'nın işidir. 1b bunu değiştirmez.

2a'nın cari için başka beklentileri (kaynaklı olanlar ve çıkarımlar):
1. **Muhatap hesapsız olabilir** (quote-standard §2.5: kimlik şart, hesap şart değil): hesapsız muhatap `cari`'dir; `cari.kullanici_id` boş kalır, sonra e-posta eşleşmesiyle dolar. Bu bağlama 1b'de hiçbir panel rolüne grant edilmedi (§4.1); 2a bir DEFINER RPC (`cari_kullanici_bagla`) ya da hesap açılışı tetiği ile yazacaktır. Alan 1b'de hazırdır.
2. **Risk ve blokaj kontrolü:** teklif gönderme yolu `cari_finans`'ı DEFINER fonksiyondan doğrudan okur (sahip postgres, RLS'siz, FORCE yok) ve istemciye yalnız karar döner; ham değer satışçıya gitmez (§5). `cari_blokaj_mi` bugünkü satışçı uyarısıdır.
3. **Pasif cari:** `pasif = true` cariye yeni teklif açılmaz (2a kuralı; 1b'de veri alanı hazır).
4. **Silme:** 2a'daki FK'ler `ON DELETE RESTRICT` kurulur; zaten `cari` DELETE grant'i yok.
5. **Çatışma uyarısı** (aynı projede başka canlı teklif, `quote-standard.md` §9): `cari` ve `proje` tabloları bunu okur; indeks ihtiyacı 2a'da ölçülür.
6. **Sorulacak:** `proje` (1b) ile Satış Projesi (2a, quote-standard §2) aynı kavramdır (prototip `proje.js` başlığı: "aynı iş için açılan tekliflerin dosyası"). 2a ikinci bir proje tablosu açmamalı; `satis_proje_tarafi` rol sözlüğü (4 değer) ile prototip taraf rolleri (5 değer, yalnız `isveren` ortak) uzlaştırılmalı (Soru 1).

## 12. K19 / Adım B ile çakışma

Çakışma yok (ölçüldü): K19 Adım A migration'ı (`20261214114500_k19_stok_adedi_panel_kapali.sql`) `anonymize`, `cari`, `proje`, `yer` sözcüklerini içermiyor; 1b stok tablolarına, `katalog_model_stok`'a, `katalog_yukle` ya da `katalog_dogrulama_tetik`'e dokunmaz. `stok_hareket` ve `depo` canlıda yok (§1.2); Adım B ayrı migration'dır. Ortak nesneler yalnız yeniden KULLANILIR, yeniden tanımlanmaz: `set_updated_at`, `denetim_izi_yaz`, `erp_sayac_al`. 1b `denetim_izi_yaz()` gövdesini değiştirmez (md5 §1.2); Adım B de değiştirirse sıralamayı o PR'ın yazarı kontrol eder.

## 13. Açık sorular (OPS'a)

| # | Soru | Önerim | Etkisi |
|---|---|---|---|
| 1 | `proje` (1b) ile Satış Projesi (ERP-2a) aynı tablo mu? `proje_taraf` 1b'de olsun mu, yoksa tek taraf tablosu 2a'nın `satis_proje_tarafi`'sı mı? Rol sözlükleri çelişiyor (prototip 5: `isveren`, `muteahhit`, `mekanik`, `musavir`, `isletmeci`; cetvel 4: `isveren`, `ana_yuklenici`, `alt_yuklenici`, `kiraci`) | Aynı kavram: `proje` Satış Projesidir, taraf tablosu yalnız 2a'da ve rol sözlüğü SATIS ile cetvel yazarı belirler. 1b `proje_taraf` açmaz | `proje_taraf` eklenirse 1 tablo ve 4 politika; rol CHECK'i 2a'da migration ister (pahalı) |
| 2 | Kod biçimi: `C-0001` (prototip `kayit.js:23`, ERP-1 planı) mi, `C0001` (`cari.ts:170`, eşlik JSON'u) mi? Her üç önek (`C`, `P`, `Y`) için | Karar ADMIN ve OPS'ta; biçim CHECK'e yazıldığından migration'dan ÖNCE kesinleşmeli | Sonradan değişirse mevcut satırlar yeni CHECK'e uymaz |
| 3 | Finans kapısı: okuma `cari.onayla` veya `muhasebe.gor`, yazma `cari.onayla` (super_admin ve admin) yeterli mi? Firma rolüne `onayla` verilirse finans yazar | Evet; firma rolü `onayla` bilinçli bir iç onay yetkisidir | Daraltmak için `erp_eylem_k('firma_ayar')` kapısı (yalnız super_admin ve admin, ama anlamı firma ayarı) |
| 4 | Muhasebe rolü cari kimliğini (unvan, vergi no, vergi dairesi, adres) nereden görecek? `cari` modülü yok; fatura (ERP-3) bunu ister | 1b'de yalnız `kod` ve `unvan` finans RPC'si dönüşünde; fatura için ERP-3 DEFINER servisi | ERP-3 kapsamı |
| 5 | `cari_banka`, `cari_teminat`, `tevkifat` finans sayılsın mı? (OPS listesi bunları saymadı) | Banka ve teminat finans kapısında (IBAN ve teminat tutarı hassas); `tevkifat` faturalama ayarı, `cari`'de kalsın | Sayılmazsa iki tablonun politikası `cari.gor/ekle/degistir` olur |
| 6 | `cari_dosya` 1b'den çıkarılsın mı (§4.7)? | Evet; depolama kartıyla gelir | Eklenirse `depo_yolu like tenant_id/…` CHECK'i şart |
| 7 | Kaynaksız sayısal sınırlar: metin uzunlukları (200/2000), `adet` üst sınırı, müşteri başına kalem sayısı, RPC dizi boyutu (200), aynı modeli tekrar eklemede davranış (hata mı, adet toplamı mı) | Sınır konsun; değerleri OPS belirler (kaynak yok) | Sınırsız bırakılırsa tek kullanıcı sınırsız kalem yazabilir (eski tabloda da sınır yoktu, §1.2) |
| 8 | `senaryo` (e-fatura) değer kümesi ve `cari_adres` birincil kuralı (cari başına tek mi, tür başına mı): kaynak yok | Değer kümesi MUHASEBE ve MEVZUAT'tan; birincil cari başına tek (prototip `sehir()`) | CHECK ve kısmi indeks değişir |
| 9 | Denetim satırlarına kişisel veri girer (§8.1); `cari_yetkili`/`cari_adres` üçüncü kişi verisi ve cari kayıtları için saklama ve imha süresi | MEVZUAT kararı gerekir; VUK 10 yıl saklama `anonymize_user_personal_data` içinde zaten sabitli | KVKK kapsamı (§8.2) ve `admin_audit_log` saklaması |
| 10 | Müşteri projesi `proje`'de mi (öneri), yoksa quote-standard §2 kural 1 gereği ayrı `musteri_proje` tablosunda mı? | `proje`'de: tek tablo, `kaynak` ayrımı ve CHECK'lerle; personel müşteri listesini politikayla göremez | Ayrı tablo: +2 tablo, `proje_kalem` ona bağlanır, 2a FK'si sadeleşir |

## 14. Ölçemediklerim

- ERP-1a fonksiyon gövdelerinin canlı ile repo dosyasının karşılaştırması (md5): yapılmadı; ACL ve nesne varlığı ölçüldü.
- `erp_yetki_k` davranışının canlıda bir kullanıcı jetonuyla ölçümü: yapılmadı (yalnız SELECT, jeton yok); §5'teki "kimler" sütunu 1a tohum satırlarından türetildi, davranış K4'te ölçülür.
- Gölge veritabanı (Supabase imajı, bellek) ve CI `postgres:16` koşumu: bu oturumda hiçbir test koşulmadı (bellek, `pnpm install` yasak, worktree'de `node_modules` yok); BEFORE tetiğin RLS `WITH CHECK`'ten önce çalıştığı ve `pg_stat_get_xact_function_calls` ile sayımın çalıştığı varsayımları K5 ve K14'te doğrulanır.
- `supabase_migrations.schema_migrations`'ın neden ERP-1a'yı göstermediği (ikinci defter) araştırılmadı.
- INV-TABAN-TAZE-1'in mevcut durumu (taban 2026-12-09, migration'lar 2026-12-14 damgalı): kapı koşturulmadı.
- `src/types/database.types.ts` içeriği ve URUN'un `supabase:gen` programı: okunmadı.
- `cari.ts` ile prototip kod biçimi çelişkisinin hangi tarafın güncel olduğu (§1.3).
- `proje.js`, `cari.js`, `moduller.js` Design-Arsiv'deki (depo dışı, 2026-11-15) kopyadan okundu; o tarihten sonra prototipin değişip değişmediği bilinmiyor.
- Eski `project_items.product_id` ile yeni `katalog_model.id` eşlemesi: eşleme kaynağı yok (`katalog_model` 0 satır); 1 proje ve 2 kalemin aktarımı bu planda yok.
- `rls-politika-sarma` ve `alt142-perf-advisor` kapılarının yeni tablolarla sonucu: koşturulmadı.

## 15. Geri alma (özet)

Yalnız yeni nesne yaratılır; tek istisna `anonymize_user_personal_data` gövdesidir (md5 ile geri alınır, §10). Mevcut `user_projects`, `project_items`, `user_profiles`, `tenants`, `katalog_*` tablolarına dokunulmaz. Geri alma sırası: önce ERP-2a nesneleri (varsa), sonra KVKK dosyası, sonra tablolar (ters bağımlılık sırası), sonra fonksiyonlar. Veri girildikten sonra drop veri kaybıdır; geri alma yalnız tablolar boşken ya da dökümle yapılır.
