# Geçiş günü kitabı — yeni site ve Türkiye'deki veritabanı

Sahibi: ALTYAPI · Son doğrulama: 2026-12-10 · Kart: ALT-259 (OPS-180 emri) · Durum: **ilk yazım, prova yapılmadı**
Cetvel: geçiş günü için cetvel yoktu; bu kitap o cetveldir. Barındırma kuralları `docs/standards/barindirma-standard.md`,
migration kuralı CLAUDE.md kural 13, satış kipi `docs/standards/satis-kipi-gecis-standard.md`.

Bu kitap, yeni site iskeleti hazır olduğunda yapılacak geçişin saat saat sırasını, geri dönüş yolunu ve eski
sistemlerin ne kadar tutulacağını yazar. Geçiş günü buna **G** denir; G günü sabit bir tarih değildir, aşağıdaki
"G'ye girme şartları" sağlanınca OPS ilan eder.

Dayandığı belgeler: `docs/plans/supabase-tr-kendi-barindirma-2026-12-08.md` (ALT-247, veritabanı taşıma yöntemi),
`docs/plans/tasima-do-coolify-2026-11-15.md` (15 Kasım site taşıması, aynı sıranın ilk uygulaması),
`docs/plans/yedek-barindirma-netlify-2026-11-15.md` (ALT-187 yedek barındırma),
`docs/standards/barindirma-standard.md`, `docs/standards/makine-tasima-standard.md`.

> **Süreler:** bu kitaptaki süreler **tahmindir**; hiçbiri ölçülmedi. Veritabanı döküm ve geri yükleme süresi,
> kesinti süresi ve yük kapasitesi ALT-247 §10'daki ölçümlerle bulunur. Prova (bölüm 3) yapılmadan G günü
> ilan edilmez; provanın ölçtüğü süreler bu kitaba yazılır ve tahminlerin yerine geçer.

## 0. Bugünkü durum (10 Aralık 2026)

| Parça | Bugün | G sonrası |
|---|---|---|
| Site | DigitalOcean Amsterdam AMS3, 2 GB, Coolify; GHCR imajı | Türkiye'deki sunucu, Coolify; yeni site (Next 16) imajı |
| Veritabanı | Supabase bulutu, Frankfurt (eu-central-1); 281 MB, 3 kullanıcı, 1191 depolama nesnesi (8 Aralık ölçümü) | Türkiye'deki sunucuda kendi barındırılan Supabase |
| Yeni katalog şeması | ALT-245 M1/M2, 9 Aralık'ta birleşti, Frankfurt'ta uygulandı | şema ve veriyle birlikte taşınır |
| Yedek barındırma | Vercel projesi: `barindirma-standard.md` hesabın durduğunu yazar; projenin varlığı ve hesabın bugünkü durumu ölçülmedi. Netlify planı hesapsız | aynı |
| Gece yedeği | `pg_dump -Fc` şifreli, Google Drive, 14 gün; kimlik Supabase bulut yönetim API'sinden alınıyor (`canli-db-yedek-kimlik.cjs`) | yeni veritabanına göre yeniden yazılmalı: kendi barındırmada bulut API'si yok; değiştirilmezse yedek Frankfurt'u almaya devam eder. Drive'ın yurt dışı aktarım sayılma riski ALT-247 §8'de açık |

## 1. G'ye girme şartları (hepsi evet olmadan G ilan edilmez)

1. Türkiye'deki sunucu alındı, Coolify ve Supabase yığını kuruldu (ALT-247 §2-§4). Sunucu alımı sahibin adımıdır.
2. ALT-247 §10 ölçümleri yapıldı: boş veritabanına şema zinciri, uzantılar (pg_cron, pg_net, vault, pgroonga),
   canlı dökümün yerelde geri yükleme süresi ve satır sayısı kıyası.
3. Yeni site iskeleti (bölüm 8) önizleme adresinde açılıyor, mevcut arka uca bağlı, temel akışlar (ürün sayfası,
   sepet, giriş) önizlemede çalışıyor.
