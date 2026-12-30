# Çerez politikası taslağı ve çerez onayı kuralları (yeni site)

> **Durum:** TASLAK, yayımlanmadı · **Kart:** MVZ-34 · **Tarih:** 2026-12-29 · **Hazırlayan:** MEVZUAT
> **Cetvel:** `docs/standards/legal-compliance-standard.md` (sahip MEVZUAT), `docs/standards/mevzuat-kaydi-standard.md` M0.
> **Hukukçu teyidi yok.** §5 ve §6, İşlevsel grubu ve bant değişikliği (§2.1) koda girmeden yayımlanamaz. Metin şirket kurulup alanlar dolmadan ve hukukçu okumadan yayımlanmaz. `‹alan›` = henüz bilinmeyen şirket bilgisi; uydurulmaz.
> **Envanter tabanı:** `apps/site`, origin/master `93a4fe6fa` (29 Aralık 2026). Kod değişince §3 tablosu yeniden çıkarılır.

## 1. Kaynaklar

| Kısa ad | Kaynak | Erişim |
|---|---|---|
| Rehber | KVKK, *Çerez Uygulamaları Hakkında Rehber*, Yayın No 69, Temmuz 2025 — kvkk.gov.tr/SharedFolderServer/CMSFiles/fb193dbb-b159-4221-8a7b-3addc083d33f.pdf | 2026-12-29 (pdftotext; sayfa no basılı sayfa) |
| 6698 | 6698 sayılı Kişisel Verilerin Korunması Kanunu, m.3, 5, 9 (7499 s.K. ile değişik), 10, 11 — mevzuat.gov.tr/MevzuatMetin/1.5.6698.pdf | 2026-12-29 |
| İK 2026/347 | KVKK Kurulu 18.02.2026 tarihli, 2026/347 sayılı ilke kararı (aydınlatma ile açık rıza metninin ayrı sunulması); kamuoyu duyurusu kvkk.gov.tr/Icerik/8710 | duyuru okundu; karar metni okunamadı |
| EHK 51/3 | 5809 sayılı Elektronik Haberleşme Kanunu m.51(3): Rehber s.15'e göre yalnız işletmecileri bağlar ("diğer veri sorumluları ... bu kapsamda yer almamaktadır"); VentHub işletmeci olmadığı için bu taslakta dayanak yapılmadı | Rehber üzerinden |

## 2. Üç soru, üç hüküm

### 2.1 Sitede yalnız zorunlu çerez varken onay bandı gerekli mi?

