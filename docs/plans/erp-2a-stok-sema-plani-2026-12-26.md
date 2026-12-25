# ERP-2a — Stok şema planı v2 (KTL-349, 26 Aralık 2026)

Yöneten cetveller: `migration-safety-standard.md`, `docs/plans/k19-stok-tek-kaynak-2026-12-14.md` (K19 kuralı, Adım A ve Adım B yükümlülükleri F6-F15), `pim-hatti-standard.md` (kolon sahipliği, satır 64), `docs/plans/erp-1b-sema-plani-2026-12-15.md`, `yeni-site-sayfa-yapim-standard.md`. Stok için ayrı bir cetvel yoktur; bu plan K19 §3 Adım B'nin 2a parçasıdır.
Girdi: `KATALOG-ERP-veri-modeli-farki-2026-12-26.md` (KTL-348), `KATALOG-ERP-stok-sartname-2026-12-26.md` (KTL-346 v2, D1-D6). Çürütme raporu: `KATALOG-ERP-2a-curutme-2026-12-26.md` (notlar klasörü; 25 bulgu, hüküm BLOK).
Durum: **v2.1: ilk tur bulguları (B1-B25) §11'de, ikinci tur bulguları (T1-T15, yalnız §15-§16 ve rezervasyon) §18'de kapatıldı; ALT-302 planıyla uzlaştırma (§16) OPS kararında.** İkinci turun temiz çıktığı iddia edilmez: T1 ve T2 yeni tasarım kararı gerektirdi, kapanışları §18'dedir ve üçüncü turda doğrulanmadı. SQL yazılmaz; bu belge adları, imzaları ve davranışı sabitler. Migration yazımı ve birleştirmesi Recep onayına bağlıdır (kural 13).

