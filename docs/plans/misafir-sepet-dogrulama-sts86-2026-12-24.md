# Misafir sepet doğrulama paketi (STS-86, STS-76 yol A) — PLAN v5, 24 Aralık 2026

> v5: 4. tur KOŞULLU (migration yazımına başlanabilir; Edge kodu İyzico ölçümünden sonra). K-1..K-6 kararları "v5 eki"nde (§5 sonu) ve §4 şema satırlarında; v4 metniyle çelişirse v5 eki kazanır.

**Yöneten cetveller:** `checkout-payment-standard.md`, `satis-kipi-gecis-standard.md` §3, `payment-ledger-standard.md`, `pricing-standard.md` §5 ve §8, `quote-standard.md` §2.5.1 ve §7, `edge-function-security-standard.md` (R5, §3.2). Kart: STS-86. Karar: OPS, 24 Aralık (yol A: prototipte misafir akışı var).
**Durum:** plan v4 (v1 BLOK 7K/9Y/7O; v2 dar BLOK N1-N6; v3 dar BLOK B1-B9; hepsi bu sürümde ait oldukları bölümlere işlendi, eski çelişen cümleler silindi). Kod yok. Sıra: plan-challenger (4. tur, yalnız B1-B9) → kod öncesi iki ölçüm → kod → güvenlik incelemesi (2 tur) → önce migration PR, sonra Edge PR (OPS Recep'e sorar; SATIŞ birleştirmez).

## 1. Ölçülen gerçekler (24 Aralık, master a59055866, canlı yalnız SELECT)

- `order-validate` (v169, JWT zorunlu): sunucu sepetini okur; çıktıda `grand_total`, kargo, KDV toplamı yok; bireysel müşteride `gross_price` (KDV dahil) döner; bayiye segment listesi verir; kusurları: `|| rows[0]` ile süresi geçmiş fiyat, ham `products.price` yedeği, `products`'ta olmayan kalemi sessiz atlama, `status`/`deleted_at` sormama.
- `iyzico-payment` (v298, `verify_jwt` varsayılan true; `config.toml`'da yok): anon anahtar da `Authorization` olarak gider; `resolveCaller` başlık yok / anon anahtar / geçersiz JWT'yi aynı `ANONYMOUS`'a indirir (`caller.ts`), L220 yine 401. String `amount` kontrolü atlar. Sipariş yazımı `index.ts` içinde, yalnız `payment_token` saklanır (PATCH cevabına bakılmaz, ağ hatası yutulur); `basketId` ve `conversation_id` damgası her istekte yeniden üretilir. Kargo İyzico sepetine girmez; `iyzico-callback` `price = total_amount` tam eşitliği ister (`odeme_eslesme.ts`, tolerans yok); reddedilen kartta `status='pending'`, `payment_status='failed'`, token dolu kalır (`odeme_yazim_kapisi.ts` `BASARI_ONCESI`, yeniden deneme açık). Coupon 0; yasal onay sunucuda doğrulanmaz; idempotency yok; rate limit 30/dk fail-open; IP `x-real-ip`/`x-forwarded-for` ilk öğesi.
- `order-housekeeping`: token'lı sipariş 15 dk, token'sız 30 dk, ikisi de `created_at`'ten sayılır; ödenmemiş form sorgusu `status:success` + `SUCCESS` dışı `paymentStatus` ise siparişi iptal eder (İyzico `retrieve` cevap biçimi ÖLÇÜLMEDİ).
- DB: `venthub_orders.user_id NOT NULL`; `venthub_order_items.product_id` FK `products`; `venthub_returns.user_id`, `payment_transactions.user_id` NOT NULL; `anonymize_user_personal_data` yalnız `user_id`; `orders_select_policy` `auth.uid()` (null eşleşmez); `cancelled` çıkışsız (monoton durum tetiği); orders'ta kargo kolonu yok; `checkout_form_url` kolonu YOK.
- **Katalog:** `katalog_model` yayında 1301; `products`'ta aynı SKU yalnız 440; 861'i sipariş kalemi yazamaz; 1301'in tamamı `teklif_modu=true`; `vitrin_fiyat` canlıda yok, `katalog_model_fiyat` 0 satır.
- **Kargo kaynağı:** `firma_ayar.magaza` (`kargo_modeli sabit|esik|agirlik`, `kargo_ucreti`, `ucretsiz_kargo_siniri`, `kargo_taban`, `teslimat_*`); canlıda değer satırı yok; **KDV oranı anahtarı YOK** ve doğrulama işlevi tanımsız anahtarı reddeder (`firma_ayar_bicim_gecerli`).
- Site ödeme formu iki onay topluyor (`onBilgi`, `mesafeli`); tel anahtarları `kvkk`, `distanceSales`, `preInfo`, `orderConfirm` `{accepted, ts}`. `apps/site` içinde `shopping_carts` kullanan üretim kodu yok; `odemeGonder` her denemede önce sepeti doğrular.
- Emsal: migration `20261223200000_sts61_teklif_kabul_*` (HMAC belirteç, tek kullanımlık kod, yalnız service_role); `satis-talep-guest` (HMAC, IP zinciri, 10 dk idempotency); `satis_talep_imha` günlük temizleme (pg_cron kurulu). STS-73 ile kesişim yalnız kalıp.
- **Ölçülmedi (kod öncesi ölçüm):** (1) canlı site anahtar ailesi (`sb_publishable_…` mi, anon JWT mi) ve uçtaki `SUPABASE_ANON_KEY` değeri (N4; `verify_jwt` kararı buna bağlı); (2) İyzico ödenmemiş form `retrieve` cevap biçimi (B1 şiddeti); (3) IP başlık zinciri; (4) repo–canlı Edge eşleşmesi; (5) `iyzico-refund` misafirde.

## 2. Kapsam kararları

- **K1 satılabilir küme:** `products` (`status='active'`, `deleted_at IS NULL`, stok) ∩ `katalog_model` (`durum` yayında, `teklif_modu=false`) SKU eşleşmesi; ikisi de şart; SKU deseni `^[A-Z0-9-]+$`, uç girdiyi büyük harfe normalleştirir. Bugün küme 0 (hepsi teklif modunda); paket karanlık yayınlanır. Test kapısı: sepete girebilen her SKU sipariş kalemi yazabilir. Alternatifler (kalemi `katalog_model`'e bağlama; `vitrin_fiyat` bekleme) OPS kararında; plan (a)'ya göre yazıldı.
- **Oturumlu kullanıcı (N2):** belirteç varsa sepet yolu koşar. Geçerli kullanıcı JWT'si → sipariş `user_id` JWT'den, `misafir=false`. JWT yok / anon anahtar → misafir. Geçersiz JWT → 401; ağ/geçici hata → 503. `service_role` değeri → 401. **Bayi segmentli kullanıcı bu pakette sepet yolundan ödeyemez** (`sepet-dogrula` yalnız bireysel fiyat hesaplar; segment `BAYI_YOLU_KAPALI` 403); bayi fiyatı ayrı karar. Kullanıcı kiracısı ≠ sunucu kiracısı → 403.
- **Eski JWT/`order-validate` yolu (belirteçsiz istek) bu pakette DEĞİŞMEZ** (kod, davranış, sertleştirme yok); aynı sertleştirmelerin o yola uygulanması ayrı kart (§9-4).

## 3. Hedef akış (satış kipi açıkken; bugün kapalı)

1. İstemci `{kalemler: [{sku, adet}], teslim_yontemi, istek_anahtari}` ile `sepet-dogrula`'yı çağırır (anon anahtar). Başka alan yok.
2. Uç satış kapısını okur (kapalı → 403 `SALES_CLOSED`, kayıt yok), sıkı doğrular, fiyat/stok/KDV/kargoyu sunucuda hesaplar, `misafir_sepet` kaydı yazar, `{sepet_belirteci, kalemler, ara_toplam, kdv, kargo, genel_toplam, para_birimi, son_kullanma, uyarilar, odeme_surdurulebilir}` döner.
3. Ödeme formu `iyzico-payment`'a `sepet_belirteci` + müşteri/adres/yasal onaylar gönderir. Uç doğrulama ve tutar kontrollerini yapar, `misafir_siparis_olustur` sepeti tüketip siparişi/kalemleri aynı işlemde yazar, sonra form açma (§5 sürdürme tablosu) ve İyzico çağrısı.

## 4. Veri modeli (migration; geri alma betiği zorunlu; kolon listesi TEK yerde)

**`misafir_sepet`:** `id`, `tenant_id NOT NULL`, `belirtec_ozeti` (HMAC-SHA256 hex64), `sir_surumu`, `istek_anahtari uuid`, `govde_ozeti` (HMAC hex64: kalem listesi + teslim yöntemi), `durum` (`hazir|kullanildi|iptal`), `son_kullanma` (30 dk; üst 60), `kalemler jsonb`, `ara_toplam_net_kurus`, `kdv_kurus`, `kargo_kurus`, `kargo_kdv_kurus`, `genel_toplam_kurus`, `para_birimi`, `teslim_yontemi`, `istemci_ozeti` (IP HMAC), `siparis_id`, `kullanildi_at`, zaman damgaları.
- Kalem satırı: `urun_id, sku, ad, adet, birim_brut_kurus, birim_net_kurus, kdv_orani, fiyat_listesi_id`; kalem `brüt` ve `net` BİRLİKTE doluysa geçerli, aksi `FIYAT_YOK`; net brütten türetilmez (`pricing-standard.md` §5); `kdv = brüt − net`.
- Toplam kuralı: `ara_toplam_net = Σ net×adet`, `kdv_kurus = Σ (brüt−net)×adet + kargo_kdv_kurus`, `genel = ara_toplam_net + kdv_kurus + kargo_kurus`; İyzico `price = Σ brüt×adet + kargo (KDV dahil)`; eşitlik kapısı tolerans yok.
- Kısıtlar: tutarlar ≥ 0; `CHECK (genel_toplam_kurus = ara_toplam_net_kurus + kdv_kurus + kargo_kurus)` (K-4); kalem sayısı 1-50; `UNIQUE (tenant_id, istek_anahtari)`; `UNIQUE (tenant_id, belirtec_ozeti)`; `CHECK (durum<>'kullanildi' OR (kullanildi_at IS NOT NULL AND siparis_id IS NOT NULL))`. RLS açık, politika yok, `anon`/`authenticated` hakları geri alınır, yalnız service_role.

**`venthub_orders` ek kolonları:** `misafir boolean NOT NULL DEFAULT false`, `misafir_sepet_id UNIQUE`, `kargo_tutari`, `anonimlestirildi_at timestamptz`, `checkout_form_url`, `form_acildi_at`, `form_kilidi_at` + `form_kilidi_sahibi uuid` (sahiplenme; token yazımı bu değere de koşullu, K-2), `onceki_odeme_tokenlari text[] NOT NULL DEFAULT '{}'` (yeni token yazılırken eskisi aynı UPDATE'te diziye taşınır, K-1). `user_id` NULLABLE. CHECK: `user_id IS NOT NULL OR anonimlestirildi_at IS NOT NULL OR (misafir AND customer_email IS NOT NULL)`. `subtotal_snapshot` = kargosuz ürün toplamı.
- Önce okuyucu taraması (admin, `order-paid-webhook`, `order-confirmation`, raporlar, `iyzico-callback`, `iyzico-refund`, `orderStatusService.syncReturnsRecord` [00000000 user_id ile düşer → misafirde iade kaydı atlanır ve hata okunur], `venthub_returns`/`payment_transactions` NOT NULL, `anonymize_user_personal_data` için misafiri e-posta/sipariş üzerinden kapsayan ek işlev); sonuç "dokunulacak okuyucular" listesi olarak PR'a yazılır. Taranmadan nullable'a geçilmez. Migration "yalnız ekleme" DEĞİLDİR (DROP NOT NULL + CHECK): önce migration PR, uygulandıktan sonra Edge PR.
- **Belirteç türetme (K3, O-g):** belirteç = HMAC(sunucu_sırrı[sir_surumu], `tenant|istek_anahtari|govde_ozeti`); ham saklanmaz. Aynı anahtar + aynı gövde: `hazir` → aynı kayıt/belirteç; `kullanildi` → bağlı siparişe bakılır, `odeme_surdurulebilir` döner (409 değil; sürdürülemezse 409 `SEPET_KULLANILDI`); süresi dolmuş → 409 `SEPET_SURESI_DOLDU`; farklı gövde → 409 `ISTEK_ANAHTARI_CAKISTI`; eşzamanlı iki istek: UNIQUE ihlali yakalanır, kazanan döner. Sır döndürülünce `hazir` kayıtlar geçersiz; `kullanildi` sepetlerin sürdürülmesi için eski sır sürümü `SIR_ESKI_SURUM_PENCERESI` (24 saat) boyunca doğrulamada kabul edilir (kabul edilen ödünleşim).
- **`misafir_siparis_olustur(...)` (SECURITY DEFINER, `search_path` sabit, yalnız service_role) sırası (B7):** (1) sepet satırı `SELECT … FOR UPDATE` ile kilitlenir ve koşullar doğrulanır (`durum='hazir'`, süre, kiracı); (2) stok yeniden ölçülür; (3) `venthub_orders` + `venthub_order_items` INSERT; (4) sepet `durum='kullanildi'`, `siparis_id`, `kullanildi_at`. **Her ret `RAISE`** (tüm işlem geri alınır; sepet yanmaz, sahipsiz sipariş kalmaz); `misafir_sepet_id UNIQUE` ihlali `SEPET_KULLANILDI`'ya çevrilir.
- Günlük temizleme (pg_cron): `hazir` ve 24 saat önce dolmuş kayıtlar silinir; `kullanildi` kayıtlar silinmez.
- **Geri alma:** ÖNCE uç kapatılır (Edge önceki sürüm; açık formların callback'i çalışmaya devam eder), SONRA tablo kilidi altında "misafir sipariş var mı" denetimi: yoksa tam geri alma; varsa tablo ve kolonlar KALIR (`SET NOT NULL` geri dönülemez, `misafir_sepet` silinmez).

## 5. Edge uçları

### `sepet-dogrula` (yeni; `verify_jwt` kararı anahtar ailesi ölçümünden sonra; gövdede kimlik kontrolü R5)
- Girdi sıkı (zod strict), gövde ≤ 16 KB, POST+OPTIONS, CORS kanonik allowlist; bilinmeyen alan (fiyat/tutar/tenant) 400. **Kiracı:** tek kaynak sunucu ortam değişkeni, yoksa 503; tüm sorgularda süzgeç.
- **Fiyat:** saf fiyat işlevi `_shared`'a çıkarılır (Altyapı onayı OPS üzerinden; vermezse paket bekler, kopya yapılmaz): geçerlilik penceresi dışı reddedilir, ham fiyat yedeği yok, `products`'ta olmayan kalem `URUN_BULUNAMADI`, `status`/`deleted_at`/`teklif_modu` sorulur, brüt+net birlikte yoksa `FIYAT_YOK`. Farklar `order-validate` ile testte adıyla yazılır.
- **Kargo (K-4):** panel değeri `kargo_ucreti` KDV DAHİLDİR; net türetilir, `kargo_kdv = brüt − net`; `ucretsiz_kargo_siniri` brüt ürün toplamıyla karşılaştırılır; toplamda `kargo_kurus` nettir. `firma_ayar.magaza`; `sabit`/`esik` desteklenir, `agirlik` → `KARGO_MODELI_DESTEKLENMIYOR`; değer satırı yoksa uç kapalı (fail-closed); `teslim_yontemi='magaza'` → kargo 0. **Kargo KDV oranı kaynağı** `magaza`'ya yeni `kargo_kdv_orani` anahtarı (migration, `firma_ayar` sahibiyle); YALNIZ kargo > 0 iken aranır, yoksa uç kapalı.
- **Koruma:** IP zinciri `satis-talep-guest` kalıbı ("doğrulanmadı" PR'a yazılır); `bump_rate_limit` cevabı ayrıca doğrulanır (boş/bozuk → 503); IP başına 20/dk; genel 600/dk tavan 429 değil alarm, yalnız doğrulamadan geçmiş isteklerde sayılır; sır ≥ 32 karakter yoksa 503; hata gövdesi allowlist kod; kişisel veri günlüğe girmez; sayaç anahtarında ham belirteç değil özet.

### `iyzico-payment` misafir/sepet dalı
- **Dal koşulu:** `sepet_belirteci` gövdede varsa sepet yolu (§2 kimlik tablosu). Ayrı dosya `misafir.ts`; mevcut JWT işleyicisi DEĞİŞMEZ. `verify_jwt=false` yapılırsa JWT zorunluluğu belirteçsiz istek için gövdede kodla yeniden kurulur (belirteçsiz + geçerli kullanıcı JWT'si yoksa 401); `config.toml` değişikliği tüm fonksiyonları yeniden dağıtır, PR'da yazılır. **Kimlik ayrımı** için misafir dalında ayrı kimlik okuması kullanılır (`caller.ts` `_shared` değişmez): başlık yok veya değer bilinen anon/publishable anahtar → misafir; `service_role` → 401; diğer değer `getUser`, başarısızsa 401, ağ hatası 503.
- **Sertleştirmeler (yalnız sepet yoluna):** (a) tutar string/eksik/NaN/negatif → `AMOUNT_INVALID`; (b) `mismatches`/`stock_issues` doluysa ödeme yok; (c) fiyatsız/0 satır ödeme yok; (d) kupon kodu `COUPON_DISABLED`; (e) yasal onay kapısı. Oturumlu ve misafir aynı sertleştirmeden geçer.
- **Tutar:** `price = paidPrice = genel_toplam_kurus/100`; kargo İyzico sepetine YALNIZ > 0 iken ve SON kalem olarak eklenir (kısmi iade ilk kalemi kullanır); kalemler toplamı = price = `total_amount` = `genel_toplam` (kargolu/kargosuz/eşik üstü testleri).
- **Yasal onay:** zorunlu küme MEVZUAT ile kesinleşir (form iki onay topluyor; ya form eşitlenir ya küme daraltılır); sürüm ve zaman damgası sunucuda atanır; istemci `ts`'si yazılmaz.
- **Ödemeyi sürdür durum tablosu (N1, B1-B4):** sipariş `status` + `payment_status` + token üçlüsüyle:

| `status` | `payment_status` | `payment_token` | Cevap |
|---|---|---|---|
| (sepet `hazir`, sipariş yok) | — | — | tüket+yaz, form aç |
| `pending` | `pending` | yok (başlatma hatası/kayıp cevap) | sahiplen, yeni form aç |
| `pending` | `pending` | var, form süresi içinde | yeni form AÇILMAZ; saklı `checkout_form_url` döner (token ezilmez) |
| `pending` | `pending` | var, form süresi dolmuş | 409 `FORM_SURESI_DOLDU` (yeni sepet) |
| `pending` | `failed` (kart reddi) | var | aynı siparişte YENİ form açılır (eski token geç callback'i `BASARI_ONCESI` kuralıyla yine eşleşir; yeni token eskisini ezmeden `payment_token` güncellenir, eski form süresi dolana dek yok sayılmaz → test kolu); çift tahsilat `DUPLICATE_CHARGE` alarmı |
| `paid` / `processing` | — | — | 409 `SEPET_KULLANILDI` |
| `cancelled` | — | — | 409 `SEPET_KULLANILDI` (çıkışsız) |

  - **Sahiplenme (B4):** `form_kilidi_at` boş ya da N sn'den eski ise koşullu UPDATE ile alınır; süreç ölürse kilit N sn sonra düşer; token + `checkout_form_url` + `form_acildi_at` yazımı doğrulanmadan (satır sayısı/hata) URL müşteriye dönülmez; token yazımı `status=eq.pending` koşulludur, 0 satır → URL verilmez.
  - **Housekeeping (B1):** `order-housekeeping` bu pakete girer: token'lı siparişte süre `form_acildi_at`'ten sayılır; yaş filtresi iptal denetiminde de aynı kolonu kullanır; token'sız sipariş 30 dk sonra iptalinde sahiplenme kilidi dolu ise atlanır.
  - `basketId = venthub_orders.id` (biçim A); sürdürmede `conversation_id` damgası yeniden ÜRETİLMEZ (ilk damga saklanır); sürdürme gövdedeki adres/müşteriyi değil sipariş satırını kullanır.
- **Satış kipi (O3):** kip kapalıyken misafir uçları 403; kip açılışında misafir dalı için `satisKipiKarari` kimliksiz bağlam alır (tek yer; `satis-kipi-edge.test.ts` `userId: user_id` aramasıyla uyum için ayrı sürüm); sandbox denemesi ayrı kart (bu pakette gerçek deneme yok).
- **Ödeme ucu hız sınırı:** sepet dalı kapalı-başarısız, IP zinciri `sepet-dogrula` ile aynı, belirteç özeti başına 5 deneme/saat.

### Bekçi (N6, B10)
`INV-SATIS-KIPI-EDGE-1` ve R5 testinin evreni işlev klasöründeki tüm dosyalar + `rpc/misafir_siparis_olustur` çağrısı; kapı ile RPC AYNI dosyada (`index.ts` orkestrasyonu kapıdan sonra `misafir.ts`'i çağırır, sıra davranış testiyle ölçülür); `sepet-dogrula` kapısı adıyla eklenir; sabotaj kolları (kapıyı sil → kırmızı).

### v5 eki: 4. tur (K-1..K-6) kararları
- **K-1 (ret sonrası çift form/eski token):** `failed` satırında uç önce GEÇERLİ token'ı İyzico'ya sorar: açık ret → yeni form; ödenmemiş/açık form → saklı URL; başarılı → yeni form yok, sonuç callback'e işletilir; hata/ağ → 503. Housekeeping iptalden önce `onceki_odeme_tokenlari`'nı da sorar (callback gövdede `token` kabul ettiği için callback değişmez); biri başarılı/belirsizse iptal edilmez. Test: ret→yeni form→ikinci istek aynı URL; ret→yeni form→eski token ödenmiş+callback kayıp→iptal edilmez.
- **K-2:** kilit süresi N sayı olarak yazılır ve İyzico çağrı zaman aşımından BÜYÜK olur (çağrıya açık zaman aşımı); token yazımı `form_kilidi_sahibi` eşitliğine koşullu; 0 satır → URL verilmez.
- **K-3:** housekeeping süzgeci `form_acildi_at`, o boşsa `created_at` (`or=(form_acildi_at.lt.X,and(form_acildi_at.is.null,created_at.lt.X))`); iptal PATCH'i aynı yaş koşulunu ve okunan `payment_token` eşitliğini taşır; "kilit N sn'den yeniyse atla"; eşik form süresinden kısa olamaz; eski yol siparişi için regresyon + NULL `form_acildi_at` conformance kolu.
- **K-5:** `status <> 'pending'` olan her sipariş (confirmed/shipped/delivered/cancelled) ve tabloda eşleşmeyen her üçlü 409 `SEPET_KULLANILDI`; kilit doluysa 409 `FORM_HAZIRLANIYOR` + yeniden deneme süresi; sürdürme kararı saf işlev, `status × payment_status × token` kümesi testte tamamen dolaşılır. Tablodaki "`paid/processing`" satırı "`confirmed` ve diğer pending-dışı" olarak okunur. `IZINLI_SUNUCU_KODLARI`'na `ISTEK_ANAHTARI_CAKISTI`, `URUN_BULUNAMADI`, `KARGO_MODELI_DESTEKLENMIYOR`, `FORM_HAZIRLANIYOR` eklenir.
- **K-6:** belirteç ve gövde özeti satırın kendi `sir_surumu` değeriyle hesaplanır; ortamda geçerli+önceki sır, sürüm numaraları ve öncekinin BİTİŞ ANI tutulur (bitiş yoksa önceki sır kabul edilmez); önceki sürümle gelen `hazir` sepet 409 `SEPET_SURESI_DOLDU`; testler: eski sürüm+`kullanildi` kabul, eski sürüm+`hazir` ret, bitiş geçmiş ret.
- **İyzico ölçümüne eklenenler (Edge öncesi):** formun ömrü (`tokenExpireTime`), reddedilen formun yeniden ödenip ödenemediği, ödenmemiş formun `retrieve` cevabı.

## 6. apps/site tarafı

`sunucuSepetiDogrula` yeni uca geçer (yalnız `sku`/`adet`/`teslim_yontemi`), `GENEL_TOPLAM_ALANI` yeni cevaba bağlanır, kip kapalıyken HİÇ ağ çağrısı yok. Sözleşme listeleri aynı PR'da: `ODEME_ISTEGI_ALANLARI`'na `sepet_belirteci`; `IZINLI_SUNUCU_KODLARI`'na `SEPET_KULLANILDI`, `SEPET_SURESI_DOLDU`, `FORM_SURESI_DOLDU`, `COUPON_DISABLED`, `AMOUNT_INVALID`, `SALES_CLOSED`, `URUN_SATILAMAZ`, `FIYAT_YOK`, `STOK_YETERSIZ`, `BAYI_YOLU_KAPALI`; adaptör cevabı `sku` ile eşler. Form `onGonder` bağı (STS-76 parça 5) ayrı ince PR; şalter kapalı.

## 7. Kapsam dışı
STS-73 uçları, 3DS/iframe, başarı yüzeyi, `apply-coupon` hijyeni, kuponu tahsilata yansıtma, canlı deploy doğrulaması, açılış önkoşulları, eski JWT yolu sertleştirmesi (§9-4), `kargo_modeli=agirlik`, bayi sepet yolu.

## 8. Test ve kanıt planı
- SQL/PG gerçek testleri (`VENTHUB_TEST_PG_ZORUNLU=1`): RLS, CHECK'ler, UNIQUE'ler, `misafir_siparis_olustur` yarışı (iki eşzamanlı → tek başarı), 0 satır/süre dolmuş/stok yetersiz → tam geri alma (sahipsiz sipariş yok), süre dolumu, kiracı ayrımı, anonimleştirme CHECK'i, temizleme; sabotaj-geri alma.
- Edge: sıkı şema, sınırlar, `FIYAT_YOK` (`net_price` boş dahil), `URUN_SATILAMAZ`, `STOK_YETERSIZ`, idempotency (aynı/farklı gövde, aynı belirteç), rate limit boş gövde → 503, kip kapalı → yazım yok, CORS, günlükte kişisel veri yok, fiyat eşdeğerlik testi (bilinçli farklar adıyla), kimlik tablosu (başlık yok/anon/geçersiz JWT/`service_role`/ağ hatası/geçerli JWT/kiracı uyuşmazlığı/bayi).
- `iyzico-payment`: sürdürme tablosunun her satırı (çift tık, kayıp cevap, kart reddi sonrası yeni form, token ezilmemesi, token yazım hatası → URL verilmez, kilit düşmesi); sürdürülen siparişte housekeeping iptal ETMEZ (15 dk `form_acildi_at`); kargolu/kargosuz/eşik üstü eşitlik; çift tüketim; string amount; yasal onay eksik; kupon; İyzico hatası → sepet yanmaz; **eski JWT yolu davranışı DEĞİŞMEDİ** (regresyon).
- Site/sözleşme: invoke sayısı 0, ortak şema, sepet-uygunluk kapısı (K1). Bekçi sabotajları.
- security-reviewer 2 tur; mutasyon yoklaması bağımsız doğrulayıcıyla.

## 9. Yayın ve açık kararlar
Sıra: migration PR (Recep onayı) → uygulanma doğrulaması → Edge PR (Recep onayı) → karanlık yayın (kip kapalı → 403). Satış kipini açmak ayrı karardır.

1. **K1 katalog kapsamı:** (a) önerim — OPS kararı bekleniyor.
2. **Kargo değerleri + `kargo_kdv_orani` anahtarı:** ücret/eşik/oran prototipten OPS'tan; anahtar `firma_ayar` sahibiyle migration.
3. **Kupon:** kapalı.
4. **Eski JWT yolu sertleştirmesi:** ayrı kart (önerim); numara OPS'tan.
5. **`_shared` fiyat işlevi:** Altyapı onayı (OPS üzerinden).
6. **Yasal onay kümesi:** MEVZUAT.
7. **Bayi sepet yolu:** bu pakette kapalı; ayrı karar.
8. **O-d notu:** ikinci tur raporunda "O-d" etiketiyle bildirilen madde metinde ayrı etiketle bulunamadı; içeriği (CHECK/anonimleştirme) §4'e `anonimlestirildi_at` ile işlendi; çürütücü teyit etsin.
