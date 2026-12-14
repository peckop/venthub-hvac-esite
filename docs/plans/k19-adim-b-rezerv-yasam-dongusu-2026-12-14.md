# K19 Adım B — stok rezervinin yaşam döngüsü (ALT-301, ALT-302; 14 Aralık 2026)

Yöneten cetveller: `docs/plans/k19-stok-tek-kaynak-2026-12-14.md` (K19 v2; Adım A PR #2989), `docs/standards/yeni-site-standard.md` §8
(K19 açık karar) ve Y23 (vitrin stok kuralı, URN-194), `rendering-cache-standard.md` §5.2, `migration-safety-standard.md`,
`pricing-standard.md` (para). Ölçüm: ALT-302 kart notları (araştırmacı + çürütme, 14 Aralık, origin/master 055cade62, canlı yalnız SELECT).
Durum: **taslak; ayrı çürütme turu ve OPS onayı bekliyor.** Kural metni standarda bu plan çürütmeden geçince yazılır.

## 1. Kararlar (Recep, OPS üzerinden, 14 Aralık)

| No | Karar |
|---|---|
| OPS-727 | Ödemesi (kapora dahil) alınan sipariş stokta rezerve olur. |
| OPS-731 | Rezerv siparişin **bağlayıcı olduğu anda** doğar: web siparişinde ilk başarılı tahsilat, ERP'de onaylı sipariş belgesi. Vadeli/cari siparişler dahil. |
| OPS-732 | Ödeme öncesi geçici ayırma (hold) **yok**. Stok yetmezse sipariş ödeme öncesi stok kontrolünde reddedilir. Sözlükteki `ck.tut`, `ck.tut-bitti` kalkar (Satış STS-30). |
| OPS-734 | Ödemesi alınmış ama stoğu yetmeyen sipariş **bekleyen** işaretiyle kalır, alarm üretilir. Mal gelmesi ya da para iadesi süresi **kiracı ayarıdır** (varsayılan 2 iş günü). |
| OPS-733 | Kapora = **ön ödeme**. Ön ödemeyle süreç başlar ve rezerv doğar; ön ödeme oranı ürün türüne göre değişir. Rezerv kendiliğinden düşmez: vade sonunda otomatik iptal ya da iade yok. Sevkten (irsaliye) önce kalan bakiye ödenmiş olmalı, ödenmemişse sevk engellenir. İstisna: yetkili kişi o sipariş için "açık hesapla gönder" onayı verir; onay kim ve ne zaman bilgisiyle kayda geçer. |

## 2. Bugünkü durum (ölçüldü, ALT-302)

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

## 3. Kural (standarda yazılacak taslak)

1. **Rezervin doğuşu (OPS-727, OPS-731).** Rezerv, siparişin bağlayıcı olduğu olayla **aynı işlemde**, tek DEFINER fonksiyonla yazılır:
   web'de ödeme geçişi (`pending → paid`, kapora dahil), ERP'de sipariş belgesinin onayı. Ödeme durumu yazımı ile rezerv yazımı ayrı
   çağrı olamaz (eski akıştaki ayrık HTTP adımı tekrarlanmaz). İptal edilmiş siparişe gelen geç ödeme rezerv doğurmaz, incelemeye düşer.
2. **Rezerv tam adettir ve kendiliğinden düşmez (OPS-733).** Ön ödemeli (kapora) siparişte de rezerv sipariş satırının tam adedidir
   (stok tutarla orantılanmaz). Hiçbir rezerv süre dolumuyla düşmez; otomatik iptal ya da iade yoktur. `bitis` alanı varsa yalnız
   bilgidir (bakiye vadesi hatırlatması), durum değiştirmez. Rezervi yalnız iptal, iade ve sevk değiştirir.
2a. **Ön ödeme oranı ve bekleme süresi kiracı ayarıdır (OPS-733, OPS sahiplik kararı).** ERP-1a `firma_ayar` tablosunda (OPS-718)
   yeni alan `siparis` (jsonb): `on_odeme_orani` = ürün türü → yüzde (0-100; eşlemede olmayan tür 100 = peşin) ve
   `bekleme_is_gunu` (OPS-734, varsayılan 2). Katalog tablosuna kolon eklenmez: katalog kiracılar arası ortaktır, oran firmaya özeldir.
   Ürün türü listesi katalogdan gelir. Yazma: `satis` modülünde `ayar` eylemi (bugün yalnız super_admin ve admin taşır); ayar ekranı
   ADMIN'in; Satış yalnız okur. Bu, `firma_ayar_alan_ck` kümesine `siparis` eklenmesini ve biçim kısıtını ister (ERP-2 migration'ı).
   Sipariş açılırken oran sipariş satırına kopyalanır (sonradan oran değişirse açık sipariş etkilenmez). STS-29'dan önce hazır olmalı.
