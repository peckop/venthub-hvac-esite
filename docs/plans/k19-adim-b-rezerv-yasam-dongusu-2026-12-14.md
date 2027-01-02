# K19 Adım B — stok rezervinin yaşam döngüsü (ALT-301, ALT-302; 14 Aralık 2026)

> **Dilim 1 (stok tabloları ve yazıcı) ayrıntısı `docs/plans/erp-2a-stok-sema-plani-2026-12-26.md` planındadır (KTL-349 v3).** Bu belge ana plandır (OPS kararı, 26 Aralık): kararlar, tablo ve kolon adları bu belgenindir; dilim 1'in imza düzeyi ayrıntısı ve ekleri öbür belgede. Çelişen satırların tablosu o belgenin §3'ündedir.
>
> **Bu belgenin metnine girmemiş, ALT-302 kartındaki üçüncü çürütmenin (14 Aralık) üç değişikliği** (kart notundan alındı, 26 Aralık; metin aşağıda olduğu gibi durur, bu üç madde önceliklidir):
> - **C-1:** ayrı `siparis_tahsilat` defteri yoktur; `payment_transactions` genişletilir (kiracı kimliği, tahsilat türü, `user_id` boş olabilir, `UNIQUE (kiracı, sağlayıcı, işlem no)`); bakiye fonksiyonu onun üstünde çalışır. §3 madde 2c ve §5 dilim 1 bu yönde okunur.
> - **C-2:** sevk kapısı `venthub_orders` BEFORE UPDATE tetiğidir ve yedek olarak kalır; kapsamı bayrak sonrası ödenenlerdir (`paid_at >= bayrak.acildi_at`); `authenticated` rolünün durum UPDATE yetkisi geri alınır ve `fn_admin_update_order_status` REVOKE edilir ya da kapıya bağlanır (migration, Recep sözü); `admin-update-order` ve `fn_admin_update_order_status` §5 dilim 5 listesinde eksikti.
> - **C-3:** taşıyıcı ve ödeme bildirimi olgu kipinde işlenir (bildirimi reddetmez; kaydeder ve alarm üretir).

