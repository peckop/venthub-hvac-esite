# STS-48 plan: siteden gelen talep, KVKK kapanışı (imha, misafir silme, aydınlatma sürümü)
Kanban: STS-48

Kanban: STS-48. Yöneten cetvel: docs/standards/data-governance (skill) ve edge-function-security-standard.md; ek cetvel yok. Tarih 22 Aralık 2026. Durum: TASLAK, karar ister (aşağıda 3 madde), migration yerelde hazırlanır, birleştirme yok.
ÖNCEKİ ÇALIŞMA: Kanban/git/docs tarandı; depoda `satis_talep` için imha, misafir silme ve sunucu tarafı aydınlatma sürümü doğrulaması YOK (araştırma 22 Aralık). Emsaller: `rec294_rate_limits_saklama_suresi` (günlük pg_cron temizliği + guard), `anonymize_user_personal_data` (auth kullanıcısına bağlı, misafiri kapsamaz), `quote-request-guest` sabit `AYDINLATMA_SURUMU`.

## 1. Neden
`satis_talep` kişisel veri tutar (ad, e-posta, telefon, firma, serbest metin). #3240 `saklama_bitis` yazar ama onu uygulayan iş yok; uç yayına alınırsa veri süresiz kalır. Plan v4 §5: gönderim, bu kapanış bitmeden açılmaz.

