# ERP ekran görselleri defteri (Gemini → Design Venthub New)

Sahibi: OPS · Kart: OPS-490 · Son doğrulama: 2026-11-30 · Kaynak: Gemini "ERP Sayfa" sohbeti (39 istek), Design Venthub New `referans/gemini-2026-11-29/OKU.md`

Panel ekranlarının görsel başvuruları Gemini'de üretilir, Design Venthub New'de kurulur. İki kanalın tek listesi bu dosyadır: ne üretildi, ne istenecek, hangisi kuruldu.

**Yeniden ölçme tetikleyicisi:** Gemini'de yeni görsel üretilmesi ya da Design'ın bir görsel satırının durumunu değiştirmesi.

## 1. Akış (her görsel bu altı adımdan geçer)

| Adım | Ne | Kim | Nereye yazılır |
|---|---|---|---|
| 1 | Ekran seçilir, istek metni yazılır (üslup kalıbı + ekran tarifi) | OPS | Hafıza `ops435-gemini-istekler.md` |
| 2 | Metin onaylanır | Recep | Bu defter, §4 durumu "onaylı" |
| 3 | Gemini'de üretilir; "resim gelmedi" olursa aynı istek yinelenir, yeni satır açılmaz | OPS | Bu defter, §3'e satır |
| 4 | Görsel ve istek metni birlikte Design'a verilir | OPS, Recep | Design `referans/`, `surec/gorsel-takip.md` |
| 5 | Fark listesi → ortak parçada kurulum → ölçüm | Design | Design `surec/gorsel-takip.md` |
| 6 | Görsel ile ekran yan yana bakılır, durum yazılır | OPS | Bu defter, §3 |

Kurallar: "tamam" yalnız 6. adımdan sonra yazılır. Görseldeki firma, ürün, rakam ve marka alınmaz; yeni istekte gerçek marka adı geçmez. İş kuralı, veri yapısı ve yeni görünüm kararı Recep'indir. Haftada bir (Pazartesi) §3 ile Design `surec/gorsel-takip.md` satır satır karşılaştırılır.

## 2. Sohbetin sayımı (30 Kasım, sekmeden okundu)

39 istek; 23 görsel. Biri küçük (600×450, ERP değil sayıldı). 4'ü ilk denemeler (hazır ürün görünümlü ya da koyu tema, alınmadı). 18'i VentHub ekranı. Design klasöründe 17 dosya var (00–16); aradaki bir görsel teklif formunun benzer üretimidir (istek 13 ve 16; hangisinin klasörde olduğu dosya dosya karşılaştırılmadı). İstek 16, 20, 26, 28, 32, 37 "resim gelmedi" yinelemesidir; ayrı ekran değildir.

## 3. Üretilen görseller

Durum: Başlanmadı · Kısmen · Tamam · Alınmadı · Ölçülmedi. Aşağıdaki durumlar OPS'un bildiğidir; Design'ın 17 ekranlık yan yana dökümü (30 Kasım, sohbet d-1 iş 2) gelince kesinleşir.

| No | Ekran | İstek | Durum (30 Kasım) |
|---|---|---|---|
| 00 | Teklif formu, ilk taslak | 12 | Alınmadı (çelişirse 01 esas) |
| 01 | Teklif formu, dolu | 13–16 | Kısmen |
| 02 | Teklif listesi | 17 | Kısmen |
| 03 | Müşteri kartı | 18 | Kısmen |
| 04 | Ana ekran (Masa) | 19–20 | Kısmen |
| 05 | Boş yeni teklif | 21 | Kısmen |
| 06 | Ürün kartı | 22 | Kısmen |
| 07 | Satınalma siparişi | 23 | Kısmen |
| 08 | Açılır pencereler | 24–29 | Kısmen (ürün balonu bilerek alınmadı) |
| 09 | Telefon, teklif | 27–28 | Kısmen |
| 10 | Teklif listesi, kart ve pano | 30 | Sürüyor: görsele göre kurulmamıştı, sohbet d-1 iş 1 |
| 11 | Teklif, Akış sekmesi | 31–32 | Tamam (30 Kasım, Design ölçümü) |
| 12 | Teklif, Teslim ve ödeme | 33 | Kısmen: alanlar tamam, ödeme planı veri yapısı kararı bekliyor |
| 13 | Dar pencere | 34 | Başlanmadı |
| 14 | Yeni müşteri çekmecesi | 35 | Kısmen |
| 15 | Satış özeti | 36–37 | Tamam (30 Kasım, OPS ekranda baktı) |
| 16 | Stok listesi | 38 | Kısmen |

## 4. Sıradaki görseller (üretilmedi)

| No | Ekran | Durum |
|---|---|---|
| 17 | Kayıt akışı penceresi (belge zinciri ve hareketler) | İstek metni yazılacak |
| 18 | Proje kartı | Sırada |
| 19 | Banka ve kasa, ekstre eşleştirme | Sırada |
| 20 | Servis ve garanti kaydı | Sırada |
| 21 | Cari ekstre ve yaşlandırma | Sırada |
| 22 | Telefonda depo (sayım, mal kabul) | Sırada |
| 23 | Boş, yükleniyor ve hata hâlleri | Sırada |
| 24 | A4 belgeler | Sırada |
| 25 | Ayarlar ve yetki | Sırada |
