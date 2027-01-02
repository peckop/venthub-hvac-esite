# Hukuki Uyum Cetveli

> **Sürüm:** v1.0 · **Yürürlük:** 2026-08-16 · **Sahip:** MEVZUAT (görev devri 24 Aralık 2026, HRT-162; önceki: LEGAL-OPS şeridi; fatura bölümü MUHASEBE denetiminde, KVKK veri işleme envanteri OPS'ta)
> **Kapsam:** yasal metinler (`src/views/legal/**`), hukuki konfigürasyon (`src/config/legal.ts`),
> fatura hattı, KVKK veri sahibi talepleri.
> **Bekçi:** `src/__tests__/conformance/legal-promise-backing.test.ts` (INV-LEGAL-3)
> **Kardeş cetveller:** INV-LEGAL-1 (onay kapısı) · INV-LEGAL-2 (analitik rızası)

---

## 0) Bu cetvel niçin var

VentHub'ın yasal metinleri, kullanıcıya **taahhüt** verir: "fatura düzenlenir",
"başvurunuz 30 gün içinde sonuçlandırılır", "bedel 14 gün içinde iade edilir".
Bu cümleler pazarlama metni değil, **sözleşme hükmüdür** — ve her biri, arkasında
gerçekten çalışan bir mekanizma olduğunu varsayar.

2026-08-16 operasyon denetimi, bu varsayımın üç yerde tutmadığını ölçtü:

| Metindeki taahhüt | Gerçek |
|---|---|
| "Fatura … düzenlenir" (Mesafeli Satış Sözl. §5) | Hiçbir fatura belgesi üretilmiyor; kodda tek bir entegratör izi yok |
| "Talepleriniz … 30 gün içinde sonuçlandırılır" (KVKK §…) | Başvuru e-postası yer tutucu; talebi alan/kaydeden/süreyi işleten mekanizma yok |
| "iadeniz tamamlandı" (iade e-postası) | Gerçek para iadesi yapılmıyordu — mock çağrılıyordu (T053-VH) |

Üçünün ortak sınıfı şudur: **metin doğru yazılmış, mekanizma hiç yazılmamış.** Hiçbir
test, hiçbir lint, hiçbir derleme bunu göremez — çünkü ortada bozuk kod yoktur, *olmayan*
kod vardır. Bu cetvelin tek işi o boşluğu görünür kılmak ve kapıya bağlamak.

### Çekirdek kural

> **Yasal bir metinde verilen her taahhüdün, kodda veya konfigürasyonda adı konmuş bir
> karşılığı olmalıdır.** Karşılığı yoksa ya taahhüt metinden çıkar, ya mekanizma yazılır.
> Üçüncü bir seçenek — "şimdilik öyle yazalım" — yoktur; bu, tüketiciye yanlış beyandır.

Karşılık üç biçimden biri olabilir ve **hangisi olduğu §1 tablosunda yazılı olmalıdır**:

1. **Kod** — taahhüdü yerine getiren bir fonksiyon/uç/tetikleyici.
2. **Konfigürasyon** — `legal.ts` içindeki doldurulmuş bir alan (yer tutucu değil).
3. **Yazılı manuel prosedür** — insanın işlettiği, bu cetvelde adım adım tarif edilmiş,
   sorumlusu ve süresi belli bir akış. **Sözlü/örtük prosedür karşılık sayılmaz.**

Üçüncü biçim meşrudur ve küçümsenmemelidir: düşük hacimde manuel fatura kesmek hukuken
tamamen geçerlidir. Meşru olmayan, prosedürün **yazılı olmamasıdır** — çünkü yazılı
olmayan prosedür, devredilemez, denetlenemez ve unutulduğunda hiçbir iz bırakmaz.

---

## 1) Taahhüt ↔ mekanizma sicili

Bu tablo cetvelin kalbidir. **Yasal metne yeni bir taahhüt eklenirse buraya satır eklenir.**
INV-LEGAL-3 tabloyu değil, tablonun işaret ettiği konfigürasyon alanlarını denetler; satırın
kendisini eklemek insanın işidir ve PR incelemesinde aranır.

| # | Taahhüt | Metin | Karşılık | Biçim | Durum |
|---|---|---|---|---|---|
| 1 | Zorunlu yasal onaylar alınmadan ödeme başlamaz | Mesafeli Satış Sözl. §4 | `validateLegalConsents` + INV-LEGAL-1 | Kod | ✅ |
| 2 | Analitik/pazarlama çerezleri yalnız açık rızayla | Çerez Politikası | Rıza kapısı + INV-LEGAL-2 | Kod | ✅ |
| 3 | Fatura, beyan edilen bilgilere göre düzenlenir | Mesafeli Satış Sözl. §5 | §2 köprü prosedürü + `order_invoices` defteri (T132-VH, **hedef: bu PR ile geliyor**) + INV-INVOICE-1 | Manuel kesim + kod defter | 🟡 köprü — kesim elle, **kayıt mekanik** |
| 4 | KVKK talepleri 30 gün içinde ücretsiz sonuçlandırılır | KVKK Aydınlatma | §3 prosedürü + `/admin/data-requests` defteri (T063) + veri sahibi kanalı (§3.6) | Kod + Manuel | 🟡 kanal adresi Recep'te |
| 5 | Cayma hâlinde bedel 14 gün içinde iade edilir | Mesafeli Satış Sözl. §7 | `iyzico-refund` (T053-VH) | Kod | 🔴 EDGE-REFUND şeridinde |
| 6 | Teslimat süresi / kargo firması / iade adresi | Sözl. §6, §7 | `legal.ts` alanları | Konfigürasyon | 🔴 yer tutucu |
| 7 | Kişisel veri saklama süreleri | KVKK §…, Gizlilik | `legal.ts` retention* | Konfigürasyon | ✅ |
| 8 | Bireysel faturada alıcı kimliği (TCKN) | — (mevzuat gereği) | `invoiceIdentity.ts` + `invoiceIdentityThreshold` | Kod + Konfig. | ✅ |
| 9 | Analitik/pazarlama etiketi rıza olmadan yüklenmez | Çerez Politikası | `ConsentGatedAnalytics` + `trackEvent` kapısı | Kod | ✅ |
| 10 | Veri sahibi talebi 30 gün içinde sonuçlandırılır | KVKK Aydınlatma | `data_subject_requests` + admin defteri + süre sayacı (INV-KVKK-1) | Kod | ✅ mekanizma · 🟡 adres |
| 11 | Silme talebinde saklama yükümlülüğü olan veri korunur | KVKK m.7 / VUK | `anonymize_user_personal_data()` | Kod | ✅ prod'da canlı (08-17 ölçüldü) |
| 12 | Veri sahibi kendi talebini açabilir ve durumunu izleyebilir | KVKK m.11 / Aydınlatma | `/account/data-requests` + `p_dsr_owner_insert` / `p_dsr_owner_select` (§3.6) | Kod | ✅ prod'da canlı; davranışı ölçüldü (08-19, §3.6 kapanış kanıtı) |

**8 numaralı satırın gerekçesi (karar kaydı).** TCKN başta koşulsuz zorunlu tutuldu; mevzuat
araştırması (2026-08-16) bunun kanunun istediğinden sıkı olduğunu gösterdi. GİB, nihai
tüketici numarasını vermediğinde `11111111111` dolgusunu kabul eder. **Çözüm "kullanıcıya
`11111111111` yazdırmak" DEĞİL**, alanı boş bırakılabilir kılmaktır: dolgu değeri belge
üretiminin işidir, kullanıcı girdisinin değil. Doldurulursa sağlama çalışmaya devam eder.
Ayrıntı ve kademeler → §4.1.

**Durum sözlüğü:** ✅ karşılık var ve çalışıyor · 🟡 karşılık var ama manuel/geçici, bitiş
kriteri tanımlı · 🔴 karşılık YOK — bu satır kırmızıyken **satış açılamaz**.

---

## 2) Fatura hattı

### 2.1 Hukuki zemin

Fatura düzenleme yükümlülüğü **sözleşmeden değil kanundan** doğar (VUK m.229 vd.).
Sözleşme metnini değiştirmek yükümlülüğü ortadan kaldırmaz. Dolayısıyla:

> **Fatura kesilemeyen bir kurulumda B2C satış açılmaz.** Bu, metin düzeltmesiyle
> aşılabilecek bir eksik değildir.

Sözleşmedeki mevcut ifade ("elektronik ortamda … **iletilebilir**") elektronik iletimi
*izin* olarak kurar, taahhüt olarak değil — yani e-arşiv otomasyonu sözleşmeden doğan bir
borç değildir. Yanlış olan kısım, aynı cümlenin ilk yarısıdır: **"Fatura … düzenlenir."**
Bugün düzenlenmiyor.

### 2.2 Ön koşul zinciri (kod işi DEĞİL, sırayla ilerler)

Aşağıdaki zincir tamamlanmadan hiçbir kod işi anlam taşımaz. Her halka bir öncekine bağlıdır:

1. **Mükellefiyet** — şirket kuruluşu / vergi mükellefiyeti tesisi.
2. **Muhasebeci** — beyanname yükümlülüğü için zaten zorunlu; e-arşiv başvurusunu da o yürütür.
3. **e-Arşiv aktivasyonu** — GİB nezdinde, entegratör + muhasebeci eliyle.
4. **Özel entegratör hesabı** — API'si olan bir sağlayıcı (Paraşüt / BizimHesap / eLogo vb.).
   GİB portalı manuel çalışır, API sunmaz; doğrudan entegratörlük ise ayrı ve ağır bir eşiktir.

**3. adım tamamlandığı gün satış hukuken mümkündür** — otomasyon şart değildir. Köprü tam
olarak bu pencereyi tarif eder.

### 2.3 Köprü prosedürü (otomasyon gelene kadar)

Amaç: düşük hacimde, entegratör panelinden **elle** fatura keserek yasal yükümlülüğü
karşılamak ve bu sırada satışı bloke etmemek.

**Tetik:** `venthub_orders.payment_status = 'paid'` olan her yeni sipariş.

**Adımlar:**

1. **Tespit (günde en az bir kez, iş günü).** Ödemesi tamamlanmış ama defterde satırı
   olmayan siparişler `view_admin_uninvoiced_orders` görünümünden okunur
   (**hedef: T132-VH ile geliyor**). Süzme DB tarafındadır ve bu bilinçlidir: "faturalandı
   mı" sorusu istemcide hesaplanırsa sayfalama ile birlikte yanlış cevap verir — o sayfada
   görünmeyen bir fatura satırı yüzünden faturalı sipariş "faturasız" listelenir.
2. **Fatura kimliği kontrolü.** Siparişin `invoice_type` ve `invoice_info` alanları
   dolu ve geçerli mi? Değilse → adım 6.
3. **Kesim.** Entegratör panelinde e-arşiv faturası düzenlenir. Kalemler, birim fiyatlar
   ve toplam **siparişin snapshot alanlarından** okunur — vitrindeki güncel fiyattan değil
   (fiyat değişmiş olabilir; fatura sipariş anındaki bedeli gösterir).
4. **İletim.** Fatura PDF'i müşterinin sipariş e-postasına gönderilir.
5. **Kayıt.** Fatura, `order_invoices` defterine **bir satır** olarak yazılır
   (**hedef: T132-VH ile geliyor**): `invoice_no`, `invoice_date`, `invoice_type` anlık
   görüntüsü ve kesen kullanıcı. **"Faturalandı" bir bayrak değildir** — işaret, defterde
   satırın VARLIĞIDIR; `venthub_orders` üzerine `is_invoiced` benzeri bir kolon eklenmez.

   > **Karar kaydı (2026-08-20, Recep).** Bu maddenin önceki hâli köprü döneminde kaydı
   > `payment_debug` JSON'una yazmayı söylüyordu. O kolonu **ödeme ve iade yolları da**
   > yazar; aynı sınıf bir gün önce T114-VH'de ölçüldü — koruması olmayan bir değer
   > sessizce ezildi. Yasal delil, paylaşılan bir yazıcının kolonunda yaşamaz. Ayrıca
   > JSON'da fatura numarası tekilliği zorlanamaz ve "hangi ödenmiş sipariş faturalanmadı"
   > sorusu indekssiz tarama olur.

   Defterin üç kilidi ve her birinin **nerede durduğu**:

   | Kilit | Nerede | Niçin orada |
   |---|---|---|
   | Fatura numarası tekil | `lower(btrim(invoice_no))` üzerinde UNIQUE indeks | Aynı numaranın iki siparişe yazılması vergi hukukunda ciddi kusurdur; tekillik ham kolonda kurulursa boşluk veya büyük-küçük harf farkıyla delinir |
   | Ödenmemiş siparişe fatura kesilemez | **Tetik** — politikanın `WITH CHECK`'i değil | Politika yalnız kendi yolunu bağlar; tetik **tüm** yolları bağlar: admin ekranı, servis, ileride otomatik kesim ve elle SQL dahil. Defteri hiçbir yol atlayamamalı |
   | Yasal kayıt değiştirilemez | RLS — UPDATE/DELETE politikası **yok** | Düzeltme yolu iptal + yeni satırdır. İptal v1 kapsamı dışındadır ve adıyla dışarıdadır: geldiğinde `cancelled_at` + `cancel_reason` eklenir |

   Bekçi: **INV-INVOICE-1** (`src/__tests__/conformance/invoice-ledger-contract.test.ts`)
   bu üç kilidin ve bu maddenin geri kaymasını engeller.
6. **Eksik kimlik hâli.** Fatura bilgisi eksik/geçersizse müşteriye e-posta ile sorulur;
   yanıt gelene kadar sipariş **kargolanmaz**. (Bu hâlin hiç oluşmaması için §4'teki
   doğrulama zorunludur — köprünün en kırılgan yeri burasıdır.)

**Süre taahhüdü.** Sözleşme metninde faturanın hangi süre içinde iletileceği yazılıdır ve
bu süre `legal.ts → invoiceDeliveryTime` alanından gelir. Köprü döneminde bu süre, manuel
kesimin gerçekçi ritmine göre belirlenir; **metne yazılan süre, prosedürün taşıyabileceğinden
kısa olamaz.**

**İade/iptal.** İade edilen siparişte iade faturası veya iptal işlemi aynı panelden yapılır;
iade e-postası müşteriye gitmeden ÖNCE yapılır (aksi hâlde müşteri elinde geçerli bir
faturayla, iadesi işlenmemiş bir kayıt kalır).

**Bitiş kriteri (köprü ne zaman kapanır).** Aşağıdakilerin üçü birden sağlandığında:
(a) `order_invoices` defteri canlı **ve** `payment_status='paid'` dalından tetiklenen
**otomatik kesim** çalışıyor — defterin tek başına var olması köprüyü kapatmaz, T132 sonrası
kesim hâlâ elle yapılır,
(b) başarısız kesimler için yeniden deneme kuyruğu var ve gözlemlenebilir,
(c) fatura bağlantısı müşteri e-postasında ve hesap sayfasında görünüyor.
Üçü sağlanana kadar §1 tablosundaki 3 numaralı satır 🟡 kalır.

### 2.4 Sözleşme ifadesi kuralı

Sözleşmedeki fatura cümlesi, **o an yürürlükte olan mekanizmayı** anlatmalıdır:

- Köprü döneminde: faturanın düzenlendiğini ve **hangi kanalla, hangi süre içinde**
  iletileceğini söyler. "Anında", "otomatik", "sipariş onayıyla birlikte" gibi
  ifadeler kullanılamaz.
- Otomasyon açıldığında: cümle güncellenir ve §1 tablosundaki biçim `Manuel` → `Kod` olur.

---

## 3) KVKK — veri sahibi talepleri

### 3.1 Mevzuatın gerçekten istediği

KVKK m.11 ve *Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ* şunları ister:

- **İşleyen bir başvuru kanalı** (kayıtlı e-posta, KEP veya ıslak imzalı yazılı başvuru),
- **kimlik tevsiki**,
- **en geç 30 gün** içinde, kural olarak **ücretsiz** yanıt.

**İstemediği:** self-servis "hesabımı sil" düğmesi. Böyle bir düğme iyi bir ürün
davranışıdır ve güven verir, ancak **hukuki zorunluluk değildir** ve yokluğu satışı
engellemez. Bu ayrım önemlidir: aksi hâlde canlıya çıkış, gereksiz yere bir ürün
özelliğinin arkasında bekletilir.

> **Canlıya çıkış engeli:** çalışan kanal + yazılı prosedür.
> **Ürün işi (engel değil):** self-servis silme/anonimleştirme akışı.

### 3.2 Silme talebi ≠ kaydın silinmesi

Bir müşterinin "verilerimi silin" talebi, **sipariş ve fatura kayıtlarını kapsamaz.**
Bu kayıtlar VUK/TTK gereği saklanmak zorundadır ve sitenin kendi metni de bunu
`retentionOrders` süresi boyunca saklayacağını beyan eder. KVKK m.7, saklama yükümlülüğü
bulunan verinin silinmeyeceğini kabul eder.

Doğru davranış:

| Veri | Talep üzerine yapılacak |
|---|---|
| Hesap/profil, adres defteri, pazarlama izinleri, sepet | **Silinir** |
| Sipariş ve fatura kayıtları | **Anonimleştirilir** — kayıt kalır, kişiyle bağı koparılır |
| Destek yazışmaları | Saklama süresi dolduysa silinir, dolmadıysa anonimleştirilir |

Bu yüzden ileride yazılacak "hesabımı sil" akışı, teknik olarak **silme değil
anonimleştirme** akışıdır. Bunu bilmeden yazılmış bir silme düğmesi, ilk kullanımında
mevzuata aykırı bir kayıt imhası üretir.

### 3.3 Başvuru prosedürü

1. **Alım.** Talep, `legal.ts → applicationEmail` adresine veya KEP'e ulaşır. Bu adres
   **gerçekten izlenen** bir kutu olmalıdır; kimsenin bakmadığı bir adres, kanalın hiç
   olmamasından farksızdır.
2. **Kimlik tevsiki.** Başvuru, sistemde kayıtlı e-posta adresinden geldiyse bu yeterlidir;
   gelmediyse kimlik tevsik edici belge istenir. **Doğrulanmamış talebe veri verilmez** —
   yanlış kişiye veri açmak, talebi hiç yanıtlamamaktan daha ağır bir ihlaldir.
3. **Kayıt.** Talep; tarih, talep sahibi, talep türü (öğrenme / düzeltme / silme /
   aktarım / itiraz) ve 30 günlük son tarihle birlikte kaydedilir. Köprü döneminde bu
   kayıt elle tutulur; kalıcı çözümde `data_subject_requests` tablosu.
4. **Yerine getirme.** §3.2 tablosuna göre uygulanır.
5. **Yanıt.** 30 gün dolmadan yazılı yanıt verilir. Reddedilen talepte gerekçe yazılır ve
   Kurul'a şikâyet hakkı hatırlatılır.

**Süre sayacı en geç 30 gündür ve uzatılamaz.** Talep karmaşıksa bile süre işler; bu
yüzden alım kutusunun izlenmesi prosedürün en kritik adımıdır.

### 3.4 Mekanizma — talep defteri ve anonimleştirme

Prosedürün elle işletilmesi meşrudur (§0), ama **süre ve sonuç ispat yükü altındadır**:
"30 gün içinde yanıtladık" demek yetmez, gösterilebilmelidir. Bu yüzden defter koda alındı.

**`data_subject_requests`** — her talep; başvuran adresi, talep türü, alınma anı, **otomatik
30 günlük son tarih**, kimlik tevsik anı, sonuç ve *saklanan veri notu*. Kullanıcı silinirse
talep kaydı `user_id` boşalarak KALIR: sürenin ve sonucun ispatı bizim yükümüzdür.

**`anonymize_user_personal_data(user_id, request_id, dry_run)`** — üç ayrı davranış:

| Veri | Davranış | Gerekçe |
|---|---|---|
| Adres defteri, fatura profilleri, sepet, projeler, sihirbaz kayıtları | **Silinir** | Saklama yükümlülüğü yok |
| Profil (ad, telefon), iletişim mesajları | **Anonimleştirilir** | Kayıt kalır, kişiyle bağı kopar |
| Sipariş/fatura — saklama süresi **dolmamış** | **ELLENMEZ** | VUK/TTK yükümlülüğü; KVKK m.7 istisnası |
| Sipariş/fatura — saklama süresi **dolmuş** | Kişisel alanlar anonimleştirilir; **tutar, tarih ve kalemler korunur** | Muhasebe gerçeği silinmez |
| Teklif kabul kanıtı (`teklif_kabul_kaniti`, STS-61 taslağı) | **KARAR BEKLİYOR** — süre ve silme/anonimleştirme zamanı cetvelde YOK | Kanıt değişmezdir; tek çıkış yolu `teklif_kabul_kaniti_maskele` (ad, unvan, IP, gönderilen adres, serbest metin maskelenir; tutar, özetler, damga korunur). Saklama süresi ve hesap silme akışının bu fonksiyonu ne zaman çağıracağı hukuk/MEVZUAT kararıdır; süre uydurulmadı, silme yazılmadı |

İki tasarım kararı ayrıca yazılıdır:

1. **Varsayılan kuru çalışmadır** (`dry_run = true`). Geri alınamaz bir işlemin yanlışlıkla
   tetiklenmesi, tetiklenmemesinden pahalıdır; çağıran niyetini açıkça belirtmelidir. Kuru
   çalışma gerçek çalışmayla **birebir aynı raporu** üretir — yoksa önizleme işe yaramaz.
2. **Kısmi ret bildirilir.** Saklanan kayıt varsa `retained_data_note` doldurulur ve veri
   sahibine gerekçesiyle yazılır. KVKK'da kısmi ret meşrudur; **sessiz kısmi ret değildir.**

> ⚠️ **Saklama süresi içindeki siparişin kişisel alanları anonimleştirilmez.** Bu, "silme
> talebini yerine getirmedik" demek değildir — kanunun saklamayı emrettiği veriyi silmek
> KVKK'ya uygunluk değil, başka bir ihlaldir. Sınırın tam yeri (faturanın hangi alanı
> belge, hangisi operasyonel veri) **muhasebeci/hukukçu şeridine** aittir; kod bu yüzden
> muhafazakâr davranır ve süre dolmadan sipariş kaydına dokunmaz.

