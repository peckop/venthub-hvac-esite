# STS-46 — Misafir teklif ucunu "Teklif iste" formuna göre genişletme (plan, 22 Aralık 2026)

> Durum: **PLAN, onay bekliyor.** Kod ve migration yazılmadı. Kart: STS-46 (SATIŞ panosu). Üst iş: STS-45 (yeni sitede /tr/teklif-iste sayfası, yerel dal `claude/satis-sts45`, gönderim kapalı).

## KAYNAK / CETVEL

- Yöneten cetveller: `docs/standards/quote-standard.md` (§2.5 kimlik, §3.2 kalem, §3.2.1 seçim bağlamı, §3.4 atomik yazım, §misafir yazım yolu), `docs/standards/edge-function-security-standard.md` (§3.2 gövde yetkisi, §3.6 service_role, §3.8 deploy, §3.12 paylaşılan girdi), `docs/standards/migration-safety-standard.md` (INV-MIGRATION-1 atomik), `docs/standards/yeni-site-sayfa-yapim-standard.md` (sayfa tarafı).
- Şartname: `sartname-TK-teklif-iste.md` (TK-1…44, side-session-notes/local_54395ed4…), yeni site "Teklif iste" sayfası.
- Ölçüm tazeliği: uç kaynağı ve migration dosyaları 22 Aralık 2026'da okundu (`supabase/functions/quote-request-guest/index.ts`, `20260826233000_quote_v2_schema.sql`, `20260924102509_quote_atomik_yazim.sql`, `20261214113311_secim_baglami.sql`). **Canlı veritabanına bu plan için hiç sorgu atılmadı.**

## ÖNCEKİ ÇALIŞMA

- Kanban: REC-295 (atomik yazım fonksiyonu, `create_quote_with_items`, çağıranlar henüz geçmedi), STS-3 (seçim bağlamı kolonu: aynı kalıp, bu planın örneği), REC-117 (misafir teklif akışı, KVKK ispatı "açık borç"), STS-45 (bu iş).
- Git geçmişi/docs: `docs/plans/rec117-misafir-teklif-akisi-2026-09-08.md`, `quote-standard.md §3.4`.
- sage / Linear arşivi: bu plan için ayrıca aranmadı; yukarıdaki üç kayıt dışında "kalemsiz teklif" ya da "telefon isteğe bağlı" kararına rastlanmadı.

## 1. Sorun

Yeni sitedeki form şunları toplar; uç bunların hiçbirini saklayamıyor:

| Form alanı | Uçta bugün | Sonuç |
|---|---|---|
| firma, il, sektör (çoklu), proje durumu, zaman, rol, dönüş kanalı, proje adı, not, muadil, montaj, kalem notu | yok | Bilgi kaybolur ya da kalem notuna sıkışır (OPS: sıkıştırma yok) |
| B yolu (kalemsiz, ihtiyaç metni, debi/basınç/ses) | `kalem_sayisi_gecersiz` 422 | Form hiç gönderilemez |
| telefon isteğe bağlı | `iletisim_bilgisi_eksik` 422 | Form gönderilemez |
| kalem kimliği SKU | UUID şart (`products.id`) | Liste deposu SKU tutuyor, çözüm yok |
| KVKK aydınlatma ispatı | yalnız `console.log` | Kalıcı ispat yok (cetvelde "açık borç") |
| dosya | yok | Ayrı aşama |

## 2. OPS kararları (22 Aralık) ve çıkan çelişkiler

OPS: (1) mevcut ucu genişlet, ek alanlar yapılandırılmış saklansın; (2) B yolu kabul, ihtiyaç metni zorunlu; (3) telefon isteğe bağlı, "telefonla dönün" seçilirse zorunlu; (4) SKU→ürün çözümü sunucuda, çözülemeyen satır düşmez, "katalog dışı" not edilir.

Okumada üç çelişki çıktı; ikisi **Recep'in önceki yazılı kararına** dokunduğu için OPS üzerinden sorulmalı:

| # | Çelişki | Cetvel | Önerim |
|---|---|---|---|
| Ç1 | Telefon isteğe bağlı olursa `venthub_quotes.contact_phone NOT NULL` kalkar | §2.5 "kimlik üçlüsü zorunlu" (Recep 1 Eylül) | Kolon nullable olur; ad + e-posta zorunlu kalır; telefon yalnız dönüş kanalı telefon/WhatsApp ise zorunlu (sunucuda). **Recep onayı gerekir.** |
| Ç2 | B yolu kalemsiz; `create_quote_with_items` kalemsizi reddediyor ve `product_id NOT NULL` | §3.4 "en az 1 kalem", §3.2 | Fonksiyon kalemsizi yalnız `request_context` içinde dolu ihtiyaç metni (yol=b) ya da dolu `katalog_disi_kalemler` varsa kabul eder. Alternatif: her B talebi için pasif ürün (`status='draft'`) yaratmak; ürün tablosunu kirletir ve her talepte katalog yazımı demek, önermiyorum. |
| Ç3 | "Çözülemeyen SKU katalog dışı kalem" ve cetvel "katalog dışı kalem = pasif ürün kaydı" | §3.2 (Recep kararı) | Çözülemeyen SKU, `request_context.katalog_disi_kalemler` listesine yapılandırılmış yazılır (sku, adet, kalem notu); ürün kaydı AÇILMAZ. Satıcı isterse panelden pasif ürüne çevirir (cetvelin yoluna uyar). |

