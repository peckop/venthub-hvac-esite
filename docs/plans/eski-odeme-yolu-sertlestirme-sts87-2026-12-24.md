# STS-87 — Eski ödeme yolunda (JWT) tutar, kupon, yasal onay ve satır fiyatı sertleştirmesi

Durum: PLAN v2 (24 Aralık 2026; v1 plan-challenger DAR BLOK → B1-B4, Y1-Y3, O1-O5 işlendi). Kart: STS-87. Yöneten cetveller: `docs/standards/checkout-payment-standard.md`, `payment-ledger-standard.md`, `edge-function-security-standard.md`. Ölçüm tazeliği: **kod okuması** (24 Aralık, dal `claude/satis-sts5960`, master `b66ffbc0d`) + **canlı salt-okuma sayımı** (24 Aralık, yalnız toplamlar): `products` 442 satır, 68'inde `price` dolu ve HEPSİ 0 (pozitif yok); `cart_items` 0 satır (`quantity` integer, `CHECK > 0`, ürün FK `ON DELETE CASCADE`); `coupons` 1 aktif kayıt; siparişler 5, kuponlu 0; `price_lists` üç segment aktif; `site_settings.satis_kipi` satırı yok (kip kapalı). İyzico davranışı **ölçülmedi** (bu işin maddeleri İyzico'dan ÖNCE durur, gerekmiyor). Kardeş plan: `misafir-sepet-dogrulama-sts86-2026-12-24.md` §5.

## 1. Ölçülen gerçekler (bugünkü kod)

| # | Madde | Hüküm | Dayanak |
|---|---|---|---|
| 1 | `amount` tipi | KISMEN: kontrol yalnız `typeof amount === 'number'` iken çalışır; string/eksik/null geçer. Tahsilat sunucu toplamından (zarar yok) | iyzico-payment/index.ts:250, :426-427, :782-817 |
| 2 | order-validate sonucu | STOK ve boş sepet engelliyor (409). `mismatches` üretiliyor; `iyzico-payment` ve eski site okumuyor (yeni site okuyor: `odeme-adaptoru.ts` `uyusmazliklariCoz`) | order-validate:187/194; iyzico-payment:346, :407-420 |
| 3 | Satır fiyatı | AÇIK: yalnız toplam `> 0`; fiyatsız/0 kalem ödemeye girer; ürün bulunamazsa sessizce düşer; liste fiyatı yoksa emekli `products.price` yedeğine düşülür; geçerli tarihli satır yoksa `rows[0]` (süresi geçmiş) | iyzico-payment:415; order-validate:139, :154-156, :166-167 |
| 4 | Kupon | **EN AĞIR**: ekranda indirimli toplam, tahsilat kuponsuz tam tutar; indirim ödemeden SONRA callback'te yazılır | OrderSummarySidebar.tsx:102-129; useCheckoutPayment.ts ~184/195; iyzico-payment:518-519; iyzico-callback:455-504 |
| 5 | Yasal onay | AÇIK: sunucuda kapı yok; zaman damgası istemci saati | iyzico-payment:140, :254, :516 |
| — | Tutar otoritesi, stok, boş sepet, sepet sahipliği, kimlik; callback tutar eşleşmesi (`price === total_amount`, `paidPrice >= price`, uymazsa yazılmaz + `PAYMENT_ORDER_MISMATCH` alarmı) | DÜZELMİŞ / VAR | iyzico-payment:230-248, :321-431; `_shared/odeme_eslesme.ts`; iyzico-callback:286-305 |

Satış kipi kapalıdır: bugün gerçek tahsilat yok; bu iş "para açılmadan önce" kapıdır. **Yeni sitede kupon modülü (`apps/site/lib/odeme/kupon.ts`) çalışır durumdadır ama hiçbir ekrana BAĞLI DEĞİLDİR** (`odeme-govdesi.tsx:23-27`; karar STS-86 planı §9-3); `odeme-istegi.ts:293` `kuponKodu` verilirse kodu gönderir: modül ileride bağlanırsa `COUPON_DISABLED` alır → `apps/site`ta "kupon modülü bağlı değil" bekçisi eklenir.

## 2. Karar (OPS/Recep): kupon