### 3.5 Defterin yüzü — `/admin/data-requests` (T063, 2026-08-17)

Defter tablosu vardı ama **onu besleyen/gösteren arayüz yoktu**: talep kaydı elle SQL
gerektiriyordu ve süre hiçbir yerde görünmüyordu, yani §3.4'ün "süre ve sonuç ispat
yükü altındadır" şartı pratikte karşılanamıyordu. Kurulan ekranın bağlayıcı kuralları
(bekçi: `kvkk-request-ledger.test.ts` · INV-KVKK-1):

1. **Kanal e-postadır, form değil.** Talep `applicationEmail`/KEP'e ulaşır; admin onu
   deftere işler. §3.1'in ayrımı korunur: self-servis "hesabımı sil" düğmesi hukuki
   zorunluluk DEĞİL, ürün işidir — bu ekran onun yerine geçmez, onu **gerektirmez** de.
   ⚠️ Kanalın çalışması `legal.ts → applicationEmail` değerinin **gerçek ve izlenen** bir
   adres olmasına bağlıdır; değer yer tutucu kaldığı sürece 4/10 numaralı satırlar 🟡 kalır.
2. **Süre otoritesi DB'dir.** 30 günlük son tarihi `due_at` DB default'u koyar; UI ve
   servis bunu **yeniden hesaplamaz** (INV-KVKK-1 R2). Gerekçe: istemci saati ile sunucu
   saati ayrışırsa "30 gün içinde yanıtladık" ispatı çürür.