## 3. Tasarım

### 3.1 Migration (PR-A, **Recep onayı**, prod'a otomatik uygulanır)

`venthub_quotes` tablosuna:

- `request_context jsonb` — nullable, sürüm 1, kök JSON nesnesi, `octet_length(request_context::text) <= 8192`; alanlar: `yol` (a|b), `firma`, `il`, `sektorler[]`, `proje_durumu`, `zaman`, `rol`, `donus_kanallari[]`, `proje_adi`, `not`, `muadil`, `montaj`, `siklik`, B yolu: `ihtiyac`, `teknik{debi,basinc,ses}`, `katalog_disi_kalemler[{sku,adet,not}]`. CHECK, `selection_context` migrasyonundaki kalıbı izler: her dal "boşsa geç", NULL asla düşmez, bilinmeyen anahtar reddedilir.
- `kvkk_aydinlatma_surumu text`, `kvkk_onay_zamani timestamptz` — cetvelin "açık borç"unu kapatır; Edge doldurur, istemci göndermez.
- `contact_phone` NOT NULL kalkar (Ç1 onaylanırsa).

`create_quote_with_items` yeni gövde (aynı imza `(jsonb,jsonb)`, `create or replace`): service_role dalında kalem sınırı 1..50 → 0..50; 0 kalem yalnız Ç2 koşuluyla; yeni kolonlar yazılır. Oturumlu dal ve `status`/`user_id` kuralları değişmez. Kalem kolon GRANT'leri ve RLS politikalarına dokunulmaz.