**Hüküm: açık rıza bandı gerekmez; aydınlatma gerekir.**
- Zorunlu çerezler açık rıza dışındaki işleme şartına dayanır (Rehber s.11-12 §2.2.2: "Genel olarak açık rıza dışındaki işleme şartlarına gidilen çerez türleri"). Örnek politikada dayanak 6698 m.5(2)(c) (sözleşmenin kurulması veya ifası) ya da (f) (meşru menfaat) (Rehber s.50-51).
- Açık rıza dışı şarta dayanılıyorsa "açık rıza alınmasına gerek bulunmamaktadır" (Rehber s.16-17; Kriter A ve B).
- Aydınlatma yükümlülüğü sürer: 6698 m.10 "elde edilmesi sırasında" bilgi verilmesini ister (Rehber s.29-30). Yeterli biçim: ilk ziyarette görünen kısa bilgi notu + politika bağlantısı + alt bilgide kalıcı bağlantı. "Kabul ediyorum" düğmesi istenmez; aydınlatma için onay istemek İK 2026/347 duyurusundaki ihlal örneğidir.
- **Ama öncül bugün tutmuyor: sitede yalnız zorunlu kayıt yok.** Rehber işlevsel ve kişiselleştirme çerezlerini, kullanıcının "açıkça talep ettiğinin aşikâr olmadığı durumlarda" açık rızaya bağlar (s.12; EK-4 s.51: işlevsel çerez m.5(1) açık rıza). `vh-son-gez` (her model ziyaretinde kendiliğinden), `vh-son-arama`, `vh-ipucu-kaydir` bu türden ve bugün rızasız yazılıyor. Rehber localStorage'ı kapsamı dışında bırakır (s.9 §1.2); bu sınıflama kıyas yoluyladır, ama ihtiyatlı yol budur. **Hüküm:** bu üçü "İşlevsel" gruba alınır, rıza olmadan yazılmaz (kod değişikliği, SATIŞ/ALTYAPI).
- **Süre sorunu (hukukçuya):** Rehber kalıcı kimlik doğrulama çerezini Kriter B dışında tutar (s.20: "sürekli çerezler, Kriter B kapsamında değerlendirilmemektedir"; çözüm "beni hatırla" kutusu) ve oturumu aşan saklamayı tek tıklamayla talep edilmiş saymaz (s.19, s.22-23). Bizde oturum çerezi 400 gün; teklif listesi, proje klasörleri ve görünüm tercihleri silinene kadar, form taslağı 30 gün kalıyor. Seçenekler: süre sınırı, açık "beni hatırla / listemi sakla" eylemi, ya da hukukçu görüşüyle zorunlu sayma. Karar verilene kadar §3'te bu kalemler "Zorunlu (süre hukukçuda)" diye işaretli.
- **Bant kararı (OPS-984, 29 Aralık 2026):** izin sormayan bilgi şeridi (15 saniyede ya da × ile kapanır, sonraki ziyaretlerde yeniden çıkmaz; kapanınca `vh-cerez-serit` yazılır); gruplar yalnız Zorunlu ve İşlevsel, İşlevsel öntanımlı kapalı ve yalnız kullanıcı "Çerez tercihleri"nden açarsa yazılır. Analitik ve pazarlama seçenekleri araç gelene kadar yok (dürüstlük kuralı, Rehber s.54; s.38 Kurul kararı 2020/173). Bu biçim §2.1 hükmüyle uyumludur: şerit aydınlatmadır, rıza istemez. **Açık nokta (hukukçuya):** şerit 15 saniyede kendiliğinden kapanıp bir daha çıkmazsa, kullanıcı okumadan geçmiş olabilir; aydınlatmanın "elde edilmesi sırasında" (6698 m.10) yapıldığı ispatı zayıflar. Önerim: kalıcı `vh-cerez-serit` yalnız × ile yazılsın; 15 saniyede kapanan şerit yalnız o oturum için kapansın (sessionStorage). Alt bilgideki kalıcı politika ve "Çerez tercihleri" bağlantısı her durumda kalır (Rehber s.29-30 erişilebilirlik; s.35-36: aydınlatma "kolayca erişilebilir ve fark edilebilir" olmalı, ispat veri sorumlusunda). Rehberde ilk katmanın süresine ya da kendiliğinden kapanmasına dair hüküm yok; × de okunduğunu kanıtlamaz, yalnız fark edildiğini güçlendirir.

### 2.2 Analitik eklendiğinde bantta neler şart?

