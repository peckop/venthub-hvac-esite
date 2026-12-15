# ALT-311: finans tablolarında denetim izi sızıntısı, `gizle` yönergesi (15 Aralık 2026)

> Kart: ALT-311. Sahip: ALTYAPI. Durum: TASLAK, plan-challenger çürütmesinden önce. Bu belge plandır; migration, test ve betik YAZILMADI.
> Taban: `151223e21` (ERP-1b master'da, prod'da uygulandı). Dal: `altyapi/alt311-finans-denetim`.
> YÖNTEM: tek şerit, elle. Bölünecek bağımsız parça yok (tek migration + tek test zinciri). Migration planı olduğu için plan-challenger zorunlu.
> KAYNAK/CETVEL: aşağıdaki "Yöneten cetveller" tablosu. Yeni cetvel yazılmaz; `denetim-izi-standard.md`'ye §9 satırı girer (sahibi ALTYAPI).
> ÖNCEKİ ÇALIŞMA (15 Aralık, beş yer arandı): **Kanban** ALT-311 kartı (OPS kararı notu 12:31: seçenek 2) ve ALT-310 (canlı kapı `KAPSAM` 9 ERP tablosu, backlog, aynı tablolara dokunur), OPS-751 (ERP-1b birleştirme);
> **git** `git log --all --grep=ALT-311` ve `git grep "gizle:"` (supabase, scripts, docs) boş: bu işin önceki denemesi yok; **docs/plans** `erp-1b-sema-plani-2026-12-15.md` §8.1 (`:432` finans değerlerinin açık yazılmasını kabul etti; bu plan o kabulü geri alır) ve §16 (uygulama sapmaları);
> **docs/audits** `git grep ALT-311` boş; **sage** `memory_search` ("denetim_izi_maskeli_yaz finans cari_finans denetim izi maske") ilgili kayıt döndürmedi; **Linear arşivi** aranmadı (donuk, karar 324). Defter: ölçülmedi.
> Kaynak kod: `supabase/migrations/20261215130000_erp1b_cari_proje_yer.sql` (`denetim_izi_maskeli_yaz` `:330-476`).

## 1. Sorun ve ölçüm

`cari_finans` (`:641`) ve `cari_teminat` (`:839`) maskesiz `denetim_izi_yaz()` kullanır: INSERT ve DELETE'te tüm satır, UPDATE'te değişen kolonun eski ve yeni değeri `admin_audit_log`'a AÇIK yazılır. Aynı tablolara istemci grant'i yoktur ve okuma yalnız yetkili RPC'dendir; denetim izi bu kapının yanından geçen ikinci okuma yoludur.

Okuma politikası `admin_audit_log_select_v2`: `((tenant_id = jwt_tenant_id()) AND is_admin_user())` (prod `pg_policies.qual`, 15 Aralık ölçüldü). İki kapı aynı soruya iki kaynaktan cevap verir:

| Kapı | Rolü nereden okur | Kaynak |
|---|---|---|
| Finans RPC'leri (`erp_yetki_k`) | `kullanici_rol` satırı varsa o rol, yoksa `user_profiles.role`; modül ve eylem `tenant_roles`'tan | ERP-1a başlığı `:31-36` |
| Denetim izi okuması (`is_admin_user`) | JWT `user_role` ya da `app_metadata.user_role` claim'i | `rls-yetki-karari-standard.md` §9 |

