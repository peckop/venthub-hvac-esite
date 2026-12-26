# K19 Adım B dilim 1 (stok) ayrıntı planı: ERP-2a (KTL-349, v3, 26 Aralık 2026)

Ana plan: `docs/plans/k19-adim-b-rezerv-yasam-dongusu-2026-12-14.md` (ALT-302, ALTYAPI; kararlar OPS-727/731/732/733/734 ve tablo/kolon adları onundur). Bu belge ana planın **dilim 1'inin** (stok tabloları ve yazıcı) imza düzeyi ayrıntısıdır; OPS kararı (26 Aralık): tek plan, ALT-302 esas, bu belge ona ek ve ayrıntıdır.
Yöneten cetveller: `migration-safety-standard.md`, `docs/plans/k19-stok-tek-kaynak-2026-12-14.md` (K19, Adım A ve Adım B yükümlülükleri F6-F15), `pim-hatti-standard.md` (kolon sahipliği, satır 64), `docs/plans/erp-1b-sema-plani-2026-12-15.md`, `yeni-site-sayfa-yapim-standard.md`. Stok için ayrı cetvel yoktur.
Girdi: `KATALOG-ERP-veri-modeli-farki-2026-12-26.md` (KTL-348), `KATALOG-ERP-stok-sartname-2026-12-26.md` (KTL-346 v2, D1-D6), ilk iki çürütme turu (`KATALOG-ERP-2a-curutme-2026-12-26.md` B1-B25, `...-tur2-2026-12-26.md` T1-T15; notlar klasörü).
Durum: **v3.1: ALT-302 düzeni; kısa çürütme turu BLOK verdi (2 engelleyici F1-F2, 6 önemli F3-F8, 7 küçük K1-K7) ve bu sürümde işlendi; mini tur Y1 ve Y2'yi buldu, v3.2'de işlendi; OPS v3.2'yi okudu, KABUL (üçüncü tur gerekmez), iki metin düzeltmesi v3.3'te.** SQL yazılmaz; bu belge adları, imzaları ve davranışı sabitler. Migration yazımı ve birleştirmesi Recep onayına bağlıdır (kural 13). Çürütmeden önce "temiz" iddiası yoktur.

## 0. Sahiplik ve sınır

| Parça | Sahibi | Bu belge |
|---|---|---|
| Dilim 1: stok tabloları, yazıcı, özet tetiği, yetki, dönem kilidi, sayım | **KATALOG** | tamamı |
| Dilim 1'de ALT-302'nin saydığı ama stok dışı olanlar: tahsilat (`payment_transactions` genişlemesi, C-1) ve bakiye fonksiyonu, `firma_ayar.siparis` alanı | ALTYAPI (ve Satış/ADMIN) | kapsam dışı; yalnız `firma_ayar` kısıt sırası §13'te |
| Dilim 2: rezerv tetiği, `rezerv_eslesmeyen`, alarm, ERP onaylı sipariş | ALTYAPI + SATIŞ | yalnız çağıracakları iç işlevler §5 |
| Dilim 3a: sevk kapısı, web sevk RPC'si, mal iade kabulü, açık hesap onayı | ALTYAPI + SATIŞ | sevk ve ters yazıcıları (`stok_sevk_yaz_ic`, `stok_belge_ters_ic`) §5 |
| Dilim 4: vitrin "stokta mı" RPC'si ve tazeleme | Ürün + ALTYAPI | **bu belgenin kapsamından çıktı** (§3 satır 16); `stok_kullanilabilir_ic` tanımı dilim 1'dedir |
| Dilim 5: EDGE | EDGE (+Satış) | yok |

OPS-738..741 Recep'ten 14 Aralık'ta cevap almıştır (OPS düzeltmesi, 26 Aralık): 738 tam ödenmiş sipariş önce, satıcı sırayı elle değiştirir (varsayılan kural; uygulaması dilim 2); 739 en düşük ön ödeme oranı ve müşteri başına sınır firma ayarı, varsayılan kapalı; 740 ön ödemeyi tutma ayrı ve kayıtlı işlemle; 741 cari risk limiti içindeyse sevk onaysız, aşılırsa onay. Dilim 1'i durdurmaz: `oncelik` alanı kayıt sırasına, tam-ödenen-önce kuralına ve elle değişime izin verir.

## 1. Kapsam (dilim 1)

Gelir: `depo`, `stok_depo_bakiye`, `stok_hareket`, `stok_hareket_seri`, `stok_rezervasyon`, `stok_sayim`, `stok_sayim_satir`; dönem kilidi işlevi; yazıcı ve istemci işlevleri; `katalog_model_stok` üzerinde tip değişimi ve iki ayar kolonu; stok yetki işlevi; sayaç türleri; özet tetiği. Gelmez: satınalma, mal kabul, ek maliyet, çerçeve sözleşme, cari alanları, ölçü birimi bağı (2b, 2c, ayrı kayıt); vitrin RPC'si (dilim 4); rezerv tetiği ve sevk kapısı (dilim 2, 3a). Ekran karşılığı: stok şartnamesi A (ST-1..69) ve B (SB-0..27).

## 2. Bugünkü durum (ölçüldü: KTL-348 ve çürütme, 26 Aralık; canlı şema, veri satırı okunmadı)

- `stok_hareket`, `depo`, `stok_rezervasyon`, `stok_sayim`, seri, dönem kilidi canlıda yok. `katalog_model_stok`: `stok_adedi integer not null default 0` + `katalog_model_stok_stok_adedi_ck (>= 0)`; panel yalnız `dusuk_stok_esigi`, `depo_yeri`, `barkod` yazar; `stok_hareket` etiketi kapıda tanımlı, etiketi kuran yok.
- **Yürürlükteki kapı gövdesi K19'un değil M1'indir** (`20261224233000_katalog_isle_atlama_m1.sql:29-60`: K19 etiket bloğu + M1 "panel kaynaklı modeli paket yazamaz" savunması). `katalog_tablo_kurali` `20261224160000_katalog_model_sira.sql:65-74` ile yeniden yazılmıştır. Yeni migration yalnız **canlı gövdeden türetilir** (B1).
- `katalog_model_stok` okuma: yalnız `authenticated` yönetici politikası (`20261224220000`); yazma grant'i yalnız `service_role`.
- `birim_sozlugu(tenant_id, kod, ad_tr, ad_en, tam_sayi, pasif)` var, `durum` kolonu yok; katalog doğrulayıcı her FK ebeveyninde `durum` okur (M1:127, 146).
- Eski `inventory_movements`, `suppliers`, `purchase_orders`, `goods_receipts`, `cari` bugün 0 satır; yeni katalogda taşınacak stok verisi yok.

## 3. Çelişki tablosu: ALT-302 ana plan ↔ bu belgenin v2.1'i

Bilinen kural: OPS'un kapalı kararlarına (OPS-727/731/732/733/734) ve ALT-302 adlarına uyulur. "Kalan" sütunu v3'te geçerli olandır.