| Şart | Dayanak | Bugünkü bant | Yapılacak |
|---|---|---|---|
| Rıza aktif eylemle; siteye girmek ya da gezinmek rıza değil | Rehber s.28; kötü örnek-4 s.57 | Uygun (seçim düğmeyle) | — |
| Önceden işaretli kutu yok, opt-in | Rehber s.37-38 | Uygun (Analitik, Pazarlama varsayılan kapalı) | — |
| Kabul, reddet ve tercihler eşit görünürlükte (renk, büyüklük, punto) | Rehber s.30 §7.3 (iyi uygulama ve tavsiye; zorunlu hüküm değil), kötü örnek-1 s.54, kötü örnek-2 s.55 | Uygun ("Tümünü kabul et" ve "Tümünü reddet" yan yana, eşit) | Görsel eşitlik tasarımda korunmalı |
| Amaç bazında ayrı seçim | Rehber s.55 kötü örnek-2 ("her bir amaç için ayrı rıza alınması önerilir"); opt-in için kötü örnek-3 s.56 | Uygun (grup paneli var) | Grup açıklamaları §5'ten |
| Rıza belirli konuya: çerezin amacı, süresi, birinci/üçüncü taraf olduğu belirtilir | Rehber s.29 | **Eksik** (açıklamalar yer tutucu) | Her grup için amaç, süre, taraf yazılır; analitik aracı eklenince adı ve çerez adları §3'e girer |
| Rıza alınmadan çerez yüklenmez | Rehber s.29 | Kapı bugün boş (bekletilecek betik yok) | Analitik betiği yalnız `vh-cerez.analitik === true` iken yüklenir; reddedince yüklenmiş çerezler silinir |
| Rıza kaydı uygun süre saklanır (ispat) | Rehber EK-1 s.44-45 madde 4 (süre sayısı yok) | **Eksik**: kayıt `{surum, analitik, pazarlama}`, tarih yok, yalnız tarayıcıda | Kayda en az tarih-saat (ISO) ve metin sürümü eklenir. İspat için tarayıcı kaydı tek başına zayıf: analitik açılırken sunucu tarafında kişisel olmayan bir rıza kaydı (rastgele kimlik, sürüm, seçim, zaman) tutulması önerilir — kişisel veri işlemeden ispat; süresi hukukçuya |
| Periyodik hatırlatma, çerez ömrüyle orantılı | Rehber s.30 ("açık rıza tercihinin periyodik olarak hatırlatılması ... çerezin ömrü ile orantılı") | Yok | **Hüküm:** kural açık rıza tercihine bağlıdır, aydınlatma şeridine değil. İşlevsel'i AÇMIŞ kişinin rızası, işlevsel kayıtların ömrüyle orantılı aralıkla (öneri 12 ay; Rehber sayı vermez) yeniden sorulur. Reddeden ya da hiç açmamış kişiye yeniden sorma gerekmez: hatırlatılacak bir rıza yok; reddi tekrar tekrar sormak rıza yorgunluğu yaratır (Rehber s.30: "rıza yorgunluğu ... özgür iradesini sakatlayabileceği"). Bu ayrım rehberin açık hükmü değil, s.30 tavsiyesinden çıkarımdır; hatırlatmanın kendisi de rehberde tavsiyedir ("uygun olduğu"). Bilgi şeridinin yeniden çıkmaması (OPS-984) bu kuralla çelişmez. |
| Geri alma kolay ve her an | Rehber s.29-30 | Uygun (alt bilgi ve mobil menüde "Çerez tercihleri") | — |
| Çerez duvarı yok | Rehber s.31-32 §7.3.1 | Uygun | — |
| Aydınlatma ile açık rıza ayrı | İK 2026/347; Rehber s.36, s.38 (Tebliğ m.5(1)(f): "ayrı ayrı yerine getirilmesi") | Kısmen (bant politika bağlantısı veriyor) | Bantta kısa açık rıza metni, politikaya bağlantı ayrı; politika "kabul" istemez |
| Yurt dışı analitik sağlayıcısı | 6698 m.9(1) yeterlilik kararı ya da m.9(4) uygun güvence (standart sözleşmede m.9(5) bildirim); m.9(6) yalnız "arızi olmak kaydıyla"; Rehber s.34-35 | Yok | Sürekli analitik aktarımı m.9(6)(a) açık rızasıyla yapılamaz; araç seçilince yeterlilik ya da güvence (standart sözleşme) belgelenmeden açılmaz |

### 2.3 Politika metni

§5 (Türkçe) ve §6 (İngilizce). Çerez ve kayıt listesi §3'ten, koddan çıkarıldı; kodda olmayan araç adı yazılmadı.

## 3. Sitenin yazdığı çerez ve tarayıcı kayıtları (koddan)

Kaynak dosya:satır listesi kart MVZ-34 notunda ve Explore envanterinde. Hepsi birinci taraf.

### 3.1 Çerezler