3. **Gecikme görünür olmak zorundadır.** Liste `due_at` artan sıralıdır; gecikmiş talep
   hata rengi + uyarı ikonuyla ayrışır. Süre terminal statüde (`completed`/`rejected`)
   DURUR — sonuçlanmış talep sonsuza dek "gecikmiş" görünmez.
4. **UI izni ⊆ DB izni.** RLS kapısı `is_admin_user()` yalnız `admin`/`super_admin` kabul
   eder; bu yüzden rota rbac'ta o iki role daraltıldı. Aksi hâlde moderator/viewer sayfayı
   açar, RLS satır vermez ve ekran "kayıt yok" der — *yetkisi yok* yerine *veri yok*
   yanılgısı (T062'de warehouse'ta yaşanan sessiz-boş sınıfı).
5. **Sonuçlandırma sessiz olamaz.** `completed`/`rejected` statüsüne geçiş `outcome`
   olmadan REDDEDİLİR (servis katmanında `throw`); saklanan veri varsa
   `retained_data_note` doldurulur (§3.4/2'nin UI karşılığı).
6. **Denetim izinde veri minimizasyonu.** `admin_audit_log` payload'ına başvuranın
   e-postası YAZILMAZ; talep türü, kimlik-tevsik durumu ve son tarih yeterlidir. Kişisel
   veriyi ikinci bir tabloya kopyalamak, KVKK talebini yönetirken KVKK ilkesini çiğnemek olurdu.
7. **Sözlük DB'den gelir.** `request_type`/`status` değerleri migration'daki CHECK
   kısıtının birebir kopyasıdır ve bekçi ikisini karşılaştırır: kodda fazladan değer
   seçilirse prod INSERT'i 400 döner, eksik değer varsa admin gerçek durumu göremez.

> **DÜZELTME (2026-08-19).** Bu bölüm önce *"kapsam dışı (bilinçli): müşteri-tarafı web
> başvuru formu"* diyor ve gerekçeyi iki katmanlı kuruyordu — (a) §3.1'e göre hukuki
> zorunluluk değil, (b) müşteri INSERT'i migration gerektirir, migration Recep kapısıdır.
> **(b) bir kapsam gerekçesi değildi:** işin *kimin onayıyla* gireceğini söylüyordu, *girip
> girmeyeceğini* değil. Bir onay kapısı, kapsam kararı gibi okunmuştu. (a) hâlâ geçerlidir —
> kanal hukuken zorunlu değildir; yine de kuruldu (T063 PR-2, #637) ve bağlayıcı kuralları
> **§3.6**'dadır. **Anonim (hesapsız) başvuru kapsam dışı kalmaya devam eder:** kimlik
> tevsiki §3.6'daki JWT eşitliğine dayanır, oturumu olmayanda böyle bir bağ yoktur; ayrı
> bir e-posta doğrulama akışı ister.

### 3.6 Veri sahibinin kendi kanalı — `/account/data-requests` (T063 PR-2, 2026-08-19)

§3.5 defterin **admin yüzüdür**; bu bölüm **veri sahibinin yüzüdür**. Giriş yapmış kullanıcı
kendi talebini açar ve 30 günlük sayacın nerede olduğunu görür. Kanal §3.1 anlamında hukuki
zorunluluk değildir; şeffaflık ve ispat kolaylığı için kurulmuştur — ve kurulduğu anda
§3.4'ün ispat yükü artık **iki taraftan** görünür hâle gelir.

Mekanizma: `p_dsr_owner_insert` + `p_dsr_owner_select`
(`supabase/migrations/20260817143000_dsr_customer_channel.sql`). Bekçi: INV-KVKK-1
**R6** (politikanın `with check` bloğunda yedi süreç alanının pinli olması + kimlik bağı
+ müşteriye UPDATE politikası yasağı; 10 sabotajla kanıtlı) · **R7** (kimlik tevsiki) ·
**R8** (müşteri yüzeyi defteri değiştirmez).

**Kapsam dışı:** anonim (hesapsız) başvuru — ayrıca e-posta doğrulama akışı ister; bugün
o kişi zorunlu kanalı (e-posta/KEP) kullanır ve admin deftere işler.

**1. İki ayrı kapı vardır ve ikisi de gereklidir.**

| Kapı | Ne yapar | Nerede |
|---|---|---|
| **Satır kapısı** | Kullanıcı yalnız KENDİ satırını görür/yazar | `using (user_id = auth.uid())` · `with check` içindeki kimlik koşulları |
| **Değer kapısı** | Süreç alanları istemci tarafından BELİRLENEMEZ | Aynı politikanın `with check` bloğu |

Değer kapısı yedi alanı DB default'una pinler: `status` · `due_at` · `outcome` ·
`completed_at` · `identity_verified_at` · `handled_by` · `retained_data_note`. Bu liste
keyfi değildir: **sürenin ve sonucun otoritesi DB'dir** (§3.5/2). Pin olmasaydı kullanıcı
kendi talebini `completed` olarak veya uzak bir `due_at` ile açıp 30 günlük yasal süreyi
kaydırabilirdi — yani cetvelin 4 ve 10 numaralı taahhütlerini kendi eliyle çürütebilirdi.

**2. Kimlik tevsiki DB'de zorlanır.** `applicant_email` JWT'deki e-postaya **eşit** olmak
zorundadır. Tebliğ m.5'in "sistemde kayıtlı e-posta" şartının teknik karşılığı budur;
kullanıcı başkasının adına talep açamaz. Buna karşılık `identity_verified_at` damgasını
kullanıcı **yazamaz**: oturum teknik bir doğrulamadır, kimlik tevsiki ise hukuki bir
değerlendirmedir ve admin'e aittir.

**3. UPDATE politikası bilinçli olarak YOKTUR.** Talep açıldıktan sonra veri sahibi onu
değiştiremez — ispat izi korunur. Geri çekmek isterse kanaldan bildirir, admin `rejected` +
`outcome` ile kapatır (§3.5/5). RLS'te politika yoksa işlem reddedilir; bu, "unutulmuş
kural" değil **yazılı bir karardır.**

**4. ⚠️ ÇÜRÜTÜLMÜŞ PREMİS — kolon-GRANT bir kapı DEĞİLDİR.** Bu kanalın ilk yazımı değer
kısıtını `grant insert (applicant_email, request_type, user_id)` ile kurmaya çalışıyordu.
Prod'da ölçüldü (2026-08-18): `authenticated` rolünün bu tabloda **zaten tablo düzeyinde**
INSERT/UPDATE/DELETE yetkisi var (Supabase'in varsayılan `grant all` davranışı) ve
PostgreSQL'de **kolon ayrıcalığı tablo ayrıcalığını daraltmaz, üzerine eklenir.** Yani
kolon grant'ı kâğıt üzerinde bir kapıydı, prod'da hiçbir şey kapatmıyordu.

Tablo grant'ını `revoke` etmek de çözüm değildir: admin de aynı `authenticated` rolünde
çalışır, yetkisini ayrı bir DB rolünden değil `p_dsr_admin_all` politikasından alır. Revoke,
§3.5'te canlıya alınan admin defterini kırardı. **Doğru yer politikanın kendisidir** — kısıt
politika bazlı olduğu için yalnız veri sahibinin yolunu bağlar, admin ayrı politikadan geçer.

> **Genel kural (bu vakadan çıkan):** PostgreSQL'de yazılabilir alan kümesini daraltmak
> isteyen bir tasarım, kısıtı **RLS `with check`** içine koyar. Kolon grant'ı yalnız bir
> **niyet beyanıdır**; tablo grant'ı durduğu sürece kapı değildir. Bir migration "şu alanlar
> yazılamaz" diyorsa, incelemede sorulacak soru şudur: *bunu hangi satır reddediyor?*

**5. Kanal, davranışı ölçülmeden "korumalı" sayılmaz.** Statik kanıt (SQL metni, grant
sorgusu, test sabotajı) burada **ayırt edici değildir**: `with check` hiç çalışmasa da aynı
görünürdü. Kapanış kanıtı, normal kullanıcı oturumuyla denenen ve **reddedilen** bir
INSERT'in ham DB hata satırıdır. Bu ölçüm prod'a yazmadan alınabilir — işlem içinde
`begin … rollback` ile; kabul edilen kol geri alınır, reddedilen kol zaten yazmaz.

**6. Ekranın canlı olması kanalın açık olduğunu göstermez.** UI yarısı master'a merge
edildiği anda dağıtılır; DB yarısı `supabase-migrate` iş akışına bağlıdır ve **ayrı hızda**
ilerler. Politikalar inmeden ekran görünür ama hem listeleme hem gönderme sessizce
reddedilir — *yetkisi yok* yerine *veri yok* yanılgısının ta kendisi (§3.5/4). Bu yüzden §1
sicilinde kanalın satırı, **iki yarı da ölçülene kadar** ✅ olmaz.

#### Kapanış kanıtı — 2026-08-19 (prod, sıfır yazma)

Migration prod'a indi (`_migration_ledger`: `20260817143000_dsr_customer_channel.sql`,
`applied_at 2026-08-19 08:50:10+00`) ve kanalın **davranışı** ölçüldü. Yöntem: dört kol,
her biri `begin … rollback` içinde, `set local role authenticated` + JWT claim'inde
`app_metadata.user_role = customer`.

| Kol | Deneme | Beklenen | Sonuç |
|---|---|---|---|
| A | Geçerli INSERT | Kabul | ✅ `status = received`, `due_at − received_at = 30 days` |
| B | `status = 'completed'` | Ret | `ERROR: 42501: new row violates row-level security policy for table "data_subject_requests"` |
| C | `due_at = now() + 3650 days` | Ret | Aynı 42501 satırı |
| D | Başkasının `user_id` + e-postası | Ret | Aynı 42501 satırı |

**Ayırt edicilik.** Salt ret gözlemi *kanalın kapalı olmasından* ayırt edilemezdi; **kabul
eden kol tam bu yüzden vardır.** Kabulün admin yolundan gelmediği iki ayrı yoldan gösterildi:
(1) aynı claim altında `is_admin_user()` **false** ölçüldü; (2) admin politikası devrede
olsaydı B/C/D de kabul edilirdi (`p_dsr_admin_all`'ın `with check`'i yalnız `is_admin_user()`,
değer kısıtı yok) — reddedildiler. Ölçüm sonrası prod satır sayısı **0**: artık yok.

---

## 4) Fatura verisi kalitesi

Fatura, siparişin `invoice_type` + `invoice_info` alanlarından kesilir. Bu alanlar bozuksa
fatura kesilemez — köprü döneminde bu, siparişin **kargolanamaması** demektir.

### 4.1 TCKN koşulsuz zorunlu DEĞİLDİR — eşiklidir

Bu bölüm 2026-08-16'da **düzeltildi.** İlk yazımı "bireysel faturada TCKN boş bırakılarak
ödeme adımına geçilemez" diyordu; mevzuat araştırması bunun **kanunun istediğinden sıkı**
olduğunu gösterdi. Kural, ölçülmeden yazılmış bir varsayımdı ve dönüşüm maliyeti üretiyordu.

GİB, nihai tüketici numarasını vermek istemediğinde alıcı kimlik alanına **`11111111111`**
yazılmasını kabul eder. Zorunluluk tutara bağlı olarak doğar:

| Fatura tutarı (KDV dahil) | Zorunlu olan |
|---|---|
| ≤ 500 TL | Ad bile yazılmayabilir — "NİHAİ TÜKETİCİ" ibaresi yeterli (515 SN VUK GT) |
| 500 TL – fatura düzenleme haddi | Ad-soyad + adres zorunlu; **TCKN zorunlu değil** |
| Haddin üzeri | Ad-soyad **ve TCKN zorunlu** (509 SN VUK GT, asgari bilgiler) |

**2026 fatura düzenleme haddi: 12.000 TL** (588 SN VUK GT, 31.12.2025 RG; 2025: 9.900 TL).

**Karıştırılmaması gereken ikinci eşik:** 2026'dan itibaren nihai tüketiciye e-arşiv
faturası **tutara bakılmaksızın** zorunludur. Yani "küçük satışta fatura kesmeyiz" diye bir
seçenek yoktur. Yukarıdaki eşik *fatura kesilir mi*nin değil, *alıcı kimliği zorunlu mu*nun
eşiğidir.

**Güven sınırı:** kademelerin varlığı ve `11111111111` uygulaması birden çok bağımsız
kaynakta aynıdır; **eşiğin o yılki tam değeri muhasebeci şeridine aittir** (§2.1). Bu yüzden
değer koda değil `legal.ts → invoiceIdentityThreshold` alanına yazılır — muhasebeci
düzelttiğinde tek satır değişir.

### 4.2 Kurallar

1. **Bireysel — eşikli.** TCKN, sipariş toplamı (KDV dahil) eşiği **aşıyorsa** zorunludur.
   Aşmıyorsa boş bırakılabilir; fatura `11111111111` ile kesilir.
2. **Bireysel — girilmişse geçerli olmalı.** Tutar ne olursa olsun: yanlış numara, boş
   numaradan kötüdür (fatura yanlış kişiye kesilir ve hata sessiz kalır).
3. **Kurumsal — eşikten bağımsız.** VKN + unvan + vergi dairesi her tutarda zorunludur;
   VKN'siz kurumsal fatura hiçbir tutarda kesilemez ve müşteri "kurumsal"ı bilerek seçmiştir.
   **Bireyseldeki gevşeme kurumsala sızmamalıdır.**
4. **Sağlama (checksum).** TCKN ve VKN kendi algoritmalarıyla doğrulanır. Uzunluk kontrolü
   yetmez: `11111111111` on bir hanedir ve eski kontrolden geçiyordu.
5. **Tutar bilinemiyorsa kimlik istenir.** Eşik kararı verilemeyen bir siparişte, eksik
   kimlikli fatura riskini almaktansa sorulur.
6. **Sunucu tarafı.** İstemci doğrulaması kolaylıktır, kapı değildir; aynı kurallar sipariş
   yazılmadan önce sunucuda da uygulanır.

### 4.3 ⚠️ Tuzak — `11111111111` iki farklı şey

`isValidTckn` bu değeri **reddeder** ve bu **müşteri girdisi için doğrudur**: numarayı
doğrudan kişiden istiyoruz, dolgu değerini kullanıcıya yazdırmıyoruz.

Ama aynı değer **GİB'in kendi dolgu değeridir.** Bu doğrulayıcıyı ileride *giden fatura
verisine* uygulayan biri, GİB'in kabul ettiği değeri reddetmiş olur ve fatura üretimi
sebepsiz durur. Fatura kesme yolu yazıldığında bu ayrım korunmalıdır:
**içeri gelen kullanıcı girdisi ≠ dışarı giden belge alanı.**

---

## 5) Bekçi — INV-LEGAL-3

Statik bir test "fatura kesiliyor mu" diye soramaz. Sorabileceği şey şudur: **metin bir
şey vaat ediyorsa, o vaadin dayandığı konfigürasyon gerçekten dolu mu.**

Kurallar:

1. **Yer tutucu yayına çıkamaz.** `legalConfig` içinde `[BUYUK_HARF]` biçiminde kalmış
   bir alan varken `legalReviewCompleted` **true** olamaz.
2. **Metinde geçen alan tanımlı olmalı.** Yasal metinlerde `legalConfig.X` biçiminde
   okunan her `X`, `LegalConfig` tipinde var olmalıdır (yoksa metin `undefined` render eder).
3. **Sicil güncel olmalı.** §1 tablosunda 🔴 durumundaki bir satır varken
   `legalReviewCompleted` true olamaz.
4. **Fatura süresi tutarlılığı.** Sözleşme metni fatura iletim süresinden bahsediyorsa,
   süre `legal.ts` alanından gelmelidir — metne gömülü sabit süre yazılamaz.

Bekçinin kendisi, eklendiği gün **bilerek bozularak** kırmızı görülür; geçmesi çalıştığını
kanıtlamaz.

---

## 6) Değişiklik kuralı

- Yasal metne **yeni bir taahhüt** eklenirse → §1 sicile satır eklenir, karşılığı yazılır.
- Bir mekanizma **kaldırılırsa** → sicildeki satır 🔴 olur ve metin aynı PR'da düzeltilir.
- Köprü prosedürü **bittiğinde** → biçim `Manuel` → `Kod`, durum 🟡 → ✅.
- Bu cetvel, hukukçu görüşünün yerine geçmez. Hukukçu metni değiştirirse **sicil de
  değişir** — metin ile mekanizma arasındaki bağ, metnin kimin yazdığından bağımsızdır.

---

## 7) Tüketici ve e-ticaret hükümleri (MEVZUAT, maddesiyle)

Bu bölüm sitenin müşteriye söylediği ve onaylattığı şeylerin hükmünü verir. Metni yazıp sayfaya koymak URUN'ün, hukukçu teyidi Recep'indir. Hiçbir satırda hukukçu teyidi yoktur; "çıkarım" yazan satır hükmün lafzı değil yorumudur.
Kısaltma: MSY = Mesafeli Sözleşmeler Yönetmeliği (RG 27.11.2014-29188; son değişiklik RG 24.5.2025-32909, yürürlük 1.1.2026). Kanıt: `docs/mevzuat/kanit/TR-TUK-MSY.json` (konsolide metin, 24 Aralık 2026; içinde yalnız MSY 12(1), 13(1), 13(2) ve 15(1)(k) alıntıları var, öteki maddeler aynı metinden okundu ama kanıt dosyasına alıntısı girmedi).

### 7.1 Montajlı malda cayma istisnası iptal edildi

- MSY 15(1)(k) şu sözleşmeleri cayma dışında tutuyordu: tanıtma ve kullanma kılavuzunda kurulum ya da montajının satıcı veya yetkili servis tarafından yapılacağı **belirtilen** mallardan kurulumu ya da montajı yapılanlar (Ek: RG 23.8.2022-31932). Bent 1.1.2026'dan önce uygulanmıyordu (konsolide geçici madde zinciri; RG'den ayrıca teyit edilmedi).
- Danıştay Onuncu Dairesi 6.5.2026 tarihli, E.2022/5534, K.2026/2753 sayılı kararla (k) bendini, aynı kararla (ı) ve (j) bentlerini iptal etti. Kaynak, konsolide metinde bendin yerine yazılmış iptal parantezidir.
- **Kesinleşme durumu bilinmiyor.** Kararın kendisi, gerekçesi ve temyiz durumu resmî kaynakta okunamadı; temyizde bozulursa bent geri gelebilir. MVZ-33'te açık soru olarak duruyor.
- Bugünkü hüküm: tüketici alıcıda montajın yapılmış olması cayma hakkını tek başına düşürmez; 14 gün cayma hakkı vardır. Öteki istisnalar saklıdır, özellikle tüketicinin istekleri ya da kişisel ihtiyaçları doğrultusunda hazırlanan mallar (MSY 15(1)(b)). "Montajlı ürün iade edilmez" denemez.
- Montajlı cihaza "kullanılmamış" şartı konamaz (çıkarım, MSY 13(2): kılavuza uygun kullanımın yol açtığı değişiklikten tüketici sorumlu değil).
- Söküm masrafını kimin ödeyeceği yönetmelikte açık değil; montaj hizmetinin MSY 2(2)(ı) ("malların montaj, bakım ve onarımı" kapsam dışı) ile ayrı sözleşme sayılıp sayılmadığı hukukçu sorusudur.

### 7.2 Cayma ve iade metni hükümleri (MVZ-33, 24 Aralık 2026)

| Cümle | Hüküm | Dayanak |
|---|---|---|
| Cayma süresi teslimden itibaren 14 gün, gerekçesiz, cezasız | Uygun | MSY 9 |
| Tüketicinin malı geri gönderme süresi "10 gün" | **Düzelt:** on dört gün, başlangıcı cayma bildiriminin **yöneltildiği** tarih | MSY 13(1) (2022 değişikliği) |
| İade şartı "kullanılmamış ve yeniden satılabilir" | **Düzelt:** kılavuza uygun kullanımın yol açtığı değişiklik ve bozulmadan tüketici sorumlu değil | MSY 13(2) |
| İade şartı "faturası ile birlikte" | **Düzelt (belirsiz):** yönetmelikte böyle bir şart yok; 13(2) faturayı düzenlemez | — |
| Bedel iadesi "bildirimin satıcıya ulaşmasından itibaren" | **Düzelt, ikiye ayır.** Teslimden sonra cayılırsa: malın ön bilgilendirmede belirtilen taşıyıcıya teslim edildiği tarihten itibaren on dört gün; başka taşıyıcıyla iadede malın satıcıya ulaştığı tarihten. Teslimden önce cayılırsa: bildirimin satıcıya ulaştığı tarihten itibaren on dört gün | MSY 12(1), 12(2) |
| "Onay sonrası kargo talimatı paylaşılır" | **Düzelt (belirsiz):** cayma satıcı onayına bağlı değil, bildirim yeterli; "onay" kelimesi hakkı onaya bağlıyor gibi okunuyor | MSY 9, 11 |
| Kullanım dışı değer kaybından tüketici sorumlu | Uygun (çıkarım, 13(2)'nin tersinden okunuşu) | MSY 13(2) |
| Ödeme ekranı: "Teslimden sonra 14 gün içinde gerekçe göstermeden cayma hakkınız vardır" | Uygun | MSY 9 |

Yeni sitede iade sayfası cümleleri düzeltildi (#3688; `apps/site/lib/yasal/prototip.ts` TR ve EN'de eski cümleler yok). **Eski site:** eski cümleler şu yerlerde duruyor (29 Aralık'ta ölçüldü):

- `src/views/legal/components/tr/PreInformationContent.tsx` satır 65 ("10 gün", "kullanılmamış", fatura), 72 (bedel iadesi başlangıcı), 84 (montajlı cihaza "kullanılmamış" şartı);
- `src/views/legal/components/en/PreInformationContent.tsx` satır 65, 72, 84 (aynı cümlelerin İngilizcesi);
- `src/views/legal/components/tr/DistanceSalesAgreementContent.tsx` ve `en/DistanceSalesAgreementContent.tsx` satır 60;
- `src/i18n/dictionaries/tr.ts` satır 2061 ve `en.ts` satır 2106 (iade sayfası).

Eski vitrin geçişte siliniyor ve bugün satış yok; **eski sitede satış açılırsa önce bu satırlar düzeltilir.** Satır numarası kayarsa arama deseni: `10 gün|10 days|kullanılmamış|unused|faturası|ulaşmasından itibaren`.

### 7.3 Ödeme adımı onayları (MVZ-32, 24 Aralık 2026)

- Ön bilgilendirmenin teyidi zorunludur; teyit yoksa sözleşme kurulmamış sayılır (MSY 7(1)). Ayrı bir "mesafeli satış sözleşmesi" kutusu şart değildir, ispat için yararlıdır.
- Sipariş onaylanmadan hemen önce, siparişin ödeme yükümlülüğü anlamına geldiği açık ve anlaşılır biçimde bildirilir; yoksa tüketici siparişiyle bağlı değildir (MSY 8(1)). Cümlenin düğmenin hemen yanında, kaydırma ya da açılır alan arkasında kalmadan durması bu hükmün yorumudur (çıkarım). Düğme etiketine MSY'de hüküm yoktur; 6563'ün ikincil yönetmeliği okunmadı.
- Ödeme yükümlülüğünden hemen önce MSY 5(1)(a), (d), (g), (h) bilgileri bir bütün olarak gösterilir: mal nitelikleri, vergiler dahil toplam ve masraflar, cayma şartları, süresi, usulü ve iade taşıyıcısı, cayma istisnaları (MSY 6(2)(a)). Yalnız ürün ve fiyat özeti yetmez.
- Gönderim kısıtlaması ve kabul edilen ödeme araçları en geç sipariş verilmeden önce gösterilir (MSY 6(2)(b)).
- Ek ücrete ayrıca açık onay gerekir (MSY 19(1)). Tüketicinin açık onayı olmadan önceden seçili seçenekle alınan ek bedel iade edilir (MSY 19(2)); bu yüzden ücretli seçenek kendiliğinden seçili gelmemelidir.
- Toplam bedel ve sözleşme şartları ödeme bilgileri girilmeden önce görünür (6563 m.4(1)(a)).
- KVKK aydınlatması onay kutusu değil, bağlantıdır. Aydınlatma için onay istemenin ihlal örneği olduğu ve açık rızanın ayrı metinle alınacağı İlke Kararı 2026/347'dendir (okuyucu özetinden okundu). Açık rıza gerektiren işleme kuralı 6698 m.5(1)'dir.
- Tüketici ölçütü şirket olmak değil alımın amacıdır (TKHK 3(1)(k)). 6563 m.3 ve m.4 şirket alıcıya da uygulanır; yalnız taraflardan biri tüketici değilse aksi kararlaştırılabilir (m.3(3), m.4(3)).
- Saklama: MSY kayıtları en az üç yıl (MSY 20(1)); ticari kayıt on yıl (TTK 82(5)).
- Ön bilgilendirme ve sözleşme tüketiciye kalıcı veri saklayıcısıyla verilir (MSY 6(1), TKHK 4(1)). Sipariş e-postasında metin gövde ya da sabit PDF eki olur; satıcının değiştirebildiği sayfaya bağlantı, MSY 4(1)(c)'deki "değiştirilmeden kopyalanma ve aynen ulaşılma" koşulunu sağlamadığı için tek başına yetmez (çıkarım).

Açık: İlke Kararı 2026/347 ve KVKK Aydınlatma Tebliği yalnız okuyucu özetiyle okundu; ham çekim ve kanıt dosyası bekliyor.

---

## İlgili

- `docs/audits/operasyon-dongusu-denetimi-2026-08-15.md` §5-6 (kaynak ölçüm)
- `docs/standards/pricing-standard.md` (fatura kalemleri fiyat snapshot'larından okunur)
- `docs/standards/edge-function-security-standard.md` (iade uçları)
- İş emirleri: T055-VH (fatura) · T061-VH (KVKK ops) · T053-VH (gerçek iade)
- `supabase/migrations/20260817143000_dsr_customer_channel.sql` (§3.6 iki kapı; kolon-GRANT çürütmesi dosya başlığında ölçümüyle yazılı)