Yöneten cetveller: `docs/plans/k19-stok-tek-kaynak-2026-12-14.md` (K19 v2; Adım A PR #2989), `docs/standards/yeni-site-standard.md` §8
(K19 açık karar) ve Y23 (vitrin stok kuralı, URN-194), `rendering-cache-standard.md` §5.2, `migration-safety-standard.md`,
`pricing-standard.md` (para). Ölçüm: ALT-302 kart notları (araştırmacı + iki çürütme, 14 Aralık, origin/master 055cade62, canlı yalnız SELECT).
v2 kod doğrulaması dal tabanında (a397e5595) yapıldı; Adım A kapısı için `altyapi/alt301-k19-stok` dalı okundu.
Durum: **taslak v2, ikinci çürütme sonrası; üçüncü çürütme ve OPS onayı bekliyor.** Kural metni standarda bu plan çürütmeden geçince yazılır.
v2 değişikliği: ikinci çürütmenin B1-B3 (engelleyici), Ö-1..Ö-10 (önemli), K-1..K-6 (küçük) bulguları işlendi; her yerde etiketi yazılıdır, §7 tablosu
bulgudan maddeye gider. Recep kararları (§1) değişmedi.

## 1. Kararlar (Recep, OPS üzerinden, 14 Aralık)

| No | Karar |
|---|---|
| OPS-727 | Ödemesi (kapora dahil) alınan sipariş stokta rezerve olur. |
| OPS-731 | Rezerv siparişin **bağlayıcı olduğu anda** doğar: web siparişinde ilk başarılı tahsilat, ERP'de onaylı sipariş belgesi. Vadeli/cari siparişler dahil. |
| OPS-732 | Ödeme öncesi geçici ayırma (hold) **yok**. Stok yetmezse sipariş ödeme öncesi stok kontrolünde reddedilir. Sözlükteki `ck.tut`, `ck.tut-bitti` kalkar (Satış STS-30). |
| OPS-734 | Ödemesi alınmış ama stoğu yetmeyen sipariş **bekleyen** işaretiyle kalır, alarm üretilir. Mal gelmesi ya da para iadesi süresi **kiracı ayarıdır** (varsayılan 2 iş günü). |
| OPS-733 | Kapora = **ön ödeme**. Ön ödemeyle süreç başlar ve rezerv doğar; ön ödeme oranı ürün türüne göre değişir. Rezerv kendiliğinden düşmez: vade sonunda otomatik iptal ya da iade yok. Sevkten (irsaliye) önce kalan bakiye ödenmiş olmalı, ödenmemişse sevk engellenir. İstisna: yetkili kişi o sipariş için "açık hesapla gönder" onayı verir; onay kim ve ne zaman bilgisiyle kayda geçer. |

OPS 14 Aralık: ikinci çürütmenin B1-B3 düzeltmeleri onaylandı. Planın bütünü üçüncü çürütmeyi ve OPS onayını bekler.

## 2. Bugünkü durum (ölçüldü, ALT-302; kod satırları dal tabanında doğrulandı)

- Canlıda ödenmiş sipariş yok (5 sipariş, hepsi ödeme başarısız); `inventory_movements` 0 satır. Ödeme → stok akışı canlıda hiç koşmadı;
  aşağıdakiler kod ve canlı fonksiyon gövdesi okumasıdır.
- Eski site: stok ödeme onayında düşer (`iyzico-callback:510` → `process_order_stock_reduction`); paid PATCH (`:428`) ile düşüm ayrı HTTP
  çağrısı, atomik değil. Sevkte stok yazımı yok. Sevk/teslim sonrası tam para iadesi stoğu geri verir (`iyzico-refund:381`, `:445`).
  `adjust_stock` `GREATEST(0, …)` ile kırpar, hareket ham delta yazar; `products.stock_qty` için `>= 0` kısıtı yok. Yetersiz stokta
  sipariş paid kalır, yalnız alarm. Admin iptali (`src/lib/orderStatusService.ts`) stok geri verir, para iadesi çağırmaz, payment_status
  paid kalır. Rezervi sayan `reserved_orders` görünümü payment_status süzmez (canlı 1 hayalet). Durum geri gitmesine karşı
  `trg_orders_monoton_durum` var; ödeme kimliğine tekil kısıt yok.
- Bugün müşteri zararı 0; eski siteye düzeltme yapılmaz.
- Yeni site: rezerv ve düşüm yok (`stok.ts` yalnız tip); ama ödeme isteği aynı `iyzico-payment`/`iyzico-callback` uçlarına gider.
- **Ödeme yazımı atomik değil, hata yutulur (B1).** Callback `paid` yazımını PostgREST PATCH ile yapar (`iyzico-callback:428`); yazım hatası
  yalnız log'lanır (`:431`), müşteriye yine de yanıt gider (`:708`, `:738`). Edge ve `src/lib` kodunda `payment_status = 'paid'` yazan tek yer bu PATCH'tir.
  PATCH koşulu `status = pending`, `payment_status in (pending, failed)` (`BASARI_ONCESI`, `odeme_yazim_kapisi.ts:32`); aynı PATCH `payment_debug.paymentId`'yi de yazar (`:308-313`, `:372`).
- **Tek tahsilat varsayımı (B2).** `iyzico-payment` tam toplam ister (`AMOUNT_MISMATCH`, `:427`); `odeme_eslesme.ts:188` `price ≠ total_amount` ise
  `tutar_eslesmedi`; ikinci başarılı ödeme `DUPLICATE_CHARGE` ya da `PAYMENT_UNVERIFIED_LEGACY` incelemesine düşer (`odeme_yazim_kapisi.ts:95-108`);
  siparişte tek `payment_token`; iade tabanı `total_amount` (`iyzico-refund:206`). `payment_status` sözlüğü pending, paid, failed, refunded, partial_refunded:
  kısmi iade var, kısmi ödeme yok. Kupon bugün ödemeden sonra ayrı kolona yazılır, `total_amount` düşmez (`odeme_eslesme.ts:61-66`, `iyzico-callback:488-490`).
- **Sevk yolları irsaliyesiz (B3).** Gerçek sevk yolları `status = shipped` yazar: `admin-update-shipping:298`, `shipping-webhook` (`:279-351`), kural `_shared/siparis_gecis.ts`; ayrıca
  admin panelin durum servisi (`src/lib/orderStatusService.ts`, `resolveDbFields` `:64-70`) geçerli her statüyü doğrudan yazar. İrsaliye, stok hareketi, rezerv tüketimi yok (ERP-3 irsaliyesi Dalga 3). Bugünkü kontrol yalnız `payment_status = 'paid'` arar
  (`admin-update-shipping:301`, `siparis_gecis.ts:92`, `kargo_webhook_gecis.ts:91`); ön ödemeyle `paid` bağlayıcılık demek olunca bu kontrol bakiye kapısı **değildir**.
- **Yeni sitenin stok özeti (Ö-3).** `katalog_model_stok` model başına tek satırdır (`model_id` birincil anahtar, depo kolonu yok, `stok_adedi >= 0` CHECK;
  `20261208090000_katalog_tablolari_m1.sql:1059-1073`). Kiracı başına tek advisory kilit (`katalog_dogrulama_tetik`, M2 `:590`) etiketten bağımsız her
  yazımda alınır; Adım A gövdesi (PR #2989) `stok_hareket` etiketli yazımda da aynısını bırakır.
- **Firma ayarı (Ö-1).** `firma_ayar_alan_ck` yedi alanlıdır (`20261214083243_erp1a_yetki_ayar.sql:515`; test `erp1a-yetki-ayar.test.ts:170` FIRMA_ALAN7). Üç politika
  (`firma_ayar_okuma`, `_ekle`, `_degistir`) bilinmeyen alanda `else false` döner; biçim kısıtı yalnız gorunum ve genel için yazılı (`else true`, `:543`).
  `teklif` ve `siparis` ayarı aynı eylemle (`satis.ayar`) yazılacak.

## 3. Kural (standarda yazılacak taslak)

1. **Rezervin doğuşu (OPS-727, OPS-731), mekanizma (B1).** Tek RPC çağrısı gerçekçi değil: callback ödemeyi PostgREST PATCH ile yazar ve hatayı yutar
   (§2). Rezerv veritabanı tetiğiyle, ödeme yazımıyla **aynı ifadede** yazılır; ayrı HTTP adımı yoktur.
   - Tetik `venthub_orders` üzerinde AFTER UPDATE OF payment_status (tahsilat defterine bağlı AFTER INSERT tetiği ikinci seçenek; seçim dilim 2'de, öneri sipariş tetiği:
     bugünkü tek yazıcıyı değiştirmeden çalışır). Tahsilat kimliği olarak yeni satırın `payment_debug.paymentId` değeri okunur.
   - Koşul tetik içinde denetlenir: yeni `payment_status = 'paid'`, eski `pending` ya da `failed`, `status <> 'cancelled'`. İptal edilmiş siparişe gelen geç ödeme rezerv doğurmaz,
     `rezerv_eslesmeyen` kuyruğuna düşer ve incelenir.
   - **Fail-soft:** rezerv yazımı EXCEPTION bloğundadır; hata ödemeyi geri sarmaz. Hata `rezerv_eslesmeyen` kuyruğuna (sipariş, sebep, zaman) ve alarma
     (`client_errors`, `raiseRevenueAlarm` ile aynı tablo, tetik içinden doğrudan INSERT) yazılır. Kuyruğu insan ya da yeniden deneme işi boşaltır.
   - **Bayrak ve kimlik eşlemesi yokken işlem yok:** kiracı rezerv bayrağı kapalıysa, `paymentId` yoksa ya da sipariş kalemi katalog modeline eşlenemiyorsa (§4 köprü)
     tetik hiçbir şey yazmaz. Tetik canlı eski siteye de ineceği için bayrak varsayılan **kapalıdır**.
   - ERP'de rezerv, sipariş belgesinin onayıyla aynı işlemde yazılır; ERP onayı `venthub_orders` genişletmesidir (K1, `yeni-site-standard.md:234`), dilim 2'de bayrakla kapalı gelir (Ö-7).
2. **Rezerv tam adettir ve kendiliğinden düşmez (OPS-733).** Ön ödemeli (kapora) siparişte de rezerv sipariş satırının tam adedidir
   (stok tutarla orantılanmaz). Hiçbir rezerv süre dolumuyla düşmez; otomatik iptal ya da iade yoktur. `bitis` alanı varsa yalnız
   bilgidir (bakiye vadesi hatırlatması), durum değiştirmez. Rezervi yalnız iptal, iade ve sevk değiştirir.
2a. **Ön ödeme oranı ve bekleme süresi kiracı ayarıdır (OPS-733, OPS sahiplik kararı).** ERP-1a `firma_ayar` tablosunda (OPS-718) yeni alan `siparis` (jsonb):
   `on_odeme_orani` = anahtar birimi → yüzde (0-100; eşlemede olmayan birim 100 = peşin) ve `bekleme_is_gunu` (OPS-734, varsayılan 2). Katalog tablosuna kolon eklenmez
   (katalog kiracılar arası ortaktır, oran firmaya özeldir). Sipariş açılırken oran sipariş satırına kopyalanır (sonradan oran değişirse açık sipariş etkilenmez).
   Ayar ekranı ADMIN'in; Satış yalnız okur. STS-29'dan önce hazır olmalı. Düzeltmeler:
   - **Anahtar birimi (Ö-1, K-6).** Karardaki "ürün türü" katalogda yok (`katalog_kategori`, `katalog_aile`, `katalog_ust_aile`, `katalog_marka` var; `urun_turu` yok). Oran katalogdaki
     gerçek bir birime bağlanır (öneri: kategori); birim KATALOG ile dilim 1'den önce netleşir. Silinen ya da arşivlenen birimin anahtarı yetim kalır: eşlemede bulunamayan birim 100 (peşin) sayılır,
     ayar ekranı yetim anahtarı gösterir. Açık siparişler etkilenmez (oran satıra kopyalı).
   - **Migration işi (Ö-1).** `firma_ayar_alan_ck` kümesine `siparis` eklenir (NOT VALID kalıbı, INV-MIGRATION-3); FIRMA_ALAN7 testi sekize çıkar; üç politikaya `siparis` kolu açıkça yazılır
     (yoksa `else false` hem okumayı hem yazımı kapatır); `firma_ayar_deger_bicim_ck`'ya `siparis` kolu yazılır: anahtar kümesi, oran 0-100 tamsayı, `bekleme_is_gunu` pozitif tamsayı.
     Alt sorgu CHECK'te yazılamayacağı için biçim denetimi IMMUTABLE yardımcı fonksiyonla yapılır.
   - **Web için oran > 0 (Ö-1).** Web'de oran 0 olamaz: 0, ödemesiz bağlayıcı sipariş doğurur ve OPS-731 ile çelişir. 0 yalnız ERP vadeli/cari siparişte anlamlıdır. Asgari değer ve müşteri sınırı: OPS-739 (§6).
   - **Yetki (Ö-1).** `teklif` ayarı ile oran ayarı aynı eylemi (`satis.ayar`) kullanır ama risk sınıfları farklıdır (oran para kurallarını değiştirir). Ayrı yazma yolu (denetim izli RPC) ya da ayrı eylem;
     seçim dilim 1 çürütmesinde.
2b. **Sevk öncesi bakiye kapısı (OPS-733), veritabanında iki yerde (B3).**
   - **Kapı 1, `venthub_orders` BEFORE UPDATE OF status:** `status → shipped` geçişinde bakiye (madde 2c) 0 değilse ve geçerli onay yoksa, ayrıca aynı işlemde irsaliye ve çıkış hareketi yazılmamışsa
     reddedilir (VH sınıfı hata, monoton tetikle aynı kalıp). Doğrudan `status = shipped` yazan yollar (`admin-update-shipping`, `shipping-webhook`) bakiye ve rezerv tüketimi olmadan geçemez.
     Kapı yalnız rezerv bayrağı açık kiracıda ve rezervi olan siparişte işler; eski site siparişleri etkilenmez.
   - **Kapı 2, web sevk RPC'si (madde 5):** bakiye kontrolü, irsaliye, `stok_hareket` çıkışı ve rezerv tüketimi aynı işlemde; `status = shipped` bu RPC'nin sonucudur.
   - **Açık hesapla gönder onayı.** Yetkili kişinin o sipariş için verdiği onay ayrı bir kayıttır: sipariş, onaylayan kullanıcı, zaman, gerekçe, **`onaylanan_bakiye`** (onay anındaki kalan bakiye;
     sevk anında bakiye bunu aşarsa onay yetmez, Ö-5). Kayıt değiştirilemez ve silinemez; geri alma yeni bir `iptal` satırıdır (sevkten önce); denetim izine yazılır. Bakiye TRY'dir (madde 2c).
     Yetki: ERP-1a modelinde `satis` modülünde `onayla` eylemi (rol adını ALTYAPI seçer). Bugün sistem rollerinden super_admin (firma sahibi) ve admin taşır; `sales` rolü taşımaz.
     Firma "satış yöneticisi" firma rolü açıp `satis` + `onayla` verebilir. Onay kapıyı yalnız o sipariş için açar.
   - **Cari risk limiti (Ö-5).** Açık hesapla giden sevk bakiyeyi cariye borç olarak bırakır. `cari.ts` `riskKullanimi` (`:320-370`) cari bakiyesi + açık siparişleri limite karşı ölçer ve kural `engelle` ise engeller.
     Onay limit kontrolünün yerine geçmez; ilişki kararı OPS-741'dedir (§6).
2c. **Tahsilat defteri ve bakiye (B2).** Ön ödeme bugünkü tek-tahsilat modeliyle (§2) uygulanamaz; bu yüzden dilim 1'e defter girer:
   - `siparis_tahsilat`: `tenant_id`, `order_id`, `saglayici`, `payment_id`, `tutar`, `durum` (başarılı ya da iade); **`UNIQUE (tenant_id, saglayici, payment_id)`**. Eski §3 madde 7'deki "ödeme kimliği tekil kısıtı"
     buraya taşındı: ikinci tahsilat callback'te "tekrar" sayılmaz, defterde yeni satır olur; aynı `payment_id` tekrar bildirimdir.
   - **Bakiye tek DEFINER fonksiyondur:** `total_amount − coupon_discount − Σbaşarılı tahsilat + Σiade`. Kapı, bekleme süresi, devir ve ekranlar bu fonksiyonu çağırır; başka yerde bakiye hesaplanmaz.
     Para birimi: tahsilat TRY ve kuruştur (`pricing-standard` 4.1); sipariş TRY değilse fonksiyon `NULL` döner ve kapı kapalı kalır (fail-closed); yabancı para kuralı ERP-3'te. Negatif bakiye (fazla tahsilat) sevki engellemez,
     iade incelemesi bayrağı olur.
   - **`payment_status`'a kısmi değer eklenmez.** `paid` = bağlayıcı tahsilat (ilk başarılı tahsilat, kapora dahil); bakiye `payment_status`'tan değil defterden okunur. Böylece `venthub_orders_payment_status_check`,
     monoton tetik ve `paid` bekleyen mevcut kod değişmez.
   - İkinci (bakiye) tahsilatın akışı EDGE dilim 5'tedir: tutar kontrolleri (`AMOUNT_MISMATCH`, `tutar_eslesmedi`) bakiye tutarına göre; `DUPLICATE_CHARGE` kararı defter anahtarına göre (aynı `payment_id` = tekrar,
     farklı `payment_id` + bakiye > 0 = geçerli tahsilat); `payment_token` tahsilat başına defter satırında tutulur; iade tabanı defterden.
   - Kupon: bugün ödemeden sonra yazıldığı için tam toplamı çeken ilk tahsilattan sonra bakiye negatif çıkar. Dilim 5'te kupon tahsilattan **önce** tutara yansıtılır (aksi halde eşleşme kapısı kuponlu her ödemeyi reddeder,
     `odeme_eslesme.ts:61-66` uyarısı) ve formüldeki kupon terimi buna göre sadeleşir.