(a) JWT yolunda `couponCode` dolu gelirse `COUPON_DISABLED` ile reddet, eski sitede kupon alanı gizlenir; (b) kuponu sunucuda tutara uygula (order-validate + iyzico-payment + `odeme_eslesme.ts` tutar kıyası + callback; büyük iş). **Önerim (a)**; (b) yeni sitede kupon kararı gelince ayrı iş. Plan (a) varsayımıyla yazıldı; (b) gelirse yalnız K değişir.

## 3. Değişiklikler

### 3.1 Edge PR (tek PR, `iyzico-payment` + `order-validate`; #3712'den SONRA master üstünde açılır)

**Kontrol sırası (İyzico ve sipariş yazımından ÖNCE hepsi):** (1) kimlik, (2) zorunlu alanlar, (3) satış kipi kapısı (403 `SALES_CLOSED`), (4) gövde retleri `AMOUNT_INVALID` → `COUPON_DISABLED` → `LEGAL_CONSENT_MISSING` (400; kip kapalıyken kapıdan SONRA gelir, böylece kapalı kipte cevap 403 kalır), (5) `order-validate`, (6) stok (`VALIDATION_STOCK` 409), (7) eksik ürün / fiyatsız kalem (`VALIDATION_PRICE_MISSING` 409; boş sepet kontrolünden ÖNCE), (8) boş sepet, (9) `AMOUNT_MISMATCH`, (10) deneme kaydı ve sipariş yazımı, (11) İyzico. Eksik ürün bugün sipariş satırı yazıldıktan sonra 500 veriyordu (`:663-667`, yetim `pending` sipariş): bu sıra onu da önceye alır.

