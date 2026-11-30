# WhatsApp Business otomasyonu: kapsam, sıra ve sınırlar

Kart: OPS-489. Tarih: 2026-11-30. Sahibi: OPS. Durum: TASLAK, kurulum yok; her aşama ayrı Recep kararıyla açılır.
**KAYNAK/CETVEL:** `docs/standards/notification-standard.md`, `docs/standards/crm-standard.md`, `docs/olcum/kvkk-yurt-disi-aktarim.md`, `docs/olcum/crm-erp-alan-kararlari.md`, `docs/plans/urun-asistani-kapsam-guvenlik-notu-2026-11-15.md`. WhatsApp için ayrı cetvel yok; Aşama 1 başlarsa yazımı o işin kapsamındadır.
**Çıkış noktası:** dışarıdan gelen senaryo listesi (sipariş bildirimi, bayi self servisi, ürün asistanı, sepet hatırlatma, KVKK notu). Aşağıda doğrulananı, düzeltileni ve sırası var.
**Ölçüm tazeliği:** web araması 30 Kasım 2026 (Meta belgeleri arama özetinden, tam sayfa okunmadı); depo `origin/master` ee788e2c6.

## 1. Bugünkü durum

| Konu | Durum |
|---|---|
| Şirket ve WhatsApp numarası | Yok (2026-10-05 kaydı); numara olmadan resmî hesap açılamaz |
| Koddaki kanal | `supabase/functions/notification-service` Twilio üzerinden WhatsApp/SMS gövdesi taşıyor; kanal canlı mı ölçülmedi |
| Sitedeki bağlantı | `src/utils/whatsapp.ts` yalnız kullanıcıyı WhatsApp'a yönlendirir, bildirim göndermez |
| wacrm | Örnek kaynağı; yanına kurulmaz (crm-erp-alan-kararlari) |
| Ürün asistanı | Kapsam ve güvenlik notu var (URN-171), kurulum yok |
| Panel (ERP) | Design Venthub New'de çiziliyor; veritabanı ve gönderim katmanı yok |
| Barındırma | Veritabanı Frankfurt, site Amsterdam. Verinin Türkiye'ye taşınması hedef, henüz yapılmadı |

## 2. Dış öneride düzeltilen noktalar

1. **"Sunucu yerli, veri yurt dışına çıkmaz" doğru değil.** İşletmenin kendi sunucusuna kurulan sürüm (On-Premises API) 23 Ekim 2025'te kapandı; yalnız Meta'nın bulutu (Cloud API) var. Mesaj Meta'nın sunucularından geçer. Aracı firmanın veri tutmaması bunu değiştirmez.
2. **Türkiye, Meta'nın yerel saklama ülkeleri arasında bulunamadı** (ikincil listelerde Hindistan, AB, İngiltere, Brezilya ve başkaları var; Meta'nın kendi listesi okunmadı). Yerel saklama açılsa bile içerik işlenirken ülke dışında kısa süre durabilir.
3. **KVKK m.9 uygulanır:** telefon, ad ve içerik yurt dışına aktarılır. Sürekli aktarımın yolu standart sözleşme ve 5 iş günü içinde bildirimdir; Meta'nın bu metni imzalayıp imzalamadığı bilinmiyor. Avukat sorusudur.
4. **Müşterinin başlattığı sohbet artık sınırsız ücretsiz değil:** 1 Ekim 2026'dan beri numara başına ayda 1.000 serbest cevap ücretsiz, üstü ücretli (Meta fiyat sayfası). Pencere içindeki bilgilendirme şablonunun ücreti kaynaklarda çelişkili.
5. **Genel amaçlı yapay zekâ sohbeti yasak:** Meta koşulları (15 Ocak 2026) işletmenin kendi işine bağlı bota izin veriyor, her şeye cevap veren asistana vermiyor. Ürün asistanı yalnız kendi katalog ve işlerimizle sınırlı kalır.
6. **Cihaz seçimi ("debi hesaplayıp en uygun fanı öner")** URN-171 notundaki sınıra çarpar: sayı ve "uygun" yargısı modele bırakılmaz, hesap mühendisliktir. Yerine süzgeç ve teklif formuna yönlendirme olur.
7. **Fatura, ekstre ve bakiyeyi sohbete dosya olarak koymak** en hassas kişisel ve ticari veriyi Meta'dan geçirir. Yerine süreli, girişli panel bağlantısı gönderilir.
8. **Numaradan gelen mesaj kimlik kanıtı değildir.** Bakiye, iskontolu fiyat ve sipariş için cari kartındaki yetkili numara eşleşmesi ve panelde bir kez doğrulama gerekir; iskontolu fiyat gösterme ayrı karardır.

## 3. Önerilen sıra