| Ad | Amaç | Süre | Grup |
|---|---|---|---|
| `sb-‹proje›-auth-token` (büyükse `.0`, `.1` parçaları) | Giriş oturumu (Supabase) | 400 gün (kütüphane varsayılanı); çıkışta silinir | Zorunlu, süre hukukçuda (§2.1) |
| `sb-‹proje›-auth-token-code-verifier` | Google ile giriş ve şifre sıfırlama güvenlik kodu | Kod kullanılınca silinir; en çok 400 gün | Zorunlu (yalnız bu işlemlerde) |
| `vh-hesap` | Seçili hesap bilgisi (imzalı) | 12 saat | Zorunlu (yalnız giriş yapan) |
| `vh-kurtarma` | Şifre yenileme izni | 10 dakika | Zorunlu (yalnız şifre yenilemede) |
| `NEXT_LOCALE` | Dil tercihi (yeni site yazmıyor, varsa okuyor) | — | Zorunlu |

### 3.2 Tarayıcı depolaması: vitrin

| Ad | Tür | Amaç | Süre | Önerilen grup |
|---|---|---|---|---|
| `vh-cerez` | localStorage | Çerez tercihiniz. **Planlanan, kodda yok:** İşlevsel açık/kapalı, sürüm, tarih (bugün kod `{surum, analitik, pazarlama}` saklıyor) | Ömür belirlenmeli (Rehber s.24 §5.8 tavsiyesi); İşlevsel açıksa 12 ayda bir yeniden sorulur | Zorunlu: rıza tercihini hatırlayan kayıt Kriter B (Rehber s.24 §5.8; EK-4 s.50-51), dayanak 6698 m.5(2)(c)/(f) |
| `vh-cerez-serit` | localStorage | Bilgi şeridini kapattığınız bilgisi (izin değildir; kişisel veri içermez). **Planlanan, kodda yok** (OPS-984) | Ömür belirlenmeli (Rehber s.24 §5.8); OPS-984 süresiz istiyor | Zorunlu: tercih hatırlayan kayda kıyasen Kriter B (Rehber s.24 §5.8; EK-4 s.50-51), dayanak 6698 m.5(2)(f). Süre hukukçu sorusu 7 kapsamında |
| `vh-liste`, `vh-liste:‹proje›`, `vh-sakla`, `vh-projeler`, `vh-proje-aktif` | localStorage | Teklif listesi, sonraya saklananlar, proje klasörleri | Silinene kadar | Zorunlu, süre hukukçuda (§2.1) |
| `vh-kiyas` | localStorage | Karşılaştırma listesi | Silinene kadar (24 saatten eskisi yok sayılır) | Zorunlu (kullanıcı eylemi) |
| `vh-form-taslak:teklif` | localStorage | Teklif formu taslağı (ad, e-posta, telefon hariç) | 30 gün | Zorunlu, süre hukukçuda (§2.1) |
| `vh-form-taslak:teklif:iletisim` | sessionStorage | Teklif formundaki ad, e-posta, telefon | Sekme kapanınca | Zorunlu (kullanıcı eylemi) |
| `vh-model-gorunum`, `vh-tur-gorunum-3`, `vh-agac-dar`, `vh-yazi-okunan:‹kod›`, `vh-mahal` | localStorage | Görünüm ve okuma tercihleri | Silinene kadar | Zorunlu, süre hukukçuda (§2.1) |
| `vh-mekan`, `vh-acilis-oturum`, `vh-duyuru-kapali` | sessionStorage | Gezinme izi, açılış animasyonu, kapatılan duyuru | Sekme kapanınca | Zorunlu |
| `vh-son-gez` | localStorage | Son baktığınız 10 ürün (kendiliğinden) | Silinene kadar | **İşlevsel** (§2.1; bugün rızasız yazılıyor) |
| `vh-son-arama` | localStorage | Son 8 aramanız | Silinene kadar | **İşlevsel** |
| `vh-ipucu-kaydir` | localStorage | Kaydırma ipucu bir kez gösterildi | Silinene kadar | **İşlevsel** |

### 3.3 Tarayıcı depolaması: panel (yalnız giriş yapmış panel kullanıcısı)

`vh-uygulama`, `vh-tablo-yogun`, `vh-serit-dar`, `vh-sutun:*`, `vh-rail:*`, `vh-gorunum:*`, `vh-liste-gor-*`, `vh-talep-durum*`, `vh-tk-onizleme*` (localStorage) ve `vh-liste-sira-*` (sessionStorage): panel görünüm ve liste tercihleri, kullanıcı eylemiyle; anahtar sonunda kiracı ve kullanıcı kimliği olabilir. Grup: Zorunlu. Panelde bant yok; politika panel kullanıcısını da kapsar.