| No | Konu | ALT-302 diyor | v2.1'de ben diyordum | Kalan | Neden |
|---|---|---|---|---|---|
| 1 | Stok takip bayrağı | yeni `stok_takip` kolonu, varsayılan **kapalı** (m.10) | `stok_takibi`, varsayılan **açık**, hizmet = false | **`stok_takip`, kapalı** (ALT-302) | OPS: sıfır stoklu 68 model; açık varsayılan teklif modundaki modeli sepet ve rezervde reddeder. `seri_takibi` ALT-302'de yok: **ek**, varsayılan false |
| 2 | Hizmet / takipsiz ürün | rezerv ve çıkış **yazmaz**, `hareketDogrula` eksi diye bloklamaz | hareket, rezerv, sayım **reddedilir** | belge kaynaklı çağrıda **atlanır**, elle çağrıda **hata** | ikisi uyumlu: sistem akışı sessiz atlar (sipariş hizmet kalemi), kullanıcı elle yazarsa yanlışı görür |
| 3 | Rezervin doğuşu | ilk tahsilatta ya da onaylı ERP siparişinde; ödeme öncesi hold yok (OPS-731/732) | prototip: `kapora_bekliyor`'a girince rezerv düşer, tahsilde yeniden açılır (`on_odeme_bekliyor`) | **ALT-302**; `on_odeme_bekliyor` düşme nedeni **listeden çıktı** | Recep kararları; rezerv kendiliğinden düşmez (OPS-733). Prototip farkı KTL-286 listesine "sitede farklı, sebep: Recep kararı" satırı olarak eklendi |
| 4 | Rezerv süre dolumu | hiçbir rezerv süreyle düşmez, `bitis` yalnız bilgi (m.2) | elle ayırmada süre dolumu düşürür (`sure`) | **Ayrım (OPS kararı, 26 Aralık):** `siparis` ve `servis` rezervi süreyle düşmez (`bitis` bilgi); **yalnız `kaynak_tur='elle'`** rezervde prototipteki gibi süre dolunca düşer, `sure` nedeni yalnız elle için geri geldi | OPS-733 yalnız ön ödemeli siparişi kapsar; ERP'de kararın söylemediği yerde esas prototiptir. Düşürme zamanlı işe bağlı değildir: okuma ve yazma işlevleri `bitis` geçmiş elle rezervi aktif saymaz, ilk yazan işlev durumu `dustu/sure` yapar. Prototip farkı yok, ST-58/63/66 prototipteki hâliyle kalır |
| 5 | Rezerv tüketimi | `kullanilan`; `kullanilan = adet` → `kullanildi` (m.5, K-2) | T3: aynı | **aynı**, ALT-302 adı | uyumlu |
| 6 | Sıra / öncelik | sipariş düzeyinde tahsis; OPS-738 açık, öneri tam ödenen önce | `oncelik` (varsayılan `sira`), FIFO | **`oncelik` alanı**, varsayılan `sira`; değişim denetim izli | OPS-738 (Recep, 14 Aralık): tam ödenmiş sipariş önce, satıcı sırayı elle değiştirir; bu varsayılan kuraldır, otomatik uygulaması dilim 2'dir; dilim 1 yalnız alanı ve elle değişimi taşır (§15) |
| 7 | Bekleyen | `bekleyen_baslangic` bayrağı (durum değil, m.4) | `stok_rezervasyon_durum_oku` FIFO dağıtımı (miktar) | **ikisi**: `bekleyen_baslangic` satır işareti + `durum_oku` miktarı | süre bu işaretten sayılır; işareti yazıcı yeniler (§5 `stok_bekleyen_yenile_ic`, yeni tasarım, çürütmede doğrulanır) |
| 8 | Depo bazlı özet | "depo bazlı özet satırı" (m.8), ad yok | `stok_depo_bakiye` | **`stok_depo_bakiye`** | ALT-302 ad vermiyor; `katalog_model_stok.stok_adedi` onların toplamı |
| 9 | Hareket tekilliği | E3: `(kiracı, olay, kaynak_belge_id, siparis_satir_id)`; ters olay ayrı, `ters_of` tekil (m.7) | `istek_anahtari+istek_sira`; `ters_hareket_id` | **ikisi birlikte**; ters kolonu **`ters_of`** | istek anahtarı idempotensidir (tekrar çağrı), E3 olay tekilliğidir (aynı belge satırı iki kez çıkış yazamaz); eşleme §4 |
| 10 | Advisory kilit | `stok_hareket` etiketinde atlanır; sınır kilitsiz de korunur (m.8) | muafiyet + sıralı kilit şartı | **birleşik**: muafiyet ancak pk-sıralı kilit kuralıyla (§9) | `katalog_isle` payload sırasıyla yazar: sıralı kilit olmadan deadlock mümkün |
| 11 | `eksi` ayarı | ayar kalkar (öneri) ya da CHECK eksi izinli depoyla sınırlanır | eksi yalnız elle ayarla ve ayar açıkken | **ayar kalkmaz**; `>= 0` CHECK kalkar; eksi yalnız elle çıkış/sayım ve ayar açıkken, depo düzeyinde; **online rezervde eksi yok** (bekleyen). **ALT-302'den sapma:** ALT-302 iki yoldan birini seçer (ayar kalkar ya da CHECK eksi izinli depoyla sınırlanır), v3 ikisini de seçmez; DB düzeyinde eksi koruması yalnız tetiktir ve testle korunur (§11) | OPS S1: prototipte var, sorulmaz; ALT-302 önerisinin ikinci yarısı ("rezerv eksi yerine bekleyen") korunur |
| 12 | Tahsilat ve bakiye | C-1: `payment_transactions` genişler; bakiye fonksiyonu onun üstünde (kart notu) | yok | **ALTYAPI/Satış**; bu belgede yok | OPS: tahsilat ALTYAPI ve Satış'ta kalır |
| 13 | Sevk | web sevk RPC'si (irsaliye + hareket + rezerv tüketimi), BEFORE tetik yedek (C-2) | `stok_sevk_yaz_ic` (çıkış + tüketim) | **`stok_sevk_yaz_ic` dilim 1'de**; web sevk RPC'si (3a) onu çağırır | çift düşüm olmasın: çıkış ve tüketim tek iç işlevde |
| 14 | Mal iade kabulü / irsaliye iptali | iade girişi miktarı ≤ Σçıkış − Σönceki iade (sipariş satırı başına); iptal ters giriş (m.5, m.6) | `stok_belge_ters_ic` | **aynı**; iade nedeni `siparis_iade` listeye eklendi; Σ denetimi yazıcıda | belge yazıcısı dilim 3a (ALTYAPI/Satış), imza ve denetim dilim 1 |
| 15 | Depo transferi | rezerv depo taşır; transfer yalnız serbest miktardan (m.11) | bakiye düzeyi eksi denetimi | **transfer kaynak depoda `stok_kullanilabilir_ic` değerinden fazla olamaz** (`miktar − kullanilan` ile), eksi ayarı açık olsa da | ALT-302 kuralı v2.1'de yoktu; eklendi |
| 16 | Vitrin "stokta mı" RPC'si | dilim 4 (Ürün ile) | dilim 1 `katalog_stokta_oku` | **dilim 4'e çıktı**; dilim 1 yalnız `stok_kullanilabilir_ic` ve rezervasyon değişim tetiği zemini | ALT-302 sırası; bayrak kapalıyken vitrin bayat kalmasın diye tazeleme dilim 4'te |
| 17 | Sayım | sayım farkı rezerve dokunmaz; serbesti eksiye düşerse fark bekleyen görünür | `son_hareket_sira`, tek açık sayım | **ikisi**; ek olarak sayım rezervi değiştirmez | uyumlu |
| 18 | Yetki | okuma `stok.gor` + kiracı politikası; yazma yalnız DEFINER (m.12) | `erp_yetki_stok_k` matrisi | **birleşik**; matris §6 | ALT-302 matris vermiyor, OPS onayladı (§6) |
| 19 | Devir | formül `order_sale` hareket tabanlı (§4) | açılış hareketi `stok_devir_yaz_ic`, devir ayrı iş | **aynı**; formül ALT-302 §4, yazıcı bu belge | uyumlu |
| 20 | Rezerv kaynakları | sipariş ve ERP sipariş; servis anılmıyor | `kaynak_tur ∈ {elle, siparis, servis}` | `siparis`, `servis`, `elle` (servis **ek**) | prototipte servis parça rezervi var (stok.js:73-75) |

Ayrıca iki ALT-302 kuralı bu belgeye **olduğu gibi** girer: ödeme sonrası yetmeyen miktar `bekleyen` olarak koşulsuz yazılır (m.4); sevk sonrası iade rezervi yeniden aktif etmez, stok yalnız mal iade kabulüyle girer (m.6).

## 4. Tablolar ve kolonlar (SQL yok; tipler ve kısıtlar)