Sonuç: ERP-1b planındaki "denetim izi okuyucusu finans okuma kapısının alt kümesidir" kabulü (`erp-1b-sema-plani-2026-12-15.md:432`) iki yoldan bozulur: (a) bayat token (rolü düşürülmüş admin, §9 penceresi); (b) claim `admin` iken `kullanici_rol` ile daha düşük bir firma rolü atanmış kullanıcı. İkisinde RPC 42501 verir, denetim satırı okunur. (a) için §9 ölçümü vardır; (b) yalnız kod okumasıdır, canlıda ölçülmedi (gölge kolu §7'de ölçer).

Kardeş durum: `cari_banka` tetiğinde yalnız IBAN maskeli (`:803`); banka adı ve şube açık.

## 2. OPS kararı (kesin) ve sınırı

1. İki tablonun denetimi `denetim_izi_maskeli_yaz` ile yapılır. Finans değeri taşıyan kolonun DEĞERİ denetime hiç yazılmaz; yazılan: alan adı, değişti mi, eski ve yeni değerin dolu olup olmadığı. Açık bırakılan finans değeri yok. Yeni sayısal maske biçimi yok. Değer gerekirse finans yetkili RPC'den okunur.
2. Okuma politikası DEĞİŞMEZ (`admin_audit_log_select_v2`, `is_admin_user()`): bu planda `admin_audit_log` politikasına, yetkisine ya da tetiğine dokunulmaz.
3. Kapsam dışı (adıyla): `cari_yetkili` (ad, tel, e-posta), `cari_adres` (adres) ve `cari` (`fatura_eposta`, `unvan`) açık yazılmaya devam eder; bunlar kişisel veridir, finans değildir ve saklama kararı OPS-748 bekler (ERP-1b planı `:433` d). OPS'a soru: Q6.

## 3. Kolon envanteri

Karar sözlüğü: **açık** · **maske ilk4_son4** · **maske son4** · **gizle** (= `{"dolu": bool}`). Öneri ilkesi: kimlik, kiracı, tarih damgası ve yapı bayrağı açık; finans değeri taşıyan her kolon gizle. `updated_at` UPDATE farkında zaten atlanır (`v_atla`), INSERT ve DELETE'te açıktır (iyimser kilit belirteci, finans değeri değil).

**cari_finans** (`:603-628`)

| Kolon | Karar | Gerekçe |
|---|---|---|
| `id`, `tenant_id`, `cari_id` | açık | Kimlik ve kiracı; `row_pk` ve süzgeç buna dayanır. |
| `vade_gun` | gizle | Sayı; müşteriye tanınan vade. |
| `odeme` | gizle (Q3) | Ödeme türü de ticari koşuldur; yalnız finans yetkilisinin görmesi gereken bilgi. |
| `risk_limiti` | gizle | Tutar. |
| `blokaj` | gizle | Finans durumu; `not null` olduğundan `dolu` hep true, bilgiyi `blokaj_degisti` taşır (kim, ne zaman korunur). |
| `blokaj_neden` | gizle | Serbest metin, risk gerekçesi; `dolu` yeter. |
| `muhasebe_kodu` | gizle | Muhasebe hesabı; `muhasebe.gor` kapısındaki alan. |
| `tevkifat` | gizle | Vergi uygulaması; finans alanı. |
| `created_at`, `updated_at` | açık | Tarih damgası. |

**cari_teminat** (`:807-825`)

| Kolon | Karar | Gerekçe |
|---|---|---|
| `id`, `tenant_id`, `cari_id` | açık | Kimlik ve kiracı. |
| `tur` | gizle (Q3) | Teminat türü (çek, senet, mektup, nakit, ipotek) ticari koşuldur. |
| `tutar` | gizle | Tutar. |
| `para` | gizle (Q3) | Tutarın birimi; tutarla birlikte anlam taşır. |
| `vade` | gizle | Tarih; OPS kararı tarih alanlarını da kapsar. |
| `aciklama` | gizle | Serbest metin; içine tutar ya da IBAN yazılabilir (ERP-1b planı `:433` c). |
| `created_at`, `updated_at` | açık | Tarih damgası. |

**cari_banka** (`:768-788`)

| Kolon | Karar | Gerekçe |
|---|---|---|
| `id`, `tenant_id`, `cari_id` | açık | Kimlik ve kiracı. |
| `banka` | gizle (Q1) | Carinin hangi bankayla çalıştığı finans bilgisidir; tablo finans sınıfındadır. |
| `sube` | gizle (Q1) | Aynı gerekçe. |
| `iban` | maske ilk4_son4 (DEĞİŞMEZ, Q2) | OPS 15 Aralık kararı ve "yeni maske yok" ile tutarlı; bu işte dokunulmaz. |
| `para` | gizle (Q3) | Hesap para birimi; düşük değerli (üç değer) ama "geri kalan her finans kolonu" ilkesine uyar. |
| `birincil` | açık | Yapı bayrağı (hangi satırın birincil olduğu); tutar ya da hesap değeri taşımaz. |
| `created_at`, `updated_at` | açık | Tarih damgası. |

Toplam yeni gizle: cari_finans 7, cari_teminat 5, cari_banka 3 (+ mevcut iban maskesi).

## 4. OPS'a sorular (tartışmalı kararlar)

| No | Soru | Önerim |
|---|---|---|
| Q1 | `cari_banka.banka` ve `sube` gizlensin mi? | Evet. Kaybı: banka değişikliğinin eski-yeni değeri; `banka_degisti` kalır. |
| Q2 | `iban` ilk4_son4 maskede mi kalsın, gizleye mi çekilsin? | Kalsın (daha önce karar verilmiş, ilk 4 ve son 4 hesap kimliğini tek başına açmaz). Gizle istenirse tek satır değişir. |
| Q3 | Ödeme türü (`odeme`), teminat türü (`tur`) ve para birimleri (`para`, iki tablo) gizlensin mi, açık mı kalsın? | Gizlensin: "finans değeri açık yazılmaz" ilkesini bozmadan okunabilir tek tutarlı çizgi; kaybı yalnız tür değişikliğinin eski-yeni değeri. |
| Q4 | Gelecekte bu tablolara eklenecek kolon ne olsun: kara liste (`gizle`, OPS kararı) mı, yoksa ters (yalnız açık listelenen yazılır) mı? | `gizle` kalsın; bunun açığını kolon envanteri kapısı kapatır (§6, K16-10): sınıflandırılmamış yeni kolon CI'da kırmızı. |
| Q5 | Eski değer geçmişi (risk limiti X'ten Y'ye) gerekli mi? | Bu planda yok: gizle ile eski değer hiçbir yerde saklanmaz. Gerekirse finans sınıfı (RPC'den okunan) ayrı geçmiş tablosu ayrı karttır. |
| Q6 | `cari_yetkili`, `cari_adres`, `cari.fatura_eposta` kişisel veri denetime açık yazılıyor; ayrı karta alınsın mı? | Evet, ayrı kart; OPS-748 ile birlikte. |

## 5. Mekanizma: `gizle:<kolon>`

`create or replace function public.denetim_izi_maskeli_yaz()`. Mevcut sözleşme (`atla:`, `yontem:iste`, `request.headers`, `row_pk`, tenant, `comment`, no-op UPDATE elemesi) AYNEN kalır; eklenenler:

| No | Kural |
|---|---|
| G1 | Ayrıştırma `elsif v_arg like 'gizle:%'` kolu: kalan metin kolon adı. Boş ad, aynı kolonun iki kez gizlenmesi, aynı kolonun hem `maske:` hem `gizle:` olması 22023. Bilinmeyen yönerge zaten 22023 (`:370-372` kolu). |
| G2 | Satırda olmayan kolon 22023: `:400-406` döngüsü `v_maske` anahtarlarına ek olarak `v_gizle` dizisini de gezer. |
| G3 | Yazılan değer: `before`/`after` içinde gizle kolonu yerine `{"dolu": bool}`. `dolu` = ham değer SQL NULL ya da JSON null DEĞİL ve (metinse) boşluktan ibaret DEĞİL. Boolean `false` dolu sayılır (`blokaj` için bilgi taşımaz, kasıtlı). INSERT ve DELETE'te tüm satır, UPDATE'te yalnız değişen kolonlar (mevcut kural). |
| G4 | Fark HAM değerde hesaplanır: `:440`'taki `(v_yeni -> k) is distinct from (v_eski -> k)` ifadesi aynen; yazılan maskeli kopyadır. UPDATE'te gizle kolonu için `<kolon>_degisti: true` HER değişimde `after`'a yazılır (maske kolonundaki "yalnız maskeler eşitse" koşulu gizle'de yoktur: `dolu` iki yanda aynı çıkabilir). Emsal: `vergi_no_degisti`, `iban_degisti`. |
| G5 | JSON null tuzağı: değer `jsonb_build_object('dolu', coalesce(<dolu>, false))` ile kurulur; `jsonb_set` üçüncü argümanı hiçbir zaman SQL NULL olmaz. `INSERT` için `v_eski`, `DELETE` için `v_yeni` NULL korumaları (`:414`, `:421`) aynen. |
| G6 | `gizle` kolonu `v_atla` ile çakışırsa (ör. `updated_at`) 22023 (atla ve gizle birbirini susturmasın). |
| G7 | Hata yakalayıcı YOK (fail-closed, `denetim-izi-standard.md` §4); gövdede ve yorumda `exception when` sözcük çifti geçmez (canlı kapı `prosrc` düz metnini tarar). |
| G8 | `security definer`, `set search_path = ''` yeniden yazılır (`create or replace` bunları yazmazsan DÜŞÜRÜR: `security definer` düşerse fonksiyon INVOKER olur). `revoke all ... from public, anon, authenticated, service_role` ve `comment on function` yeniden yazılır. |
| G9 | Koşul ifadesi `v_gizle @> array[v_anahtar]` biçiminde yazılır (`protect-config` kancası SQL'de `any` sözcüğünü bloklar). |

`denetim_izi_yaz()` gövdesine DOKUNULMAZ (md5 `b46118fdcbb66253848410facd94e394`, prod'da yeniden ölçüldü, değişmedi).

## 6. Yeni migration, tetik değişimi, geri alma

Dosya (14 haneli damga, INV-MIGRATION-2): `supabase/migrations/20261215150000_alt311_finans_denetim_gizle.sql`. ERP-1b dosyası DEĞİŞMEZ: prod defteri (`public._migration_ledger`) dosyayı ADIYLA tutar (ölçüldü: `…130000` 12:26:36 UTC, `…130100` 12:26:39 UTC), uygulanmış dosyayı düzenlemek depoyu prod'dan ayırır. Damga merge anında defterdeki son adın üstünde olmalı; değilse yeniden numaralanır. Ad `_erp1b_cari_proje_yer.sql`, `_erp1b_anonimlestirme_govde.sql` ya da `_kvkk_` ile BİTMEZ/İÇERMEZ (mevcut testlerin dosya seçicisi son ek eşler).

İçerik, `begin; ... commit;` (INV-MIGRATION-1), `lock_timeout 5s`, `statement_timeout 60s` (M1 kalıbı):
1. `create or replace function public.denetim_izi_maskeli_yaz()` (§5).
2. `drop trigger if exists` + `create trigger`: `denetim_izi_cari_finans` (7 gizle), `denetim_izi_cari_teminat` (5 gizle), `denetim_izi_cari_banka` (`maske:iban=ilk4_son4` + 3 gizle). `cari` tetiği DEĞİŞMEZ. Tek işlemde: açık pencere yok. Yeni tablo, kolon ya da fonksiyon imzası yok: `database.types.ts` etkilenmez (tip takibi: yok).
3. Dosya sonunda `do $guard$`: dört denetim tetiği var ve her tabloda YALNIZ BİR `denetim_izi*` tetiği; tetik fonksiyonu `denetim_izi_maskeli_yaz`; `tgargs` beklenen gizle ve maske listesi; fonksiyon `prosecdef` true ve `proconfig` `search_path=""`; `prosrc`'de hata yakalayıcı yok; EXECUTE `public`, `anon`, `authenticated`, `service_role` için kapalı. Ayrıca finans denetim satırı sayısı `raise warning` ile basılır (engellemez: §7).
4. Geri alma: `scripts/db/geri-alma/20261215150000_alt311_finans_denetim_gizle.geri-al.sql`. M1 gövdesine BİREBİR döner (md5 `026f192e67cdf747fe25c172dc33c7f9`, `\r` silinmiş, M1 dosyasından da prod'dan da aynı çıktı), üç tetik eski hâline (`cari_finans`, `cari_teminat`: `denetim_izi_yaz()`; `cari_banka`: `maske:iban=ilk4_son4`). Geri alma bir GÜVENLİK GERİLEMESİDİR (finans değeri yeniden açık yazılır): açık onay bayrağı olmadan reddeder (M1 geri alma emsali: veri varken onaysız reddeder). SIRA: `geri3 → geri2 → geri1`; `geri1` yeni bir ön-guard alır (gövde `gizle:` içeriyorsa önce M3 geri alınır), çünkü `geri1` fonksiyonu ve tabloları düşürür ve `geri3` onlardan sonra koşamaz.
5. Birleştirme: migration'lı PR, kural 13: yalnız Recep onayıyla; PR açıklamasında `⚠ MIGRATION İÇERİR` satırı. Taban: `migration-safety-standard.md` "Şema tabanı" maddesi salt tanım değişikliğini de kapsar; `sema-tabani-uret.yml` aynı gün koşturulur (M1 sonrası taban tazelenip tazelenmediği ölçülmedi).

## 7. Geçmiş satırlar (prod, salt SELECT, 15 Aralık 2026, son denetim satırı 12:40:22 UTC'den sonra)

| Sorgu | Sonuç |
|---|---|
| `count(*)` `cari_finans` / `cari_teminat` / `cari_banka` / `cari` | 0 / 0 / 0 / 0 |
| `admin_audit_log` `table_name in (cari, cari_finans, cari_teminat, cari_banka, cari_yetkili, cari_adres, yer, proje, proje_yer)` | **0** |
| `admin_audit_log` toplam | 10941 |
| Canlı denetim tetikleri | `denetim_izi_cari` → maskeli `maske:vergi_no=son4`; `_cari_banka` → maskeli `maske:iban=ilk4_son4`; `_cari_finans`, `_cari_teminat` → `denetim_izi_yaz` (plan ile aynı) |
| `denetim_izi_maskeli_yaz` `md5(prosrc)` | `026f192e67cdf747fe25c172dc33c7f9` = M1 dosya gövdesi |

Hüküm: bu tablolarda ve denetim izinde veri YOK; geriye dönük temizlik gerekmez. Sızıntı hiç gerçekleşmedi.

İki koşul: (1) bu SELECT'ler migration birleşmeden hemen önce YENİDEN koşulur (M1 12:26 UTC'den beri tablolar açıktır); (2) sıfır değilse §4 temizlik dalı açılır, migration yine de uygulanır (engelleme kararı: tetik değişimi sızıntıyı durdurur, bekleyen satırlar ayrı karardır; migration'ın pipeline'ı bir içerik sorusu yüzünden bloklaması zararı büyütür).

Sıfır DEĞİLSE seçenekler (ölçüldü: mekanizma var, uygulanmaz):

| Seçenek | Ölçüm | Hüküm |
|---|---|---|
| Bırak | Değerler `is_admin_user()` okuyucusuna açık kalır | Reddedilir |
| `UPDATE admin_audit_log` ile maskele (`gizle` kolonları `{"dolu": b}`) | `admin_audit_log`'da UPDATE'i engelleyen tek tetik `admin_audit_log_cagiran_kapisi_tg` ve yalnız `cagiran_kaynak`'a bakar; `authenticated` için UPDATE politikası yok, `service_role` ve tablo sahibi yazabilir | Mümkün. Ama `denetim-izi-standard.md` §3.1: sahip rolüyle yazım Recep kapısıdır; §6.1: geriye dönük satır imal edilmez (maskeleme imal değil, kanıt azaltmadır, yine de Recep kararı). Betik hazırlanır, koşmaz |
| `DELETE` | Kanıtı yok eder | Yasak |

Not (bilgi): `admin_audit_log` tablo yetkisi geniştir (`anon` dahil INSERT/UPDATE/DELETE/TRUNCATE, 15 Aralık ölçüldü); satır erişimini RLS daraltır, TRUNCATE ise `denetim-izi-standard.md` §3.1'de adıyla bilinen sınırdır. Bu planın konusu değil.

## 8. Test ve kapı değişiklikleri (dosya:satır)

Temel gerçek: M1 dosyası değişmediğinden M1'i sabitleyen metin testleri KIRILMAZ; kırılanlar zinciri SON HÂL olarak okuyan gölge satırlarıdır. Kullanıcı listesindeki üç sabitleme için ölçüm:

| Sabitleme | Durum | Yapılacak |
|---|---|---|
| `erp1b-cari-proje.test.ts:296-306` `DENETIM_TETIKLERI`, `:553-559` karşılaştırma | M1 metnini okur (`migrasyon('_erp1b_cari_proje_yer.sql')`); kırılmaz | Yoruma "ilk hâl; son hâl ALT-311 testinde" notu; test değişmez |
| `erp1b_cari_proje.sql:1351-1353` (2318) | Gölge DB'de zincir SON HÂLİ ölçer; M3 sonrası `finans`/`teminat` tetikleri `denetim_izi_maskeli_yaz` olur: KIRILIR | Beklenen dize dört maskeli tetiğe güncellenir |
| `anon-definer-yetki.test.ts:412` maskeli DEFINER, `:416-418` (21 fonksiyon), `:435-442` | Zincirin son hâlini okur; M3 yeni fonksiyon eklemez (21 sabit), ACL ve `security definer` yeniden yazılır: kırılmaz | Değişmez. Bu dosyada maskeli gövde için md5 sabitlemesi YOK (yalnız `denetim_izi_yaz` kapalılığı `:444-448`) |

Gerçekte kırılan ve değişenler:

| Dosya:satır | Neden | Değişiklik |
|---|---|---|
| `scripts/db/checks/erp1b_cari_proje.sql:1331-1334` (2311, 2312) | `after ->> 'banka'` ile işaretçi arar ('Null IBAN', 'Kisa IBAN'); banka gizlenince kaybolur | İşaretçi `row_pk` (RPC dönüşündeki id) ya da `cari_id` + `iban` ile yeniden kurulur |
| `scripts/db/checks/erp1b_cari_proje.sql` (yeni K16, `26xx`) | M3 davranışı | Aşağıdaki 14 kol |
| `src/__tests__/conformance/erp1b-cari-proje-pg.test.ts:48-58` GOREL | m3, geri3 | İki giriş; `:296` `Sabotaj.dosya` birliği `'m3'`, `:285` katalog `m3` |
| aynı dosya `:712-714`, `:754-755`, `:883-884`, `:893-894`, `:903-904`, `:916-918`, `:930-951`, `:959-960`, `:972-973`, `:994-995`, `:1013-1014` | Zincir uygulamaları m1+m2 | m3 eklenir (tek `zincirUygula(c)` yardımcısı tercih edilir); geri alma sırası geri3 → geri2 → geri1 (`:928-951`) |
| aynı dosya `:448-452`, `:459-473`, `:474-479` (banka tetiği maskesiz, fail-open, no-op elemesi) | M1 sabotajları M3 tarafından ÖRTÜLÜR (banka tetiği ve gövde yeniden yaratılıyor): sabotaj uygulanır, betik yine yeşil | `dosya: 'm3'`'e taşınır ve M3 metnine göre yeniden yazılır; `cari` tetiği sabotajı (`:453-458`) M1'de kalır |
| aynı dosya `:281`, `:21-28` | Kol sayısı tabanı ve başlık | Taban yükseltilir; başlık metni güncellenir |
| `.github/workflows/siparis-tetik-pg.yml:59-60` ve `:77-78` | `paths` listesi geri alma dosyasını sayar | `…150000…geri-al.sql` iki blokta eklenir; `:39` yorumundaki "386 kol" güncellenir |
| `src/__tests__/conformance/siparis-tetik-pg-is-akisi.test.ts:39-41` | yml `paths` listesini pinler | Yeni geri alma yolu eklenir |
| `scripts/db/geri-alma/20261215130000_erp1b_cari_proje_yer.geri-al.sql` (başı) | Sıra guard'ı | Gövde `gizle:` içeriyorsa reddeder (§6.4) |
| YENİ `src/__tests__/conformance/alt311-finans-denetim-migration.test.ts` | M3 metin bekçisi (veritabanı gerekmez) | Tetik argümanları aynen, `exception when` yok (gövde ve yorum), `search_path = ''`, `security definer`, revoke, geri alma md5, KOLON ENVANTERİ (M1'deki üç tablonun kolonları ayrıştırılır; her kolon açık sabit listede ya da gizle/maske kümesinde), sabotajlar |
| `docs/standards/denetim-izi-standard.md` yeni §9; `docs/plans/erp-1b-sema-plani-2026-12-15.md:432` | Cetvel ve plan düzeltmesi | §9: `gizle` sözleşmesi ve finans sınıfı tablolarda zorunluluk; `:432`'ye "DÜZELTME (ALT-311)" notu |

Yeni test dosyası eklenince test haritasının (`scripts/ci/test-haritasi-uret.cjs`) yenilenmesi ve dosyanın `git add` edilmesi gerekip gerekmediği uygulamada ölçülür (`test-haritasi.json`'da ERP-1b adı geçmiyor).

### Yeni gölge kolları (K16, `26xx`), her biri `0 IHLAL` ile biter

1. `cari_finans` tohum INSERT satırı: yedi gizle kolonu `{"dolu": b}`; `id`, `tenant_id`, `cari_id` açık.
2. `cari_finans_yaz` ile canary değerler (ör. `risk_limiti` 7654321.1234, ayırt edici `blokaj_neden`, `muhasebe_kodu`, `tevkifat`): UPDATE satırında kolonlar `{"dolu": true}`, `<kolon>_degisti = true`, eski değer `{"dolu": b}`.
3. Ham canary değerler (tutar, vade, risk, metinler, banka adı, şube) `before::text || after::text` içinde HİÇBİR denetim satırında yok (2304 ve 2310 kalıbı).
4. **Rolü düşürülmüş admin** (kartın KANIT ölçütü): claim `user_role=admin` iken (a) `user_profiles.role` düşürülmüş, (b) `kullanici_rol` = `sales`; `cari_finans_oku` 42501 verir, `admin_audit_log` satırını okur ve satırda finans değeri YOK, yalnız `dolu` ve `_degisti`. Bu kol §1'deki iki yolu da ilk kez davranışla ölçer. Kartın sabotaj ölçütü: `cari_finans` tetiği `denetim_izi_yaz()`'a döndürülünce bu kol kırmızı olmalı.
5. No-op UPDATE (yalnız `updated_at`) satır yazmaz (2307 kalıbı, `cari_finans` üzerinde).
6. DELETE (cari silinince CASCADE) satırında `before` gizli.
7. `cari_teminat` INSERT, UPDATE, DELETE: beş kolon gizli.
8. `cari_banka`: `banka`, `sube`, `para` gizli; `iban` hâlâ `TR33******************1326` (2309 korunur); `birincil` açık.
9. `gizle` hata kolları (2314 kalıbı): satırda olmayan kolon, boş ad (`gizle:`), `gizle` (iki noktasız), aynı kolon iki kez, `maske`+`gizle` çakışması, `atla`+`gizle` çakışması: hepsi 22023; geçerli bildirim KABUL.
10. **Kolon envanteri**: üç tablonun `pg_attribute` kolonları = (sabit açık liste) ∪ (`tgargs` gizle/maske kümesi); yeni, sınıflandırılmamış kolon kırmızı.
11. Tetik envanteri (2318): her finans tablosunda YALNIZ BİR denetim tetiği, fonksiyonu `denetim_izi_maskeli_yaz`; dokuz tablonun hepsinde denetim tetiği (2319 kalır).
12. FAIL-CLOSED: `admin_audit_log` reddederse `cari_finans` yazımı düşer (2315 ve 2316 kalıbı).
13. ACL: maskeli yazıcıda `public`, `anon`, `authenticated`, `service_role` EXECUTE yok; `denetim_izi_yaz` md5 `b46118fd…` (2313) değişmedi.
14. K13 idempotency: M3 ikinci kez uygulanır, durum özeti değişmez.

Sabotajlar (before-proof, her biri beklenen sebepten kırmızı): `cari_finans` tetiği `denetim_izi_yaz()`'a döner; bir gizle argümanı düşer (`risk_limiti`); fonksiyon `dolu` yerine ham değer yazar; `_degisti` düşer; bilinmeyen gizle kolonu sessiz geçer; hata yakalayıcı eklenir; `security definer` düşer; `cari_teminat`'a ikinci denetim tetiği eklenir; geri alma sonrası md5 sapar. Yeni kapının kırmızı verdiği, bilerek bozulmuş girdiyle görülür ve yalnız çalışma ağacında yapılır, sha256 ile geri alınır.

Yerelde koşulacaklar: yeni metin testi, `erp1b-cari-proje.test.ts`, `anon-definer-yetki.test.ts`, `siparis-tetik-pg-is-akisi.test.ts`. PG davranış testi `VENTHUB_TEST_PG_URL` ister; yerel Postgres varlığı ölçülmedi, yoksa CI.

## 9. CI

Yeni adım EKLENMEZ: mevcut "ERP-1b cari, yer ve proje davranisi testi" adımı (`siparis-tetik-pg.yml:154-156`) genişler. Sebep: gölge betik zincirin son hâlini ölçer ve M3 bu zincirin parçasıdır; ayrı adım ikinci bir şablon veritabanı ve ikinci taban kurulumu demektir. `paths` süzgeci `supabase/migrations/**` içerdiğinden M3 adımı zaten tetikler; yalnız geri alma yolu eklenir (§8).

## 10. Okuyucu etkisi

`src/views/admin/AuditLogTableBody.tsx:46-47` `before` ve `after` kolonlarını `unknown` olarak çeker; `:248` `JsonDiffViewer` anahtarları gezer, nesne değeri `JSON.stringify` ile yazar (`src/components/admin/JsonDiffViewer.tsx:19-24`): `{"dolu":true}` olduğu gibi görünür, KIRILMAZ. Görünüm sınırı: UPDATE'te gizle kolonu eski ve yeni tarafta aynı nesne olduğundan satır "değişmedi" gibi gri çizilir; değişim `<kolon>_degisti: true` satırında (`after` tarafında, "eklendi" etiketiyle) görünür. `resourceSearchers.ts:188-203` (`searchAudit`) yalnız `table_name`, `row_pk`, `comment` süzer ve gösterir: değer taşımaz, etkilenmez; `:57` arama aynı üç alanda. CSV dışa aktarım (`:121-131`) `before` ve `after`'ı hiç yazmaz. Okuyucu kodu değişmez. İsteğe bağlı iyileştirme (`<kolon>_degisti`'yi alanın yanında göstermek, `dolu` için TR/EN etiket): ADMIN şeridinin alanı (`docs/roller/ADMIN.md:16`: `src/views/admin/**`, `src/components/admin/**`); bu işte yazılmaz, istenirse ADMIN'e ayrı iş.

## 11. Cetvel eşlemesi

| Cetvel | Bu işe bağı | Sonuç |
|---|---|---|
| `migration-safety-standard.md` | Atomik (INV-MIGRATION-1), 14 hane, tip ve taban maddesi, kural 13, preflight | Yıkıcı değil (DROP yalnız tetik, tablo ve kolon değil); preflight süpürme 2 (DB içi kod): `denetim_izi_maskeli_yaz`'ı çağıran tek yüzey tetikler; M3 uygulamada tekrar ölçer. Tip: değişmez. Taban: aynı gün (§6.5) |
| `denetim-izi-standard.md` | §1 iz düşer; §4 fail-closed; §6.1 geriye dönük satır imal edilmez; §3.1 sahip rolüyle yazım Recep kapısı; §7.1 kapsam | İz düşmeye devam eder (`dolu` ve `_degisti`), fail-closed korunur, geçmiş satır sıfır, temizlik gerekirse Recep kapısı; §9 eklenir. Canlı kapı (`denetim-izi-tetik-kapisi.mjs`, KAPSAM 11 tablo) cari tabloları görmez: bu plan apply-anı guard'ı ve CI ile örter; kapı kapsamı ALT-310'dadır. ALT-310'a not: kapı `tgargs`'taki `gizle:` listesini de sorgulamalı (tetik fonksiyonu doğru olup argüman düşerse finans değeri yine açık yazılır) |
| `rls-yetki-karari-standard.md` | §1 yetki kararı `is_admin_user()`; §9 bayat rol penceresi; §10 hata kodları | Okuma politikası DEĞİŞMEZ (OPS). §9 penceresi kapanmaz; bu plan pencerenin finans değeri sızdırmasını kapatır. §10 tablosuna satır girmez: M3 RPC eklemez; tetikteki 22023 yapılandırma hatasıdır, kullanıcı girdisi değil (§10 kapsam dışı 3) |
| `legal-compliance-standard.md` §6 | Yeni yasal taahhüt sicile satır; mekanizma kaldırılırsa sicil 🔴 | Ölçüm: `src/views/legal/components/tr/{KvkkContent,PrivacyPolicyContent}.tsx` denetim izinin içeriği için taahhüt vermez (KVKK `:96` genel rol bazlı erişim; Gizlilik `:69` "erişim kayıtlarının tutulması", korunur). Yeni taahhüt yok, kaldırılan mekanizma yok: §1 sicile satır GİRMEZ. İlke §3.5 madde 6 (denetim izinde veri minimizasyonu) ile uyumludur; şahıs carinin banka bilgisi kişisel veri olabilir. Hukukçu görüşünün yerine geçmez |

## 12. Riskler ve ölçülmeyenler

| Risk ya da boşluk | Durum |
|---|---|
| Eski değer kaybı kalıcıdır: finans alanının önceki değeri artık hiçbir yerde yok | Kabul (OPS kararı); Q5 |
| M1 ile M3 arasındaki pencere: M1 12:26 UTC'den beri tablolar açık | §7: sıfır ölçüldü, merge öncesi yeniden ölçülür |
| `create or replace` `security definer` ve `search_path`'i düşürür | G8, guard, metin testi, `anon-definer-yetki.test.ts:437` |
| Yeni finans kolonu sınıflandırılmadan eklenir: sessizce açık yazılır | K16-10 kolon envanteri; Q4 |
| Postgres sunucu günlüğü CHECK ihlalinde satır değerini yazabilir (örn. `tutar`) | ERP-1b planı `:433` a kabulü aynen geçerli, bu planın dışında |
| Serbest metin kolonlarına yazılan tutar ya da IBAN | `gizle` hepsini kapatır; açık kalan serbest metin yok (`cari.aciklama` hariç: `cari` kapsam dışı) |
| `cari.para` ve diğer `cari` kolonları açık | Finans değeri değil; bilgi |
| Canlı kapı `KAPSAM` cari tabloları görmez | ALT-310 (backlog); `gizle:` argüman sorgusu ona not (§11) |
| Gölge DB davranışı gerçek Supabase değil (RLS taklit, `auth.uid()` claim) | ERP-1b pg testi sınırları (1)-(5) aynen |
| Yerel PG: ALT-307 geçici PostgreSQL 17.4 kümesiyle koştu, CI `postgres:16` (ERP-1b planı §16 madde 5) | Bu çalışma kopyasında yerel küme ölçülmedi; yoksa K16 yalnız CI'da koşar |
| Depo döküm kapısı R2 (`INV-DEPO-DOKUM-1`): `.sql` veri ifadesinde kişisel alan (`vergi_no`, `tckn`, `iban`, `customer_name`) dolu dize literal'i kırmızı; kapı itme öncesi iki kipte koşar (ağaç ve `--yeni-nesneler`, geçmişteki ihlalli blob'u sonradan düzeltme silmez) | K16 fixture'ı ERP-1b emsaliyle `INSERT ... SELECT` ve `pg_temp.s_sayi`/`s_iban` yardımcılarıyla, kişisel kolon öğesinde dize yok; ilk commit'ten temiz yazılır (ERP-1b planı §16 madde 11). Banka ve şube adı bu listede değildir ama canary olarak ayırt edici yapay metin kullanılır |
| §1(b) (claim admin, `kullanici_rol` düşük) canlıda ölçülmedi | K16-4 ölçer |
| plan-challenger çürütmesi | Yapılmadı; bu taslaktan sonra |

## 13. Uygulama sırası

1. Q1-Q3 cevabı (OPS); Q4-Q6 bilgi. 2. plan-challenger. 3. M3 + geri alma + `geri1` ön-guard. 4. K16 ve 2311/2312/2318 uyarlaması. 5. pg testi zinciri, sabotajlar. 6. Yeni metin testi, cetvel §9, plan düzeltme notu. 7. Yerel ilgili testler. 8. PR (`Kanban: ALT-311`, tip takibi: yok, MIGRATION satırı); ayrı küçük PR, ERP-2a'dan ÖNCE birleşir (OPS notu 15 Aralık 11:42: ERP-2a aynı tablolara dokunur). 9. Merge öncesi §7 SELECT'leri yeniden; Recep onayı (kural 13); merge sonrası aynı gün taban.