3. **Ödeme öncesi red (OPS-732).** Hold yoktur. Kullanılabilir miktar (fiziki − aktif rezerv) sepet onayında ve ödeme isteğinden hemen
   önce kontrol edilir; yetmezse sipariş açılmaz. Bu kontrol yarışı kapatmaz (iki müşteri aynı anda geçebilir); kapatan madde 4'tür.
4. **Ödeme sonrası yetersizlik (OPS-734).** Ödeme alınmışsa rezerv **koşulsuz** yazılır; kullanılabilir miktarı aşan kısım `bekleyen`
   olarak işaretlenir, alarm üretilir. Süre kiracı ayarıdır (`firma_ayar.siparis.bekleme_is_gunu`, madde 2a; varsayılan 2); süre dolunca karar ekranı açılır
   (mal gelişi ya da iade), otomatik para iadesi yapılmaz. `bekleyen` sipariş durumu değil bayraktır (`venthub_orders_status_check` ve monoton tetik haritası değişmez).
   - **Tahsis sipariş düzeyindedir (Ö-4).** `stok.ts` `ayrilan` ve `bekleyen` değerlerini SKU + depo toplamı olarak hesaplar (`:173-180`); hangi siparişin bekleyen olduğu belirsizdir. Sipariş düzeyinde tahsis görünümü
     tanımlanır: stok girişi ya da iptal olunca bekleyenler sırayla karşılanır; sıra OPS-738 (§6).
   - **`bekleyen_baslangic` (Ö-4).** Rezerv satırında rezervin bekleyen olduğu an tutulur; bekleme süresi bundan sayılır. İş günü takvimi depoda yok (SQL ve TS taramasında iş günü/tatil tablosu 0);
     takvim yoksa yalnız hafta içi sayılır, resmi tatil sayılmaz; takvim gelince ayar olarak eklenir.
   - **Düşmeyen rezerv stok kilitler (Ö-2).** Ödenmiş ama sevk edilmeyen sipariş stoğu süresiz tutar. Önlem otomasyon değil görünürlüktür: yaşlanan rezerv görünümü (yaş, bakiye durumu, ön ödeme oranı) ve eşik aşımında alarm;
     eşik `firma_ayar.siparis` içinde. Otomatik düşme yoktur. Müşteri başına açık kaporalı rezerv sınırı: OPS-739.
