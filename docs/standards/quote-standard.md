# Teklif Modülü Standardı — v2 (ERP semantiği)

> **KAYNAK/CETVEL**
> - `docs/standards/quote-standard.md` v0.1 (Q1–Q8 + QD ertelemeleri) — bu dosyanın öncülü
> - `docs/standards/dealer-network-standard.md` §5 (RFQ→Quote→Order, versiyonlama, onay eşiği)
> - `docs/standards/legal-compliance-standard.md` §3.6 (iki-kapı deseni: satır + değer kapısı)
> - `docs/standards/commerce-domain-map-standard.md` §5 (izinli köprüler)
> - T134-VH dış kaynak araştırması (Odoo/ERPNext/Dolibarr/Metasfresh/Axelor + PandaDoc/Proposify/DocuSign/SF-CPQ + deal-registration) — 12 maddelik otonom/config/kullanıcı karar tablosu
> - Recep kararları 2026-08-20 (ERP semantiği · hibrit kabul · eşik · müşteri portalı · pasif ürün · V1.1 köprü · V2 LLM kuyruğu)
>
> **Cetvel durumu:** v0.1 CANLI ve bu belge onu **değiştirir**; v0.1'in Q1/Q3/Q5 çekirdeği korunur,
> Q2/Q4/Q6/Q8 yeniden yazılır. Karne tazeliği: veri modeli ve RLS **2026-08-20'de prod'dan ölçüldü**.
>
> **Bekçi:** INV-QUOTE-1 (mevcut, `quote-machine-ssot.test.ts`) → **INV-QUOTE-2** ile genişler (§15).
>
> **Durum:** v2 TASARIM — uygulama Recep onayına bağlı. Şema değişikliği **tek migration** (§16).

## 0) v1 nereye çarptı, v2 niçin var

v0.1 bir **RFQ** cetveliydi: teklifi müşteri ister, admin fiyatlar. Recep'in 2026-08-20
kararıyla model **ERP semantiğine** döndü: **teklifi satıcı hazırlar.** Bu, tek bir alan
eklemesi değil; giriş noktasını, durum makinesini, RLS'i ve müşteri yüzünü birlikte değiştirir.

Aşağıdaki §1 bu değişimin **bugünkü canlı davranışla nerede çeliştiğini** ölçümle sayar —
çünkü bu cetvelin en pahalı hatası, "yazdık sanmak" olur.

## 1) ÇELİŞEN-MEVCUT — bugün canlı olan ve v2 ile çelişen her şey (ölçüldü)

Tümü 2026-08-20'de **prod şemasından / prod politikalarından / master kodundan** okundu.
"Ölçemedim" işaretleri korunmuştur.

| # | Bugün canlı olan | Ölçüm | v2 kararı | Çelişkinin sınıfı |
|---|---|---|---|---|
| Ç1 | **Admin bir teklif OLUŞTURAMAZ** | `venthub_quotes` üzerinde INSERT politikası tek: `quotes_insert_own_requested` (`user_id = auth.uid()` **ve** `status='requested'`). Admin INSERT politikası **YOK** | Satıcı `draft` teklif açar | **Yapısal imkânsızlık** — eksik yetenek, bozuk yetenek değil |
| Ç2 | **Admin bir kalem EKLEYEMEZ** | `quote_items_insert_own_requested` aynı desende; admin için yalnız UPDATE var | Satıcı kalem ekler/çıkarır | Yapısal imkânsızlık |
| Ç3 | Giriş kapıları yalnız müşteri | `venthub_quotes_source_check` = `pdp \| cart \| project` — satıcı-başlatmalı kaynak **yok** | `admin` kaynağı eklenir | Kısıt, yeni akışı reddeder |
| Ç4 | Durum makinesi 5 durumlu, `draft` yok | `venthub_quotes_status_check` = requested/quoted/accepted/rejected/expired; tetik `enforce_quote_status_transition` aynı haritayı zorlar | §4'teki genişletilmiş makine | Cetvel + tetik + kısıt üçü birden |
| Ç5 | **Revizyon kavramı yok** | `venthub_quotes` kolonları: id, user_id, source, source_project_id, status, tenant_id, created_at, updated_at, request_email_sent_at. `revision_no` / `amended_from` **yok** | Amend zinciri (§5) | Eksik veri modeli |
| Ç6 | **Kabul kanıtı tutulmuyor** | Kabul yalnız `status='accepted'` yazımıdır; damga/IP/kanal/beyan-sürümü kolonu yok | Kanıt seti zorunlu (§7) | Hukuki ispat boşluğu |
| Ç7 | **Süre başlıkta değil, KALEMDE** | `venthub_quote_items.valid_until` (nullable); `venthub_quotes`'ta süre kolonu yok | Süre belge düzeyine taşınır | Yanlış katman |
| Ç8 | Başlıkta **toplam ve para birimi yok** | Toplam kolonu yok; `currency` kalem düzeyinde ve nullable | Başlıkta para birimi zorunlu | INV-CURRENCY-1 ile gerilim |
| Ç9 | Otomatik expiry **yok** | Cetvel Q2 "v1'de otomatik cron yok" diyor; ölçüm doğruluyor | Çift kapı (§6) | Bilinçli boşluk, artık kapanıyor |
| Ç10 | Q6: "Talebiniz alındı" e-postası **bilinçli YOK** | Oysa `request_email_sent_at` kolonu **CANLI** (T068 ile geldi) | Q6 bayat; iletim §12'de yeniden yazılır | **Cetvel gerçeğin gerisinde** |
| Ç11 | Q8: PDF **kapsam dışı** | — | PDF + iletim zorunlu (§12) | Kapsam kararı değişti |
| Ç12 | Müşteri kabul politikası dar | `quotes_update_customer_decision`: `quoted` → `accepted\|rejected`, sahip. Revizyon bağı, süre kontrolü, beyan sürümü **yok** | Politika **geri alınmaz, sertleştirilir** (§7) | Kapı var ama değer kapısı yok |
| Ç13 | Katalog-dışı kalem = serbest metin | `venthub_quote_items.product_id` **nullable**, FK `ON DELETE SET NULL` | Katalog-dışı kalem = **pasif ürün kaydı** (§3.2) | Model değişikliği |
| Ç14 | Modül üretimde **hiç kullanılmadı** | `venthub_quotes` **0 satır**, `venthub_quote_items` **0 satır** (08-19 ve 08-20 ölçümü) | Göç yükü sıfır — şema serbestçe düzeltilir | Fırsat, kusur değil |

**Ç1+Ç2 birlikte okunmalı:** bugün satıcı-hazırlamalı teklif **UI eksikliği değil, RLS
düzeyinde imkânsızlık**. "Admin ekranı yazalım" demek yetmez; politika gelmeden ekran
sessizce boş döner — bu deponun tekrar eden *yetkisi yok yerine veri yok* sınıfı.

**Ç10 ayrıca bir ders:** cetvel, kendi kapsam-dışı ilanını canlı koda karşı denetlemiyordu.
v2 bu yüzden §14'teki her kesimi **ölçülebilir bitiş kriteriyle** yazar.

## 2) Kavram katmanı — Satış Projesi, Teklif, Muhatap

v0.1 iki kavram tanıyordu: **Proje** (müşterinin yaşayan listesi) ve **Teklif** (dondurulmuş
ticari nesne). Q1 aynen korunur. v2 **üçüncü** bir kavram ekler ve bunun sebebi ölçülmüş bir
**endüstri boşluğudur**.

