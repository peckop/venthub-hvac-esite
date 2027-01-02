# ERP-1 şema planı: yetki, ayar, cari, proje ve yer (14 Aralık 2026)

> Kart: ALT-276 (ERP-1 dilimi) + ALT-282 (proje servisinin taşınacağı tablolar). Sahip: ALTYAPI.
> Yöneten cetveller: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §2.9, §2.10, §3 (ERP-1 satırı);
> `docs/standards/migration-safety-standard.md`; `docs/standards/rls-yetki-karari-standard.md` (§1.1, §5, §9);
> kural 11, 12, 13. Yeni cetvel yazılmaz; kalıcı kurallar `yeni-site-standard.md`'ye ERP-1 PR'ında satır olarak girer.
> Durum: TASLAK, plan-challenger öncesi. Migration yazılmadı.

## 0. Karar verilmiş girdiler

- **Proje ve yer yeni tablodur** (OPS onayı 14 Aralık, plan §3 :285-287): `user_projects` ve `project_items`'a dokunulmaz;
  yeni `proje` eski kayda `kaynak_user_project_id` ile bağlanır. Eski 1 proje + 2 kalemin aktarımı bu işin dışında
  (canlı veri yazımı, ayrı karar).
- **Rol kümesi:** canlı `user_profiles_role_check` 7 rol = prototip `ROLLER` 7 rol (canlı SELECT ve
  `Design-Arsiv/venthub-new-2026-11-15/templates/_kart/moduller.js:39`, 14 Aralık ölçüldü).
- **Yetki tek kaynak DB'de, TS'te ikinci matris yok** (plan §2.10). Arayüz izni `erp_yetkilerim()` RPC'sinden alır.
- **Kiracı kararı tablodan:** karar yardımcısı kiracıyı ve rolü `user_profiles`'tan okur, token'dan değil
  (cetvel §9; `jwt_tenant_id()` claim yoksa varsayılan kiracıya sessizce düşüyor, canlı gövde 14 Aralık okundu).
- **Emsal kalıp:** katalog M1 (`20261208090000_katalog_tablolari_m1.sql`: tenant_id DEFAULT'suz, `unique(tenant_id,id)`
  ile bileşik FK, `revoke all … from public, anon, authenticated`, açık grant) ve M2 (`katalog_yetki_coz`, fonksiyon ACL
  satır 959-970). M1:92-93: varsayılan ACL yeni tabloya anon/authenticated'a tam yetki veriyor, her tabloda revoke zorunlu.

## 1. Bölme: tek PR, iki migration dosyası

| Dosya | İçerik | Neden ayrı |
|---|---|---|
| `…_erp1a_yetki_ayar.sql` | `erp_sayac`, `tenant_roles`, `role_permissions`, `kullanici_rol`, `tenant_modules`, `firma_ayar`, `kullanici_tercih`, karar yardımcıları, tohum | cari/proje politikaları buna dayanır; gölgede önce bu sınanır |
| `…_erp1b_cari_proje_yer.sql` | `cari` + 5 alt tablo, `yer`, `proje`, `proje_yer`, `proje_taraf` | iş verisi; yetki dilimi yeşil olmadan koşmaz |

Tek PR = tek Recep sözü (kural 13). İki dosya aynı `supabase-migrate` koşusunda sırayla uygulanır.

## 2. Ortak kurallar (her tablo)

`tenant_id uuid not null` DEFAULT yok + `references tenants(id)`; `unique (tenant_id, id)` ve çocuklarda bileşik FK
(kiracılar arası bağ yapı gereği imkânsız); RLS açık; `revoke all on table … from public, anon, authenticated`;
authenticated'a yalnız yazılan kolonlar için kolon grant'i; anon'a hiçbir şey. `created_at`, `updated_at` + mevcut
`updated_at` tetik kalıbı. Para `numeric(18,4)` + `para text` (TRY/USD/EUR CHECK). CHECK'ler `NOT VALID` + ayrı
`VALIDATE` (tablolar boş; kilit kazancı yok, kalıp INV-MIGRATION-3 için). Her fonksiyonda `set search_path = ''`,
`revoke all … from public, anon`, açık grant. Squawk kalıbı: `lock_timeout`, `statement_timeout`, `begin/commit`.