### 3.4 Olmayanlar

Analitik, reklam, harita, video gömme, Sentry, ödeme sağlayıcısı betiği, IndexedDB, service worker: **kodda yok**. Fontlar derlemede indirilip kendi alan adımızdan sunuluyor; fontlar için çalışma anında üçüncü tarafa istek yok. Tarayıcı oturum ve teklif gönderimi için Supabase sunucusuna doğrudan bağlanır (alıcı olarak §5.6). WhatsApp yalnız dışa bağlantı.

### 3.5 Ölü kodda kalan yazımlar (bilgi)

`components/ds/shell/SiteShell.tsx` (`vh-geri-arama`: telefon numarası), `PanelShell.tsx`, `InfoBox.tsx` (`vh-kutu-kapali:<ekran>:<kişi adı/e-posta>`), `HomeHero.tsx`, `TeklifTablosu.tsx`, `secenek.tsx`: içe aktaran yok. Canlıya bağlanırsa §3 yeniden çıkarılmalı; ikisi kişisel veri yazıyor.

## 4. Kod sahiplerine not (bu taslağın kapsamı dışında, bilgi)

- Oturum çerezi `sb-…-auth-token` httpOnly değil (kodda bilerek, alan adı geçişinden sonra açılacağı yazıyor) ve süresi 400 gün. Güvenlik kararı ALTYAPI'nın; politika gerçek süreyi yazar.
- Onay kaydına tarih ve metin sürümü, İşlevsel grup (vh-son-gez, vh-son-arama, vh-ipucu-kaydir rızasız yazılmasın), analitik ve pazarlama seçeneklerinin araç gelene kadar kaldırılması, 12 aylık yeniden sorma: SATIŞ/ALTYAPI (bant kodu) ve TASARIM (bant ekranı).

## 5. Çerez Politikası (Türkçe taslak)

**Çerez Politikası**
Son güncelleme: ‹tarih›

**1. Bu metin ne anlatıyor**
‹sellerTitle› ("biz") olarak ‹websiteUrl› sitesinde ve müşteri panelinde hangi çerezleri ve tarayıcı kayıtlarını kullandığımızı, neden kullandığımızı ve bunları nasıl yönetebileceğinizi bu metinde açıklıyoruz. Kişisel verilerinizin işlenmesine ilişkin genel bilgi Kişisel Verilerin Korunması Aydınlatma Metni'ndedir: ‹kvkk-aydinlatma-adresi›.

**2. Çerez ve tarayıcı kaydı nedir**
Çerez, ziyaret ettiğiniz sitenin tarayıcınıza kaydettiği küçük bir metin dosyasıdır. Sitemiz ayrıca tarayıcınızın yerel depolamasını (localStorage) ve oturum depolamasını (sessionStorage) kullanır; bu kayıtlar cihazınızda tutulur; siz bir form ya da talep göndermedikçe bize iletilmez. Bu bilgiler çerez ve tarayıcı kaydı aracılığıyla otomatik yolla toplanır. Oturum depolaması sekmeyi kapattığınızda silinir; yerel depolama siz silene kadar kalır.

**3. Hangi grupları kullanıyoruz**
- **Zorunlu:** Sitenin ve istediğiniz hizmetin çalışması için gereklidir: giriş oturumu, hesap seçimi, şifre yenileme, dil, teklif listeniz, karşılaştırma listeniz, form taslağınız, görünüm tercihleriniz ve çerez tercihiniz. Bu kayıtlar için onayınızı istemeyiz; dayanağımız 6698 sayılı Kanun'un 5. maddesinin 2. fıkrasının (c) bendi (sözleşmenin kurulması veya ifası) ve (f) bendidir (meşru menfaat). Tarayıcınızdan engellerseniz giriş ve teklif listesi gibi işlevler çalışmaz.
- **İşlevsel:** Son baktığınız ürünleri, son aramalarınızı ve bir kez gösterilen ipuçlarını hatırlar; yalnız açık rızanızla kullanılır, dayanağı 6698 sayılı Kanun m.5(1)'dir. ‹Kod bu değişikliği yapmadan bu cümle yayımlanmaz.›
- **Analitik ve pazarlama:** Bugün kullanılmıyor. Kullanmaya başlarsak aracın adını, çerezlerini ve süresini bu metne ekler, yalnız açık rızanızla çalıştırırız.