Ortak: `id uuid`, `tenant_id uuid not null`, `created_at`, `updated_at timestamptz not null`; her tabloda `unique (tenant_id, id)`, ilişkiler `(tenant_id, x_id)` bileşik anahtarıyla; miktar `numeric(14,3)` (stok.ts `Sayisal` ile hizalı, K19 F15), tutar `numeric(18,4)`. Kullanıcıya işaret eden kolonlar (`yapan`, `sayan_id`) **FK'siz** `uuid`'dir (KVKK ve değişmezlik tetiği çakışmasın; B17) ve yazıcı bunların aynı kiracıdan olduğunu doğrular.

| Tablo | Kolonlar | Kısıtlar |
|---|---|---|
| `depo` | kod, ad, adres?, varsayilan bool, pasif bool | kod ve ad boş değil; `(tenant_id, kod)` tekil; en çok bir varsayılan (kısmi tekil indeks); varsayılan depo pasif olamaz |
| `stok_hareket` | `sira bigint` (identity), kod, tarih date, tur (`giris`,`cikis`,`transfer`), neden (kapalı liste, **ALT-302 olayı**), model_id, depo_id, hedef_depo_id?, miktar, birim_maliyet?, para?, belge_tur?, belge_id? (kaynak belge), belge_satir_id?, siparis_satir_id?, **`ters_of`**?, aciklama?, yapan?, istek_anahtari, istek_sira int | miktar > 0; hedef yalnız transferde ve kaynaktan farklı; `unique (tenant_id, ters_of)`; `unique (tenant_id, istek_anahtari, istek_sira)`; **E3**: kısmi tekil `(tenant_id, neden, belge_satir_id, depo_id) where belge_satir_id is not null` (kaynak irsaliye satırı, ALT-302 m.7; aynı satır iki depodan çıkabilir); `neden in (siparis_sevk, siparis_sevk_ters, siparis_iade)` iken `belge_id`, `belge_satir_id` **NOT NULL** (CHECK); `siparis_satir_id` **yalnız `siparis_iade` için NOT NULL** (Σ denetimi buna bağlı), sevk ve ters için boş olabilir (ERP irsaliyesi siparişsiz satır taşıyabilir, ST-67/68); E3 çakışması (23505) yazıcıda mevcut sonucu döner (no-op); açılış tekilliği: kısmi tekil `(tenant_id, model_id, depo_id) where neden = 'acilis'`; UPDATE, DELETE, TRUNCATE tetikle reddedilir |
| `stok_hareket_seri` | hareket_id, model_id, seri_no | `(hareket_id, seri_no)` tekil |
| `stok_depo_bakiye` | model_id, depo_id, miktar | `(tenant_id, model_id, depo_id)` tekil; **yalnız tetik yazar**; depo düzeyinde eksi denetimi ve satır kilidi buradadır |
| `stok_rezervasyon` | `sira bigint` (identity), **`oncelik bigint`** (BEFORE INSERT tetiği `sira`'dan doldurur; DEFAULT başka kolona başvuramaz), model_id, depo_id, miktar, **`kullanilan numeric(14,3)`** (varsayılan 0), kaynak_tur, kaynak_id, belge_satir_id?, bitis date? (`siparis`/`servis` için yalnız bilgi; `elle` için süre dolumu), durum (`aktif`,`dustu`,`kullanildi`), neden?, **`bekleyen_baslangic timestamptz`**?, aciklama? | miktar > 0; `0 <= kullanilan <= miktar`; `kullanilan = miktar` ⇒ `kullanildi` (tetik); `kaynak_tur ∈ {elle, siparis, servis}`; `kaynak_tur <> 'elle'` iken `kaynak_id` NOT NULL; `bitis` yalnız `elle` rezervde düşürür (okuma ve yazma işlevleri geçmiş `elle` rezervi aktif saymaz, ilk yazan `dustu/sure` yapar; zamanlı iş yok), `siparis`/`servis` için bilgidir; `kaynak_tur <> 'elle'` iken `belge_satir_id` NOT NULL (CHECK); kısmi tekil `(tenant_id, kaynak_tur, kaynak_id, belge_satir_id) where durum = 'aktif'` (aynı model iki satırda geçer); `stok_belge_ters_ic` rezervi yeniden aktif ederken yenileme sırasında açılmış aktif satır varsa onunla birleştirir (23505 vermez) |
| `stok_sayim` | kod, depo_id, tarih, durum (`acik`,`tamam`), kapsam (`depo`,`tur`,`secili`), kategori_id?, sayan_id?, plan_tarihi?, bitti? | durum ve kapsam kapalı liste |
| `stok_sayim_satir` | sayim_id, model_id, depo_id, sistem, sayilan?, son_hareket_sira bigint, acik bool | `(sayim_id, model_id)` tekil; kısmi tekil `(tenant_id, model_id, depo_id) where acik` (aynı modelde tek açık sayım); sayilan >= 0 |

**Hareket nedenleri (kapalı liste):** `acilis`, `elle_giris`, `elle_cikis`, `transfer`, `sayim`, `siparis_sevk` (çıkış), `siparis_sevk_ters` (giriş, irsaliye iptali), `siparis_iade` (giriş, mal iade kabulü), `servis` (çıkış), `mal_kabul` (2b; kapalı listede yer ayrılır, yazıcı 2b'de açar).
**Rezerv düşme nedenleri (kapalı liste):** `elle`, `sure` (yalnız `elle` kaynak), `kalan_kapandi`, `degisiklik`, `tamamlandi`, `iptal`, `kapandi`, `iade` (ALT-302 m.6; `on_odeme_bekliyor` yok, §3 satır 3-4).

**`katalog_model_stok`:** `stok_adedi integer → numeric(14,3)`; `>= 0` kısıtı kalkar; yeni kolonlar `stok_takip boolean not null default false` (ALT-302 adı ve varsayılanı), `seri_takibi boolean not null default false`. **`birim_kod` bu pakette YOKTUR** (B2: FK doğrulayıcıyı düşürür; ayrı kayıt, KTL-350). 2a'da ondalıklı miktar `numeric(14,3)` ile her modelde kabul edilir.

## 5. İşlevler (imza düzeyi)

Tüm işlevler `SECURITY DEFINER`, boş `search_path`. Hepsinde `revoke all … from public, anon, authenticated, service_role`, sonra yalnız "kim" sütunundaki role `grant execute`. **`_ic` yazıcıları hiçbir role açılmaz** (service_role dahil); yalnız DEFINER çağıranlar. Yeni DEFINER'lar `anon-definer-yetki.test.ts` (INV-AUTH-DEFINER-ANON-1) kapısına kol olarak eklenir.

| İşlev | Kim | Ne yapar |
|---|---|---|
| `erp_yetki_stok_k(p_eylem text) returns boolean` | authenticated | `tenant_modules.modul='stok'` aboneliği + çağıranın rolünün (`kullanici_rol`, yoksa `user_profiles.role`; `erp_yetki_ic` ile aynı çözümleme) **`tenant_roles.eylemler` kümesi** (Ek A3 eşlemesi; işlev kendi rol listesini TAŞIMAZ, yetki tek kaynaktan okunur; OPS onayı 26 Aralık). `erp_yetki_k('stok',…)` (lojistik de stok sayılır, ERP1A:133) ve `erp_yetki_alan_k` (satış modülü şartı, hep false) **kullanılmaz** |
| `erp_donem_kilitli(p_tarih date, p_tur text) returns boolean` | iç | §8 sözleşmesi |
| `stok_kullanilabilir_ic(p_model, p_depo, p_haric_kaynak?)` | iç | Kullanılabilir = `max(0, bakiye)` − (aktif rezerv miktarı − kullanilan); `p_haric_kaynak` siparişin kendi rezervini dışlar. **Tek tanım**; dilim 4 vitrin RPC'si ve sepet bunu çağırır |
| `stok_hareket_yaz_ic(p_tenant, p_yapan, p_satirlar jsonb, p_istek uuid)` | **hiçbir rol** | **Tek yazıcı**. Sıra: (1) tüm kimliklerin (model, depo, sayim, yapan) `p_tenant` ile aynı olduğunu doğrula; (2) `stok_depo_bakiye` ve `katalog_model_stok` satırlarını `model_id` sıralı kilitle (§9); (3) dönem, eksi stok (depo düzeyinde, ayarla; transferde `stok_kullanilabilir_ic` ile), geçersiz tarih, `stok_takip`, seri; (4) hareketleri yaz; (5) tetik özeti yazar; (6) `stok_bekleyen_yenile_ic`. Aynı `p_istek` tekrarı mevcut sonucu döner, farklı içerik hata |
| `stok_hareket_ekle(p_satirlar jsonb, p_istek uuid)` | authenticated | İstemci sarmalayıcı: `erp_kiracim()` ve `erp_yetki_stok_k('ekle')`; `belge_tur`, `belge_id`, `belge_satir_id`, `siparis_satir_id`, `ters_of` alanlarını **reddeder** (elle hareket belgesizdir) |
| `stok_hareket_ters(p_hareket uuid, p_istek uuid)` | authenticated | Yalnız belgesiz hareketi terser; dönem ve depo eksi denetimi (D3); belge kaynaklı harekette ret (D4); tersin tersi yok; sayım hareketi ters alınmaz |
| `stok_sevk_yaz_ic(p_tenant, p_yapan, p_belge_id, p_satirlar, p_istek)` | iç (DEFINER çağıran: web sevk RPC'si 3a, ERP irsaliye onayı 3b) | Tek işlemde `siparis_sevk` çıkışı + rezerv tüketimi (`kullanilan` artar). Bayrak, bakiye kapısı ve irsaliye belgesi **çağıranın** (ALT-302 m.2b); bu işlev belge doğrulamaz |
| `stok_belge_ters_ic(p_tenant, p_yapan, p_belge_tur, p_belge_id, p_istek)` | iç | Belgeden doğan hareketi yalnız belgesinden terser (D4); `siparis_sevk_ters` girişi + tüketimi geri alır, rezerv yeniden `aktif` |
| `stok_iade_giris_yaz_ic(p_tenant, p_yapan, p_belge_id, p_satirlar, p_istek)` | iç (3a mal iade kabulü) | `siparis_iade` girişi; serbest miktar = Σ`siparis_sevk` − Σ`siparis_sevk_ters` − Σ`siparis_iade` (sipariş satırı başına), miktar ≤ serbest; denetim sipariş satırı başına `pg_advisory_xact_lock` altında (farklı depoya iade eşzamanlılığı); rezerv **yeniden aktif edilmez**; iadesi yapılmış satırın sevk iptali (`stok_belge_ters_ic`) reddedilir |
| `stok_devir_yaz_ic(p_tenant, p_yapan, p_satirlar, p_istek)` | iç (devir betiği) | `acilis` hareketi; ayrıcalıksız (dönem ve eksi denetimi geçerli); **önkoşul: model `stok_takip=true`** (devir planında önce toplu ayar adımı) |
| `stok_rezervasyon_ekle(...)`, `stok_rezervasyon_dusur(...)` | authenticated | Yalnız `kaynak_tur='elle'` (`rezerv` yetkisi); yetmeyen miktar **yazılır, bekleyen olur**; düşürme `elle` neden; belge kaynaklı rezerv elle düşürülemez |
| `stok_rezervasyon_yenile_ic(p_tenant, p_yapan, p_kaynak_tur, p_kaynak_id, p_satirlar, p_neden)` | iç (dilim 2 rezerv tetiği, Satış/Servis) | **Yalnız farkı** uygular (değişmeyen satıra dokunmaz; kısmi tüketimde miktar yerinde azalır); boş satır dizisi = yalnız düşür; hizmet/`stok_takip=false` satırı atlanır; kaynak kilidi `pg_advisory_xact_lock(hashtextextended('rezerv:'‖kaynak_tur‖kaynak_id,0))`, sonra bakiye satır kilitleri; stok modülü yoksa `STOK_MODULU_YOK` hatası |
| `stok_bekleyen_yenile_ic(p_model, p_depo)` | iç | `oncelik` sırasıyla depo bakiyesini aktif rezerv satırlarına **`miktar − kullanilan`** üzerinden dağıtır; karşılanmayan kısmı olan satırda `bekleyen_baslangic` ilk bekleyen olduğu anı korur, tam karşılanan satırda null olur. **Tek kural:** işaret yazan her işlev (hareket yazıcısı, sevk, ters, iade, rezerv ekle/düşür/yenile, `oncelik_yaz`, sayım bitir) sonunda aynı işlemde çağırır; sevk ve ters işlevlerinde sıra: önce tüketim (`kullanilan`), sonra tek yenile (yazıcı yenileyi bu iki işlevde dışarı bırakır). `oncelik_yaz` sırayı değiştirince işaret yeniden hesaplanır (bekleyen kalan satır işaretini korur, yeni bekleyen olan yeni damga alır). `durum_oku` saklı işareti değil FIFO'yu okur; bekçi `INV-STOK-BEKLEYEN` ikisinin eşitliğini ölçer |
| `stok_rezervasyon_durum_oku(p_model, p_depo)`, `stok_rezervasyon_siparis_oku(p_kaynak_tur, p_kaynak_id)` | authenticated | Satır bazında `karsilanan`, `bekleyen`; sipariş bazlı sorgu; yetki `stok.gor` **ya da** `satis.gor` |
| `stok_rezervasyon_oncelik_yaz(...)` | authenticated | `oncelik` değişimi (OPS-738: satıcı sırayı elle değiştirir); `admin_audit_log`'a önceki ve yeni değerle yazılır; yetki `rezerv` |
| `stok_sayim_ac`, `stok_sayim_satir_yaz`, `stok_sayim_bitir` | authenticated | Bitirmede `max(stok_hareket.sira) > son_hareket_sira` olan satır işaretlenir ve bitişi durdurur; seri takipli ürün seri ister; sayım rezerve dokunmaz |
| `stok_durum_oku(p_depo uuid?)`, `stok_hareket_oku(p_filtre jsonb)` | authenticated | Miktar, rezerv, kritik; `birim_maliyet`, `para` yalnız `maliyet` eylemiyle |
| `stok_ayar_yaz(p_model, p_dusuk_esik?, p_stok_takip?, p_seri_takibi?)` | authenticated | `erp_yetki_stok_k('ayar')`; yetkisiz yazım **hata döner**; seri takibini ve `stok_takip` **kapatmayı** yalnız bakiye 0 ve aktif rezerv yokken değiştirir; satır yoksa yaratır; **toplu açma** için `stok_ayar_yaz_toplu(p_model_ids uuid[], p_stok_takip bool)` (aynı yetki ve kurallar; devirden önce 374 stoklu model için); panel etiketiyle `katalog_model_stok`'a yazar; `stok_takip` ve `seri_takibi` panel kolon listesine (`katalog_tablo_kurali`) ve `pim-hatti-standard.md` satır 64'e aynı PR'da eklenir |
| `depo_yaz(...)` | authenticated | Varsayılan ve pasif kuralı; `ayar` yetkisi |

**Rezerv sırası ve kilit:** FIFO `oncelik`/`sira` ile (identity sırası commit sırası değildir, zaman damgasıyla değil); model başına bakiye satırı yoksa yazıcı ve rezerv ilk işlemde 0 ile açar. Süre temizliği yoktur (§3 satır 4).
**D1 (sayı):** yazıcı satırları `jsonb` alır; sayısal alan `jsonb_typeof = 'number'` (metin reddedilir), ondalık en çok 3 hane (fazlası **reddedilir**). Ayrıştırma (Türkçe biçim) istemcide tek ayrıştırıcıdır.
**D2 (tarih):** yalnız ISO `YYYY-MM-DD` (regex + `make_date`); **elle** hareket tarihi bugünden ileri olamaz, belge kaynaklı hareketin tarihini belge işlevi doğrular (formun ileri sevk tarihine izin verdiği okunmadı, Satış'tan teyit istenir); "bugün" `Europe/Istanbul`.
**Kod üretimi:** `erp_sayac_tur_ck` ve `erp_kod_tetigi` genişletilir: `depo`, `sayim`, `hareket`.

## 6. Yetki matrisi

`erp_yetki_stok_k(eylem)`: `eylem ∈ {gor, ekle, ters, rezerv, sayim, ayar, maliyet}`. Rol listesi canlıda **ölçülmedi**; eşleşmeyen rol "hayır" alır (OPS, 26 Aralık: matris aynen, canlı rol adları ölçülüp mantıksal rollere eşlenir).

| Eylem | super_admin, admin | warehouse (depo sorumlusu) | diğer oturumlu roller |
|---|---|---|---|
| gor | evet | evet | hayır (stok modül aboneliği yoksa hiç); `durum_oku` ve `siparis_oku` `satis.gor` ile de okunur |
| ekle (giriş, çıkış, transfer) | evet | evet | hayır |
| ters | evet | **hayır** | hayır |
| rezerv (elle ayır/düşür, `oncelik`) | evet | evet | hayır |
| sayim | evet | evet | hayır |
| ayar (depo, kritik, takip bayrakları) | evet | **evet** (rol tablosu esas, OPS onayı 26 Aralık) | hayır |
| maliyet (okuma) | evet | hayır | hayır |

**Bu tablo `tenant_roles`'tan türer, ayrı bir doğruluk kaynağı değildir; canlı eşleme ve sapma Ek A3.** `lojistik` alan yetkisi stok yazmaya yetmez. Tablolarda RLS açık, `anon` ve `authenticated`'a tablo grant'i yok (okuma `stok.gor` + kiracı politikası, yazma yalnız DEFINER). Matris testi her işlev × rol × eylem çifti için PG kolu.

## 7. D1-D6 kapanışı ve seri kuralları

| Koruma | Nerede kapanır |
|---|---|
| D1 sayı | §5 D1; `jsonb_typeof`, 3 hane sınırı |
| D2 tarih | §5 D2 |
| D3 ters kayıt eksi stok ve dönem | `stok_hareket_ters`, depo bakiyesi, §8 |
| D4 belge kaynaklı ters | `stok_hareket_ters` reddi; `stok_belge_ters_ic`; sayım ve açılış istisnası |
| D5 seri | seri tabloları + aşağıdaki kurallar |
| D6 silme/yeniden yazma | değişmezlik tetikleri + **tüm rollerden INSERT/UPDATE/DELETE/TRUNCATE revoke** (tetik INSERT'i durdurmaz) |

**Seri kuralları:** seri sayısı = miktar (tam sayı); aynı model için aynı `seri_no` stokta bir kez bulunur (son hareketi giriş olan seri "stokta"); çıkış ve transfer yalnız stokta olan seriyi alır; transfer seriyi taşır; `seri_takibi` açma ve kapama yalnız modelin toplam stoğu 0 iken; açılış ve sayım nedenleri de seri ister.

## 8. Dönem kilidi sözleşmesi

`firma_ayar.donem` değeri: tür başına kilit tarihi (`satis`, `alis`, `vergi`, `hepsi`, `kesin`; prototip `kayit.js:64-80`) ve süreli istisna listesi (`tur`, `baslangic`, `bitis`, `neden`; `kesin` için istisna geçmez). `erp_donem_kilitli(p_tarih, p_tur)`: etkin kilit tarihi = `max(tur, hepsi, kesin)`; `p_tarih <= etkin` ve açık istisna yoksa kilitli; **ayar satırı yoksa açık**. Elle ve sayım hareketi `hepsi`/`kesin` sorar; belge kaynaklı hareket belgenin türünü (`satis`, 2b için `alis`) taşır. Biçim kısıtı canlı kısıt gövdesinden türetilir. Canlıda `stok` ve `donem` satırı **yoktur** (26 Aralık ölçümü).

## 9. Kiracı kilidi, etiket ve kilit sırası

- **Sıra kuralı:** katalog yolu `pg_advisory_xact_lock('katalog:'||tenant)` sonra satır; hareket yolu satırları kilitler ve kiracı kilidini beklemez. `stok_hareket` etiketli yazım `katalog_dogrulama_tetik` içinde kiracı kilidinden **muaf** olur (tek dize değişimi, canlı gövde üstünde; ALT-302 m.8 ile aynı). Gerekçe: paket yüklemesi parça başına yaklaşık 2,5-4 sn kilit tutar (M1:375-377), sipariş yolunun istemci sınırı 8 sn'dir (M1:374). Muafiyet **etikete** bağlıdır; doğrulayıcı yine çalışır.
- **Genel kilit kuralı:** `stok_rezervasyon` ya da `stok_hareket` yazan **her** işlev (hareket yazıcısı, sevk, ters, iade, devir, rezerv ekle/düşür/yenile, `oncelik_yaz`, sayım bitir, `stok_bekleyen_yenile_ic`) önce ilgili `(model, depo)` bakiye satırlarını `model_id`, sonra `depo_id` sırasıyla `for update` alır, rezerv satırlarına ondan sonra dokunur; transfer iki depoyu aynı sırayla kilitler. **Advisory kilitler** (sipariş satırı, `rezerv:` kaynak) her zaman **önce**, bakiye satırları sonra alınır; `stok_belge_ters_ic` de iade gibi sipariş satırı advisory kilidini alır (eşzamanlı iade ‖ ters Σ denetimini atlamasın). Bakiye satırı ilk açılışı (yoksa 0 ile) yalnız yazıcı tetiğinin içindedir ve INSERT yarışında 23505'te UPDATE'e düşer. 40P01'de alt işlemle en çok iki yeniden deneme bütün bu işlevler için geçerlidir.
- **Koşul (kilitlenme):** muafiyet ancak **pk-sıralı kilit kuralıyla** kabul edilir: (1) yazıcı `stok_depo_bakiye` ve `katalog_model_stok` satırlarını `model_id` sırasıyla `for update` alır; (2) `katalog_isle` yazımı `pk` sırasına girer (ALTYAPI dosyası; SQL yazılırken aynı değişiklik, ALTYAPI okuması şart); (3) yedek: yazıcı 40P01'de alt işlemle en çok iki kez yeniden dener.
- **Özet satırı:** **özet satırını yalnız `stok_ayar_yaz` (panel etiketi) yaratır**; hareket yazıcısı satırı yaratmaz, satır yoksa model **takipsiz** sayılır (belge çağrısında atlanır, elle çağrıda hata). Bu yüzden `stok_hareket` etiketli INSERT beyaz listesi ve yazıcıda INSERT dalı **yoktur**; yazıcı yalnız artımlı UPDATE yapar. Paket ile `stok_ayar_yaz` arasındaki ilk INSERT yarışı 23505'te UPDATE'e düşer.
- **Kayıp güncelleme oluşmaz:** paket UPDATE'i yalnız `fark` kolonlarını yazar, `stok_adedi` kural dışıdır (`kimse`); özet UPDATE'i **artımlıdır**, mutlak değer yazmaz.
- **Etiket geri bırakılır:** tetik `katalog.cagiran` önceki değerini saklar ve işi bitince geri koyar (aynı işlemdeki sonraki katalog yazımı 42501 almasın).
- **Gövde türetme:** `katalog_dogrulama_tetik` ve `katalog_tablo_kurali` canlıdan `pg_get_functiondef` ile alınır; M1'in "panel kaynaklı modeli paket yazamaz" blokları (M1:45-56) korunur, regresyon testi vardır.
- **Doğrulama durumu:** kayıp güncelleme, deadlock ve ilk INSERT yarışı sonuçları kod okumasından ve PostgreSQL READ COMMITTED kurallarından çıkarılmıştır; **gölgede koşulmadı**. Gölge kolları SQL yazımıyla birlikte (OPS onayı var): paket UPDATE sürerken eşzamanlı hareket; çapraz sıralı iki model, 40P01 yok; ilk INSERT yarışı; muafiyet K19 kapısını delmiyor (etiketsiz doğrudan yazım hâlâ 42501).

## 10. Özet tetiği ve K19 yükümlülükleri

`stok_hareket_ozet_tg` (AFTER INSERT): `stok_depo_bakiye` ve `katalog_model_stok.stok_adedi`'ni (toplam) yazar; eksi sonuç yalnız `firma_ayar.stok.eksi = true` iken ve yalnız elle çıkış/sayım nedeninde geçer, aksi hâlde işlem geri alınır. Denetim izi `atla: stok_adedi` kalır. Tazeleme tetiği dilim 4'tedir (§3 satır 16); bu pakette `stok_rezervasyon` ve `katalog_model_stok` üzerinde kullanılabilir miktar var/yok geçişini ayırt edecek `WHEN` ifadesinin ön koşulları (kolon adları) sabittir.

| K19 Adım B yükümlülüğü | Kapandığı yer |
|---|---|
| F6 idempotency + Σiade ≤ Σçıkış | §4 `istek_anahtari`/`istek_sira` ve E3; iade Σ denetimi §5 |
| F7 tür-yetki matrisli tek RPC | §5 + §6 |
| F8 kilit sırası | §9 |
| F12 vitrin "stokta" | dilim 4 (§3 satır 16) |
| F15 miktar tipi | §4 `numeric(14,3)` |
| Özet bekçisi | §11 `INV-STOK-OZET` |

## 11. Test ve bekçi bölümü (kural 14)

PG (gölge DB, `golge-kur.mjs`) kolları: D1-D6 her biri kırmızı/yeşil; eşzamanlı iki hareket (aynı model-depo); katalog yolu ile hareket yolu çapraz (deadlock yok); başka kiracı sızıntısı (her işlevde yabancı model/depo/yapan reddi); rol × eylem matrisi; `service_role` ile doğrudan INSERT reddi; **M1 regresyonu**; açılış tekilliği; seri kuralları; E3 tekilliği (aynı irsaliye satırı iki çıkış yazamaz); `stok_sevk_yaz_ic` çift düşüm yok; `stok_bekleyen_yenile_ic` (giriş sonrası bekleyen karşılanır, `bekleyen_baslangic` korunur); transfer rezervden fazla alamaz; takipsiz modelde elle hata, belge çağrısında atlama; rezerv düşme ‖ giriş (aynı model-depo) ve A→B ‖ B→A transfer deadlock yok; sevk sonrası sahte `bekleyen_baslangic` yok; iade Σ eşzamanlı ve ters sonrası; E3 NULL kaçağı reddi; `oncelik_yaz` denetim kaydı; `stok_takip` kapatma ön koşulu; eksi stok tetik koruması; `INV-STOK-BEKLEYEN`; geri alma dosyası temiz koşar. Bekçiler: `INV-STOK-OZET` (`stok_adedi` = Σ hareket), `INV-STOK-YAZICI` (stok tablolarında hiçbir rolde yazma grant'i yok; yalnız `*_ic` yazar). Hata yolları (kiracı yok, yetki yok, boş satır dizisi, kötü tip) ayrı testtir.

## 12. İlk iki tur bulgularının v3'te durumu

B1-B25 ve T1-T15 kapanışlarının tasarım sonucu bu belgenin ilgili bölümlerinde yaşar; v3'te **değişen** kapanışlar:

| Bulgu | v3 durumu |
|---|---|
| B2 (`birim_kod`) | aynı, 2a dışı (KTL-350) |
| B20, T11 (rezerv anlamı, süre dolumu) | **değişti**: süre dolumu yalnız `elle` rezervde kalır, sipariş/servis rezervi süreyle düşmez (§3 satır 4) |
| T1 (kararlar ve ALT-302 görülmemiş) | **kapandı**: ALT-302 esas, §3 |
| T3 (tüketim) | ALT-302 `kullanilan`, aynı (§3 satır 5) |
| T5 (yenileme sırayı bozar) | `oncelik` + yalnız fark (§4, §5) |
| T7 (ödeme öncesi, `eksi`, vitrin) | vitrin dilim 4; `eksi` §3 satır 11 |
| B12 (vitrin RPC'si K19) | **çıktı**: dilim 4 |
| B14 (sepet RPC) | Satış/STS-89 girdisi, §14 |
| geri kalanı | aynı (§4-§11) |

## 13. Sıra, geri alma, tip değişimi

Dosya adı `YYYYMMDDHHMMSS_erp2a_stok.sql` (14 hane, en son uygulanmış dosyadan sonra); tek işlem; var olan tabloya eklenen CHECK `NOT VALID`, `VALIDATE` bloğun dışında (INV-MIGRATION-3). Aynı gün `database.types.ts` ve şema tabanı yenilenir. **`firma_ayar` kısıt sırası** (OPS): önce mağaza ayarları (TSR-287), sonra cari, sonra ALT-302'nin `siparis` alanı (ALTYAPI), sonra bu paket; bu paket **yeni alan eklemez** (`stok` ve `donem` `firma_ayar_alan_ck`'de zaten var, `20261214083243_erp1a_yetki_ayar.sql:515`); yalnız `firma_ayar_deger_bicim_ck`'yı bir öncekinin canlı hâlinden türetir, alan kümesine ve politikalara dokunmaz (eşzamanlı PR'ın alanını düşürmemek için).
**Tip değişimi:** `integer → numeric(14,3)` tabloyu yeniden yazar; migration başında `pg_depend`/`pg_proc` süpürmesi PR gövdesine kanıt girer (canlı: kolona bağlı 4 işlev, 1 kısıt, 0 görünüm, 0 indeks; yalnız `public` süpürüldü); "0 satır" iddiası migration içinde denetimle sınanır, `lock_timeout` ile; squawk `changing-column-type` için gerekçeli ignore.
**Geri alma** `scripts/db/geri-alma/<ad>.geri-al.sql`: ters sırayla işlev, tetik, politika, tablo, eklenen kolonlar; ayrıca **geri konacaklar:** `katalog_dogrulama_tetik` ve `katalog_tablo_kurali` önceki gövdeleri, `firma_ayar` biçim kısıtı, `erp_sayac_tur_ck`/`erp_kod_tetigi` önceki hâli, `katalog_model_stok_stok_adedi_ck (>= 0)`, `katalog_model_stok_silme_engeli_tg` yeniden yönlendirmesi varsa. İlk hareketten sonra `stok_adedi` tipini geri çevirmek veri kaybeder; o noktadan sonra yalnız ileri düzeltme.

## 14. 2b/2c, devir ve dışarıya çıkanlar

| Parça | Bağımlılık |
|---|---|
| **2b** satınalma ve mal kabul | bu belgenin `stok_hareket_yaz_ic`, `erp_donem_kilitli`, `depo`, `stok_depo_bakiye`, seri tabloları; `cari` ve `katalog_model` anahtarları; Satış'ın STS-130 çıktısı bitmeden başlamaz; `mal_kabul` hareketi yalnız bu yazıcıyla yazılır |
| **2c** ek maliyet ve çerçeve | 2b tabloları; değerleme `stok_hareket.birim_maliyet`; alış faturası ve SMM fişi Muhasebe'dedir |
| Satış sepet/sipariş (STS-89) | Sepet RPC `s.stok_adedi < k.adet` (`20261224230000:1038`) `stok_kullanilabilir_ic`'e geçmeli, `stok_takip=false` kalemi atlamalı, `eksi` ayarını bilmeli (B14); sipariş düşümü `stok_sevk_yaz_ic`'e bağlanır |
| Ölçü birimi bağı | `birim_kod` + doğrulayıcı `durum` uyumu + sözlük yazma yolu: **ayrı kayıt** (KTL-350) |
| `reserved_orders` | Eski sitenin görünümü; yeni sitede rezerv yalnız `stok_rezervasyon`, iki kaynağa bölünmez |
| Devir (K19 §4, ALT-302 §4) | açılış `stok_devir_yaz_ic` ile; formül ALT-302'nin `order_sale` tabanlı formülü; 442 ürünün sku→model köprüsü (canlıda sku eşleşen 0/442, 374 stoklu) devir planında; 2a'da veri yazılmaz |

## 15. Açık kararlar

- OPS-738..741: Recep 14 Aralık'ta cevapladı (özeti §0); açık karar yok.
- Yetki matrisi: §6; canlı rol adları ve `tenant_roles` ölçüldü ve eşlendi (Ek A2-A3); tek sapma warehouse `ayar`, OPS onayladı (rol tablosu esas); Recep'e migration onayında tek cümle (Ek A3).
- **Yaşlanan rezerv görünümü** (ALT-302 m.4; elle ve sipariş rezervi süresiz stok kilitler): dilim 1'de işlev yok, dilim 2'ye girdi (yaş, bakiye durumu; eşik `firma_ayar.siparis`).
- **Denetim:** `oncelik_yaz` kaydı `admin_audit_log`'a yazılır (kural 11), önceki ve yeni `oncelik` ile.
- **Şartname:** ST-58/63 prototipteki hâliyle kalır (elle ayırma süreyle düşer); ST-66 yalnız ön ödemeli sipariş için v3 farkını taşır (`kapora_bekliyor`'da düşme yok, tahsilde doğar). KTL-286'daki süre satırı çıkarıldı, kapora satırı kaldı. Dilim 4 girdisi: tüm 442 ürün başta takipsiz, "stokta mı" bunu göstermeli.
- **Elle ayırma imzaları:** Ek A1'de tam yazıldı (KTL-352).
- **İmza uzlaşması:** `stok_sevk_yaz_ic`, `stok_iade_giris_yaz_ic`, `stok_rezervasyon_yenile_ic` imzalarını ALTYAPI/Satış çağıracağı için kilit muafiyetiyle birlikte ALTYAPI okuması şart; `stok.ts` (ADMIN) bağımlılığı (`numeric(14,3)`, `eksi`, `kullanilan`) ADMIN'e girdi; devir rezervi `kaynak_tur='siparis'` olarak yazılır (liste değişmez).
- Kapıdaki `stok_hareket` kilit muafiyeti: ALTYAPI okuması şart (§9); SQL yazılınca.
- Yeni tasarım, çürütmede doğrulanacak: `stok_bekleyen_yenile_ic` (§5), E3 anahtarının kolon eşlemesi (§4: `neden` = ALT-302 olayı, `belge_id` = kaynak belge, `siparis_satir_id` ayrı kolon), `stok_iade_giris_yaz_ic` imzası.
- ALT-302 ana planı hâlâ OPS onayı ve üçüncü çürütme sonrası taslaktır (kendi başlığı); dilim 1 migration'ı bu onaydan önce birleşmez.

## Ek A. KTL-352: tam imzalar, canlı rol eşlemesi, gölge test kolları (SQL öncesi; migration yok)

### A1. Elle ayırma işlevlerinin tam imzaları

Hepsi `SECURITY DEFINER`, boş `search_path`, `revoke all … from public, anon, authenticated, service_role`, sonra yalnız `grant execute … to authenticated`. Kiracı `erp_kiracim()`'dan alınır (parametre değil). Hata gösterimi: `raise exception` metni sabit koddur (aşağıdaki `STOK_…`), sqlstate `P0001`, yetki hatası `42501`. Dönüş `jsonb` olup `id`, `durum` gibi alanlar sabittir (uygulama bunları okur).

| İşlev | Parametreler (ad: tip, varsayılan) | Dönüş | Hata kodları |
|---|---|---|---|
| `stok_rezervasyon_ekle` | `p_model_id uuid`, `p_depo_id uuid`, `p_miktar numeric`, `p_bitis date default null`, `p_aciklama text default null`, `p_istek uuid default gen_random_uuid()` | `{ id, miktar, karsilanan, bekleyen, bitis }`; aynı `p_istek` tekrarı ilk sonucu döner | `42501` yetki yok (`erp_yetki_stok_k('rezerv')`); `STOK_MODULU_YOK`; `STOK_MODEL_YOK`; `STOK_DEPO_YOK`; `STOK_DEPO_PASIF`; `STOK_TAKIPSIZ` (model `stok_takip=false`, elle çağrıda hata); `STOK_MIKTAR_GECERSIZ` (D1: `<=0`, 3 haneden fazla, `jsonb`/metin değil); `STOK_BITIS_GECMIS` (D2); `STOK_ISTEK_CAKISMA` (aynı `p_istek`, farklı içerik) |
| `stok_rezervasyon_dusur` | `p_rezervasyon_id uuid`, `p_miktar numeric default null` (null = kalan tamamı), `p_istek uuid default gen_random_uuid()` | `{ id, durum, miktar, kullanilan }`; tam düşürmede `durum='dustu'`, `neden='elle'`; kısmi düşürmede `miktar` yerinde azalır (satır bölünmez) | `42501`; `REZERV_YOK`; `REZERV_BELGE_KAYNAKLI` (`kaynak_tur <> 'elle'` elle düşürülemez); `REZERV_ZATEN_DUSTU`; `REZERV_TUKETILMIS` (`kullanilan` > kalan istenen); `STOK_MIKTAR_GECERSIZ` |
| `stok_rezervasyon_oncelik_yaz` | `p_rezervasyon_id uuid`, `p_yeni_oncelik bigint`, `p_gerekce text` (boş olamaz) | `{ id, onceki_oncelik, yeni_oncelik }` | `42501` (`rezerv`); `REZERV_YOK`; `REZERV_AKTIF_DEGIL`; `GEREKCE_GEREKLI`; aynı `(model, depo)` içindeki aktif satırlar arasında yeniden sıralar, `admin_audit_log`'a önceki ve yeni değerle yazar, aynı işlemde `stok_bekleyen_yenile_ic` |

Kilit sırası §9 genel kuralıdır (`(model, depo)` bakiye satırı, sonra rezerv satırı). Süresi geçmiş `elle` rezerv bu işlevlerde aktif sayılmaz ve ilk yazan işlev onu `dustu/sure` yapar.

### A2. Canlı rol ölçümü (26 Aralık, tek salt okuma sorgusu; yalnız rol adı ve sayı, kişisel veri okunmadı)

| Kaynak | Değer ve sayı |
|---|---|
| `user_profiles.role` | `super_admin` 2, `admin` 1, `user` 1 (toplam 4 profil; `warehouse`, `sales`, `moderator`, `viewer` kullanıcısı **0**) |
| `tenant_modules.modul` (tek kiracı) | `cari`, `katalog`, `magaza`, `muhasebe`, `satinalma`, `satis`, `servis`, `stok`, `uretim` (1'er) |

**İkinci salt okuma sorgusu (26 Aralık, OPS izniyle; yalnız rol adı ve sayı):** `tenant_roles` 8 satır, hepsi sistem rolü, **firma rolü 0**: `super_admin`, `admin`, `moderator`, `warehouse`, `sales`, `viewer`, `user`, `muhasebe` (kiracı başına bir). `kullanici_rol` **0 satır** (atanmış rol yok; `erp_yetki_ic` `user_profiles.role`'e düşer). Canlı eylem kümeleri ERP1A tohumuyla **birebir aynı**: `admin` stok dahil 9 modülde `gor, ekle, degistir, onayla, sil, maliyet, ayar, firma_ayar`; `super_admin` ek olarak `kullanici`; `warehouse` yalnız `stok` modülünde `gor, ekle, degistir, ayar`; `sales` `satis, cari, servis` modüllerinde `gor, ekle, degistir`; `moderator` `katalog, magaza`; `muhasebe` yalnız `muhasebe`; `viewer` modülsüz `gor`; `user` boş.

### A3. Rol eşlemesi ve §6 matrisinden TEK sapma

Rol kaynağı `tenant_roles` (ERP1A:670-690, prototip `moduller.js` ROLLER/YETKI birebir): `super_admin` ve `admin` stok modülünde `gor, ekle, degistir, onayla, sil, maliyet, ayar` (super_admin ek `kullanici, firma_ayar`); `warehouse` stok modülünde `gor, ekle, degistir, ayar`; `sales`, `moderator`, `viewer`, `user`, `muhasebe` stok modülünde yetkisiz (`viewer` modülsüz, yalnız `gor` eylemi, modülü olmadığı için stok görmez). `erp_yetki_stok_k` yeni bir rol tablosu açmaz, bu eylem kümesini şöyle okur:

| `erp_yetki_stok_k` eylemi | `tenant_roles.eylemler` karşılığı (stok modülü şartıyla) | admin / super_admin | warehouse | diğer |
|---|---|---|---|---|
| `gor` | `gor` | evet | evet | hayır |
| `ekle` | `ekle` | evet | evet | hayır |
| `rezerv` | `degistir` | evet | evet | hayır |
| `sayim` | `degistir` | evet | evet | hayır |
| `ters` | `onayla` | evet | **hayır** | hayır |
| `maliyet` | `maliyet` | evet | **hayır** | hayır |
| `ayar` | `ayar` | evet | **evet** | hayır |

**Sapma ve karar (OPS onayı, 26 Aralık):** §6'daki ilk matris `ayar` için warehouse'a "hayır" diyordu; canlı rol tablosu ve prototip `moduller.js` ona stok `ayar` veriyor (ERP1A:43 notu da "stok ayarı için"). **Rol tablosu esas, ikinci yetki kaynağı açılmaz:** `erp_yetki_stok_k` yetkiyi `tenant_roles.eylemler`'den okur, kendi liste taşımaz; warehouse `ayar` = evet (depo, kritik eşik, takip bayrakları, toplu açma, `stok_takip` kapatma). Diğer satırlar tabloyla karşılaştırıldı: `ters` (`onayla`) ve `maliyet` için warehouse'ta eylem yok, yani "hayır" tabloyla **uyuşuyor**; `gor`, `ekle`, `rezerv`, `sayim` (`degistir`) uyuşuyor. Tek sapma `ayar`; bugünkü etkisi sıfır (warehouse'a atanmış kullanıcı 0, `kullanici_rol` boş).

**Recep'e migration onayında gidecek tek cümle (hazır metin):** "Stok ekranlarında depo sorumlusu rolü hareket girebilir, sayım yapabilir, ayırma yapabilir ve stok ayarlarını (depo, kritik eşik, takip bayrağı) değiştirebilir; ters kayıt ve maliyet görme yalnız yönetici ve sahip rollerinde kalır; bu yetkiler rol tablosundan okunur, başka bir yerde ayrıca tutulmaz."

### A4. Gölge test kolları (`golge-kur.mjs`, `-v ON_ERROR_STOP=1`; her satır: kol, beklenen)

| No | Kol | Beklenen sonuç |
|---|---|---|
| G1 | D1 sayı: metin `"1.000"`, 4 ondalık, 0, negatif | hepsi `STOK_MIKTAR_GECERSIZ`, sessiz yuvarlama yok |
| G2 | D2 tarih: ileri tarihli elle hareket, ISO dışı, geçmiş `bitis` | reddedilir; belge kaynaklı çağrıda tarihi belge işlevi doğrular |
| G3 | D3: ters kayıt kilitli dönemde; ters kayıt depoyu eksiye düşürür | reddedilir |
| G4 | D4: belge kaynaklı hareketi `stok_hareket_ters` ile terse çevirme | reddedilir; `stok_belge_ters_ic` ile geçer |
| G5 | D5 seri: sayı ≠ miktar, çift stokta seri, çıkışta stokta olmayan seri, transferde seri taşıma, `seri_takibi` stok > 0 iken kapama | kurallara göre red/geçiş |
| G6 | D6: `service_role` ile INSERT/UPDATE/DELETE/TRUNCATE (stok tabloları), tetikle UPDATE/DELETE | hepsi reddedilir; yalnız `*_ic` yazar |
| G7 | Kiracı sızıntısı: yabancı model/depo/yapan/sayim her işlevde | reddedilir |
| G8 | Rol × eylem (A3 tablosu): `super_admin`, `admin`, `warehouse`, `sales`, `viewer`, `user`, modülsüz kiracı | tablo birebir |
| G9 | M1 regresyonu: panel kaynaklı modeli paket yazamaz | hâlâ reddedilir |
| G10 | Kapı: etiketsiz doğrudan `stok_adedi` yazımı; etiket işlem sonrası geri bırakılır | 42501; sonraki katalog yazımı 42501 almaz |
| G11 | Kayıp güncelleme: paket UPDATE sürerken eşzamanlı hareket | sonda `stok_adedi` = Σ hareket, `dusuk_stok_esigi` = pakettekiler |
| G12 | Deadlock: çapraz sıralı iki model; rezerv düşme ‖ giriş (aynı model-depo); A→B ‖ B→A transfer; iade ‖ ters | 40P01 yok ya da yeniden denemeyle geçer |
| G13 | İlk INSERT yarışı: paket ‖ `stok_ayar_yaz` | 23505 yakalanır, UPDATE'e düşer, kayıp yok |
| G14 | Açılış tekilliği: model-depo başına ikinci `acilis` | reddedilir |
| G15 | E3: aynı irsaliye satırı ikinci çıkış; sevk/ters/iade için `belge_id`/`belge_satir_id` boş; `siparis_iade` için `siparis_satir_id` boş; sevkte `siparis_satir_id` boş (siparişsiz irsaliye) | tekrar no-op sonuç döner; boş alan CHECK reddi; siparişsiz sevk geçer |
| G16 | Sevk: çift düşüm yok; kısmi sevk; irsaliye iptali (ters giriş + rezerv yeniden aktif) | bakiye ve `kullanilan` tutarlı |
| G17 | İade Σ: serbest = Σsevk − Σters − Σiade; ters sonrası; iadesi yapılmış satırın sevk iptali; farklı depoya eşzamanlı iki iade | fazlası reddedilir, sevk iptali reddedilir, advisory kilit serileştirir |
| G18 | `stok_bekleyen_yenile_ic`: giriş sonrası bekleyen karşılanır; kısmi sevk sonrası sahte `bekleyen_baslangic` yok; `oncelik_yaz` sonrası işaret yeniden hesaplanır | `INV-STOK-BEKLEYEN` eşit |
| G19 | Bekçiler `INV-STOK-OZET`, `INV-STOK-BEKLEYEN`, `INV-STOK-YAZICI` | yeşil; yazma grant'i olan rol bulunursa kırmızı |
| G20 | `stok_takip`: takipsiz modelde elle hareket hata, belge çağrısı atlama; satırı yalnız `stok_ayar_yaz` yaratır; kapatma önkoşulu (bakiye 0, aktif rezerv yok); toplu açma | kurallara göre |
| G21 | Transfer `stok_kullanilabilir_ic`'ten fazlasını alamaz (eksi ayarı açıkken de) | reddedilir |
| G22 | Elle rezerv süre dolumu: geçmiş `bitis` aktif sayılmaz, ilk yazan `dustu/sure`; `siparis`/`servis` rezervi süreyle düşmez | beklendiği gibi |
| G23 | Eksi stok: ayar kapalıyken elle çıkış reddi; açıkken depo düzeyinde geçer; online rezervde eksi yok (bekleyen) | beklendiği gibi |
| G24 | Tip değişimi: `katalog_tablo_kurali`, `katalog_dogrulama_tetik`, `misafir_siparis_olustur`, `katalog_panel_model_liste` `numeric` ile çalışır; satır varken migration denetimi durur | geçer / durur |
| G25 | Geri alma dosyası temiz koşar; tip geri çevirme ondalıklı değer varken başarısız | beklendiği gibi |
| G26 | Sayım yarışı: bitirme sırasında araya giren hareket (`son_hareket_sira`) | bitiş durur, satır işaretlenir |
| G27 | `p_istek` tekrarı: aynı içerik mevcut sonucu, farklı içerik hata | beklendiği gibi |
| G28 | Hata yolları: kiracı yok, yetki yok, boş satır dizisi, kötü tip, `stok_modulu_yok` | sabit hata kodları |

Kanban: KTL-349, KTL-352