**Satış Projesi (saha)** — bir inşaat/tesis işi. Birden çok **muhatap** aynı saha için ayrı
ayrı teklif ister: işveren, ana yüklenici, alt yüklenici, kiracı. T134 araştırması iki
bağımsız kaynakla ölçtü: bu senaryonun yerleşik desteği **hiçbir ürün ailesinde yok**
(Dolibarr'da proje tek-muhatap kilidi; talep #13524 yıllardır açık, "most companies need it").
Procore hattında da baskın model "tek ihale sahibi, çoklu bidder" — bizim ihtiyacımızın tersi.

Bu yüzden Satış Projesi **VentHub'ın özgün cetvel alanıdır** ve şu kurallarla tanımlanır:

1. **Satış Projesi ≠ `user_projects`.** `user_projects` müşterinin kendi BOM listesidir
   (Q1). Satış Projesi **satıcı tarafının** sahayı temsil eden CRM nesnesidir. İkisi
   karıştırılmaz; bağ kurulacaksa yönü satıcıdan müşteriye doğrudur ve izlenebilirliktir.
2. **Muhatap rolü zorunludur.** Bir teklif bir Satış Projesine bağlanıyorsa muhatabın rolü
   yazılır. Rolsüz bağ kurulamaz — çünkü çakışma uyarısı (§9) ve fiyat tutarlılığı bu role
   dayanır. **Rol listesi (kapalı, beş değer; 2026-12-15, STS-38):**

   | Değer | TR | EN |
   |---|---|---|
   | `isveren` | İşveren | Employer |
   | `muteahhit` | Müteahhit | Contractor |
   | `mekanik` | Mekanik firma | Mechanical contractor |
   | `musavir` | Müşavir | Consultant |
   | `isletmeci` | İşletmeci | Operator |

   Kaynak: Vitrin-ERP prototipi `satis/templates/_kart/proje.js:15` (`ROL`) ve sözlük
   `pj.rol-*` anahtarları. Önceki dört değerli liste (`isveren` / `ana_yuklenici` /
   `alt_yuklenici` / `kiraci`) hiçbir kodda ya da DB kısıtında kullanılmadı ve bu listeyle
   **değiştirildi**; eski değerden yeniye eşleme yoktur. DB `party_role` CHECK'i (ERP-2a) bu
   listeden kurulur.
3. **⭐ ÇATI GÖRÜNMEZ.** Her muhatap **yalnız kendi teklifini** görür; Satış Projesinin
   varlığını, diğer muhatapları, onların fiyatlarını **asla** göremez. Bu bir yüzey kararı
   değil **RLS şartıdır** — sızması ticari felakettir (aynı sahada rakip tarafların fiyatı).
4. Satış Projesi **isteğe bağlıdır.** Projesiz tek seferlik teklif tam yetkili bir tekliftir;
   proje bağı yalnız çoklu-taraf senaryosunu ve çakışma uyarısını açar.

> **Sınır — bu cetvelin yazmadığı:** Satış Projesi nesnesinin CRM tarafındaki tam alan seti
> (aşama, tahmini bütçe, sorumlu temsilci) **T130 CRM tasarımının işidir**. Burada yalnız
> teklifle kesişen üç şey bağlanır: kimlik, muhatap rolü, RLS izolasyonu.

## 2.5) Muhatap kimliği — **hesapsız teklif OLUR, kimliksiz teklif OLMAZ**

Recep kararı (08-20), iki cümlede ve bu cetvelin en sert ayrımlarından biri:

1. *"Müşterinin teklif sürecinde olabilmesi için cari/iletişim/isim bilgileri sistemde girili
   olmalı — kimliksiz birine teklif iletilemez."*
2. *"Kişinin teklifini ONAYLAYABİLMESİ veya TAKİP EDEBİLMESİ için sisteme KAYIT olması gerekir."*

Buradan **iki ayrı eksen** çıkar ve karıştırılmaları v1'in en pahalı hatası olurdu:

| Eksen | Şart | Niçin |
|---|---|---|
| **Kimlik** (teklifin var olabilmesi) | isim + e-posta + telefon **zorunlu** | Kime teklif verildiği belgede yazmalı; ERP'de muhatapsız belge yoktur |
| **Hesap** (teklifin onaylanabilmesi/takip edilebilmesi) | `user_id` dolu | Kabul hukuki bir eylemdir (§7.1); kimin kabul ettiği kimliklenmiş bir oturuma bağlanmalı |

**Sonuç — prospect (hesapsız cari) teklifi:**

- `venthub_quotes.user_id` **NULLABLE** olur. Satıcı, hesabı olmayan bir muhatap için teklif
  hazırlayıp e-postayla iletebilir. Bu **RFQ yolunun tersi** bir giriştir ve §4'teki `draft`
  girişinin doğal genişlemesidir.
- İletilen jeton-linki **yalnız GÖRÜNTÜLEMEdir**: PDF/özet açılır, **kabul aksiyonu taşımaz**.
  Kabul etmek isteyen kayıt olur; **aynı e-posta** ile açılan hesap teklifle eşleşir (`user_id`
  dolar), ondan sonra §7.2'nin değer kapısından geçerek kabul edebilir.
- ⭐ **Kapı DB'dedir, ekranda değil.** `user_id IS NULL` iken durum makinesi **onay yönüne
  geçemez**: `quoted → accepted` ve `accepted → converted` geçişleri `enforce_quote_status_transition`
  içinde reddedilir. Jeton-linkinden kabul düğmesini kaldırmak bir yüzey kararıdır ve **tek
  başına sayılmaz** — bu belgenin §6'da yazdığı "üçüncü kapı" kuralının aynısı.

> **Bu kilit bir bulgunun kökten panzehiridir.** T134 ölçümünde şunu kanıtlamıştım: §3.3 ile
> admin INSERT politikası açıldığında, giriş-durumu kilidi olmasa admin bir belgeyi doğrudan
> `converted` yazabilirdi (R8 onu `draft` ile kapatır). `user_id` kilidi ikinci ve bağımsız
> bir kapıdır: belge doğru durumdan başlasa bile, **muhatabı hesapsızken** kabul/dönüşüm
> yönüne yürüyemez.

### 2.5.1 Karar OPS-817 (22 Aralık 2026) — hesapsız kabul: bağlantı + 6 haneli kod

Yukarıdaki iki ilkeden **ikincisi güncellendi**: müşteri, teklifi **üye olmadan** onaylayabilir. Kanal: e-postayla
iletilen bağlantı (belirteç) **ve** teklifin kayıtlı e-postasına gönderilen **6 haneli tek kullanımlık kod**. Kimlik ekseni
(isim + e-posta + telefon zorunlu) **aynen kalır**; hesap ekseni **kabul için** düşer, takip için kalır.
Kod **ekrana yazılmaz** ve adresi çağıran vermez (sunucu `contact_email`'den okur). Şirket kurulana dek kod kanalı **e-postadır**; SMS yalnız
kanal TİPİdir (`KodKanali`), SMS uygulaması yoktur ve yazılmayacaktır.
Yukarıdaki "bağlantı yalnız GÖRÜNTÜLEMEdir" ve "`user_id IS NULL` iken onay yönüne geçemez" cümleleri bu karardan
sonra **yalnız bağlantı + kod yolu dışında** geçerlidir. Değişmezler (plan: teklif okuma sağlayıcısı, B1–B12):

- **Kanıt değişmezdir:** kabul bir kez yazılır (beyan sürümü, istek IP'si, sunucu damgası, kabul edilen `revision_no`, kod özeti);
  sonradan güncellenemez, silinemez. Koşullu tek UPDATE yarışı kapatır (aynı anda iki kabul/ret: biri kazanır).
- **Kod zorunludur;** belirteç tek başına yalnız **görüntüleme** sağlar. Ret ve değişiklik isteği de kod ister.
- **Süresi geçen ya da yenisi çıkan (`superseded_by`) teklif kabul edilemez;** toplam, kabul anında `revision_no` + durumla
  karşılaştırılır (müşterinin gördüğü tutar ile kabul edilen tutar aynı revizyondur).
- **Okuyamayan reddeder:** sağlayıcı kaydı okuyamazsa (hata, boş sonuç, uyuşmayan kiracı) kabul açılmaz; "belki" yoktur.
- **Kapı veritabanındadır, ekranda değil:** yazma yalnız sunucu yolundan (service_role, `anon` yüzeyi yok); kümülatif deneme
  kilidi ve sunucu tarafı IP kaynağı ile korunur. İstemci hiçbir kanaldan `accepted` yazamaz (D1, STS-55: `quotes_update`
  WITH CHECK'ten kabul dalı kalktı; müşteri yalnız `rejected` yazabilir).
- `enforce_quote_status_transition` muhatap kilidi bu yolun **yeni kanalı dışında** değişmez; kanal ayrımı D2 migration'ında
  yazılır (ayrı onay ve Recep kapısı).

**D2 uygulaması (STS-61, TASLAK: migration `20261223200000_sts61_teklif_kabul_belirtec_kanit.sql`; Recep onayı ve Edge ucu bekleniyor).**

- **Muhatap kilidi kanal adına değil KANIT SATIRINA bağlıdır.** Hesapsız `accepted` yalnız şu satır varken geçer: `teklif_kabul_kaniti`'nde
  `eylem = 'kabul'`, aynı `quote_id` + `tenant_id` + `revision_no = accepted_revision_no`, kanıttaki KDV hariç toplam, para birimi ve alıcı türü
  teklifle aynı, kanıt maskelenmemiş, `accept_channel = 'link_code'`, `accepted_at` dolu, `buyer_kind` dolu. Bir amaç için verilen kod başka
  amaçta geçmez: **istek ya da ret kodu kabul kilidini açmaz**. Karşılaştırmalar `is distinct from` ile yazılır (NULL `accepted_revision_no`
  ya da NULL alan kapıyı geçirmez). `converted` bu yoldaki kabullerde kapalı kalır.
- **Kapı `user_id`'nin şimdiki değerine bakmaz.** Kanıt şartı `old.user_id is null` **ya da** `new.user_id is null` **ya da** kanal `link_code`
  iken aranır; dolu `user_id` boşaltılamaz; kabul/dönüşüm yazılırken `user_id` aynı güncellemede değiştirilemez. Ek teyit gerekiyorsa
  (`teyit_gerekli`) kabul, `accept_confirmed_at` (kanıt damgasından sonra) VE `accept_confirmed_by` dolu olmadıkça `user_id`'den bağımsız geçmez.
- **Kabul sonrası dondurma:** `accepted` iken `accept_channel`, `accepted_revision_no`, `accepted_at`, `total_amount` ve `currency` değişemez
  (`accepted → accepted` ve `accepted → converted` güncellemelerinde; `accept_ip` temizliği hariç). `converted`, eski kanal `link_code` ise ya da
  teklifin kabul kanıtı varsa reddedilir. `revision_no`/`total_amount`'ın `quoted` sonrası dondurulması revizyon akışını etkiler ve BU kapsamda
  YAPILMAZ (ayrı kart).
- **Süre/sürüm kapısı her çağıran için** (admin ve `service_role` dahil): `accepted` yazımında `superseded_by is null`,
  `valid_until >= now()` (tek yerde: `teklif_suresi_doldu`) ve `accepted_revision_no = revision_no` (NULL reddedilir).
- **Kanıt değişmezdir:** UPDATE/DELETE/TRUNCATE tetikle reddedilir; `service_role` kanıt tablosunda yalnız SELECT (yazım yalnız
  `teklif_kabul_eylem_kaydet` DEFINER fonksiyonundan). Kanıt, belirtecine (belirteç, kiracı, teklif, revizyon) bileşik bağlıdır. Tek çıkış yolu
  `teklif_kabul_kaniti_maskele(kiracı, teklif, neden, aktör)`: kişisel alanları maskeler, satırı silmez, aynı işlemde kod satırlarını siler,
  hesapsız kabulde `accept_ip`'yi temizler ve `admin_audit_log`'a yazar; teklif `quoted` iken reddeder. İletişim alanları (`contact_*`) kapsam
  dışıdır (ayrı kart). Bir revizyon için tek karar (kabul ya da ret) kısmi tekil dizinle kapanır; değişiklik isteği çoğul olabilir.
- **Kanıt alanları:** istek IP'si (sunucu verir; geçersizse kabul reddedilir, yedek değer yok), sunucu damgası, kabul edilen `revision_no`, kod
  özeti, kod gönderilen adres ve kanal, kabul eden ad/unvan, işaretlenen onaylar, ön bilgilendirme/beyan sürümü + özeti, kalem + toplam özeti
  (sunucu hesaplar), KDV hariç toplam + para birimi, alıcı türü anlık görüntüsü.
- **Belirteç ve kod:** yalnız sunucu sırrıyla HMAC özetleri saklanır (düz değer ve sır veritabanına girmez); (teklif, revizyon) başına tek aktif
  belirteç; belirteç başına KÜMÜLATİF yanlış deneme (yeni kod sayacı sıfırlamaz) ve eşikte belirteç iptali; yanlış deneme, gönderim sayısı ve
  son gönderim zamanı yeni belirtece DEVREDİLİR (yenileme sayacı sıfırlamaz), (teklif, revizyon) başına en çok 5 belirteç, eşikte kilitlenen
  revizyon otomatik yeni belirteç ALAMAZ (`kilitli`; açma yolu ayrı karttır); revizyonda karar kanıtı (kabul/ret) varsa belirteç ve kod
  verilmez (`karar_verilmis`); kod yalnız e-posta kanalıyla gider; kod/eylem fonksiyonları kiracıyı alır ve belirtecin kiracısıyla karşılaştırır;
  kilit sırası her yolda önce teklif, sonra belirteç; gönderim sayısı ve aralığı sınırlı;
  doğrulama fonksiyonu yanlış kodda hata fırlatmaz (RAISE sayacı geri sarardı), sonuç döner. Kullanılan kod satırı silinir. Sayısal sınırlar
  (kod ömrü 10 dk, yanlış eşiği 5, gönderim en çok 5, aralık 60 sn) `teklif_kabul_sinir` içindedir ve **öneridir**; resmi dayanağı yoktur.
- **Tutar KDV HARİÇtir:** `total_amount` KDV hariç toplamdır (`stamp_quote_published`). Kanıt KDV hariç toplamı yazar; ekranda tutar yalnız toplamlar
  bölümünde ("Ara toplam") görünür, kabul formunda ayrıca yazılmaz (prototip; STS-144). Kabul açılmadan önce MEVZUAT tutarın formda ayrıca
  yazılmasını isterse ÖNCE prototipe eklenir, sonra siteye. 409 bu tutarla karşılaştırılır (iletide "güncel KDV hariç toplam" yazar). KDV'li tutarın kabulünün hukuki geçerliliğini MEVZUAT doğrulayacak; doğrulanmazsa KDV yayımda dondurulur (A seçeneği).
- **`buyer_kind` (tuketici/ticari)** NULLABLE eklenir; şart yayıma DEĞİL hesapsız kabule konur (NULL ise kabul reddedilir). Yayım şartı ayrı migration.
- **Yüksek tutar ek teyit eşiği: DEĞER KARAR BEKLİYOR.** Kod `firma_ayar('teklif')` içindeki `kabul_ek_teyit_esigi` ve
  `kabul_ek_teyit_para_birimi` anahtarlarını okur; tanımsızsa ya da para birimi uyuşmuyorsa FAIL-CLOSED: kabul `beklemede` kalır (teklif
  `quoted`, kanıt `teyit_gerekli`; §7.3 satıcı teyidi ikinci anahtar). Migration değer yazmaz.
- **Kanıt saklama süresi:** karar bekliyor (`legal-compliance-standard.md`); süre uydurulmadı, silme yazılmadı. Hesap silme: kanıt satırı
  `venthub_quotes`'a RESTRICT bağlıdır; sahiplenilen teklifte hesap silme bu bağda durur, çıkış yolu maskeleme fonksiyonudur (silme akışının
  onu çağırması ayrı kart).
- **Kapsam dışı (ayrı kart):** Edge uçları, SMS uygulaması, `converted` geçişi, yayım şartı (`buyer_kind`), sahiplenmede `email_confirmed_at`
  şartı, hukuki metinler, ret/istek ekranının kod adımı.

**Eşleşme kuralı — e-posta tekilliği.** Hesap açılışında teklifle eşleşme `contact_email`
üzerinden yapılır ve **tenant kapsamında** çalışır. Eşleşme **otomatik doldurma değil,
sahiplenmedir**: `user_id` bir kez dolar, geri alınmaz (satıcı iptali ayrı eksendir).

**Sınır — bu cetvelin yazmadığı:** cari kartın CRM tarafındaki tam alan seti (vergi no, adres,
ödeme koşulu) **T130'un işidir**. Burada yalnız teklifin var olabilmesi için gereken üçlü
bağlanır: isim, e-posta, telefon.

## 3) Veri modeli v2

### 3.1 Başlık (`venthub_quotes`) — eklenecek alanlar

| Alan | Tip | Niçin | Kaynak |
|---|---|---|---|
| `quote_no` | text, benzersiz | Belge numarası; PDF ve müşteri iletişimi ondan konuşur | ERP normu |
| `revision_no` | int, NOT NULL, default 1 | Amend zinciri (§5) | ERPNext amend |
| `amended_from` | uuid → `venthub_quotes(id)` | Bir önceki revizyon | ERPNext amend |
| `root_quote_id` | uuid → `venthub_quotes(id)` | Zincir başı; portalda gruplama | türetildi |
| `superseded_by` | uuid → `venthub_quotes(id)` | Yerine geçen revizyon; **NULL = güncel** | türetildi |
| `valid_until` | timestamptz | Belge düzeyinde süre (Ç7) | Odoo/PandaDoc |
| `currency` | char(3), **NULLABLE** (şart tetikte) | Para birimi **türetilmez** | INV-CURRENCY-1 |
| `total_amount` | numeric | Belge toplamı (kalemlerden türetilir, snapshot'lanır) | fatura hattı |
| `user_id` | uuid → `auth.users`, **NULLABLE** | Hesapsız (prospect) muhatap; hesap açılınca dolar (§2.5) | Recep 08-20 |
| `contact_name` · `contact_email` · `contact_phone` | text, **NOT NULL** | Kimlik üçlüsü; kimliksiz teklif olmaz (§2.5) | Recep 08-20 |
| `sales_project_id` | uuid, nullable | Satış Projesi bağı (§2) | özgün |
| `party_role` | text, nullable | Muhatap rolü; proje bağı varsa NOT NULL | özgün |
| `sent_at` | timestamptz | İletim damgası (§12) | — |
| `accepted_at` · `accept_channel` · `accept_ip` · `accept_declaration_version` · `accept_evidence_ref` · `accept_recorded_by` · `accepted_revision_no` | — | Kabul kanıt seti (§7) | Dolibarr alan seti |
| `accept_confirmed_at` · `accept_confirmed_by` | — | Eşik aşıldığında satıcı teyidi (§7.3) | SF CPQ / ERPNext Authorization Rule |
| `cancelled_at` · `cancel_reason` | — | Satıcı iptali | — |
| `converted_order_id` | uuid → `venthub_orders(id)`, **UNIQUE** | Köprü (§10); tekillik şema kısıtıyla | T105 ölçümü |

### 3.2 Kalem (`venthub_quote_items`) ve **katalog-dışı kalem**

Recep kararı: katalog-dışı kalem **serbest metin değil, pasif ürün kaydıdır.**

**Ölçüm — bunun için yeni kolon GEREKMİYOR:** `products.status` bugün zaten
`active | draft | archived` değerlerini taşıyor ve **varsayılanı `draft`**. Vitrin sorguları
`product.service.ts` içinde altı yerde `status='active'` ile süzüyor. Yani "vitrine çıkmayan
ürün" **bugün mevcut bir yetenektir**; kompozördeki *hızlı pasif ürün kaydı* eylemi
`status='draft'` bir `products` satırı yaratır, kalem ona bağlanır.

Bunun üç sonucu var:
1. `venthub_quote_items.product_id` artık **NOT NULL** olabilir — her kalemin gerçek bir
   ürün kimliği olur.
2. **T105'in sert engeli çözülür.** Köprü raporunda "serbest-metin kalem sipariş kalemine
   dönüşemez, çünkü `venthub_order_items.product_id` NOT NULL" demiştim ve dönüşümü
   bloklamayı önermiştim. Pasif ürün kararı o engeli **ortadan kaldırır**; blok kuralına
   artık gerek yoktur.
3. ⚠ **Yeni tehlike, adıyla:** vitrin süzmesi tek bir kapıda değil, **sorgu başına**
   tekrarlanıyor (altı yer). Pasif ürünler çoğaldıkça, süzmeyi unutan yeni bir sorgu
   katalog-dışı kalemleri vitrine sızdırır. Bunu §15/R7 ölçer.

Kalem tarafına eklenecekler: `line_no` (sıra), `discount_rate`, `tax_rate`, `line_total`,
ve `group_label` (bina/kat/faz — dealer-network §5'in grup kavramı). Bundle/kit **v2 kapsamı
dışıdır** (§14). Müşterinin seçim ekranında girdiği bilgi için `selection_context` kolonu ayrıdır
ve küçük, bağımsız bir migration'dır (§3.2.1).

### 3.2.1 Kalem seçim bağlamı — `selection_context` (STS-3)

> **DURUM (14 Aralık 2026): migration, zod şeması ve istemci sözleşmesi PR-1'de (migration Recep onayıyla birleşir);
> Edge okuması ve yazımı HEDEF (PR-2, migration prod'a uygulandıktan sonra).** "Edge … yazar/doğrular" diyen cümleler
> PR-2'nin varacağı yeri tarif eder.

Müşteri teklif isterken seçim ekranında debi, basınç, yöntem, hız kademesi ve hat girer; mühendis
teklifi bu kayda bakarak kontrol eder. Kayıt kalemle birlikte `venthub_quote_items.selection_context`
(**jsonb, NULL'lanabilir**) kolonunda saklanır. Ayrı tablo seçilmedi (dört politika, tetik ve yeni
tablo ister; yeni-site-standard K1: mevcut tablo genişletilir); yalnız uygulama katmanında tutmak
saklamaz. Karar: OPS yönü onayladı, 14 Aralık 2026.

**Alanlar (sürüm 1).** Her anahtar kayıtta bulunur; boşluk açıkça `null` yazılır.

| Anahtar | Kural | Anlam |
|---|---|---|
| `surum` | sayı `1` | Şema sürümü. Yeni sürüm kendi migration'ını ister |
| `yontem` | `egri` · `debi` · `maks_debi` · `girilmedi` | Seçimin nasıl yapıldığı |
| `debiM3h` | sayı `> 0` ya da `null` | Girilen debi, m³/h |
| `basincPa` | sayı `>= 0` ya da `null` | Girilen/hesaplanan basınç kaybı, Pa |
| `kademe` | 1–40 karakter dize ya da `null`; HTML-özel karakter (`<` `>` `&` `"` `'` ve ters tırnak), kontrol karakteri ve eşsiz vekil içermez | Seçilen hız kademesinin adı. **Katalogdaki fan eğrisi verisinden gelen ad** (`fanEgrisi.ts` `k.ad`); kapalı liste kurulamaz, bu yüzden uzunluk ve karakter kümesi sınırlıdır. Bu sınır şablon güvenliğinin yerini tutmaz (aşağıda "Şablon kuralı") |
| `calismaNoktasi` | `{ q, p }` iki sayı ya da `null` | Fan eğrisi ile sistem eğrisinin kesişimi: debi (m³/h), basınç (Pa) |
| `hat` | `{ elemanlar, emniyetYuzde }` ya da `null` | Hat parçaları (kapalı liste: `kanal` + DS `ELEMAN_PA` kimlikleri, en çok 32) ve emniyet payı (yüzde) |
| `hukum` | `buyuk` · `yeter` · `sinirda` · `yetmez` · `yok` ya da `null` | `fanEgrisi.hukum()` çıktısı; `yok` = kesişim yok |
| `kaydedildi` | ISO-8601 dize | Seçimin yapıldığı an (tarayıcı saati) |

**Yöntem tutarlılığı.** `egri`: `debiM3h` ve `basincPa` dolu; `calismaNoktasi` dolu **ya da** boş ve
`hukum = 'yok'` (eğri sistem eğrisini kesmedi: gerçek girdidir, geçerlidir). `debi` ve `maks_debi`:
`debiM3h` dolu (ikisi de debiye dayanan seçimdir; debisiz kayıt `girilmedi` olurdu) ve `basincPa` boş.
`girilmedi`: `debiM3h`, `basincPa`, `calismaNoktasi`, `hat`, `hukum` boş.

**Kademe adı karakter kümesi.** Reddedilenler: HTML'de özel anlamı olanlar (`<`, `>`, `&`, `"`, `'`, ters tırnak), kontrol
karakterleri (U+0000–U+001F ve U+007F–U+009F) ve eşsiz vekil (lone surrogate). Zod hepsini reddeder. DB CHECK, NUL ve eşsiz vekil
hariç hepsini reddeder; ikisi jsonb **girişinde** zaten düşer (`unsupported Unicode escape sequence`, `invalid input syntax for
type json`) ve kısıta ulaşmaz. CHECK sınıfı `[:cntrl:]` değil açık aralıktır (`[\x01-\x1f\x7f-\x9f]`): `[:cntrl:]` ctype tanımına,
yani yerel ayara bağlıdır; kayıt her ortamda aynı kararı vermelidir (Postgres 17.4'te C yerel ayarında ve ICU tr-TR'de `[:cntrl:]`
aynı 64 kod noktasını eşledi, yani bugün fark yok; glibc ölçülmedi). Uzunluk kod noktası sayar (zod ve Postgres `char_length` aynı).

**Şablon kuralı.** Bu kaydı HTML e-postaya ya da PDF şablonuna basan **her şablon değeri kaçışlar** (kademe adı dahil). Karakter kümesi
sınırı derinlemesine savunmadır; kaçışın yerini tutmaz: ileride sınıfa girmeyen bir karakter ya da başka bir alan eklenirse tek koruma
şablondur.

**Zod ⟹ DB şartı jsonb girişi için de geçerlidir.** Zod'un kabul ettiği her kayıt DB'den de geçmek zorundadır; bu yalnız CHECK'i değil
jsonb **girişini** de kapsar: NUL ve eşsiz vekil içeren dize CHECK'e hiç varmadan jsonb'de düşer ve PostgREST kalem INSERT'ini reddeder
(ticari talep kaybolur). Bu yüzden zod bunları da reddeder.

**Anlamlar.**
- **Kolon `NULL` = kayıt yok** (eski teklif ya da bağlam taşımayan istek). `yontem = 'girilmedi'` başka
  şeydir: müşteri seçim ekranında bilerek değer girmeden teklif istedi. İkisi birbirinin yerine yazılmaz.
- Kayıt **istemci beyanıdır**: debi, basınç, hüküm ve `kaydedildi` tarayıcıdan gelir. Mühendis kontrol aracıdır;
  kanıt ya da fiyat girdisi değildir. Fiyat otoritesi tekliftir (Q3/R5); şema fiyat taşıyamaz (SIKI nesne).
- **Tekrar gönderimde ilk seçim korunur.** Edge'in çift gönderim damgası e-posta + sepet imzasıdır (10 dakika);
  aynı sepet farklı seçimle yeniden gelirse ikinci istek tekrar sayılır ve yeni bağlam yazılmaz. Bağlamı damgaya
  katmak çift gönderim korumasını fiilen kapatırdı; belgelenmiş ödünleşimdir.

**Yazım ve yetki.** Kolonu yazan tek yol Edge `quote-request-guest`'tir (`service_role`). `authenticated` rolüne bu kolon
için **INSERT/UPDATE hakkı verilmedi** (oturumlu yazar bugün yok; hak yalnız yüzeyi açardı); oturumlu yazım STS-15'te kendi
migration'ıyla gelir. Okuma: `authenticated` tablo düzeyinde SELECT sahibidir; oturumlu müşteri **kendi** kaleminin kaydını
okuyabilir (politika `tenant_id = jwt_tenant_id()` ve sahiplik). Misafir teklifler `user_id IS NULL` olduğundan müşteriye
görünmez. Kaydın müşteriye gösterilip gösterilmeyeceği Recep kararıdır; "gösterme" kararı çıkarsa çözüm arayüz değil
kolon düzeyinde SELECT daraltmasıdır ve ayrı iştir.

**Geçersiz kayıt teklifi düşürmez.** Edge bağlamı başlık yazımından ÖNCE doğrular; geçersizse `selection_context = NULL`
yazar, uyarı kaydeder ve teklifi reddetmez (tanısal bir alan satış talebini bloklamamalı). DB CHECK kısıtı bilerek
zod şemasından **gevşektir**: zod'un kabul ettiği her kayıt DB'den de geçer; fazla anahtar, hat parça kümesi ve parça
sayısı yalnız uygulamada denetlenir; DB tür, aralık, yöntem tutarlılığı, kademe karakter kümesi ve boyutu tutar. **Boyut ölçüsü:**
`octet_length(selection_context::text) <= 4096`, yani jsonb'nin METİN hâlinin UTF-8 baytı (`pg_column_size` değil: saklama biçimini ölçer ve sıkıştırmaya
bağlıdır; Postgres 17.4'te aynı jsonb bellekte 5644, tabloda saklanınca 128 bayt çıktı). jsonb metni `", "` ve `": "` ayraçlarıyla yazılır ve sayıları tam ondalık açar (`5e-324` 326 karakter), yani
`JSON.stringify` çıktısından uzundur. Zod'un geçirdiği en kötü kayıt bu ölçüde **2746 bayttır** (Postgres 17.4'te ölçüldü, 14 Aralık
2026; bütün alanlar dolu, 32 parçalık hat, 40 karakterlik 4 baytlık kademe, her sayı en çok hane tutan değerde); sınırın altındadır.

**Dağıtım sırası.** (1) Migration (`*_secim_baglami.sql`) Recep onayıyla birleşir ve prod'a uygulanır; (2) ondan SONRA Edge PR'ı
birleşir (kolon yokken `selection_context` gönderen Edge, kalem INSERT'ini "column not found" ile düşürürdü ve ticari
talep kaybolurdu); (3) tip dosyası (`src/types/database.types.ts`) ve şema tabanı tazelemesi merge saatine göre ayrıca
yapılır. Geri alma sırası tersidir: önce Edge, sonra migration.

**Bekçiler.** Üç doğrulayıcı (zod: `apps/site/lib/teklif/secim-baglami.ts`, Edge, migration CHECK) tek örnek kümesine
(`apps/site/lib/teklif/secim-baglami.ornekler.json`) bağlıdır. INV-SECIM-BAGLAMI-1
(`src/__tests__/conformance/secim-baglami.test.ts`): migration metni, CHECK dalları, NULL sarmalayıcısı, GRANT yokluğu, örnek↔dal
bağı. INV-SECIM-BAGLAMI-2 (`apps/site/lib/teklif/secim-baglami.test.ts`): zod şeması ↔ örnekler ↔ migration sabitleri.
Sözleşme anahtarı `selectionContext` (`MISAFIR_TEKLIF_KALEM_ALANLARI`, isteğe bağlı) INV-SOZLESME-TEKLIF-1 ile bağlıdır.

**Köprü.** Teklif kabul edilip taslak siparişe dönüşürken (§10, STS-9) bağlam sipariş kalemine kopyalanır; bu migration
sipariş tarafına dokunmaz.

### 3.3 RLS — v2 şartları

- **Ç1/Ç2 kapanır:** `venthub_quotes` ve `venthub_quote_items` için **admin INSERT**
  politikası gelir; admin yalnız `status='draft'` ile açabilir (giriş durumu kilidi).
- Müşteri INSERT politikası **korunur** (`requested`) — RFQ girişi yaşamaya devam eder (§4).
- Müşteri kabul politikası **geri alınmaz, sertleştirilir** (§7.2).
- **Satış Projesi izolasyonu:** muhatap yalnız kendi tekliflerini görür. `sales_project_id`
  üzerinden JOIN ile "aynı projedeki diğer teklifler" **müşteri yüzüne asla açılmaz**.
- **Prospect kapsamı (§2.5):** `user_id IS NULL` olan teklif **hiçbir müşteri politikasında**
  görünmez — sahiplik yüklemi (`user_id = auth.uid()`) NULL ile eşleşmez, bu yüzden hesapsız
  belge yalnız satıcı yüzünde yaşar. Jeton-linki bir RLS yolu **değildir**: belgeyi sunucu
  tarafında, yalnız okuma amaçlı üretir (§12) ve kabul aksiyonu taşımaz.
- Tüm politikalar `tenant_id = jwt_tenant_id()` kapsamında kalır (v0.1 Q3, T057 dersi).

### 3.4 Yazım yolu — başlık + kalemler TEK transaction (REC-295)

> **DURUM: HEDEF.** Fonksiyon PR-A ile iner; iki çağıran (oturumlu servis, misafir Edge) PR-B/C ile
> geçer. O ana kadar iki adımlı yazım canlıdadır ve bu bölüm onların **varacağı** yeri tarif eder.

- Teklif talebi **yalnız** `public.create_quote_with_items(p_quote jsonb, p_items jsonb)` ile açılır;
  başlık ve kalemler aynı transaction'dadır. Kalem düşerse başlık da yazılmaz ve AFTER INSERT
  bildirimi (pg_net) de geri alınır — kuyruk isteği commit'e kadar bekler (yerelde ölçüldü, pg_net
  0.20.4; prod 0.19.5'te varsayım).
- **SECURITY INVOKER**, DEFINER değil: oturumlu çağrıda §3.3'ün politikaları ve kolon GRANT'leri
  aynen yürürlükte kalır. DEFINER'da gövde tek koruma olurdu.
- **İki dal, oturum rolüne göre** (`current_user`, JWT claim'i değil): `service_role` (misafir uç) —
  tenant zorunlu, `user_id` NULL, 1..50 kalem, adet 1..9999; aksi — `user_id = auth.uid()`,
  `tenant_id = jwt_tenant_id()`. Bir DEFINER'ın içinden çağrılırsa "aksi" dala düşer ve
  `auth.uid()` NULL olduğu için reddeder (fail-closed).
- İki dalda da en az 1 kalem şarttır; `status` ve `user_id` hiçbir dalda girdiden okunmaz.
- Bekçi: `src/__tests__/conformance/quote-atomik-yazim.test.ts` (INV-QUOTE-ATOMIK-1).

## 4) Durum makinesi v2

```
GİRİŞLER
  (satıcı)   → draft
  (müşteri)  → requested            [RFQ yolu korunur]

GEÇİŞLER
  requested            → draft | rejected
  draft                → quoted | pending_approval | cancelled
  pending_approval     → quoted | draft (İSTİSNA, §4.1) | cancelled
  quoted               → accepted | rejected | expired | superseded | cancelled
  accepted             → converted | partially_converted
  partially_converted  → converted | accepted (GERİ SARMA, §4.1)
  converted            → partially_converted | accepted (GERİ SARMA, §4.1)

SOĞURUCU TERMİNALLER
  rejected · expired · cancelled · superseded
  (converted yalnız sipariş iptalinin geri sarmasıyla açılır; elle çıkış yoktur)
```

**Muhatap kilidi (STS-61 taslağı, §2.5.1):** `user_id` boşken (önce ya da sonra) ya da kanal `link_code` iken `quoted → accepted` yalnız bağlantı + kod
KANIT satırıyla geçer; `converted` bu yoldaki kabullerde kapalıdır; dolu `user_id` boşaltılamaz. `accepted` yazan her çağıran için ayrıca `superseded_by is null`, `valid_until >= now()` ve `accepted_revision_no = revision_no`
şartları aranır.

### 4.1) İç onay ve kısmi dönüşüm (2026-12-15, STS-38)

İki durum ERP panelinde (Vitrin-ERP prototipi, `satis/templates/_kart/belge.js` DURUM tablosu)
kullanılıyordu ve bu cetvelde yoktu. Panel kod adları Türkçedir; cetvel ve DB adı aşağıdaki
gibidir.

| Cetvel / DB adı | Panel kod adı | Anlamı |
|---|---|---|
| `pending_approval` | `onay_bekliyor` | Teklifin tutarı ya da iskontosu kiracının onay kuralını aşıyor; teklif müşteriye gitmeden önce onay yetkili rolün onayını bekler. Tutar ikinci eşiği aşarsa iki kademe onay istenir. **Müşteri bu durumu görmez** (iç aşama). |
| `partially_converted` | `kismi_siparis` | Kabul edilmiş teklifin satırlarının bir kısmı siparişe geçmiştir; kalan satırlar teklifte açık durur. |

**Geçişler:**

- `draft → pending_approval`: "Gönder" eylemi onay kuralı tutan teklifte "Onaya gönder" olur.
- `pending_approval → quoted`: onay verilir, teklif müşteriye iletilir (`sent_at` damgası bu anda).
- `pending_approval → draft`: onay reddedilir; **neden zorunludur**, durum geçmişine yazılır.
- `pending_approval → cancelled`: teklif iptal edilir (neden zorunlu).
- `accepted → partially_converted`: seçilen satırlarla sipariş açılır, kalan satır vardır.
- `accepted → converted` ve `partially_converted → converted`: kalan satırların hepsi siparişe
  geçer ya da "kalanı kapat" seçilir (neden zorunlu; vazgeçilen satırlar siparişe geçmez).

**İleri yön (kural 11 ile ilişki).** Kural 11 metni sipariş ve iade durumları içindir; teklif
makinesi yine de yalnız ileri gidecek biçimde tasarlanmıştır (soğurucu terminaller,
`enforce_quote_status_transition`). Yeni durumlar bu tasarımı korur, **iki istisna** dışında;
bu ikisinin dışında hiçbir kenar önceki bir duruma dönmez:

- **BİRİNCİ İSTİSNA — `pending_approval → draft`.** Gerekçe: teklif bu noktada müşteriye hiç
  iletilmemiştir, müşteri tarafında bir durum ya da para hareketi yoktur; geri dönüş satıcının
  iç düzeltmesidir. Kenar yalnız onay yetkili role açıktır ve neden zorunludur.

- **İKİNCİ İSTİSNA — sipariş iptalinde geri sarma.** Dayanak Recep kararlarıdır: iptal edilen
  belgede zincir görünür kalır ve yönlendirici çıkar (30 Kasım, OPS-443 Yol 1); iade ve iptal
  sondan başa sırayla geri sarılır (karar 547). Kural (prototip `satis/templates/_kart/belge.js`
  `kaynakAc` satır 581, çağrıları satır 825 ve geri alma planı satır 600/607):
  - Bir sipariş iptal edilince, ona bağlı ve durumu `converted` ya da `partially_converted`
    olan her teklif yeniden hesaplanır. İptal edilen siparişin taşıdığı satırlar teklifin
    "siparişe geçti" listesinden çıkar.
  - Siparişe geçmiş satır kalıyorsa ya da teklifin iptal edilmemiş başka bir siparişi varsa
    teklif `partially_converted` olur; hiçbiri yoksa `accepted` olur.
  - Geçişi **yalnız sistem** yapar (sipariş iptali ya da geri alma planının "kaynak teklifi aç"
    adımı); teklif üzerinde elle bir "geri aç" eylemi yoktur. **Neden zorunludur** ve durum
    geçmişine `kaynak_ac` eylemi, eski ve yeni durum, iptal edilen siparişin kimliğiyle yazılır.
  - Geri alma planı zinciri sondan başa kurar (fatura, irsaliye, sipariş, en son teklif) ve
    hepsi ya da hiçbiri uygulanır. Kullanıcı planı tek onayla uygular, ardından belgeye yönlenir.
  - Kapsam dışı: `rejected`, `expired`, `cancelled`, `superseded` teklif hiçbir koşulda açılmaz.

**Açık şema sorusu — kısmi dönüşüm birden çok sipariş doğurur.** §10'daki "dönüşüm bir kezdir"
güvencesi `converted_order_id` UNIQUE tek kolonuna dayanıyor. `partially_converted` bir tekliften
birden çok sipariş açılmasına izin verir; tek kolon bu bağı taşıyamaz. Teklif–sipariş bağının
biçimi (bağ tablosu ya da satır düzeyinde kaynak) ERP-2a şema işinin konusudur; DB `status`
CHECK genişletmesi bu soruyla birlikte ele alınır.

**İki giriş durumu vardır ve bu bilinçlidir.** `draft` satıcının başlattığı ERP yoludur;
`requested` müşterinin vitrinden başlattığı RFQ yoludur ve **canlıdır** (PDP/sepet CTA'sı
sevk edilmiş durumda). RFQ'yu kaldırmak yeni bir çelişki üretirdi; onun yerine `requested`
artık bir **gelen kutusu** durumudur: satıcı talebi alır, `draft`'a çekip teklifi hazırlar.

**Adlandırma kararı — `quoted` korunuyor, `sent` eklenmiyor.** "Fiyatlandı ama iletilmedi"
hâli artık `draft`'tır; `quoted` = **fiyatlandı VE müşteriye iletildi**. Reddedilen alternatif
`draft → sent → …` üçlemesiydi: canlı `quotes_update_customer_decision` politikası, SSOT
haritası ve INV-QUOTE-1 bekçisi `quoted` üzerine kurulu; yeniden adlandırmanın karşılığında
kazanılan tek şey terim güzelliği olurdu. `sent_at` damgası zaten iletim anını taşır.

**`superseded` niçin ayrı bir terminal:** revizyon yayımlandığında eski revizyon ne
reddedilmiştir ne süresi dolmuştur — **yerine geçilmiştir**. Bunu `rejected`'a katlamak
müşteri portalındaki geçmişi yalan söyler hâle getirirdi (§8).

**⭐ MUHATAP KİLİDİ (§2.5) — geçiş haritasının üstünde ikinci bir şart.** `user_id IS NULL`
iken `quoted → accepted` ve `accepted → converted` geçişleri **reddedilir**. Kilit
`enforce_quote_status_transition` içindedir; ekranda kabul düğmesini gizlemek üçüncü kapıdır
ve tek başına sayılmaz (§6 ile aynı gerekçe). Harita diğer yönlerde hesapsız belge için
**açık kalır**: satıcı hesapsız muhataba teklif hazırlar, iletir, gerekirse iptal eder —
yalnız **kabul ve dönüşüm** hesap ister.

**SSOT değişmez:** `src/lib/quotes/quoteStatusMachine.ts` tek kaynaktır; DB tetiği
`enforce_quote_status_transition` aynı haritanın aynasıdır (INV-QUOTE-1 R1–R3 aynen geçerli,
yalnız harita büyür).

## 5) Revizyon — amend zinciri

**Seçilen desen: ERPNext amend zinciri.** Revizyon = **yeni kayıt** + önceki revizyona bağ.
Edit-in-place YOK (dealer-network §5 ile birebir).

Kurallar:

1. Revizyon açıldığında yeni satır: `revision_no = önceki + 1`, `amended_from = önceki.id`,
   `root_quote_id` zincir başı olarak taşınır.
2. Yeni revizyon **yayımlandığında** (`draft → quoted`) önceki revizyon
   `superseded` olur ve `superseded_by` yeni kaydı gösterir. Bu **tek işlemde** olur;
   yarım kalırsa iki canlı revizyon oluşur — bu §15/R4'ün ölçtüğü hâldir.
3. **Yalnız güncel revizyon kabul edilebilir** (`superseded_by is null`). Recep'in kararı
   bunu açıkça söylüyor: rev-2 yayındayken rev-1 kabul edilemez. Kapı **DB'dedir**, UI'da değil.
4. **⭐ Proje ve muhatap bağı KORUNUR.** Bu madde bir anti-örnekten yazıldı: Dolibarr'ın
   `createFromClone` yolu yeni belgeyi bağımsız üretir ve **proje bağını sıfırlar**. Aynı
   hatayı yapan bir revizyon, çoklu-taraf senaryosunda muhatabı kaybeder.
5. **Eski revizyon linki ölmez.** T134 bu davranışı sektörde **ölçemedi** — yani burada
   taklit edecek bir norm yok, kararı biz veriyoruz: eski revizyonun linki *"bu teklifin
   yeni sürümü var"* sayfasına düşer, eski PDF portalda **arşiv olarak görünür kalır**.
   Gerekçe: müşteri neyi kabul ettiğini/etmediğini geriye dönük görebilmelidir (§8).

## 6) Süre ve expiry — çift kapı

T134 ölçümü: üç ERP'den **yalnız ERPNext'te gerçek otomatik expiry var** (günlük cron);
Odoo'da `is_expired` sadece görsel bayrak, Dolibarr'da yıllardır açık talep. Proposify'ın
**lazy expiry** fikri (erişim anında) ikinci bir kapı olarak değerlidir.

**Karar: ikisi birden.**

- **Kapı 1 — cron.** Zamanlanmış bakım modülü (`pg_cron`, canlı) günlük koşar:
  `status='quoted'` ve `valid_until < now()` olan teklifleri `expired` yapar.
- **Kapı 2 — erişim/kabul anı.** Kabul yolunun **`with check`** ifadesi `valid_until >= now()`
  şartını taşır. Yani cron gecikse, düşse, hiç koşmasa bile **süresi geçmiş teklif kabul
  edilemez** — reddi DB verir, arayüz değil.

Kapı 2 niçin şart: kapı 1 tek başına, "cron koştu mu" sorusunu ticari bir garantiye çevirir.
Bu deponun bugüne kadarki en pahalı sınıfı tam olarak budur (iş akışı sessizce koşmaz ve
kimse kırmızı görmez). Arayüzdeki kapalı düğme **üçüncü** bir kapıdır ve tek başına sayılmaz.

**Süre değeri:** global varsayılan (config) + **teklif başına override** (T134/12).
`valid_until`, `draft → quoted` geçişinde **NOT NULL** olmak zorundadır — süresiz teklif
yayımlanamaz.

**Ek kural — yayım anında `valid_until` GELECEKTE olmalıdır** (REC-54/E5 Faz 1, 2026-08-28).
NOT NULL tek başına yetmez: geçmişe tarihli bir yayım, **doğduğu anda süresi geçmiş** bir belge
üretir — Kapı 2 onu hemen reddeder, ama belge yine de "yayımlandı" damgasını almış olur ve
müşteriye gönderilebilir. Kural yayım ucunda (`admin_publish_quote`) zorlanır. Tetiğe
konmamasının sebebi adıyla: tetik `expired` yönünü de görür ve orada `valid_until` zaten
geçmiştedir; şartı tetiğe koymak meşru bir geçişi kırardı.

**⚠ `currency` kolon düzeyinde de kısıtlıdır** (aynı iş): `venthub_quotes.currency` üzerinde
`^[A-Z]{3}$` CHECK kısıtı vardır. Niçin gerekti — ölçüldü: kolon `character(3)` olduğu için
**boş değer üç boşluğa dönüşür ve `IS NULL` FALSE verir**; yani yayım kapısının "para birimi
dolu olsun" şartı boş bir para birimini GEÇİRİYORDU. Kısıt DB'dedir, uygulama gövdesinde değil —
beyaz listeyi tek bir giriş noktasına koymak diğer yazma yollarını korumaz.

## 7) Kabul — tek kavram, üç kanal, zorunlu kanıt

### 7.1 Üç kanal

Kabul **tek bir kavramdır**; değişen yalnız kanaldır ve her kanal kendi kanıtını taşır.

| Kanal | Kim işler | Zorunlu kanıt |
|---|---|---|
| **site** (birincil dijital) | Müşteri, oturumla | beyan metni + `accept_ip` + `accept_declaration_version` + kabul edilen `revision_no` + damga |
| **bağlantı + kod** (OPS-817, §2.5.1) | Müşteri, hesapsız; sunucu yazar | `teklif_kabul_kaniti` satırı: istek IP'si, sunucu damgası, `revision_no`, kod özeti ve gönderilen adres, ad/unvan, onaylar, beyan sürümü + özeti, kalem + KDV hariç toplam özeti, alıcı türü; belirteç yalnız erişimdir, kabul kod ister |
| **e-posta beyanı** | Admin işler | `accept_evidence_ref` (ekli dosya/mesaj referansı) + `accept_recorded_by` |
| **telefon** | Admin işler | `accept_evidence_ref` (not/kayıt referansı) + `accept_recorded_by` |

**⭐ E-posta ve telefon kanallarının ön şartı: `user_id` DOLU olmalıdır (§2.5).** Bağlantı + kod kanalı hesapsızdır (§2.5.1); onun
ön şartı `user_id` değil KANIT satırıdır ve kapı `user_id`'nin değerine bakmaz. E-posta ve telefon
kanallarında kabulü admin işler, ama **kimin adına** işlediği hesaplı bir muhataba bağlanır;
hesapsız muhatabın kabulü hiçbir kanaldan kaydedilemez. Admin bu durumda önce muhatabı
hesaba bağlar (aynı e-posta ile davet), sonra kabulü işler. Bu, kanal sayısını değil
**kanıt zincirinin kime bağlandığını** korur.

**Site kanalı için beyan metni:** *"teklifi ve satış şartlarını kabul ediyorum."* Bu bir
checkbox/clickwrap'tir ve T134'ün hukuki bulgusuna göre **çizilmiş imzayla eşdeğer
bağlayıcılıktadır** (ESIGN/UETA; Meyer v. Uber 2017). Üç koşul cetvele bağlanır: şartlar
kabul eyleminden **önce** gösterilir, kabul eylemi **belirsiz olmaz** (tek amaçlı düğme),
ve **kayıt tutulur** (kanıt seti). Çizim imza **gerekmez** — bu, kanıtlı bir sadeleştirmedir.

### 7.2 Değer kapısı — mevcut politika sertleştirilir, geri alınmaz

Canlı `quotes_update_customer_decision` politikası (`quoted` → `accepted|rejected`, sahip)
**korunur** ve `with check` bloğu şu şartlarla genişletilir:

- `superseded_by is null` — yalnız güncel revizyon (§5/3)
- `valid_until >= now()` — süre kapısı (§6, kapı 2)
- `accept_channel = 'site'` ve `accept_ip`, `accept_declaration_version` **NOT NULL**
- `accept_recorded_by is null` — müşteri, admin-işlenmiş bir kabulü kendi adına yazamaz
- `accepted_revision_no = revision_no` — hangi revizyonun kabul edildiği belgeye pinlenir

> **GÜNCELLEME (22 Aralık 2026, STS-55):** bu dilim istemciden yazılamaz hâle geldi. `accept_ip` ve
> `accept_declaration_version` istemciden gelen **iddia** olduğundan, müşteri kolunun `with check` bloğundan `accepted` dalı
> **kaldırıldı**; müşteri doğrudan yalnız `rejected` yazar. Kabul, kanıtları sunucuda damgalayan uçtan (§2.5.1) yazılır.
> Yukarıdaki şart listesi, o sunucu ucunun yazdığı kanıt setinin tanımıdır.

Bu, `legal-compliance-standard.md` §3.6'daki **iki-kapı** deseninin birebir uygulamasıdır:
satır kapısı sahipliği, değer kapısı süreç alanlarını bağlar. O bölümün ölçülmüş dersi burada
da geçerlidir: **kolon-GRANT bir kapı değildir**, kısıt politikanın `with check` bloğuna yazılır.

### 7.2.1 Kalem tablosunun korunması — **tek bacaklı ve o bacak artık kapılı** (T164-VH)

Yukarıdaki §7.2 **başlık** tablosunu bağlar. **Kalem** tablosu (`venthub_quote_items`)
farklı bir mekanizmayla korunur ve bu fark yazılmazsa sessizce kaybolur.

**Ölçüm (canlı prod, 2026-08-27):** `authenticated` rolünün kalem tablosundaki UPDATE
kolon yetkisi **8 kolondur** ve içinde `unit_price, currency, discount_rate, tax_rate,
line_total` **vardır**. Grant'in geniş olması **zorunludur**: admin de `authenticated`'tır,
yani kolon yetkisi admin'e ve müşteriye aynı anda verilir (bkz. migration §8 yorumu).

O hâlde müşterinin bugün teklif tutarını değiştirememesinin **tek** sebebi şudur:

> Kalem tablosunda UPDATE politikası yalnızca `quote_items_update_admin`'dir ve
> `is_admin_user()` şartı taşır. Admin şartı taşımayan UPDATE politikası sayısı **0**.

**DEĞİŞMEZ:** `venthub_quote_items` **asla** müşterinin sağlayabileceği bir UPDATE
politikası kazanmayacak.

Bu değişmez daha önce hiçbir kapı tarafından tutulmuyordu. Biri "müşteri kendi
`requested` kalemlerini düzeltebilsin" diye bir politika eklerse fiyat kolonları **aynı
anda** yazılabilir olur — grant katmanı zaten açıktır ve §7.2'nin `with check` deseni
burada **işe yaramaz**, çünkü eski değere referans veremez.

**Niçin mevcut R5 yetmez:** R5 *koddaki* fiyat-kolonu yazımını yasaklar; buradaki tehlike
kod değil **politika eklenmesi**. Farklı yüzey, farklı kapı.

**Çözüm grant'i daraltmak DEĞİLDİR** (bilinçli kapsam dışı): daraltmak admin fiyat
girişini kırar. Mesele grant değil politika disiplinidir.

**Bekçi:** `src/__tests__/conformance/quote-items-policy-guard.test.ts` — bütün
migration'lar okunur (seçim **ada değil içeriğe** bağlı, R2'nin T134 dersi), `create` ve
`alter policy` blokları çıkarılır, `for update`/`for all` olan her blokta `is_admin_user()`
aranır. SQL yorumları CRLF-güvenli sıyrılır: `-- is_admin_user()` yazan bir yorum kapıyı
yeşil tutardı. Ayrıca **boş evren koruması** vardır — hiç politika bulunamazsa bu "ihlal
yok" değil "ölçüm yok" demektir ve bekçi yeşile kaçmaz, kırmızı verir.

**Kanıt (sabotaj, üç kol):** admin şartsız politika → **kırmızı** · aynı politikaya şart
eklendi → admin kolu **yeşil** (kabul kolu; ret gözlemi tek başına kanıt değildir) ·
şart yalnız **yorumda** → **kırmızı kaldı**.

**Bu bekçinin ölçmediği (adıyla):** politikanın *çalıştığını* değil, *yazıldığını* ölçer.
Davranışsal kanıt gerçek JWT bağlamı ister; ayrıcalıklı bağlantı §15'in dediği gibi
yanlış yeşil üretir.

### 7.2.2 INSERT tarafı — korunan şey admin tekeli değil, **durum sınırı** (INV-QUOTE-3)

§7.2.1 UPDATE yüzeyini kapattı. **INSERT yüzeyi ayrı bir yüzeydir ve aynı reçete burada
YANLIŞ olurdu:** müşterinin `'requested'` teklif açması ve kendi `'requested'` teklifine
kalem eklemesi **meşrudur** (v1'den beri canlı). "INSERT eden her politika admin şartı
taşısın" deseydik bugünkü doğru politikaları kırmızıya düşürürdük.

**Korunan değişmez:** teklif tablolarına INSERT eden her politika **ya `is_admin_user()`
şartı taşır, ya da yazdığı/bağlandığı teklifin durumunu `'requested'` değerine çiviler.**

**Niçin bu sınır (canlı ölçüm, 2026-08-27 — Kol A ile DÜZELTİLDİ):** `'draft'` admin'in
teklifi yazdığı, **fiyatın oluştuğu** durumdur. `authenticated` rolünün INSERT kolon
yetkisi `venthub_quotes`'ta **7**, `venthub_quote_items`'ta **8** kolondur — **ama
`status` o 7'nin içinde, `unit_price`/`currency` de o 8'in içinde DEĞİLDİR.** Yani
bugün hiçbir `authenticated` istemci ne `'draft'` yazabilir ne fiyat; admin de
`authenticated` olduğu için **admin de yazamaz**.

> **Öz-düzeltme (yazan: AUTH).** Bu paragrafın ilk hâli "grant zaten `authenticated`'a
> açık, daraltmak çözüm değildir" diyordu. O cümle **kolon sayısını sayıp hangi kolonlar
> olduğunu ölçmemişti**; agrega sayı, ters gideni gizlemişti. Doğrusu yukarıdadır.

**Tehlike kalkmadı, ERTELENDİ — bekçinin varlık sebebi tam olarak budur.** Bugün müşteriyi
`'draft'`ten ayıran şey politikanın çivisi değil, grant'ın darlığıdır. Ama E5 Kompozör'ün
admin ekranı **tam da bu grant'ın genişletilmesini** gerektirecek (Kol A ölçtü: admin
bugün draft teklif açamıyor, çünkü `status` yetkisi yok). Grant genişlediği an, müşteriyi
`'draft'`ten ayıran **tek** katman politikanın gövdesindeki `status = 'requested'`
çivisi olacaktır. Koruma, geçici bir grant darlığına değil **politikaya** yaslanmalıdır;
grant daraltmak da çözüm değildir çünkü admin de `authenticated`'tır.

**Bekçi:** `src/__tests__/conformance/quote-insert-policy-guard.test.ts`. Bütün
migration'ları okur, seçimi **ada değil içeriğe** göre yapar (yeniden adlandırma
atlatamaz), `create` **ve** `alter` yakalar (şart gevşetmek de tehlikelidir), `for`
yazılmamış politikayı PostgreSQL varsayılanı `ALL` sayar, SQL yorumlarını CRLF-güvenli
sıyırır ve **boş evren koruması** taşır.

**Kanıt (sabotaj, üç kol):** ne admin ne çivi taşıyan politika → **kırmızı** · aynı
politikaya `is_admin_user()` eklendi → şart kolu **yeşil** (kabul kolu; ret gözlemi tek
başına kanıt değildir) · şart yalnız **yorumda** → **kırmızı kaldı**.

**Bu bekçinin ölçmediği (adıyla, iki kalem):** (1) politikanın canlıda *etkin* olduğunu
değil, *yazıldığını* ölçer — davranışsal kanıt §15 ve `begin … rollback` kolundadır.
(2) Şartların konjonksiyon içinde olduğunu ispatlamaz: `status = 'requested'` bir `or`
dalında dursaydı çivi işlevi görmez ama bekçi yeşil kalırdı. **Bu boşluğun bekçisi
ratchet'tir** — politika adı kümesi sabitlenmiştir, yeni ya da yeniden adlandırılmış her
politika kırmızı yakar ve insan gözden geçirmesini zorlar. Sessizce eklenemez.

**Ayrıca ölçüldü (2026-08-27):** admin INSERT politikaları `#844` ile canlıya indi, ancak
bugün **sıfır çağıranı** vardır — depoda admin `'draft'` teklif üreten kod yolu yoktur
(tek INSERT yolu `quoteService.ts` `createQuoteRequest`, o da müşteri yoludur). Kapı
açıktır, geçen henüz yoktur; geçişi E5 Kompozör (REC-54 Kalem 2) yazacaktır.

**Kol A — DAVRANIŞSAL kanıt (2026-08-27, `begin … rollback`, prod'a kalıcı yazma **0**;
koşum öncesi/sonrası satır sayımı `venthub_quotes` 0→0, `venthub_quote_items` 0→0):**

| kol | beklenen | gözlenen | reddi YAPAN katman |
|---|---|---|---|
| müşteri kendi `'requested'` teklifini açar | KABUL | kabul edildi | — |
| kendi teklifine **fiyatsız** kalem | KABUL | kabul edildi | — |
| **aynı** kalem + `unit_price` | RED | `42501` | **GRANT** (fiyat kolonu yetkisi yok) |
| başka müşteri → gerçek teklife kalem | RED | `42501` | **RLS** |
| admin → `'requested'` teklife kalem | RED | `42501` | **RLS** (politika `'draft'` ister) |
| sahte tenant claim'i + gerçek tenant satırı | RED | `42501` | **RLS** |
| başkası adına teklif | RED | `42501` | **RLS** |
| **admin `'draft'` teklif açar** | KABUL bekleniyordu | `42501` | **GRANT** — ⚠ politika **ulaşılamaz** |

Son satır bu koşumun asıl bulgusudur: `quotes_insert_admin_draft` ve
`quote_items_insert_admin` **canlıdır ama hiçbir `authenticated` istemci onlara
ulaşamaz.** E5 Kompozör bugünkü hâliyle PostgREST üzerinden ne draft teklif açabilir ne
fiyat yazabilir; ya service_role'lü bir Edge Function yolu seçilecek ya da grant
genişletilecektir. Bu bir **karar** kalemidir (REC-54 Kalem 2).

**Ön koşullar AYIRT EDİCİ kuruldu — yoksa sekiz kolun sekizi de sahte yeşil olurdu:**
(a) rol `authenticated`, `rolsuper`/`rolbypassrls` **false** ölçüldü; bağlantının kendi
rolü `postgres`'tir ve tabloların **sahibidir**, `relforcerowsecurity` de `false` —
yani rol değiştirilmeseydi RLS **hiç** değerlendirilmezdi. (b) `request.jwt.claims`
**gerçekten okunuyor**: bunu ölçmek için bilerek **var olmayan** bir tenant verildi, çünkü
depodaki tek tenant `jwt_tenant_id()`'nin sessiz fallback değerinin **ta kendisidir** ve
"tenant eşleşti" gözlemi claim hiç okunmasa da aynı çıkardı. (c) `42501`'ler **mesajdan**
ayrıştırıldı: `row-level security policy` ≠ `permission denied for table`; ayrıştırılmasaydı
grant reddi RLS kanıtı sanılırdı.

⚠ **`is_admin_user()` gövdesinin ilk satırı `service_role`'de koşulsuz `TRUE` döner.**
Bu doğrulamayı ayrıcalıklı bir bağlantıda koşmak sekiz kolu da yeşil gösterir ve **hiçbir
şey ölçmez**. Aynı sınıftan iki tuzak daha koşum sırasında yakalandı ve betik düzeltildi:
`venthub_quotes.source` bir CHECK kısıtına (`pdp|cart|project`) tabidir ve
`user_id` **`auth.users`'a FK taşır** — sentetik kimlikle kurulan "kabul" kolları
RLS'e hiç gelmeden `23514`/`23503` ile düşer ve bu, RLS reddi sanılabilirdi.

### 7.3 Eşik — mekanizma otonom, değer config

T134/4: hiçbir üründe insan-tanımsız eşik yok; mekanizma platform sabiti, değer admin config.
Recep kararı bununla birebir örtüşüyor ve bir adım ileri gidiyor: **opt-in ve müşteri-bazlı**.

- Global varsayılan: açık/kapalı + tutar eşiği.
- Müşteri başına override değişkenleri.
- Eşik aşılırsa **site kabulü tek başına yetmez**: `accept_confirmed_at` / `accept_confirmed_by`
  ile **satıcı teyidi ikinci anahtardır**. Teyit yoksa geçiş `quoted` durumunda bekler.
- Bu ayrı bir durum **değildir** (durum patlaması yaratmamak için) — aynı durumda bekleyen bir
  onay alanıdır. Onay kuyruğu ekranı bu alanı okur.
## 8) Müşteri Teklif Portalı — "Tekliflerim"

Teklif iletilen **her** müşteri, kendi tekliflerini **korumalı girişle geçmişe dönük** izler.

- **Giriş:** mevcut hesap oturumu. E-postadaki teklif linki, oturum yoksa **hesap girişine
  düşer** (dönüş yoluyla). **Portal'ın login şartı sürüyor** — değişen TALEP AÇMA kapısıdır,
  teklif GÖRÜNTÜLEME değil.
  - **⭐GÜNCELLENDİ (2026-09-09, REC-117 kodu indi):** Teklif TALEBİ artık üyelik istemez.
    Recep kararı (2026-09-01, yazılı): *"Zorunlu olmamalı; kullanıcı rahat hissetmeli … ama
    belirli bilgiler olmadan da teklif ve bilgilendirme yürümez."* Yani **hesap opsiyonel,
    kimlik zorunlu** — ad/e-posta/telefon DB'de zaten NOT NULL.
  - **Yazım yolu:** misafir talebini `quote-request-guest` Edge Function'ı yazar
    (`service_role`). **`anon` RLS politikası AÇILMADI ve migration YAZILMADI** — prod'da
    teklif tablolarının dokuz politikasının dokuzu da `{authenticated}` kalır (ölçüm 2026-09-08).
    Gerekçe: hız limiti, honeypot ve aydınlatma onayı gibi *davranışlar* RLS'te güvenilir
    biçimde ifade edilemez; `anon`'a kolon GRANT'i vermek ise tabloları her ziyaretçiye açardı.
  - **Kimliğin yerini alan üç kapı:** alan doğrulaması · IP (10/saat) + idempotency
    (aynı sepet+e-posta 10 dk'da 1) hız limiti · KVKK aydınlatma onayı. Ayrıca honeypot.
  - **Misafir belgesi `user_id` NULL'dır** ve bu §7/R17 gereği **kasıtlıdır**: sahiplik
    yüklemi NULL ile eşleşmediği için prospect belge müşteri portalında görünmez, yalnız
    satıcı yüzünde yaşar. Bu bir eksiklik değil, çivilenmiş bir tasarımdır.
  - **⚠AÇIK BORÇ:** aydınlatma onayının **sürüm + zamanını tutacak kolon yok**. Onay bugün
    ZORUNLU (uç işaretsiz isteği 422 ile reddeder) ama ispatın kalıcı yeri yalnız Edge
    günlüğüdür. Kolon bir sonraki migration turuna yazılacak (REC-117 planı §2 kalem 3b).
- **Yüzey:** `views/account` altında yeni bir alan; SaaS **Proje paketi bayrağına** bağlanır.
- **İçerik:** durumlar · **revizyon geçmişi** (arşiv PDF'ler dahil, §5/5) · güncel PDF ·
  kabul/red eylemleri (yalnız güncel revizyonda ve süre içindeyse etkin).
- **⭐ İzolasyon:** portal **yalnız o muhatabın tekliflerini** gösterir. Satış Projesi çatısı,
  diğer muhataplar ve onların fiyatları **hiçbir koşulda** görünmez (§2/3). Bu bir filtre
  tercihi değil, RLS şartıdır.

**Render/önbellek (v0.1 Q5'in devamı):** portal client-fetch `force-dynamic` yüzeydir; teklif
verisi hiçbir statik/ISR yüzeyde görünmez, dolayısıyla `rendering-cache-standard.md`'nin
tetik + revalidate şartı **bu modüle uygulanmaz.** Sınır şartı aynen taşınır: teklif verisi bir
gün statik bir yüzeye çıkarsa, o PR aynı gün DB tetiği + revalidate dalını getirmek zorundadır.
## 8.5) Ekran yerleşimi — E5 Kompozör (T133 bağı)

> **Kaynak:** `docs/standards/erp-workspace-design-standard.md` §3/E5 — v0, T133-VH,
> commit `60aacb61` (PR #702, 2026-08-20), 345 satır. **DOSYA İNDİ ve bu satır 2026-08-28'de
> ölçümle güncellendi.**
>
> Bu bölüm yazıldığında cetvel henüz gönderilmemişti; kararlar ADMIN'in 08-20 08:50 panosundan
> alınmış ve bölümün kendi talimatı *"dosya inince kaynağı dosya adına çevir"* demişti. Çevrildi.
> Aynı talimatın ikinci yarısı **"birebir aynısı okunacak"** idi ve o da ölçüldü: inen dosyadaki
> E5 yerleşim şeması (üst durum şeridi · sol salt-okunur bağlam · orta kalem tablosu · sağ canlı
> önizleme · alt eylem çubuğu) ve dört kompozör kuralı, aşağıdaki tabloyla **birebir örtüşüyor**.
> Sapma yok. (Eski satırdaki `44def9e8` ve *318 satır* değerleri merge öncesi dal durumuna aitti;
> inen hâlin ölçülen değerleri yukarıdadır.)

Teklif kompozörü, T133'ün beş kanonik ekran deseninden **E5 (Kompozör)**'dür ve teklif modülü
o desenin **ilk uygulamasıdır**. ADMIN bunu adıyla işaretledi: E5 ödünç bir desen değil —
Fiori'de ve Power Apps'te karşılığı yok, en yakın akraba (Salesforce console workspace) başka
bir sorunu çözüyor. **Ödünç olmadığı için ilk uygulamasında şablona güvenilmez, davranış ölçülür.**

**Yerleşim (Recep kararı, T133'te sabit):**

| Bölge | İçerik |
|---|---|
| üst | durum şeridi · revizyon no · sahip · son değişiklik |
| sol | bağlam: müşteri / proje-saha / geçmiş — **salt okunur** |
| orta | kalem tablosu: katalog arama + katalog-dışı **hızlı pasif ürün kaydı** (§3.2) |
| sağ | **canlı PDF önizleme** |
| alt | eylem çubuğu: Taslak kaydet · Onaya gönder |

**Dört kural (T133'ten, teklif yüzeyine bağlanmış hâli):**

1. **Sonlandırıcı eylemler altta.** Üst şerit bilgi alanıdır, eylem barı değildir: üstte kimlik,
   altta karar. Yayımlama (`draft → quoted`) alt çubuktan yapılır.
2. **Sol sütun salt bağlamdır.** Müşteri/proje kaydı kompozörden düzenlenmez — iki farklı
   nesneyi aynı anda yazmak kaydetme semantiğini bozar.
3. **Sağ sütun ayrı bir rapor değildir.** Canlı PDF önizleme ortadaki verinin çıktısıdır;
   *"Önizleme üret"* düğmesi **olmaz**, önizleme veriyle aynı anda yaşar.
4. **Dar ekranda üç sütun yığılır, gizlenmez.** Önizleme sekmeye düşebilir; **bağlam düşemez** —
   bağlamı gizlemek kompozörün varlık sebebini siler.

⚠ **Tuzak — portal tema kapsamı.** Sağ önizleme ve katalog arama açılırları portala çıkıyorsa
`admin-design-standard.md` §4.11'in tema kapsamı **dışında** kalır; 2026-08-19'da #659'da tam bu
yaşandı (modal şeffaf, menü okunmaz). Önizlemeyi portal'a çıkarmadan önce o bölüm okunur.

**Çok-bağlamlı çalışma (iki teklifi yan yana) v0'da YOKTUR** — ihtiyaç henüz kanıtlanmadı.
Kompozör bağlamı tek ekranda tuttuğu için madde kapalıdır; kullanıcı iki teklifi karşılaştırmak
zorunda kalırsa **kanıtı bu modül üretir** ve madde yeniden açılır.

> **T133'ün C5 envanter maddesine cevap (kapsam bende):** ADMIN, "müşterinin siteden kendi
> teklifini kabul edebilmesi yeni modelle çelişiyor" diye işaretledi. **Çelişmiyor** — Recep'in
> 08-20 kabul kararı site-tıklamasını *birincil dijital kanal* olarak açıkça korur (§7.1).
> Çelişen şey kabulün kendisi değil, kabulün **kanıtsız** olmasıydı; §7.2 onu kapatıyor.
> Migration'lı olduğu ve Recep kapısı olduğu tespiti ise doğrudur (§16).
## 9) Çakışma ve fiyat tutarlılığı — UYAR, bloklama

T134/8 ve /9: üç ERP'nin **hiçbiri** çakışan teklifi engellemiyor ya da uyarmıyor; deal
registration dünyasında desen "varsayılan otonom kural + istisnada **insan hakemliği**".
Aynı projede farklı taraflara farklı fiyat uyarısı için satıcı-tarafı pratiği **ölçülemedi**.

**Karar:**

- Aynı Satış Projesinde **canlı başka teklif** varsa kompozör **uyarır**. Uyarı otonomdur.
- Aynı projede aynı ürün **farklı fiyatla** teklif edilmişse kompozör farkı **yüzdeyle** gösterir.
- **Otomatik iptal, otomatik kilit, otomatik fiyat eşitleme YOKTUR.** Kapatma/iptal/devam
  kararı **daima kullanıcıdadır**. Ticari karar sistemin değil satıcınındır.
- Aynı projeye **çoklu teklif serbesttir** (T134/7); kazanan işareti kullanıcıda (SF'in Primary
  deseninin karşılığı), sistem bloklamaz.

> Bu bölüm bilerek **muhafazakâr**: sektörde karşılığı olmayan otonom bir kural icat etmek,
> ilk yanlış iptalde ticari zarar üretir. Uyarı ucuz, yanlış otomasyon pahalıdır.
## 10) Köprü — kabul → TASLAK sipariş (V1.1)

`commerce-domain-map-standard.md` §5'in **1 numaralı köprüsü** budur ve sınırları oradan gelir.

- Kabul edilen teklif **checkout'suz bir TASLAK sipariş** doğurur. Kupon yok; ödeme anlaşmayla
  ilerler (Recep kararı).
- **Yön tektir:** sipariş teklife yalnız `converted` durumunu ve `converted_order_id` alanını
  yazar. Teklif, siparişin durumuna **hiçbir şey** yazamaz. İki durum makinesi ayrı kalır.
- **Fiyat otoritesi TEKLİFTİR.** Kabul anındaki kalem fiyatı sipariş kalemine snapshot'lanır;
  fiyat listesinden **yeniden çözülmez**. Aksi hâlde müşteri kabul ettiğinden başka bir tutar
  görür — anlaşmanın kendisi bozulur.
- **Dönüşüm bir kezdir.** Garanti şema kısıtından gelir: `converted_order_id` UNIQUE +
  `accepted` → `converted` monoton geçiş. **Kısmi dönüşümde** (`partially_converted`, §4.1) bir
  tekliften birden çok sipariş doğar; bu güvencenin o durumdaki biçimi ERP-2a şema işinde
  yeniden yazılır.
- **Adres/fatura bilgisi teklifte YOKTUR** (T105 ölçümü: `venthub_orders.shipping_address` ve
  `billing_address` NOT NULL, teklifte karşılıkları yok). Köprü bunları **uydurmaz**; taslak
  sipariş bu alanlar tamamlanana kadar sevk edilemez.
- **İkinci para yolu açılmaz** — bu köprünün en önemli güvenlik özelliğidir.

> **T105'ten değişen:** o raporda `product_id` NULL kalemler için dönüşümü bloklamayı
> önermiştim. §3.2'deki **pasif ürün** kararı o engeli ortadan kaldırdı; blok kuralı v2'de
> **yoktur**.
## 11) V2 — LLM taslak hazırlar, insan onaylar

- LLM (VISION danışman hattı) bir teklif **taslağı** hazırlayabilir.
- **⭐ LLM müşteriye doğrudan fiyat İLETEMEZ.** Taslak **onay kuyruğuna** düşer; iletim yalnız
  insan onayından sonra olur. Bu bir ürün tercihi değil, ticari güvenlik kuralıdır.
- Onay kuyruğu **ayrı bir ekrandır** (T133 kabuğunun Onay Kuyruğu kanonik deseni). Temsilci
  taslakları da aynı kuyruğa düşer.
- Kuyruk kararı `admin_audit_log` kaydı üretir: kim, hangi taslağı, hangi gerekçeyle onayladı.
## 12) PDF ve iletim

- Yayımlama (`draft` → `quoted`) **PDF üretir** ve `sent_at` damgasını yazar. PDF revizyona
  aittir; her revizyonun kendi PDF'i portalda arşiv olarak kalır (§5/5).
- İletim e-posta iledir; link **hesap girişine** düşer (§8).
- **Q6 yeniden yazıldı.** v0.1 "talebiniz alındı" e-postasını bilinçli boşluk sayıyordu; oysa
  `request_email_sent_at` kolonu canlı (Ç10). v2'de iletim yönleri: admin → müşteri (teklif
  hazır / güncellendi / süre yaklaşıyor) ve sistem → müşteri (talep alındı).
- **Kabul bildirimi ZORUNLUDUR.** Dolibarr'ın bilinen kusuru (#20204: imza sonrası bildirim
  bazı sürümlerde gitmiyor) bu maddeyi doğurdu — kabul gerçekleşir ama satıcı haberdar olmaz.
  §15/R6 bunu ölçer.
- Bildirim **best-effort** kalır: e-posta hatası statüyü geri almaz (iade deseniyle aynı). R6
  bildirimin **çağrıldığını** ölçer, teslim edildiğini değil.

### 12.1 Yayım anında ne olur — SUNUCUDA (REC-384, 2026-09-25) · durum: MIGRATION PR'DA

Karar 104 canlı koşumu (2026-09-24) üç kusur ölçtü: yayım bildirimi tarayıcıdan, yayım döndükten
**sonra** ateşleniyordu ve oturum kapanınca iz bırakmadan kayboldu; `sent_at` ve `quote_no` yazılmadı.
Hesapsız muhatap bu yoldan hiç e-posta almıyordu. Kural artık:

| Ne | Nerede | Kural |
|---|---|---|
| Sunucu fiyat kapısı | BEFORE tetiği `trg_stamp_quote_published` | Kalem ≥1, hiçbir kalem fiyatsız değil, hepsi belge para biriminde, iskontolu kalem yok (toplam iskontoyu hesaba katmıyor) → değilse yayım DÜŞER. İstemcideki `derivePublishHeader` yalnız kullanıcıya erken uyarıdır. |
| `total_amount` | aynı tetik | `round(Σ qty × unit_price, 2)` snapshot, **KDV hariç** (vergi alanı dolana kadar). |
| `sent_at` | aynı tetik | **Yayım anı** (§4: quoted = fiyatlandı VE iletildi). E-postanın gerçekten gittiği an ayrı damgadadır: `published_email_sent_at` (Edge yazar, `request_email_sent_at` simetriği). |
| `quote_no` | aynı tetik | document-numbering §2.1. |
| Müşteri bildirimi | AFTER tetiği → `_quote_published_enqueue` → pg_net → `quote-notification-webhook` (`event: quote_published`) | Yayımla AYNI transaction'da kuyruklanır; yayım düşerse istek de düşer. Alıcı belgedeki `contact_email` (hesaplı ve hesapsız aynı yol). **Vault bayrağı** `quote_published_webhook_enabled` = `on` değilse atlanır: webhook yayım dalını tanıyana kadar kapalı kalır (bayrağı ALTYAPI, Edge canlıda ölçüldükten sonra Recep'in cümlesiyle açar; kapatma cümlesi de aynı yoldan). |
| Kayıp e-posta | `admin_resend_quote_published` | Yalnız yönetici, yalnız `quoted` ve e-postası gitmemiş belge, satır kilidi, 15 dk tavan, denetim satırı; bayrak kapalıyken HATA (sessiz geçmez). |
| Kalem kilidi | `trg_quote_items_durum_kilidi` | Belge `requested`/`draft` dışındaysa kalem eklenemez, değişmez, silinmez — gönderilen fiyat ile portalda görünen fiyat ayrışmaz. |

**E-posta içeriği (cetvel sapması, PDF gelene kadar):** Design e-posta notu "e-posta sayı ve numara
taşır, kalemler ekteki belgede" diyor; ama PDF bugün **yok** (REC-388) ve hesapsız muhatabın portalı da
yok (§8). Bu yüzden yayım e-postası kalem listesini (ad, adet, birim fiyat, satır tutarı) kaçışlı basar;
toplam "KDV hariç" ibaresiyle; numara `#`'siz tam biçimde (document-numbering §3); hesaplıya portal
bağlantısı, hesapsıza "kabul için bu e-postayı yanıtlayın / arayın" (§7.1), yanıt adresi kiracının destek
adresi. PDF inince e-posta Design kalıbına döner. Uygulama: ALTYAPI (webhook yayım dalı).

**Kalan aşamalar:** (1) bu migration (SATIS) · (2) webhook yayım dalı (ALTYAPI; Edge = Recep) · (3) Edge
canlıda ölçülür, bayrak açılır, arada yayımlanıp e-postası gitmeyenler `admin_resend` ile süpürülür ·
(4) istemcideki `notification-service` çağrısı kaldırılır (bayraktan hemen sonra, ayrı PR) · (5) canlı
doğrulama: 89024b5f yeniden gönderim + yeni hesapsız deneme teklifi (Recep'in cümlesiyle).
## 13) Otonom / Config / Kullanıcı haritası

T134 sentez tablosunun bu modüle düşen hâli. Kural: **sektörde tam-otonom kritik karar yok;
biz de icat etmiyoruz.**

| Karar | Konum | Cetvel |
|---|---|---|
| Süre değeri | CONFIG (global varsayılan + teklif başına override) | §6 |
| Süre dolunca davranış | OTONOM (cron) + OTONOM (erişim/kabul anı kapısı) | §6 |
| Kabul kimlik seviyesi | Taban OTONOM (login zorunlu; tek istisna bağlantı + kod, §2.5.1) · eşik üstü CONFIG | §7 |
| Kabul kanıt seti | OTONOM (her kabulde otomatik yazılır) | §7.1 |
| Onay eşiği | Mekanizma OTONOM, değer CONFIG + müşteri-bazlı override | §7.3 |
| Revizyon modeli | OTONOM (amend zinciri; yalnız güncel kabul edilebilir) | §5 |
| Eski revizyon linki | OTONOM (yeni sürüm sayfasına yönlenir, arşiv görünür) | §5/5 |
| Projeye çoklu teklif | SERBEST; kazanan işareti KULLANICI | §9 |
| Çakışan teklif tepkisi | OTONOM uyarı + KULLANICI kararı (otomatik iptal YOK) | §9 |
| Aynı projede farklı fiyat | OTONOM uyarı, blok YOK | §9 |
| Çoklu-taraf-tek-proje | OTONOM izolasyon (RLS) | §2 |
| Kabul → sipariş | CONFIG (varsayılan: taslak sipariş doğar, sevke insan onayı) | §10 |
| LLM taslağı | İNSAN ONAYI zorunlu, otomatik iletim YOK | §11 |

**Referans uygulama:** ERPNext'in iki deseni (günlük expiry cron + Authorization Rule config
katmanı) mimarimize en yakın olanıdır; §6 ve §7.3 bilerek onlara benzer.
## 14) Kapsam dışı (v2) — bilinçli kesimler, **bitiş kriteriyle**

v0.1'in Q8 kesimleri gerekçesizdi ve bir tanesi (Ç10) canlı kodun gerisinde kaldı. v2'de her
kesim **ölçülebilir bir bitiş kriteriyle** yazılır:

| Kesim | Niçin | Bitiş kriteri (bu sağlanınca kesim düşer) |
|---|---|---|
| Bundle / kit (ana + opsiyon) | Kalem modeli önce düz çalışsın | dealer-network §5'in bundle kavramı ayrı iş emrine bağlandığında |
| 8 basamaklı fiyat merdiveni (List→Net) | Bayi hattı **PARK** (Recep 08-20) | Bayi hattı parktan çıktığında |
| ~~Misafir (hesapsız) teklif~~ **KABUL İÇİN DÜŞTÜ** (OPS-817, 22 Aralık 2026) | Bağlantı + 6 haneli kod akışı tasarlandı (§2.5.1) | Uygulama: D2 şema migration'ı + D3/D4 kod, ayrı onay; o güne dek kabul kapalı |
| Çok-seviyeli onay zinciri | v2'de tek seviye yeter (§7.3) | Eşik iki kademeye çıktığında |
| ~~Ekran yerleşimi~~ **DÜŞTÜ** | T133 v0 yazıldı (`44def9e8`) | §8.5 eklendi; T133 dosyası inince kaynak dosya adına çevrilir |
| E-imza (çizim) | Clickwrap hukuken eşdeğer (§7.1) | Karşı taraf sözleşmesi çizim imza şart koşarsa |

**Bu tablo bir söz senedidir:** bir kesimin bitiş kriteri sağlandığı hâlde cetvel
güncellenmemişse, bu Ç10 sınıfının tekrarıdır ve kod incelemesinde adıyla anılır.
## 15) Bekçi sözleşmesi — INV-QUOTE-2

INV-QUOTE-1'in R1–R6 kuralları **aynen geçerlidir** (SSOT tekliği, UI/DB simetrisi, soğurucu
terminaller, sahiplik+tenant, fiyat kolonlarına müşteri yazamaz, rota↔sayfa). v2 şunları ekler:

| # | Kural | Sebep |
|---|---|---|
| R7 | Vitrine ürün getiren her sorgu `status='active'` süzmesini taşır | §3.2 — pasif ürün sızıntısı; süzme bugün **sorgu başına** tekrarlanıyor (6 yer, ölçüldü), tek kapı yok |
| R8 | `quotes` INSERT politikalarında admin yolu **yalnız** `status='draft'` kabul eder | §4 — giriş durumu kilidi; admin `quoted` bir belgeyi doğrudan var edemez |
| R9 | Müşteri kabul politikasının `with check` bloğu §7.2'nin **beş şartını** taşır | §7.2 — değer kapısı; biri düşerse kabul kanıtsız/eski revizyonda/süresi geçmiş olabilir |
| R10 | `draft → quoted` geçişinde `valid_until` ve `currency` NOT NULL | §6, §8 — süresiz/para birimsiz belge yayımlanamaz |
| R11 | Yayımlanan revizyon, öncekini **aynı işlemde** `superseded` yapar; iki canlı revizyon oluşamaz | §5/2 |
| R12 | Kabul, `superseded_by is null` olan kayıtta gerçekleşir | §5/3 — rev-2 yayındayken rev-1 kabul edilemez |
| R13 | Kabul gerçekleştiğinde bildirim ucu **çağrılır** | §12 — Dolibarr #20204 sınıfı |
| R14 | Müşteri yüzü sorgularında `sales_project_id` üzerinden **başka muhatabın** teklifi görünmez | §2/3 — çoklu-taraf izolasyonu; ihlali ticari felaket |

| R15 | `user_id` boşken (önce ya da sonra) ya da kanal `link_code` iken `converted` **DB tarafından** reddedilir; `accepted` yalnız bağlantı + kod KANIT satırıyla (`eylem = 'kabul'`, aynı teklif, kiracı, revizyon; `is distinct from`) geçer, başka her yol reddedilir; dolu `user_id` boşaltılamaz, durum ve `user_id` aynı güncellemede değişmez; ek teyit gerekiyorsa teyit damgası + teyit eden `user_id`'den bağımsız aranır | §2.5, §2.5.1 — muhatap kilidi; ekran kapısı sayılmaz. Ayırt edici kol zorunlu: kanıt var → geçmeli, yalnız kanal/damga var → reddedilmeli, istek kanıtı var → reddedilmeli, `user_id` doldurulup sonra boşaltılan yol reddedilmeli (`sts61-teklif-kabul-pg.test.ts`) |
| R18 | `accepted` yazan HER çağıran için `superseded_by is null`, süresi geçmemiş ve `accepted_revision_no = revision_no` (NULL reddedilir) | §5/3, §6 kapı 2, §7.2 — süre/sürüm kapısı tetiktedir |
| R19 | Kabul kanıtı değişmez (UPDATE/DELETE/TRUNCATE reddi); `service_role` kanıtta yalnız SELECT (yazım DEFINER fonksiyondan); belirteç, kod, eylem ve maske fonksiyonları yalnız `service_role` EXECUTE; kanıt belirtecine bileşik bağlı. **Kanıt, `service_role` anahtarının ve HMAC sırrının gizliliği kadar güvenilirdir.** Açık madde (ayrı kart): `quoted` iken `contact_email` değişimi kod adresini değiştirir | §2.5.1 — kanıt değişmezliği; ACL adıyla REVOKE |
| R16 | `contact_name`/`contact_email`/`contact_phone` NOT NULL; kimliksiz teklif satırı oluşamaz | §2.5 — kimlik ekseni |
| R17 | Hesapsız teklif hiçbir müşteri SELECT politikasından dönmez | §3.3 — sahiplik yüklemi NULL ile eşleşmemeli |

**⚠ R9'un İKİ ŞARTI HENÜZ POLİTİKADA DEĞİL — adıyla, gizlenmeden (2026-08-26).**
`accept_ip` ve `accept_declaration_version` NOT NULL şartı `quotes_update_customer_decision`
politikasına **yazılmadı**. Gerekçe ölçüldü, tercih değil: bu iki alanı yazabilecek tek
taraf istemcidir (kolon-grant `authenticated`'a verilir), ve **istemciden gelen IP kanıt
değil BEYANdır**. Şartı koymak kanıt üretmez; istemciyi değer uydurmaya zorlar ve ortaya
*kanıt gibi görünen* bir alan çıkarır — bu, hiç alan olmamasından daha tehlikelidir.
Doğru çözüm **sunucu tarafında damgalayan bir kabul ucu**dur (RPC/Edge) ve o **ayrı bir
kalemdir**. O uç inene kadar R9 üç şartla koşar (`superseded_by is null`,
`valid_until >= now()`, `accept_recorded_by is null` + kanal/revizyon pini) ve bu satır
eksiğin **bitiş kriteridir**: sunucu damgalı uç indiği gün iki şart politikaya girer ve
bu paragraf silinir.

**⚠ §3.1 `currency` hücresi ile R10 arasındaki fark bilinçlidir.** Kolon NULLABLE'dır;
NOT NULL şartı `draft → quoted` geçişinde tetiktedir. Kolon düzeyinde NOT NULL, DEFAULT
gerektirirdi ve DEFAULT bir **türetmedir** — INV-CURRENCY-1'in yasakladığı şey. DEFAULT'suz
NOT NULL ise canlı RFQ yazma yolunu kırardı (ölçüldü: `quoteService.ts` currency göndermiyor).

**Ölçüm biçimi zorunlu:** kurallar **etki** ölçer, metin değil. R9/R12 için ayırt edici kol
şarttır — yalnız ret gözlemi "kanal kapalı" hâlinden ayırt edilemez; **kabul eden bir kol**
da denenmelidir. R15 için kabul eden kol: `user_id` dolduruldu → AYNI geçiş **geçmeli**;
yalnız ret gözlemi "tetik hiç çalışmıyor" hâlinden ayırt edilemez. R17 için: hesap bağlanınca
AYNI belge müşteri sorgusundan **dönmeli**. Yöntem (KVKK §3.6 kapanış kanıtının yöntemi: `begin … rollback`, prod'a sıfır yazma).

Bekçinin kendisi **bilerek bozularak** kırmızı gösterilir; geçmesi çalıştığını kanıtlamaz.
Yorum sıyırma `[^\r\n]` ile yapılır (CRLF fantomu, T017 dersi).
## 16) Migration planı — TEK migration, Recep kapısı

**Dar `converted` migration'ı İPTAL** (Recep 08-20). Şema değişikliği v2 tasarımı onaylandıktan
sonra **tek bir migration** olarak iner:

1. `venthub_quotes_status_check` → §4'ün genişletilmiş kümesi
2. `enforce_quote_status_transition` → §4 haritasının aynası
3. Başlık alanları (§3.1) — revizyon, süre, para birimi/toplam, kabul kanıt seti, proje/muhatap, köprü
4. Kalem alanları (§3.2) + `product_id` NOT NULL'a çekilir
5. RLS: admin INSERT politikaları (Ç1/Ç2), müşteri kabul politikasının sertleştirilmesi (§7.2),
   Satış Projesi izolasyonu (§2/3)
6. Expiry cron işi (§6, kapı 1) — ⚠ **AYRI ONAYLA KURULUR, bu migration'ın parçası
   DEĞİLDİR.** Karar OPS/AUTH 2026-08-26: cron kurulduğu an **periyodik prod yazımı**
   başlar; bu, tek seferlik bir şema değişikliğinden farklı bir risk sınıfıdır ve
   kendi Recep onayını hak eder. Şemayı kuran migration cron'suz iner; §6'nın
   **kapı 2'si** (kabul anındaki `valid_until >= now()` şartı) zaten tetikte ve
   politikada olduğu için süresi geçmiş teklif cron hiç koşmasa bile kabul edilemez
7. **Muhatap kimliği (§2.5):** `user_id` NULLABLE'a çekilir; `contact_name`/`contact_email`/
   `contact_phone` NOT NULL eklenir; muhatap kilidi `enforce_quote_status_transition` içine yazılır

⚠ **İSTİSNA — bu tek migration'ın parçası olmayan şey:** `venthub_quote_items.selection_context` (§3.2.1) STS-3'ün küçük ve
bağımsız migration'ıdır; ERP-2'yi beklemez ve bu listeye girmez.

⚠ **NOT NULL kısıtı MEVCUT satırlarda da koşar.** Bugün `venthub_quotes` 0 satır olduğu için
bedeli sıfır; modül kullanılmaya başladıktan sonra aynı kısıt geriye dönük ihlal üretir. Kısıt
eklenmeden önce canlı DB'de ihlal sayısı **merge öncesi** ölçülür.

**Bugünkü şema — ölçüldü (2026-08-23, canlı `information_schema.columns`):** `venthub_quotes.user_id`
şu an **NOT NULL**. Yani §2.5 kilidi bir ekleme değil, önce bir **gevşetmedir** (`drop not null`)
ve ardından gelen kilit tetikte kurulur. Sıra tersine çevrilirse hesapsız belge hiç oluşamaz.

**Göç riski SIFIR — ölçüldü:** `venthub_quotes` 0 satır, `venthub_quote_items` 0 satır. **Yeniden ölçüldü 2026-08-23: hâlâ 0/0** (bu iddia
zamanla bayatlar; kısıt eklenmeden önce tekrar ölçülür). Bu,
şemayı bugün doğru kurmak için elimizdeki en ucuz penceredir; modül kullanılmaya başladıktan
sonra aynı değişikliklerin bedeli veri göçüyle birlikte artar.

⚠ **Migration merge edildiği an prod'a uygulanır** (CLAUDE.md kural 13). Bu PR yalnız
**tasarımdır**; migration ayrı PR'dır ve merge kararı **yalnız Recep'e** aittir.

---

## İlişkili cetveller

`commerce-domain-map-standard.md` (§5 köprü-1) · `dealer-network-standard.md` (§5 CPQ hattı) ·
`legal-compliance-standard.md` (§3.6 iki-kapı deseni) · `pricing-standard.md` (fiyat otoritesi) ·
`erp-workspace-design-standard.md` (T133 — ekran yerleşimi buraya bağlanacak) ·
`measurement-discipline-standard.md` (K1–K13; bu belgedeki her ölçüm o kurallara tabidir).
