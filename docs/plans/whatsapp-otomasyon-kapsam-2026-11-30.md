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

## 2. İki barındırma senaryosu

Karar ekseni barındırmadır. Hedef A'dır; B, bugünkü durumla erken başlamanın sınırını gösterir.

| Konu | A · Veri Türkiye'deki sunucuda (hedef) | B · Veri yurt dışında (bugünkü hâl) |
|---|---|---|
| Cari, belge, ekstre, stok, mesaj geçmişi | Türkiye'de durur | Frankfurt'ta durur; ayrıca m.9 aktarımıdır |
| WhatsApp iletisinin yolu | Meta bulutundan geçer (değişmez) | Meta bulutundan geçer |
| Meta'ya giden veri | Telefon, ad, kısa metin, süreli bağlantı | Aynısı |
| Belge, tutar, ekstre | Müşteri bağlantıya girince bizim sunucudan açılır | Aynı yol kullanılabilir, ama belge yurt dışı sunucudan açılır |
| KVKK yükü | Yalnız Meta'ya giden dar veri için hukuki dayanak ve aydınlatma | Meta + barındırma + veritabanı + kayıtlar; her işleyen için ayrı |
| Gelen mesajın saklanması | Webhook Türkiye'deki sunucuya iner, geçmiş orada tutulur | Geçmiş yurt dışında tutulur |
| Yapay zekâ asistanı | Model Türkiye'de çalışırsa serbest metin Meta dışında yurt dışına çıkmaz; yurt dışı model API'si kullanılırsa ayrı aktarımdır | Her durumda yurt dışına çıkar |
| Başlanabilecek aşamalar | 0-5'in tamamı, sırayla | 0; diğerleri için önerimiz yok |

**Yerel sunucu neyi çözer:** asıl ticari veri, belge ve mesaj geçmişi Türkiye'de kalır; self servis ve asistan makul hâle gelir. **Neyi çözmez:** WhatsApp'ın taşıma yolu Meta'dır. İşletmenin kendi sunucusuna kurulan sürüm (On-Premises API) 23 Ekim 2025'te kapandı; aracı firmanın veri tutmaması da bunu değiştirmez. Bu yüzden iki senaryoda da kural aynıdır: **mesaj haber verir, belge bağlantıda durur.**

## 3. Dış öneriler: ne alınır, nasıl

| Öneri | Hüküm | Nasıl |
|---|---|---|
| Sipariş, ödeme, sevkiyat bildirimi | Alınır (A) | Metin kısa; e-Fatura ve irsaliye süreli bağlantıyla. Ödeme bildirimi ancak kişi eşleştirmeyi onaylayınca gider |
| Teslim sonrası montaj kılavuzu, anket | Alınır (A), sonra | Kılavuz bağlantısı; anket için ayrı izin sorusu ölçülmedi |
| Bayi stok sorgusu | Alınır (A) | Kimliği doğrulanmış cari; "var / az / yok" ve adet kararı ayrıca Recep'in |
| Bayiye özel net fiyat | Bağlantıyla | Fiyat sohbete yazılmaz, girişli sayfada görünür |
| Bakiye ve ekstre | Bağlantıyla | Sohbete dosya ya da tutar konmaz |
| Tekrar sipariş | Alınır (A) | Yalnız taslak açar, onay panelde ya da girişli sayfada |
| Kapasite hesaplayıp cihaz önerme | Alınmaz | Hesap mühendisliktir (URN-171); süzgeç ve teklif formuna yönlendirme |
| Arıza ve garanti kaydı | Alınır (A) | Seri no ile kayıt açılır, servis numarası döner; self servisin en değerli adayı |
| Terk edilmiş sepet, stok alarmı | Sonra | "Gelince haber ver" kişinin kendi isteğidir, kampanyadan önce gelir; sepet hatırlatma pazarlama izni ister |
| Yerli sunucuda çalışan model | Araştırılır | Türkiye'de model barındırma ölçümü `docs/olcum/yapay-zeka-kullanimi.md` |

Ek sınırlar: numaradan gelen mesaj kimlik kanıtı değildir (yetkili numara eşleşmesi ve panelde bir kez doğrulama). Genel amaçlı yapay zekâ sohbeti Meta koşullarında yasak (15 Ocak 2026); işimizle sınırlı bot serbest. 1 Ekim 2026'dan beri numara başına ayda 1.000 serbest cevap ücretsiz, üstü ücretli. Türkiye, Meta'nın yerel saklama ülkeleri arasında bulunamadı (Meta'nın kendi listesi okunmadı).

## 3a. Ön hazırlık ve aşama sırası

Önce ön koşullar (bu sırayla):

1. Şirket ve işletme numarası.
2. Veritabanı, site ve dosyalar Türkiye'deki sunucuda (senaryo A).
3. Panelin veritabanı, gönderim kuyruğu ve cari kartında yetkili numara.
4. Avukat hükmü: Meta'ya giden dar veri için dayanak, aydınlatma metni, İYS.
5. Meta işletme doğrulaması, numara kaydı, şablon onayları.

| Aşama | Ne | Başlama şartı | Değer / risk |
|---|---|---|---|
| 0 | Panelden "WhatsApp'ta paylaş": bağlantılı hazır metin, kullanıcı kendi telefonundan gönderir (TSR-81) | Yok; iki senaryoda da | Yüksek / düşük |
| 1 | Tek yönlü bilgilendirme: teklif hazır, sipariş alındı, sevk edildi, teslim edildi, servis kaydı açıldı | Ön koşul 1-5 | Yüksek / orta |
| 2 | Gelen kutusu: mesaj cari kartının görüşme akışına düşer, kişi panelden cevaplar | Aşama 1 oturdu | Yüksek / orta |
| 3 | Servis ve garanti kaydı, sipariş ve sevkiyat durumu sorgusu | Aşama 2, doğrulanmış numara | Yüksek / orta |
| 4 | Bayi self servisi: stok, ekstre ve fiyat bağlantısı, taslak tekrar sipariş | Aşama 3, kiracı kapsamlı uç ve güvenlik denetimi | Orta / yüksek |
| 5 | Stok gelince haber ver; ürün asistanı (URN-171) | Aşama 4, asistan için URN-171 onayı | Orta / yüksek |
| 6 | Pazarlama: sepet hatırlatma, kampanya | Gerçek satış, ayrı izin, İYS | Düşük / yüksek |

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