Geri alma: önceki gövdeyi geri koyan migration + `alter table … drop column if exists request_context, kvkk_*` (ek kolonlar boşken güvenli; doluyken veri kaybı olur, bu yüzden Edge'den ÖNCE değil SONRA kaldırılır). `contact_phone` NOT NULL'ı geri koymak, null satır varsa düşer: önce doldurma gerekir.

### 3.2 Edge `quote-request-guest` (PR-B, **Recep onayı**, deploy)

- Eski gövde AYNEN çalışır (form alanı yoksa davranış değişmez, eski çağıranlar bozulmaz).
- Yeni isteğe bağlı `form` nesnesi: uçta doğrulanır (uzunluk, küme üyeliği, il listesi, sektör kodları); istemci doğrulaması güvenilmez.
- SKU çözümü: `items[].sku` varsa sunucuda ürüne çevrilir (ürün satılabilir değilse `katalog_disi`'na düşer), `productId` varsa eski yol.
- `telefon`: dönüş kanalı telefon/WhatsApp ise zorunlu; aksi halde isteğe bağlı, biçim denetimi.
- Yazım: iki ayrı INSERT yerine `create_quote_with_items` çağrısına geçer (REC-295'in bekleyen PR-B/C'si bu işle birleşir).
- Idempotency imzası: sepet imzası + yol + ihtiyaç metni özeti (aynı metinle ikinci tıklama 10 dk içinde tek kayıt).
- KVKK: sürüm ve zaman kalıcı yazılır. Log'a kişisel veri yazılmaz.

### 3.3 Bildirim webhook'u (`quote-notification-webhook`)

Kalem sayısı 0 olan teklif ve kullanıcı metni (firma, not, ihtiyaç) e-postaya girecek. İki iş: (a) kalemsiz teklifte "kalemleri bekle" yeniden okumasını atla, (b) yeni alanların HTML kaçışı (07 Eylül'deki açık e-posta rölesi bulgusunun aynısı; test eklenir).

### 3.4 Site (PR-C)

`misafir-teklif.ts` girdisi genişler, `MISAFIR_TEKLIF_HATA_ANAHTARLARI` yeni kodları alır, INV-SOZLESME-TEKLIF-1 bağ testi güncellenir; formda `gonderimAcik` bayrağı yalnız bu PR ve uç yayında açılır; sonuç ekranı (TK-37) bu PR'da yapılır.

### 3.5 Ayrı aşamalar (bu planın dışında, ayrı kart)

- **Dosya yükleme:** özel Storage kovası, tür ve boyut sınırı, imzalı adres, saklama süresi, kullanıcı başına sayı; KVKK saklama cetveline bağlı. Şimdilik formda dosya seçilir ama gönderilmez ve kullanıcıya söylenir.
- **Geri arama paneli (IL-8: ad, telefon, KVKK onayı):** ayrı hafif uç ya da aynı uçta `source='geri-arama'`; rate limit ve KVKK aynı kalıp.

## 4. Dağıtım sırası

1. PR-A migration birleşir ve prod'a uygulanır (**Recep onayı**) → kolonlar ve yeni fonksiyon canlı, kimse çağırmıyor, davranış değişmez.
2. PR-B Edge deploy (**Recep onayı**); kolon yokken Edge yayınlanırsa kalem kaybolur (secim_baglami'ndeki aynı kural).
3. PR-C site birleşir, `gonderimAcik` açılır.

Geri alma tersidir: site → Edge → migration.

## 5. Test ve bekçiler

- Üç doğrulayıcı (zod `apps/site/lib/teklif`, Edge, migration CHECK) tek örnek kümesine bağlanır (`request-context.ornekler.json`), `secim-baglami` kalıbı; yeni bekçi INV-QUOTE-ISTEK-BAGLAMI-1.
- Edge testleri: kalemsiz B kabul, ihtiyaç metni boşsa red, telefon kuralı, SKU çözülemedi → katalog dışı, eski gövde değişmeden geçer, honeypot, hız limiti, aynı gövde 10 dk içinde ikinci kez.
- Webhook: kalemsiz teklif, kaçış testi.
- Yerelde `begin … rollback` ile migration ölçümü (prod'a sıfır yazma, `quote-standard` §15 yöntemi).

## 6. Açık ölçümler (canlıya en az sorgu, plan onaylanınca)

1. Yeni sitenin SKU'su (`katalog_model.sku`) ile `products.id` arasındaki bağ: hangi kolon eşleşiyor, eşleşmeyen SKU var mı. Bu, SKU çözümünün tek belirsiz noktası.
2. `venthub_quotes` satır sayısı ve `contact_phone` dolu oranı (NOT NULL kaldırma etkisi).

## 7. Riskler

- Kullanıcı metni e-postaya ve admin ekranına gidiyor: kaçış ve uzunluk sınırı şart (3.3).
- Kalemsiz teklif admin teklif ekranında ve PDF'te ADMIN şeridinin varsayımlarını bozabilir (kalem ≥1). Bu şeride bildirilecek; PR-A öncesi ADMIN ile çakışma ölçülür.
- Migration = prod (kural 13): PR-A yalnız Recep onayıyla birleşir.

## 8. Çürütme sonrası revizyon (plan-challenger, 22 Aralık 2026) — §3 ve §4'ün yerine bu bölüm geçerlidir

Hüküm: PR-A ilk yazıldığı hâliyle BLOK; aşağıdaki düzeltmeler yazılmadan ve Ç2 yeniden karara bağlanmadan migration'a geçilmez.

| # | Bulgu (kanıt) | Düzeltme |
|---|---|---|
| R1 | **Ç2 çıkmaz sokak.** Kalemsiz teklif `draft`'a çekilir ama `quoted`'a geçemez (DB: `yayim reddedildi: teklifin kalemi yok`; istemci `no-items`); admin'de kalem ekleme ekranı ve servisi yok, panel `request_context`'i göstermiyor, kalemsiz talep aramada bulunmuyor. | Ç2 Recep'e yeniden sorulur. Önerim: ADMIN şeridi taslak teklife "kalem ekle" (katalogdan ya da hızlı pasif ürün) ve `request_context` gösterimini yapar (**ayrı kayıt**, B yolu açılmadan önce biter). Alternatifler: B yolu "talep kaydı, teklif değil" diye adlandırılır; ya da kiracıya tek ortak "ihtiyaç talebi" pasif ürünü. Bu karar çıkana dek PR-A yazılmaz. |
| R2 | Fonksiyon tek ortak INSERT kullanıyor; `authenticated` rolünün kolon GRANT'inde yeni kolonlar yok. Hedef listesinde adı geçen kolon için yetki aranır, değer NULL olsa bile: oturumlu dal 42501 ile düşer. `kvkk_onay_zamani` girdiden okunursa istemci uydurabilir. | INSERT `if v_servis` ile ikiye ayrılır. Yeni kolonlar ve `selection_context` yalnız servis dalında yazılır; `kvkk_onay_zamani := now()`; oturumlu dal bu alanları 22023 ile reddeder. `revoke`/`grant`, `security invoker`, `search_path` yeniden yazılır. |
| R3 | `selection_context` yeni RPC yolundan geçemiyor; STS-3'ün debi/basınç seçimi sessizce düşer. | PR-A'nın yeni gövdesi kalem INSERT'ine `selection_context`'i servis dalında ekler; STS-3 PR-2 ile kesişim açıkça sıralanır. |
| R4 | Serbest metin (firma, not, ihtiyaç) müşteri onay e-postasına girerse açık e-posta rölesi (09 Eylül KRİTİK bulgusu) geri gelir; `contact_email` saldırgan adresi olabilir. | Serbest metin yalnız iç bildirime gider; müşteri e-postası sabit şablon kalır; bunu tutan test kolu eklenir. |
| R5 | Webhook kalemsiz teklifte 3 sn bekliyor (pg_net sınırı 5 sn), `request_context`'i okumuyor, iç bildirim "Kalem bulunamadı." diyor, müşteri e-postası "kalemleri fiyatlandırıp dönecek" vaadi veriyor. | Webhook ayrı PR olarak dağıtım sırasına girer (Edge yazmadan ÖNCE deploy); `request_context` okunur, meşru kalemsizde bekleme atlanır, B yolu metinleri düzeltilir; PR-A sonrası `database.types.ts` ve şema tabanı tazelenir. |
| R6 | INV-QUOTE-ATOMIK-1 (c) yalnız `jsonb_array_length(p_items) < 1` metnine bakıyor: servis dalında Ç2 koşulu yazılmazsa yeşil kalır (kör kapı). INV-MISAFIR-YAZIM-1 K1/K6 Edge RPC'ye geçince kırılır; K1 uçta `'draft'` literalini yasaklıyor. | Bekçiler aynı PR'da güncellenir: servis dalında 0 kalem yalnız ihtiyaç ya da katalog dışı doluyken; oturumlu dal yeni kolon adlandırmaz; koşul silinerek sabotaj denemesi; K1/K6 RPC sözleşmesine taşınır; gölge veritabanında `set role authenticated` ile 42501 denemesi. |
| R7 | `request_context` 8192 bayt sınırı en kötü girdiyle hesaplanmadı (10 çözülemeyen SKU × 1000 karakter not sınırı aşar → 23514 → Edge 500, tekrar denemede aynı hata). "Bilinmeyen anahtar reddedilir" ifadesi `selection_context` kalıbıyla çelişiyor (o CHECK bilerek zod'dan gevşek; her yeni alan migration'a bağlanmasın). | CHECK gevşek: nesne + sürüm + boyut; bilinmeyen anahtar yalnız uygulamada (zod/Edge). Alan başına uzunluk sınırları yazılır; en kötü kaydın boyutu testte hesaplanıp 8192'nin altı kanıtlanır. |
| R8 | `contact_phone` gevşemesi oturumlu doğrudan INSERT'e de yayılır; `''` ile NULL karışır; admin ekranı telefonu hiç göstermiyor; `database.types.ts` tipi eskir. | Telefon kuralı DB'de koşullu CHECK (`contact_phone` dolu ya da dönüş kanalı telefon/WhatsApp içermiyor); RPC'de `nullif`; tipler PR-A sonrası tazelenir; admin telefon gösterimi R1'in ADMIN kaydına girer. |
| R9 | SKU sorgusu `tenant_id` ve `deleted_at is null` süzmüyor (service_role, RLS yok; kural 12); SKU büyük harf; `draft` ürün bugün kabul ediliyor, plan "satılabilir değilse katalog dışı" diyor; katalog dışı satırlar idempotency imzasında yok (iki farklı talep sahte 409 alır). | Sorgu tenant + silinmemiş + büyük harf normalizasyonuyla yazılır; durum kuralı açıkça seçilir (öneri: yalnız `active`); katalog dışı satırlar imzaya girer; açık ölçüm 1 PR-B'den önce yapılır. |
| R10 | `source` CHECK'i `pdp\|cart\|project`: B yolu ve teklif-iste sayfası için değer tanımsız; `source='geri-arama'` migration ister. Edge'deki `AYDINLATMA_SURUMU` yeni sitenin aydınlatma sürümüne bağlı değil. | Teklif-iste için `source` değeri PR-A'da kümeye eklenir; geri arama ayrı aşamada kendi migration'ıyla. Aydınlatma sürümü sitenin gösterdiği metinle aynı kaynaktan okunur ya da PR-B'de birlikte yükseltilir. |

Yeni dağıtım sırası: (0) Ç2 kararı + ADMIN kayıt açılır; (1) PR-A migration (Recep onayı); (2) webhook PR (Edge'den önce); (3) PR-B Edge (Recep onayı); (4) PR-C site, `gonderimAcik` açılır — ADMIN "kalem ekle" ekranı çıkana dek B yolu açılmaz. Geri alma tersidir.