2b. **Sevk öncesi bakiye kapısı (OPS-733).** İrsaliye (madde 5) yazılmadan önce siparişin kalan bakiyesi 0 olmalıdır; değilse sevk
   veritabanı katında reddedilir. İstisna: yetkili kişinin o sipariş için verdiği **"açık hesapla gönder"** onayı. Onay ayrı bir kayıttır
   (sipariş, onaylayan kullanıcı, zaman, gerekçe; değiştirilemez, denetim izine yazılır). Yetki: ERP-1a modelinde `satis` modülünde
   `onayla` eylemi (OPS: rol adı ALTYAPI seçer). Bugün sistem rollerinden super_admin (firma sahibi) ve admin taşır; `sales` rolü
   taşımaz. Firma bir "satış yöneticisi" firma rolü açıp `satis` + `onayla` verebilir. Onay sevk kapısını yalnız o sipariş için açar.
3. **Ödeme öncesi red (OPS-732).** Hold yoktur. Kullanılabilir miktar (fiziki − aktif rezerv) sepet onayında ve ödeme isteğinden hemen
   önce kontrol edilir; yetmezse sipariş açılmaz. Bu kontrol yarışı kapatmaz (iki müşteri aynı anda geçebilir); kapatan madde 4'tür.
4. **Ödeme sonrası yetersizlik (OPS-734).** Ödeme alınmışsa rezerv **koşulsuz** yazılır; kullanılabilir miktarı aşan kısım `bekleyen`
   olarak işaretlenir (stok.ts `bekleyen = rezerve − ayrılan`), alarm üretilir. Süre kiracı ayarıdır (`firma_ayar.siparis.bekleme_is_gunu`, madde 2a;
   varsayılan 2); süre dolunca karar ekranı açılır (mal gelişi ya da iade), otomatik para iadesi yapılmaz. `bekleyen` sipariş durumu
   değil bayraktır (`venthub_orders_status_check` ve monoton tetik haritası değişmez).
5. **Sevk tek olaydır.** Çıkış yalnız irsaliye (sevk belgesi) satırıyla yazılır: rezerv `kullanildi`, `stok_hareket` `cikis`
   (`neden = siparis_sevk`). Kısmi sevkte rezerv satırı bölünür (kullanılan kısım `kullanildi`, kalan `aktif`). Elle `status = shipped`
   stok yazmaz. İrsaliye iptali `ters` bağlı yeni `giris` hareketiyle geri alınır; rezerv yeniden `aktif` olur.
6. **İptal ve iade (E2).**
   - Sevk öncesi iptal ya da tam iade: rezerv `dustu`, hareket yok.
   - Sevk sonrası para iadesi stok hareketi **yazmaz**. Giriş yalnız **mal iade kabulü** belgesiyle yazılır (depo teyidi, sağlam/hasarlı
     depo ayrımı), miktar ≤ Σçıkış − Σönceki iade girişi (sipariş satırı başına).
   - Kısmi fiyat iadesi rezervi düşürmez; rezervi düşüren sipariş ya da satır iptalidir.
   - İptal yolu para iadesini kendisi tetikler ya da açıkça "iade bekliyor" durumuna geçer: yeni sitede admin iptali ödenmiş siparişi
     payment_status `paid` bırakıp kapatamaz (Satış isteği; kapora siparişinde para kaybı riski).
7. **Tekrarsızlık (E3).** Her stok yazımının anahtarı `(tenant_id, olay, kaynak_belge_id, siparis_satir_id)`; sevkte kaynak irsaliye
   satırı, iadede iade belgesi. Tekrar = no-op. Sipariş düzeyinde "zaten var" kısa devresi yasaktır (eski reduction dersi).
   iyzico `paymentId` için `(tenant_id, odeme_saglayici, payment_id)` tekil kısıtı (Satış isteği).