**4. Kullandığımız çerezler ve kayıtlar**
[§3.1, §3.2 ve §3.3 tabloları burada; ad, amaç, süre ve grup sütunlarıyla. Hepsi birinci taraftır, üçüncü taraf çerezi yoktur.]

**5. Tercihinizi nasıl verirsiniz ve değiştirirsiniz**
Siteye ilk girişinizde sayfanın altında kısa bir bilgi şeridi görünür; bu şerit izin istemez, yalnız bu politikaya bağlantı verir. Şerit ‹15 saniye› sonra ya da × ile kapanır ve ‹karar: bir daha gösterilmez / yalnız × ile kapatırsanız bir daha gösterilmez›. Zorunlu kayıtlar her zaman çalışır. İşlevsel grup siz açmadıkça kapalıdır; açmak ya da kapatmak için sayfanın alt kısmındaki "Çerez tercihleri" bağlantısını kullanabilirsiniz. Rızanızı istediğiniz zaman aynı yerden geri alabilirsiniz; geri almanız önceki işlemlerin hukuka uygunluğunu etkilemez. İşlevsel grubu açtıysanız tercihinizi ‹12 ay› sonra yeniden sorarız. Tarayıcınızın ayarlarından da çerezleri ve site verilerini silebilir ya da engelleyebilirsiniz.

**6. Bilgilerin aktarılması**
Zorunlu çerezlerle oluşan oturum bilgisi, siteyi barındırdığımız ve kimlik doğrulama hizmeti aldığımız ‹sağlayıcılar ve ülke; tarayıcı doğrudan Supabase sunucusuna bağlanır› ile hizmetin yürütülmesi amacıyla paylaşılır. ‹Yurt dışı aktarım varsa: 6698 s. Kanun m.9 kapsamındaki dayanak›. Analitik ya da pazarlama aracı kullanılmaya başlarsa alıcı ve ülke bu bölüme yazılır.

**7. Haklarınız**
6698 sayılı Kanun'un 11. maddesi uyarınca kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi isteme, işlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme, yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme, eksik ya da yanlış işlenmişse düzeltilmesini, Kanun'un 7. maddesindeki şartlarla silinmesini ya da yok edilmesini isteme, bu işlemlerin aktarıldığı üçüncü kişilere bildirilmesini isteme, münhasıran otomatik sistemlerle analiz edilmesi suretiyle aleyhinize bir sonucun ortaya çıkmasına itiraz etme ve kanuna aykırı işleme sebebiyle zarara uğrarsanız zararın giderilmesini talep etme haklarınız vardır. Başvurunuzu ‹sellerEmail› adresine ya da ‹sellerAddress› adresine yazılı olarak iletebilirsiniz. Başvurunuz Kanun'un 13. maddesi uyarınca en geç 30 gün içinde sonuçlandırılır; başvuru usulü Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ'dedir.

**8. Veri sorumlusu**
‹sellerTitle› · MERSİS ‹mersis› · ‹sellerAddress› · ‹sellerEmail›

## 6. Cookie Policy (English draft)

**Cookie Policy**
Last updated: ‹date›

**1. What this notice covers**
This notice explains which cookies and browser storage entries ‹sellerTitle› ("we") uses on ‹websiteUrl› and in the customer panel, why, and how you can manage them. General information on how we process personal data is in our Privacy Notice: ‹kvkk-notice-url›.

**2. What cookies and browser storage are**
A cookie is a small text file a website stores in your browser. Our site also uses your browser's local storage (localStorage) and session storage (sessionStorage); these entries are kept on your device and are not sent to us unless you submit a form or request. This information is collected by automated means through cookies and browser storage. Session storage is cleared when you close the tab; local storage stays until you delete it.

