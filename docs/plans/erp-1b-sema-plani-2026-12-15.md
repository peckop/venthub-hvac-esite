# ERP-1b şema planı: cari, yer ve proje (15 Aralık 2026, v3)

> Kart: ALT-307 (ERP-1b migration planı). Sahip: ALTYAPI. Bu belge plandır; migration, test ve betik yazılmadı.
> Yöneten cetveller: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §3 (şema kuralları, ERP-1 satırı) ve §2.9-2.10;
> `docs/standards/migration-safety-standard.md`; `docs/standards/rls-yetki-karari-standard.md` (§1.1, §9; bu PR §10 olarak "RPC hata kodları" tablosunu ekler, §10 madde 7);
> `docs/standards/quote-standard.md` (§2 ve §2.5: ERP-2a bağı). Ek olarak okunanlar: `docs/standards/denetim-izi-standard.md` (§1, §6, §7),
> `docs/standards/yeni-site-standard.md` (K13), CLAUDE.md kural 11, 12, 13, 14. Yeni cetvel yazılmaz; kalıcı kurallar PR'da
> `yeni-site-standard.md`'ye satır olarak girer (sahibine haber verilir).
> Önceki çalışma: `docs/plans/erp-1-sema-plani-2026-12-14.md` (§4 ve §8 plan-challenger düzeltmeleri; master kopyası ile
> `origin/altyapi/alt276-erp1` kopyası arasında `diff` boş, 200 satır) ve ERP-1a (#2979, `a1a0a4f4c`,
> `supabase/migrations/20261214083243_erp1a_yetki_ayar.sql`). Bu belge o planın 1b bölümünün yerine geçer; 1a bölümü değişmez.
> Sürümler: v1 = `825f7df0e` (ilk plan). v2 = `071cc6eb2` (birinci tur çürütme ve OPS kararları). v3 = bu belge: ikinci tur plan-challenger çürütme raporu (düzeltmeyle geçer: 0 engelleyici, 7 önemli, 10 küçük) ve OPS'un 15 Aralık kararları işlendi.
> Durum: v3, üçüncü tur plan-challenger (yalnız değişen bölümler) öncesi. Her sayı 15 Aralık 2026 ölçümüne ya da `dosya:satır` kaynağına bağlıdır; ölçülmeyenler §14'te.
> Kapı atfı: `INV-TABLO-ANON-YETKI-1` (dal `altyapi/alt309-tablo-anon-kapisi`; 20261214'ten sonraki her migration'da `create table public.X` ile açılan her tablo aynı dosyada `revoke all on table public.X from public, anon, authenticated` taşır). Bu plandaki dokuz tablonun hepsi bu satırı taşır (§3 madde 3); gereken yetkiler sonradan açıkça grant edilir (§6).

## v1 → v2 değişiklik tablosu

"Satır" sütunu v3 belgesindeki yeri gösterir. Kısaltmalar: E = engelleyici, O = önemli, K = küçük (birinci tur çürütme numaraları); OPS-1..8 = OPS'un sekiz kararı (15 Aralık); KK-1..3 = OPS'un ardından gelen üç kesin karar.

