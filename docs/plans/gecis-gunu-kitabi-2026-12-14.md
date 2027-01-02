# Geçiş günü kitabı — yeni site ve Türkiye'deki veritabanı

Sahibi: ALTYAPI · Son doğrulama: 2026-12-10 · Kart: ALT-259 (OPS-180 emri); ALT-262 ile ortak temel planına
(ALT-260) hizalandı · Durum: **prova yapılmadı**
Cetvel: geçiş günü için cetvel yoktu; bu kitap o cetveldir. Barındırma kuralları `docs/standards/barindirma-standard.md`,
migration kuralı CLAUDE.md kural 13, satış kipi `docs/standards/satis-kipi-gecis-standard.md`.

Bu kitap, yeni site iskeleti hazır olduğunda yapılacak geçişin saat saat sırasını, geri dönüş yolunu ve eski
sistemlerin ne kadar tutulacağını yazar. Geçiş günü buna **G** denir; G günü sabit bir tarih değildir, aşağıdaki
"G'ye girme şartları" sağlanınca OPS ilan eder.

Dayandığı belgeler: `docs/plans/supabase-tr-kendi-barindirma-2026-12-08.md` (ALT-247, veritabanı taşıma yöntemi),
`docs/plans/tasima-do-coolify-2026-11-15.md` (15 Kasım site taşıması, aynı sıranın ilk uygulaması),
`docs/plans/yeni-site-ortak-temel-2026-12-10.md` (ALT-260: yeni sitenin yeri, dalgaları ve süresi; yeni site
konusunda bu kitapla çelişirse plan kazanır),
`docs/standards/barindirma-standard.md`, `docs/standards/makine-tasima-standard.md`.

> **Süreler:** bu kitaptaki süreler **tahmindir**; hiçbiri ölçülmedi. Veritabanı döküm ve geri yükleme süresi,
> kesinti süresi ve yük kapasitesi ALT-247 §10'daki ölçümlerle bulunur. Prova (bölüm 3) yapılmadan G günü
> ilan edilmez; provanın ölçtüğü süreler bu kitaba yazılır ve tahminlerin yerine geçer.

## 0. Bugünkü durum (10 Aralık 2026)

| Parça | Bugün | G sonrası |
|---|---|---|
| Site | DigitalOcean Amsterdam AMS3, 2 GB, Coolify; GHCR imajı | Türkiye'deki sunucu, Coolify; **iki imaj, bir alan adı**: yeni site (`apps/site`, Next 16) her yolu karşılar, eski uygulama yalnız `/admin/**` ve eski admin API'leri için geçici kalır (ALT-260 §2.1 ve K16, kapanış en geç G+30); ters vekil yol bazlı böler |
| Veritabanı | Supabase bulutu, Frankfurt (eu-central-1); 281 MB, 3 kullanıcı, 1191 depolama nesnesi (8 Aralık ölçümü) | Türkiye'deki sunucuda kendi barındırılan Supabase |
| Yeni katalog şeması | ALT-245 M1/M2, 9 Aralık'ta birleşti, Frankfurt'ta uygulandı | şema ve veriyle birlikte taşınır |
| Yedek barındırma | Vercel projesi: `barindirma-standard.md` hesabın durduğunu yazar; projenin varlığı ve hesabın bugünkü durumu ölçülmedi. Netlify planı emekli (hiç hesap açılmadı, ALT-262) | aynı |
| Gece yedeği | `pg_dump -Fc` şifreli, Google Drive, 14 gün; kimlik Supabase bulut yönetim API'sinden alınıyor (`canli-db-yedek-kimlik.cjs`) | yeni veritabanına göre yeniden yazılmalı: kendi barındırmada bulut API'si yok; değiştirilmezse yedek Frankfurt'u almaya devam eder. Drive'ın yurt dışı aktarım sayılma riski ALT-247 §8'de açık |

## 1. G'ye girme şartları (hepsi evet olmadan G ilan edilmez)

