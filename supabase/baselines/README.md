# supabase/baselines

Bu klasör, production `public` şemasının **zaman damgalı tam anlık görüntülerini** (snapshot) tutar.
Bunlar **çalıştırılabilir migration DEĞİLDİR** — felaket-kurtarma referansı ve drift görünürlüğü içindir.

## Neden var?

5 tablo (`organizations`, `price_lists`, `product_prices`, `user_projects`, `project_items`)
Supabase panelinden **elle** kuruldu; hiçbir migration'da `CREATE TABLE`'ları yoktu. Ayrıca
`migrations/` zinciri ile canlı şema arasında drift birikmişti (ör. `price_list_id_snapshot`
migration'da `text`, canlıda `uuid`). Bu snapshot'lar **gerçeğin tek kaydını** git'e sokar.

## ⭐HANGİ DOSYA NEDİR — BU BÖLÜM BİR HATADAN DOĞDU (REC-336, 2026-09-15)

⛔**BU KLASÖRDEKİ HER `*_public_schema.sql` AYNI ŞEY DEĞİLDİR ve adları bunu SÖYLEMİYOR.**

2026-09-14'te bu klasörden **en yeni** dosyayı alıp "şema tabanı" saydım, gölgeye oynattım ve
*"elimizde anahtar/indeks/politika içermeyen bir taban var"* diye rapor ettim. **Yanlıştı** —
dosya bozuk değildi, **BAŞKA KAPSAMDAYDI** ve bunu kendi beşinci satırında yazıyordu:
`-- NOT: pg_dump degildir — PK/FK/index/trigger/RLS politikalari DAHIL DEGIL`.

⭐**DERS: "EN YENİ DOSYA" BİR SEÇİM KURALI DEĞİLDİR; artefaktın kapsamını KENDİ BAŞLIĞI
söyler.** Bu bölüm, o seçim kuralını klasörün kendisine yazmak için var — bilgi bir test
yorumunda duruyorsa kapıya bağlı değildir ve bir sonraki okuyucu onu görmez.

**Girdi olarak kullanmadan önce dosyanın ilk satırlarını OKU.** Aşağıdaki tablo hangisinin ne
olduğunu söyler; tablo ile dosya çelişirse **dosyanın kendi başlığı kazanır.**

## Nasıl üretilir?

### Yol A — CI iş akışı (ÖNERİLEN, 2026-09-15'ten beri)

```
.github/workflows/sema-tabani-uret.yml   →   elle tetiklenir (workflow_dispatch)
```

Salt-okuma `supabase db dump --schema-only`. Sır (`SUPABASE_DB_URL`) yalnız CI'da yaşar,
yerel makineye inmez ve log'a **basılmaz** (varlığı `${#DB_URL}` ile uzunlukla ölçülür).
Çıktıyı **artefakt** olarak bırakır; depoya **doğrudan commit etmez** — insan PR açar.
İçinde **boş dökümü reddeden beş eşik** var (tablo ≥ 50, PK ≥ 40, indeks ≥ 100, FK ≥ 80,
politika ≥ 100); niçin: 2026-08-13 dökümü tam böyle geçmişti ve aylarca taban sanıldı.

### Yol B — yerel `pg_dump` (tarihsel, artık tercih edilmiyor)

```bash
# .env içindeki DATABASE_URL (pooler) kullanılır; Docker GEREKMEZ
export DATABASE_URL=$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2- | tr -d '"'\''')
pg_dump "$DATABASE_URL" --schema-only --schema=public --no-owner \
  -f supabase/baselines/$(date +%Y-%m-%d)_public_schema.sql
```

⚠Yol B prod bağlantı dizesini **yerel makineye** indirir. Yol A bunu gerektirmiyor; yeni
döküm almanın **varsayılanı Yol A'dır.**

## migrations/ ile ilişki

- **baselines/** = "production ŞU AN tam olarak böyle görünüyor" (anlık görüntü).
- **migrations/** = ileriye dönük, idempotent, çalıştırılabilir değişiklik adımları (R0→B2 planı).

İkisi çelişirse **baseline (canlı gerçek) kazanır**; migration onu yakalayacak şekilde düzeltilir.

### ⛔"replay edilmez" İFADESİ KALDIRILDI — ÖLÇÜMLE YANLIŞ ÇIKTI (2026-09-15)

Bu bölüm önceden *"snapshot, replay edilmez"* diyordu. **Ölçüldü ve öyle değil:** boş bir
PostgreSQL 17.4 kümesine önce `00_golge_onsoz.sql`, sonra `2026-09-15_public_schema.sql`
uygulandı → **0 hata**, ve sonuç canlıyla **sekiz ölçütte birebir** parite verdi.

Yani tam döküm **replay EDİLİR**. Doğru cümle şudur: *baseline bir migration DEĞİLDİR
(defterde yer almaz, `supabase-migrate.yml` onu okumaz), ama sıfırdan kurulumun ilk adımı
olarak KOŞTURULABİLİR.* Eski ifade bir varsayımdı ve "felaket kurtarma yapılamaz" izlenimi
veriyordu. Önsöz niçin gerekli: döküm Supabase'in kendi iskelesini (auth/extensions şemaları,
dokuz rol, `auth.users`, `vault`, `net`, `cron`) **hazır varsayar**.

## ⏰TAZELİK ALARMI — INV-TABAN-TAZE-1 (2026-09-16, Recep sorusu)

Recep aynen: *"ben DB'de değişiklik yaptığım an senin kendi yedeğin bayat olacak; tekrardan
onu tazelemek yine 2 gün mü sürecek?"*

**Ölçülmüş cevap: tazelemek iki gün DEĞİL.** Döküm CI'da **57 saniyede** alınıyor (koşum
`34950954930`). İki gün süren şey **keşifti** — hangi dosyanın taban olduğunu bulmak, birinin
KISMİ olduğunu görmek, gölge kümeyi elle kurmak. O keşif bir kez yapıldı ve bu README'ye yazıldı.

⛔**Eksik olan şey ölçüm değil, ALARM'dı:** bugüne kadar tabanın bayatladığını söyleyen hiçbir
şey yoktu. Fark edildiği gün yeniden keşfe başlanır ve **o zaman** gerçekten iki gün gider.

**Alarm şu yerlerde konuşur, ölçüt aynıdır** (ALT-38, 2026-10-06: tazelik kolu pull request kapısından çıktı,
çünkü master'a bir migration girince suçsuz PR'lar kendi kodundan bağımsız kırmızı oluyordu; CI geçmişinde 55
kırmızı koşu, 39 farklı dal):

| Nerede | Ne zaman | Ne yapar |
|---|---|---|
| `src/__tests__/conformance/taban-tazeligi-dunya.test.ts` | master'a her push'ta (CI) ve zamanlı koşuda (`dunya-durumu.yml`) | taban geride kalmışsa **kırmızı verir; PR'ı bloklamaz** |
| `src/__tests__/conformance/taban-tazeligi.test.ts` | her PR (CI) | kapının KENDİ kodunu korur: evren boş olamaz, kısmi dosya taban seçilmez, damga biçimi, bu README'nin tablosu |
| `.claude/hooks/defter-tazelik-satiri.cjs` (`TABAN:` satırı) | her turda, oturum içinde | **görünür** uyarı + onarım yolu |

Kanca satırı niçin şart: ölçen ama **kararın verildiği yerde görünmeyen** kapı, görünmeyen kapıdır
(REC-342'de ölçüldü — defter bayatlık kancası 7 gün doğru kırmızı verdi ve kimse görmedi).

**ÖLÇÜT — sır gerektirmez, ağ gerektirmez.** Recep'in kendi düzeltmesi bunu mümkün kıldı:
*"ben kendim bir müdahale ile yapmıyorum, size yaptırıyorum ve gerekirse migration onayı
veriyorum."* Yani DB'ye giden her değişiklik **onaylanmış bir migration dosyasıdır**; o zaman
soru tamamen dosya adlarından cevaplanır: **en yeni TAM taban tarihi ↔ en yeni migration damgası.**

Üç ayrıntı ölçümle geldi ve ikisi kapının kendi yazarını yakaladı:
1. **TAM/KISMİ ayrımı dosya adıyla değil İÇERİKLE yapılır** — tam döküm `create policy` taşır
   (06-12 → 101, 09-15 → 163), kısmi olan taşımaz (08-13 → 0). Yukarıdaki "en yeni dosya bir
   seçim kuralı değildir" dersinin makine karşılığı budur.
2. **Sahada ÜÇ damga biçimi var:** 14 hane (kanonik), **12 hane (13 dosya)**, 8 hane (tarihsel).
   Kapı ilk yazıldığında 12 haneliyi tanımıyordu ve o 13 dosya **sessizce karşılaştırmadan
   düşüyordu**. Biçim kuralı (14 hane zorunlu) ayrı kapıdadır: `INV-MIGRATION-2`.
3. **ÖLÇEMEDİ ≠ TAZE:** TAM taban bulunamazsa satır `⚠TABAN: OLCULEMEDI` basar ve sebebini yazar.

⚠**ALARMIN GÖRMEDİĞİ ŞEY, ADIYLA:** bir migration merge edilip **canlıya uygulanmamış** olabilir.
2026-09-15'te ölçüldü: `20250919_fts_search_products.sql` beş indeks yaratıyor, canlıda yalnız
**ikisi** var ve hiçbir kapı görmemişti. Yani **dosya tarihi "uygulandı" demek değildir.** O
eksiği ancak **sayarak doğrulama** kapatır (canlı sayım ↔ taban sayımı) ve o AYRI bir adımdır
(`db-advisor.yml` hattı, sır gerektirir). Bu alarm yalnız *"taban geride mi"* der.

## Geçmiş

| Tarih | Dosya | Kapsam | Not |
|---|---|---|---|
| 2026-06-12 | `2026-06-12_public_schema.sql` | **TAM** (pg_dump) | İlk tam baseline. 38 tablo, PK 39, 113 kısıt, 78 indeks, 61 FK, 101 politika, 237 GRANT. pg_dump 17.4 → server 17.6. |
| 2026-08-13 | `2026-08-13_public_schema.sql` | ⚠**KISMİ — TABAN DEĞİL** | **pg_dump DEĞİL.** orion belge üretimi için alınmış bir **kolon anlık görüntüsü**: 41 tablo listesi, ama PK 1, kısıt 0, indeks 0, FK 0, politika 0, GRANT 0. Dosya bunu kendi 5. satırında yazıyor. **Şema tabanı olarak KULLANILMAZ** — 2026-09-14'te tam bu hata yapıldı. |
| 2026-09-15 | `2026-09-15_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `34950954930`, 57 sn. 8616 satır / 340 KB. 66 `create table`, 56 PK, 113+11 indeks, 110 FK, 163 politika, 67 fonksiyon, 48 tetik, 379 GRANT. Gölgede **0 hata**, canlıyla **8/8 parite**. Sır taraması yapıldı: 13 imza, **hepsi 0** (depo PUBLIC). |
| 2026-09-16 | `2026-09-16_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `35091853687`. 8910 satır / 344 KB. **57 tablo · 57 PK · 20 unique · 111 FK · 205 indeks · 164 politika · 72 fonksiyon**. Gölgede (`taban_0916`) **7 hata** — hepsi ortam/yetki (extension yalnız `postgres` DB'sinde, `supabase_realtime` publication yok, `secrets` zaten var, `net` şeması `pg_net` üyesi değil), **şema parçası kaybı YOK**. Canlıyla **4/4 parite**: tablo 57=57 · politika 164=164 · indeks 205=205 · FK 111=111. Sır taraması: 13 imza; `service_role` 203 eşleşme ama hepsi **rol ADI** (GRANT/`auth.role()` karşılaştırması), anahtar DEĞİL — önceki tabanda da 195 vardı, aynı sınıf. Diğer 12 imza **0**. |
| 2026-09-17 | `2026-09-17_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `35192173375`. 9595 satır / 351 KB. Canlı sayılar: **57 tablo · 57 PK · 20 unique · 111 FK · 207 indeks · 164 politika** (09-16'ya göre +2 indeks = URUN #1235 pgroonga). **ACİL TAZELEME:** karar 40 onarımı (#1241, migration `20260917064515`) INV-TABAN-TAZE-1'de bloklu, canlı arama ziyaretçide kapalıydı. ⚠İlk döküm #1241'in GRANT'larını içermiyordu. **AYNI GÜN YENİLENDİ** (koşum `35197184207`, #1241 migrate `35195260054` sonrası): 9611 satır, farkı **yalnız +16 GRANT satırı** (8 arama yardımcısı × anon/authenticated), başka satır değişmedi; canlı sayılar aynı; sır taraması 12 imza 0. ⚠Gölge geri yükleme bu turda **KOŞULMADI** (aciliyet); dökümü üreten iş akışı ve biçim 09-16 ile aynı. Sır taraması: 12 imza (JWT, sb_secret, sk_live, sk-ant, AIza, ghp, whsec, re_, parolalı postgres URI, AKIA, xox, özel anahtar) **0**. |
| 2026-09-23 | `2026-09-23_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `35843632569`. 9877 satır / 368 KB. Canlı sayılar: **58 tablo · 58 PK · 20 unique · 111 FK · 209 indeks · 164 politika** (09-18'e göre +1 tablo / +2 indeks = #1338 `url_takma_adlari`, migrate 09:17:53Z). Dosyada 69 create table · 137 CREATE INDEX · 85 fonksiyon · 164 politika. Sebep: #1338 prod'a indi, INV-TABAN-TAZE-1 bütün açık PR'ları kırmızı yaktı. Sır taraması 12 imza **0**. ⚠Gölge geri yükleme bu turda KOŞULMADI. |
| 2026-09-24 | `2026-09-24_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `35985053064`. 9983 satır. Canlı sayılar: **59 tablo · 59 PK · 23 unique · 112 FK · 213 indeks · 165 politika** (09-23'e göre +1 tablo = REC-140 Faz 1 `product_costs`, migrate 09:49Z). Sebep: #1369 prod'a indi, INV-TABAN-TAZE-1 açık PR'ları kırmızı yaktı (taban aynı saatte yenilenmedi — ALTYAPI eksiği, ders migration-safety-standard). Sır imza taraması **0**. ⚠Gölge geri yükleme bu turda KOŞULMADI. |
| 2026-09-25 | `2026-09-25_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `36116761993`. 9988 satır. Canlı sayılar: **59 tablo · 59 PK · 23 unique · 112 FK · 213 indeks · 165 politika** (09-24 ile aynı — tablo eklenmedi). Sebep: REC-140 Faz 2-DB (#1374, karar 109) 2026-09-24 12:42Z'de prod'a indi; `inventory_summary`, `inventory_velocity`, `admin_search_products` gövdeleri `product_costs`'tan okur. 09-24 tabanına fark (satır sonu hariç) **139 satır, yalnız bu üç nesne**. ⚠Aynı saatte DEĞİL, ertesi gün alındı (oturum kesildi — ALTYAPI eksiği; kapı kırmızı vermedi çünkü tablo/kolon listesi değişmedi). Sır imza taraması **0**. Gölge geri yükleme KOŞULMADI. |
| 2026-09-25 (ikinci döküm, aynı dosya) | `2026-09-25_public_schema.sql` | **TAM** (supabase db dump) | Aynı gün İKİNCİ kez üretildi, dosya YERİNDE güncellendi (koşum `36122150184`, 10:06Z). 10357 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 214 indeks · 165 politika** (+1 tablo `quote_number_counters`). Sebep: SATIS #1373 (09:46:22Z), #1385 (09:46:57Z), #1410 (09:59:23Z) üçü prod'a indi; tip dosyası aynı PR'da (URUN 3380b0a00, cherry-pick). Sır imza taraması **0**. Gölge geri yükleme KOŞULMADI. |
| 2026-09-29 | `2026-09-29_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, **aynı gün ikinci tazeleme**: koşum `36572693692` (ilki `36557294374`). 10863 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 214 indeks · 167 politika** (ilk tazelemeden fark: +2 politika). Sebep: ilk tazelemeden sonra iki migration daha prod'a indi: ADMIN #1540 (REC-412 Faz 0.5b, maliyet yenileme günlüğü, `supabase-migrate` koşumu `36571863520`, 12:59Z) ve başka bir pencerenin `20260929150000_satis_kipi_anahtari.sql` migration'ı (bu tazelemeyle GÖRÜNDÜ, ADMIN'in işi değil). Fark yalnız o iki migration'ın nesneleri: `denetim_izi_maliyet_ozet()` + tetiği, `maliyet_yenile(jsonb)`, `satis_kipi_oku()`, `site_settings` üzerinde 3 `on_site_settings_satis_kipi_*` tetiği ve 2 RESTRICTIVE politika. Kaba sır deseni taraması **0**. Gölge geri yükleme KOŞULMADI. |
| 2026-09-30 | `2026-09-30_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `36681394041`. 10871 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 215 indeks · 167 politika** (2026-09-29 tabanından fark: +1 indeks). Sebep: ADMIN #1556 (REC-412 tekillik, REC-458) `20260930061500_pricing_rule_urun_tek_sabit_uq.sql` migration'ı prod'a indi (`supabase-migrate` koşumu `36680999347`, 06:57Z, Recep onayı ADMIN penceresinde). Fark yalnız o migration'ın nesneleri: kısmi tekil indeks `pricing_rule_urun_tek_sabit_uq` + açıklaması (canlıda `indisvalid`, `indisunique` ölçüldü). Kaba sır deseni taraması **0** (fark yalnız bir indeks tanımı). Gölge geri yükleme KOŞULMADI. |
| 2026-10-05 | `2026-10-05_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `37301955290`. 10871 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 215 indeks · 167 politika** (2026-09-30 tabanından fark: YOK, dosya satır satır aynı). Sebep: OPS-51 #1692 `20261004120000_casals_flexiva_markalari_siginak_kok.sql` prod'a indi (`supabase-migrate` koşumu `37301130050`, 11:09Z, Recep onayı "evet birleştir", URUN penceresi). Migration YALNIZ VERİ yazar (marka, kategori, aile adı, ürün marka metni), şemaya dokunmaz; taban yine de tarih kapısı (INV-TABAN-TAZE-1) için yenilendi. Dosya 09-30 ile aynı olduğu için sır deseni taraması 09-30'dakiyle aynıdır. Gölge geri yükleme KOŞULMADI. |
| 2026-10-09 | `2026-10-09_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `37898621054` (07:22Z, 91 sn). 10896 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 215 indeks · 167 politika** (2026-10-05 tabanından fark: 25 satır, hepsi eklenen ve hepsi tek işleve ait: `url_takma_adlari_listele()` tanımı, sahibi, açıklaması, REVOKE PUBLIC ve üç GRANT; işlev bu sayaçlara girmediği için sayılar aynı). Sebep: ALT-37e #1757 `20261007131500_url_takma_adlari_listele.sql` prod'a indi (karar 310 A, `supabase-migrate` koşumu `37761213229`, 2026-10-08 10:05Z); INV-TABAN-TAZE-1 `Dunya durumu` zamanlı koşusunu o andan beri kırmızı yakıyordu (PR kapısını bloklamaz). Sır imza taraması: `scripts/security/secret-scan.py` içindeki 18 imza × dosya = 0 eşleşme. `pnpm supabase:gen` çıktısı commit'li `database.types.ts` ile satır satır aynı çıktı (tip takibi gerekmedi). Gölge geri yükleme KOŞULMADI: fark tek işlev, tablo/indeks/politika sayıları 10-05 ile aynı. |
| 2026-10-10 | `2026-10-10_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `38035525119`. 10896 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 215 indeks · 167 politika** (2026-10-09 tabanından fark: YOK, yorum dışı satırlar birebir aynı). Sebep: URN-85 #1802 `20261010090000_kategori_tr_adlari_design_csv.sql` prod'a indi (`supabase-migrate` koşumu `38034894433`, 2026-10-10 07:34Z); migration yalnız veri değiştirdi (8 kategorinin `metadata.slug.tr` değeri), şema değişmedi; taban tarihi INV-TABAN-TAZE-1 için tazelendi. `pnpm supabase:gen` KOŞULMADI: şema farkı 0. Gölge geri yükleme KOŞULMADI: fark 0. |
| 2026-10-11 | `2026-10-11_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `38148654715`. 10856 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 215 indeks · 167 politika** (2026-10-10 tabanından fark: 72 satır, hepsi 16 politikanın gövdesi: `pricing_rule`, `purchase_orders`, `purchase_order_items`, `suppliers` üzerindeki `user_profiles.role IN (super_admin, admin, moderator)` alt sorgusu yerine `is_admin_user()`; politika sayısı aynı). Sebep: ALT-52 #1852 `20261011140000` prod'a indi (`supabase-migrate` koşumu `38148307865`, uygulama adımı 2026-10-11 14:43:12Z-14:47:06Z). ⚠İlk döküm (koşum `38148346088`, 14:43:36Z-14:45:23Z) migration uygulanırken alındı ve 2026-10-10 ile farksız çıktı; KULLANILMADI. Ders: döküm, migrate koşusunun uygulama adımı BİTTİKTEN sonra tetiklenir. `pnpm supabase:gen` KOŞULMADI: fark yalnız politika gövdesi, tip yüzeyi değişmez. Gölge geri yükleme KOŞULMADI: tablo/indeks/politika sayıları aynı. |
| 2026-10-12 | `2026-10-12_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `38222587695`. 10872 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 217 indeks · 167 politika** (2026-10-11 tabanından fark, satır sonu farkı yok sayılarak: yalnız iki tekil ifade indeksi ve yorumları, `categories_tr_slug_tenant_uq` ve `categories_en_slug_tenant_uq`; indeks 215 → 217, başka satır değişmedi). Sebep: URN-85 #1853 `20261011100000` prod'a indi (`supabase-migrate` koşumu `38221975639`, uygulama adımı 08:15:39Z'de bitti); döküm uygulama adımı BİTTİKTEN sonra tetiklendi. `pnpm supabase:gen` KOŞULMADI: indeks tip yüzeyine yansımaz. Gölge geri yükleme KOŞULMADI: tablo/politika sayıları aynı, fark yalnız iki indeks (gölgede `golge_urn85_slug` ile Ürün ayrıca sınadı). |
| 2026-10-26 | `2026-10-26_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `40379770435`. 10872 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 217 indeks · 167 politika** (2026-10-12 tabanından fark: YOK, satır sonu farkı yok sayılınca dosya satır satır aynı). Sebep: KATALOG KTL-63 #2065 `20261025230000_kontrol_urunleri_elektrik_aksesuarlari_uc_kademe_karar410.sql` (25 Ekim) birleşti ama taban tazelemesini getirmedi; INV-TABAN-TAZE-1 dünya durumu kolu o günden beri master `ci` koşusunun Test adımını kırmızı yaktı (13:22Z ve 14:17Z, ayrıca 08:22Z; PR kapısını bloklamaz). Migration şemayı değiştirmedi (döküm farksız); taban tarihi kapı için tazelendi (ALT-109). `pnpm supabase:gen` KOŞULMADI: şema farkı 0. Gölge geri yükleme KOŞULMADI: fark 0. Sır taraması ayrıca koşulmadı: dosya 2026-10-12 tabanıyla satır satır aynı. |
| 2026-11-01 | `2026-11-01_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `41340501390` (19:11Z; son `supabase-migrate` koşumu `41311766695` 13:36Z'de bitmişti, döküm uygulamadan SONRA). 11049 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 217 indeks · 167 politika** (2026-10-26 ile aynı). Fark (satır sonu yok sayılarak 207 satır), üç migration'ın izi: `20261031230000` önbellek webhook'u imzalı gönderim (`x-webhook-secret` başlığı yerine `x-webhook-timestamp` + `x-webhook-signature`, HMAC-SHA256); `20261101150000` ALT-73 kolon kilidi (`display_price(uuid)` aşırı yüklemesi, görünüm/fonksiyon çağrıları `display_price(p.id)`, `products` üzerinde anon için tablo düzeyi SELECT yerine `SELECT("id")`); `20261101160000` REC-294 `rate_limits_temizle(interval)` fonksiyonu. Sebep: INV-TABAN-TAZE-1 dünya durumu kolu kırmızı (zamanlı koşu `41334224271`; PR kapısını bloklamaz) (ALT-128). `pnpm supabase:gen` KOŞULMADI: `database.types.ts` iki yeni fonksiyonu zaten içeriyor. Gölge geri yükleme KOŞULMADI: tablo/indeks/politika sayıları aynı. Sır taraması: değer imzası 0 (yalnız rol ve kasa anahtar ADLARI geçiyor). |
| 2026-11-03 | `2026-11-03_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `41619416910` (10:27Z; son `supabase-migrate` koşumu 10:23Z'de bitmişti, `20261103120000` koşumu 10:15Z, döküm uygulamadan SONRA). 11108 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 217 indeks · 172 politika** (2026-11-01'e göre politika 167 → 172). Fark (satır sonu yok sayılarak 173 satır), iki migration'ın izi: `20261103140000` ALT-135 Security Advisor sıkılaştırması (tetik/DEFINER fonksiyonlarında REVOKE, `stamp_order_paid_at` search_path, dört tablo + `_migration_ledger` için RESTRICTIVE deny politikası, `enforce_role_change` süper admin kuralı); `20261103120000` ALT-131/ALT-133 sipariş/ödeme durumu monoton tetiği (`trg_orders_monoton_durum`), `sync_payment_status_with_status` ve iki tetiği düşürüldü. Sebep: INV-TABAN-TAZE-1 master `ci` kırmızısı (a4bd8049b) (ALT-143). `pnpm supabase:gen` KOŞULMADI: tablo/kolon yüzeyi değişmedi (yalnız fonksiyon, tetik, politika, yetki). Gölge geri yükleme KOŞULMADI: tablo/indeks sayıları aynı. Sır taraması: değer imzası 0. **Aynı gün ikinci tazeleme (ALT-144):** koşum `41624684862`, `20261103160000` (#2226, ALT-142 Performance Advisor) `supabase-migrate` koşumu `41623962459` 11:05Z COMMIT sonrası. 11176 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 231 indeks · 174 politika** (ilk tazelemeden fark 162 satır: 14 FK dizini 217 → 231; politika 172 → 174, brands/product_families/data_subject_requests/venthub_quotes/venthub_quote_items birleşik politikaları, quote_email_events initplan). Sır imzası 0. |
| 2026-11-05 | `2026-11-05_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `41986057470` (07:16Z; son `supabase-migrate` koşumu `41820891799` 2026-11-04 11:31Z'de bitmişti, döküm uygulamadan SONRA). 11292 satır. Canlı sayılar: **60 tablo · 60 PK · 23 unique · 112 FK · 231 indeks · 174 politika** (2026-11-03 ikinci tazelemeyle aynı). Fark (satır sonu yok sayılarak 132 ekleme, 16 silme), iki migration'ın izi: `20261104100000` ALT-145 (Y4 `admin_list_all_users` rol listesi, Y5-b `enforce_role_change` oturumlu yolda fail-closed denetim kaydı, K5 `admin_audit_log_insert_v2` politikasında `actor = (select auth.uid())`); `20261104110000` ALT-136 (altı imzada kiracı kapısı, `process_order_stock_restore` atlanan satır sayacı `v_skipped`, `set_user_admin_role` profil yoksa hata). Sebep: INV-TABAN-TAZE-1 dünya durumu kolu kırmızı (zamanlı koşu `41984416729`) (ALT-154). `pnpm supabase:gen` KOŞULMADI: tablo/kolon yüzeyi değişmedi (yalnız fonksiyon gövdesi ve politika). Gölge geri yükleme KOŞULMADI: sayılar aynı. Sır taraması: değer imzası 0. |
| 2026-11-16 | `2026-11-16_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `43869304094` (2026-11-16, 12:46Z bitti; son `supabase-migrate` koşumu `43756336452` 2026-11-15 20:08Z'de bitmişti, döküm uygulamadan SONRA). 11535 satır. Canlı sayılar: **61 tablo · 61 PK · 23 unique · 112 FK · 233 indeks · 174 politika** (2026-11-05'e göre +1 tablo, +2 indeks). Fark (satır sonu yok sayılarak 291 satır), beş migration'ın izi: `20261105090000` webhook olay tekilleştirme (yeni tablo `webhook_olaylari` + `alindi` indeksi, RLS açık, `webhook_olay_tuket(text,text,text)`); `20261115150000` webhook hedefi kendi sunucu; `20261115163000` ve `20261115170000` arama tolerans fonksiyonları (`arama_govde_kokleri`, `arama_sozluk_ifade`); `20261115213000` üç webhook göndericisi imzalı (D2 FAZ A, OPS-293, `x-signature`/`x-timestamp`/`x-event-id`). Sebep: INV-TABAN-TAZE-1 dünya durumu kolu 5 Kasım'dan beri kırmızı (ALT-197). `pnpm supabase:gen` KOŞULMADI: `database.types.ts` `webhook_olaylari` tablosunu zaten içeriyor (sayım 1); tip drift kapısı CI'da ölçer. Gölge geri yükleme KOŞULMADI: tek yeni tablo, sayılar tutarlı. Sır taraması: 12 değer imzası (JWT, sb_secret, sk_live, sk-ant, AIza, ghp, whsec, re_, parolalı postgres URI, AKIA, xox, özel anahtar) dosyada **0**. |
| 2026-11-23 | `2026-11-23_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `45148419730` (2026-11-23 09:35Z; son `supabase-migrate` koşumu 2026-11-22 20:57Z'de `20261122200000` ile bitmişti, döküm uygulamadan SONRA). 11583 satır. Canlı sayılar: **61 tablo · 61 PK · 23 unique · 112 FK · 233 indeks · 174 politika** (2026-11-16 ile aynı). Fark (satır sonu yok sayılarak 57 ekleme, 9 silme), tek migration'ın izi: `20261122200000` ALT-123 (`authenticated` rolünün `products` üzerindeki tablo düzeyi SELECT yetkisi kolon düzeyine indi, sekiz maliyet/tedarik kolonu hariç; `maliyet_yenile(jsonb)` okumayı `product_costs`'tan yapar, hedef satırları önce kilitler). Sebep: INV-TABAN-TAZE-1 dünya durumu kolu kırmızı (ALT-219). `pnpm supabase:gen` KOŞULMADI: tablo/kolon yüzeyi değişmedi (yalnız yetki ve fonksiyon gövdesi). Gölge geri yükleme KOŞULMADI: sayılar aynı. Sır taraması: değer imzası 0. |
| 2026-12-09 | `2026-12-09_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `48284378482` (2026-12-09 10:45Z; son `supabase-migrate` koşumu 2026-12-09 10:44Z'de `20261208120000` ile bitmişti, döküm uygulamadan SONRA). 16399 satır. Canlı sayılar: **88 tablo · 88 PK · 86 unique · 167 FK · 353 indeks · 198 politika** (dökümde 88 `public` + 11 `archive_pre_kademe2` tablosu; 2026-11-23 tabanında 61 + 11). İki migration'ın izi: `20261208090000` ALT-245 M1 (27 `katalog_*` tablosu, RLS, doğrulama tetikleri) ve `20261208120000` ALT-245 M2 (`katalog_yukle`/`katalog_onizle` DEFINER fonksiyonları, anon EXECUTE yok). Sebep: INV-TABAN-TAZE-1 dünya durumu kolu kırmızı (koşum `48294344570`, ALT-254). Tip dosyası URUN PR 2838 ile güncellendi. Gölge geri yükleme KOŞULMADI. Sır taraması: değer imzası 0. |
| 2026-12-16 | `2026-12-16_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `49797927155` (2026-12-16 15:35 TSİ; son `supabase-migrate` koşumu `49796504702` `20261216120000` KTL-154/KTL-157 kategori ve marka `sira` paket yazıcısı ile bitmişti, döküm uygulamadan SONRA). Önceki öğleden sonra sürümünden (koşum `49780503848`) farkı yalnız `katalog_tablo_kurali` gövdesindeki iki izin listesi satırı (`sira` eklendi). 20098 satır. Canlı sayılar: **105 tablo · 105 PK · 104 unique · 200 FK · 409 indeks · 233 politika**. Aynı gün sabah alınan ilk sürüm (koşum `49759646287`, 104 tablo, PR 3046) bu dosyayla değiştirildi; fark yalnız ekleme (713 satır: `katalog_tazeleme_kuyrugu`, 4 fonksiyon, 49 tetik). 2026-12-09'dan sonraki 11 migration'ın izi (`20261212040000` ERP-0 … `20261216100000` KTL-151 `vitrin_ayari.sosyal`; ERP-1a/1b, K19, katalog paket yazıcı, ALT-311 finans denetim). Sebep: INV-TABAN-TAZE-1 ve `vitrin_ayari.sosyal` sonrası tip kayması (ALT-323; tip dosyası PR 3042). Gölge geri yükleme KOŞULMADI. Sır taraması: değer imzası 0. |
| 2026-12-30 | `2026-12-30_public_schema.sql` | **TAM** (supabase db dump) | ALT-410 sonrası tazeleme: iade kalemi ve sınırlar (`20261229190000`, #4064, birleşme `2124da34e`) canlıya indikten SONRA; koşum `52714760921` (`sema-tabani-uret.yml`, elle, 30 Aralık; canlı sayılar tablo 117 · pk 117 · unique 114 · fk 220 · indeks 452 · politika 257). 25364 satır; `venthub_returns.order_item_id` ve `iade_acik_talep_tavani` dahil. Tip dosyası #4117 ile eşitlendi. 2026-12-29 dosyasının üzerine yazılmadı; kapsam damgası `2026-12-30_kapsam.damga` = `20261229190000`. |
| 2026-12-31 | `2026-12-31_public_schema.sql` | **TAM** (supabase db dump) | ALT-495: teklif cari bağlama (`20261231122000`, #4171) canlıya indikten SONRA AYNI GÜN üçüncü tazeleme (öncesi OPS-1004 ve OPS-1005); koşum `52947908234` (`hazirlik-uret.yml`, elle, 31 Aralık). 26065 satır; `venthub_quotes`a cari_id, yetkili_id, yer_id, teklif_turu ve `cari_yetkili_ile_olustur` dahil. Tip dosyası şema yüzeyi farkıyla yamalandı. Aynı günün dosyası güncellendi (`hazirlik-al.cjs` üzerine yazmaz; artefakt elle kopyalandı, önceki sürüm git geçmişinde); kapsam damgası `2026-12-31_kapsam.damga` = `20261231122000`. ALT-496 (`20261231150000`): yalnız iki denetim tetiği tanımı elle işlendi (cari_yetkili gizli kip, cari fatura_eposta maskesi; şema yüzeyi ve tip dosyası DEĞİŞMEZ); birleşme sonrası ilk dökümde aynı satırlar gelir, kapsam damgası `20261231150000`. |
| 2027-01-01 | `2027-01-01_public_schema.sql` | **TAM** (supabase db dump) | STS-175 sonrası tazeleme: teklif taslak güncelleme, teslim tarihi ve resimleri gizle (`20270101115500`, #4204, birleşme `751cd4838`) canlıya indikten SONRA; koşum `53136476419` (`sema-tabani-uret.yml`, elle, 1 Ocak 2027); canlı sayılar tablo=117 pk=117 unique=114 fk=223 indeks=452 politika=259. Kapsam damgası `2027-01-01_kapsam.damga`. |
| 2026-12-29 | `2026-12-29_public_schema.sql` | **TAM** (supabase db dump) | KTL-396 tazelemesi (aynı gün ikinci koşum, dosya aynı ad üzerine yenilendi): URN-409 (`20261229120500`, #4063) + teklif sorumlusu (`20261229124600`, #4073, birleşme `340df8e5c`) + KTL-391 markasız seri (`20261229180000`, #4085, birleşme `50f39168c`) canlıya indikten SONRA; koşum `52576582447` (`sema-tabani-uret.yml`, elle, 29 Aralık; canlı sayılar tablo 117 · pk 117 · unique 114 · fk 219 · indeks 449 · politika 257). 2026-12-27 dosyasının üzerine yazılmadı; kapsam damgası `2026-12-29_kapsam.damga` = `20261229180000`. |
| 2026-12-27 | `2026-12-27_public_schema.sql` | **TAM** (supabase db dump) | ALT-458 sonrası tazeleme: iade numarası migration'ı (`20261225190000`, #3896, birleşme `2d6523214`) canlıya indikten SONRA; koşum `51843961702` (`hazirlik-uret.yml`, workflow_run ile kendiliğinden, 25 Aralık ~23:35 TSİ). **2026-12-26 dosyasının üzerine YAZILMADI** (golge-kur tabandan sonraki migration'ları dosya tarihiyle seçer; ad dolu olduğundan ertesi tarihli ad kullanıldı, ad yalnız ad: içerik 25 Aralık canlı durumudur). 24669 satır; tip-drift yeşil (124 tablo/görünüm, 1553 kolon eşit); `iade_numara_sayaclari` ve `iade_no` dahil. |
| 2026-12-26 | `2026-12-26_public_schema.sql` | **TAM** (supabase db dump) | ALT-445 sonrası tazeleme: rol yazma sertleştirmesi (`20261225170000`, #3869, birleşme `f36fd9b35`) canlıya indikten SONRA; koşum `51824026245` (25 Aralık ~20:55 TSİ, `sema-tabani-uret.yml` elle). **2026-12-25 dosyasının üzerine YAZILMADI:** `rol-yazma-pg.test.ts` o dosyayı (migration öncesi durum) sabit girdi olarak kullanır, bu yüzden yeni durum yeni tarihle eklendi (dosya adındaki tarih yalnız ad; içerik 25 Aralık 20:55 TSİ canlı durumudur). 24561 satır. Canlı sayılar: **115 tablo · 115 PK · 113 unique · 215 FK · 444 indeks · 256 politika**. Yeni işlev `user_profiles_silme_korumasi` (tetik işlevi) ve değişen `is_admin_user`/`is_admin_claim`/`enforce_role_change`/`set_user_admin_role`, user_profiles yetkileri. Tip dosyası canlıdan yeniden üretildi ve `tip-drift` ile ölçüldü: 123 tablo/görünüm, 1550 kolon iki tarafta eşit; anlamlı fark yok (yalnız PostgrestVersion, kolon sırası, isteğe bağlı işaret gürültüsü), `database.types.ts` değişmedi. Sır taraması geçti (yerel ve iş akışı). Gölge geri yükleme KOŞULMADI. |
| 2026-12-25 | `2026-12-25_public_schema.sql` | **TAM** (supabase db dump) | ALT-440: koşum `51744035352` (25 Aralık 10:02 TSİ, sha `95243fbe3`); M0b, M1, M2 (#3713) ile STS-109 (#3781, `20261225080000` order_notes/order_attachments `is_internal` varsayılanı true) ve STS-100 (#3782, `20261225010000`, `firma_ayar_bicim_gecerli` içinde `kep_adresi`) canlıya indikten SONRA. 23539 satır. Canlı sayılar: **113 tablo · 113 PK · 111 unique · 211 FK · 439 indeks · 255 politika** (2026-12-24: 106 tablo · 236 politika). Dosyada ölçüldü: `is_internal boolean DEFAULT true` iki tabloda, `kep_adresi` geçiyor. Tip dosyası: canlıdan yeniden üretildi, yalnız gürültü farkı (PostgrestVersion, kolon sırası, isteğe bağlı işaretler), anlamlı fark yok, `database.types.ts` değişmedi. Gölge geri yükleme KOŞULMADI. Sır taraması: iş akışı içinde geçti. **Aynı gün ikinci tazeleme (ALT-442):** koşum `51756326962` (25 Aralık ~11:36 TSİ; #3793 güvenlik paketi `20261225090000`, #3799 firma_ayar denetim izi `20261225100000` ve #3802 iade ve kupon okuma işlevleri `20261225110000` canlıya indikten SONRA; migration koşumu `51754768075` başarılı). 23794 satır. Canlı sayılar: **113 tablo · 113 PK · 111 unique · 211 FK · 439 indeks · 254 politika** (ilkine göre: `coupons_select_anon` politikası kalktı; `admin_iade_listesi`, `admin_iade_detay`, `admin_kupon_gecmisi`, `firma_ayar_denetim_maskele` işlevleri ve firma_ayar denetim tetiği geldi). Tip dosyası canlıdan yeniden üretildi; anlamlı fark yalnız bu dört işlev, aynı PR'da `database.types.ts`'e eklendi (PostgrestVersion ve biçim gürültüsü alınmadı). **Aynı gün üçüncü tazeleme (ALT-442/444):** koşum `51766423902` (25 Aralık ~12:50 TSİ; #3807 `20261225120000` liste işlevleri genişlemesi ve #3813 `20261225130000`+`20261225131000` katalog_model_iliski ile birim_sozlugu canlıya indikten SONRA). Canlı sayılar: **115 tablo · 115 PK · 113 unique · 215 FK · 444 indeks · 256 politika**. Tip dosyası canlıdan yeniden üretildi; anlamlı fark: `birim_sozlugu`, `katalog_model_iliski`, `birim_sozlugu_kullanim` görünümü, `katalog_arama_norm`, `katalog_panel_kategori_agaci`, `katalog_panel_model_liste` yeni argümanları (p_grup, p_tur, p_marka, p_stok); `database.types.ts`'e aynı PR'da eklendi (PostgrestVersion, kolon sırası ve isteğe bağlı işaret gürültüsü alınmadı). **Aynı gün dördüncü tazeleme (ALT-444):** koşum `51775813955` (25 Aralık ~14:30 TSİ; #3821 `20261225140000` kupon yazma, `20261225150000` sipariş yazma, `20261225160000` iade geçişi canlıya indikten SONRA; migration koşumu `51774385302` başarılı). Yedi yeni işlev: `kupon_olustur`, `kupon_durdur`, `kupon_guncelle`, `siparis_hazirlaniyor`, `siparis_teslim_edildi`, `siparis_iptal_odenmemis`, `iade_gecis` (yalnız authenticated); `admin_kupon_gecmisi` yeni anahtarlar. Tip dosyası canlıdan yeniden üretildi; anlamlı fark yalnız bu yedi işlev, `database.types.ts`'e aynı PR'da eklendi (PostgrestVersion ve biçim gürültüsü alınmadı).
 |
| 2026-12-24 | `2026-12-24_public_schema.sql` | **TAM** (supabase db dump) | ALT-398 (#3594, `20261224120000` `hesap_talepler`) canlıya indikten SONRA: koşum `51543214992` (24 Aralık ~11:15 TSİ). 20458 satır. Canlı sayılar: **106 tablo · 106 PK · 104 unique · 201 FK · 412 indeks · 236 politika**. Fark (CRLF atılarak 124 satır): `satis_talep.kullanici_id` kolonu ve `satis_talep_kullanici_zaman_idx` indeksi, `hesap_taleplerim()` işlevi (SECURITY DEFINER, anon kapalı); ayrıca `wizard_selections` üzerindeki `ws_anon_insert` politikası tabanda yok (237 → 236; politikayı `20261223190000_sts67_tablo_yetki_daraltma_toplu.sql` kaldırıyor, grep ile ölçüldü, taban 23 Aralık dökümünden sonra uygulandı). Tip dosyası #3594 ile aynı dalda geldi. Gölge geri yükleme KOŞULMADI. Sır taraması: iş akışı içinde geçti. |
| 2026-12-23 | `2026-12-23_public_schema.sql` | **TAM** (supabase db dump) | **Aynı gün ikinci tazeleme** (ALT-378): koşum `51317798799` (23 Aralık ~14:20 TSİ; `20261223110000` KTL-225 `katalog_aile.tur_sira`, #3456, `supabase-migrate` koşumu `51315241394` ile uygulandıktan SONRA). 20434 satır. Canlı sayılar ilkiyle aynı (106 tablo · 106 PK · 104 unique · 201 FK · 411 indeks · 237 politika); fark yalnız `tur_sira` kolonu, kontrol kısıtı, kolon açıklaması ve iki kolon izni (`anon`, `authenticated`) ile `katalog_tablo_kurali` kuralı. Tip dosyası Ürün'ün ayrı tip PR'ıyla gelir. Gölge geri yükleme KOŞULMADI. Birinci tazelemenin kaydı: koşum `51303129590` (23 Aralık 12:55 TSİ; `KTL-224` `20261223040000` ve `STS-55` `20261222170000` canlıya indikten SONRA). 20423 satır. Canlı sayılar: **106 tablo · 106 PK · 104 unique · 201 FK · 411 indeks · 237 politika** (2026-12-22 ile aynı). Fark (CRLF atılarak) 105 satır: `KTL-224` `katalog_ust_aile.icerik` (jsonb, kontrol kısıtı, kolon izni, `katalog_tablo_kurali` kuralı) ve fonksiyon gövdeleri (`ALT-355` kiracı ve talep eşleşme kapıları dahil). Tip dosyası URN-332 PR 3452 ile ayrı gelir. Kanban ALT-376. Gölge geri yükleme KOŞULMADI. Sır taraması: iş akışı içinde geçti (değer imzası 0). |
| 2026-12-22 | `2026-12-22_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, **aynı gün ikinci tazeleme**: koşum `51012433942` (22 Aralık ~11:40 TSİ; ilki `50931658272`). 20362 satır. Canlı sayılar: **106 tablo · 106 PK · 104 unique · 201 FK · 411 indeks · 237 politika** (ilk tazelemeden fark: +1 tablo, +1 PK, +1 FK, +2 indeks, +4 politika). Sebep: ilk tazelemeden sonra iki migration prod'a indi: ALT-356 `20261222070000_katalog_seri_kaydi_ses_lp_olcut` (#3236, dört kolon) ve #3240 (`satis_talep` tablosu). Tip dosyası aynı PR'da yenilendi (INV-TIP-DRIFT-1). Gölge geri yükleme KOŞULMADI. |
| 2026-12-22 | `2026-12-22_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `50931658272` (22 Aralık 03:06 TSİ; veritabanı sağlığı koşudan önce ölçüldü: auth/v1/health 401 ve 0,1 sn, 1 aktif oturum; son birleşmiş migration `20261221100000` katalog tazeleme cron günlüğü). 20126 satır. Canlı sayılar: **105 tablo · 105 PK · 104 unique · 200 FK · 409 indeks · 233 politika** (hepsi değişmedi). 2026-12-17 dosyasından farkı **sıfır satır** (CRLF atılarak ölçüldü): 17-22 Aralık arasındaki migration'lar `public` şemasının dökümünü değiştirmedi. Sebep: INV-TABAN-TAZE-1 master `ci`'da 21 Aralık'tan beri kırmızıydı (ALT-347). Gölge geri yükleme KOŞULMADI. Sır taraması: değer imzası 0. |
| 2026-12-17 | `2026-12-17_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `50010910374` (2026-12-17; son `supabase-migrate` koşumu `50010007926` #3066 KTL-161 `icerik_yazi` dört kolon ile bitmişti, döküm uygulamadan SONRA). 20126 satır. Canlı sayılar: **105 tablo · 105 PK · 104 unique · 200 FK · 409 indeks · 233 politika** (tablo sayısı değişmedi). 2026-12-16 dosyasından farkı yalnız ekleme ve iki satır değişiklik (30 satır): `icerik_yazi` kolonları ve kolon izinleri, `katalog_tablo_kurali` içinde `icerik_yazi` ile `icerik_yazi_aile` kuralları. Sebep: INV-TABAN-TAZE-1 (ALT-331, OPS-773). Gölge geri yükleme KOŞULMADI. Sır taraması: değer imzası 0. |
| 2026-09-18 | `2026-09-18_public_schema.sql` | **TAM** (supabase db dump) | CI iş akışıyla (Yol A) alındı, koşum `35323138737`. 9692 satır / 356 KB. Canlı sayılar: **57 tablo · 57 PK · 20 unique · 111 FK · 207 indeks · 164 politika**. Sebep: iki migration canlıya indi (karar 45 `20260918062422`, karar 43 `20260918063600`) ve `INV-TABAN-TAZE-1` migration'sız bir kod PR'ını (URUN #1259) kırmızı yaktı. Yapı sayıları 09-17 ile **birebir aynı** (68 create table · 58 PK · 188 ADD CONSTRAINT · 118 CREATE INDEX · 164 politika) — şema kaybı YOK; fark yalnız fonksiyon 81→**83** ve GRANT/REVOKE ON FUNCTION 182→187 / 49→51. ⚠**Yeni kör nokta bulundu:** fazladan gelen ikinci fonksiyon `arama_ad_isabeti` idi, yani 09-17 tabanı **aynı gün kendisinden sonra** uygulanan `20260917080416`'yı içermiyordu ve kapı tarih karşılaştırdığı için bunu hiç saymadı (detay aşağıdaki bölümde). Sır taraması 12 imza **0**; `service_role` 216 eşleşme, hepsi rol ADI. ⚠Gölge geri yükleme bu turda KOŞULMADI. |

## ⭐2026-09-18 TAZELEMESİ — VE AYNI GÜN MİGRATION'IN KÖR NOKTASI (REC-351/REC-355)

Tazeleme sebebi: iki migration canlıya indi ve `INV-TABAN-TAZE-1`, **içinde hiç migration
olmayan** bir kod PR'ını (URUN #1259) kırmızı yaktı — kol üçüncü kez ilgisiz bir PR'ı vurdu.
Uygulanan iki migration: `20260918062422_aile_blok_notu_temizligi` (karar 45, URUN) ve
`20260918063600_yetki_dongusu_kesildi` (karar 43, ALTYAPI). İkisi de `public._migration_ledger`
kaydıyla doğrulandı; tazeleme tek turda ikisini birden kapatır.

⚠**BU TURDA BULUNAN KÖR NOKTA — TARİHE BAKAN KOL AYNI GÜNÜ GÖRMEZ.** Yeni dökümde 09-17
tabanına göre **iki** fonksiyon fazla çıktı: `is_admin_claim` (beklenen, karar 43) ve
`arama_ad_isabeti` (BEKLENMEYEN — URUN'un `20260917080416_arama_sirala_ad_isabeti` migration'ı).
Yani 09-17 tabanı, aynı gün kendisinden **sonra** uygulanan bir migration'ı içermiyordu ve kapı
bunu hiç saymadı: kol tabanı **dosya adındaki tarihle** karşılaştırıyor, o migration'ın damgası
da `20260917…`. Sonuç: aynı güne düşen her migration taban için görünmez. Kapı "1 geride" derken
gerçek fark **2** idi. Bu, kolun kapsam daraltma işine (REC-351 kalıcı kalem) ayrı bir gerekçe
olarak eklendi; çare ya damga karşılaştırmasını **saate** indirmek ya da tabanı migrate işinin
sonunda otomatik üretip PR açmaktır.

Ölçümler: **68 create table · 58 PK · 188 ADD CONSTRAINT · 118 CREATE INDEX · 164 politika**
(09-17 ile birebir aynı — şema parçası kaybı YOK) · fonksiyon 81 → **83** · GRANT ALL ON FUNCTION
182 → **187** · REVOKE ALL ON FUNCTION 49 → **51** (karar 43'ün EXECUTE daraltması). `user_profiles`
politika **adları 09-17 ile birebir aynı** (gövdeleri claim-only merciye geçti, adlar korundu).
Canlı sayılar (iş akışının kendi ölçümü): 57 tablo · 57 PK · 20 unique · 111 FK · 207 indeks ·
164 politika. Sır taraması 12 imza **0**; `service_role` 216 eşleşme ama hepsi **rol ADI**
(GRANT / `auth.role()` karşılaştırması), anahtar değil — önceki tabanlarla aynı sınıf.
⚠Gölge geri yükleme bu turda **KOŞULMADI** (URUN'un PR'ı bloklu); dökümü üreten iş akışı ve biçim
09-16/09-17 ile aynı.

## ⭐2026-09-16 TAZELEMESİ — NİÇİN VE FARKI (REC-340 Adım 2 sonrası)

Bu taban, arama gövdesi genişletmesi canlıya indiği için (#1221) alındı. Önceki tabana
göre fark ölçüldü ve **yalnız EKLEME çıktı, kayıp YOK** (`diff` ile, nesne adı düzeyinde):

| Sınıf | Eklenen |
|---|---|
| Tablo (2) | `product_search_index`, `search_reindex_queue` |
| Fonksiyon (5) | `arama_indeksi_tazele`, `arama_kuyrugu_bosalt`, `tg_arama_aile_kuyrukla`, `tg_arama_kategori_kuyrukla`, `tg_arama_urun_tazele` |
| Politika (1) | `product_search_index_tenant_read` |
| Sayılar | indeks 124 → 128 (dosyada), FK 110 → 111, politika 163 → 164 |

⭐**FARK ÖLÇÜMÜ "SAYI KARŞILAŞTIRMASI" DEĞİL, AD KARŞILAŞTIRMASIDIR.** Sayı eşitliği
bir şeyin gidip başka bir şeyin gelmesini gizler; `diff` ile ad listesi karşılaştırınca
kayıp olup olmadığı görünür. Bu tazelemede `<` işaretli (kaybolan) tek satır çıkmadı.

⚠**BİR ÖLÇÜM TUZAĞI, ADIYLA:** ilk farkı `diff A && diff B && diff C` diye zincirlemiştim;
`diff` fark bulduğunda **1 döndürdüğü için zincir ilk farkta KESİLDİ** ve fonksiyon/politika
farkları hiç koşmadı — ama ekranda hata da görünmedi. Farklar `;` ile ayrılıp yeniden
ölçüldü. ⭐Ders: `&&` ile zincirlenen ölçüm, başarısızlığı "fark" sayan bir araçla
kullanılamaz; sessiz eksik ölçüm üretir.

## Kapsam yan dosyası (`<tarih>_kapsam.damga`)

Taban dosyasının adındaki tarih yalnız addır. Gölge kurucusu (`scripts/db/golge-kur.mjs`) sonraki migration seçimini kapsam dosyası varsa damgaya göre (`damga > kapsam`) yapar, yoksa ad tarihine göre. Adı bugünden ileri verilen taban (2026-12-27, ALT-458) 26-27 Aralık damgalı migration'ı "tabandan önce" sayıp atlatırdı. Kapsam dosyasının ilk satırı tabanın içerdiği son migration damgasıdır (14 hane). Bekçi: `golge-kurucu.test.ts` (INV-GOLGE-1, KAPSAM maddeleri).