## 3. ERP-1a: yetki ve ayar

### 3.1 Tablolar

| Tablo | Kolonlar (kaynak) | Not |
|---|---|---|
| `tenant_roles` | id, tenant_id, `kod` text (sistemde canlı rol adı), `ad` text, `sistem` bool, `moduller` text[] (yalnız sistem rolü; `moduller.js:39 ROLLER`), `eylemler` text[] (`moduller.js:54 YETKI`: gor, ekle, degistir, onayla, sil, maliyet, ayar, kullanici; **9. eylem `firma_ayar`**, OPS-718: bildirim, gorunum ve genel ayarını yazma, yalnız super_admin ve admin, firma rolüne hiç verilmez) | `unique(tenant_id,kod)`; CHECK: eylemler ⊆ 9 eylem; sistem rolünde kod ∈ **8 rol** (7 canlı rol + `muhasebe`; `user_profiles_role_check` 7'de kalır, muhasebe `kullanici_rol` ile atanır) |
| `role_permissions` | tenant_id, rol_id, `alan` text (14 alan, `moduller.js:42 ALAN_MODUL` anahtarları), `g e d s` bool (`moduller.js:46-47 izinN`) | PK (rol_id, alan); bileşik FK (tenant_id, rol_id); yalnız firma rolleri için (prototip: firma rolü bölüm başına izin) |
| `kullanici_rol` | tenant_id, `kullanici_id` uuid (auth.users), `rol_id` | PK (tenant_id, kullanici_id). Satır yoksa rol = sistem rolü (`user_profiles.role`); varsa firma rolü. `user_profiles`'a dokunulmaz |
| `tenant_modules` | tenant_id, `modul` text (9 modül: satis, cari, stok, satinalma, servis, uretim, muhasebe, magaza, katalog; `moduller.js:37 SIRA`, `mh` ayarla açılır, modül değil) | PK (tenant_id, modul); abonelik (`moduller.js:55 vh-erisim.abonelik`) |
| `firma_ayar` | tenant_id, `alan` text (**7 alan:** cari, donem, teklif, stok, bildirim — prototip `vh-ayar-*` anahtarları — ve OPS-718 ile **gorunum** ve **genel**), `deger` jsonb | PK (tenant_id, alan). `gorunum` anahtarları: tema, logo_yolu, birincil_renk, ikincil_renk; `genel`: varsayilan_dil (tr, en), para_birimi (TRY, USD, EUR); ikisi `firma_ayar_deger_bicim_ck` ile sınırlı. Prototip yorumu `cari.js:39` "canlıda tenants.config.cari" diyor; plan §3 `firma_ayar` diyor, plan esas (tenants.config tenant başına tek JSON, kolon grant'i ve alan bazlı yetki verilemez) |
| `kullanici_tercih` | tenant_id, kullanici_id, `anahtar` text, `deger` jsonb | Prototipte kaynak YOK (grep 0); alan uydurulmaz, yalnız anahtar/değer kabı. Satır sahibi yazar/okur |
| `erp_sayac` | tenant_id, `tur` text (cari C, proje P, yer Y; `kayit.js` önekleri), `son` int | Yalnız DEFINER yazar → restrictive yasak politikası (ALT-173). ERP-3 `belge_sayac` bundan bağımsız |
| `tenants.abonelik_plani` (OPS-718) | `text`, nullable, varsayılansız, CHECK yok | Plan adları karar değil (oz-036): kolon boş doğar ve migration ona değer yazmaz. İşlemin son ifadesi (ACCESS EXCLUSIVE kilidi kısa). `tenants` tablo düzeyi GRANT ALL ve `tenants_select USING (true)` taşıdığından kolon anon ve authenticated için okunabilir (baseline 2026-12-09 ölçüldü): "panel okumaz" kodla değil sözleşmeyle; bir plan değeri yazılmadan ÖNCE kolon okuması kısıtlanır (ayrı karar) |

### 3.2 Karar yardımcıları (SECURITY DEFINER, sahibi postgres)

- `erp_kiracim() returns uuid`: `user_profiles.tenant_id` (auth.uid()). Profil yoksa NULL (varsayılan kiracıya
  düşmez; `jwt_tenant_id()`'den farkı bu).
- `erp_yetki(p_tenant_id uuid, p_modul text, p_eylem text) returns boolean`, STABLE. Sırayla:
  1. `auth.uid()` yoksa false; `p_tenant_id <> erp_kiracim()` ise false.
  2. Modül `tenant_modules`'ta yoksa false (paket dışı; plan §2.10 ERP kural 4.2).
  3. Rol: `kullanici_rol` satırı varsa firma rolü, yoksa `tenant_roles where sistem and kod = user_profiles.role`.
  4. Sistem rolü: `p_modul = any(moduller) and p_eylem = any(eylemler)`.
  5. Firma rolü: gor/ekle/degistir/sil → `role_permissions` satırlarından modüle eşlenen (ALAN_MODUL, fonksiyon
     içinde sabit CASE) herhangi bir alanda ilgili `g/e/d/s`; onayla/maliyet/ayar → `tenant_roles.eylemler`;
     `kullanici` firma rolüne hiç verilmez (`moduller.js:44` yorumu: yalnız super_admin).
  Grant: execute authenticated (politikalar çağırır). anon yok.
- `erp_yetkilerim() returns table(modul text, eylem text)`: arayüzün tek izin kaynağı; yukarıdaki kararın
  kullanıcı için açılmış hâli. Grant authenticated.
- `erp_sayac_al(p_tenant_id, p_tur) returns int`: `insert … on conflict do update set son = son+1 returning`;
  yalnız kod tetikleri çağırır, grant yok.
- Özyineleme: yardımcılar okudukları tabloların sahibi olarak RLS'siz okur (FORCE RLS yok). **Gölgede ölçülecek**
  (cetvel §1.1, 54001). Ölçüm kırmızıysa plan durur.

### 3.3 Politikalar

`tenant_roles`, `role_permissions`, `tenant_modules`: SELECT authenticated `tenant_id = erp_kiracim()`; yazma grant'i yok
(yönetim RPC'leri PanelKullanicilar ile, P4; ALT-260 planı §4). `kullanici_rol`: SELECT kendi satırı ya da `kullanici` eylemi olan (super_admin);
yazma grant'i yok. `firma_ayar`: SELECT kiracı üyeleri; UPDATE/INSERT `erp_yetki(tenant_id, <alanın modülü>, 'ayar')`
(cari→cari, teklif→satis, stok→stok, donem→muhasebe). **bildirim, gorunum ve genel** alanlarının yazımı modülsüz
`erp_eylem_k('firma_ayar')` eylemidir: yalnız super_admin ve admin (OPS 14 Aralık). `warehouse`'un `ayar` eylemi YALNIZ stok
alanının ayarını yazar; bildirimi, görünümü, genel ayarı (para birimi, dil) yazamaz. Okuma: gorunum ve genel panel kapısı
(panelsiz kullanıcı göremez), bildirim `gor` eylemi.
`kullanici_tercih`: dört işlem yalnız `kullanici_id = auth.uid() and tenant_id = erp_kiracim()`.
`erp_sayac`: RLS açık, hiçbir grant, restrictive `false` politikaları (INSERT/UPDATE/DELETE).

### 3.4 Tohum (migration içinde, mevcut her kiracı için; canlıda 1)

**8 sistem rolü** (7 canlı rol `moduller.js:39` modülleri ve `:54` eylemleri birebir + `muhasebe`: yalnız muhasebe modülünde gor,
ekle, degistir; OPS 14 Aralık), super_admin ve admin'e 9. eylem `firma_ayar` eklenir; 9 modül açık (`vh-erisim.abonelik` yoksa tüm
modüller, `:55`). `firma_ayar`: her kiracıya **2 satır** (OPS-718): `gorunum` (birincil_renk, ikincil_renk `tenants.styles`'tan; logo_yolu
`tenants.config.brand_logo_url`, yoksa `config.brandLogoUrl`, yoksa `styles.logoUrl`; sorguyla kopyalanır, elle yazılmaz, 64 ve 1000
karakteri aşan değer kopyalanmaz) ve `genel` (varsayilan_dil `tr`, para_birimi `TRY`). `tenants.styles/config/theme_config`'e dokunulmaz.
Yeni kiracı açılışı tohumu Faz 2 park (REC-88) → yazılmaz; açık madde.

## 4. ERP-1b: cari, yer, proje

### 4.1 Tablolar (kaynak: `apps/site/lib/alan/cari.ts:61-97` üst küme; `cari.js:17-28`; `proje.js:10-29`)

| Tablo | Kolonlar |
|---|---|
| `cari` | id, tenant_id, `kod` (boşsa tetik `C-0001`), `tur` (tuzel/sahis), `unvan` not null, `kisa_ad`, `vergi_dairesi`, `vergi_no`, `efatura` bool, `senaryo`, `e_irsaliye` bool, `bayi` bool (son üçü yalnız cari.ts'de: cari.ts daha yeni ve ADM-16 eşlik testine bağlı, esas o), `sektor`, `web`, `ana_cari_id` (öz bileşik FK), `kanal` text[] (eposta/telefon/whatsapp), `teslim` (fabrika/depo/santiye), `uyari`, `blokaj` bool, `blokaj_neden`, `roller` text[] (6 rol, `cari.js:11`), `grup`, `vade_gun` int, `odeme` (5 değer), `para`, `risk_limiti` numeric(18,4), `sorumlu_id` uuid null, `etiket`, `not`, `pasif` bool, `fatura_unvan`, `fatura_eposta`, `fatura_etiket`, `muhasebe_kodu`, `tevkifat`, `kullanici_id` uuid null (site müşterisi bağı, plan §3) | 
| `cari_yetkili` | id, tenant_id, cari_id, ad, unvan, tel, eposta, birincil (cari.js:27) |
| `cari_adres` | id, tenant_id, cari_id, tur (fatura/sevk/santiye), ad, adres, posta_kodu, ilce, il, ulke default 'Türkiye', birincil (cari.js:28) |
| `cari_banka` | id, tenant_id, cari_id, banka, sube, iban, para, birincil (cari.js:19) |
| `cari_teminat` | id, tenant_id, cari_id, tur (cek/senet/mektup/nakit/ipotek), tutar numeric(18,4), para, vade date, not (cari.js:20) |
| `cari_dosya` | id, tenant_id, cari_id, ad, `depo_yolu` text, boyut int, mime text, yukleyen_id | Prototipte yalnız `dosyalar: []`; alanlar dosya başvurusunun asgarisi. Depolama kovası ve politikası bu işte YOK (ayrı kart) |
| `yer` | id, tenant_id, kod (`Y-`), ad not null, tur (9 değer, `proje.js:9`), `ust_id` (öz bileşik FK, döngü tetikle engellenir), il, ilce, adres, not |
| `proje` | id, tenant_id, kod (`P-`), ad not null, asama (ihale/tasarim/uygulama/tamamlandi), sorumlu_id, kapanis date, durum (acik/kazanildi/kaybedildi/iptal), not, `kullanici_id` uuid null (site müşterisinin projesi, ALT-282), `kaynak_user_project_id` uuid null unique (FK user_projects on delete set null) |
| `proje_yer` | tenant_id, proje_id, yer_id; PK (proje_id, yer_id) |
| `proje_taraf` | id, tenant_id, proje_id, cari_id, rol (isveren/muteahhit/mekanik/musavir/isletmeci, `proje.js:14`) |

Benzersizlik: `unique(tenant_id, kod)` cari/yer/proje; `cari.vergi_no` tekil DEĞİL (prototip mükerrerde yalnız uyarır,
`cari.js:36 benzer`). Birincil yetkili/adres/banka: kısmi tekil index `(cari_id) where birincil`.

### 4.2 Durum ve silme

- `proje.durum` monoton tetik: `acik` → üç sonuçtan biri; sonuç durumları değişmez (kural 11). `asama` evredir, serbest.
  TS ayna: `lib/alan/proje.ts` yoksa durum listesi tetikle aynı PR'da test dosyasına yazılır (§2.9 ayna kalıbı).
- Silme kuralları prototipten: teklifi olan proje silinmez (`proje.js:27`) → ERP-2 teklif bağıyla gelir, şimdi
  sil eylemi yetkiyle; içinde yer ya da projesi olan yer silinmez (`proje.js:28`) → FK RESTRICT.
- Cari silinmez, pasiflenir (`cari.js:31 pasif`): DELETE grant'i yok.

### 4.3 Politikalar

Panel: SELECT `erp_yetki(tenant_id,'cari','gor')`, INSERT `…'ekle'`, UPDATE `…'degistir'` (cari ve alt tablolar);
yer/proje `satis` modülü (prototipte proje Satış altında; `moduller.js` ALAN_MODUL'da proje alanı yok → **açık soru**,
challenger'a). Site müşterisi: `proje` için `kullanici_id = auth.uid() and tenant_id = erp_kiracim()` SELECT/INSERT/UPDATE
(yalnız ad, not kolonları); `cari` için kendi satırını SELECT.

## 5. Kapılar ve testler (aynı PR)

- Bekçi testi (plan :494, ALT-173): yalnız DEFINER'ın yazdığı tablolarda restrictive politika + izin listesi;
  `erp_sayac` kola eklenir. `anon-definer-yetki.test.ts`'e yeni DEFINER'lar (anon EXECUTE false).
- Kiracı testi: yeni 17 tablonun hepsinde `tenant_id uuid not null`, DEFAULT yok, RLS açık (migration metninden).
- **CI davranış hattı (ERP-1a, eklendi):** `.github/workflows/siparis-tetik-pg.yml` üçüncü adım, `erp1a-yetki-pg.test.ts`: taban (2026-12-09) + önsöz +
  Supabase varsayılan yetkileri üstüne migration OLDUĞU GİBİ, gölge betiği "IHLAL 0", ikinci uygulama, sabotajlı kopyalar. Gölge ile aynı betik; bellek şartı yok.
- Gölge (`golge-kur.mjs`, bellek ≥ 6 GB): iki kiracı + 4 kullanıcı (super_admin, sales, firma rolü, user) ile
  izin matrisi kolları; kiracılar arası okuma 0; özyineleme yok; sayaç eşzamanlı çağrıda tekil; monoton tetik;
  iki kez koşu hatasız. `auth.uid()` gölgede NULL → `request.jwt.claims` ayarıyla taklit (ERP-0'da yönetici kolu
  ölçülemedi; bu sefer `set local role authenticated` + `set_config('request.jwt.claims', …)` ile).
- Tip dosyası ve şema tabanı: birleşme günü Ürün'e haber (INV-TIP-DRIFT-1, INV-TABAN-TAZE-1).

## 6. Açık sorular (challenger ve OPS)

1. Proje/yer hangi modülün yetkisinde (satis mı, ayrı `proje` modülü mü)?
2. Firma rolünde onayla/maliyet/ayar `tenant_roles.eylemler`'den mi, yoksa alan başına mı?
3. `MATRIS` (`moduller.js:51`, alan × rol yazma matrisi) sistem rolleri için `role_permissions`'a tohumlanmalı mı?
   Bu plan sistem rolünü modül+eylem ile çözüyor; MATRIS belge eylemlerinde (ERP-2/3) gerekirse eklenir.
4. `kaynak_user_project_id` FK mi düz uuid mi (eski tablo emekli olunca FK düşürülmeli)?
5. `sinama_s11.py` (K11) bulunamadı; cari davranış eşliği `__eslik__/cari.json` ile sınırlı.

## 7. Geri alma

İki dosya yalnız yeni nesne yaratır; geri alma `drop table … cascade` (ters sıra) + `drop function`. Mevcut hiçbir
tablo ve fonksiyon değişmez (`user_profiles`, `user_projects`, `project_items`, `tenants` dokunulmaz). Canlıya
uygulandıktan sonra veri girildiyse drop veri kaybıdır: geri alma yalnız boşken.

## 8. Çürütme sonrası düzeltmeler (plan-challenger, 14 Aralık: BLOK) — §1-§5'in çelişen yerlerini GEÇERSİZ kılar

| Bulgu | Düzeltme |
|---|---|
| 2.11 tek PR cetvele aykırı (`yeni-site-standard.md:236,339`) | **İki PR, iki Recep sözü.** ERP-1a önce; ERP-1b, 1a canlıda doğrulandıktan sonra açılır |
| 2.1 müşteri ve personel aynı `authenticated` rolünde, kolon grant'i ayıramaz (Kritik) | Müşteri hiçbir ERP tablosuna doğrudan erişmez. Bütün tablo politikaları panel kapısı ister (`role <> 'user'`). Müşteri proje yazımı ve okuması yalnız DEFINER RPC: `proje_musteri_kaydet(p_ad, p_aciklama)` (durum `acik` sabit, kod tetikten, sorumlu ve kaynak alanı yazılamaz, kullanıcı başına en çok 50 proje) ve `proje_musteri_listesi()`. Müşterinin cari okuması ERP-1'den çıkarıldı (kaynakta ihtiyaç yok) |
| 2.2 her site müşterisi kiracı üyesi (`user_profiles.tenant_id` varsayılanlı, canlı 1/1) | Ayar ve yetki tablolarının SELECT'i panel kapısı + `erp_yetki_k(<modül>,'gor')`. Kapı kolu: `role=user` 4 tabloda 0 satır |
| 2.3 varsayılan ACL `authenticated`'a EXECUTE veriyor | Çağıranı kapalı her fonksiyonda `revoke all … from public, anon, authenticated` (M2:963 emsali); tetik fonksiyonları DEFINER. `anon-definer-yetki.test.ts`'e `authenticated` EXECUTE=false kolu; mutasyonla sınanır |
| 2.4 elle kod sayacı kilitler | `kod` hiçbir rolün INSERT/UPDATE grant'inde yok; yalnız tetik yazar. Tetik, verilmiş kod olursa (yalnız service_role içe aktarımı) sayacı `greatest(son, koddaki sayı)` yapar |
| 2.5 rol düşse de firma rolü yaşar | `user_profiles.role = 'user'` ise firma rolü yok sayılır (önce PANELSIZ kontrolü) |
| 2.6 NULL kiracıda fail-open | `if v_kiraci is null or p_tenant_id is distinct from v_kiraci then return false` |
| 2.7 `kullanici` ve `bildirim` modülsüz | Modülsüz eylem yardımcısı `erp_eylem_k(p_eylem)` (kullanici, ayar). `warehouse` rolünün `ayar` eylemi prototipte var (`moduller.js:54`), birebir tohumlanır ve YALNIZ stok alanının ayarını yazar; bildirim, gorunum ve genel ayarı modülsüz `firma_ayar` eylemidir (OPS-718 satırı aşağıda), depo bunları yazamaz |
| 2.8 `not` ayrılmış sözcük | DB kolonu `aciklama`; TS adı (`cari.ts:89 not`) servis katmanında eşlenir, TS ve `__eslik__` değişmez |
| 2.9 satır başına fonksiyon | Politikalarda satır argümanı yok: `tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari','gor'))` (alt146 initplan kalıbı). Gölgede 10 bin satır `EXPLAIN ANALYZE` |
| 2.10 gölgede `auth.uid()` sabit NULL | Gölge sınama betiği `auth.uid()`/`auth.role()`'ü claim okuyacak biçimde yeniden tanımlar (Ürün D6 #2969 `--tohum` aynısını yapıyor); yetki kolları ancak bundan sonra ölçüm sayılır |
| 2.12 ALT-173 genel bekçi yok | ERP-1a PR'ında yazılır: DEFINER'ın yazdığı her ERP tablosunda restrictive politika + izin listesi testi (genel, tabloya özel değil) |
| 2.12 denetim izi, KVKK | ERP-1b: cari ve proje değişikliğinde olay satırı (yalnız ekleme; hedef tablo `admin_audit_log` kolonları ölçüldükten sonra seçilir); `anonymize_user_personal_data` `kullanici_tercih`, `proje.kullanici_id`, `cari.kullanici_id`'yi kapsar; `kullanici_id` FK `on delete set null` |
| 2.12 katalog ikinci yetki kaynağı | `katalog` modülü `erp_yetkilerim()` sonucundan çıkarılır; katalog yetkisi `katalog_yetki_coz`'da kalır (M3/M4'te birleşir) |
| Düşük bulgular | `tenant_roles.moduller ⊆ 9 modül` CHECK; `sorumlu_id`/`yukleyen_id` → `user_profiles(id)` FK; CHECK kalıbı M1 ile aynı |

**OPS kararı bekleyen (migration'dan önce):**
1. Proje ve yer hangi modülün yetkisinde? Önerim `satis` (prototipte proje teklif akışının parçası, `proje.js:3`).
2. Finans kolonları (`risk_limiti`, `blokaj`, `vade_gun`, `odeme`, `muhasebe_kodu`): `sales` rolü bugünkü planda değiştirebiliyor. Önerim: bu kolonları değiştirmek `onayla` eylemi ister (super_admin, admin); ayrı UPDATE yolu (DEFINER RPC).
3. ALT-282 kalemleri: `project_items` karşılığı `proje_kalem` ERP-1b'de mi? Önerim: ERP-1b'de başlık + `proje_kalem` (katalog_model'e bağlı, eski `product_id` yalnız kaynak alanı); aksi hâlde ALT-282 kapsamı yazılı daraltılır.

Düzeltmelerden sonra plan yeniden çürütülür.

**OPS kararları (14 Aralık):** (1) proje ve yer `satis` modülünün yetkisinde. (2) Cari finans kolonlarını (`risk_limiti`, `blokaj`, `blokaj_neden`, `vade_gun`, `odeme`, `muhasebe_kodu`) yalnız super_admin, admin ve **muhasebe** rolü değiştirir; ayrı DEFINER RPC, panel UPDATE grant'inde bu kolonlar yok. Muhasebe rolü yeni (Vitrin-ERP oz-023); tanımı ve yapısı (tenant_roles'ta 8. sistem rolü mü, canlı CHECK'e 8. değer mi) OPS'tan bekleniyor. (3) `proje_kalem` ERP-1b'de, `katalog_model`'e bağlı; eski `product_id` yalnız kaynak alanı.

**OPS düzeltmesi (14 Aralık, Vitrin-ERP "Hazır rol: Muhasebeci (müşavir)"):** muhasebe sistem rolü yalnız `muhasebe` modülünde gor/ekle/degistir; onayla, sil, maliyet, ayar, kullanici yok; Cari'ye giremez. Bu yüzden cari finans kolonlarını yalnız **super_admin ve admin** değiştirir (RPC), muhasebe listeden çıktı. Satır fiyatı/iskonto salt okunur (alanIzin) belge satırı kuralıdır: ERP-2/3.

**OPS-718 (14 Aralık, Recep onayı OPS penceresinde; ERP-1a ek kapsam):**

| Konu | Karar ve uygulama |
|---|---|
| Muhasebe rolü | `tenant_roles`'ta 8. SİSTEM rolü (`user_profiles_role_check` 7'de kalır; `kullanici_rol` ile atanır): yalnız `muhasebe` modülü, gor, ekle, degistir |
| Modül aboneliği | Yetki kararı önce `tenant_modules`'a bakar (paket kapısı); VentHub'ta dokuz modülün hepsi açık tohumlanır |
| Kiracı ayarları | `firma_ayar`'a `gorunum` (tema, logo_yolu, birincil_renk, ikincil_renk) ve `genel` (varsayilan_dil, para_birimi) alanları; değerler `tenants.styles/config`'ten sorguyla kopyalanır, `tenants`'a yazılmaz; biçim `firma_ayar_deger_bicim_ck` |
| Yazma yetkisi | bildirim, gorunum ve genel yazımı 9. eylem `firma_ayar`: yalnız super_admin ve admin (OPS kararı; mevcut 8 eylemin hiçbiri bu işe özgü değildi: `ayar` depoda stok ayarı için var, `onayla`/`sil`/`maliyet` başka anlam taşır ve firma rolüne verilebilir, `kullanici` yalnız super_admin). Depo stok ayarını `ayar` ile yazmaya devam eder, para birimi ve dili değiştiremez |
| Abonelik planı | `tenants.abonelik_plani text` (nullable, CHECK ve varsayılan yok, değer yazılmaz); plan adları karar değil (oz-036) |
| Kanıt | Gölge betiği `scripts/db/checks/erp1a_yetki.sql` (K1-K11) CI'daki `postgres:16` hattında koşar (`erp1a-yetki-pg.test.ts`, `siparis-tetik-pg.yml` üçüncü adım): "IHLAL 0", migration'ın ikinci uygulaması ve bilerek bozulmuş kopyalar. Gölge veritabanı sınaması (Supabase imajı, bellek ≥ 6 GB) ayrıca koşulur |