| Aşama | Ne | Önkoşul | Veri | Değer / risk |
|---|---|---|---|---|
| 0 | Panelden "WhatsApp'ta paylaş": belge bağlantılı hazır metin, kullanıcı kendi telefonundan gönderir | Yok (TSR-81 ile aynı yüzey) | API yok; gönderenin kendi WhatsApp'ı | Yüksek / düşük. Şirket ve API beklemeyen tek aşama |
| 1 | Tek yönlü bilgilendirme: teklif hazır, sipariş alındı, sevk edildi, teslim edildi, servis kaydı açıldı | Şirket, numara, Meta işletme doğrulaması, KVKK hükmü, panel veritabanı | ad, telefon, belge no, süreli bağlantı; tutar ve dosya yok | Yüksek / orta |
| 2 | Gelen kutusu: müşteri yazınca cari kartının görüşme akışına düşer, kişi panelden cevaplar | Aşama 1, crm-standard tek defter | mesaj içeriği | Yüksek / orta |
| 3 | Kimliği doğrulanmış bayi self servisi: stok (var/yok), sipariş durumu, servis durumu; tekrar sipariş yalnız taslak açar | Aşama 2, yetkili numara eşleşmesi, RLS kapsamlı uç | belge durumu | Orta / yüksek |
| 4 | Ürün asistanı (URN-171 kuralları), süzgeç ve teklif formuna yönlendirme | URN-171 onayı | serbest metin maskelenir | Orta / yüksek |
| 5 | Pazarlama: stok geldi, sepet hatırlatma, kampanya | Gerçek satış, izin kaydı, İYS | izinli kişi | Düşük (ölçülmüş talep ve satış yok) / yüksek |

Yapılmasını önermediklerimiz: iskontolu net fiyatı sohbette yazmak, ekstre ve e-Fatura dosyası göndermek, banka hareketinden insan onayı olmadan "ödemeniz alındı" demek (yanlış eşleşme), sohbet içinde kesin sipariş ve ödeme. Memnuniyet anketi ve montaj kılavuzu Aşama 1'e bağlantı olarak sonra eklenebilir.

## 4. Mimari ilkeler

- Panel olayı → kuyruk (outbox) → gönderici. Her ileti bir kez gider (idempotency), durum geri bildirimi (iletildi, okundu, hata) kayda yazılır: notification-standard.
- Gönderici arayüzü sağlayıcıdan bağımsız: WhatsApp, SMS ve e-posta aynı iletiyi taşır; WhatsApp ulaşmazsa SMS ya da e-posta.
- Doğrudan Meta Cloud API ilk tercih (aracı firma ek ücret ve ek veri işleyen demek); Twilio kodu bu karara göre kalır ya da sökülür.
- Webhook: imza doğrulaması (X-Hub-Signature-256), tekrar koruması; ham gövde kişisel veri içerir ve günlüğe yazılmaz.
- Çok kiracı: numara, şablon, izin ve mesaj tabloları kiracı kapsamlı; gelen mesaj numara kimliğinden kiracıya eşlenir, metinden değil.
- İzin kaydı ayrı: bilgilendirme ile pazarlama izni tek kutuda birleşmez; geri çekme tek adım.
- Şablonlar Türkçe ve İngilizce; sürümü ve onay durumu panelde görünür.
- Yapay zekâ olan akışta "kişiye bağlan" her zaman var ve ilk cümlede yapay zekâ olduğu söylenir.

## 5. Maliyet (ölçü, taahhüt değil)

Meta'nın Türkiye fiyatı için kaynaklar çelişiyor (30 Kasım 2026): pazarlama iletisi 0,011–0,0125 $, bilgilendirme 0,0061–0,0086 $. Ayda 1.000 bilgilendirme iletisi bu aralıkta 6–9 $'dır. Aracı firma ücreti ve kur hariç; kesin sayı Meta fiyat kartından okunmadan teklif ya da bütçeye girmez.

## 6. Ölçülmedi, karar öncesi cevaplanacak

1. Meta, Türkiye standart sözleşmesini imzalıyor mu; yerel saklama listesinde Türkiye var mı (Meta'nın kendi sayfası, avukat).
2. WhatsApp iletisi İYS kapsamında mı (Ticaret Bakanlığı / İYS resmî metni); tacir istisnası uygulanır mı.
3. Meta'nın güncel Türkiye fiyat kartı ve pencere içi şablon ücreti.
4. Twilio WhatsApp kanalı canlıda kullanılıyor mu.
5. Aynı numaranın hem telefondaki WhatsApp Business uygulamasında hem API'de kullanılması (coexistence) Türkiye'de açık mı.
6. Talep kanıtı: müşterilerin kaçı WhatsApp istiyor. İlk veri Aşama 0 kullanım sayısıdır.

## 7. Yeniden açma tetikleyicisi

Şirket ve numara açıldığında; veri Türkiye'ye taşındığında; panelin veritabanı kurulduğunda; Meta fiyat ya da saklama kuralı değiştiğinde.

## 8. Kaynaklar (30 Kasım 2026)

- [Meta: On-Premises API kapanışı](https://developers.facebook.com/docs/whatsapp/on-premises/sunset)
- [Meta: fiyatlandırma](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [Meta: yerel saklama](https://developers.facebook.com/documentation/business-messaging/whatsapp/local-storage/)
- [360dialog: mimari ve saklama ülkeleri](https://docs.360dialog.com/docs/waba-basics/architecture-and-security) (ikincil)
- [TechCrunch: genel amaçlı bot yasağı](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform)
- [KVKK: yurt dışına aktarım](https://www.kvkk.gov.tr/Icerik/2053/Yurtdisina-Aktarim)
- [Ticari ileti yönetmeliği](https://www.lexpera.com.tr/mevzuat/yonetmelikler/ticari-iletisim-ve-ticari-elektronik-iletiler-hakkinda-yonetmelik)
- [YCloud: 1 Nisan 2026 fiyatları](https://www.ycloud.com/blog/whatsapp-api-message-pricing-update-effective-april-1-2026), [Ominiflow: Türkiye](https://ominiflow.com/whatsapp-api-pricing/turkey) (ikincil, çelişkili)