## 2. Parçalar
### 2a. Saklama imhası (önerim: SİL)
`public.satis_talep_imha(p_parti int default 500) returns int`: `saklama_bitis < now()` satırlarını en çok `p_parti` kadar siler, silinen sayıyı döner. SECURITY DEFINER, `search_path = ''`, EXECUTE yalnız `service_role` (public/anon/authenticated'dan alınır; anon-definer envanterine eklenir). `pg_cron` günlük (öneri `23 3 * * *`), guard'lı (cron yoksa uyarı, migration düşmez; rec294 kalıbı), her koşum tek parti, eşzamanlı koşuma karşı `for update skip locked`.
SİL mi ANONİMLEŞTİR mi: SİL öneriyorum. Gerekçe: veri azaltma ilkesi; kayıt henüz tekliften türetilmiyor (bağ kolonu yok); anonimleştirme NOT NULL/CHECK yüzünden sabit değer ister ve satır sayısını şişirir. Bedel: bildirim durumu izi ve kayıt kalmaz, geri alınamaz. Sayısal iz için imha işlevi sayıyı `admin_audit_log`a değil, çağıran koşuma döner (kişisel veri içermez).
Saklama süresi (24 ay) bu işin konusu değil; ayardan okunur, imha yalnız `saklama_bitis`e bakar.

### 2b. Misafir silme (önerim: yönetici üzerinden)
Kimliksiz ziyaretçinin "kaydımı sil" demesini doğrulamanın güvenli yolu yok (depoda emsal yok; e-posta ya da referans eşleşmesi kimlik kanıtı değil). İlk aşamada: ziyaretçi KVKK başvuru yolundan (mevcut `data_subject_requests` kalıbı) iletişim kurar; yönetici `public.satis_talep_sil_iletisim(p_eposta text, p_telefon text)` ile (service_role) eşleşen kayıtları siler. Ziyaretçi tarafı otomatik silme akışı BU PR'da yok (ayrı karar). Bekçi: işlev anon'a kapalı, tek başına eposta/telefon boş çağrılmaz (ikisi de boşsa hata).

### 2c. Aydınlatma sürümü: tek kaynak
Bugün `satis-talep-guest` sürümü istemciden alıyor ve yalnız biçimini denetliyor; "x" gönderen de "onayladı" diye kaydedilir. Öneri: `supabase/functions/_shared/aydinlatma.ts` içinde `YURURLUKTEKI_SURUMLER` kümesi; `quote-request-guest` ile `satis-talep-guest` bu kümeyi kullanır (sunucu kümede olmayan sürümü reddeder ya da yürürlükteki son sürümü yazar); bağ testi: site istemcisi (PR-D) ve iki uç aynı sabite bakar, KVKK metni değişince sürüm bilinçli yükselir. `quote-request-guest` dosyasına dokunmak mevcut ucu etkiler: bu parça AYRI küçük PR, ilk dilimde yalnız yeni ucun kendi kümesi.

### 2d. OPS düzeltmeleri (22 Aralık, planın parçası)
1. **Kiracı:** `satis_talep_sil_iletisim(p_tenant_id uuid, p_eposta text, p_telefon text, p_silme boolean default false)` kiracı parametresi ZORUNLU; her sorgu `tenant_id = p_tenant_id` ile sınırlı (kural 12); imha işlevi her kiracı için kendi `saklama_bitis`ine bakar (satır zaten kiracılı).
2. **Yanlış kişi koruması:** varsayılan KURU KİP: yalnız eşleşen satır sayısını döner, silmez; silme için `p_silme := true` açıkça verilir. E-posta ve telefon İKİSİ de verilirse ikisi birden eşleşmelidir (AND); yalnız biri verilirse sadece o eşleşir; ikisi de boşsa hata. Ortak şirket telefonu için uyarı: kuru kip çıktısı satır sayısı beklenenden büyükse yönetici silmeden önce kayıtları ayırt eder.
3. **Birikme:** imha koşumu süresi geçen satır kalmayana kadar döngüde parti keser (parti 500, koşum başına en çok 20 parti, yani 10.000 satır; bundan fazlası ertesi koşuma kalır ve günlükte "kalan>0" olarak görünür). Yazım tavanı saatte 300 olduğundan günde en çok 7.200 yeni satır; 10.000'lik koşum bunu karşılar.
4. **Görünürlük:** `public.satis_talep_imha_gunlugu (id, kosum_zamani timestamptz default now(), kiracisiz özet: silinen int, kalan int, parti_sayisi int)`: kişisel veri içermez; yazım yalnız imha işlevi (service_role), okuma yalnız yönetici (talep tablosuyla aynı alan yetkisi). "Hiç koşmadı" tespiti: son kayıt 36 saatten eski ise uyarı (STS-47 panelinde ya da gözcüde; bu PR'da yalnız veri; uyarı bağlama işi STS-47'ye yazılır).
5. **Yedekler:** satis_talep'in yedek kopyalarının ne kadar tutulduğu ÖLÇÜLMEDİ (Supabase proje yedek saklama ayarı bilinmiyor); aydınlatma metnine "silinen kayıtların yedek kopyaları yedekleme döngüsü boyunca (süre ölçülecek) tutulabilir" cümlesi girmeden önce süre ALTYAPI'dan ölçülür.
Canlı ölçüm (OPS, 22 Aralık): pg_cron 1.6.4 kurulu; `23 3 * * *` boş; `satis_talep` 0 satır.

## 3. Karar bekleyen üç madde (OPS)
1. İmha: SİL (önerim) ya da ANONİMLEŞTİR.
2. Misafir silme: yönetici üzerinden başlangıç (önerim) ya da ziyaretçiye e-posta doğrulamalı otomatik silme (yeni akış, ayrı tasarım).
3. Aydınlatma sürümü kümesi `quote-request-guest`'i de kapsasın mı (ayrı PR), yoksa yalnız yeni uç mu.

## 4. Test ve geri alma
Gerçek Postgres davranış testi (`sts46-satis-talep-pg.test.ts` yanına): süresi geçen satır silinir, güncel satır kalır, parti sınırı, ikinci çağrı kalanını siler, anon/authenticated EXECUTE reddi, boş çağrı hatası. Statik kapı: cron guard'ı (cron.schedule yalnız guard içinde; sabotajla kırmızı), anon-definer envanteri. Geri alma: `cron.unschedule` + işlev drop (`scripts/db/geri-alma/`); silinen veri geri gelmez.

## 5. Sıra ve kapı
Migration Recep onayıyla birleşir. Gönderimin (PR-D) açılması için imha işi canlıda VE koşmuş olmalı (`cron.job` kaydı ölçülür); misafir silme yolu belgelenmiş olmalı.