1. Türkiye'deki sunucu alındı, Coolify ve Supabase yığını kuruldu (ALT-247 §2-§4). Sunucu alımı sahibin adımıdır.
2. ALT-247 §10 ölçümleri yapıldı: boş veritabanına şema zinciri, uzantılar (pg_cron, pg_net, vault, pgroonga),
   canlı dökümün yerelde geri yükleme süresi ve satır sayısı kıyası.
3. Yeni site (ALT-260 planının G'den önceki dalgaları, bölüm 8) önizleme adresinde açılıyor, mevcut arka uca bağlı,
   temel akışlar (ürün sayfası, sepet, giriş) önizlemede çalışıyor. İki uygulama topolojisi (`/admin/**` eski
   uygulamada, `assetPrefix`, oturum çerezi) önizleme alt alanında denendi (ALT-260 §2.1, çürütme N3).
4. Prova (bölüm 3) yapıldı ve süreleri yazıldı.
5. Gece yedeğinin geri yüklenmesi bir kez denendi (ALT-247 §8: bugüne kadar sahada geri yüklenmedi).
6. DNS TTL değeri ölçüldü ve G-1 gününden önce 60 saniyeye düşürüldü.
7. İyzico test anahtarları ve test kartı hazır; geri çağrı adresi yeni hosta göre belirlendi (bölüm 5).
8. **Bakım kipi mekanizması var ve provada denendi.** Bugün depoda "sipariş ve üyeliği kapatan" bir bakım kipi
   bulunamadı; var olan satış kipi anahtarı (`site_settings.satis_kipi`) üyeliği kapatmaz ve önizleme zorlaması yalnız
   Vercel önizleme ortamında çalışır. Bu kitabın bakım kipi ile ALT-247 göç sırasının 2. adımındaki "yazım
   dondurma" (`supabase-tr-kendi-barindirma-2026-12-08.md`: sipariş ve üyelik kapalı, vitrin açık) **aynı
   mekanizmadır**: tek mekanizma yazılır, iki belge ona atıf verir. Yeni site anahtarı baştan okur; eski uygulama
   G günü yalnız `/admin` taşıdığı için onda gerekmez. Anahtar canlı veritabanı yazımıysa o adım OPS penceresinde koşar.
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
| Webhook sırları (vault) ve pg_cron işleri | dökümde gelmez, elle yeniden kurulur (katalog tazeleme kuyruğunun iki Vault değeri ve `katalog-tazeleme-bosalt` işi dahil: bölüm 2a); `tcmb-rates-sync-daily` işi migration'da mutlak Frankfurt adresi taşır (`20260813_pricing_w0_cost_parity.sql`), yeni adresle kurulur |
| `categories.image_url` verisi | bir migration mutlak Frankfurt depolama adresi yazdı (`20260831110000_kategori_gorselleri.sql`); veri dökümle aynen gelir, canlıda hâlâ öyle mi ölçülmedi. Öyleyse adresler yeni hosta çevrilir |
| `order-housekeeping` ve `admin-iyzico-reconcile` Edge Functions | `SUPABASE_URL`'den `<ilk-etiket>.functions.supabase.co` türetir, `IYZICO_CALLBACK_URL` okumaz; kod değişikliği gerekir (EDGE) |
| TLS kök sertifikası (`db-advisor.yml`, `katalog-sayim.yml` ve `scripts/db/checks/*.mjs`) | Supabase CA'sı sabitlenmiş (`scripts/db/checks/supabase-root-2021-ca.pem`); yeni sunucunun sertifikası eklenir, doğrulama kapatılmaz. Diğer veritabanı iş akışları yalnız `PGSSLMODE=require` ya da hiç SSL ayarı taşımaz; yeni sunucuda bağlantı biçimi provada ölçülür |
| Bulut yönetim API'sine bağlı kapılar (`db-advisor.yml` tip sapması, `edge-shared-input-drift.yml`, `scripts/edge/drift-check.mjs`) | kendi barındırmada bulut API'si yok; ya yeni hedefe göre yeniden yazılır ya kapı kaldırılır. Değiştirilmezse Frankfurt'u ölçüp yanlış yeşil verir |
| Gece yedeği (`canli-db-yedek-kimlik.cjs`, `canli-db-yedek.cjs`) | bulut API'sinden geçici rol alır; yeni veritabanına göre yeniden yazılır |
| İyzico, Resend, Twilio panel geri çağrıları ve auth (GoTrue) ayarları | ALT-247 §6 listesi |
| `scripts/onizleme.mjs` canlı proje koruması | canlı proje kimliği değişir |

Değişmeyen: veritabanı webhook hedefi `https://venthub.com.tr/api/webhook/supabase` (alan adına bağlı).

### 2a. Katalog tazeleme kuyruğu (ALT-313 P3, `20261216110000_katalog_tazeleme_kuyrugu.sql`)

Katalog yazımı yeni sitenin sayfalarını bu kuyruk üzerinden tazeler (24 tabloda satır tetiği → `katalog_tazeleme_kuyrugu` → pg_cron işi dakikada bir →
imzalı toplu istek). Kuyruğun hedef yığında çalışması için aşağıdaki sekiz satır G günü sırasına (bölüm 4, 09:00) ve provaya (bölüm 3) girer.

| # | Konu | Ne yapılır |
|---|---|---|
| 1 | Vault değerleri | `vault.secrets` dökümde gelmez. Yeni veritabanında iki değer elle yazılır: `supabase_webhook_secret` ve `yeni_site_webhook_url` (yeni sitenin `/api/webhook/supabase` adresi). **Sırrın her kopyası ayrı doğrulanır**: Vault, yeni sitenin Coolify ortamındaki çalışma zamanı sırrı (OPS-761), CI. Doğrulama değer basmaz: yalnız uzunluk ve sha256 öneki. G günü yeni sitenin adresi geçici alt alan adından `venthub.com.tr`'ye dönüyorsa `yeni_site_webhook_url` de çevrilir |
| 2 | Uzantılar | Hedef yığında `pg_cron`, `pg_net`, `vault` ve imza için `pgcrypto` (`extensions.hmac`) kurulu olmalıdır (ALT-247 §10 ölçümü). Migration bu uzantılar yokken düşmez (uyarı verir) ama kuyruk BOŞALMAZ; `katalog_tazeleme_durum()` çıktısındaki `pg_net_var`, `vault_sir_var`, `vault_url_var`, `cron_isi_var` dördü de `true` olmadan G ilan edilmez |
| 3 | Cron işi | `katalog-tazeleme-bosalt` işi dökümde gelmez. pg_cron varken migration kurar; sonradan elle kurulacaksa: `select cron.schedule('katalog-tazeleme-bosalt', '* * * * *', 'select public.katalog_tazeleme_bosalt()');` (aynı adla çağrı işi günceller, çift iş oluşmaz) |
| 4 | Kuyruk boşken döküm | 08:05 dökümünden önce `select public.katalog_tazeleme_durum()`: `sayilar.satir_sayisi` 0 olmalı (kalıcı hatalı satırlar OPS'a bildirilir ve yazılı kararla bırakılır). Bekleyen satır varsa boşalması beklenir (en çok 10 dk + parça süresi). Dolu kuyruk dökümle gelirse `pg_net` yanıt tablosu (`net._http_response`) gelmez: gönderildi satırları 2 dk sonra `yanit-yok` ile GEÇİCİ sayılıp yeniden gönderilir (zararsız ama gürültü) |
| 5 | Restore sonrası tam tazeleme | Restore satır tetiği ateşlemez (pg_dump sırası: tetikler veriden sonra kurulur; hedef yığında ölçülmedi, provada bakılır), yani restore edilen veri için kuyruk satırı oluşmaz. Yeni imajın derleme verisi 08:05 dökümünden eskiyse sayfalar bayat kalır. Çözüm: yeni imaj dökümden SONRA derlenir ya da açılışta tam tazeleme yapılır. **Ölçülmedi**: tam tazeleme yolu yok (apps/site'ta yalnız webhook ucu var); gerekiyorsa ayrı kart (kuyruğa tüm satırları yazmak kuyruğu şişirir, bu yol DEĞİLDİR) |
| 6 | G günü duman | Bakım kipi kalkmadan önce: (a) `katalog_tazeleme_durum()` dört bayrak `true`; (b) yeni adrese imzalı, TEK olaylı `BATCH` (olayın tablosu eşlemede olmayan bir ad): yanıt 200 ve `sonuclar[0].sonuc = 'eslesme-yok'`; hiçbir etiketi çekmez, yalnız bir `event_id` tüketir (P0(c) ile aynı yöntem, OPS penceresi koşar). BOŞ `BATCH` gönderilmez: uç boş `events` dizisini 400 ile reddeder (`apps/site/lib/tazeleme/isle.ts`, `events` en az 1), sağlıklı uç kırmızı görünür; (c) `cron.job_run_details`'ta `katalog-tazeleme-bosalt` için son koşu başarılı. Canlı veriye deneme yazımı YAPILMAZ |
| 7 | Geri dönüş | Bölüm 6'daki geri dönüşte kuyruğun cron işi iki yoldan biriyle durdurulur: `select cron.unschedule('katalog-tazeleme-bosalt');` (kuyruk birikir, veri kaybı yok; önerilen) ya da geri alma dosyası `scripts/db/geri-alma/20261216110000_katalog_tazeleme_kuyrugu.geri-al.sql` (tetikleri, işlevleri ve tabloyu kaldırır; kuyrukta satır varsa `katalog_tazeleme.geri_alma_veri_silme_onayi = 'evet'` ister, elle koşulur) |
| 8 | Eski tetik gürültüsü | Eski kanalın tetikleri (`handle_supabase_webhook`; ör. `site_settings` satış kipi) `venthub.com.tr` adresine gitmeye devam eder. Alan adı yeni siteye geçince bu istekler yeni uca düşer; eski vitrin tabloları (`products`, `categories`, …) yeni eşlemede yoktur ve yanıt `eslesme-yok` döner (tazeleme ucu bunu yanıtta görünür tutar). İzleme satırında bu yanıtlar hata sayılmaz; kaynak M4'te eski tabloların salt okunur olmasıyla kurur |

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
| 09:00 | pg_cron işleri ve vault sırları elle kurulur (katalog tazeleme kuyruğu için bölüm 2a, satır 1-3 ve 6) | ALTYAPI, EDGE | `katalog_tazeleme_durum()` bayraklarından biri `false` → düzeltilene kadar bakım kipi kalkmaz |
| 09:10 | Yeni imaj dağıtılır (yeni adres ve anahtarlar); Edge Functions yeni yığına; `IYZICO_CALLBACK_URL` verilir; cron iş akışlarının adresini çeviren önceden hazırlanmış PR birleşir; `SUPABASE_DB_URL` sırrı yeni veritabanına çevrilir | ALTYAPI, EDGE | — |
| 09:10 | **Yeni site canonical adresi (ALT-372):** `IMAJ_SITE_KOKU` depo değişkeni `https://venthub.com.tr` yapılır, yeni site imajı yeniden derlenir ve dağıtılır. Unutulursa canlı sayfalar `yeni.venthub.com.tr`'yi asıl adres diye gösterir (canonical ve hreflang). **Ölçüm (duman testinde, 09:45):** canlıda bir sayfanın `<link rel="canonical">` ve hreflang adresleri `https://venthub.com.tr/...` ile başlar, `yeni.venthub.com.tr` geçmez | ALTYAPI | canonical başka alan adı → imaj değişkenle yeniden derlenmeden bakım kipi kalkmaz |
| 09:10 | **Verisiz bölümü gizleme (URN-313):** tek şalter `VENTHUB_YAYIN=canli` (dizine açma şalteriyle aynı; ikinci bayrak yok) canlı imajın derlemesinde verilir; verisi olmayan seri bölümü ve şerit bağlantısı canlıda çizilmez, önizlemede "veri yok" yer tutucusu kalır. Doğrulama (verisiz seride bölüm yok): `curl -s https://venthub.com.tr/tr/<verisiz seri adresi> \| grep -c 'id="k-hangisi"'` çıktısı `0`; verisi olan seride (Lineo Quiet) bölümler yerinde | ALTYAPI, ÜRÜN | `k-hangisi` hâlâ görünüyorsa şalter derlemeye geçmemiştir: imaj yeniden derlenir |
| 09:10 | **Verisiz bölümü gizleme, model sayfası (URN-329):** aynı şalter model sayfasına da uzanır (ikinci bayrak yok); verisi olmayan "Ürün hakkında", "Ölçüler" ve SSS bölümleri ile şerit bağlantıları canlıda çizilmez, önizlemede "—" yer tutucusu kalır. Doğrulama: `curl -s https://venthub.com.tr/tr/<verisiz model adresi> \| grep -c 'id="k-hakkinda"\|id="k-olculer"\|id="k-sss"'` çıktısı `0` (ölçüsü, açıklaması ve SSS'i olan modelde bölümler yerinde) | ALTYAPI, ÜRÜN | bölümler hâlâ görünüyorsa şalter derlemeye geçmemiştir: imaj yeniden derlenir |
| 09:30 | DNS: `venthub.com.tr` A kaydı Türkiye'deki sunucuya; `www` yönlendirmesi; Coolify proxy yeniden başlatılır ve sertifika alınır | ALTYAPI | sertifika alınamazsa DNS geri çevrilir |
| 09:45 | Duman testi (bölüm 5) | ALTYAPI, OPS | herhangi bir kırmızı → geri dönüş (durum A) |
| 10:15 | Bakım kipi kalkar; OPS "geçiş tamam" duyurur | OPS | — |
| 10:20 | Arama motoru adımları (bölüm 5a): canlıda `noindex` yok, site haritası yeni adreslerle, IndexNow ve Search Console bildirimi | GEO-SEO | canlıda `noindex` görünürse düzeltilene kadar bildirim yapılmaz |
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
8. Ters vekil: `/admin` eski uygulamaya, diğer yollar yeni siteye düşüyor; iki uygulamanın `/_next/static`
   dosyaları karışmıyor; oturum iki tarafta da geçerli.

Duman testinin yazdığı kayıtlar (test siparişi, fiyat değişikliği) test bitince geri alınır ya da silinir; bu adım
bakım kipi kalkmadan önceki son adımdır.

## 5a. Arama motoru adımları (sahibi GEO-SEO)

Cetvel: `docs/standards/dizin-sistemleri-standard.md` (dizin isteği, IndexNow) ve
`docs/standards/yayin-gorunurluk-denetim-standard.md`. Bu kitap yalnız sırayı ve sahibini yazar; ayrıntı o
cetvellerdedir. Dizin isteği için sahipten onay sorulmaz (GEO-SEO görevi).

1. **Önizleme:** yeni sitenin önizleme alt alanı `noindex` ve `X-Robots-Tag: noindex` ile yayınlanır (ALT-260 §5);
   prova bu başlığın önizlemede var olduğunu ölçer.
2. **G günü 10:20:** canlı alan adında `noindex` başlığı ve meta etiketi **yok**, `robots.txt` canlı hâlinde.
   Önizleme ayarının canlıya taşınması en pahalı hatadır, ilk bakılan budur.
3. **Site haritası:** yeni sitenin sayfalı site haritası (ALT-260 planı §4, V4) yeni adresleri verir; eski adresler 308
   listesindedir (URN-157, rota dili ALTYAPI) ve site haritasına girmez.
4. **Bildirim:** IndexNow ve Search Console'a site haritası bildirimi G günü yapılır; değişen adreslerin dizin
   isteği `dizin-takip` akışıyla sürer.
5. **G+1 ile G+14:** 308'lerin dizinde karşılık bulması ve 404 artışı GEO-SEO ölçümüyle izlenir; eski sunucu bu
   sürede durduğu için (bölüm 7) geri dönüş açık kalır.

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
- **Son çare (ölçülmemiş yol):** DigitalOcean sunucusu da kullanılamazsa Vercel projesi eski veritabanına bağlı
  açılır. `barindirma-standard.md` Vercel hesabının durduğunu yazar; bu yol G'den önce ölçülmezse yok sayılır.
  Netlify son çare değildir: plan hiç uygulanmadı ve emekli edildi (`yedek-barindirma-netlify-2026-11-15.md`,
  ALT-262; 15 Kasım taşıması Netlify'ı dışarıda bıraktı, OPS-279).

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

## 8. Yeni site: yeri, iskelet ve süre (ALT-260 planına bağlı)

Bu bölüm ilk yazımda (ALT-259) bir hazırlık notuydu; yeni sitenin yeri, dalgaları ve süresi artık
`docs/plans/yeni-site-ortak-temel-2026-12-10.md` (ALT-260) planındadır. Burada yalnız G'yi ilgilendiren özet durur;
çelişirse plan kazanır.

- **Yer:** aynı depo, `apps/site` (plan K20, 10 Aralık kararı). İlk yazımdaki "ayrı depo önerilir" önerisi
  geçersizdir. Kök ile yeni uygulamanın tip, lint ve CI ayrımı Dalga 0'ın ilk PR'ıdır (ALT-261, iki yönlü sabotaj
  kanıtıyla); eski sitenin kapıları ve 15.5 kilidi yeni siteyi bu ayrımla bağlamaz.
- **İskelet (Dalga 0, ALT-261):** Next 16 ve React 19, iki kabuk, token, sözlük ve `/tr` `/en` rota öneki, DI'lı
  servis katmanı, yetki, webhook ucu, CI (`yeni-site.yml`), Coolify önizlemesi (`noindex`). Next 16'da
  `revalidateTag` iki argüman ister; yeni sitede baştan doğru yazılır.
- **Süre:** Dalga 0 için **6 iş günü** (plan §2, ölçülmedi). İlk yazımdaki 4 iş günü boş iskeleti sayıyordu; plan
  kök ayırma, iki kabuk ve yetkiyi de içerdiği için 6 gündür. Sonraki dalgalar (vitrin V1-V4 önce, panel P1-P4 sonra; 15 Aralık revizyonu, ALT-316) ve G'den sonraki Dalga 6 (G+14
  ile G+21) planın §4 ve §8'indedir; G günü G'den önceki dalgaların ölçülmüş bitişinden sonra ilan edilir.

**Yeni sitenin dışında G'yi belirleyen işler:** ürün ekranları ve UnoPIM yüklemesi (KATALOG, URUN),
eski adres yönlendirmeleri (ALTYAPI, rota dili), Türkiye sunucusunun alınması (sahip). G günü bunların
ölçülmüş bitişinden sonra ilan edilir.

## 9. Açık kalanlar

- ALT-247 §10 ölçümlerinin hiçbiri yapılmadı; kesinti süresi bilinmiyor.
- DNS sağlayıcısındaki mevcut TTL değeri belgelerde yok; ölçülecek.
- ALT-252 kapasite hesabı depoya belge olarak yazılmadı; kart notundaki sonuç: yaklaşık 13 GB kullanım, 16 GB
  sunucuya sığar, UnoPIM ayrı sunucuya önerildi.
- Yetim 42 depolama nesnesi için karar kartı yok; taşımadan önce açılmalı.
- Bakım kipi mekanizması (bölüm 1, şart 8): ALT-247 yazım dondurmasıyla tek mekanizma; yazan kart henüz yok.
- İki uygulama topolojisi (bölüm 0, ALT-260 K16) önizlemede denenmedi; Dalga 0'da denenir.
- Vercel hesabının bugünkü durumu ve canlı `categories.image_url` değerleri salt okuma ile ölçülecek.
- `order-housekeeping` ve `admin-iyzico-reconcile` adres türetmesi EDGE'ye bildirilecek.
- Design projesinin kapanış tarihi 14 Aralık; içerik ve görsellerin kalıcı depoya alınması geçişten önce bitmeli
  (`docs/defter/yeni-site-gecis.md`).