OPS kararları (26 Aralık): `suppliers` yerine `cari` + `katalog_model` (S1, T062'ye dokunulmaz); ondalıklı miktar ve ayarla eksi stok prototipte olduğu için sorulmaz; paket üçe bölünür: **2a stok**, 2b satınalma ve mal kabul, 2c ek maliyet ve çerçeve; her parça tek başına geri alınabilir.

## 1. Kapsam

2a şunları getirir: `depo`, `stok_depo_bakiye`, `stok_hareket`, `stok_hareket_seri`, `stok_rezervasyon`, `stok_sayim`, `stok_sayim_satir`; dönem kilidi işlevi; yazıcı ve istemci işlevleri; `katalog_model_stok` üzerinde tip değişimi ve iki ayar kolonu; "stokta" okuma işlevi ve var/yok tazeleme tetiği; stok yetki işlevi; sayaç türleri. 2a **satınalma, mal kabul, ek maliyet, çerçeve sözleşme, cari alanları ve ölçü birimi bağını içermez** (2b, 2c, ayrı kayıt).

Ekran karşılığı: stok şartnamesi A (ST-1..69) ve B (SB-0..27); D1-D6 korumaları §6'daki gibi kapanır.

## 2. Bugünkü durum (ölçüldü: KTL-348 ve çürütme, 26 Aralık; canlı şema, veri satırı okunmadı)

- `stok_hareket`, `depo`, `stok_rezervasyon`, `stok_sayim`, seri, dönem kilidi canlıda yok. `katalog_model_stok`: `stok_adedi integer not null default 0` + `katalog_model_stok_stok_adedi_ck (>= 0)`; panel yalnız `dusuk_stok_esigi`, `depo_yeri`, `barkod` yazar; `stok_hareket` etiketi kapıda tanımlı, etiketi kuran yok.
- **Yürürlükteki kapı gövdesi K19'un değil M1'indir** (`20261224233000_katalog_isle_atlama_m1.sql:29-60`: K19 etiket bloğu + M1 "panel kaynaklı modeli paket yazamaz" savunması). Tablo kuralı işlevi (`katalog_tablo_kurali`) `20261224160000_katalog_model_sira.sql:65-74` ile yeniden yazılmıştır. Yeni migration yalnız **canlı gövdeden türetilir**, eski migration gövdesinden değil (B1).
- `katalog_model_stok` okuma: yalnız `authenticated` yönetici politikası (`20261224220000`); yazma grant'i yalnız `service_role`.
- `birim_sozlugu(tenant_id, kod, ad_tr, ad_en, tam_sayi, pasif)` var, `durum` kolonu yok; katalog doğrulayıcı her FK ebeveyninde `durum` okur (M1:127, 146).
- Eski `inventory_movements`, `suppliers`, `purchase_orders`, `goods_receipts`, `cari` bugün 0 satır; yeni katalogda taşınacak stok verisi yok.

## 3. Tablolar ve kolonlar (SQL yok; tipler ve kısıtlar)

Ortak: `id uuid`, `tenant_id uuid not null`, `created_at`, `updated_at timestamptz not null`; her tabloda `unique (tenant_id, id)`, ilişkiler `(tenant_id, x_id)` bileşik anahtarıyla; miktar `numeric(14,3)` (stok.ts `Sayisal` ile hizalı, K19 F15), tutar `numeric(18,4)`. Kullanıcıya işaret eden kolonlar (`yapan`, `sayan_id`) **FK'siz** `uuid`'dir (kullanıcı silme/KVKK, değişmezlik tetiğiyle çakışmasın; B17) ve yazıcı bunların aynı kiracıdan olduğunu doğrular.

| Tablo | Kolonlar | Kısıtlar |
|---|---|---|
| `depo` | kod, ad, adres?, varsayilan bool, pasif bool | kod ve ad boş değil; `(tenant_id, kod)` tekil; en çok bir varsayılan (kısmi tekil indeks); varsayılan depo pasif olamaz (K15) |
| `stok_hareket` | `sira bigint` (identity, artan), kod, tarih date, tur (`giris`,`cikis`,`transfer`), neden (kapalı liste), model_id, depo_id, hedef_depo_id?, miktar, birim_maliyet?, para?, belge_tur?, belge_id?, belge_satir_id?, ters_hareket_id?, aciklama?, yapan?, istek_anahtari, istek_sira int | miktar > 0; hedef yalnız transferde ve kaynaktan farklı; `unique (tenant_id, ters_hareket_id)`; **`unique (tenant_id, istek_anahtari, istek_sira)`** (aynı istekte aynı modelin iki satırı meşrudur; B7); açılış tekilliği: kısmi tekil `(tenant_id, model_id, depo_id) where neden = 'acilis'` (B24); UPDATE, DELETE, TRUNCATE tetikle reddedilir |
| `stok_hareket_seri` | hareket_id, model_id, seri_no | `(hareket_id, seri_no)` tekil |
| `stok_depo_bakiye` | model_id, depo_id, miktar | `(tenant_id, model_id, depo_id)` tekil; **yalnız tetik yazar**; depo düzeyinde eksi denetimi ve satır kilidi buradadır (B10) |
| `stok_rezervasyon` | `sira bigint` (identity; §15.3), model_id, depo_id, miktar, kaynak_tur, kaynak_id?, bitis date?, durum (`aktif`,`dustu`,`kullanildi`), neden?, aciklama? | miktar > 0; kısmi tekil `(tenant_id, kaynak_tur, kaynak_id, model_id, depo_id) where durum = 'aktif'` (çok kalemli sipariş geçer; B7) |
| `stok_sayim` | kod, depo_id, tarih, durum (`acik`,`tamam`), kapsam (`depo`,`tur`,`secili`), kategori_id?, sayan_id?, plan_tarihi?, bitti? | durum ve kapsam kapalı liste |
| `stok_sayim_satir` | sayim_id, model_id, depo_id, sistem, sayilan?, son_hareket_sira bigint, acik bool | `(sayim_id, model_id)` tekil; kısmi tekil `(tenant_id, model_id, depo_id) where acik` (aynı modelde tek açık sayım; B9); sayilan >= 0 |

**`katalog_model_stok`:** `stok_adedi integer → numeric(14,3)`; `>= 0` kısıtı kalkar; yeni kolonlar `stok_takibi boolean not null default true`, `seri_takibi boolean not null default false`. **`birim_kod` bu pakette YOKTUR** (B2: FK doğrulayıcıyı düşürür, sözlük boş ve yazma yolu yok; ayrı kayıt). Sonuç: 2a'da ondalıklı miktar `numeric(14,3)` ile her modelde kabul edilir; birimden gelen tam sayı zorunluluğu birim bağlanınca gelir.
Hizmet ürünü (`stok_takibi=false`): hareket, rezervasyon ve sayım reddedilir.

## 4. İşlevler (imza düzeyi)

Tüm işlevler `SECURITY DEFINER`, boş `search_path`. Roller: `revoke all … from public, anon, authenticated, service_role`, sonra yalnız aşağıdaki "kim" sütunundaki role `grant execute` (açık REVOKE'suz fonksiyon yok; B11).

| İşlev | Kim | Ne yapar |
|---|---|---|
| `erp_yetki_stok_k(p_eylem text) returns boolean` | authenticated | **Yeni karar işlevi** (B5): `user_profiles` rolü + `tenant_modules.modul='stok'` aboneliği + §5 matrisi. `erp_yetki_k('stok',…)` (lojistik de stok sayılır, ERP1A:133) ve `erp_yetki_alan_k` (satış modülü şartı, hep false) **kullanılmaz** |
| `erp_donem_kilitli(p_tarih date, p_tur text) returns boolean` | iç | §7 sözleşmesi |
| `stok_hareket_yaz_ic(p_tenant uuid, p_yapan uuid, p_satirlar jsonb, p_istek uuid)` | **hiçbir rol** (service_role dahil, §18 T2); yalnız DEFINER işlevler çağırır | **Tek yazıcı** (B4). Sıra: (1) satır kiracısı ve tüm kimliklerin (model, depo, sayim, yapan) `p_tenant` ile aynı olduğunu doğrula; (2) `stok_depo_bakiye` satırlarını `(model_id, depo_id)` **sıralı** kilitle; (3) dönem, eksi stok (depo düzeyinde, ayarla), geçersiz tarih, `stok_takibi`, seri; (4) hareketleri yaz; (5) tetik özeti yazar. Aynı `p_istek` tekrarı mevcut sonucu döner, farklı içerik hata (B7) |
| `stok_hareket_ekle(p_satirlar jsonb, p_istek uuid)` | authenticated | İstemci sarmalayıcı: `erp_kiracim()` ve `erp_yetki_stok_k('ekle')`, sonra `_ic` |
| `stok_hareket_ters(p_hareket uuid, p_istek uuid)` | authenticated | Dönem ve depo eksi denetimi (D3); belge kaynaklı harekette ret (D4); tersin tersi yok; sayım hareketi ters alınmaz, düzeltme yeni sayımdır |
| `stok_rezervasyon_ekle(...)`, `stok_rezervasyon_dusur(...)` | authenticated | Kullanılabilir = depo bakiyesi − süresi dolmamış aktif rezerv (negatif olabilir), aynı işlemde kilitli okuma; **yetmeyen miktar rezerve YAZILIR ve "bekleyen" olur** (prototip ST-62/ST-65; v2'deki "yetmezse ret" §15 ile geri alındı); ekleme önce süresi dolan aktifleri `dustu` yapar; gün sınırı `Europe/Istanbul` (B20) |
| `stok_sayim_ac`, `stok_sayim_satir_yaz`, `stok_sayim_bitir` | authenticated | Bitirmede `max(stok_hareket.sira) > son_hareket_sira` olan satır işaretlenir ve bitişi durdurur (K1; `created_at` değil sıra: B9); seri takipli ürün seri ister |
| `stok_durum_oku(p_depo uuid?)`, `stok_hareket_oku(p_filtre jsonb)` | authenticated | Miktar, rezerv, kritik; `birim_maliyet`, `para` yalnız `maliyet` eylemiyle (SB-20, ST-33; B25) |
| `stok_ayar_yaz(p_model, p_dusuk_esik?, p_stok_takibi?, p_seri_takibi?)` | authenticated | `erp_yetki_stok_k('ayar')`; yetkisiz yazım **hata döner** (K12). Seri takibini yalnız stok 0 iken değiştirir (B18). Panel etiketiyle `katalog_model_stok`'a yazar (kolon kuralı izin verir) |
| `depo_yaz(...)` | authenticated | Varsayılan ve pasif kuralı; `erp_yetki_stok_k('ayar')` |
| `katalog_stokta_oku(p_model_ids uuid[]) returns` model başına bool | anon, authenticated | Vitrin "stokta": yalnız var/yok, miktar sızmaz; K19 F12, Y23 (B12). Ölçülecek: `yeni-site-standard.md:210` ile ad ve imza hizası |

**D1 (sayı):** yazıcı satırları `jsonb` alır; sayısal alan `jsonb_typeof = 'number'` olmalı (metin reddedilir: PostgREST `"1.000"`i `numeric`e çevirip 1 yapmasın; B8), ondalık en çok 3 hane (fazlası **reddedilir**, sessiz yuvarlama yok). Ayrıştırma (Türkçe biçim) istemcide tek ayrıştırıcıdır.
**D2 (tarih):** yalnız ISO `YYYY-MM-DD` (regex + `make_date` denetimi); hareket tarihi bugünden ileri olamaz, rezervasyon bitişi geçmiş olamaz; "bugün" `Europe/Istanbul` (B8, B20).
**Kod üretimi:** `erp_sayac_tur_ck` ve `erp_kod_tetigi` genişletilir: `depo`, `sayim`, `hareket` (B13); sayaç satır kilidinin sırası yazıcıdaki kilit sırasına (§8) eklenir.

## 5. Yetki matrisi (B5, K19 F7)

`erp_yetki_stok_k(eylem)`: `eylem ∈ {gor, ekle, ters, rezerv, sayim, ayar, maliyet}`. Matris (rol kümesi `user_profiles.role`; rol listesi canlıda ÖLÇÜLECEK, bu tablo mantıksal rolleri verir):

| Eylem | super_admin, admin | warehouse (depo sorumlusu) | diğer oturumlu roller |
|---|---|---|---|
| gor | evet | evet | hayır (stok modül aboneliği yoksa hiç) |
| ekle (giriş, çıkış, transfer) | evet | evet | hayır |
| ters | evet | **hayır** (düzeltme yetkisi yönetimde) | hayır |
| rezerv | evet | evet | hayır |
| sayim | evet | evet | hayır |
| ayar (depo, kritik, takip bayrakları) | evet | hayır | hayır |
| maliyet (okuma) | evet | hayır | hayır |

`lojistik` alan yetkisi stok yazmaya yetmez. Matris testi her işlev × rol × eylem çifti için PG kolu olarak yazılır (§10).

## 6. D1-D6 kapanışı

| Koruma | Nerede kapanır |
|---|---|
| D1 sayı | §4 D1; yazıcı `jsonb_typeof`, 3 hane sınırı |
| D2 tarih | §4 D2; ISO ve gelecek tarih kuralı |
| D3 ters kayıt eksi stok ve dönem | `stok_hareket_ters`, depo bakiyesi, §7 |
| D4 belge kaynaklı ters | `stok_hareket_ters` reddi; sayım ve açılış istisnası §3/§4 |
| D5 seri | §3 seri tabloları + §4 seri kuralları (aşağıda) |
| D6 silme/yeniden yazma | değişmezlik tetikleri + **tüm rollerden INSERT/UPDATE/DELETE/TRUNCATE revoke** (tetik INSERT'i durdurmaz: B11) |

**Seri kuralları (D5, B18):** seri sayısı = miktar (tam sayı); aynı model için aynı `seri_no` stokta bir kez bulunur (son hareketi giriş olan seri "stokta" sayılır); çıkış ve transfer yalnız stokta olan seriyi alır; transfer seriyi taşır; `seri_takibi` açma ve kapama yalnız modelin toplam stoğu 0 iken; açılış ve sayım nedenleri de seri ister (prototipin D5 ihlali kapanır).

## 7. Dönem kilidi sözleşmesi (B16)

`firma_ayar.donem` değeri: tür başına kilit tarihi (`satis`, `alis`, `vergi`, `hepsi`, `kesin`; prototip `kayit.js:64-80`) ve süreli istisna listesi (`tur`, `baslangic`, `bitis`, `neden`; `kesin` için istisna geçmez). `erp_donem_kilitli(p_tarih, p_tur)`: etkin kilit tarihi = `max(tur, hepsi, kesin)`; `p_tarih <= etkin` ve açık istisna yoksa kilitli; **ayar satırı yoksa açık**. Hareket türü eşlemesi: elle ve sayım hareketi `hepsi`/`kesin` sorar; belge kaynaklı hareket belgenin türünü (2b için `alis`, satış için `satis`) taşır. Biçim kısıtı `20261224170000_firma_ayar_firma_magaza_bayi.sql:152-154`'teki canlı kısıt gövdesinden türetilir; `VALIDATE` öncesinde canlıdaki `stok` ve `donem` satırları ölçülür (ölçülmedi, 2a PR'ının ön koşulu).

## 8. Kiracı kilidi, etiket ve kilit sırası (B1, B3, B6, B23)

- **Sıra kuralı (tek yön):** katalog yolu `pg_advisory_xact_lock('katalog:'||tenant)` sonra satır; hareket yolu satırları (bakiye, özet) kilitler ve **kiracı kilidini beklemez**. Döngü ancak her ikisi de her iki kaynağı bekleyince oluşur (B3); çözüm: `stok_hareket` etiketli yazım `katalog_dogrulama_tetik` içinde kiracı kilidinden **muaf** olur (tek dize değişimi, canlı M1 gövdesi üzerinde; emsal `20261224160000_katalog_model_sira.sql:65-74`). Gerekçe: paket yüklemesi parça başına yaklaşık 2,5-4 sn kilit tutar (M1:375-377) ve sipariş yolunun istemci sınırı 8 sn'dir (M1:374); stok yazımı paket yüklemesinde zaten `stok_adedi`'ne dokunmaz (kolon `kimse`). Muafiyet kapıya **etiketle** bağlıdır, doğrulayıcı (`katalog_satir_dogrula`) yine çalışır.
- **Özet satırı ilk INSERT (B6):** kapı bloğunda `stok_hareket` etiketiyle INSERT'te "diğer kolonlar NULL olmalı" kuralı yeni kolonlarda izinli kümeye `stok_takibi`, `seri_takibi` ekler ve değerleri **yalnız kolon varsayılanına eşit** kabul eder. Yazıcı, bakiye kilidi altında özet satırı **yoksa INSERT, varsa UPDATE** yapar; `ON CONFLICT` kullanılmaz (çakışmada da INSERT kapısına takılır).
- **Etiket geri bırakılır (B23):** tetik, `katalog.cagiran` önceki değerini saklar ve işi bitince geri koyar; aynı işlemdeki sonraki katalog yazımı 42501 almaz.
- **Gövde türetme (B1):** `katalog_dogrulama_tetik` ve `katalog_tablo_kurali` için migration, **canlıdan** `pg_get_functiondef` alınarak yazılır; M1'in "panel kaynaklı modeli paket yazamaz" blokları (M1:45-56) korunur, regresyon testi vardır.

## 9. Özet tetiği, tazeleme ve K19 yükümlülükleri

`stok_hareket_ozet_tg` (AFTER INSERT): `stok_depo_bakiye` ve `katalog_model_stok.stok_adedi`'ni (toplam) yazar; eksi sonuç depo düzeyinde yalnız `firma_ayar.stok.eksi = true` ise geçer, aksi hâlde işlem geri alınır. Denetim izi `atla: stok_adedi` kalır. Vitrin tazelemesi **var/yok geçişinde** (`WHEN (old.stok_adedi > 0) is distinct from (new.stok_adedi > 0)`; K19 §1.7): `katalog_model_stok` üzerinde tazeleme kuyruğu tetiğinin kurulu olup olmadığı 2a PR'ında ölçülür, yoksa 2a ekler (`rendering-cache-standard.md` statik vitrinde görünen her tablonun DB tetiği + webhook dalı olması kuralı).

| K19 Adım B yükümlülüğü | Kapandığı yer |
|---|---|
| F6 idempotency + Σiade ≤ Σçıkış | §3 `istek_anahtari`/`istek_sira`; iade nedeni belge bazında Σ denetimi yazıcıda |
| F7 tür-yetki matrisli tek RPC | §4 + §5 |
| F8 kilit sırası | §8 |
| F12 vitrin "stokta" | §4 `katalog_stokta_oku` |
| F15 miktar tipi | §3 `numeric(14,3)` |
| Özet bekçisi | §10 `INV-STOK-OZET` |

## 10. Test ve bekçi bölümü (kural 14; B15)

PG (gölge DB, `golge-kur.mjs`) kolları: D1-D6 her biri için kırmızı/yeşil; eşzamanlı iki hareket (aynı model-depo) ve katalog yolu ile hareket yolu çapraz (deadlock yok); başka kiracı sızıntısı (her işlevde yabancı model/depo/yapan reddi); rol × eylem matrisi (§5); `service_role` ile doğrudan INSERT reddi; **M1 regresyonu** (panel kaynaklı modeli paket yazamaz, hâlâ geçerli); açılış tekilliği; seri kuralları; geri alma dosyası temiz koşar. Bekçiler: `INV-STOK-OZET` (`stok_adedi` = Σ hareket), `INV-STOK-YAZICI` (stok tablolarında hiçbir rolde yazma grant'i yok; yalnız `*_ic` işlev yazar). Hata yolları (kiracı yok, yetki yok, boş satır dizisi, kötü tip) ayrı testtir.

## 11. Çürütme bulgularının kapanışı

| Bulgu | Önem | Kapanış |
|---|---|---|
| B1 K19 gövdesi canlı korumayı siler | Kritik | §2, §8 gövde türetme |
| B2 `birim_kod` FK doğrulayıcıyı düşürür | Kritik | §3 kolon çıkarıldı; ayrı kayıt (§12) |
| B3 kilit sırası deadlock | Kritik | §8 muafiyet ve sıra kuralı |
| B4 yazıcı sunucudan çağrılamaz | Kritik | §4 `p_tenant`, `p_yapan` |
| B5 yetki kapıları yanlış | Kritik | §4, §5 `erp_yetki_stok_k` |
| B6 özet INSERT reddedilir | Yüksek | §8 kapı izinli küme + yoksa INSERT |
| B7 tekil anahtarlar | Yüksek | §3 `istek_sira`, rezervasyon anahtarı; §4 tekrar davranışı |
| B8 D1/D2 kapanmıyor | Yüksek | §4 `jsonb_typeof`, 3 hane, ISO tarih |
| B9 sayım yarışı | Yüksek | §3 `sira`, `son_hareket_sira`, tek açık sayım |
| B10 kilitlenecek satır yok | Yüksek | §3 `stok_depo_bakiye` |
| B11 service_role INSERT | Yüksek | §4 REVOKE, §6 D6 |
| B12 K19 Adım B eksik | Yüksek | §4 `katalog_stokta_oku`, §9 tazeleme ve tablo |
| B13 kod üretimi | Yüksek | §4 sayaç türleri |
| B14 sepet RPC çelişkisi | Yüksek | 2a dışı: Satış/STS-89 girdisi, §12 |
| B15 test bölümü | Yüksek | §10 |
| B16 dönem kilidi sözleşmesi | Orta | §7 |
| B17 değişmezlik ve KVKK | Orta | §3 FK'siz kullanıcı kolonları |
| B18 seri kuralları | Orta | §6 |
| B19 yeni kolon okuma/yazma yolu | Orta | §4 `stok_ayar_yaz`, §3 NOT NULL ve varsayılan; kolon grant ve `katalog_tablo_kurali` panel kolonları migration'da |
| B20 rezervasyon anlamı | Orta | §4 (yetmeyen yazılır, bekleyen olur), süre dolumu, gün sınırı; §15.3 ve §18 T11 |
| B21 geri alma listesi | Orta | §13 |
| B22 tip değişimi | Orta | §13 |
| B23 etiket geri bırakılmıyor | Düşük | §8 |
| B24 D4 ve açılış | Düşük | §3 açılış tekilliği, §4 sayım ters kuralı; §14 cümlesi düzeltildi |
| B25 maliyet okuma | Düşük | §4 `stok_hareket_oku` |

Sahiplik (`pim-hatti-standard.md` satır 64, B19): `stok_takibi`, `seri_takibi`: `stok_ayar_yaz` yazar (panel etiketiyle); paket ve UnoPIM yazmaz; `stok_adedi` aynı kalır (yalnız hareket tetiği). Cetvel KATALOG'undur; satır aynı PR'a girer, ALTYAPI ve URUN'a haber verilir.

## 12. 2b/2c bağımlılık satırları ve 2a dışına çıkanlar

| Parça | Bağımlılık |
|---|---|
| **2b** satınalma ve mal kabul | 2a'nın `stok_hareket_yaz_ic`, `erp_donem_kilitli`, `depo`, `stok_depo_bakiye`, seri tabloları; `cari` ve `katalog_model` anahtarları; Satış'ın STS-130 çıktısı bitmeden başlamaz; `mal_kabul_*` hareketi yalnız 2a yazıcısıyla yazar (yeni sipariş numarası ve `p_tenant` sözleşmesine uyar) |
| **2c** ek maliyet ve çerçeve | 2b'nin `mal_kabul` ve `satinalma_siparis` tabloları; değerleme için `stok_hareket.birim_maliyet`; alış faturası ve SMM fişi Muhasebe'dedir (SQ-45/46 kapanmaz) |
| Satış sepet/sipariş (STS-89) | Sepet RPC `s.stok_adedi < k.adet` (`20261224230000:1038`) kullanılabilir miktara (depo bakiyesi − rezerv) geçmeli, `stok_takibi=false` kalemi atlamalı, `eksi` ayarını bilmeli (B14); sipariş düşümü `stok_hareket_yaz_ic`'e yazar; 2a'dan sonra |
| Ölçü birimi bağı | `katalog_model_stok.birim_kod` + doğrulayıcı `durum` uyumu (`birim_sozlugu` `durum` kolonu yok) + sözlük yazma yolu: **ayrı kayıt** (B2) |
| `reserved_orders` | Eski sitenin sipariş tabanlı görünümü (`20250904_inventory_views.sql`; K19 §1.5 kalıbı taşınmaz). Yeni sitede rezerv yalnız `stok_rezervasyon`; iki kaynağa **bölünmez**. Not: görünüm `venthub_order_items` üzerinde ve yeni sitenin siparişleri orada `product_id` boş satır; STS-89'a kadar siparişten rezervasyon yazan yoktur, "kullanılabilir" açık siparişi düşmez |

## 13. Sıra, geri alma, tip değişimi

Dosya adı `YYYYMMDDHHMMSS_erp2a_stok.sql` (14 hane, en son uygulanmış dosyadan sonra); tek işlem; var olan tabloya eklenen CHECK `NOT VALID`, `VALIDATE` bloğun dışında (INV-MIGRATION-3). Aynı gün `database.types.ts` ve şema tabanı yenilenir.
**Tip değişimi (B22):** `integer → numeric(14,3)` genişletmedir ama tabloyu yeniden yazar; migration başında `pg_depend`/`pg_proc` süpürmesi (kolona bağlı görünüm, işlev dönüş tipi) PR gövdesine kanıt olarak girer; "0 satır" iddiası migration içinde bir denetimle sınanır (satır varsa migration durur); squawk `changing-column-type` uyarısı için gerekçeli ignore. Aynı denetim `lock_timeout` ile.
**Geri alma** `scripts/db/geri-alma/<ad>.geri-al.sql`: ters sırayla işlev, tetik, politika, tablo, eklenen kolonlar; ayrıca **geri konacaklar:** `katalog_dogrulama_tetik` ve `katalog_tablo_kurali` önceki gövdeleri, `firma_ayar` biçim kısıtı, `erp_sayac_tur_ck`/`erp_kod_tetigi` önceki hâli, `katalog_model_stok_stok_adedi_ck (>= 0)`. `stok_adedi` tipini geri çevirmek ondalıklı değer varsa başarısız olur ve ilk hareketten sonra geri alma veri kaybeder; o noktadan sonra yalnız ileri düzeltme yapılır.

## 14. Açılış stoğunun yeri

Devir ayrı iştir (K19 §4). 2a'da açılış `neden = 'acilis'` hareketidir ve **diğer hareketler gibi** `stok_hareket_yaz_ic` içinden, dönem ve eksi stok denetimlerinden geçer; ayrıcalıklı yol yoktur. Model-depo başına tek açılış (§3 kısmi tekil indeks); düzeltme yeni sayımla yapılır. Devir betiği sunucu tarafından yazıcıyı `p_tenant` ve `p_yapan` ile çağırır (B4 çözümü). Eski siteden eşleme (442 ürünün sku→model eşlemesi, 374 stoklu) ayrı devir planındadır; 2a'da veri yazılmaz.

## 15. Satış belgesinden gelen üç girdi (OPS, 26 Aralık; kaynak: `SATIS-ERP-teklif-sartname-2026-12-26.md` EK-13a..13d, güncel `site/satis/belge.js`; belge.js yeniden okunmadı)

**15.1 Rezervasyon kaynakları ve düşme nedenleri.** Prototip rezervi belgeden doğurur: sipariş (`belgeIsle`), servis belgesi planlandı/sahada iken (yenilenir), elle. `kaynak_tur ∈ {elle, siparis, servis}`; belge kaynaklı rezervi **yalnız Satış/Servis DEFINER işlevi** yazar (elle olan `stok_rezervasyon_ekle`). Düşme nedeni kapalı liste: `elle`, `sure`, `kalan_kapandi`, `on_odeme_bekliyor`, `degisiklik`, `tamamlandi`, `iptal` (şartname ST-58: prototip sözlüğünde son dördü eksik; sözlük işi ayrı). Yeni işlev `stok_rezervasyon_yenile(p_kaynak_tur, p_kaynak_id, p_satirlar, p_neden)`: aynı kaynağın aktif satırlarını tek işlemde düşürüp yenisini yazar (revizyon, servis yeniden planlama, `degisiklik_bitir`; B7 kısmi tekil indeks aynı işlemde çakışmaz). Kalan kapatma: kapatılan miktar kadar düşer (kısmi düşürme `miktar` azaltmaz, satırı böler: kapatılan kısım `dustu/kalan_kapandi`, kalan aktif kalır).

**15.2 `kapora_bekliyor` durumu (kapandı, ikinci tur).** Prototip `stok.js:62-64`: ön ödemeli siparişte ön ödeme tahsil edilmeden ayırma **yoktur**; sipariş `kapora_bekliyor`'a girerse aktif rezervler `dustu / on-odeme-bekliyor` olur ve tahsilde yeniden açılır (`B.kaporaKontrol`). `KES` (belge.js:1223) yalnız **risk hesabı** listesidir, rezervi etkilemez. Bu, OPS-727/731/733 ile ALT-302 planıyla aynı sonuçtur: kapora dahil ilk tahsilatta rezerv doğar, ödeme beklerken yoktur. **2a sözleşmesi taşır:** düşme nedeni `on_odeme_bekliyor` kapalı listededir (§15.1) ve `stok_rezervasyon_yenile` tahsilde aynı kaynağı yeniden yazar; durum geçişini Satış çağırır. Kapora iptali/`teklife_don` rezervi `iptal`/`degisiklik` ile düşürür.

**15.3 Bekleyen sipariş.** Prototipte bekleyen = açık/kısmi sevk siparişin **stoktan karşılanmayan miktarı > 0** (ST-62, ST-65: eldeki miktar denetlenmez, fazlası bekleyen). Bu yüzden v2'deki "yetmezse ret" kaldırıldı. Karşılama kayıt sırasıyla (FIFO, `stok_rezervasyon.sira`): `stok_rezervasyon_durum_oku(p_model, p_depo)` her aktif satır için `karsilanan` ve `bekleyen` miktarını döner (depo bakiyesi sırayla dağıtılır). "Bekleyen gün" (onaydan iş günü, `bekleyenGun` Satış ayarı, "süre doldu" eki, `bekleyen` bildirimi) **Satış'ındır**; 2a yalnız miktarı verir. Rezerv kolonu `sira bigint` (identity) eklenir.

**15.4 Açık hesap sevk engeli.** Prototip, ön ödemeli siparişte bakiye > 1 iken sevk, sevk_kalan, taslak irsaliye ve sevksiz fatura kesimini engeller (`bakiye`); "Açık hesapla gönder" (`acik_hesap`, yetki `onayla`; kim, zaman, kalan, neden) engeli aşar. **Stok çıkışı sevkle olur**: engel sevk belgesinin işlevindedir (Satış), 2a yazıcısı belge doğrulamaz. Sınır: yazıcı `belge_tur='sevk'` hareketini yalnız **Satış DEFINER işlevinden** kabul eder (`stok_hareket_yaz_ic`'e `service_role` ve DEFINER çağıran; istemci rolü yok, §4), ve hareket `belge_id` taşır (D4 ters kuralı: belgeden doğan hareket yalnız belgesinden terslenir). `acik_hesap` geçişinin kaydı Satış'ın denetim izindedir; 2a hareketine `aciklama` olarak yazılmaz. Veri bozma riski: sevk hareketi yazıcıdan geçtiği için dönem kilidi ve depo eksi denetimi açık hesap geçişinde de uygulanır.

## 16. Açık kararlar (OPS)

- ~~`kapora_bekliyor` rezerv tutar mı~~ **Kapandı (§15.2):** tutmaz; tahsilde yazılır.
- ~~Yetki matrisi~~ **Kapandı (OPS, 26 Aralık):** §5 aynen; canlı rol adları ölçülüp mantıksal rollere eşlenir, eşleşmeyen rol "hayır" alır; birleştirme onayında bir cümleyle yazılır.
- Kapıdaki `stok_hareket` kiracı kilidi muafiyeti: OPS ALTYAPI'ya haber veriyor; SQL yazılınca o blok için ALTYAPI okuması şarttır (§8, §17.3).
- **ALT-302 çakışması (açık, OPS'ta):** ALTYAPI'nın birleşmemiş planı (`origin/altyapi/alt302-k19-adim-b`, `k19-adim-b-rezerv-yasam-dongusu-2026-12-14.md`) aynı Adım B tablolarını tasarlıyor; bu plan onunla uzlaştırılacak (hangi belge esas: OPS kararı). Farklar: `stok_takip` varsayılan KAPALI (onlar) / `stok_takibi` AÇIK (burada) → ALT-302'ninki esas; sipariş sırası OPS-738 açık karar; `kullanilan` tüketim alanı ALT-302'de, burada eksik (T3).

## 17. İkinci tura OPS'un eklediği üç madde (26 Aralık)

### 17.1 Prototipte kapora, bekleyen sipariş ve açık hesap sevk engelinin rezerv ve kullanılabilir miktara etkisi

Kaynak: prototip `site/stok/templates/_kart/stok.js` (satırlar okundu: 41-78) ve Satış dökümü EK-13d (belge.js:1187-1191, 1345-1364; belge.js yeniden okunmadı).

| Olay | Prototip davranışı (satır) | 2a sözleşmesi taşıyor mu |
|---|---|---|
| Ön ödemeli sipariş açık, ön ödeme tahsil edilmemiş | Ayırma **yok**: `siparis` + `acik` + `!onOdemeBekler` olmadıkça rezerv yazılmaz (stok.js:62-63) | EVET: rezerv yazımı Satış çağrısıyla; 2a yazıcıda kapora mantığı yok, `stok_rezervasyon_yenile` çağrılmadıkça rezerv oluşmaz |
| Sipariş `kapora_bekliyor`'a geçer | Aktif rezervler `dustu / on-odeme-bekliyor` (stok.js:64); tahsilde "yeniden açılır" (stok.js:63 yorum) | EVET: neden `on_odeme_bekliyor` listede; `stok_rezervasyon_yenile` aynı kaynağı geri yazar |
| Rezerv ve eldeki stok yetmiyor | `rezervEt` eldeki miktarı **denetlemez** (stok.js:46); `siparisEksik` aynı ürün ve depodaki aktif ayırmaları **kayıt sırasıyla** eldeki stoktan karşılar, karşılanamayan eksiktir = bekleyen (stok.js:41, 45); `kullanilabilir = miktar − rezerv` negatif olabilir (stok.js:41) | EVET: §4 (yetmeyen yazılır), §15.3 `stok_rezervasyon_durum_oku`; sıra T5/T6 sonrası `oncelik` (OPS-738 açık) |
| Bekleyen sipariş süresi (iş günü, `bekleyenGun`), "süre doldu" eki, `bekleyen` bildirimi | Stok.js'te yok; Satış belge.js 1345-1364 (EK-13d) | HAYIR (bilinçli): Satış; 2a yalnız miktarı verir |
| Açık hesapla gönder (`acik_hesap`, yetki `onayla`; kim, zaman, kalan, neden) | Yalnız **sevk belgesi kesimini** açar (bakiye > 1 iken sevk, sevk_kalan, taslak irsaliye, sevksiz fatura engelli); rezerve ve kullanılabilir miktara **etkisi yok**: rezerv düşmez (OPS-733), irsaliye kesilince tüketilir (stok.js:77-78) | EVET (dolaylı): engel Satış işlevindedir; 2a tüketimi `kullanilan` alanıyla (T3) ve D3/D4 ile korur |
| Sipariş sevk (irsaliye kesildi) | `cikis / sevk` hareketi yazılır ve siparişin rezervi sevk edilen miktar kadar düşürülür (stok.js:77-78) | KISMEN: hareket EVET (§4); rezerv tüketimi `kullanilan` (ALT-302 plan §3 m.5 ve T3) v3'te eklenir |
| Kalan kapatma (`sevk_edildi` + `kapatilan`) | Kalan aktif rezervler `dustu / kalan-kapandi` (stok.js:65) | EVET: neden listede |
| Sipariş `iptal` / `kapandi` | Aktif rezervler `dustu / <durum>` (stok.js:71) | EVET: neden `iptal`; `kapandi` nedeni kapalı listeye eklenir (T9) |
| Servis planlandı / sahada ve iptal / tamamlandı | Parça rezerv (yenilenir), iptalde düşer, tamamlanınca `cikis / servis` (stok.js:73-75) | EVET: `kaynak_tur='servis'`, `yenile`, `iptal` |
| Hizmet ürünü | Rezerv ve stoğa girmez (stok.js:43, 46) | EVET: `stok_takibi=false` reddi ve hizmet satırı atlama (T9) |
| Süre dolumu | Bitişi bugünden küçük aktif rezerv `dustu / sure`, yalnız ekran açılışında (stok.js:48) | EVET: okuma anında; sipariş kaynaklı rezervde `bitis` yalnız bilgidir (OPS-733), süreyle düşmez (T11) |

### 17.2 Canlı ölçümler (26 Aralık, salt okuma, dar sorgu; veri satırı okunmadı, yalnız alan adı, tür ve anahtar adı)

- **`firma_ayar`:** canlıda yalnız **3 satır**: alanlar `genel`, `gorunum`, `teklif`. **`stok` ve `donem` satırı yok (0).** VALIDATE'e takılacak satır yoktur; biçim kısıtı yine canlı gövdeden türetilir. Sıra (OPS): önce mağaza ayarları (TSR-287), sonra cari, sonra 2a; her biri canlı kısıt gövdesinden türetir (`firma_ayar_alan_ck`, `firma_ayar_deger_bicim_ck` ve üç politika bir önceki paketin hâlinden alınır).
- **`stok_adedi`'ne bağlı nesneler:** işlevler `katalog_tablo_kurali`, `katalog_dogrulama_tetik`, `misafir_siparis_olustur` (sepet RPC, `s.stok_adedi < k.adet`), `katalog_panel_model_liste`; kısıt `katalog_model_stok_stok_adedi_ck CHECK (stok_adedi >= 0)`; **görünüm 0, indeks 0**. `katalog_model_stok` tetikleri: `denetim_izi_katalog_model_stok`, **`katalog_model_stok_silme_engeli_tg`** (yeni: silme engeli var; D6 ile uyumlu, geri alma listesine girer), `katalog_model_stok_updated_at_tg`, `zz_katalog_model_stok_dogrula_tg`; politika `katalog_model_stok_okuma_yonetici`. Tip değişimi (integer → numeric) görünüm bağımlılığına takılmaz; dört işlev gövdesi sayısal karşılaştırmada geçerlidir (`numeric < integer`), ama **dört işlev yeni migration'da görülür ve testlenir**. Süpürme yalnız `public`'te yapıldı; diğer şemalar (`pg_views` tüm şemalar sorgulandı, boş) ve `pg_depend` zinciri okunmadı.
- **B2, B3 gölge kolları:** henüz koşulmadı (OPS onayı geldi; gölge DB kurulumu SQL yazımıyla birlikte, belge aşamasında 2a nesneleri yok). B2 kod okumasıyla doğrulandı: katalog doğrulayıcı her FK ebeveyninde `max(p.durum)` okur (M1:146), `birim_sozlugu`'nda `durum` yok. B3 §17.3'te çözülür; gölge kolu SQL yazımı sırasında koşulacak.

### 17.3 Kiracı kilidi muafiyetinde aynı modele aynı anda paket yazımı ve stok hareketi

Paket yazıcısı (`katalog_isle`, M1:638-662): kiracı advisory kilidi alır, sonra her güncelleme satırı için `update … set (<yalnız fark kolonları>) = (select … jsonb_populate_record) where pk = …` çalıştırır; `fark` yalnız kural kolonlarını içerir ve `stok_adedi` kural dışıdır (`kimse`), yani **paketin UPDATE'i `stok_adedi` kolonunu hiç yazmaz**; INSERT yolu kolonları payload'dan alır (`stok_adedi` varsayılan 0). Stok hareketi yalnız `stok_adedi` (ve `updated_at`) yazar (K19 kapısı).

| Çakışma | Muafiyet yokken | Muafiyetle (bu plan) | Çözüm |
|---|---|---|---|
| **Kayıp güncelleme:** paket UPDATE (dusuk_stok_esigi) ile hareket UPDATE (stok_adedi) aynı satırda | Kiracı kilidi ikisini serileştirir | **Oluşmaz:** iki UPDATE farklı kolonları yazar, satır kilidi sırayı verir, READ COMMITTED'te ikinci UPDATE kilit sonrası güncel satırı yeniden okur (EvalPlanQual) ve BEFORE tetikleri güncel satırla yeniden çalışır; paketin `fark`'ı yalnız kendi kolonlarını içerdiğinden `stok_adedi` ezilmez | Özet UPDATE'i **artımlıdır** (`stok_adedi = stok_adedi + delta` bakiye kilidi altında ya da bakiye toplamı), asla "okuyup mutlak değer yazma" değildir; PG kolu: paket güncellemesi sürerken eşzamanlı hareket, sonda `stok_adedi` = Σ hareket ve `dusuk_stok_esigi` = pakettekidir |
| **İlk INSERT yarışı:** paket yeni modelin `katalog_model_stok` satırını `ekle` ile yazarken hareket aynı modelin özet satırını INSERT eder | Serileşir | `unique (model_id)` ihlali (23505) ikisinden birine gider; paket EXCEPTION'sızdır, bütün çağrı düşer; hareket düşerse stok yazımı kaybolur | Yazıcı özet satırını `ON CONFLICT (tenant_id, model_id) DO UPDATE` (artımlı) ile yazar (§8 kapı izinli kümesi INSERT yolunu kapsar) ya da 23505 yakalayıp UPDATE'e düşer; paket tarafında `katalog_isle` zaten satırı arar, yeni modelde özet satırı yok: paket hareketten önce özet satırını açabilir |
| **Kilitlenme (deadlock):** paket sıra dışı satır kilitler, hareket model_id sırasıyla kilitler | Önce advisory kilit olduğu için döngü yok | **Döngü mümkün:** paket A'yı sonra B'yi, hareket B'yi sonra A'yı güncellerse (`katalog_isle` `v_yazilacak` dizisini payload sırasıyla yazar, sıralamaz) PostgreSQL 40P01 ile birini keser | (1) Yazıcı hem `stok_depo_bakiye` hem `katalog_model_stok` satırlarını `model_id` sırasıyla `for update` ile alır; (2) paketin `katalog_model_stok` yazımı `pk` sırasına sokulur (ALTYAPI dosyası, SQL yazılırken aynı değişiklik) ya da (3) yazıcı 40P01'de alt işlemle (EXCEPTION bloğu) en çok iki kez yeniden dener. Öneri: 1 + 2; 3 yedek |
| **Doğrulayıcı ve denetim:** `zz_katalog_model_stok_dogrula_tg` kiracı kilidini hareket yolunda almaz | — | `katalog_satir_dogrula` hâlâ çalışır (kiracı kilidi muafiyeti yalnız kilit çağrısını atlar); FK ebeveyn okumaları (model) **kilitsiz** okur: model yayından çekilirken eşzamanlı hareket yazılabilir | Hareket yazıcısı modelin `durum` ve `stok_takibi` bilgisini kendi kilidi altında okur; yayından çekilen modele stok yazımı zarar vermez (stok bağımsızdır), ama sayım kapsamı model silinince `ON DELETE` yok; `katalog_model_stok_silme_engeli_tg` silmeyi zaten engeller |

Karar: muafiyet ancak **sıralı kilit kuralı (1)+(2)** ile birlikte kabul edilir; ALTYAPI okuması şartı bu iki maddeyi kapsar.
**Doğrulama durumu:** yukarıdaki tablo `katalog_isle` ve kapı gövdelerinin okunmasından ve PostgreSQL READ COMMITTED kurallarından çıkarılmıştır; **gölgede koşulmadı**. Gölge kolları (SQL yazımıyla birlikte, OPS onayı var): (a) paket UPDATE sürerken eşzamanlı hareket, kayıp güncelleme yok; (b) çapraz sıralı iki model, 40P01 yok; (c) ilk INSERT yarışı; (d) muafiyetin K19 kapısını delmediği (etiketsiz doğrudan yazım hâlâ 42501).

## 18. İkinci tur bulgularının (T1-T15) kapanışı

Rapor: `KATALOG-ERP-2a-curutme-tur2-2026-12-26.md` (notlar klasörü). Hüküm BLOK (yalnız §15-§16 ve rezervasyon satırları); aşağıdaki tasarım değişiklikleri onu kapatır.

| Bulgu | Kapanış |
|---|---|
| T1 verilmiş kararlar ve ALT-302 görülmemiş | OPS-727/731/732/733/734 kararları esas alındı: kapora dahil ilk tahsilatta rezerv, ödeme öncesi hold yok (OPS-732: ödeme öncesi stok kontrolü Satış'ın sepet RPC'sindedir), rezerv süreyle düşmez, yetmeyen bekleyen. §15.2 buna göre kapandı. Sıra: OPS-738 açık (tam ödenen önce önerisi); `oncelik` alanı bunu taşır (T5). ALT-302 ile belge uzlaştırması **§16, OPS kararı** |
| T2 `_ic` çağıranı ayıramaz | `stok_hareket_yaz_ic` **hiçbir role** (service_role dahil) EXECUTE verilmez; yalnız DEFINER çağıranlar kullanır. Satış/ERP için ayrı, dar işlevler: `stok_sevk_yaz_ic`, `stok_belge_ters_ic`, `stok_devir_yaz_ic`; her biri kendi amacına özel doğrulama yapar ve yalnız o işleve service_role EXECUTE alır. `stok_hareket_ekle` (istemci) `belge_tur`, `belge_id`, `belge_satir_id`, `ters_hareket_id` alanlarını **reddeder**: elle hareket belgesizdir; depo sorumlusu sahte sevk yazamaz |
| T3 rezervi tüketen işlev yok | `stok_rezervasyon`'a `kullanilan numeric(14,3)` eklenir; `kullanilan = miktar` olunca `durum='kullanildi'`. `stok_sevk_yaz_ic` aynı işlemde çıkış hareketini yazar ve rezervi tüketir (çift düşüm yok: kullanılabilir = bakiye − (aktif miktar − kullanilan)). İrsaliye iptali (`stok_belge_ters_ic`) ters giriş hareketi + tüketimi geri alır, rezerv yeniden `aktif` |
| T4 `yenile`'de `p_tenant` yok, listede yok, anon'a açık | `stok_rezervasyon_yenile_ic(p_tenant, p_yapan, p_kaynak_tur, p_kaynak_id, p_satirlar, p_neden)` istemciye kapalı (T2 kuralı); `stok_rezervasyon_durum_oku` ve `yenile` §4 tablosuna eklendi; `revoke all … from public, anon, authenticated, service_role` her yeni işlevde |
| T5 yenileme sırayı bozar, "böler" ifadesi | `oncelik bigint` (varsayılan = `sira`); sıra `oncelik`e göre FIFO; `yenile` **yalnız farkı** uygular (değişmeyen satıra dokunmaz, kısmi sevkte miktar yerinde azalır; "satırı böler" ifadesi §15.1'den kalktı, tüketim `kullanilan` ile); `oncelik` değişimi (OPS-738) `stok_rezervasyon_oncelik_yaz` ile denetim izli |
| T6 kilit eksik, yarış | Model başına bakiye satırı yoksa 0 ile açılır (yazıcı ve rezerv ilk işlemde); kaynak başına `pg_advisory_xact_lock(hashtextextended('rezerv:'‖kaynak_tur‖kaynak_id,0))`, sonra `(model_id, depo_id)` sıralı satır kilidi; kısmi tekil indeks aynı işlemde düşür+yaz ile çakışmaz, eşzamanlı iki `yenile` kaynak kilidiyle serileşir; identity sırası commit sırası olmadığından FIFO `oncelik`/`sira` ile, zaman damgasıyla değil |
| T7 ödeme öncesi, `eksi`, vitrin | Ödeme öncesi ret Satış'ta (OPS-732), kullanılabilir miktar `max(0, bakiye) − rezerv`; `eksi` ayarı yalnız ERP elle çıkış/sayım içindir, online sepette satışı serbest bırakmaz; sipariş kendi rezervine takılmasın diye `stok_kullanilabilir_ic(p_model, p_depo, p_haric_kaynak)` ortak işlevi siparişin kendi kaynağını dışlar (T11); elle ayırma ürünü online satıştan düşürebilir: **kabul edilmiş ödünleşim**, eylem `rezerv` yetkisine bağlı ve denetim izli; tazeleme tetiği `stok_adedi`'ne ek olarak `stok_rezervasyon` değişiminde de kullanılabilir > 0 geçişini izler (Y23, B12 kapanışı §9'a eklendi) |
| T8 belgeli ters işlevi yok | `stok_belge_ters_ic(p_tenant, p_yapan, p_belge_tur, p_belge_id, p_istek)` (T3); `_ic` doğrulama listesine `ters_hareket_id` ve belge alanları eklendi; D4 (belgeden doğan hareket yalnız belgesinden terslenir) bu işleve bağlıdır |
| T9 belge satırı eşlemesi | Kapalı neden listesine `kapandi` eklendi; hizmet satırı belge kaynaklı çağrıda **atlanır** (elle çağrıda reddedilir); tekil anahtar `(tenant, kaynak_tur, kaynak_id, belge_satir_id) where aktif` (aynı model iki satırda geçer); boş `p_satirlar` = yalnız düşür; `carpan` çevrimi Satış'ta (miktar stok birimine çevrilmiş gelir); `kaynak_tur <> 'elle'` iken `kaynak_id` NOT NULL (CHECK) |
| T10 karşılanan yalnız gösterim | Yazıldı (ödünleşim): bekleyen sipariş başkasının karşılanmış stokunu sevk edebilir, prototip de böyle (stok.js:45, 77); rezerv sırası fiziki ayırma değildir |
| T11 süre dolumu tanımı | `bitis` yalnız `kaynak_tur='elle'` için dolu olabilir (CHECK), belge kaynaklı rezerv süreyle düşmez (OPS-733); `ekle` ve `durum_oku` aynı `stok_kullanilabilir_ic` tanımını kullanır; süre temizliği her ekleme ve `durum_oku` çağrısında yalnız elle kaynaklı satırlara uygulanır |
| T12 `durum_oku` satış rolü okuyamaz | `durum_oku` okuma yetkisi `stok.gor` **ya da** `satis.gor` (matris §5'e satır eklenir); sipariş bazlı ihtiyaç için `stok_rezervasyon_siparis_oku(p_kaynak_tur, p_kaynak_id)` (sipariş bekleyen miktarı); ürün ve depo düzeyindeki bekleyen farklı sayı verir, ekranlar hangisini gösterdiğini etiketler |
| T13 üç yetki ucu | `yenile` iç işlev: yetkiyi çağıran (Satış) sorar; `stok_rezervasyon_dusur` elle kaynak için `rezerv` yetkisi, belge kaynaklı rezerv yalnız Satış/Servis DEFINER işleviyle düşer (ödenmiş siparişin rezervi elle düşürülemez); stok modülüne abone olmayan kiracıda belge kaynaklı rezerv yazımı `STOK_MODULU_YOK` hatasıyla reddedilir, sessiz atlanmaz |
| T14 ileri `sevkTarihi` | Gelecek tarih reddi **yalnız elle hareket** için; belge kaynaklı hareketin tarihini belge işlevi doğrular. Formun ileri sevk tarihine izin verip vermediği okunmadı (PLAUSIBLE); Satış dökümünden teyit istenir |
| T15 tutarsız metin | §4 ve §11 B20 satırları düzeltildi; plan başlığı v2.1 ve durum satırı gerçek durumu yazar |

Kanban: KTL-349