8. **Eşzamanlılık.** Rezerv ve çıkış yazımı `(tenant_id, model_id, depo)` sırasıyla satır kilidi alır; kırpma (`GREATEST`) yoktur;
   fiziki miktar `>= 0` CHECK ile korunur. Kilit sırası gölgede ölçülür.
9. **Vitrin (Y23).** Vitrin evet/hayır "stokta mı" RPC'sini okur; tazeleme kullanılabilir miktarın var/yok geçişinde tetiklenir. Bunun
   için `katalog_model_stok` ve `stok_rezervasyon` üzerinde AFTER tetiği + webhook dalı gerekir (rendering-cache-standard).
10. **Takipsiz ürün.** Stok takibi yapılmayan model (teklif modu) rezerv ve çıkış yazmaz; `hareketDogrula` onu eksi diye bloklamaz.
    Teklif (`venthub_quotes`) stoğa dokunmaz; tekliften sipariş doğunca madde 1 geçerlidir.

## 4. Devir (G günü, E4)

- Eski `products.stock_qty` ödemede düşmüş **net** değerdir. Açılış hareketi = `stock_qty + Σ(ödenmiş ve sevk edilmemiş adet)`; açık
  ödenmiş siparişlere `kaynak = devir:<sipariş>` rezervi yazılır. Ya da G öncesi açık ödenmiş sipariş sıfırlanır. Kapı sayısı: eski
  `reserved_orders` ∩ `payment_status = 'paid'` (14 Aralık: 0).
- `iyzico-callback:510` düşümü yeni kuralla **aynı sürümde** kalkar; kalmazsa çift defter oluşur. Dosya EDGE'in (bu hafta kapalı, izin
  OPS'ta, edge PR'ı Recep sözüyle).
- Kimlik köprüsü: `venthub_order_items.product_id` (FK products) ↔ `katalog_model` ↔ sku eşlemesi devir planında tanımlanır (Ö5).

## 5. Uygulama dilimleri (her biri taslak PR, migration'lılar Recep sözüyle)

1. ERP-2 stok tabloları: `depo`, `stok_hareket`, `stok_rezervasyon` (kısmi tüketim alanı), `stok_sayim`; özet tetiği (`stok_hareket`
   etiketini kurar, Adım A kapısı); `>= 0` CHECK; tekrarsızlık kısıtları; `firma_ayar` alanı `siparis` (on_odeme_orani, bekleme_is_gunu).
2. Rezerv RPC'si (ödeme geçişi ve ERP onayı, aynı işlem) + `bekleyen` bayrağı + alarm; ödeme kimliği tekil kısıtı.
3. Sevk (irsaliye) ve mal iade kabulü yazıcıları; sevk öncesi bakiye kapısı ve "açık hesapla gönder" onay kaydı; iptal yolunun
   para iadesi kuralı. Ön ödeme oranı alanı (`on_odeme_orani`) ve sipariş satırına kopyası.
4. Vitrin "stokta mı" RPC'si ve tazeleme tetikleri (Ürün ile).
5. EDGE: yeni akışta `iyzico-callback` düşümünün kaldırılması (devirle aynı sürüm).
Her dilimde CI postgres davranış testi (Adım A kalıbı): eşzamanlı iki rezerv, tekrar bildirimi, kısmi sevk/iade, sevk sonrası para
iadesi (hareket yok), takipsiz ürün.

## 6. Açık

- Tahsilat modeli (OPS kararı: Satış ile birlikte): bir sipariş birden çok tahsilat taşır (ön ödeme + bakiye). Her tahsilat
  `(tenant_id, odeme_saglayici, payment_id)` tekil anahtarıyla aynı sipariş kaydına bağlanır; ikinci tahsilatın callback'te "tekrar"
  sayılması kusurdur ve bu anahtarla çözülür (madde 7 ile aynı yer). Bakiye = sipariş toplamı − Σ başarılı tahsilat. Bugün
  `payment_status` sözlüğünde ve monoton tetikte kısmi ödeme durumu yok (ALT-302 Ö3); ayrıntı Satış ile yazılır.
- ERP onaylı sipariş belgesinin tablo adı ve onay olayı ERP-2/ERP-3 planına bağlı.
- `stok.ts` (ADMIN) kısmi tüketim ve `kullanildi → aktif` geri dönüşü için genişler; ADMIN bu hafta kapalı, OPS'a yazılır.

Kanban: ALT-302