**3. Categories we use**
- **Strictly necessary:** needed for the site and the service you request to work: sign-in session, account selection, password reset, language, your quote list, comparison list, form draft, display preferences and your cookie choice. We do not ask for consent for these; the legal basis is Article 5(2)(c) (formation or performance of a contract) and (f) (legitimate interest) of Law No. 6698. If you block them in your browser, functions such as sign-in and the quote list will not work.
- **Functional:** Remembers recently viewed products, your recent searches and hints already shown; used only with your explicit consent, on the basis of Article 5(1) of Law No. 6698. ‹Not to be published before the code makes this change.›
- **Analytics and marketing:** not used today. If we start, we will add the tool, its cookies and their duration to this notice and run it only with your explicit consent.


**4. Cookies and storage entries we use**
[Tables from §3.1, §3.2 and §3.3 here, with name, purpose, duration and category. All are first-party; there are no third-party cookies.]

**5. How to give and change your choice**
On your first visit a short information strip appears at the bottom of the page; it does not ask for consent and only links to this notice. It closes after ‹15 seconds› or when you press × and ‹decision: is not shown again / is not shown again only if you close it with ×›. Strictly necessary entries always work. The Functional category stays off unless you turn it on; to turn it on or off, use "Cookie preferences" at the bottom of the page. You can withdraw your consent there at any time; withdrawal does not affect the lawfulness of earlier processing. If you turned Functional on, we will ask again after ‹12 months›. You can also delete or block cookies and site data in your browser settings.

**6. Transfers**
Session information created by necessary cookies is shared with ‹providers and country; the browser connects directly to the Supabase server›, who host the site and provide authentication, to run the service. ‹If transferred abroad: basis under Article 9 of Law No. 6698›. If an analytics or marketing tool is added, its recipient and country will be listed here.

**7. Your rights**
Under Article 11 of Law No. 6698 you may learn whether your personal data is processed; request information if it is; learn the purpose of processing and whether it is used accordingly; know the third parties in Türkiye or abroad to whom it is transferred; request correction if incomplete or inaccurate; request erasure or destruction under Article 7; request that these actions be notified to the third parties concerned; object to a result against you arising solely from automated analysis; and claim compensation for damage from unlawful processing. Send your request in writing to ‹sellerEmail› or ‹sellerAddress›. Requests are concluded within 30 days under Article 13 of the Law; the procedure is set out in the Communiqué on the Procedures and Principles of Application to the Data Controller.

**8. Data controller**
‹sellerTitle› · MERSIS ‹mersis› · ‹sellerAddress› · ‹sellerEmail›

## 7. Açık noktalar

1. Süre sorunu (§2.1): 400 günlük oturum çerezi, süresiz liste ve görünüm kayıtları, 30 günlük taslak zorunlu sayılabilir mi; yoksa "beni hatırla / listemi sakla" gerekir mi: hukukçu + ALTYAPI/SATIŞ.
2. İK 2026/347 karar metninin kendisi okunamadı (duyuru okundu).
3. BTK 4.12.2020 tarihli yönetmeliğin (RG 31324) metni okunmadı; EHK 51/3 Rehber s.15'e göre yalnız işletmecileri bağlar.
4. Rıza kaydının saklama süresi (Rehber EK-1 madde 4 "uygun bir süre", sayı yok) ve İşlevsel rızasının yeniden sorulma aralığı (öneri 12 ay): hukukçu.
7. Bilgi şeridi (OPS-984): 15 saniyede kendiliğinden kapanıp bir daha çıkmayan şerit, 6698 m.10 aydınlatmasının yapıldığını ispata yeter mi; yoksa kalıcı kapanma yalnız × ile mi olmalı (öneri §2.1)? `vh-cerez-serit` kaydının süresiz tutulması zorunlu kayıt sayılabilir mi?
5. Sağlayıcı adları ve ülkeleri (barındırma, kimlik doğrulama) ile m.9 dayanağı: sözleşmeler okunmadan yazılmadı.
6. Başvuruların 30 günde sonuçlandırılması 6698 m.13(2)'dendir; Tebliğ atfı yayından önce madde metniyle doğrulanacak.