5. **Sevk tek olaydır (B3, K-2).** Çıkış yalnız irsaliye (sevk belgesi) satırıyla yazılır: rezerv tüketimi, `stok_hareket` `cikis` (`neden = siparis_sevk`). Web'de bu **web sevk RPC'sidir** (irsaliye + hareket + rezerv tüketimi aynı işlemde),
   ERP'de ERP-3 irsaliye belgesinin onayıdır (dilim 3b). Elle `status = shipped` stok yazmaz ve kapıdan geçmez (madde 2b).
   - **Kısmi sevk tek mekanizmayla (K-2):** rezerv satırında tüketim alanı (`kullanilan`; `kullanilan = adet` olunca `kullanildi`). Satır bölünmez: bölme, E3 anahtarını (sipariş satırı başına) ikiye ayırır ve
     `kullanildi → aktif` dönüşünü birleştirme işine çevirir. Plan iki mekanizma yazıyordu (dilim 1 tüketim alanı, madde 5 bölme); tüketim alanı seçildi, dilim 1 çürütmesinde teyit edilir.
   - İrsaliye iptali `ters` bağlı yeni `giris` hareketiyle geri alınır; tüketim alanı düşer, rezerv yeniden `aktif` olur.
6. **İptal ve iade (E2, Ö-6).**
   - Sevk öncesi iptal ya da tam iade: rezerv `dustu`, hareket yok.
   - Sevk sonrası para iadesi stok hareketi **yazmaz**. Giriş yalnız **mal iade kabulü** belgesiyle yazılır (depo teyidi, sağlam/hasarlı depo ayrımı), miktar ≤ Σçıkış − Σönceki iade girişi (sipariş satırı başına).
   - Kısmi fiyat iadesi rezervi düşürmez; rezervi düşüren sipariş ya da satır iptalidir.
   - **İptal sırası (Ö-6).** Ödenmiş siparişin iptali `iyzico-refund` güvenli yolundan geçer: iade → sipariş satırı → rezerv `dustu` (`iyzico-refund`'ın bugünkü adım sırası `:379-385`, `:439-459`). Yeni sitede admin iptali ödenmiş siparişi
     payment_status `paid` bırakıp kapatamaz; iptal yolu para iadesini kendisi tetikler ya da açıkça "iade bekliyor" durumuna geçer (Satış isteği; kapora siparişinde para kaybı riski).
   - **Sevk sonrası iptal ya da iade rezervi yeniden aktif etmez (Ö-6).** Rezerv `kullanildi` kalır; stok yalnız mal iade kabulüyle girer. `iyzico-refund` de sevk/teslim sonrası siparişi `cancelled` yapmaz (`:382-384`); aksi hayalet rezerv doğurur.
   - **Cayma bedeli (Ö-6).** Kaporalı siparişi iptal edip kaporayı cayma bedeli olarak tutmak iade olmayan bir tahsilattır ve ayrı kayıt ister. Karar OPS-740 (§6); karar gelene kadar kapora tutma yolu yoktur,
     iptal tam iade ya da "iade bekliyor"dur.
7. **Tekrarsızlık (E3, K-1).** Her stok yazımının anahtarı `(tenant_id, olay, kaynak_belge_id, siparis_satir_id)`; sevkte kaynak irsaliye satırı, iadede iade belgesi. Tekrar = no-op. Sipariş düzeyinde "zaten var" kısa devresi yasaktır (eski reduction dersi).
   - **Ters hareketin anahtarı (K-1).** Ters hareket ayrı olay (`siparis_sevk_ters`) taşır ve geri aldığı hareketin kimliğini (`ters_of`) tutar; `ters_of` tekildir: aynı hareket iki kez geri alınamaz, orijinalle aynı anahtarı kullanmaz.
   - Ödeme kimliği tekilliği artık tahsilat defterindedir (madde 2c).
8. **Eşzamanlılık (Ö-3).** Rezerv ve çıkış yazımı `(tenant_id, model_id, depo)` sırasıyla satır kilidi alır; kırpma (`GREATEST`) yoktur; fiziki miktar `>= 0` CHECK ile korunur. Kilit sırası gölgede ölçülür.
   - **Depo bazlı özet ve kilit satırı.** `katalog_model_stok` model başına tek satırdır (§2); depo bazlı bakiye ve kilit için depo bazlı özet satırı eklenir, `katalog_model_stok.stok_adedi` onların toplamı olarak yazılır.
   - **Advisory kilit.** Kiracı geneli advisory kilit (M2 `:590`) `stok_hareket` etiketli yazımda atlanır: B migration'ı `katalog_dogrulama_tetik`'i yeniden yazar; etiketle yalnız `stok_adedi` yazılabildiği için sınır kilitsiz de korunur
     (Adım A kapısı). Atlanmazsa her stok hareketi kiracının bütün katalog yazımlarını serileştirir.
   - **`eksi` ayarı.** `stok.ts` `eksi` ayarı (`:68-69`, `:201`) `>= 0` CHECK ile çelişir (özette `katalog_model_stok_stok_adedi_ck`). İki yoldan biri: ayar kalkar (öneri: rezerv modeli eksi yerine `bekleyen` taşır) ya da CHECK `eksi` izinli depoyla sınırlanır.
     `stok.ts` ADMIN'in; ADMIN'e yazılır.
9. **Vitrin (Y23, K-3).** Vitrin evet/hayır "stokta mı" RPC'sini okur; tazeleme kullanılabilir miktarın var/yok geçişinde tetiklenir. Bunun için `katalog_model_stok` ve `stok_rezervasyon` üzerinde AFTER tetiği + webhook dalı gerekir (rendering-cache-standard).
   - **Anon yeterlilik sızıntısı (K-3).** RPC adet parametresi almaz, yalnız var/yok döner: "n adet var mı" sorusu ikili aramayla stok adedini sızdırır. Adet bazlı yeterlilik yalnız oturumlu ödeme yolunda ve hız sınırlıdır. `katalog_model_stok` anon'a kapalı kalır (tablo yorumu: vitrin yalnız RPC üzerinden bool görür).
10. **Takipsiz ürün (Ö-9).** Stok takibi yapılmayan model (teklif modu; çürütme ölçümü: 68 sıfır stok) rezerv ve çıkış yazmaz; `hareketDogrula` onu eksi diye bloklamaz. Katalogda takip bayrağı yoktur
    (`katalog_model_stok` kolonları: `stok_adedi`, `dusuk_stok_esigi`, `depo_yeri`, `barkod`): yeni `stok_takip` kolonu (varsayılan kapalı; panel kolonlarına `katalog_tablo_kurali` ile eklenir). Teklif (`venthub_quotes`) stoğa dokunmaz;
    tekliften sipariş doğunca madde 1 geçerlidir.
11. **Plana girmemiş olaylar (Ö-10), kural önerileri.** Dilim 1-2 çürütmesinde teyit edilir.
    - Sipariş düzenleme: bağlayıcı siparişin satır adedi değişirse rezerv farkı tek işlemde güncellenir; adet artışı yeni rezerv sayılır (stok yetmezse `bekleyen`).
    - Depo transferi: rezerv depo taşır; transfer yalnız serbest (rezervsiz) miktardan yapılır.
    - Sayım: sayım farkı rezerve dokunmaz; sayım serbest miktarı eksiye çekerse fark `bekleyen` olarak görünür.
    - Çok depo: rezerv depoyla yazılır; sipariş için depo seçimi kiracı varsayılan deposundan gelir, çok depolu tahsis ayrı iş.
12. **Tablo ve fonksiyon yetkileri (K-4, K-5).** Yeni tablolarda RLS açık, `anon` ve `authenticated`'a tablo grant'i yok; okuma `stok.gor` + kiracı politikası, yazma yalnız DEFINER fonksiyon (kolon grant'i yok). Her yeni DEFINER fonksiyonda açık
    `revoke all … from public, anon` (tetik fonksiyonlarında `authenticated` da); yeni DEFINER'lar `anon-definer-yetki.test.ts` (INV-AUTH-DEFINER-ANON-1) kapısına kol olarak eklenir. CHECK'ler NOT VALID kalıbıyla (INV-MIGRATION-3);
    tip dosyası ve şema tabanı migration ile aynı gün (create-migration kontrol listesi).

## 4. Devir (G günü, E4, Ö-8)

- Eski `products.stock_qty` ödemede düşmüş **net** değerdir. Formül `payment_status` değil **`order_sale` hareketi tabanlıdır** (Ö-8): açılış hareketi = `stock_qty + Σ(sevk edilmemiş siparişlerde fiilen düşülmüş adet)`;
  fiilen düşüm kanıtı `inventory_movements` `order_sale` satırları (`order_cancel` ve `order_refund` geri verişleri düşülür) ve callback'in yazdığı `stock_processed` damgasıdır (`iyzico-callback:403`, `:559-571`).
  Yetersiz stokta ödenip düşülmemiş sipariş (ALT-302 B4) bu toplama girmez; `bekleyen` rezervle açılır. `adjust_stock` kırptığı ve hareket ham delta yazdığı için hareket toplamı ile `stock_qty` farkı devir öncesi ölçülür.
  Açık ödenmiş siparişlere `kaynak = devir:<sipariş>` rezervi yazılır. Ya da G öncesi açık ödenmiş sipariş sıfırlanır. Kapı sayısı: eski `reserved_orders` ∩ `payment_status = 'paid'` (14 Aralık: 0).
- `iyzico-callback:510` düşümü yeni kuralla **aynı sürümde** kalkar; kalmazsa çift defter oluşur. Dosya EDGE'in (EDGE bu hafta kapalı, izin OPS'ta; dilim 5).
- **Kimlik köprüsü (Ö-8).** `venthub_order_items.product_id` (FK products) ↔ `katalog_model` ↔ sku eşlemesi devir planında tanımlanır. Ölçüm: `katalog_model_stok` 0 satır (Adım A migration başlığı, 14 Aralık);
  `katalog_model` 0 satır ve sku eşleşen 0/442 çürütme notundaki canlı SELECT'ten (bu turda yeniden ölçülmedi). Köprü olmadan madde 1 tetiği işlem yapmaz (kimlik eşlemesi yok); köprü bayrak açılışının önkoşuludur.

## 5. Uygulama dilimleri (her biri taslak PR, migration'lılar Recep sözüyle)

Her yeni davranış bayrakla **kapalı** çıkar. Sıra: 1 → 2 → 4 → 3a → 5; bayrak açılışı hepsinden, EDGE deploy'undan ve devirden sonradır. STS-29 (Satış kapora kartı) dilim 1'deki defter ve bakiye fonksiyonu indikten sonra başlar;
kapora akışı dilim 5'in EDGE değişikliği olmadan açılamaz.

1. **Defterler ve ayar (migration).** `depo`, depo bazlı özet, `stok_hareket`, `stok_rezervasyon` (tüketim alanı, `bekleyen_baslangic`), `stok_sayim`; **`siparis_tahsilat` defteri ve bakiye fonksiyonu**; `stok_takip` kolonu;
   `firma_ayar.siparis` (alan CHECK, üç politika, biçim yardımcı, FIRMA_ALAN7 testi); özet tetiği (`stok_hareket` etiketi, Adım A kapısı, advisory kilit atlama); `>= 0` CHECK; tekrarsızlık kısıtları (ters anahtar dahil); yetkiler (madde 12).
2. **Rezerv tetiği (bayrakla kapalı).** `venthub_orders` AFTER tetiği (fail-soft), `rezerv_eslesmeyen` kuyruğu, `bekleyen` bayrağı, alarm. ERP onaylı sipariş yazımı (`venthub_orders` genişletmesi, K1) bayrakla kapalı (Ö-7).
3. **3a. Sevk kapısı ve web sevk RPC'si.** `venthub_orders` BEFORE UPDATE OF status → shipped kapısı; web sevk RPC'si (irsaliye + `stok_hareket` + rezerv `kullanildi` aynı işlemde); mal iade kabulü yazıcısı; bakiye kapısı ve "açık hesapla gönder" onay kaydı;
   iptal yolunun para iadesi kuralı. **3b. ERP-3 irsaliye belgesi** (Dalga 3, ayrı iş; ERP onayı ve belge zinciri ona bağlı).
4. **Vitrin "stokta mı" RPC'si ve tazeleme tetikleri (Ürün ile).** Öne alındı (Ö-7): rezerv bayrağı açıldığında var/yok geçişi değişir, tazeleme tetiği hazır olmadan vitrin bayat kalır.
5. **EDGE (sahibi EDGE; Satış ile birlikte yazılır).** Dosyalar (8): `supabase/functions/iyzico-payment`, `iyzico-callback`, `iyzico-refund`, `_shared/odeme_eslesme.ts`, `_shared/odeme_yazim_kapisi.ts`, `order-housekeeping`,
   `release-expired-reservations` ve `src/lib/sozlesme/edgeSozlesmeleri.ts`. İş: ilk tahsilatın deftere yazımı, bakiye tahsilatı (madde 2c), kupon sırası, iade tabanının defterden alınması, `iyzico-callback:510` düşümünün kalkması (devirle aynı sürüm).
   **Temizleyiciler:** `order-housekeeping` (`:49`, `:119`) ve `release-expired-reservations` (`:88-89`, `:149-150`) `status = pending` süzer; callback ilk tahsilatta `status`'u `confirmed` yaptığı için ön ödemeli siparişe bugün dokunmazlar.
   Bakiye tahsilatı için siparişi `pending`'e almak ya da yeni durum eklemek bu korumayı bozar; bu yüzden iki iş de defterde başarılı tahsilatı olan siparişi açıkça dışlar ve testle korunur (B2).
   **Kurallar (OPS 14 Aralık):** PR gövdesine "EDGE kapalı, izin OPS 14 Ara (ALT-302)" satırı girer; ödeme koduna dokunan her PR'da `security-reviewer` farkı okur; her yeni davranış bayrakla kapalı çıkar; iki site aynı uçları kullandığı için
   **kanal bayrağı** (bayrak kapalıyken eski site davranışı birebir aynı kalır; bayrağın yeri dilim 1'de seçilir, öneri: admin ekranından açılamayan, yalnız service_role'ün yazdığı ayrı satır); EDGE deploy ayrı bir adımdır ve OPS onayıyla yapılır (deploy kapı eylemidir, drift-check şartı).
Her dilimde CI postgres davranış testi (Adım A kalıbı): eşzamanlı iki rezerv, tekrar bildirimi, kısmi sevk/iade, sevk sonrası para iadesi (hareket yok), takipsiz ürün; ayrıca fail-soft (tetik hatası ödemeyi geri sarmaz), doğrudan `status = shipped` reddi,
ikinci tahsilat (farklı `payment_id`) ve aynı `payment_id` tekrarı, bayrak kapalıyken tetiğin sessiz kalması.

## 6. Açık

**Açık karar (OPS üzerinden Recep)** — karar verilmedi; "Öneri" yalnız öneridir:

- **OPS-738, tahsis önceliği.** Stok, ödenmiş birden çok siparişe yetmezse sıra nasıl olur? Öneri: tam ödenen önce, sonra bağlayıcı olma zamanı.
- **OPS-739, web'de en düşük ön ödeme oranı ve müşteri başına sınır.** Web'de oran 0 olamaz (madde 2a); asgari oran ve müşteri başına açık kaporalı rezerv sınırı ne olsun? Öneri: sınır konsun (düşmeyen rezerv stok kilitler, madde 4).
- **OPS-740, ön ödemenin cayma bedeli olarak tutulması.** Kaporalı siparişi iptal edip kaporayı cayma bedeli olarak tutmak mümkün olsun mu? Öneri: izinli, ama iade olmayan tahsilat olarak ayrı kayıtla (onaylayan, gerekçe, tutar).
- **OPS-741, vadeli cari müşteride sevk onayı mı, risk limiti mi.** Öneri: limit içindeyse onay gerekmez; limit aşılırsa onay gerekir.

**Teknik açıklar** (karar gerektirmez; ilgili departman ya da dilim çürütmesi):

- ERP onaylı sipariş belgesinin onay olayı ERP-2/ERP-3 planına bağlı; `venthub_orders` genişletmesinin alan adları orada yazılır (K1).
- `stok.ts` (ADMIN) kısmi tüketim, `kullanildi → aktif` geri dönüşü ve `eksi` ayarı kararı için genişler; ADMIN bu hafta kapalı, OPS'a yazılır.
- Kapı 1 (madde 2b) açıkken `admin-update-shipping`, `shipping-webhook` ve admin panelin durum servisi (`src/lib/orderStatusService.ts`) rezervli siparişte `status = shipped` yazamaz; bu yollar (ve `siparis_gecis.ts`)
  dilim 5'in 8 dosyalık listesinde yok. Ya listeye eklenir ya da bayrak açılışında kargo girişi ve panel sevki web sevk RPC'sine bağlanır; OPS'a not.
- Oran anahtar birimi (ürün türü katalogda yok): KATALOG ile, dilim 1'den önce.

**Doğrulanmadı, ölçülmedi:**

- Canlı SELECT ölçümleri (`katalog_model` 0 satır, sku eşleşen 0/442, 68 sıfır stok) çürütme notundan alındı; bu turda yeniden ölçülmedi.
- Eşzamanlı yarış, kilit sırası, fail-soft tetiğin savepoint davranışı ve tetik sırası (monoton tetik, sevk kapısı, rezerv tetiği): gölgede ölçülecek.

## 7. Çürütme izleme (ikinci çürütme → bu plan)

| Bulgu | Konu | Yer |
|---|---|---|
| B1 | Rezerv yazımı ödemeyi geri alabilir: AFTER tetik, fail-soft, bayrak | §2, §3 m.1, §5 dilim 2 |
| B2 | Ön ödeme bugünkü iyzico modeliyle uygulanamaz: tahsilat defteri, bakiye fonksiyonu, EDGE listesi | §2, §3 m.2c, §5 dilim 1 ve 5 |
| B3 | Gerçek sevk yolları irsaliyesiz: iki yerde kapı | §2, §3 m.2b ve m.5, §5 dilim 3a/3b |
| Ö-1 | `firma_ayar.siparis` CHECK, politika, biçim; web oran; ürün türü | §3 m.2a |
| Ö-2 | Düşmeyen rezerv: görünürlük ve alarm; tahsis ve sınır kararları | §3 m.4, §6 |
| Ö-3 | Depo bazlı özet, `eksi` ayarı, advisory kilit | §2, §3 m.8 |
| Ö-4 | Sipariş düzeyinde tahsis, `bekleyen_baslangic`, iş günü | §3 m.4 |
| Ö-5 | `onaylanan_bakiye`, geri alma, cari risk limiti | §3 m.2b, §6 |
| Ö-6 | İptal/iade sırası, sevk sonrası iptal, cayma bedeli | §3 m.6, §6 |
| Ö-7 | ERP onayı = `venthub_orders` genişletmesi; dilim 2 kapalı, vitrin dilimi öne | §3 m.1, §5 |
| Ö-8 | Devir formülü `order_sale` tabanlı; kimlik köprüsü | §4 |
| Ö-9 | Takip bayrağı | §3 m.10 |
| Ö-10 | Eksik olaylar | §3 m.11 |
| K-1 | Ters hareket anahtarı | §3 m.7 |
| K-2 | Bölme yerine tüketim alanı | §3 m.5 |
| K-3 | Anon yeterlilik sızıntısı | §3 m.9 |
| K-4, K-5 | GRANT/RLS ve REVOKE | §3 m.12 |
| K-6 | Silinen tür | §3 m.2a |

Kanban: ALT-302