- **A. Satır fiyatı:** her `authoritativeItems` kalemi için `unit_price` sonlu ve `> 0`, miktar tamsayı `> 0` (DB zaten garanti eder: ikinci kat). `order-validate` YANIT SÖZLEŞMESİ: `items[]` değişmez (fiyatsız kalem `unit_price: 0` ile listede KALIR, listeden çıkarılmaz, `null` olmaz); `ok` hesabı DEĞİŞMEZ; yalnız YENİ alanlar eklenir: `price_issues: [{ product_id }]` ve `missing_products: [{ product_id }]` (mevcut İngilizce tel sözleşmesine uygun adlar). `if (!product) continue` sessiz düşüşü yerine `missing_products`a yazılır. **Emekli `products.price` yedeği KALDIRILIR** (vitrin çözücüsü zaten kaldırmış, `pricing.service.ts:54`; canlıda pozitif değer olmadığı için fiyat kaybolmaz): liste fiyatı yoksa kalem fiyatsız sayılır; geçerli tarihli satır yoksa `rows[0]`a DÜŞÜLMEZ (aynı yerde, ucuz). `iyzico-payment` `price_issues`/`missing_products` BOŞ ya da YOK ise sorun yok sayar (O1: eski order-validate ile yeni payment karışık dağıtım penceresinde `unit_price > 0` kontrolü alan varlığından bağımsız çalışır). Yeni istemci çözücüleri (`kalemleriCoz`/`uyusmazliklariCoz`) için uyum testi.
- **B. `amount`:** sonlu sayı değilse (string/eksik/null/`Infinity`) ya da `<= 0` ise 400 `AMOUNT_INVALID` (STS-86 planıyla aynı); sayıysa mevcut `AMOUNT_MISMATCH` aynen. `:268` "amount optional" yorumu güncellenir.
- **K. Kupon (a):** `couponCode` `trim()` sonrası boş değilse VEYA dize değilse (nesne/sayı/dizi dolu) 400 `COUPON_DISABLED`; `coupon_code`/`coupon_discount` satırları (:518-519) ve callback kupon bloğu (:455-504) DOKUNULMAZ (bugün ölü yol: 0 kuponlu sipariş; dağıtım gününde sayım tekrarlanır). **Dağıtım sırası:** kupon alanını gizleyen `src/` PR'ı (`OrderSummarySidebar.tsx:102-121`, ayrı küçük PR; şerit dışıysa OPS'a) bu Edge PR'ından ÖNCE ya da onunla birlikte girer ve **satış açılış önkoşulu** sayılır; yeni kodlar için en az bir sözlük metni eşlenir (eski istemci hata gövdesindeki kodu okumuyor, genel hata metni basıyor: `useCheckoutPayment.ts:202, 246-257`).
- **L. Yasal onay:** `legalConsents.preInfo.accepted` ve `legalConsents.distanceSales.accepted` `=== true` değilse 400 `LEGAL_CONSENT_MISSING` (kvkk, orderConfirm, pazarlama ret sebebi DEĞİL: OPS hükmü, hukukçu teyidi yok; eski UI dördünü zorunlu tutar `useCheckoutOrchestrator.ts:260-267`, fark bilinçli, kod yorumunda yazılı). Kayıt izinli anahtarlardan yeniden kurulur: `kvkk`, `distanceSales`, `preInfo`, `orderConfirm`, `marketing`, biçim `{ accepted, ts }` AYNEN korunur (`OrderDetailPage.tsx:545-565` okur); `ts` yalnız `accepted === true` olan alana SUNUCU saati, diğerlerinde `null`; istemci `ts` düşer.
- **Test (kırmızı önce):** `supabase/functions/iyzico-payment/__tests__/` (ilk davranış testi). "İyzico'ya gitmedi" ölçütü üç sayaçla ve ÜÇÜ de 0: İyzico SDK kurulumu/`checkoutFormInitialize.create`, `venthub_orders` POST, `venthub_order_items` POST (araçlar: `tests/e2e/helpers/iyzipaySahte.ts` `iyzipaySayac`, `denoRuntime.ts`, `odeme-callback-yazim-kapisi.test.ts` kalıbı; yeni düzenek yok). Sahteye başarılı `create` eklenir; **pozitif kol**: geçerli istek İyzico'ya tam 1 kez gider. Kollar: amount string/eksik/`1e999`(sonsuz)/negatif/0/uyumsuz; fiyatsız tek kalemli sepet → `VALIDATION_PRICE_MISSING` (boş sepet kodu DEĞİL); karma sepet (biri fiyatsız); eksik ürün; `couponCode` dolu/boşluk/nesne; yasal onay eksik/yanlış tip/istemci `ts` düşer/`ts: null` diğerlerinde; kapalı kipte gövde retleri 403 kalır; sıra testi (kip kapısı gövde retinden önce); `order-validate` yeni alan yok ↔ var iki yön; mevcut `legal-consent-gate`, `payment-edge-integrity`, `sozlesme-odeme`, `satis-kipi-edge` yeşil. Her madde için sabotaj.
- **Callback:** DEĞİŞMEZ. (v1'deki "paidPrice farkı alarmı" ÇIKARILDI: mevcut eşleşme kapısı zaten yazmıyor + alarm veriyor; taksit vade farkı `paidPrice`ı yükseltebilir, yeni alarm yanlış pozitif üretirdi.)

### 3.2 Ayrı kayıtlar (bu PR'a girmez)

- **Mismatch / fiyat değişince yeniden onay (kart STS-97, bu planla birlikte açılır):** `useCheckoutPayment.ts:176-196` fiyat değişince `amount`ı sunucu toplamıyla değiştirip yalnız bildirim gösteriyor, yeniden onay almadan ödemeyi başlatıyor; fiyat artışında `AMOUNT_MISMATCH` hiç çalışmaz. Kapsam: fiyat değişince ödeme durur, kullanıcı yeni tutarı onaylar; sunucu `mismatches` bloğu bundan SONRA. **Satış açılmadan önce bitmesi şart.**
- Yeni hata kodları yeni sitenin `IZINLI_SUNUCU_KODLARI`nda yok ve gövdedeki `error.code`nın çözücüye ulaşıp ulaşmadığı ölçülmemiş (STS-86 P2 + ayrı doğrulama).
- `apply-coupon` kod varlığı sızıntısı (düşük), `iyzico-refund` IP yedeği (STS-95).

## 4. Riskler / davranış farkı (eski sitede)

- Kuponlu ödeme reddedilir; kupon alanı gizlenmeden açılırsa kullanıcı genel hata görür (bu yüzden `src/` PR'ı önkoşul).
- 0 fiyatlı/eksik ürünlü sepet ödemeye geçemez (doğru).
- Edge dağıtımı canlıdır; `order-validate` ve `iyzico-payment` iki ayrı fonksiyondur, dağıtım penceresi O1 ile güvenli.
- `iyzico-payment/index.ts` #3712 ile aynı dosya: bu PR #3712 birleştikten sonra güncel master üstünde açılır.

## 5. Ölçülmeyenler

İyzico sandbox davranışı (bu işin maddeleri gerektirmez), Edge dağıtım sırası, `src/` kupon UI'sının tüm yolları, dağıtım günündeki canlı kupon/sipariş sayımı (tekrarlanır).