| Bulgu | Ne değişti | Satır |
|---|---|---|
| OPS-1 | Müşteri projesi `user_projects`'te kalır. `proje` yalnız ofis projesidir: `kaynak` kolonu, `kod` CHECK dalı, `kullanici_id`, `kaynak_user_project_id`, `unique(tenant_id,id,kaynak)`, `proje_yer.proje_kaynak`, altı müşteri RPC'si, kod ve kullanıcı-kiracı tetiklerinin proje müşteri dalı ve KVKK'daki müşteri projesi silme satırı ÇIKTI | §4.8 s.281; §6 s.343; §7 s.372; §8.2 s.436 |
| OPS-2 | `proje_taraf` yok; taraf tablosu 2a'da kurulur | §11 s.516 |
| OPS-3 | Cari kodu `C-0001`; `cari.ts`, `cari.test.ts`, `__eslik__/cari.json` aynı PR'da uyarlanır (KAPSAM satırı) | §4.1 s.213; §10 madde 6 s.499 |
| OPS-4 | Finans kapısı onaylı: okuma `cari.onayla` ya da `muhasebe.gor`, yazma `cari.onayla` | §5 s.324 |
| OPS-5, O1 | Banka, teminat ve tevkifat finans sınıfında: `tevkifat` `cari`'den `cari_finans`'a; `cari_banka` ve `cari_teminat` sıfır grant + restrictive politika + DEFINER RPC; `cari_kimlik_oku` eklendi; K4 üç tabloyu da kapsar | §5 s.311-341; §4.5 s.266; §4.6 s.272; §6 s.343; K4 s.472 |
| OPS-6 | `cari_dosya` ALT-308 kartıyla gelir | §4.7 s.276 |
| OPS-7 | Denetim izinin saklama süresi OPS-748 (Mevzuat) kararında: planda "karar bekliyor" işareti | §8.1 s.433; §13.2 s.567 |
| OPS-8 | Plandaki sınırlar kalır (200/2000, dizi ve `p_limit` 200); aynı modelin ikinci kez eklenmesi hatadır (kural `proje_kalem` ile 2a'ya gitti) | §13.1 s.540; §4.10 s.307 |
| KK-1 (O2) | `proje.durum`: yalnız `kazanildi`'dan çıkış yasak; `kaybedildi` ve `iptal` yeniden `acik`'a dönebilir. Dayanak: prototipte (`proje.js:21`) kısıt yok, prototip esastır. Tetik ve K7 buna göre; kural 11 atfı kalktı | §4.8 s.297; §7 s.386; K7 s.475 |
| KK-2 (K-1) | `vergi_no` (şahıs carinin TCKN'si) denetim izine IBAN ile aynı mekanizmadan maskeli yazılır; K12 tam TCKN'nin de görünmediğini sınar. (v3'te biçim değişti: TCKN yalnız son 4, bkz. v2 → v3 Ö1) | §8.1 s.423; §7 s.389-391; K12 s.480 |
| KK-3 (E2) | `proje_kalem` 1b'den çıktı, 2a'ya bırakıldı; `katalog_model` bağımlılığı ve CI taban blokları sadeleşti | §4.10 s.307; §9.2 s.461 |
| E1 | IBAN maskeleme mekanizması tasarlandı: `erp_maske_ilk4_son4`, `denetim_izi_maskeli_yaz`; `denetim_izi_yaz`'a dokunulmaz | §8.1 s.423; §7 s.389-391 |
| O3 | Ağaç döngü tetiğine `pg_advisory_xact_lock`; K6'ya iki bağlantılı kol ve kilit sabotajı | §7 s.385; K6 s.474 |
| O4 | FK destek indeksleri eklendi (yetkili, adres, banka, teminat, `yer.ust_id`, `proje_yer.yer_id`). v2'de ayrıca `cari.kullanici_id` tekil indeksi `(kullanici_id)`'e alınmıştı: **v3'te geri alındı** (v2 → v3 Ö4: tekil indeks `(tenant_id, kullanici_id)` kalır, ayrı `(kullanici_id)` indeksi eklenir) | §4.3 s.254; §4.4 s.261; §4.5 s.266; §4.6 s.272; §4.9 s.301; §4.1 s.229 |
| O5 | `fatura_eposta` biçim CHECK'i kalktı (TS ile parite, ';' ile çoklu alıcı); K11 | §4.1 s.228; K11 s.479 |
| O6 | RPC'lerde kiracı süzgeci ve `p_limit` sınırı yazıldı; K2b | §7 s.376-380, s.392-401; K2b s.470 |
| O7 | KVKK davranış kolu (gerçek gövde, asgari tablolarla); rapor anahtarı `bag_koparilan`; saklama dayanağı OPS-748 | §8.2 s.436; K9 s.477; §9.2 s.461 |
| K-2 | İkinci migration adı `_kvkk_` içermez (`…_erp1b_anonimlestirme_govde.sql`) | §10 madde 1 s.494 |
| K-3 | K16 ve geri alma md5 doğrulaması LF'ye normalize | K16 s.484; §10 madde 4 s.497 |
| K-4 | İkinci migration'da `lock_timeout` ve `statement_timeout` | §3 madde 1 s.192; §10 madde 1 s.494 |
| K-5 | Finans yazma RPC'lerinde `updated_at` karşılaştırması (iyimser kilit), çakışma 40001 | §5 s.337; §7 s.394; K8 s.476 |
| K-6 | Satışçı yeni caride finans alanı yazamaz: ekran ve servis sözleşmesi | §5 s.339 |
| K-7 | §11 madde 1 atfı düzeltildi (e-posta eşleşmesi teklif ↔ hesap içindir; cari için anahtarı 2a seçer) | §11 madde 1 s.525 |
| K-8 | `kod` biçimi 4-9 hane, tetik biçimi `::integer` öncesi doğrular (22003 taşması kapandı) | §4.1 s.213; §7 s.384; K5 s.473 |
| K-9 | `onayla` firma rolünde genel bayrak: bilgi notu | §5 s.333 |
| Bayat yerler | §0, §2, §4.8, §4.9, §6, §7, §8.2, §9 (K3, K8-K11), §13 tek geçişte temizlendi | tüm belge |
| §14 | ERP-1a defteri düzeltildi: doğru defter `public._migration_ledger`; 7/7 fonksiyon gövdesi canlı = repo | §1.1 s.118-119; §14 s.570 |
| Bilgi | `INV-TABLO-ANON-YETKI-1` atfı; `user_projects` açıkları yalnız atıf (ALT-282; genel TRUNCATE hijyeni ALT-309) | başlık s.14; §3 madde 3 s.194; §9.1 s.452; §1.2 `user_projects` satırı s.129 |

## v2 → v3 değişiklik tablosu

Kısaltmalar: Ö = önemli, K = küçük (ikinci tur çürütme numaraları, `alt307-erp1b-curutme2-2026-12-15.txt`); OPS-v3 = OPS'un v3 için verdiği kesin kararlar (15 Aralık). "Satır" sütunu bu belgedeki yeri gösterir.

| Bulgu | Ne değişti | Satır |
|---|---|---|
| Ö1 + OPS-v3 (TCKN) | İki biçimli maske: TCKN (`cari.vergi_no`) yalnız son 4 karakter kalır (`erp_maske_son4`, 11 haneli TCKN'de 7 yıldız, 10 haneli VKN'de 6); IBAN ilk 4 + son 4 kalır (`erp_maske_ilk4_son4`). Tetik argümanı biçimi açıkça yazar: `maske:iban=ilk4_son4`, `maske:vergi_no=son4`; bilinmeyen biçim ya da satırda olmayan kolon 22023 (fail-open yok). K12: iki uzunluk, "TCKN ilk 7 hanesi hiçbir kolda yok", IBAN 4+4 ayrı, biçim yer değiştirme sabotajı; yalnız ilk 7 hanesi değişen UPDATE `after.vergi_no_degisti = true`. Kabul kaydı (b) güncellendi (analitik tahmin, ölçülmedi). Fonksiyon sayısı 19 → 21 (iki yardımcı ve `cari_risk_ozet_oku` ile) | §7 s.389-391; §8.1 s.425-426; K12 s.480; §2 "kesin 2" satırı s.171 |
| Ö2 | `jsonb_set` NULL tuzağı: kolon NULL iken `to_jsonb(null::text)` SQL NULL verir, `jsonb_set` (strict) tüm nesneyi NULL yapar ve satır sessizce kaybolurdu (çürütücü ölçtü). Tasarım: NULL kolon JSON `null` olarak yazılır (`coalesce(…, 'null'::jsonb)`); K12'ye NULL `vergi_no` kolu ve coalesce sabotajı | §8.1 s.426 (madde iv); K12 s.480 |
| Ö3 | Canlı denetim kapısı `cari` ve `cari_banka`'yı görmüyor. Seçim: 1b testine metin kolu (maskeli fonksiyon gövdesinde `exception when` yok, yorumda da yazılmaz; `set search_path = ''` var) ve K12 fail-closed davranış kolu (`admin_audit_log` INSERT'i bozulunca `cari_banka` INSERT düşer; sabotaj `exception when others then null`). `KAPSAM`'a 9 tablo eklemek ayrı iş olarak önerilir | §8.1 s.429; §9.1 s.456; K12 s.480; §9.3 s.488 |
| Ö4 | `cari.kullanici_id`: `unique (tenant_id, kullanici_id) where kullanici_id is not null` + AYRI `(kullanici_id) where kullanici_id is not null` indeksi (OPS kararı; v2'deki global tekil indeks geri alındı: global tekillik 23505 ile kiracılar arası varlık sızdırırdı, kullanıcı-tek-kiracı DB kısıtı değil politikadır). §9.1 bekçisi: her FK için sütun listesiyle BAŞLAYAN destek indeksi | §4.1 s.229; §3 madde 9 s.200; §9.1 s.454; §1.1 s.116 |
| Ö5 | `p_beklenen` mikrosaniye tuzağı: `now()` µs taşır, istemci ms'ye kırpar, her yazma 40001 olurdu. Karşılaştırma `date_trunc('milliseconds', …)` iki tarafta; K8'e kırpılmış belirteç kolu | §5 s.337; §7 s.394; K8 s.476 |
| Ö6 + OPS-v3 (42501) | 42501 sözleşmesi yazıldı. Sıra: (1) kiracı, (2) kapı, (3) argüman, (4) kiracı süzgeçli veri. Bütün finans RPC'leri yetkisiz çağrıda 42501 (yabancı kimlikle de). Yetkili + yabancı ya da var olmayan kimlik: okumada 0 satır (blokajda NULL), yazma ve silmede P0002, ikisi aynı. `cari_finans_liste` kapısı yazıldı; K3 rol × RPC matrisi; kapıyı `where`'e taşıma sabotajı | §7 s.376-380; K2b s.470; K3 s.471 |
| Ö7 + OPS-v3 (risk özeti) | `cari_risk_ozet_oku(p_cari_idler uuid[])` eklendi: `(cari_id, risk_limiti numeric(18,4), kullanim_orani integer)`; kapı `erp_yetki_k('cari','gor')`; `kullanim_orani` şimdilik NULL; K4'te sütun kümesi `pg_proc.proargnames` ile sabit. **KESİN karar** (OPS): cariyi görebilen herkes görür; asıl sınır öbür finans alanlarının kapalı kalmasıdır. Plan çelişkileri temizlendi (§5, §11 madde 2, K4, §0 RPC sayısı, K2b/K3/K10, §5 kapı tablosu) | §5 s.324, s.341; §7 s.396; K4 s.472; §11 madde 2 s.526 |
| K1 | K7 sayımı: 16 çift, yasak 3, izinli 13; döngüyle sınanır | §4.8 s.297; §9.1 s.454; K7 s.475 |
| K2 | Kabul kaydı (a) yumuşatıldı: yol, RPC'nin her CHECK ve NOT NULL koşulunu önceden doğrulamasına bağlı; K11'e her kısıt için RPC ret kolu | §8.1 s.433; K11 s.479 |
| K3 | Ağaç ve kod tetiklerinde kiracı kapısı ilk adım (yabancı `tenant_id` ile kilit alınmaz); karşılaştırma `is distinct from public.erp_kiracim()` (`<>` NULL'da sessiz geçerdi); K6 iki bağlantı testi `pg_stat_activity.wait_event = 'advisory'` ile yoklanır | §7 s.384-385; K6 s.474 |
| K4 | `legal-promise-backing.test.ts` KVKK bekçisi gövdeyi eski dosyadan okuyor; bulucu "gövdeyi SON tanımlayan migration" olur ya da K16 dört kuralı yeni gövde için sınar; `create or replace` başlığı byte-aynı | §8.2 s.436; K16 s.484; §10 madde 8 s.513; §1.2 s.137 |
| K5 | K15 ikinci kiracı kolu (başka kiracının `firma_ayar`'ı tohumu etkilemez) ve sabotajı | K15 s.483; §7 s.388 |
| K6 | `kod` 999999999 ucu: üretilen sayı 9 haneyi aşarsa tetik açık hata verir (23514, mesaj "kod sayaci 9 hane sinirini asti"); K5'te sınanır | §7 s.384; §4.1 s.213; K5 s.473 |
| K7 | §9.1'e iki migration dosyasının `lock_timeout`/`statement_timeout` başlık kolu (emsal `erp1a-yetki-ayar.test.ts:560-561`) | §9.1 s.455 |
| K8 | `cari_banka_yaz` güncelleme dalı `where id = p_id and tenant_id = v_kiraci and cari_id = p_cari_id`; birincil yarışı 23505 sözlüğe | §7 s.399-401; §4.5 s.266; K2b s.470 |
| K9 + OPS-v3 (birincil adres) | Birincil kural "en çok bir" (kısmi tekil indeks); adres girilmemiş cari geçerlidir. **KESİN karar** (OPS); "tam bir" istenmedi | §4.4 s.261; §4.3 s.254; §4.5 s.266; §13.1 s.540; K11 s.479 |
| K10 + OPS-v3 (hata sözlüğü) | Hata kodu sözlüğü dosyası yoktu; **KESİN karar** (OPS): `rls-yetki-karari-standard.md` §10 "RPC hata kodları" tablosu bu PR'ın kapsamında (42501, 22023, 22004, P0002, 40001, 23505, 23514); 40001'in `denetim-izi-standard.md:237` (`maliyet_yenile`) ile çakışması tabloda açıkça yazılır; cetvel sahibine PR'da haber verilir. 40001'in hata sözlüğüne girmesi kesinleşti | §7 s.404; §10 madde 7 s.500; §1.1 s.120; §1.2 s.135 |
| OPS-v3 (senaryo) | `senaryo` serbest metin kalır (CHECK yok); değer kümesini MUHASEBE verecek, gelince ayrı migration | §4.1 s.219; §13.2 s.566 |
| Bayat yerler | Ö7 listesi ve diğerleri tek geçişte temizlendi: §0, §2, §5 (giriş, kapı tablosu, satışçı paragrafı), §7, §8.1, §9, §11 madde 2, §13 | tüm belge |
| Seçimler | Çürütme raporu birden çok yol verdiği yerlerde seçilenler: Ö3 metin kolu (KAPSAM ayrı iş); K6 açık hata kodu 23514 (OPS'un sözlük listesinde olmayan yeni kod açılmadı); K4 iki seçenek de PR'da ("bulucu" ya da K16, uygulayıcı biri) | §9.3 s.488; §7 s.384; §10 madde 8 s.513 |

## 0. Özet

ERP-1b dokuz tablo ekler: `cari`, `cari_finans`, `cari_yetkili`, `cari_adres`, `cari_banka`, `cari_teminat`, `yer`, `proje`, `proje_yer`.
Yirmi bir yeni fonksiyon gelir: altı tetik fonksiyonu, iki saf yardımcı (`erp_maske_ilk4_son4`, `erp_maske_son4`), on iki RPC, bir iç fonksiyon (`erp_kvkk_temizle`) (§7).
Mevcut hiçbir tablo değişmez; değişen tek mevcut nesne `anonymize_user_personal_data` gövdesidir (üç ekleme noktası, KVKK kapsamı, ayrı migration dosyası).
Tüm tablolar ERP-1a kalıbını izler (tenant_id NOT NULL DEFAULT'suz, bileşik FK, RLS + kolon grant, `revoke`, `(select …)` initplan politikası,
CHECK'ler CREATE TABLE içinde, açık ACL'li DEFINER fonksiyonlar, denetim tetiği, geri alma dosyası, CI davranış testi).
Müşteri (site) tarafı bu işte YOKTUR: müşteri projesi `user_projects`'te kalır, `proje` yalnız ofisin Satış Projesidir.

ERP-1 planından bilerek ayrılan yerler (OPS onaylı, 15 Aralık):

| # | ERP-1 planı | Bu plan | Neden (özet) |
|---|---|---|---|
| 1 | Cari finans kolonları `cari` içinde, panel UPDATE grant'inde yok | **`cari_finans` ayrı tablo; `tevkifat` oraya taşındı; `cari_banka` ve `cari_teminat` da aynı sınıfta: istemciye hiçbir grant yok, restrictive yasak politikası, erişim yalnız DEFINER RPC. Satışçıya yalnız blokaj bayrağı ve risk özeti (limit, kullanım oranı) açık** | Kolon grant'i rol ayıramaz (hepsi `authenticated`); okumayı da gizlemek gerekiyor (§5) |
| 2 | `cari_dosya` tablosu | **Çıkarıldı**, ALT-308 kartıyla gelir | Kovası ve politikası yok; serbest `depo_yolu` başka kiracının dosyasına işaret edebilir (§4.7) |
| 3 | `proje_taraf` tablosu | **Çıkarıldı**; taraf tablosu 2a'da | OPS ERP-2a'da `satis_proje_tarafi` kuracak (§11) |
| 4 | Müşteri projesi `proje.kullanici_id`, iki RPC | **Çıkarıldı**: müşteri projesi `user_projects`'te kalır | OPS kararı; `proje` yalnız ofis (§4.8) |
| 5 | `proje_kalem` | **Çıkarıldı**, 2a'ya | Tek bağı müşteri projesiydi; ofis kalemi 2a teklif kalemleriyle çakışır (§4.10) |
| 6 | Cari kodu `C-0001` | **`C-0001` kesin**; `cari.ts` aynı PR'da uyarlanır | OPS kararı (§10 madde 6) |
| 7 | Tek PR | **İki PR, 1b ikinci** (plan §8 2.11) | Cetvel: her ERP-n ayrı PR ve ayrı Recep sözü (`yeni-site-ortak-temel-2026-12-10.md:280,325-326`); 1a canlıda doğrulandı (§1.1) |
| 8 | `denetim_izi_yaz()` her yeni tabloda | **`cari` ve `cari_banka`'da maskeli ikinci tetik fonksiyonu** (TCKN yalnız son 4, IBAN ilk 4 + son 4) | `denetim_izi_yaz` IBAN ve TCKN'yi açık yazar; maskeleme mekanizması yoktu (§8.1) |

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
| 1a indeks emsali | `kullanici_rol_kullanici_idx` (`kullanici_rol (kullanici_id)`, :466) ve `kullanici_tercih_kullanici_idx` (`kullanici_tercih (kullanici_id)`, :636): kullanıcı FK sütunu öncü ayrı indeks |
| `firma_ayar_deger_bicim_ck` | `convalidated = true` |
| Uygulanma defteri | Doğru defter `public._migration_ledger` (`name`, `applied_at`): `20261214083243_erp1a_yetki_ayar.sql` 2026-12-14 11:06:32 UTC (bu pencerede SELECT ile ölçüldü). Sıra ada göre değil uygulanma saatine göredir: `20261214114500_k19_stok_adedi_panel_kapali.sql` 14:02, `20261214113311_secim_baglami.sql` 14:07 |
| Fonksiyon gövdeleri | ERP-1a'nın yedi fonksiyonu canlı = repo, md5 7/7 eşit (altyapi-curutucu ölçümü, ALT-307 çürütme raporu, 15 Aralık; bu pencerede yeniden ölçülmedi) |
| 1a hata kodları | `erp_sayac_al` 22004 (:325); nöbetçi 42501 ve P0001 (:728-761). P0002 ve 22023 repoda başka yerde bulunmadı: ayrı bir "hata sözlüğü" dosyası YOKTUR (bu pencerede arandı, bulunamadı) |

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
| Canlı kapı regex'i | `scripts/db/checks/lib/denetim-izi-hukum.mjs:67`: denetim tetiği = adı `^denetim_izi` ile başlayan tetik; fail-closed kolu bu tetiklerin fonksiyon gövdesinde `exception` yakalayıcısı arar (düz metin taraması: yorumda yazılan `exception when` da yakalanır). `KAPSAM` (:34) 11 tablodur ve ERP tablolarını içermez |
| `maliyet_yenile` ve 40001 | `docs/standards/denetim-izi-standard.md:237`: yazılan satır sayısı beklenenden azsa tüm parti **40001** ile geri alınır. Aynı kod bu planda başka anlamda kullanılır (§7 hata kodları) |
| `anonymize_user_personal_data(uuid,uuid,boolean)` | DEFINER, `search_path=public`, EXECUTE postgres ve service_role, gövde 5184 karakter, md5 `e78aa5b47c1e2b1a57ce44fd2bfe8413`; tek gövde tanımı `20260816120000_kvkk_data_subject_requests.sql:82-217`; hata yakalayıcısı yoktur (bir ifade düşerse işlem geri alınır); `user_projects` satırlarını SİLER ve sayar; rapor `silinen`, `anonimlestirilen`, `saklanan` bloklarını taşır; gövdenin dokunduğu tablolar: `venthub_orders`, `user_addresses`, `user_invoice_profiles`, `shopping_carts`, `user_projects`, `wizard_selections`, `contact_messages`, `user_profiles`, `data_subject_requests`, `admin_audit_log`, `auth.users` ve `is_admin_user()` |
| KVKK bekçisi | `legal-promise-backing.test.ts:251-254`: gövdeyi adında `kvkk_data_subject_requests` geçen migration'dan okur; dört kural: saklama kesimi (:277), varsayılan kuru çalışma (:291), gövdede yetki kapısı (:299), kısmi ret sessiz kalmıyor (:309) |
| Uzantılar, sürüm | `pg_trgm` var; `unaccent` ve `btree_gist` yok; canlı PG 17.6 (B-tree skip-scan yok), CI `postgres:16` |
| Stok | `stok_hareket` ve `depo` yok (K19 Adım B inmedi); K19 Adım A migration metninde `anonymize`, `cari`, `proje` geçmiyor (grep sayım 0) |

### 1.3 Kaynak dosyalar (master ve Design-Arsiv; prototip depo dışıdır)

| Kaynak | Ne okundu |
|---|---|
| `apps/site/lib/alan/cari.ts` | `Cari` :61-100, `CariYetkili` :52, `CARI_AYAR0` :156, `cariKod` :170, `bicimHata` :179, `vergiGecerli` :206, `riskTL` :233, `bosCari` :246, `yeniCariAlanlari` :295, `riskKullanimi` :324 (`oran: Math.round((toplamRisk / limit) * 100)`, :361) |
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
| OPS 15 Aralık, kesin 2 (v3'te güncellendi) | Şahıs carinin `vergi_no` (TCKN) alanı denetim izine maskeli yazılır: **yalnız son 4 karakter** görünür. IBAN ilk 4 + son 4 olarak kalır. İki ayrı yardımcı ve biçimi açıkça yazan tetik argümanı (`maske:iban=ilk4_son4`, `maske:vergi_no=son4`) | §7, §8.1, K12 |
| OPS 15 Aralık, kesin 3 | `proje_kalem` 1b'den çıkar, 2a'ya bırakılır | §4.10 |
| OPS 15 Aralık, v3-1 | `cari.kullanici_id`: `unique (tenant_id, kullanici_id)` + ayrı `(kullanici_id)` indeksi (v2'deki global tekil indeks geri alındı) | §4.1 |
| OPS 15 Aralık, v3-2 | `senaryo` (e-fatura) serbest metin; değer kümesini MUHASEBE verecek | §4.1, §13 |
| OPS 15 Aralık, v3-3 | 40001 hata sözlüğüne girer. Sözlüğün yeri: `rls-yetki-karari-standard.md` §10 "RPC hata kodları" tablosu (kesin); cetvel değişikliği 1b PR'ının kapsamında, cetvel sahibine PR'da haber verilir | §7, §10 madde 7 |
| OPS 15 Aralık, v3-4 | Satışçı için risk özeti: `cari_risk_ozet_oku`; cariyi görebilen herkes görür, kapı `erp_yetki_k('cari','gor')`; öbür finans alanları kapalı kalır (**kesin**) | §5, §7, K4 |
| OPS 15 Aralık, v3-5 | Bütün finans RPC'leri yetkisiz çağrıda 42501; sıra kiracı → kapı → argüman → veri; yetkili çağıran yabancı kimlik verirse okumada 0 satır, yazmada P0002 (**onaylı**) | §7, K2b, K3 |
| OPS 15 Aralık, v3-6 | Birincil adres: en çok bir (kısmi tekil indeks); adres girilmemiş cari geçerlidir (**kesin**) | §4.4 |
| OPS 15 Aralık | ERP-2a `satis_proje_tarafi.cari_id` için bileşik FK `(tenant_id, cari_id)` → `cari(tenant_id, id)`; `cari`'de `unique(tenant_id, id)` şart | §4.1, §11 |
| Challenger 2.3 | Çağıranı kapalı her fonksiyonda `revoke all … from public, anon, authenticated`; bekçi `anon-definer-yetki.test.ts` | §7, §9 |
| Challenger 2.4 | `kod` hiçbir rolün grant'inde yok; yalnız tetik; verilmiş kodda sayaç `greatest` | §4.1, §7 |
| Challenger 2.5, 2.6 | Panelsiz önce; NULL kiracıda fail-closed | 1a'da `erp_kiracim()` ve `erp_yetki_ic` içinde zaten var; 1b politikaları onlara dayanır, 1b RPC'leri ayrıca NULL kiracıda 42501 verir (§7 sıra) |
| Challenger 2.8 | `not` ayrılmış sözcük: DB kolonu `aciklama` | §4 |
| Challenger 2.9 | Politikada satır argümanı yok; initplan kalıbı; gölgede 10 bin satır `EXPLAIN ANALYZE` | §6, §9 (K14) |
| Challenger 2.10 | Gölgede `auth.uid()` claim okur | 1a betiği :51-73 kalıbı aynen |
| Challenger 2.12 | Denetim izi; KVKK kapsamı (`anonymize_user_personal_data`, `kullanici_tercih`, `cari.kullanici_id`) | §8 |
| Challenger (düşük) | `sorumlu_id` → `user_profiles(id)`; CHECK kalıbı M1 ile aynı | §4 |
| Çürütme (birinci ve ikinci tur, 15 Aralık) | E1, E2, O1-O7, K-1..K-9; Ö1-Ö7, K1-K10 | Bu belgenin başındaki değişiklik tabloları |

## 3. Ortak kalıp (1a'dan çıkarılan; 1b aynen izler)

1. `set lock_timeout = '5s'; set statement_timeout = '60s'; begin; … commit;` (1a :95-98). **İki migration dosyasının ikisi de bu başlığı taşır** (squawk `require-timeout-settings`; ikinci dosya tek fonksiyon değiştirse bile; başlık kolu §9.1). `do $guard$` nöbetçisi uygulama anında ACL, tablo sayısı ve RLS durumunu denetler (1a :721-764).
2. Sıra: önce fonksiyonlar, sonra tablolar ve politikalar (politika başvurduğu fonksiyonun var olmasını ister; 1a :62-63).
3. Her tablo: `tenant_id uuid not null` DEFAULT YOK, `tenants(id)` FK; id'li tabloda `unique (tenant_id, id)`; çocuklarda bileşik FK `(tenant_id, parent_id)`; `enable row level security`; **aynı dosyada `revoke all on table public.X from public, anon, authenticated`** (INV-TABLO-ANON-YETKI-1; dokuz tablonun hepsinde); `authenticated`'a yalnız gereken kolonlar için kolon grant'i; anon'a hiçbir şey (1a :56-57).
4. CHECK ve FK'ler `CREATE TABLE` içinde (tablolar bu işlemde yaratılıyor ve boş; INV-MIGRATION-3 yalnız mevcut tabloya `ALTER … ADD CONSTRAINT` için NOT VALID ister, 1a :58-59). Mevcut tabloya kısıt eklenmez.
5. Politikalar `(select public.erp_kiracim())` ve `(select public.erp_yetki_k('<modül>','<eylem>'))` biçiminde; satır argümanı yok (1a :47, emsal `20261103180000_alt146_dsr_insert_initplan.sql`).
6. `created_at`, `updated_at` + `set_updated_at()` tetiği (1a :364-366).
7. Her yeni fonksiyon `security definer` (iki saf yardımcı hariç), `set search_path = ''`, tam nitelikli adlar, `revoke all … from public, anon, authenticated, service_role`, çağıranı olan RPC için açık `grant execute … to authenticated` (1a :120-121, :255).
8. Geri alma: ERP-1a geri almayı migration başlığına yorum olarak yazdı (1a :76-91; `scripts/db/geri-alma/` altında dosyası yok). 1b K19 emsalini izler: `scripts/db/geri-alma/<damga>_<ad>.geri-al.sql` (elle, tek işlem, ön-guard, gövde md5 doğrulaması), ayrıca migration başlığında özet.
9. İndeks kuralı: her FK için, FK sütun listesiyle BAŞLAYAN bir destek indeksi bulunur (bileşik FK `(tenant_id, x)` için `(tenant_id, x, …)`; tek sütunlu FK için öncü sütun o FK sütunu). Tekil indeks FK sütunu öncü değilse destek sayılmaz (PG 17.6'da skip-scan yok). Bekçi §9.1.

## 4. Tablolar

Tür sütunundaki `text` alanların her biri: isteğe bağlıysa `check (col is null or btrim(col) <> '')`. Boş dize yerine NULL saklanır; `''` ↔ NULL eşlemesi servis katmanındadır (TS tarafı `''` kullanıyor, `bosCari()` :246-279).
Uzunluk üst sınırları (kısa alan 200, uzun metin 2000 karakter) kaynak değil güvenlik önlemidir; OPS 15 Aralık: sınırlar kalır.

### 4.1 `cari` (kaynak: `cari.ts:61-100`, `cari.js:11-18`)

| Kolon | Tür ve kısıt | Not |
|---|---|---|
| `id` | `uuid` PK `default gen_random_uuid()` | |
| `tenant_id` | `uuid not null`, DEFAULT yok, FK `tenants(id)` | |
| `kod` | `text not null`; `check (kod ~ '^C-[0-9]{4,9}$')` | Yalnız tetik yazar; `unique (tenant_id, kod)`. Dokuz hane üst sınırı `erp_sayac.son integer` (üst sınır 2147483647) taşmasın diye: 9 hane en çok 999999999 verir (K-8). Sayaç 999999999'u aşarsa tetik açık hata verir (§7) |
| `tur` | `text not null default 'tuzel'`; `in ('tuzel','sahis')` | `cari.ts:64` |
| `unvan` | `text not null`, `btrim <> ''` | |
| `kisa_ad`, `vergi_dairesi`, `sektor`, `web`, `uyari`, `grup`, `etiket`, `aciklama` | `text null` | `aciklama` = TS `not` (challenger 2.8). `grup` fiyat grubu; FK yok (Fiyatlar tablosu karar bekler) |
| `vergi_no` | `text null`; `check (vergi_no ~ '^[0-9]{10,11}$')` | `bicimHata` :182 "kaydı durdurur" (:173-178 yorumu); servis yalnız rakamı saklar (TS boşluklu kabul ediyor). Şahıs carinin TCKN'si burada: denetim izine yalnız son 4 hane ile yazılır (§8.1) |
| `efatura`, `e_irsaliye`, `bayi` | `boolean not null default false` | `e_irsaliye` ve `bayi` yalnız `cari.ts`'de (`cari.js` yok); `cari.ts` daha yeni |
| `senaryo` | `text not null default 'ticari'`; **serbest metin, CHECK yok** | OPS 15 Aralık: serbest metin; değer kümesini MUHASEBE verecek, gelince CHECK ayrı migration olarak eklenir (mevcut satırlara uygulanacağı için o zaman veri ölçülür) |
| `ana_cari_id` | `uuid null`; bileşik FK `(tenant_id, ana_cari_id)` → `cari(tenant_id, id)`; `check (ana_cari_id <> id)` | Döngü tetiği (§7) |
| `kanal` | `text[] not null default '{}'`; `kanal <@ array['eposta','telefon','whatsapp']` | `cari.js:15` |
| `teslim` | `text null`; `in ('fabrika','depo','santiye')` | `cari.js:16` |
| `roller` | `text[] not null default '{musteri}'`; `roller <@ array['musteri','tedarikci','muteahhit','mekanik','musavir','isletmeci']` | `cari.js:11` |
| `para` | `text not null default 'TRY'`; `in ('TRY','USD','EUR')` | `cari.js:14` |
| `sorumlu_id` | `uuid null`, FK `user_profiles(id)` ON DELETE SET NULL | Kiracı tetiği (§7) |
| `pasif` | `boolean not null default false` | Cari silinmez, pasiflenir; DELETE grant'i yok |
| `fatura_unvan`, `fatura_etiket` | `text null` | `cari.ts` `fatura{}` |
| `fatura_eposta` | `text null`; yalnız genel kural (`btrim <> ''`) ve uzun-metin sınırı (2000); **biçim CHECK'i yok** | `bicimHata` `fatura.eposta`'yı denetlemiyor (yalnız yetkili e-postasını :186); e-faturada ';' ile çoklu alıcı yaygın; CHECK TS'ten sıkı olamaz (O5) |
| `kullanici_id` | `uuid null`, FK `user_profiles(id)` ON DELETE SET NULL; `unique (tenant_id, kullanici_id) where kullanici_id is not null` **ve ayrı `(kullanici_id) where kullanici_id is not null` indeksi** | Site müşterisi ↔ cari bağı (ortak temel §3). Tekil indeks kiracı kapsamlıdır (kullanıcı-tek-kiracı bir DB kısıtı değil politikadır; global tekillik başka kiracıdaki bağı 23505 ile sızdırırdı). Ayrı indeks FK ON DELETE SET NULL aramasını ve `erp_kvkk_temizle`'yi karşılar (tekil indeksin öncü sütunu `tenant_id`; 1a emsali `kullanici_rol_kullanici_idx`, `kullanici_tercih_kullanici_idx`). **Hiçbir panel rolünün INSERT/UPDATE grant'inde yok:** bağlama akışı ERP-2a'dadır (hangi anahtarla eşleşeceği 2a'nın kararı, §11 madde 1); ona kadar yalnız `service_role` yazar. Tekillik sıkı başlar (gevşetmek bir DROP INDEX) |
| `created_at`, `updated_at` | `timestamptz not null default now()` | |

`cari_finans`'a taşınan alanlar (§4.2) bu tabloda YOKTUR: `vade`, `odeme`, `risk`, `blokaj`, `blokaj_neden`, `muhasebe_kodu`, `tevkifat`.
`bakiye` hiçbir tabloda saklanmaz: ekstre bakiyesi ERP-3 ön muhasebesinden türetilir (`riskKullanimi` :324 girdisi); türetilmiş değeri saklamak ikinci kaynak olur.
Benzersizlik: `unique (tenant_id, id)` (ERP-2a bileşik FK'si için şart), `unique (tenant_id, kod)`. `vergi_no` tekil DEĞİL (prototip mükerrerde yalnız uyarır, `cari.js:36 benzer`); mükerrer arama için `(tenant_id, vergi_no) where vergi_no is not null` indeksi.
İndeksler: `(tenant_id, ana_cari_id) where ana_cari_id is not null`, `(sorumlu_id) where sorumlu_id is not null`, `(kullanici_id) where kullanici_id is not null` (yukarıdaki ayrı indeks). Metin arama indeksi bu işte YOK (tablo boş, ölçülecek veri yok; 10 bin satır ölçümünden sonra ayrı iş).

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
| `created_at`, `updated_at` | `timestamptz not null default now()` | `updated_at` iyimser kilit karşılaştırmasının tek kaynağıdır; karşılaştırma milisaniyeye kırpılarak yapılır (§5) |

Satırı `cari` INSERT'inden sonra bir tetik oluşturur (§7); satır yoksa "cari var, finansı yok" durumu doğmaz. İstemci bu tabloyu hiçbir koldan okuyamaz ve yazamaz (§5).

### 4.3 `cari_yetkili` (kaynak: `cari.ts:52`, `cari.js` `yeniYetkili`)

`id`, `tenant_id`, `cari_id` (bileşik FK → `cari`, ON DELETE CASCADE), `ad`, `unvan`, `tel`, `eposta`, `birincil boolean not null default false`, zaman damgaları.
`eposta ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'`; `tel ~ '^[0-9[:space:]()+-]+$' and length(regexp_replace(tel, '[^0-9]', '', 'g')) >= 10` (`bicimHata` :186-187).
`unique (tenant_id, id)`; kısmi tekil `(tenant_id, cari_id) where birincil` (cari başına EN ÇOK BİR birincil yetkili; hiç birincil olmaması geçerlidir); **destek indeksi `(tenant_id, cari_id)`** (O4: kısmi tekil indeks `where birincil` her cari sorgusunu karşılamaz; bileşik FK ve CASCADE tarama ister).
Servis sözleşmesi (ADMIN): birincili değiştirirken önce eskiyi düşürüp sonra yenisini işaretler (kısmi tekil indeks ertelenemez).

### 4.4 `cari_adres`

`id`, `tenant_id`, `cari_id` (CASCADE), `tur` (`fatura`, `sevk`, `santiye`; `cari.js:13`), `ad`, `adres`, `posta_kodu`, `ilce`, `il`, `ulke default 'Türkiye'`, `birincil`, zaman damgaları.
**Birincil kural (OPS 15 Aralık, kesin):** kısmi tekil `(tenant_id, cari_id) where birincil`: cari başına EN ÇOK BİR birincil adres. Adres girilmemiş cari geçerlidir ve adresi olup birincili olmayan cari de geçerlidir ("tam bir" birincil istenmedi; o ertelenmiş bir kısıt ya da tetik gerektirirdi). Prototipte `cari.js` `sehir()` birincili ya da ilkini alır; tür başına birincil için kaynak yok, kural cari başınadır. **Destek indeksi `(tenant_id, cari_id)`** (O4).

### 4.5 `cari_banka` (finans sınıfı: istemciye grant yok, §5)

`id`, `tenant_id`, `cari_id` (CASCADE), `banka`, `sube`, `iban` (`char_length between 15 and 34`, ISO 13616 aralığı; sağlama toplamı doğrulaması yok, TS'te de yok; alt sınır için §16 madde 7), `para` (3 değer), `birincil`, zaman damgaları.
Kısmi tekil `(tenant_id, cari_id) where birincil` (en çok bir birincil banka, §4.4 ile aynı kural); **destek indeksi `(tenant_id, cari_id)`** (O4). IBAN tablodaki satırda TAM saklanır (ödeme için gerekir) ve yetkili RPC çağıranına tam döner; maskeleme yalnız denetim izindedir (§8.1).
Satıra yalnız RPC ile erişilir (§7): birincili RPC kendisi düşürüp yenisini işaretler (aynı işlemde); iki işlemin aynı anda birincil işaretlemesi kısmi tekil indekse takılır ve 23505 döner (RPC çevirmez, istemci yeniden okuyup dener; sözlük §7).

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

**Durum kuralı (OPS 15 Aralık, kesin):** `kazanildi`'dan başka duruma geçiş yasaktır. `kaybedildi` ve `iptal` yeniden `acik`'a dönebilir; yanlış girilmiş bir sonuç düzeltilebilir. Dayanak: prototipte (`proje.js:21`) durum geçişi kısıtı yoktur ve prototip esastır. CLAUDE.md kural 11 sipariş ve iade durumları içindir, proje durumuna uygulanmaz. Kuralın sonucu olan kenarlar (örneğin `kaybedildi` → `kazanildi`, `iptal` → `kaybedildi`) yasak değildir; daraltmak için tetik geçiş tablosuna satır eklenir. Yeniden açılan projeye yeni teklif açılabilirliği 2a'nın kuralıdır (§11). Geçiş çifti sayımı: 4 × 4 = 16 çift, yasak 3 (`kazanildi` → `acik`, `kaybedildi`, `iptal`), izinli 13 (kendinden kendine dört çift dahil).
İndeksler: `(tenant_id, durum)`, `(sorumlu_id) where sorumlu_id is not null`.
Silme: **1b'de `proje` için hiçbir istemci rolüne DELETE grant'i yok.** Prototip kuralı "teklifi olan proje silinmez" (`proje.js:30`) teklif bağı gelmeden uygulanamaz (`venthub_quotes.sales_project_id` üzerinde FK yok, §1.2); silme yerine `durum = 'iptal'` kullanılır. ERP-2a FK'yi `ON DELETE RESTRICT` kurunca silme açılması ayrı karardır.

### 4.9 `yer` ve `proje_yer` (kaynak: `proje.js:9-13`)

`yer`: `id`, `tenant_id`, `kod` (`Y-0001` biçimi; `check (kod ~ '^Y-[0-9]{4,9}$')`, tetik), `ad not null`, `tur` (`avm`, `otel`, `restoran`, `ofis`, `hastane`, `fabrika`, `konut`, `okul`, `diger`), `ust_id` (bileşik FK `(tenant_id, ust_id)` → `yer(tenant_id, id)` ON DELETE RESTRICT; `check (ust_id <> id)`; döngü tetiği), `il`, `ilce`, `adres`, `aciklama`, zaman damgaları. `unique (tenant_id, id)`, `unique (tenant_id, kod)`; **destek indeksi `(tenant_id, ust_id) where ust_id is not null`** (O4: RESTRICT denetimi ve ağaç sorgusu).
Silme: `proje.js:31` "içinde yer ya da projesi olan yer silinmez": `ust_id` kendi FK'si ve `proje_yer.yer_id` FK'si RESTRICT; DELETE grant'i `satis` `sil` eylemine bağlı (§6).
`proje_yer`: `id` (denetim satırı `row_pk` alsın diye), `tenant_id`, `proje_id` (bileşik FK → `proje(tenant_id, id)`, ON DELETE CASCADE), `yer_id` (bileşik FK → `yer`, RESTRICT), `unique (tenant_id, proje_id, yer_id)` (proje bazlı aramayı karşılar); **destek indeksi `(tenant_id, yer_id)`** (O4: `yer` silinirken RESTRICT denetimi taranmasın).

### 4.10 Çıkarılan: `proje_kalem` (2a'ya)

OPS 15 Aralık: `proje_kalem` 1b'den çıkar, 2a'ya bırakılır. Gerekçe (çürütme E2): v1'deki tek bağı müşteri projesine (`proje_kaynak = 'musteri'` bileşik FK) ve tek erişimi müşteri RPC'lerine dayanıyordu; ikisi de çıktı. Ofis projesinin kalemi 2a'daki teklif kalemleriyle çakışır; iki kalem tablosu açılmaz, kalem kavramını 2a kurar. Müşteri projesinin kalemleri `project_items`'ta kalır (ALT-282 kapsamı, yalnız atıf). Sonuçları: 1b `katalog_model` ve `katalog_*` tablolarına bağımlı DEĞİLDİR; CI taban blokları o kadar küçülür (§9.2). 2a planı için not (kural değil, hatırlatma): aynı modelin aynı projeye ikinci kez eklenmesi OPS kararıyla hatadır (adet toplanmaz).

## 5. Finans verisinin gizlenmesi: seçenekler ve karar

İstenen: finans verisini yalnız super_admin, admin ve muhasebe görsün; yalnız super_admin ve admin değiştirsin (OPS 14-15 Aralık). Finans verisi: `cari_finans` satırı (vade, ödeme, risk limiti, blokaj, blokaj nedeni, muhasebe kodu, tevkifat), `cari_banka` ve `cari_teminat` (OPS 15 Aralık: banka, teminat ve tevkifat finans sayılır). **Tek istisna (OPS 15 Aralık, kesin): satışçıya (cariyi görebilen herkese) yalnız iki dar özet açıktır: blokaj bayrağı (`cari_blokaj_mi`) ve risk özeti, yani risk limiti ile kullanım oranı (`cari_risk_ozet_oku`). Asıl sınır, öbür finans alanlarının (vade, ödeme, blokaj nedeni, muhasebe kodu, tevkifat, banka, teminat, bakiye) kapalı kalmasıdır.**

| Seçenek | Çalışır mı | Gerekçe |
|---|---|---|
| (a) `cari` kolonlarında kolon grant'i | **Hayır, tek başına** | Postgres grant'i rol bazlıdır; super_admin, admin, sales, muhasebe hepsi `authenticated`'dır (challenger 2.1). Grant'i `authenticated`'dan kaldırırsan admin de okuyamaz. Ek olarak kolon grant'li tabloda `select *` hata verir; liste ekranları açık kolon listesine mecbur kalır |
| (b) Ayrı tablo + okuma/yazma RLS politikası (RPC'siz) | Çalışır | RLS satır gizler, finans satırı yetkisize görünmez. Ama OPS kararı DEFINER RPC diyor; ayrıca bir ileri politika hatası (permissive `using (true)`) bütün finansı açar |
| **(c) Ayrı tablo + istemciye SIFIR grant + restrictive yasak politikası + yalnız DEFINER RPC** | **Seçilen** (`cari_finans`, `cari_banka`, `cari_teminat`) | OPS kararına uyar; ERP-1a'nın `erp_sayac` kalıbıyla aynı ve ALT-173 bekçisi (`restrictive-izin-listesi.test.ts`) zaten bu sınıfı sınıyor. İleride biri yanlışlıkla permissive politika ya da grant eklese bile restrictive `false` tutar. Bedel: liste ekranında finans verisi görmek RPC çağrısıdır |
| (d) `security_invoker` görünüm | Hayır | Görünüm de aynı rolle çalışır; satır içi rol ayrımı yoktur |

v1'de banka ve teminat için (b) benimsenmişti ve cari_finans için (b) reddedilen gerekçe onlar için de geçerliydi; çürütme O1 bunu yakaladı, v2 üç tabloyu da (c)'ye taşıdı.

**Karar kapıları** (DEFINER RPC içinde, ERP-1a fonksiyonlarını çağırarak; yeni karar fonksiyonu yok):

| İşlem (RPC'ler) | Kapı | 1a tohumuna göre kimler |
|---|---|---|
| Finans okuma (`cari_finans_oku`, `cari_finans_liste`, `cari_kimlik_oku`, `cari_banka_oku`, `cari_teminat_oku`) | `erp_yetki_k('cari','onayla') or erp_yetki_k('muhasebe','gor')` | super_admin, admin (ikisinde `cari` modülü ve `onayla` var); `muhasebe` rolü (`muhasebe` modülünde `gor`); firma rolü yalnız `onayla` eylemi ve cari'ye eşlenen alanda `g` taşıyorsa ya da `fatura` alanında `g` varsa. `sales`, `moderator`, `warehouse`, `viewer`, `user`: hayır |
| Finans yazma (`cari_finans_yaz`, `cari_banka_yaz/sil`, `cari_teminat_yaz/sil`) | `erp_yetki_k('cari','onayla')` | super_admin, admin; muhasebe YAZAMAZ (14 Aralık düzeltmesi: Cari'ye giremez); firma rolü yalnız `onayla` eylemi tanımlıysa |
| Satışçı özeti (`cari_blokaj_mi`, `cari_risk_ozet_oku`) | `erp_yetki_k('cari','gor')` | Cariyi görebilen herkes: canlıda `sales`, `admin`, `super_admin` ve cari'ye eşlenen alanlarda (sipariş, servis, teklif) `g` taşıyan firma rolleri (çürütücü ölçümü). `muhasebe`, `moderator`, `warehouse`, `viewer`, `user`: hayır. OPS kararı (kesin): cariyi görebilen herkes limiti ve kullanım oranını görür |

Neden `onayla`: prototipte `onayla` ve `maliyet` yalnız super_admin ve admin'dedir (`moduller.js:52-54` yorumu ve YETKI tablosu); risk limiti, vade, blokaj ve banka hesabı iç onay sınıfı bir karardır. Neden okumada `muhasebe.gor` ile birleşim: muhasebe rolünün `cari` modülü yoktur, ama finans verisini görmesi istendi; paket kapısı için de `cari` modülü açık olmayan kiracıda super_admin'in `onayla` kolu çalışmaz, `muhasebe` kolu çalışır.
**K-9 (bilgi):** `onayla` firma rolünde modülden bağımsız genel bir eylem bayrağıdır; kapı yalnız rolün `cari`'ye eşlenen bir alanı görebilmesini ister (`erp_yetki_ic` firma dalı: 1a :222-250, `onayla` kolu :238-250). Bir firma rolüne örneğin teklif onayı için `onayla` verilir ve rol cari alanını görürse o rol risk limiti, blokaj, vade ve banka hesabını da yazabilir. OPS kararı (finans kapıları onaylı) bunu kabul eder: firma rolüne `onayla` bilinçli bir iç onay yetkisidir.

**`cari` kimliği ve muhasebe:** muhasebe `cari` tablosuna giremediği için finans RPC'leri satırın sahibini kendi dönüşünde taşır (`kod`, `unvan`). Banka ve teminat listesinde satırın hangi cariye ait olduğunu bilmek için ayrıca `cari_kimlik_oku(p_cari_idler)` RPC'si eklendi (finans okuma kapısı; yalnız `cari_id`, `kod`, `unvan` döner; ham `cari` satırı dönmez). Vergi no, vergi dairesi ve adres ERP-3 fatura servisinin işidir (DEFINER, ERP-3 kapsamı).

**Eşzamanlılık (K-5, Ö5):** finans yazma RPC'leri (`cari_finans_yaz`, `cari_banka_yaz`, `cari_teminat_yaz`) çağıranın okuduğu `updated_at` değerini `p_beklenen` olarak ister; `date_trunc('milliseconds', satır.updated_at)` ile `date_trunc('milliseconds', p_beklenen)` farklıysa güncelleme yapılmadan çakışma hatası (SQLSTATE 40001) verilir. Milisaniye kırpması zorunludur: `now()` mikrosaniye taşır, JavaScript tarafı belirteci milisaniyeye kırpar; kırpma olmasa her yazma 40001 olurdu. Sınır (bilinen, kabul): aynı milisaniye içindeki iki yazma ayırt edilemez. Böylece iki yetkilinin aynı karta eşzamanlı yazması sessizce üst üste binmez. 40001'in anlamı RPC adına göre yorumlanır (`maliyet_yenile` aynı kodu başka anlamda kullanır; sözlük §7).

**Satışçı ve yeni cari (K-6, ekran sözleşmesi):** satışçı (`sales`) yeni cari açabilir ama finans alanı yazamaz; satır `erp_cari_finans_tohumu` ile ayar değerlerinden (vade 30, ödeme havale; `CARI_AYAR0` :156) doğar. Bu yüzden `cari.ts` `yeniCariAlanlari` :295'in "verilen vade ve ödeme korunur" davranışı satışçı yolunda DB tarafından yok sayılır. Sözleşme (kod bu işin dışında, ADMIN/URUN): yeni-cari formu vade, ödeme, risk, blokaj, muhasebe kodu ve tevkifat alanlarını yalnız finans okuma/yazma yetkisi taşıyana gösterir; satışçıda gizli (satışçıya yalnız blokaj bayrağı ve risk özeti gösterilir); `Cari` TS tipi (finans alanları, `bankalar`, `teminatlar`) üç kaynaktan (satır, finans RPC'si, banka ve teminat RPC'si) yetkiye göre birleşir, yetkisizde eksik alanlar boş kalır.

**Satışçı özetleri (teklif hazırlarken uyarı):** `cari_blokaj_mi(p_cari_id)` yalnız `blokaj` bayrağını döndürür. `cari_risk_ozet_oku(p_cari_idler)` `(cari_id, risk_limiti, kullanim_orani)` döndürür; ikisinin kapısı `cari.gor`'dur (OPS kararı, kesin). `kullanim_orani` bu işte NULL'dır: oran bakiyeye ve belge toplamlarına bağlıdır, ERP-3 türetince dolar (tür integer yüzde; `cari.ts` `riskKullanimi` `Math.round` ile tam sayı yüzde üretir, :361; dönüş türü sonradan değişirse fonksiyon DROP + yeniden `revoke` ister). Çıkarım (bilgi): limit ile oran birlikte toplam risk tutarını verir; bakiye o toplamın bir bileşenidir, yani satışçı bakiye hakkında dolaylı bir sınır bilgisi edinir. Bu OPS kararının kapsamındadır; `RiskSonucu`'nun geri kalanı (bakiye, sipariş, teklif, evrak kalemleri) istemciye dönmez (§11 madde 2). Risk karar mantığı (`riskKullanimi` :324) ERP-2a/3'te sunucuda DEFINER fonksiyonla koşar ve istemciye yalnız karar döner.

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

Hepsi `security definer` (iki saf yardımcı hariç), sahibi postgres, `set search_path = ''`, tam nitelikli adlar. "Kimseye açık değil" = `revoke all … from public, anon, authenticated, service_role`.

**RPC sözleşmesi: işlem sırası ve 42501 (Ö6, OPS onaylı).** Her RPC işi şu sırayla yapar ve her adım bir öncekini atlayamaz:
1. **Kiracı:** `v_kiraci := public.erp_kiracim()`; NULL ise 42501 (oturumsuz, panelsiz, profilsiz: fail-closed).
2. **Kapı:** RPC'nin kapısı (§5: finans okuma, finans yazma ya da `cari.gor`) kapalıysa 42501; kapı, kimlik aramasından ve argüman doğrulamasından ÖNCE değerlendirilir (aksi hâlde yetkisiz çağıran var/yok farkını görürdü). Yetkisiz çağıran yabancı ya da var olmayan kimlik verse bile aynı 42501'i alır. Kapı `where` koşuluna gömülmez (gömülürse yetkisiz çağıran 42501 yerine 0 satır alır ve "yetkisiz" ile "veri yok" karışır).
3. **Argüman:** NULL zorunlu argüman 22004; dizi NULL, boş ya da 200 elemandan fazlaysa, `p_limit` NULL, 1'den küçük ya da 200'den büyükse, değer kümesi dışı değer 22023 (200: kaynaksız sınır, OPS: kalır).
4. **Veri:** tüm sorgular `tenant_id = v_kiraci` süzgeçlidir (DEFINER RLS'i atlar; ALT-136 emsali). Yetkili çağıran yabancı ya da var olmayan kimlik verirse: okuma RPC'lerinde 0 satır (`cari_blokaj_mi`'de NULL), yazma ve silme RPC'lerinde P0002; iki durum AYNI yanıtı verir (42501 verilseydi kiracılar arası varlık sızardı).

| Fonksiyon | Tür | Ne yapar | ACL |
|---|---|---|---|
| `erp_kod_tetigi()` | tetik: BEFORE INSERT ve BEFORE UPDATE OF kod, `cari`, `yer`, `proje` (`tg_argv[0]` = tur) | **İlk adım kiracı kapısı:** çağıran uygulama kullanıcısıysa (`auth.uid()` dolu) `new.tenant_id is distinct from public.erp_kiracim()` ise sayaca dokunmadan 42501 (BEFORE tetik WITH CHECK'ten önce çalışır; başka kiracının sayaç satırı kilitlenmesin; `<>` NULL'da sessiz geçerdi, bu yüzden `is distinct from`; K5'te ölçülecek varsayım). INSERT'te `kod` boşsa `erp_sayac_al(tenant_id, tur)` ile `C-0001`, `P-0001`, `Y-0001` biçiminde üretir; **üretilen sayı 999999999'u aşarsa 23514 ve mesaj "kod sayaci 9 hane sinirini asti"** (CHECK adı taşımaz; sınır `erp_sayac.son integer` ile 9 hane CHECK'inden gelir, bu hata olmasa her açılış CHECK'e takılırdı, K6). Kod verilmişse (yalnız service_role içe aktarımı): **önce biçimi doğrular** (`^[CPY]-[0-9]{4,9}$`; bozuksa 23514; BEFORE tetik CHECK'ten önce çalıştığı için sayıya çevirme kontrolsüz yapılsaydı 10+ haneli koddan 22003 taşması doğardı, K-8), sonra sayacı `greatest(son, koddaki sayı)` yapar. UPDATE'te `kod` değişirse hata | kimseye açık değil |
| `erp_agac_dongu_kapisi()` | tetik: BEFORE INSERT/UPDATE OF `ana_cari_id` (`cari`), `ust_id` (`yer`) | **İlk adım kiracı kapısı:** `auth.uid()` dolu ve `new.tenant_id is distinct from public.erp_kiracim()` ise 42501 (yabancı `tenant_id` ile kilit alınmaz). Üst değer NULL değilse sonra `pg_advisory_xact_lock(hashtextextended(new.tenant_id::text \|\| ':' \|\| tg_table_name \|\| ':agac', 0))` alır (READ COMMITTED'de A.ust=B ve B.ust=A yazan iki işlemin birbirini görmeden geçmesini engeller; kilit işlem sonuna kadar sürer; tablo adı anahtarda, `cari` ve `yer` ağaçları birbirini bekletmez). Sonra özyinelemeli CTE ile atalarda kendisi var mı bakar; varsa 23514. Dinamik SQL yok, iki dal | kimseye açık değil |
| `erp_proje_durum_tetigi()` | tetik: BEFORE UPDATE, `proje` | `durum`: eski değer `kazanildi` iken yeni değer farklıysa reddeder (23514); diğer tüm geçişler serbesttir (KK-1). `tenant_id` değişimi reddedilir | kimseye açık değil |
| `erp_kullanici_kiraci_kapisi()` | tetik: BEFORE INSERT/UPDATE, `cari` (`sorumlu_id`, `kullanici_id`), `proje` (`sorumlu_id`) | Verilen kullanıcı `user_profiles.tenant_id` ile satırın kiracısında değilse 23514. `user_profiles`'a `unique(tenant_id,id)` eklenemediği için (dokunulmaz) FK yerine tetik | kimseye açık değil |
| `erp_cari_finans_tohumu()` | tetik: AFTER INSERT, `cari` | `cari_finans` satırını `firma_ayar` `cari` alanındaki `vade` ve `odeme` ile, yoksa `CARI_AYAR0` değerleriyle (`cari.ts:156`: vade 30, odeme havale) açar; yalnız YENİ satırın kiracısının `firma_ayar`'ını okur. Bozuk ayar değeri hata değil, sabit değere düşer (cari açılışı ayar yüzünden durmaz) | kimseye açık değil |
| `erp_maske_ilk4_son4(p_deger text)` | saf yardımcı: SQL, IMMUTABLE, SECURITY INVOKER (DEFINER kuralının istisnası; 1a `erp_alan_modul_mu` emsali) | IBAN biçimi. Boşlukları siler, büyük harfe çevirir; NULL → NULL; 8 karakter ve altı → hepsi `*` (aynı uzunlukta); aksi hâlde ilk 4 + `*` tekrarı + son 4 (26 haneli IBAN'da 18 yıldız) | kimseye açık değil (yalnız `denetim_izi_maskeli_yaz` çağırır) |
| `erp_maske_son4(p_deger text)` | saf yardımcı: SQL, IMMUTABLE, SECURITY INVOKER | TCKN/VKN biçimi. Boşlukları siler, büyük harfe çevirir; NULL → NULL; 4 karakter ve altı → hepsi `*`; aksi hâlde `*` tekrarı + son 4 (11 haneli TCKN'de 7 yıldız, 10 haneli VKN'de 6 yıldız) | kimseye açık değil (yalnız `denetim_izi_maskeli_yaz` çağırır) |
| `denetim_izi_maskeli_yaz()` | tetik: AFTER INSERT OR UPDATE OR DELETE, `cari` (`maske:vergi_no=son4`), `cari_banka` (`maske:iban=ilk4_son4`) | §8.1. Adı `denetim_izi_` ile başlar; tetik adları `denetim_izi_cari`, `denetim_izi_cari_banka` (canlı kapının `^denetim_izi` regex'i). Bağımsız değişken biçimi `maske:<kolon>=<biçim>`, biçimler yalnız `ilk4_son4` ve `son4`; bilinmeyen biçim, biçimi eksik bağımsız değişken ya da satırda bulunmayan kolon 22023 (fail-open yok) | kimseye açık değil |
| `cari_finans_oku(p_cari_idler uuid[])` | RPC | `(cari_id, kod, unvan, vade_gun, odeme, risk_limiti, blokaj, blokaj_neden, muhasebe_kodu, tevkifat, updated_at)` döner. Kapı: finans okuma (§5). Yalnız çağıranın kiracısındaki cariler döner; yabancı kimlik 0 satırdır | `grant execute … to authenticated` |
| `cari_finans_liste(p_limit integer, p_sonra_kod text)` | RPC | Aynı kolonlar; **kapı: finans okuma**. `kod` sırasıyla (`collate "C"`, anahtar kümeli sayfalama; sıra sayısal değil sözlüksel: `C-10000`, `C-9999`'dan önce gelir ve bu tutarlıdır). Argüman: `p_limit` aralığı §7 sıra (3). Kiracı süzgeci zorunlu. Muhasebe rolünün cari listesine girememesi yüzünden finans listesinin kendisidir | authenticated |
| `cari_finans_yaz(p_cari_id uuid, p_beklenen timestamptz, p_vade_gun integer, p_odeme text, p_risk_limiti numeric, p_blokaj boolean, p_blokaj_neden text, p_muhasebe_kodu text, p_tevkifat text)` | RPC | Tüm finans formunu tek birim olarak yazar (NULL = alanı boşalt); kapı: `cari.onayla`; değer doğrulamaları RPC içinde de (CHECK'in yanında, böylece ihlal PG günlüğüne satır dökmeden 22023 olur); `date_trunc('milliseconds', cari_finans.updated_at)` ile `date_trunc('milliseconds', p_beklenen)` farklıysa 40001; cari yok ya da başka kiracıda ise P0002; güncellenen satırı döner. Denetim tetiği değişikliği `admin_audit_log`'a yazar | authenticated |
| `cari_blokaj_mi(p_cari_id uuid)` | RPC | Yalnız `boolean`; kapı: `cari.gor` (yetkisiz 42501); cari bu kiracıda yoksa ya da yabancıysa NULL | authenticated |
| `cari_risk_ozet_oku(p_cari_idler uuid[])` | RPC, STABLE | `(cari_id uuid, risk_limiti numeric(18,4), kullanim_orani integer)`; kapı: `erp_yetki_k('cari','gor')`; çağıranın kiracısındaki her cari için bir satır (limit yoksa `risk_limiti` NULL); `kullanim_orani` şimdilik NULL (§5). Yabancı kimlik 0 satır. EXECUTE yalnız authenticated; dönüş sütun kümesi K4'te `pg_proc.proargnames` ile sabittir (kimse sessizce `blokaj`, `vade` vb. ekleyemez) | authenticated |
| `cari_kimlik_oku(p_cari_idler uuid[])` | RPC | `(cari_id, kod, unvan)`; kapı: finans okuma; yalnız çağıranın kiracısı | authenticated |
| `cari_banka_oku(p_cari_id uuid)` | RPC | `(id, banka, sube, iban, para, birincil, updated_at)`; kapı: finans okuma; IBAN tam döner | authenticated |
| `cari_banka_yaz(p_cari_id uuid, p_id uuid, p_beklenen timestamptz, p_banka text, p_sube text, p_iban text, p_para text, p_birincil boolean)` | RPC | `p_id` NULL ise ekler (`p_beklenen` yok sayılır), dolu ise günceller (`p_beklenen` zorunlu, uyuşmazlık 40001); kapı: `cari.onayla`; **güncelleme `where id = p_id and tenant_id = v_kiraci and cari_id = p_cari_id`** (başka carinin ya da kiracının satırı P0002); `p_birincil` ise aynı işlemde cari'nin diğer birincilini düşürür; birincil yarışı kısmi tekil indekse takılırsa 23505 (çevrilmez); banka, sube, iban uzunluğu, para ve her CHECK ve NOT NULL koşulu RPC içinde önceden doğrulanır (22023/22004; CHECK günlüğe satır dökmesin) | authenticated |
| `cari_banka_sil(p_id uuid)` | RPC | Satırı siler; kapı `cari.onayla`; `where id = p_id and tenant_id = v_kiraci`; satır yoksa ya da başka kiracıda ise P0002 | authenticated |
| `cari_teminat_oku`, `cari_teminat_yaz`, `cari_teminat_sil` | RPC (üç) | Banka üçlüsüyle aynı sözleşme (`tur`, `tutar`, `para`, `vade`, `aciklama`; birincil yok; güncelleme dalı aynı `where id and tenant_id and cari_id`) | authenticated |
| `erp_kvkk_temizle(p_user_id uuid, p_dry_run boolean)` | iç | §8.2 | kimseye açık değil (yalnız `anonymize_user_personal_data` çağırır) |

**Hata kodları (RPC ve tetikler).** 42501 yetki, oturum ya da kiracı çözülemedi; 22023 geçersiz argüman; 22004 boş zorunlu argüman; P0002 kayıt yok ya da yabancı kimlik (yazma, silme); 40001 eşzamanlı değişiklik çakışması; 23505 birincil yarışı (kısmi tekil indeks); 23514 tetik reddi (döngü, durum geçişi, kod biçimi ve sayaç sınırı, kiracı dışı kullanıcı). 1a'da yalnız 22004 (`erp_sayac_al`) ve nöbetçi 42501/P0001 geçer; P0002 ve 22023 bu planda ilk kez kullanılır ve ayrı bir sözlük dosyası bulunamadı (§1.1). **40001 çakışması:** `denetim-izi-standard.md:237` aynı kodu `maliyet_yenile` için başka anlamda kullanır (yazılan satır sayısı beklenenden azsa tüm parti geri alınır); bu planda 40001 `p_beklenen` uyuşmazlığıdır. Kod RPC adıyla birlikte yorumlanır. **Sözlüğün yeri (OPS 15 Aralık, kesin):** `docs/standards/rls-yetki-karari-standard.md` §10 "RPC hata kodları" tablosu; her satırda kod, hangi RPC'de çıktığı ve anlamı yazar; bu cetvel değişikliği 1b PR'ının kapsamındadır (§10 madde 7).
Yeni tablolar için tetikler: `set_updated_at` (hepsi), denetim tetiği (§8.1: `cari` ve `cari_banka` maskeli, diğer yedi tabloda `denetim_izi_yaz()`), kod, ağaç, durum, kullanıcı-kiracı, finans tohumu.
`anon-definer-yetki.test.ts`'e (`anon-definer-yetki.test.ts:341-342` yorumu: "ERP-1a'da tetik fonksiyonu YOK … ERP-1b'de gelir ve o PR bu listeye eklenir") altı tetik fonksiyonu, iki yardımcı, on iki RPC ve `erp_kvkk_temizle` kolları eklenir: `anon` ve `PUBLIC` EXECUTE false; tetik, yardımcı ve iç fonksiyonlarda `authenticated` ve `service_role` da false; RPC'lerde `authenticated` true.

## 8. Denetim izi ve KVKK

### 8.1 Denetim izi

Cetvel `denetim-izi-standard.md` §1: veriyi kim değiştirirse değiştirsin değişiklik `admin_audit_log`'a düşer ve düşmediği hâl kırmızıdır.
Hedef tablo ölçüldü (§1.2): mevcut `admin_audit_log` yeterli; yeni olay tablosu açılmaz. Her tabloda yalnız BİR denetim tetiği durur (çift satır olmasın):

| Tablo | Tetik (ad → fonksiyon) |
|---|---|
| `cari` | `denetim_izi_cari` → `denetim_izi_maskeli_yaz('maske:vergi_no=son4')` |
| `cari_banka` | `denetim_izi_cari_banka` → `denetim_izi_maskeli_yaz('maske:iban=ilk4_son4')` |
| `cari_finans`, `cari_yetkili`, `cari_adres`, `cari_teminat`, `yer`, `proje`, `proje_yer` | `denetim_izi_<tablo>` → `denetim_izi_yaz()` (mevcut; katalog tabloları aynı kalıbı kullanıyor, §1.2) |

`row_pk` kolon `id`'den okunduğu için `proje_yer` ve `cari_finans`'a da `id` konuldu (§4.9, §4.2); aksi hâlde bu tablolarda `row_pk` NULL kalırdı.

**Maskeli tetik fonksiyonu (E1, KK-2, Ö1, Ö2).** `denetim_izi_yaz()` INSERT ve DELETE'te tüm satırı, UPDATE'te değişen kolonların eski ve yeni değerini açık yazar; `atla:<kolon>` argümanı maskelemez, değişimi denetim satırından DÜŞÜRÜR (cetvel §1 sessiz kayıp) ve `admin_audit_log` ekleme-yalnız olduğundan açık yazılmış değer sonradan geri alınamaz. Bu yüzden `denetim_izi_yaz` gövdesine DOKUNULMAZ (md5 `b46118fd…` sabit; canlı kapı ve katalog tabloları ona bağlı) ve ayrı bir fonksiyon yazılır:

> **DÜZELTME (ALT-311, 15 Aralık 2026):** "gövdesine DOKUNULMAZ (md5 sabit)" hükmü geçersizdir. `denetim_izi_yaz` gövdesi `20261215150000_alt311_finans_denetim_gizle.sql` ile değişti (yalnız tanımadığı bağımsız değişkeni 22023 ile reddeden dal eklendi; yeni md5 `751cba04882c31515056963973f89138`); `denetim_izi_maskeli_yaz` gizli kip (`acik:`) kazandı. Ayrıntı: `docs/plans/alt311-finans-denetim-izi-2026-12-15.md`, cetvel `denetim-izi-standard.md` §9.

1. **İki ayrı yardımcı, iki biçim (OPS 15 Aralık).** `erp_maske_ilk4_son4(text)` IBAN içindir (ilk 4 ve son 4 kalır); `erp_maske_son4(text)` TCKN içindir (yalnız son 4 kalır; ilk 7 hane hiçbir yerde görünmez). Her ikisi boşlukları silip büyük harfe çevirdikten sonra maskeler: aynı değer boşluklu ya da boşluksuz yazılsa aynı maskeyi verir. `vergi_no` tüzel carinin 10 haneli VKN'sini de taşır; VKN de aynı biçimle maskelenir (tablo düzeyinde `tur`'a bakılmaz; bilgi).
2. `denetim_izi_maskeli_yaz()` `denetim_izi_yaz` ile AYNI sözleşmeyi izler: `atla:<kolon>`, `yontem:iste`, `request.headers` başlıkları (`x-degisiklik-yontemi`, `x-degisiklik-oturumu`), `row_pk` ve `tenant_id` JSONB'den, hata yakalayıcı YOK (fail-closed). Farklar: (i) `search_path = ''` ve tam nitelikli adlar (`public.admin_audit_log`, `pg_catalog.pg_input_is_valid`); (ii) ek bağımsız değişken **`maske:<kolon>=<biçim>`** (birden çok verilebilir; biçim `ilk4_son4` ya da `son4`): biçim açıkça yazılır, kolon adından türetilmez; bilinmeyen biçim, biçimsiz `maske:<kolon>` ya da satır JSON'unda bulunmayan kolon 22023 verir (yanlış yazılmış bir maske argümanı değerin açık yazılmasına ya da sessizce atlanmasına yol açmaz; yazım hatası yazımı durdurur); (iii) **UPDATE farkı HAM değerler üzerinde hesaplanır**, yazılan değer maskelidir: iki farklı IBAN aynı maskeyi verse bile (ya da yalnız ilk 7 hanesi değişen bir TCKN düzeltmesinde) değişiklik satırı düşmez; maskeler eşit ama ham değerler farklıysa `after` nesnesine `<kolon>_degisti: true` anahtarı eklenir (`iban_degisti`, `vergi_no_degisti`; aksi hâlde değişim denetimde görünmezdi); (iv) **kolon NULL ise JSON `null` yazılır:** `jsonb_set` katıdır (strict), `to_jsonb(null::text)` SQL NULL verir ve `jsonb_set(v, '{vergi_no}', NULL)` tüm nesneyi NULL yapar; before/after sütunları null kabul ettiği için satır sessizce boş kaybolurdu (çürütücü canlıda ölçtü). Tasarım: `coalesce(to_jsonb(<maske>(v ->> k)), 'null'::jsonb)`.
3. Kapsam: `cari.vergi_no` (şahıs carinin TCKN'si: yalnız son 4, OPS kesin kararı) ve `cari_banka.iban` (OPS kararı: ilk 4 + son 4). Diğer kolonlar açık yazılır.
4. İki fonksiyonun ortak davranışı (başlık eki, `row_pk`, tenant, no-op UPDATE elemesi) K12'de eşlik testiyle bağlanır: aynı başlıklarla `cari_yetkili` (açık) ve `cari_banka` (maskeli) satırlarının `comment` ekleri aynı biçimdedir.
5. **Canlı denetim kapısı ve fail-closed (Ö3).** `denetim-izi-tetik-kapisi.mjs` (`KAPSAM` 11 tablo) `cari` ve `cari_banka`'yı görmez; tetik DROP edilse ya da fonksiyona hata yakalayıcı eklense canlı kapı yakalamaz. Bu PR'da iki kol: (a) `erp1b-cari-proje.test.ts` metin kolu: `denetim_izi_maskeli_yaz` gövdesinde `exception when` YOK (yorum satırında da yazılmaz, canlı kapının tarayıcısı düz metindir) ve `set search_path = ''` VAR; (b) K12 davranış kolu: `admin_audit_log` INSERT'i hata verirse (test-only red tetiği) `cari_banka` INSERT'i düşer, satır kalmaz. 9 ERP tablosunu `KAPSAM`'a eklemek ayrı iş olarak önerilir (§9.3).

Fail-closed korunur (`denetim-izi-standard.md` §6 madde 3 ve §4): fonksiyon hata yakalamaz; `cari` ya da `cari_banka` yazımı denetim yazamazsa düşer.
Finans değerleri (`cari_finans`: risk limiti, blokaj, muhasebe kodu, tevkifat; `cari_teminat.tutar`) denetim satırlarında açık yazılır; satırları `is_admin_user()` yalnız `admin` ve `super_admin`'e okutur (§1.2), yani finans okuma kapısının alt kümesidir; muhasebe denetim izini okuyamaz.

> **DÜZELTME (ALT-311, 15 Aralık 2026):** bu kabul YANLIŞTI ve geri alındı. `is_admin_user()` (JWT claim) ile finans RPC kapısı (`erp_yetki_k`: `kullanici_rol` ve `tenant_roles`) ayrı rol modelleridir; denetim izi okuyucusu finans kapısının alt kümesi DEĞİLDİR (bayat token, claim admin iken daha düşük firma rolü). `cari_finans` ve `cari_teminat` denetimi gizli kipe taşındı: finans değeri denetim satırına hiç yazılmaz (`{"dolu": bool}` ve `<kolon>_degisti`). `cari_banka` da gizli kipe geçti (`iban` ilk4_son4 maskeli kalır). Cetvel: `denetim-izi-standard.md` §9.
**Kabul kayıtları:** (a) PostgreSQL sunucu günlüğü, CHECK ya da NOT NULL ihlalinde "Failing row contains …" satırı yazar ve satırın açık IBAN ya da TCKN'sini taşıyabilir. `cari_banka` yazımı yalnız RPC'den geçer (tabloda grant yok) ve RPC her CHECK ve NOT NULL koşulunu önceden doğrular (22023/22004), yani bu yol `cari_banka`'da yalnız **RPC'nin doğrulamadığı bir koşul eklendiği ölçüde** açılır (K11'de her kısıt için RPC ret kolu bunu sınar; yol "kısmen kapalı" kabul edilir). `cari.vergi_no` doğrudan PostgREST INSERT ile CHECK'e takılırsa günlüğe düşer; sunucu günlüğü ayarı bu planın dışındadır. (b) Maske kalan karakterleri gösterir: TCKN'de son 4 hane (son iki hane sağlama basamağıdır) ve ilk 7 hane gizlenir; TCKN sağlama kuralları gizli 7 haneyi daraltır. Çürütücünün analitik tahmini (ölçülmedi, hesaba dayalı): son 4 ile yaklaşık 1,8 × 10^5 aday, eski ilk 4 + son 4 ile yaklaşık 20; yani OPS'un son 4 kararı sızıntı yüzeyini ciddi azaltır, yine de tam gizleme değildir (kimlik doğrulaması için kullanılan bir sır olmadığı varsayımıyla). IBAN'da 4+4 kalır (18 hane gizli). OPS kararı; artık risk bilgi olarak kayıtlıdır. (c) Serbest metin alanlarına (`aciklama`, `uyari`, `etiket`) yazılan IBAN ya da TCKN maskelenmez (bilgi; maske kolon bazlıdır). (d) Şahıs carinin unvanı, `cari_yetkili` (ad, tel, e-posta) ve `cari_adres` açık yazılır; saklama süresi ve imha **karar bekliyor: OPS-748 (Mevzuat)**.
`proje_kalem` bu işte yok (§4.10), dolayısıyla kalem gürültüsü sorusu 2a'ya geçti.

### 8.2 KVKK

`anonymize_user_personal_data` bugün `user_projects` satırlarını siler (§1.2) ve müşteri projesi `user_projects`'te kaldığı için bu davranış DEĞİŞMEZ. Yeni tablolarda kullanıcıya bağlı iki alan var; kapsam:

| Alan | İşlem |
|---|---|
| `cari.kullanici_id = p_user_id` | NULL yap (cari ticari kayıttır, saklama yükümlülüğü; silinmez). Bu bir bağ kopartmadır, anonimleştirme değil; raporda `bag_koparilan` anahtarıyla görünür |
| `kullanici_tercih` (`kullanici_id = p_user_id`) | SİL (1a "ERP-1b'de kapsar" ertelemesi, 1a :635); raporda `silinen.kullanici_tercih` |

"Cari ticari kayıttır" saklama dayanağı repoda kaynaklı değildir: **karar bekliyor, OPS-748 (Mevzuat)**. Karar çıkana kadar yukarıdaki işlem (silmeme, bağ koparma) en dar ve geri alınabilir davranıştır.
Yapı: iç fonksiyon `erp_kvkk_temizle(p_user_id, p_dry_run)` işlemi yapar ve sayıları jsonb döner (`{cari_kullanici_id: n, kullanici_tercih: m}`; dry-run yazmaz). `anonymize_user_personal_data` yeni migration dosyasında `create or replace` ile **üç ekleme noktası** eklenmiş tam gövdeyle yeniden yazılır (`20260816120000…:82` gövdesi taban; **başlık byte-aynıdır** (`p_user_id uuid, p_request_id uuid default null, p_dry_run boolean default true`; KVKK bekçisinin `p_dry_run boolean default true` kuralı bunu arar); ACL ve sahip `create or replace` ile korunur): (1) bildirim ve dry-run sayımı: `v_erp := public.erp_kvkk_temizle(p_user_id, true)`; (2) rapor: `silinen` bloğuna `kullanici_tercih`, yeni `bag_koparilan` bloğuna `cari_kullanici_id` (mevcut `anonimlestirilen` bloğu DEĞİŞMEZ); (3) dry-run dalından sonra silmelerin yanında `perform public.erp_kvkk_temizle(p_user_id, false)`. Fonksiyonu iki parçaya bölmek eski gövdeyi değiştirme alanını üç noktaya indirir; gövde ayna testi (§9, K16) "eski gövde + yalnız bu üç ekleme" ilkesini ölçer.
Gövdede hata yakalayıcı olmadığı için `erp_kvkk_temizle` bir ifadede düşerse çağıranın işlemi tümüyle geri alınır (kısmi silme kalmaz); bu K9'da davranış olarak sınanır.
Açık: `cari_yetkili` ve `cari_adres` satırları iş ilişkisi içindeki üçüncü kişi verisidir; `kullanici_id` bağı kopsa da satırlar kalır. Saklama kararı yok (OPS-748).

## 9. Kapılar ve testler (aynı PR)

### 9.1 Metin bekçileri (CI'da veritabanı gerekmez)

`src/__tests__/conformance/erp1b-cari-proje.test.ts` (emsal `erp1a-yetki-ayar.test.ts`): migration'daki HER yeni tablo için genel kural (beklenen 9 tablo listesiyle eşleşme); `tenant_id uuid not null` DEFAULT'suz; `unique (tenant_id, id)`; çocuklarda bileşik FK; `enable row level security`; `revoke all … from public, anon, authenticated` (INV-TABLO-ANON-YETKI-1 ile aynı satır); DELETE grant'i olmayan tablolar; `cari_finans`, `cari_banka`, `cari_teminat` için grant yokluğu; `tevkifat` kolonunun `cari` grant listelerinde bulunmaması; her fonksiyonda `set search_path = ''` ve `revoke`; **her FK için sütun listesiyle BAŞLAYAN destek indeksi** (§3 madde 9; tek sütunlu `cari.kullanici_id` FK'si için öncü sütun `kullanici_id` olan indeks, tekil `(tenant_id, kullanici_id)` yetmez; O4: altı yeni indeks artı `cari.kullanici_id` indeksi); politikalarda `(select public.…)` sarması; CHECK değer kümelerinin kaynak listelerle eşitliği (cari ve yer türleri, roller, kanal, ödeme, aşama, durum; prototipten bağımsız yazılmış değerler; `senaryo` için CHECK YOKTUR); `kod` grant dışı; `kod` CHECK biçimi (`^C-[0-9]{4,9}$`) ile TS `cariKod`'un aynası: TS `cariKod(1) = 'C-0001'` (OPS kararı sonrası) ve sayı 9 haneyi aşınca CHECK dışı kalma uyarısı; TS ayna: `CARI_AYAR0` (`cari.ts:156`) ile `erp_cari_finans_tohumu` sabitleri, `Cari` arayüzünün her alanının DB kolonuna eşlenmesi ya da açık dışlama listesinde olması (`vade`, `odeme`, `risk`, `blokaj`, `blokajNeden`, `fatura.muhasebeKodu`, `fatura.tevkifat` → `cari_finans`; `bankalar` → `cari_banka`; `teminatlar` → `cari_teminat`; `dosyalar` → ALT-308), `proje.durum` geçiş listesi (TS `lib/alan/proje.ts` yok; durum listesi test dosyasında yazılır, plan §2.9 ayna kalıbı; 4 × 4 çift döngüsüyle: yasak üç çift, izinli on üç).
**İki migration dosyasının başlık kolu (K7):** her ikisi `set lock_timeout = '5s'; set statement_timeout = '60s'; begin;` ile başlar ve `commit;` ile biter (emsal `erp1a-yetki-ayar.test.ts:560-561`); ikinci dosya adı `_kvkk_` içermez (§10 madde 1).
**Maskeli fonksiyon gövdesi metin kolu (Ö3a):** `denetim_izi_maskeli_yaz` gövdesinde `exception when` yoktur (yorum satırında da yazılmaz) ve `set search_path = ''` vardır; iki tetik bağımsız değişkeni (`maske:iban=ilk4_son4`, `maske:vergi_no=son4`) migration'da aynen bulunur (biçim yer değiştirirse kırmızı).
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
| K2b RPC kiracı süzgeci (O6, Ö6) | A kiracısının YETKİLİ kullanıcısı B'nin kimlikleriyle: `cari_finans_oku`, `cari_kimlik_oku`, `cari_risk_ozet_oku` 0 satır; `cari_finans_liste` yalnız A'nın satırları; `cari_finans_yaz`, `cari_banka_yaz/sil`, `cari_teminat_yaz/sil` P0002 (var olmayan kimlikle AYNI yanıt); `cari_blokaj_mi` NULL; `cari_banka_oku`/`cari_teminat_oku` B'nin cari kimliğiyle 0 satır; **başka carinin banka satırı kimliği kendi cari kimliğiyle verilirse P0002** (`where id and tenant_id and cari_id`). Argüman: `cari_finans_liste` `p_limit` NULL, 0, -1, 201 → 22023; dizi parametreleri NULL, boş, 201 elemanlı → 22023; zorunlu NULL → 22004 | Bir RPC gövdesinden `tenant_id = v_kiraci` süzgecini sök (her RPC için ayrı kopya); banka sil/güncelle `where`'inden `cari_id`'yi sök |
| K3 Panelsiz, oturumsuz ve rol matrisi (Ö6) | `user` rolü ve oturumsuz: 9 tabloda 0 satır; on iki RPC'nin hepsi 42501. **Rol × RPC matrisi** (oturumsuz, user, muhasebe, sales, moderator, warehouse, viewer, `onayla`'sız firma rolü, `onayla`'lı firma rolü, admin, super_admin × 12 RPC; beklenen matris §5'ten bağımsız yazılır): yetkisiz kombinasyonda HER ZAMAN 42501, yabancı ya da var olmayan kimlikle çağrılsa bile (var/yok farkı sızmaz); satışçıda `*_yaz` ve `*_sil` 42501; `cari_blokaj_mi` ve `cari_risk_ozet_oku` yalnız `cari.gor` taşıyanda çalışır | `user` kapısını sök (1a `erp_kiracim` kalıbı); **kapıyı `where` koşuluna taşı** (yetkisiz çağıran 42501 yerine 0 satır alır, test kırmızı vermeli); kapıyı kimlik aramasından sonraya al |
| K4 Finans gizleme | sales, moderator, warehouse, viewer, user: `cari_finans`, `cari_banka`, `cari_teminat` doğrudan okuma/yazma 42501 ve finans RPC'leri (`cari_finans_oku`, `cari_finans_liste`, `cari_kimlik_oku`, `cari_banka_oku`, `cari_teminat_oku`, `*_yaz`, `*_sil`) 42501; **istisna: `sales` `cari_blokaj_mi` ve `cari_risk_ozet_oku` çağırabilir ve yalnız bunlardan başka finans verisi alamaz**; muhasebe okur ama `*_yaz` ve `*_sil` 42501; admin ve super_admin okur ve yazar; yalnız `onayla` taşıyan firma rolü yazar (K-9); `tevkifat` yalnız `cari_finans`'ta (`cari` üzerinde kolon yok, grant yok); `cari` üzerinde `kod`, `kullanici_id` UPDATE/INSERT 42501 (kolon grant); permissive politika + grant verilse bile restrictive tutar (1a K7b emsali); `cari_blokaj_mi` yalnız boolean döner; **`cari_risk_ozet_oku` dönüş sütun kümesi `pg_proc.proargnames` ile tam `{p_cari_idler, cari_id, risk_limiti, kullanim_orani}` ve türleri `uuid[]`, `uuid`, `numeric(18,4)` (`numeric`), `integer`** | `cari_banka`'ya `authenticated` SELECT grant'i ekle; yazma kapısını `gor`'a indir; `tevkifat`'ı `cari` grant listesine ekle; **`cari_risk_ozet_oku` dönüşüne `blokaj` sütunu ekle (proargnames testi kırmızı vermeli)** |
| K5 Kod sayacı | 200 ardışık cari: `C-0001…C-0200` tekil ve boşluksuz; kiracılar ve türler bağımsız; savepoint geri alınınca sayaç geri döner; service_role `C-0500` verirse sonraki `C-0501`; **service_role 10 haneli kod verirse 23514 (22003 DEĞİL); service_role `C-999999999` verirse sonraki cari açılışı 23514 ve mesaj "kod sayaci 9 hane sinirini asti" (CHECK adı yok)**; kod değişimi reddedilir; `proje` ve `yer` de `P-0001`, `Y-0001` | Kod tetiğini sök; `greatest`'i düşür; biçim doğrulamasını sök (22003 görülmeli); sayaç sınırı kolunu sök (açılış CHECK adıyla düşmeli, test kırmızı) |
| K6 Ağaç | `yer` A→B→A reddi (23514), kendi kendinin atası reddi, 5 derinlik; `cari.ana_cari_id` aynı; yabancı `tenant_id` ile INSERT kilit alınmadan 42501. **İki bağlantılı kol** (betik dışında, TS testi iki ayrı istemci açar; bağlantı 2'nin kilitte beklediği sabit uyku yerine `pg_stat_activity.wait_event = 'advisory'` yoklamasıyla doğrulanır): bağlantı 1 `A.ust = B` yazıp açık bekler, bağlantı 2 `B.ust = A` yazmaya kalkar ve kilitte bekler; bağlantı 1 commit edince bağlantı 2 23514 alır | Döngü tetiğini sök; yalnız kilidi (`pg_advisory_xact_lock`) sök: iki işlem de geçer ve döngü doğar, test kırmızı vermeli; kiracı kapısını kilitten sonraya al |
| K7 Proje durumu | 4×4 çift (16): yalnız `kazanildi → acik/kaybedildi/iptal` reddedilir (23514, yasak 3); diğer 13 çift (kendinden kendine dört çift dahil; yani `kazanildi` iken başka kolon güncellemesi geçer) geçer, özellikle `kaybedildi → acik` ve `iptal → acik`; `asama` geri gidebilir; `tenant_id` değişimi reddedilir; test çiftleri döngüyle üretilir | Durum tetiğini sök (yasak çiftler geçmeli); tetiği "sonuç durumlarından hiçbir çıkış yok" yap (`kaybedildi → acik` reddedilmeli, test kırmızı) |
| K8 Finans RPC eşzamanlılığı (Ö5) | `p_beklenen` eski `updated_at` ise 40001 ve satır değişmez; güncel ise yazılır; **milisaniyeye kırpılmış belirteç** (RPC'nin döndürdüğü mikrosaniyeli `updated_at`'in ms'ye kırpılmışı, istemcinin göndereceği biçim) 40001 DEĞİL başarı verir; gerçekten değişmiş (>1 ms sonra) satır 40001; iki bağlantılı kol: ikisi aynı `p_beklenen` ile yazar, ikincisi 40001 alır | `date_trunc('milliseconds', …)` kırpmasını sök (kırpılmış belirteç 40001 vermeli, test kırmızı); `updated_at` karşılaştırmasını sök |
| K9 KVKK (gerçek gövde, asgari tablolar) | `anonymize_user_personal_data` dry-run: yazmaz (`cari.kullanici_id`, `kullanici_tercih`, `user_addresses` değişmez; `admin_audit_log` satırı oluşmaz), rapor sayıları doğru (`silinen.kullanici_tercih`, `bag_koparilan.cari_kullanici_id`; `anonimlestirilen` bloğunda yeni anahtar yok); gerçek çağrı: `cari.kullanici_id` NULL olur ve cari satırı KALIR, `kullanici_tercih` silinir, başka kullanıcılar ve cariler etkilenmez; çağıran yönetici değilse 'forbidden'; **hata atomikliği:** `kullanici_tercih` DELETE'ine test-only hata fırlatan tetik koyulur, çağrı savepoint içinde düşer, `user_addresses` kanarya satırı ve `cari.kullanici_id` yerinde kalır | `erp_kvkk_temizle(…, false)` çağrısını gövdeden çıkar; dry-run dalına yazım ekle |
| K10 ACL | Her yeni fonksiyon (21) ve tablo (9) için `has_function_privilege` / `has_table_privilege` matrisi (public, anon, authenticated, service_role); restrictive politika sayısı **3** (`cari_finans`, `cari_banka`, `cari_teminat`); on iki RPC'de `authenticated` EXECUTE true, diğer dokuz fonksiyonda false | `revoke`'u sök; `anon` EXECUTE'u geri ver |
| K11 CHECK ve kısıt reddi | `vergi_no` 9 hane, küme dışı rol/kanal/tür/ödeme/aşama/durum/para, kötü e-posta (yetkili) ve telefon, `ana_cari_id = id`, kısmi tekil birincil ihlalleri (en çok bir; hiç birincil olmayan cari ve adressiz cari GEÇERLİ); **`fatura_eposta = 'a@x.com;b@y.com'` KABUL, `'   '` ret (O5)**; `kod` biçim CHECK'i (`C-123` ret, `C-1234` kabul); `senaryo` herhangi bir metin kabul (CHECK yok); **RPC ret kolu: `cari_banka_yaz` ve `cari_teminat_yaz`, `cari_finans_yaz` her CHECK ve NOT NULL koşulunu CHECK'e düşmeden RPC içinde 22023/22004 ile reddeder (boş banka, boş sube, 35 karakterli IBAN, geçersiz para, negatif tutar: hata ayrıntısında satır değeri yok)** | İlgili CHECK'i sök; RPC önceden doğrulamasını sök (hata CHECK'ten gelmeli, test kırmızı) |
| K12 Denetim izi ve maske | 9 tabloda INSERT, UPDATE, DELETE `admin_audit_log` satırı üretir (`table_name`, `tenant_id` doğru; RPC yoluyla yazımda `actor = auth.uid()`); `updated_at`-yalnız UPDATE satır üretmez. **`cari_banka` (biçim `ilk4_son4`):** `before`/`after`'da tam IBAN HİÇBİR kolonda yok (JSON metni içinde tam değer aranır), 26 haneli IBAN ilk 4 + 18 yıldız + son 4; IBAN değişimi aynı maskeyi verse bile satır düşer ve `after.iban_degisti = true`. **`cari` (biçim `son4`):** 11 haneli TCKN → 7 yıldız + son 4 ve **TCKN'nin ilk 7 hanesi hiçbir kolda, hiçbir satırda yok** (before, after, comment); 10 haneli VKN → 6 yıldız + son 4; **yalnız ilk 7 hanesi değişen UPDATE satır üretir ve `after.vergi_no_degisti = true`**. **NULL kolu (Ö2):** `vergi_no` (ve `iban`) NULL ile INSERT, UPDATE, DELETE: satır oluşur, `after->>'unvan'` dolu, `after->'vergi_no'` JSON `null` (SQL NULL değil; tüm `before`/`after` NULL olmaz). Boş kolon. **Argüman kolu:** yanlış biçim adı, biçimsiz `maske:<kolon>`, olmayan kolon → 22023 (test tablosunda yanlış argümanlı geçici tetik). **Fail-closed davranış kolu (Ö3b):** `admin_audit_log` INSERT'ini düşüren test-only tetikle `cari_banka` INSERT'i düşer ve satır kalmaz. `denetim_izi_yaz` paritesi: aynı başlıkla `comment` ekleri aynı biçim | Bir tabloda tetiği sök; `cari_banka` tetiğini `denetim_izi_yaz()`'a çevir (tam IBAN görünmeli, test kırmızı); `cari` tetiğini `denetim_izi_yaz()`'a çevir; **iki biçimi yer değiştir (`iban=son4`, `vergi_no=ilk4_son4`: ilk 4 TCKN görünür, test kırmızı)**; UPDATE farkını maskeli değerler üzerinden hesapla (eşit maskeli değişim satırı düşmeli, test kırmızı); **`coalesce(…, 'null'::jsonb)`'i sök (NULL kolonda satır boş kalmalı, test kırmızı)**; **fonksiyona `exception when others then null` ekle (fail-closed kolu ve metin kolu kırmızı)** |
| K13 İdempotency | Migration ikinci kez uygulanır, hatasız; politika, kısıt, ACL özeti değişmez | — (1a `durumOzeti` kalıbı) |
| K14 Başarım | Bir kiracıda 10 bin `cari` satırı; `authenticated` claim'iyle `select count(*)`: politikadaki `erp_yetki_k`/`erp_kiracim` çağrı sayısı sabit (satır sayısından bağımsız; araç: `track_functions = 'all'` ve işlem içi `pg_stat_get_xact_function_calls`, kurulum uygulayıcıda doğrulanır; yedek: `EXPLAIN (ANALYZE)` planında InitPlan düğümü) | Politikada `(select …)` sarmasını kaldır: çağrı sayısı satır sayısına yaklaşmalı |
| K15 Finans tohumu | Ayar yokken 30 gün / havale; `firma_ayar.cari` `vade=45, odeme=cek` iken 45 / cek; bozuk ayar (`vade='abc'`) sabit değere düşer, cari açılışı hata vermez; **ikinci kiracı kolu: A kiracısının `firma_ayar.cari` değeri B kiracısının yeni carisinin tohumunu etkilemez (B kendi ayarını ya da sabit değerleri alır)** | Tetiği sök; tohumdaki `tenant_id` süzgecini sök (B, A'nın değerini almalı, test kırmızı) |
| K16 Gövde ayna (metin) | Yeni `anonymize_user_personal_data` gövdesi = `20260816120000…:82` gövdesi + yalnız §8.2'deki üç ekleme noktası (satır farkı sınanır); `create or replace` başlığı byte-aynı; karşılaştırma ve md5 **LF'ye normalize edilmiş metin üzerinde** yapılır (çalışma kopyası CRLF olabilir, K-3; LF md5 canlı değerle `e78aa5b47c1e2b1a57ce44fd2bfe8413` eşleşir). **KVKK bekçisinin dört kuralı yeni gövde için de sınanır** (`legal-promise-backing.test.ts:277,291,299,309`: saklama kesimi, varsayılan kuru çalışma, gövdede yetki kapısı, kısmi ret sessiz kalmıyor): ya o testin bulucusu "gövdeyi SON tanımlayan migration"ı seçer ya da bu kol dört kuralı yeni dosya gövdesi üzerinde yineler | Bir ekstra satır sil; başlıkta `p_dry_run boolean default true`'yu `default false` yap |

Sabotaj mekanizması 1a ile aynı: migration metni ayrı geçici veritabanlarında bozulur (`boz(metin, hedef, yerine, adet)`: hedef tam beklenen kez geçmiyorsa test düşer), betik ya `IHLAL` verir ya da `do $guard$` nöbetçisi uygulamayı atomik olarak düşürür. Kapının kırmızı verdiği bilerek bozuk girdiyle görülür, geri alınır (hafıza notu: sessiz kapı kanıt değildir).

### 9.3 Mevcut kapılara eklenecek satırlar

`siparis-tetik-pg.yml`'e beşinci adım ve `paths` listesine yeni test ve betik (`siparis-tetik-pg.yml:47-48, 61-62` kalıbı); `siparis-tetik-pg-is-akisi.test.ts` (1a PR'ında değişen dosya: 28 satır) yeni adımı sayar. `scripts/db/checks/*.sql` yeni betiği INV-ARAC-1 envanterine girmez (yalnız `.cjs .mjs .js .py .ps1 .sh .ts`). Canlı kapı `denetim-izi-tetik-kapisi.mjs` KAPSAM'ı (`lib/denetim-izi-hukum.mjs:34`) şimdi 11 tablodur; katalog tabloları da orada değil. **Seçim (Ö3):** bu PR'ın kapısı 1b testindeki metin kolu ve K12 davranış kolu (§8.1 madde 5); 9 ERP tablosunu `KAPSAM`'a eklemek ayrı iş olarak önerilir (canlı veritabanına bakar, tetik DROP edilirse yakalar; iki yeni tetik adı da `^denetim_izi` ile başladığı için kapının tanıdığı sınıftadır).

## 10. Sıra, tip dosyası, şema tabanı, geri alma

1. **PR sırası:** 1b ayrı PR (iki migration dosyası, tek Recep sözü, kural 13). Önkoşul olan 1a canlıda doğrulandı (§1.1). Damga: 14 hane, `20261214114500`'den (master'ın en yenisi) büyük, yazım günü verilir. Dosyalar: `<damga>_erp1b_cari_proje_yer.sql` (tablolar, tetikler, RPC'ler, `erp_kvkk_temizle`) ve `<damga+n>_erp1b_anonimlestirme_govde.sql` (`anonymize_user_personal_data` gövdesi). **İkinci dosya adı `_kvkk_` İÇERMEZ (K-2):** `kvkk-request-ledger.test.ts:38-41` glob'u `/supabase/migrations/*_kvkk_*.sql` toplar ve `:115` `Object.values(MIGRATIONS)[0]` ile ilk eşleşmeyi `request_type` CHECK'iyle karşılaştırır; ikinci dosya `_kvkk_` taşırsa o test yanlış dosyayı okuyabilir. KVKK dosyası ayrı: mevcut canlı bir DEFINER fonksiyonun gövdesini değiştirir, ayrı incelenir ve ayrı geri alınır. **İkisinde de `set lock_timeout = '5s'; set statement_timeout = '60s'` bulunur (K-4, §3 madde 1).**
2. **Tip dosyası:** yeni tablolar ve RPC imzaları `src/types/database.types.ts`'i değiştirir (`apps/site` bunu `@db/database.types` ile okur: `apps/site/tsconfig.json:33-35` → `src/types/*`). Sıra: PR açıklamasında "tip takibi: URUN", URUN'a merge'ten ÖNCE haber; merge; `supabase-migrate.yml` yeşil; URUN `pnpm supabase:gen` PR'ı. Yoksa INV-TIP-DRIFT-1 bütün şeritlerde kırmızıya döner (migration-safety-standard :123-135).
3. **Şema tabanı:** aynı gün `sema-tabani-uret.yml` (INV-TABAN-TAZE-1). Son taban `2026-12-09`; 1a'dan sonra yenilenip yenilenmediği bu planda ölçülmedi (taban dizininde 2026-12-09 en yeni dosya) ve ERP-1b PG testi tabanı kurulum için kullanır.
4. **Geri alma:** `scripts/db/geri-alma/<damga>_erp1b_cari_proje_yer.geri-al.sql` ve `…_erp1b_anonimlestirme_govde.geri-al.sql`, K19 emsali: elle, tek işlem, `lock_timeout`; ön-guard: ERP-2a nesneleri (ör. `satis_proje_tarafi`, `venthub_quotes` üzerinde `proje` ya da `cari` FK'si) varsa işlemi düşürür; ikinci dosya `anonymize_user_personal_data` gövdesini `e78aa5b47c1e2b1a57ce44fd2bfe8413` md5'li önceki gövdeye geri döndürür ve md5 doğrular; **md5 hesabı `\r\n` → `\n` normalize edilmiş metin üzerinde yapılır (K-3)**. Önce KVKK geri alınır, sonra tablolar `drop table … cascade` YERİNE tek tek ters sırayla düşürülür (CASCADE yok, 1a :89). Veri girildiyse drop veri kaybıdır: döküm alınır.
5. **Yeni-site-standard satırları (PR'da):** (i) istemciye gizlenecek kolon ya da satır grubu ayrı tablo + restrictive politika + DEFINER RPC (finans); (ii) kimlik niteliğindeki alan (IBAN, TCKN) denetim izine yalnız maskeli yazılır; ayrı tetik fonksiyonuyla ve biçimi açıkça yazan argümanla; (iii) finans RPC'lerinde işlem sırası kiracı → kapı → argüman → veri (§7).
6. **Aynı PR'ın kod kapsamı (KAPSAM satırı, OPS kararı `C-0001`):** `apps/site/lib/alan/cari.ts` `cariKod` (:170) `'C-' + String(sira).padStart(4, '0')` biçimine ve :169 yorumu; `apps/site/lib/alan/cari.test.ts:60-63` beklenen değerler (`C-0001`, `C-0042`, `C-9999`, `C-10000`); `apps/site/lib/alan/__eslik__/cari.json:5` `cariKod` vakaları (eşlik dosyasının üretim yolu ölçülmedi: üretici varsa onunla, yoksa elle). Başka dosya değişmez.
7. **Aynı PR'ın cetvel kapsamı (KAPSAM satırı, OPS 15 Aralık, kesin):** `docs/standards/rls-yetki-karari-standard.md` sonuna **§10 "RPC hata kodları"** tablosu eklenir. Her satırda kod, hangi RPC'de ya da tetikte çıktığı ve anlamı yazar:

   | Kod | Hangi RPC / tetik | Anlam |
   |---|---|---|
   | 42501 | Bütün finans RPC'leri (`cari_finans_*`, `cari_kimlik_oku`, `cari_banka_*`, `cari_teminat_*`), `cari_blokaj_mi`, `cari_risk_ozet_oku`; kod ve ağaç tetiklerinde yabancı kiracı | Kiracı çözülemedi ya da kapı kapalı; kimlik aramasından ve argümandan önce verilir; var/yok bilgisi sızdırmaz |
   | 22023 | Bütün RPC'ler; `denetim_izi_maskeli_yaz` | Geçersiz argüman (dizi NULL/boş/200'den büyük, `p_limit` aralık dışı, değer kümesi dışı, bilinmeyen maske biçimi) |
   | 22004 | `erp_sayac_al`; zorunlu argümanı olan RPC'ler | Zorunlu argüman NULL |
   | P0002 | `cari_finans_yaz`, `cari_banka_yaz/sil`, `cari_teminat_yaz/sil` | Yetkili çağıran; kayıt kiracıda yok ya da yabancı (ikisi aynı yanıt) |
   | 40001 | `cari_finans_yaz`, `cari_banka_yaz`, `cari_teminat_yaz`: `p_beklenen` uyuşmazlığı. **Çakışma:** `maliyet_yenile` (`denetim-izi-standard.md:237`) aynı kodu başka anlamda verir (yazılan satır sayısı beklenenden azsa tüm parti geri alınır) | İki RPC ailesinde de "eşzamanlı değişiklik, yeniden oku ve dene"; ama neyin değiştiği RPC'ye göre yorumlanır |
   | 23505 | `cari_banka_yaz` (birincil yarışı); doğrudan yazımda `cari_yetkili`, `cari_adres` birincil, `unique` ihlalleri | Kısmi tekil indeks; istemci yeniden okuyup dener |
   | 23514 | Ağaç döngüsü (`cari`, `yer`), `proje.durum` `kazanildi` çıkışı, kod biçimi ve sayaç sınırı, kiracı dışı kullanıcı, CHECK ihlalleri | Değer ya da geçiş kuralı ihlali |

   Cetvelin sahibi `docs/roller/cetvel-sahipligi.md:35`'e göre ALTYAPI'dır (teyitli); PR açıklamasında cetvel sahibine haber verilir.
8. **Aynı PR'ın test kapsamı (KVKK bekçisi, K4):** `legal-promise-backing.test.ts:251-254` bulucusu gövdeyi eski migration'dan okuyor; yeni gövde ikinci dosyada olduğundan bulucu "gövdeyi SON tanımlayan migration"ı seçer ya da K16 aynı dört kuralı yeni gövde için sınar (uygulayıcı seçer; ikisi de bu PR'da). Başlık byte-aynı kalır (§8.2).
9. **Kapsam dışı, ayrı kart gerekir (kural 14: ilgisiz iş ayrı kayıt, numarası raporda):** finans alanlarının servis ve ekran tarafı (`Cari` bileşik nesnesi, satışçıda finans alanlarını gizleme, satışçıya blokaj ve risk özeti gösterme: §5 K-6 sözleşmesi); müşteri projesinin yeni `proje` yerine `user_projects`'te kalması nedeniyle ALT-282 kapsamı (yalnız atıf); ALT-308 (`cari_dosya`); ALT-309 (tablo düzeyi TRUNCATE yetki hijyeni); 9 ERP tablosunun denetim kapısı `KAPSAM`'ına eklenmesi.

## 11. ERP-2a bağı

Bilinenler (OPS 15 Aralık, `quote-standard.md` §2):
- `cari`'de `unique (tenant_id, id)` VAR (§4.1): `satis_proje_tarafi.cari_id` bileşik FK `(tenant_id, cari_id)` → `cari(tenant_id, id)` kurulabilir. Taraf tablosu 2a'da kurulur (OPS kararı), 1b'de `proje_taraf` yok.
- `proje`'de `unique (tenant_id, id)` VAR (§4.8) ve `proje` yalnız ofis projesidir: `venthub_quotes.sales_project_id` (bugün FK'siz, §1.2) doğrudan `(tenant_id, sales_project_id)` → `proje(tenant_id, id)` bileşik FK ile bağlanabilir (v1'deki kaynak ayrımı ve `unique(tenant_id, id, kaynak)` gereksizdir ve yoktur).
- `venthub_quotes.source_project_id` hâlâ `user_projects(id)`'ye FK (§1.2); müşteri projesi tekliflerinin akıbeti ALT-282 ve 2a'nın işidir. 1b bunu değiştirmez.
- `venthub_quote_items` üzerinde `unique (tenant_id, id)` ve teklif satırı → sipariş satırı bağı (`source_quote_item_id`, canlıda yok) 2a'nın işidir; 1b dokunmaz.

2a'nın cari için başka beklentileri (kaynaklı olanlar ve çıkarımlar):
1. **Muhatap hesapsız olabilir** (quote-standard §2.5: kimlik şart, hesap şart değil): hesapsız muhatap `cari`'dir; `cari.kullanici_id` boş kalır, sonra bir eşleşmeyle dolar. Dikkat (K-7): `quote-standard.md:120` e-posta eşleşmesini `venthub_quotes.contact_email` → hesap (`user_id`) bağı için tanımlar, cari için değil; `cari`'de üst düzey e-posta kolonu yoktur (e-postalar `cari_yetkili.eposta` ve `fatura_eposta`'dadır). 2a, `cari.kullanici_id` bağlamasının anahtarını (hangi e-posta, hangi kural) seçmelidir. Bağlama 1b'de hiçbir panel rolüne grant edilmedi (§4.1); 2a bir DEFINER RPC (`cari_kullanici_bagla`) ya da hesap açılışı tetiği ile yazacaktır. Alan 1b'de hazırdır.
2. **Risk ve blokaj kontrolü:** teklif gönderme yolu `cari_finans`'ı DEFINER fonksiyondan doğrudan okur (sahip postgres, RLS'siz, FORCE yok) ve istemciye yalnız karar döner; `RiskSonucu`'nun geri kalanı (bakiye, sipariş, teklif, evrak kalemleri) ve diğer finans alanları satışçıya gitmez (§5). Satışçıya açık olan yalnız şudur: `cari_blokaj_mi` (blokaj bayrağı) ve `cari_risk_ozet_oku` (risk limiti ve kullanım oranı; kapı `cari.gor`, OPS kararı). `kullanim_orani`'nı ERP-3 doldurur (şimdilik NULL).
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
| 8 (kısmen) | `senaryo` değer kümesi | Serbest metin kalır; değer kümesini MUHASEBE verecek (bekleyen girdi: §13.2). `cari_adres` birincil kuralı: en çok bir (aşağıda) |
| 10 | Müşteri projesi nerede | `user_projects`'te kalır |
| 11 | Çakışma hata kodu 40001 | Hata sözlüğüne girer; sözlüğün yeri `rls-yetki-karari-standard.md` §10 "RPC hata kodları" (§10 madde 7) |
| 13 | Satışçıya risk özeti | `cari_risk_ozet_oku`; cariyi görebilen herkes (kapı `cari.gor`) limit ve kullanım oranını görür; öbür finans alanları kapalı |
| 14 | Birincil adres | En çok bir (kısmi tekil indeks); adres girilmemiş cari geçerli |
| 15 | RPC işlem sırası | Kiracı → kapı → argüman → veri; yetkisiz 42501; yetkili + yabancı kimlik okumada 0 satır, yazmada P0002 |
| O2 | `proje.durum` geri dönüşü | Yalnız `kazanildi`'dan çıkış yasak |
| K-1 | TCKN denetim izinde | Maskeli: yalnız son 4 (IBAN: ilk 4 + son 4) |
| E2 | `proje_kalem` | 2a'ya |
| Ö4 | `cari.kullanici_id` indeksleri | `unique (tenant_id, kullanici_id)` + ayrı `(kullanici_id)` indeksi |

### 13.2 Kalan açık

| # | Konu | Önerim | Etkisi |
|---|---|---|---|
| 8 | **Bekleyen girdi (karar verilmiş):** `senaryo` (e-fatura) değer kümesi MUHASEBE'den gelecek | Gelince ayrı migration ile CHECK; o migration mevcut satırları ölçer (bu işte `senaryo` serbest metin) | 1b'yi bloklamaz |
| 9 | Denetim satırlarına, `cari_yetkili`/`cari_adres` üçüncü kişi verisine ve cari kayıtlarına saklama ve imha süresi (OPS-748, Mevzuat): **karar bekliyor** | Karar çıkana kadar planın davranışı: silmeme, TCKN ve IBAN maskeli, `bag_koparilan` | KVKK kapsamı (§8.2) ve `admin_audit_log` saklaması |
| 12 | Finans alanlarının servis ve ekran tarafı (`Cari` bileşik nesnesi, satışçıda gizleme, satışçıya blokaj ve risk özeti gösterimi) için kart | Ayrı kart (ADMIN/URUN); 1b yalnız DB sözleşmesini verir | Kart açılmazsa satışçı yolunda tohum değerler görünmez ama yazılamaz davranışı ekrana yansımaz |

## 14. Ölçemediklerim

- ERP-1a fonksiyon gövdelerinin canlı ile repo karşılaştırması bu pencerede yapılmadı: sonuç (7/7 md5 eşit) altyapi-curutucu'nun ölçümüdür (§1.1). Doğru uygulanma defteri bu pencerede SELECT ile ölçüldü (`public._migration_ledger`).
- `erp_yetki_k` davranışının canlıda bir kullanıcı jetonuyla ölçümü: yapılmadı (yalnız SELECT, jeton yok); §5'teki "kimler" sütunu 1a tohum satırlarından türetildi (`cari.gor` kimlerde: çürütücünün canlı ölçümü), davranış K3 ve K4'te ölçülür.
- Gölge veritabanı (Supabase imajı, bellek) ve CI `postgres:16` koşumu: bu oturumda hiçbir test koşulmadı (bellek, `pnpm install` yasak, worktree'de `node_modules` yok); BEFORE tetiğin RLS `WITH CHECK`'ten önce çalıştığı, `pg_stat_get_xact_function_calls` ile sayımın çalıştığı, iki bağlantılı advisory kilit kollarının `pg_stat_activity.wait_event` yoklamasıyla CI'da güvenilir zamanlanabildiği ve `jsonb_set` NULL davranışının (çürütücü canlıda ölçtü) postgres:16'da aynı olduğu varsayımları K5, K6, K8, K12 ve K14'te doğrulanır.
- K9'daki asgari kopya tabloların gerçek şemayla kolon uyumu (gövdenin dokunduğu kolonlar tek tek karşılaştırılmadı).
- TCKN maskesinin bıraktığı aday sayısı (§8.1 kabul kaydı b): çürütücünün analitik tahmini (son 4: yaklaşık 1,8 × 10^5; eski 4+4: yaklaşık 20) ölçülmedi, bu pencerede de yeniden hesaplanmadı.
- INV-TABAN-TAZE-1'in mevcut durumu (taban 2026-12-09, migration'lar 2026-12-14 damgalı): kapı koşturulmadı. Çürütme raporu `taban-tazeligi-dunya.test.ts:121` master push kolunun bugün kırmızı olabileceğini söylüyor; ölçülmedi.
- `src/types/database.types.ts` içeriği ve URUN'un `supabase:gen` programı: okunmadı.
- `proje.js`, `cari.js`, `moduller.js`, `kayit.js` Design-Arsiv'deki (depo dışı, 2026-11-15) kopyadan okundu; o tarihten sonra prototipin değişip değişmediği bilinmiyor; çürütücü `cari-mantik.js:118`'i de ölçemedi.
- `__eslik__/cari.json` eşlik dosyasının üretim yolu (üretici betik var mı) ölçülmedi.
- `rls-politika-sarma`, `alt142-perf-advisor` ve `INV-TABLO-ANON-YETKI-1` kapılarının yeni tablolarla sonucu: koşturulmadı (INV-TABLO-ANON-YETKI-1 henüz kendi dalında, `altyapi/alt309-tablo-anon-kapisi`).
- Hata kodu sözlüğü: ayrı bir dosya bulunamadı (arandı); `rls-yetki-karari-standard.md`'nin sahipliği `docs/roller/cetvel-sahipligi.md:35` (ALTYAPI, teyitli) okundu, başka bir sözlük dosyasının başka bir yerde olmadığı kanıtlanmadı, yalnız bulunamadı.
- `git fetch` (DNS) bu pencerede yapılmadı, taban yerel `origin/master`.

## 15. Geri alma (özet)

Yalnız yeni nesne yaratılır; tek istisna `anonymize_user_personal_data` gövdesidir (md5 ile geri alınır, LF normalize, §10). Mevcut `user_projects`, `project_items`, `user_profiles`, `tenants`, `katalog_*` tablolarına dokunulmaz. Geri alma sırası: önce ERP-2a nesneleri (varsa), sonra KVKK dosyası, sonra tablolar (ters bağımlılık sırası), sonra fonksiyonlar. Veri girildikten sonra drop veri kaybıdır; geri alma yalnız tablolar boşken ya da dökümle yapılır.

## 16. Uygulama sapmaları (ALT-307, 15 Aralık 2026; yukarıdaki plan metni DEĞİŞMEDİ)

Planın uygulanması sırasında ölçülen ve plandan ayrılan noktalar. Kural davranışı değişmedi; her madde ölçümle bağlıdır.

1. **`erp_kullanici_kiraci_kapisi`: `cari.kullanici_id` denetimi iç içe `if`.** Plan §7 satırı gövde ayrıntısını yazmıyordu; ilk uygulama taslağı tek koşullu biçimi kullandı (`tg_table_name = 'cari' and new.kullanici_id is not null ...`). PL/pgSQL
   bir ifadede kısa devre GARANTİ ETMEZ: `proje` satırında `new.kullanici_id` alanı olmadığından `record "new" has no field "kullanici_id"` hatası doğardı. Gölge betiği (proje kolları) yakaladı;
   gövde `if tg_table_name = 'cari' then if new.kullanici_id is not null and not exists (...) then raise ... end if; end if;` biçiminde yazıldı. Davranış planla aynı.
2. **KVKK gövdesi: "üç ekleme noktası" yerine dört ek blok.** `declare` satırı (`v_erp jsonb`) ayrı bir ekleme oldu; sayım, rapor ve gerçek temizlik planlandığı gibi. Eski gövdenin hiçbir satırı değişmedi ya da silinmedi;
   metin bekçisi (`erp1b-cari-proje.test.ts`, K16 aynası) eski gövde ve sekiz izinli satırın dışında bir farkı reddeder (md5 `e78aa5b47c1e2b1a57ce44fd2bfe8413` eski `prosrc`).
   `legal-promise-backing.test.ts` KVKK bulucusu "ilk tanımı" değil "gövdeyi SON tanımlayan migration"ı sınar (aksi hâlde canlıda çalışmayan eski gövdeyi denetlerdi).
3. **`__eslik__/cari.json` elle düzenlendi.** Plan §10 madde 6: "üretici varsa onunla, yoksa elle". Üretici (`__eslik__/uret.mjs`) VAR ama prototip klasörü depo dışıdır ve bu çalışma ortamında yoktur; `cariKod` vakaları elle `C-0001` biçimine çevrildi.
   Prototip `kayit.js` kod üretimi `C-0001` biçimini verdiği için üreticinin yeniden koşusunun aynı değerleri üretmesi beklenir; ÖLÇÜLMEDİ (prototip erişilemedi).
4. **Gerçek-Postgres testinde geçici veritabanı bırakma.** `erp1b-cari-proje-pg.test.ts` her testten sonra o testin açtığı geçici veritabanlarını (ana ve şablon hariç) bırakır: ilk koşuda her sabotaj klonunun bağlantısı testin sonuna kadar açık kalıp
   `max_connections = 40` yerel sınırına çarptı (`too many clients already`, 17 test düştü); düzeltme sonrası 58/58.
5. **Yerel ölçüm ortamı: PostgreSQL 17.4.** CI hattı `postgres:16`'dır (`siparis-tetik-pg.yml`). Gölge betiği ve gerçek-Postgres testi yerelde bu iş için açılan geçici yerel bir PostgreSQL 17.4 kümesinde koşuldu (Docker ve depo gölge aracı kullanılmadı); sürüm farkından
   etkilenen bir davranış gözlenmedi ama `postgres:16` koşusu CI'dadır, yerelde ÖLÇÜLMEDİ.
6. **Gölge betiği 395 kol.** Betik kol sayısı planda sabit yazılmamıştı; `erp1b-cari-proje-pg.test.ts` "tanımlı her sıra bir sonuç üretti ve OZET sayıyı doğruladı" kapısıyla sayıyı betikten okur (ilk yazımda 386 kol; denetim düzeltmeleriyle 395 OK / 0 IHLAL; ölçü: 15 Aralık, yerel PostgreSQL 17.4).
7. **IBAN uzunluğu 15..34 (denetim bulgusu 2).** İlk yazım yalnız üst sınırı (34) koymuştu. Kısa değer denetim izindeki maskeyi anlamsız kılar: 9..14 karakterlik bir değerde "ilk 4 + son 4" değerin neredeyse tamamını açar, 8 karakter ve altı ise
   tamamen yıldız olur (izlenecek bir şey kalmaz). `cari_banka_iban_ck` ve `cari_banka_yaz` doğrulaması (22023) ISO 13616 aralığına (15..34) çekildi; gölge betiğinde sınır kolları (14 ret, 15 kabul, 15 boşluk btrim kolu, 34 kabul, 35 ret) ve RPC
   kolları var. Eski testlerdeki 3 karakterlik yer tutucu IBAN'lar (RPC kolunda yanlış sebepten geçmesin diye) geçerli uzunluğa çıkarıldı. Servis katmanı (TS) aynı aralığı ön doğrulamada kullanmalıdır.
8. **`erp_kullanici_kiraci_kapisi` yalnız eklemede ve DEĞİŞEN alanlarda denetler (denetim bulgusu 4).** KVKK temizliği (`erp_kvkk_temizle`: `update cari set kullanici_id = null`) tetiği tetikler; tetik değişmeyen `sorumlu_id`'yi de yeniden denetliyordu.
   Sorumlunun profili sonradan başka kiracıya taşınmışsa 23514 doğar ve `anonymize_user_personal_data` bütünüyle geri alınırdı (hata yakalayıcı yok). Düzeltme: INSERT'te her iki alan, UPDATE'te `sorumlu_id` / `kullanici_id` değişince
   ya da `tenant_id` değişince denetlenir (bayraklar `v_sorumlu_bak`, `v_kullanici_bak`; OLD yalnız UPDATE'te okunur). Ölçü (before-proof): düzeltmeden ÖNCE gölge betiği 2015 (anonymize hata 23514, bağ 0), 2016 ve 2017'de KIRMIZIydı,
   düzeltmeden sonra yeşil; yabancı kullanıcıya gerçek değişim (2018, 2019) ve `tenant_id` değişimi (2020) hâlâ 23514 verir; üç sabotaj (her güncellemede denetim, kullanıcı için tenant bacağı yok) kırmızı.
9. **Çok satırlı içe aktarımda 40P01 olabilir (denetim bulgusu 3; okumayla belirlendi, ÖLÇÜLMEDİ).** Ağaç tablolarında advisory kilidi ile kod sayacının satır kilidi (`erp_sayac`) birden çok satırlı bir içe aktarımda iki oturum arasında
   farklı sırayla alınabilir; Postgres kurbanı `40P01 deadlock_detected` ile geri alır, VERİ BOZULMAZ. İçe aktarım yazan servis `40P01`'i sınırlı sayıda yeniden denemelidir (artan bekleme, deneme sayısı üst sınırlı).
10. **Doğrudan cari yazımında CHECK ihlali `vergi_no`'yu sunucu günlüğüne yazabilir (denetim bulgusu 5).** PG, CHECK ihlalinde "Failing row contains (...)" DETAIL satırını sunucu günlüğüne yazar ve satır `vergi_no` içerir (denetim izi maskeli,
    sunucu günlüğü değil; §8.1 kabul kaydının uygulama yükümlülüğü). Servis katmanı `vergi_no`'yu (10 ya da 11 hane) ve `iban`'ı (15..34) YAZMADAN ön doğrulamalıdır; CHECK yalnız son savunma hattıdır, ham değer ona hiç ulaşmamalıdır.
11. **Gölge betiğinde kişisel alanlara dize literal'i yazılmaz (depo döküm kapısı).** `INV-DEPO-DOKUM-1` kuralı R2 (`.sql` veri ifadesinde `vergi_no`, `tckn`, `iban`, `customer_name` dolu dize literal'i) izin yolu olmayan bir kapıdır ve itme
    öncesi kancada koşar. Değerler `pg_temp.s_sayi`, `s_iban`, `s_iban_kisa`, `s_ad` yardımcılarıyla üretilir (`INSERT ... SELECT`, kişisel kolon öğesinde dize literal'i yok); beklenen maske dizeleri SELECT tarafında kalır.