4. Prova (bölüm 3) yapıldı ve süreleri yazıldı.
5. Gece yedeğinin geri yüklenmesi bir kez denendi (ALT-247 §8: bugüne kadar sahada geri yüklenmedi).
6. DNS TTL değeri ölçüldü ve G-1 gününden önce 60 saniyeye düşürüldü.
7. İyzico test anahtarları ve test kartı hazır; geri çağrı adresi yeni hosta göre belirlendi (bölüm 5).
8. **Bakım kipi mekanizması var ve provada denendi.** Bugün depoda "sipariş ve üyeliği kapatan" bir bakım kipi
   bulunamadı; var olan satış kipi anahtarı (`site_settings.satis_kipi`) üyeliği kapatmaz ve önizleme zorlaması yalnız
   Vercel önizleme ortamında çalışır. Bakım kipi ya yazılır ya da satış kipiyle nasıl sağlanacağı bu kitaba eklenir.
   Anahtar canlı veritabanı yazımıysa o adım OPS penceresinde koşar.
9. Gece yedeği, sağlık kapıları (bulut yönetim API'sine bağlı tip ve edge sapma kapıları) ve veritabanı iş
   akışlarının TLS ayarı yeni veritabanına göre hazırlandı (bölüm 2).
10. Migration dondurma ilan edildi: G-1'den G+1'e kadar migration içeren PR birleşmez (kural 13; `SUPABASE_DB_URL`
    döndüğünde `supabase-migrate.yml` yeni veritabanına otomatik uygular).
11. G ilanı, sır döndürme ve canlı yazım adımları için sahibin sözü OPS penceresinde alındı.

## 2. URL ve anahtar değişince dokunulacak yerler

Veritabanı adresi ve anahtarları değişir. Kod ve iş akışı değişiklikleri (CSP, görsel hostu, Edge Functions, TLS,
yedek, kapılar) G'den önce PR olarak hazırlanır; G günü 09:00-09:10 adımlarında uygulanır. Liste 10 Aralık'ta depo
iki ayrı taramayla çıkarıldı, ama **tam olduğu kanıtlanmadı**: prova (bölüm 3)
listeyi tamamlar, provada bulunan her yeni yer buraya eklenir.

| Yer | Ne değişir |
|---|---|
| `next.config.mjs` görsel `remotePatterns` | depolama hostu (bugün `<ref>.supabase.co`) |
| `next.config.mjs` CSP `connect-src` | `*.supabase.co` joker yeni hostu kapsamaz; yeni host eklenmezse tarayıcı istekleri CSP'de düşer |
| `yayin-imaji.yml` derleme değişkenleri (`IMAJ_SUPABASE_URL`, anon anahtar) | yeni imaj derlenir; derleme anı değeri |
| Coolify çalışma anı ortamı (`SUPABASE_URL`, service anahtarı) | yeni değerler |
| Edge Functions (`iyzico-payment`, `iyzico-callback` ve `SUPABASE_URL` okuyan diğerleri) | yeni ortam; dağıtım yolu bulut CLI yerine kendi yığının `volumes/functions` dizini |
| `IYZICO_CALLBACK_URL` | **elle verilmeli**: verilmezse kod `<ref>.functions.supabase.co` adresini türetir, kendi barındırmada bu host yok |
| Cron iş akışları (`expired-reservations-cron.yml`, `order-housekeeping-cron.yml`, `stock-alert-cron.yml`) | sabit `https://<ref>.supabase.co/functions/v1/...` adresi |
| `deploy-functions.yml` | `--project-ref` ile bulut dağıtımı; kendi yığına göre değişir |
| `SUPABASE_DB_URL` kullanan 5 iş akışı (`supabase-migrate`, `db-advisor`, `db-advisor-fix`, `katalog-sayim`, `sema-tabani-uret`) | yeni veritabanına erişim yolu (5432 kapalı kalır; SSH tüneli önerisi ALT-247 §7) |
| `harita-uret` betiği ve iş akışı, E2E değişkenleri (`E2E_SUPABASE_URL`), `.env.example` | yeni adres |
| Webhook sırları (vault) ve pg_cron işleri | dökümde gelmez, elle yeniden kurulur; `tcmb-rates-sync-daily` işi migration'da mutlak Frankfurt adresi taşır (`20260813_pricing_w0_cost_parity.sql`), yeni adresle kurulur |
| `categories.image_url` verisi | bir migration mutlak Frankfurt depolama adresi yazdı (`20260831110000_kategori_gorselleri.sql`); veri dökümle aynen gelir, canlıda hâlâ öyle mi ölçülmedi. Öyleyse adresler yeni hosta çevrilir |
| `order-housekeeping` ve `admin-iyzico-reconcile` Edge Functions | `SUPABASE_URL`'den `<ilk-etiket>.functions.supabase.co` türetir, `IYZICO_CALLBACK_URL` okumaz; kod değişikliği gerekir (EDGE) |
| TLS kök sertifikası (`db-advisor.yml`, `katalog-sayim.yml` ve `scripts/db/checks/*.mjs`) | Supabase CA'sı sabitlenmiş (`scripts/db/checks/supabase-root-2021-ca.pem`); yeni sunucunun sertifikası eklenir, doğrulama kapatılmaz. Diğer veritabanı iş akışları yalnız `PGSSLMODE=require` ya da hiç SSL ayarı taşımaz; yeni sunucuda bağlantı biçimi provada ölçülür |
| Bulut yönetim API'sine bağlı kapılar (`db-advisor.yml` tip sapması, `edge-shared-input-drift.yml`, `scripts/edge/drift-check.mjs`) | kendi barındırmada bulut API'si yok; ya yeni hedefe göre yeniden yazılır ya kapı kaldırılır. Değiştirilmezse Frankfurt'u ölçüp yanlış yeşil verir |
| Gece yedeği (`canli-db-yedek-kimlik.cjs`, `canli-db-yedek.cjs`) | bulut API'sinden geçici rol alır; yeni veritabanına göre yeniden yazılır |
| İyzico, Resend, Twilio panel geri çağrıları ve auth (GoTrue) ayarları | ALT-247 §6 listesi |
| `scripts/onizleme.mjs` canlı proje koruması | canlı proje kimliği değişir |

Değişmeyen: veritabanı webhook hedefi `https://venthub.com.tr/api/webhook/supabase` (alan adına bağlı).

## 3. Prova (G-3 ile G-1 arası, canlı trafik yok)

Amaç, G günündeki her adımın süresini ölçmek ve hatayı canlıdan önce görmek.

1. Canlı veritabanının o günkü dökümü alınır (salt okuma), Türkiye'deki yığına geri yüklenir. Süre yazılır.
2. Tablo bazında satır sayısı kıyası: kaynak = hedef. Fark varsa G ilan edilmez.
3. Depolama nesneleri kopyalanır, sayı kıyası (8 Aralık: 1191 nesne, 42'si yetim). Yetim nesnelerin taşınıp
   taşınmayacağı kararı yoktur (bölüm 9); karar çıkana kadar kıyas tüm nesnelerle yapılır.
4. Yeni site imajı yeni adres ve anahtarlarla derlenir, Türkiye'deki sunucuda geçici bir alt alan adında açılır.
5. Duman testi (bölüm 5'teki liste) geçici alt alan adında koşar.
6. Bakım kipi geçici alt alan adında açılıp kapatılır; sipariş ve üyeliğin gerçekten kapandığı görülür.
7. Ölçülen süreler bu kitabın 4. bölümüne yazılır; toplam kesinti tahmini bundan çıkar.

## 4. G günü sırası

Saatler tahmindir; G günü hafta içi düşük trafikli bir sabah seçilir. Her adımın yanında sorumlu yazılıdır.
"Dur" satırı, o adım başarısızsa geri dönüşe geçileceğini söyler.

| Saat | Adım | Sorumlu | Dur |
|---|---|---|---|
| G-1 akşam | DNS TTL 60 saniye mi kontrol; son gece yedeği tamam mı kontrol; OPS filoya "yarın geçiş" duyurur | ALTYAPI, OPS | yedek yoksa G ertelenir |
| 08:00 | Bakım kipi açılır: sipariş ve üyelik kapalı, vitrin açık kalır (mekanizma şart 8; canlı veritabanı yazımıysa OPS koşar) | ALTYAPI, OPS | — |
| 08:05 | Son döküm alınır (Frankfurt) | ALTYAPI | döküm hatası → bakım kipi kalkar, G ertelenir |
| 08:20 | Türkiye'deki veritabanına geri yükleme; depolama kopyası | ALTYAPI | — |
| 08:50 | Satır sayısı ve nesne sayısı kıyası | ALTYAPI | fark → geri dönüş (bölüm 6, durum A) |
| 09:00 | pg_cron işleri ve vault sırları elle kurulur | ALTYAPI, EDGE | — |
| 09:10 | Yeni imaj dağıtılır (yeni adres ve anahtarlar); Edge Functions yeni yığına; `IYZICO_CALLBACK_URL` verilir; cron iş akışlarının adresini çeviren önceden hazırlanmış PR birleşir; `SUPABASE_DB_URL` sırrı yeni veritabanına çevrilir | ALTYAPI, EDGE | — |
| 09:30 | DNS: `venthub.com.tr` A kaydı Türkiye'deki sunucuya; `www` yönlendirmesi; Coolify proxy yeniden başlatılır ve sertifika alınır | ALTYAPI | sertifika alınamazsa DNS geri çevrilir |
| 09:45 | Duman testi (bölüm 5) | ALTYAPI, OPS | herhangi bir kırmızı → geri dönüş (durum A) |
| 10:15 | Bakım kipi kalkar; OPS "geçiş tamam" duyurur | OPS | — |
| 10:15-12:00 | İzleme: Sentry hataları, sipariş akışı, webhook günlükleri, cron koşuları | ALTYAPI | — |
| G+1 | Gece yedeği yeni veritabanından alındı mı kontrol; CI iş akışları yeni adrese bağlandı mı kontrol | ALTYAPI | — |

Tahmini kesinti (bakım kipi açık kalma süresi): yaklaşık 2 saat 15 dakika. Prova ölçümüyle değiştirilir.

Bilinen tuzak: 15 Kasım taşımasında DNS çevrildikten sonra Coolify proxy yeniden başlatılmadığı için sertifika
alınamadı ve yaklaşık 5 dakika kesinti oldu (`tasima-do-coolify-2026-11-15.md`). Adım 09:30 bunun için proxy
yeniden başlatmayı içerir.

## 5. Ödeme zinciri ve duman testi

Para hareketi yoktur: ödeme provası yalnız İyzico test kipinde, test anahtarları ve İyzico'nun yayımladığı test kartıyla
yapılır. Bugün canlı İyzico anahtarı yoktur (şirket kuruluşu Ocak-Şubat 2027 bekleniyor, satış bilerek kapalı;
`docs/olcum/erisim-envanteri.md`, 29 Eylül kaydı; G'den önce yeniden bakılır). Bu yüzden G günü site test
anahtarlarıyla ve satış kipi kapalı olarak açılır; canlı anahtara geçiş şirket kurulduktan sonra ayrı bir iştir.
Ödeme ve fiyat maddeleri satış kipi açıkken anlamlı olduğu için duman testi süresince yeni veritabanında satış kipi
geçici açılır, test bitince kapatılır (önizleme zorlaması yalnız Vercel önizlemesinde çalışır, Coolify'da çalışmaz).

1. Ziyaretçi: ana sayfa, kategori, ürün sayfası açılıyor; görseller yükleniyor (CSP ve depolama hostu doğrulanır).
2. Üye girişi: mevcut bir hesapla giriş (oturumlar taşınmaz, herkes bir kez yeniden girer; ALT-247 §5).
3. Sepet ve ödeme: test kartıyla ödeme; İyzico geri çağrısı yeni adrese düşüyor; sipariş durumu ileri gidiyor.
4. İade ve kargo webhook'ları: imza (HMAC) ve tekrar koruması bir test çağrısıyla doğrulanır.
5. Admin paneli: giriş, sipariş listesi, bir fiyat değişikliği ve fiyat webhook'unun vitrine yansıması.
6. Cron: bir cron işinin elle tetiklenmesi ve yeni adrese ulaşması.
7. Alan adı: sertifika geçerli, `www` → apex 308, dil yönlendirmesi, önbellek başlıkları, eski bir adresin 308'i
   (15 Kasım duman listesi, `tasima-do-coolify-2026-11-15.md`).

Duman testinin yazdığı kayıtlar (test siparişi, fiyat değişikliği) test bitince geri alınır ya da silinir; bu adım
bakım kipi kalkmadan önceki son adımdır.

## 6. Geri dönüş yolu

**Karar anı:** geri dönüş kararı duman testinde verilir, bakım kipi kalkmadan önce. Trafik açıldıktan sonra
yeni veritabanına sipariş ve üye yazılır; o noktadan sonra geri dönmek bu kayıtların elle taşınmasını ister.

- **Durum A, bakım kipi kalkmadan önce sorun:** eski imaj (eski adres ve anahtarlar) DigitalOcean sunucusunda
  yeniden dağıtılır, DNS DigitalOcean'a geri çevrilir, `SUPABASE_DB_URL` ve cron adresleri geri alınır, bakım kipi
  kalkar. Frankfurt'ta iş verisi (sipariş, üye) bakım kipinde değişmez; yalnız zamanlanmış işler (30 dakikalık sipariş
  bakımı, pg_cron) ve o an uçuşta olan bir ödeme geri çağrısı yazabilir. Bu yüzden veri kaybı beklenmez, ama 08:05
  dökümünden sonraki bu yazımlar duman testinden önce kontrol edilir. Tahmini süre: 15 dakika (TTL 60 saniye ise).
- **Durum B, trafik açıldıktan sonra sorun:** önce yeni veritabanına G'den sonra yazılan sipariş ve üye kayıtları
  çıkarılır, sonra durum A uygulanır, çıkarılan kayıtlar Frankfurt'a elle yazılır. Bu yol canlı yazım olduğu için
  OPS penceresinden yürür.
- **Son çare (ölçülmemiş yol):** DigitalOcean sunucusu da kullanılamazsa Vercel projesi ya da Netlify planı
  (`yedek-barindirma-netlify-2026-11-15.md`) eski veritabanına bağlı açılır. `barindirma-standard.md` Vercel hesabının
  durduğunu yazar; bu yol G'den önce ölçülmezse yok sayılır.

**Durum B tetiği:** bakım kipi kalktıktan sonraki iki saatte ödeme ya da sipariş akışında hata, ya da Sentry'de yeni
  ve tekrarlayan hata türü; karar OPS'ta verilir.

## 7. Eski sistemlerin tutulma süresi (öneri; karar OPS üzerinden sahipte)

Hiçbir belgede yazılı değildi; aşağıdaki süreler önerimdir.

| Sistem | Önerilen süre | Gerekçe |
|---|---|---|
| Frankfurt veritabanı (Supabase bulutu) | G + 14 gün, yazıma açık ama kullanılmıyor; sonra salt okuma, G + 30 gün dolunca son döküm alınıp kapatılır | ALT-247 §9 en az 14 gün diyor; 30 gün iki tam gece yedeği döngüsünü ve bir ay sonu kapanışını kapsar |
| DigitalOcean sunucusu | G + 14 gün | durum A geri dönüşü bu sunucuya yapılır; iki hafta sorunsuz çalışma geri dönüş ihtiyacını kapatır |
| Vercel projesi | değişiklik yok (bugünkü gibi durur) | son çare geri dönüş adayı (hesap durumu ölçülmedi); maliyeti yok |
| Frankfurt gece yedekleri (Drive) | mevcut 14 günlük döngü kendiliğinden biter | yeni veritabanı yedekleri G gecesi başlar |

Kapatma ve silme geri alınamaz işlerdir; her biri o gün sahibin sözüyle ve silme kapısından yapılır.

## 8. 15 Aralık haftası: yeni site iskeleti hazırlık notu

Kapsam (`docs/defter/yeni-site-gecis.md`): yeni site sıfırdan Next 16 ile kurulur, mevcut arka uca (Supabase)
bağlanır, ürünler UnoPIM'den yüklenir, eski adresler yönlendirilir. Bu hafta yalnız **iskelet**: çalışan, dağıtılan,
arka uca bağlı boş bir uygulama.

**Gerekenler:**
1. Yeni depo dizini ya da dal kararı (aynı depoda mı ayrı depoda mı). Ayrı depo önerilir: eski sitenin CI kapıları
   ve 15.5 kilidi yeni siteyi bağlamaz.
2. Next 16 ve React 19 iskeleti; App Router, TypeScript strict, Tailwind ve tasarım tokenları.
3. Supabase istemci fabrikası ve servis katmanı (DI kuralı), mevcut şemadan üretilmiş tipler.
4. i18n iskeleti: `/tr` ve `/en` rota öneki, sözlük dosyaları.
5. CI: tip kontrolü, lint, birim test, imaj derleme (GHCR) iş akışları.
6. Önizleme dağıtımı: Coolify'da ayrı bir uygulama, geçici alt alan adı.
7. Next 16'nın bilinen değişikliği: `revalidateTag` iki argüman istiyor (bağımlılık defterinde 16 tip hatası olarak
   görüldü); yeni sitede baştan doğru yazılır.

**Süre tahmini:** 3 iş günü iskelet + önizleme dağıtımı, 1 iş günü CI ve kapılar. Toplam 4 iş günü. Dayanak:
15 Kasım site taşıması (imaj, Coolify, DNS) bir günde bitti; iskelette ürün ekranı yoktur. Bu tahmin ölçülmedi;
iskeletin ilk günü sonunda yeniden yazılır.

**Bu haftaya bağlı olmayan, ama G'yi belirleyen işler:** ürün ekranları ve UnoPIM yüklemesi (KATALOG, URUN),
eski adres yönlendirmeleri (ALTYAPI, rota dili), Türkiye sunucusunun alınması (sahip). G günü bunların
ölçülmüş bitişinden sonra ilan edilir.

## 9. Açık kalanlar

- ALT-247 §10 ölçümlerinin hiçbiri yapılmadı; kesinti süresi bilinmiyor.
- DNS sağlayıcısındaki mevcut TTL değeri belgelerde yok; ölçülecek.
- ALT-252 kapasite hesabı depoya belge olarak yazılmadı; kart notundaki sonuç: yaklaşık 13 GB kullanım, 16 GB
  sunucuya sığar, UnoPIM ayrı sunucuya önerildi.
- Yetim 42 depolama nesnesi için karar kartı yok; taşımadan önce açılmalı.
- Bakım kipi mekanizması (bölüm 1, şart 8).
- Vercel hesabının bugünkü durumu ve canlı `categories.image_url` değerleri salt okuma ile ölçülecek.
- `order-housekeeping` ve `admin-iyzico-reconcile` adres türetmesi EDGE'ye bildirilecek.
- Design projesinin kapanış tarihi 14 Aralık; içerik ve görsellerin kalıcı depoya alınması geçişten önce bitmeli
  (`docs/defter/yeni-site-gecis.md`).
