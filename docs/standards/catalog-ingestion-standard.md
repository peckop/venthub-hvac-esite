# VentHub Katalog İçe-Alım Standardı (Cetvel) — v1.0

> **Bu dosya nedir?** PDF kataloglardan **hatasız ürün verisi** üretip Supabase'e almanın cetveli.
> Worker (Antigravity CLI, `.agent/skills/venthub-catalog-importer`) **bunu izler**; çıktı = insan-doğrulanabilir
> CSV. "Hatasız" demek, CSV kolonlarının + kategori eşlemesinin + fiyat kuralının **önceden sabit** olması demektir.
>
> **Neden var?** `venthub-pdf-ingestor` (ağır Docling/pydantic hattı) görsel-çıkarım yöntemine **kafa-kafaya kaybetti
> ve EMEKLİ** (12 ürüne 48 dosya, boş kit kodları, 105 kritik jidoka). Diriltilmez. Yöntem = görsel çıkarım + NotebookLM hakem.

---

## 0. Hızlı başlangıç — worker ilk işler (proje: `venthub-pdf-ingestor`)

1. **PDF'leri indir → `avensair.com/kataloglar`** (24 katalog: Vortice broşürleri **+** Avensair fiyat listesi, **hepsi burada**).
   Klasör yapısına yerleştir (§2 workspace tree): spec katalogları `markalar/<marka>/<katalog>/01-input/`,
   fiyat listesi `ticaret/avensair-fiyat-listesi-2026/01-input/`.
   *(Vortice.com orijinalleri **opsiyonel** — yalnız azami spec hassasiyeti gerekirse; Avensair kopyaları sadıktır.)*
2. **Skill HAZIR** — `<ingestor>/.agent/skills/venthub-catalog-importer/` zaten **CSV-akışına güncel** (controller yaptı, standartla birebir). Düzenleme gerekmez; sadece çalıştır.
3. **Pilot ile başla:** TEK katalog (ör. `vortice/konut-fanlari`) + fiyat listesi → 1 CSV → Recep teyit eder. Tuttuysa kalanı batch-batch.

> Tüm kurallar aşağıda (§1–§8) — **tekrar yok.** Kademe 1'de DB'ye **YAZMA** (Kademe 2 = controller).

---

## 1. Çekirdek model: Vortice (üretici) → Avensair (bayi)

| Ne | Kaynak | Defter ID |
|---|---|---|
| **Spec / içerik** (debi, basınç, güç, ses, ölçü, açıklama, görsel) | **Vortice** (üretici, otoriter) | `0e5d2a83-e94f-433a-90e2-4c45b1e3730a` |
| **Ticaret** (ne satıyoruz, TR-KOD, **€ alış**, KDV, kur) | **Avensair** (TR bayi, satış otoritesi) | `e3b18fa3-6310-4067-9873-2deb847d15a8` |

- **Köprü = model kodu** (Vortice `cod. 61121` = Avensair `KOD 61121`). İki kaynağı bu bağlar.
- ⚠ **Kodun biçimi hakkında varsayım YOK.** Kod salt sayısal (`61121`, `11313`), **dört haneli**
  (`1200`, `1355`), alfanümerik (`NS311280`, `NX313290`), **boşluklu** (`ENKEC 155`)
  ya da uzun/karışık (`253080106XN`) olabilir. Kaynakta yazdığı gibi **birebir** kopyalanır; kırpma,
  doldurma, yeniden biçimlendirme yoktur ve **biçimi tuhaf göründü diye satır atlanmaz**.
  (Ölçüldü — T119: yalnız beş haneli kod bekleyen bir çıkarım **74 ürünü** düşürdü, bunların 7'si dört haneliydi.
  Kayıt: `docs/audits/t119-katalog-cikarim-dogrulama-2026-08-20.md`)
- ⚠ **Köprü kaynakta TEKİL DEĞİL — açık karar.** Aynı model kodu birden fazla ürüne ait olabilir
  (ölçüldü: 543 kodun 41'i mükerrer, ~20'si farklı fiyatlı gerçek çakışma; ör. `43151` hem
  VORT QBK SAL KC EVO 315 hem TORRETTE TR-A 315 ATEX). Bu cetvel kodu "köprü" saymaya devam eder,
  ama **tekillik garantisi vermez**. Bileşik anahtara mı geçileceği yoksa çakışmanın kırmızı mı sayılacağı
  **Recep kararı bekliyor**; karar çıkana kadar aktarımda tekillik kısıtına güvenilmez.
- **Mağaza = Avensair'in sattığı küme.** Vortice'de olup Avensair'in satmadığı kalemler (ev tipi yaz vantilatörü,
  mutfak davlumbaz, Ariett/Vort Press, gelişmiş HRV, VMC kanal, Vorticel MPC) **CSV'ye girmez**.
- **Avensair ticari şartları (sabit):** fiyatlar **Euro** · **%20 KDV hariç** · **TCMB Efektif Satış Kuru** · AVenS depo teslim.

---

## 2. İKİ KADEME — çıkarım ↔ yükleme (CSV = DB-agnostik sınır)

Süreç **iki bağımsız kademeye** ayrılır. Aralarındaki **CSV/Excel = sözleşme + tek kaynak gerçeği.**
Bir kademe diğerini bilmez → ayrı ayrı tekrar-koşulur veya değiştirilir.

**KADEME 1 — ÇIKARIM (PDF → CSV).** Ingestor projesi (Python runtime). **DB'ye DOKUNMAZ.**
İstenen seviyeye gelene kadar **tekrar koşulur**; Recep CSV'yi **onaylar/iterasyonlar.** Çıktı = kanonik CSV.
```
PDF → görsel çıkarım + çapraz-sorgu → CSV/Excel → [Recep teyit ↻ iterasyon]
```

**KADEME 2 — YÜKLEME (CSV → DB).** Ayrı çalıştırma, **yalnız onaydan sonra.** DB hedefi = **ADAPTÖR/parametre:**
bugün **Supabase** (MCP / `supabase_writer`), yarın **yerel Postgres** veya başka — **CSV değişmez, yalnız hedef değişir.**
Controller yapar; fiyat + taksonomi modeli **burada** uygulanır (taksonomi+fiyat kilitliyken).
```
Onaylı CSV → loader(--target supabase|local) → DB
```

**Neden böyle:** (a) Kademe 1'i DB'ye hiç dokunmadan defalarca koş; (b) DB hedefini değiştir (Supabase ↔ yerel)
**yeniden çıkarmadan**; (c) CSV insan-okunur + versiyonlanabilir + tek gerçek. Eski skill'in "çıkar→JSON→doğrudan DB"
**füzyonu** bu yüzden ikiye bölünür — kaynak (PDF) ile hedef (DB) birbirine bağlı kalmaz.

### 📁 Workspace klasör yapısı (kırılımlı tree — TEMPLATE, örnek alın)

Klasörler **kaynağa göre** düzenlenir (marka → katalog); CSV'deki `category_slug` ise **hedefe göre**
(Avensair kategorisi). Source ile target **ayrı eksenler** — klasörü Avensair kategorisine göre değil
**markaya/kataloğa** göre kır. Bir katalog = bir klasör → kendi input + output'u izlenir, re-run temiz, batch karışmaz.

```
venthub/                                   # workspace kökü (ingestor projesi içinde)
│
├── markalar/                              # SPEC kaynakları — üretici markaları
│   ├── vortice/
│   │   ├── konut-fanlari/
│   │   │   ├── 01-input/                  # ham PDF (Vortice-Konut-Fanlari.pdf)
│   │   │   ├── 02-work/                   # sayfa PNG'leri + scratch (ara çıktı)
│   │   │   └── 03-output/                 # spec CSV (vortice-konut.csv)
│   │   ├── endustriyel-fan-serisi/        { 01-input · 02-work · 03-output }
│   │   ├── isi-geri-kazanim/              { 01-input · 02-work · 03-output }
│   │   └── hava-perdesi/                  { 01-input · 02-work · 03-output }
│   ├── nicotra-gebhardt/
│   │   └── radyal-fanlar/                 { 01-input · 02-work · 03-output }   # DD/AT/ADH/RDH
│   ├── danfoss/
│   │   └── frekans-konvertorleri/         { 01-input · 02-work · 03-output }   # VLT FC101/FC102
│   └── avens/                             # AVenS kendi üretimi
│       ├── siginak-bvu/                   { 01-input · 02-work · 03-output }
│       ├── hucreli-aspirator/             { 01-input · 02-work · 03-output }
│       └── isi-geri-kazanim/              { 01-input · 02-work · 03-output }
│
├── ticaret/                              # COMMERCE kaynağı — bayi (markalar-üstü, çapraz keser)
│   └── avensair-fiyat-listesi-2026/
│       ├── 01-input/                      # Avensair 2026 fiyat listesi PDF
│       └── 03-output/                     # avensair-fiyat.csv (model_code → KOD + € fiyat)
│
└── _birlesik/                            # MERGE — Kademe 2 (yükleme) girdisi
    └── venthub-products-master.csv        # spec + ticaret, model_code ile birleşmiş, yüklemeye hazır
```
> `{ 01-input · 02-work · 03-output }` = aynı 3 alt-klasör (yer için kısaltıldı).

**Kurallar:** klasör adı kebab-case + **ASCII** (ş/ı/ç/ğ → s/i/c/g); `01/02/03` önekleri pipeline sırasına dizer
(ham→ara→final); `markalar/`=spec · `ticaret/`=Avensair € fiyat · `_birlesik/`=birleşmiş final (`_` öneki en üste sıralar).

---

## 3. CSV şeması (SÖZLEŞME) → **`csv-import-export-standard.md` (FORMAT SSOT)**

> ⚠️ **CSV'nin biçimi bu cetvelde TANIMLANMAZ — tek SSOT `csv-import-export-standard.md`.** Bu dosya *yöntem*
> cetvelidir (kaynak, hakem, kategori-harita, kapılar); CSV'nin kolonları/kodlaması/kalite-kapısı **format
> cetvelinindir.** Mükerrerlik = drift = kontrol kaybı; o yüzden burada şema **tekrarlanmaz**, oraya bakılır.

Worker'ın üreteceği CSV'nin **tam kolon listesi + kodlama (`utf-8-sig`, `;` ayraç) + flat `spec_` mimarisi +
slug kuralı + Jidoka kalite kapısı** → **`csv-import-export-standard.md`**. Özet hatırlatma (otorite orada):

- **Teknik özellikler flat `spec_` kolonları** halinde yazılır (DB'de JSONB; loader Kademe-2'de flat→JSON katlar).
  *(Eski "tek `specs_json` kolonu" önerisi emekli — gerekçe format cetveli §0.)*
- `model_code` = köprü (zorunlu); `purchase_price_eur` = **€ alış, TL gömme yok** (fiyat motoru → `pricing-standard.md`).
- `category_slug`/`subcategory_slug` = **canlı DB slug'ı, birebir** (icat etme; eşleme anahtarı `avensair_section`, bkz format §3).
- `confidence` (`ok`/`conflict`/`missing`) → `ok` dışı = insana işaretli.

---

## 3.1 Seri, BÖLÜM BAŞLIĞINDAN türetilmez (2026-08-27)

> Bu madde bir **yöntem** kuralıdır. `series` kolonunun biçimi/zorunluluğu format cetvelinin işidir
> (`csv-import-export-standard.md`); burada yazan şey, o kolonun **neyden türetileceğidir**.

**Kural.** Seri **ürün adından** türetilir. `avensair_section` (katalog bölüm başlığı) bir
**kategori adayıdır**, seri değildir — `marka + bölüm başlığı` birleştirerek seri üretmek yasaktır.

**Niçin — ölçülmüş hasar (2026-08-27, 28 çıkarım dosyası + fiyat listesi HQ sürümü).**
Çıkarım CSV'lerinde `series` alanı **yoktu** (28 dosyanın 0'ında). İçe alım seriyi bölüm
başlığından uydurdu ve **beş ayrı hata sınıfı** doğdu; hiçbirini hiçbir kapı görmedi:

| # | Hata sınıfı | Somut örnek | Sonuç |
|---|---|---|---|
| 1 | Bölüm başlığı seri sanıldı | "DAVLUMBAZ FANLAR" → *AVenS Davlumbaz Fanları* serisi | **AVenS o ürünü hiç üretmiyor** (fiyat listesi s.36). Uydurulan serinin altında 3 aksesuar kaldı |
| 2 | Alt başlık bölüm sanıldı | s.69'un gerçek bölümü *ISI GERİ KAZANIM CİHAZLARI*; "ELEKTRİKLİ ISITICILAR" onun altındaki iki tablodan biri | Suyla ısıtan sulu batarya, elektrikli ısıtıcı serisine girdi — 8 model yanlış seride |
| 3 | Fiyat listesi sahibi marka sanıldı | AVenS listesindeki satırların tamamı `brand=AVenS` damgalandı, içindeki **Danfoss FC-51** dahil | Danfoss ürünü AVenS markasıyla ve davlumbaz serisinde |
| 4 | Sayfa altı aksesuar tablosu ürün sayıldı | hız anahtarları s.27 **ve** s.36'da tekrar ediyor | Aksesuar, fan serisinin modeli oldu |
| 5 | Aynı ürün hattı iki seride | Lineo, hem *VORT Commercial In-Line* (Ticari) hem *Lineo Quiet* (Konut) altında | Aynı hat **iki ana kategoride** |

Ayrıca **sütun kayması** sessizce geçti: 6 satırda Kcal/h değeri `model_code`, "UYGUN MODEL"
sütunu `name` sanıldı. Bu yakalanabilirdi — o satırların **fiyatları doğru gelmişti**, yani
fiyat üzerinden çapraz doğrulama mümkündü ve yapılmamıştı.

**Kalan borç (görünür kılınıyor, kapatılmış değil):** düzeltme yalnız 4 AVenS CSV'sinde
uygulandı (35/35 satır `series` dolu). **Diğer 24 marka CSV'sinde `series` kolonu hâlâ yok.**

---

## 4. Avensair 27-bölüm → 2-seviye kategori haritası (gruplama rehberi)

> Worker ürünü **Avensair bölümüne** göre gruplar. Nihai slug'lar `category-taxonomy-standard.md` ile kesinleşir;
> aşağısı çalışan eşleme (üst → alt).

| Üst kategori | Avensair bölümleri (no) |
|---|---|
| **Konut Tipi Havalandırma** | 08 Mini Aksiyal · 15 Santrifüj · 16 Çift Yönlü Aksiyel · 18 Duvar/Tavan Radyal |
| **Kanal Tipi Fanlar** | 22 Sessiz Yuvarlak · 24 Yuvarlak · 26 Kanal · 27 Dikdörtgen |
| **Çatı Tipi Fanlar** | 32 Yatay Atışlı · 35 Dikey Atışlı |
| **Endüstriyel Havalandırma** | 28 Hücreli · 29 Şömine-Baca · 30 Aksiyel · 36 Davlumbaz |
| **Radyal / Santrifüj Fanlar** | 41 Santrifüj · 46 Plug · 52–55 Nicotra Gebhardt (DD/AT/ADH/RDH) |
| **Ex-Proof (ATEX) Fanlar** | 38 Ex-Proof · 40 Ex-Proof Çatı |
| **Endüstriyel Tavan + Hava Perdesi** | 62 Nordik HVLS + Air Door · 64 Hava Perdesi |
| **Isı Geri Kazanım (VMC)** | 66 Isı Geri Kazanım |
| **Özel / Kontrol** | 56 Sığınak · 58 Frekans Konvertörü |

⚠️ **"Otopark Jet Fanları" ŞÜPHELİ:** Avensair "JET" = asit-ortam plastik çatı santrifüj fanı (41 altında), otopark jet
fanı DEĞİL. Worker bu serileri 41'e koyar; "otopark jet" diye ayrı kategori AÇMAZ (Vortice Vort Jet-A/R Avensair'de yok).

---

## 5. Çıkarım yöntemi (skill + hakem — tek AI'ya güvenme)

1. **Görsel ajan** Vortice broşürünü GÖZLE okur → o sayfadaki **TÜM** ürünleri eksiksiz çıkarır (enümerasyonda güçlü).
2. **NotebookLM hakem** her ürünü **atıfla** doğrular (kesin tek-değer + citation). Avensair defteri = satılıyor mu + € fiyat.
3. **Çelişki / eksik / tuhaf** → `confidence != ok` → **Recep'e işaretlenir** (CSV'de görünür).
4. **Kör güven YOK:** kanıt — AD900 kumandası, görsel ajan DOĞRU (RVG 1A/12835), NLM YANLIŞ (RVG 2A). Çelişince **ham atıf (katalog) hakem.**

---

## 6. Kapılar (zorunlu — ihlal = satır reddi)

- [ ] **Kategori = Avensair 27-iskelet** (§4); Vortice-şekilli kategori üretme.
- [ ] **Fiyat = € alış** (`purchase_price_eur` + `currency=EUR`); **TL gömme YASAK** (fiyat motoru hesaplar — `pricing-standard.md`).
- [ ] `model_code` her satırda dolu (köprü); boşsa flag.
- [ ] Avensair'in **satmadığı** kalem CSV'ye girmez (Vortice-only düş).
- [ ] `price=0` / eksik spec → satırı atma, `confidence` ile **flag**.
- [ ] **DB yazımı yok** — worker yalnız CSV üretir; Supabase yükleme controller + Recep onayı (dry-run default).

---

## 6.1 Aile↔içerik bütünlüğü kapısı — **INV-CATALOG-1** (v1.2, 2026-08-19)

> **Niçin eklendi:** T099. Müşteri "AVenS Davlumbaz Fanları" sayfasına girdi ve sepetine bir **hız
> anahtarı** düştü — çünkü o ailenin üç üyesinin üçü de aksesuardı, ailede tek bir davlumbaz fanı
> yoktu. Kod doğru davranıyordu (`?sku=` yoksa ilk varyant); yanlış olan **veriydi** ve hiçbir kapı
> onu görmüyordu. Ölçüm: `docs/audits/t099-aile-icerik-uyumu-2026-08-18.md`.

### Ne ölçülür, ne ölçülmez (dürüst sınır)

**ÖLÇÜLMEZ:** "aile adı içeriğine uyuyor mu" — bu bir **yargıdır**. Ne statik tarama ne SQL bunu
karara bağlayabilir. Kapı diye yazılırsa yalnız **sahte yeşil** üretir ve gerçek kusuru gizler.

**ÖLÇÜLÜR (SQL, kesin):**

| Kontrol | Neyi yakalar |
|---|---|
| `dup-name` — aile içinde çakışan ürün adı | Yalnız adı gösteren yüzey (sepet, e-posta, fatura) iki farklı ürünü aynı gösterir |
| `dup-label` — aile içinde çakışan `model_code`/`sku` | Varyant seçim yüzeyi anlamsızlaşır; **bugün 0, korunmalı** |
| `orphan` — ailesiz ürün | Kanonik vitrin adresi olmayan ürün |
| `brand-mix` — aile içinde birden çok (ya da boş) marka | Aile sınırının yanlış çizildiği |

Kapı: `scripts/db/checks/catalog-integrity.mjs` · taban: `catalog-integrity-baseline.json` ·
karar mantığının sınavı: `src/__tests__/conformance/catalog-integrity-gate.test.ts`.

### Cırcır (ratchet) — niçin "sıfır ihlal" istemiyoruz

Bugünkü 21 ihlal grubunun (74 satır) düzeltilmesi **prod yazımıdır → Recep kapısı**. Kapı bu yüzden
bilinen ihlalleri **adıyla ve gerekçesiyle** tabana yazar ve **tabanın dışındaki her yeni ihlalde
KIRMIZI** olur. Böylece sınıf bugünden itibaren geri gelemez; mevcut borç gizlenmez, **sayılır**.

- **Gerekçesiz taban satırı YASAKTIR** — kapı bunu kendi sınavında reddeder.
- **Taban yalnız küçülür.** Bir veri düzeltmesi yapıldığında ilgili taban satırını silmek,
  **o işin parçasıdır**; ayrı bir iş değildir.
- **Bayat taban satırı kırmızı YAPMAZ**, yalnız uyarır. Gerekçe betiğin başlığında: aksi hâlde
  Recep'in bir veri düzeltmesi, konuyla ilgisi olmayan bir şeridin PR'ını kırardı — yani kapı
  kimsenin hatası olmadığı bir anda **yanlış kırmızı** verirdi.
- **Uyar-geç modu YOKTUR.** Yeni ihlal doğrudan kırmızıdır.

### Bağlantı yüzeyi — ölçemeyen kapı YEŞİL DÖNMEZ

CI: `.github/workflows/db-advisor.yml` → iki iş. `catalog-integrity-precheck` **tek** ön-koşulu
ölçer (`SUPABASE_DB_URL`); `catalog-integrity` yalnız o varsa koşar (`needs` + `if`).

| Durum | Ne olur |
|---|---|
| Bağlantı dizesi var | Kapı koşar. Taban dışı yeni ihlalde **KIRMIZI**. |
| Bağlantı dizesi yok (ör. fork PR'ı) | Kapı işi **hiç koşmaz — "skipped"**. Atlanmış iş **başarılı değildir**; kimse onu "ölçüldü" diye okuyamaz. |
| Bağlantı dizesi var ama bağlanılamıyor | Betik çıkış **2** — "ÖLÇÜLEMEDİ", iş **KIRMIZI**. |

> ⚠️ **Bu tasarım bir düzeltmedir.** İlk hâlinde sır yokken betik `exit 0` veriyordu ve
> "ÖLÇÜLEMEDİ" yalnızca bir **etiketti** — iş **yeşil** dönüyordu. Yani kapı, ölçmediği bir şey
> için "geçti" raporluyordu: sessiz fail-open. Bunu dosyanın sahibi (EDGE) yakaladı ve kanıt
> istedi. Kural olarak yazılıyor: **bir kapı ölçemediğinde başarı raporlayamaz** — ya kırmızı olur
> ya hiç koşmaz. `src/__tests__/conformance/catalog-integrity-gate.test.ts` bunu iki iddiayla
> koruyor ve üç sabotajla kırmızı görüldüğü kanıtlandı (üst-dize tuzağı dahil:
> `SUPABASE_CA_CERTX` ilk iddiayı yeşil geçiyordu).

TLS doğrulaması **açıktır**; Supabase kök sertifikası `PGSSLROOTCERT` ile verilir (ölçüldü:
doğrulama açıkken bağlantı `self-signed certificate in certificate chain` ile ölüyor). Doğru
çözüm kökü **vermek**, doğrulamayı kapatmak değil — bağlantı prod DB kimlik bilgisi taşıyor ve
repo **PUBLIC**.

**Kökün tek kaynağı depodur:** `scripts/db/checks/supabase-root-2021-ca.pem`. Sır değildir —
halka açık bir belgedir ve elle yapıştırma adımı gerçek bir kusur üretti (ölçüldü: panoya
1366 baytlık **yanlış** sertifika düşmüştü; gerçek kök 2179 bayt). Rotasyon, bu dosyanın
gözden geçirilebilir bir commit ile değiştirilmesidir. **Sır-üstüne-geçer seçeneği yoktur ve
olmayacaktır:** görünmez bir pano ayarının doğrulanmış dosyayı sessizce ezmesi, tam da
onarılan kusurun geri gelmesi olurdu. Testte iki iddiayla sabitlendi — hiçbir iş
`SUPABASE_CA_CERT` okumaz ve `PGSSLROOTCERT` tam olarak **bir** kez atanır — ve ikisi de
sabotajla kırmızı görüldü.

> **Durum: ÖLÇÜYOR** (mekanizma ilanı kuralı — ilan, ilk gerçek koşumun kanıtına dayanır).
> 2026-08-19 07:38Z, PR #666: kapı prod DB'ye bağlandı ve şu satırı üretti —
> `toplam ihlal 21 | tabanda 21 | YENI 0 | bayat taban satiri 0` → YEŞİL.
> **Recep'ten beklenen bir şey yoktur;** eskiden burada `SUPABASE_CA_CERT` eklemesi isteniyordu,
> o adım **kaldırıldı**. Kökün depoya alınması bu bekleyişi tamamen ortadan kaldırdı.

---

## 6.2 Seri türetme kapısı — **INV-CATALOG-2** (ÖNERİ, 2026-08-27)

> **Durum: ÖNERİ — henüz ÖLÇMÜYOR.** Mekanizma ilanı kuralı gereği "ölçüyor" yazılamaz;
> ilan, ilk gerçek koşumun kanıtına dayanır. Bu bölüm kapının **sözleşmesidir**, ilanı değil.
> §3.1'deki hasar ölçülmüştür; kapı yazılmamıştır.

### Ne ölçülür (satır reddi)

| # | Kontrol | Karar | Neyi yakalar |
|---|---|---|---|
| 1 | `series` boş | **RED** | Alanın hiç gelmemesi. "Kapsam kararı" ile "alan gelmedi" **ayrı** basılır; sessiz atlama yok |
| 2 | `series` değeri `avensair_section` ile birebir eşit | **RED** | Bölüm başlığının seri diye yazılması (§3.1 hata sınıfı 1–2) |
| 3 | `brand`, ürün adından çözülen markayla çelişiyor | **UYARI + insan onayı** | Fiyat listesi sahibinin marka sanılması (§3.1 hata sınıfı 3) |

### Ne ölçülmez — dürüst sınır

Bu kapı **"seri dolu mu"** ve **"seri başlık değil mi"** sorularını cevaplar.
**"Seri doğru mu"** sorusunu CEVAPLAMAZ — o bir yargıdır ve katalog sayfasına bakan insana bağlıdır.
§6.1'in aynı gerekçesi burada da geçerli: ölçülemeyen şeyi kapı diye yazmak yalnız **sahte yeşil**
üretir. Kapının kapsamı, gerçek kapsamından geniş anlatılmasın diye bu paragraf yazıldı.

3. kontrolün **UYARI** olmasının sebebi de bu: marka çözümü ad üzerinden yapılır ve ad her zaman
markayı taşımaz; kesin olmayan bir çıkarımı **RED** yapmak, doğru satırları da düşürürdü.

**Bağlantılı:** `product-schema-standard.md` §11.4 / §11.4.1 (ayırt edicilik + veri borcu) ·
`csv-import-export-standard.md` (`series` kolonunun şemaya eklenmesi **oranın** işi) · §6.1 INV-CATALOG-1.

---

## 6.3 KAYNAK DİZİNİ — PDF doğrudan taranmaz, dizin okunur (REC-163, 2026-09-06)

### Niçin var

Her iş kataloğu **sıfırdan** okuyordu. Bitiş ölçütü "taradık" olduğu için kayıt kapanıyor,
üç gün sonra aynı PDF baştan taranıyordu. Ara ürün (sayfa metni, tablo hücreleri) her
seferinde atılıyordu. Recep'in tarifi: *"deterministik hâle gelmeli; boş tekrarlar nedeniyle
uzun zamandır patinaj yapıyoruz."*

**Kaynak dizini o ara ürünü kalıcı kılar.** Aynı hash → aynı çıktı; hash değişmediyse
yeniden çıkarım **yok**.

### Nerede

Veri deposu: **`venthub-pdf-ingestor`** (bu repoda değil — kaynak PDF'ler orada).

| Dosya | Ne |
|---|---|
| `kaynak-dizini/sayfalar.jsonl` | sayfa başına bir satır: `pdf_hash · dosya · sayfa · sayfa_sayisi · metin · tablo(satırlar) · arac · arac_surum` |
| `kaynak-dizini/manifest.json` | belge/sayfa sayıları, tablo/metinsiz sayfa, **takma adlar**, araç sürümü |
| `scripts/kaynak_dizini/cikar.py` | çıkarıcı |
| `scripts/kaynak_dizini/tazelik.py` | tazelik kapısı |

Ölçülen ilk sürüm (2026-09-06): **24 dosya → 23 belge · 1171 sayfa · 580 tablolu sayfa ·
12 metinsiz sayfa · 2,6 MB · çıkarım 6 dk 37 sn.**

### Nasıl koşulur

```bash
cd <ingestor>
python scripts/kaynak_dizini/cikar.py            # dizini üret (tablolu)
python scripts/kaynak_dizini/tazelik.py          # kapı: dizin kaynakla örtüşüyor mu
```

### ⛔ KURAL — hiçbir şerit/alt ajan PDF'i DOĞRUDAN taramaz

Katalog PDF'inde ne yazdığı sorusu **dizinden** cevaplanır. Dizinde yoksa **önce dizine
eklenir**, sonra okunur. K2 ikinci çıkarım turu da dizinden koşar, PDF'ten değil.

*Niçin kural: dizin kurulduğu gün ölçüldü — hiçbir cetvelde anılmıyordu. Bir ajan işe
başlayınca dizini bulamaz, PDF'leri açar ve baştan tarar; yani **kırmaya çalıştığımız
döngü, kendi ürettiğimiz artefaktın üzerinde yeniden kurulur**. Kurmak işin kolay yarısı;
kuralın yazılı olması asıl iş.*

### Determinizm (kabul şartı)

Aynı PDF iki kez → **byte-eşit** çıktı. Sınav: dizini iki kez üret, `sha256` karşılaştır.

**Bunu mümkün kılan karar: çıktı satırlarında ZAMAN DAMGASI YOK.** Damga yalnız
manifestte durur. Damga dizine konsaydı sınav her koşumda kırmızı verirdi — yani kapıyı
kendimiz öldürürdük.

Aynı sebeple `.gitattributes` dizini **LF**'e sabitler: `core.autocrlf=true` olan bir
depoda taze klon CRLF açar, çıkarıcı LF yazar ve dosya *hiçbir şey değişmeden* "değişmiş"
görünür — kapı ölçmesi gereken şeyi değil kendi ortamını ölçmüş olur.

### Tazelik kapısı — üç kırmızı sınıfı AYRI AYRI

| Sınıf | Ne demek | Ne yapılır |
|---|---|---|
| **DEGISMIS** | dosya dizinde var, hash farklı | üretici kataloğu güncellemiş → yeniden çıkarım |
| **EKSIK** | diskte PDF var, dizinde yok | dizine eklenir |
| **ARTIK** | dizinde kayıt var, diskte PDF yok | kaynak silinmiş/taşınmış → o kanıt **dayanaksız** |

"Bir şey değişti" demek yetmez; hangi sınıf olduğu **adıyla** basılır.
**Takma adlar EKSIK sayılmaz:** aynı hash'e sahip ikinci dosya dizinde kayıt olarak
bulunmaz, manifestte durur (ölçüldü: `vortice-brochure-mev.pdf` == `vortice_vort_mono_range_new.pdf`).
Bu ayrımı yapmayan kapı her koşumda yanlış kırmızı verirdi.

### Kanıt tablosu ve KANITSIZ mandalı

Her DB değeri bir kaynak sayfasına bağlanmaya çalışılır; **bağlanamayanlar sayılır ve
yayımlanır**. Dizin yalnız *içerdiğiyle* değerlendirilirse hep iyi görünür ve kanıtsız
kısım görünmez olur — "katalogda ne eksik" sorusunun ölçülebilir cevabı hiç doğmaz.

**KANITSIZ sayısı tek yönlü mandaldır: yalnız küçülür.** Büyüdüyse ya yeni veri geldi
(açıklanır) ya bir kaynak bağlantısı koptu (kırmızı).

İlk ölçüm (2026-09-06 v1): 4887 değer → aranabilir 3733 · bulunan 3434 · **KANITSIZ 299** ·
aranamaz (sayı/kod taşımayan) 1154 **ayrı sınıf**.

#### Arama, ailenin KENDİ kaynağıyla sınırlıdır (v2, aynı gün)

v1 değeri **dizinin tamamında** arıyordu; bir AVenS ürününün gücü Vortice'nin başka bir
ailesinin broşüründe "bulunmuş" sayılabiliyordu. Artık her aile yalnız **kendi kaynak
PDF'lerinde** aranır. Harita elle yazılmaz — `aile-kaynak-cikar.py` onu **taslaklardan**
üretir (taslak, ailenin hangi sayfalardan yazıldığının kaydıdır).

| | v1 | v2 |
|---|---|---|
| Kendi kaynağında bulunan | 3434 (herhangi bir kaynakta) | **3127** |
| Tek adaylı | 88 | **267** |
| Aday sayfa ortancası | 100 | **13** |
| Yabancı kaynakta geçen | kanıt sayılıyordu | **307** (ayrı sınıf) |
| KANITSIZ | 299 | **299** (mandal korundu) |

**Takma ad kuralı:** dizin bayt-aynı PDF'leri tek kayda indirger, ötekini `manifest.json` →
`takma_adlar` altında tutar. **Dosya adıyla filtreleyen her tüketici manifest'i okumak
ZORUNDADIR** — okumazsa takma adlı kaynak "yok" görünür (ölçüldü: MONO ailesinin 101 değeri
böyle kayboldu).

#### Birim dönüşümü kanıtsızı KAPATIR, gizlemez (artım 2)

DB bazı değerleri türev birimde tutar (`max_delivery_ls`), katalog başka birimde basar
(m³/h). Dönüşümle bulunan satırın `esleme_yontemi`'i **ayrıdır**
(`BIRIM_DONUSUMUYLE_BIRIME_BITISIK`) ve uygulanan dönüşüm satırda yazar — doğrudan
eşleşmeyle aynı kefeye konmaz.

**İki kural ölçümle konuldu, ikisi de sınavdan doğdu:**

1. **Sayı birimle BİTİŞİK aranır**, çıplak değil. Çıplak arama ayırt etmiyordu — katsayı
   kasten bozulduğunda bile 41–56 satır "kapanıyordu". Bitişik aramada doğru katsayı
   **109**, sabotaj katsayıları **0 · 1 · 0 · 1**.
2. **Asgari belirginlik:** dönüşümlü eşleme için gösterim en az **3 basamak** taşımalı.
   `11000 W → "11"` araması 46 sayfada "buluyordu"; 11 her katalogda geçer.

Yuvarlama toleransı bağıl ve dardır (%0,1): `719.44 l/s × 3,6 = 2589,984`, katalogda
**2590**; fark değerin kendi yuvarlanmasındandır. Geniş tolerans komşu modelin değerini
yakalar ve kanıt uydurur.

Sonuç (2026-09-06): **KANITSIZ 299 → 208**, tek adaylı 88 → **312**.
Kalan 208'in **166'sı eğri** — katalogda yalnız grafik; sayısallaştırma **Recep kararıdır**.

**Dürüst sınır — alan adı bunu itiraf eder:** "bulundu" satırındaki alan `kanit_gucu`
değil **`esleme_yontemi`** ve bugünkü değeri `SAYFA_ICINDE_GECIYOR`. Geçmek doğruluğu
**kanıtlamaz**: v2'de bile 3127 satırın yalnız 267'sinde tek aday sayfa var. Sayı sayfada
model adı olarak da geçebilir (`HF/S 315` ↔ `315 mm`). Sabotaj sınavı (aileye kasten yanlış
kaynak) satırların yalnız **%63'ünü** düşürdü: `100`, `230` gibi jenerik değerler her
katalogda geçtiği için **daraltma rastlantıyı azaltır, bitirmez**.
Ayrıntı → `docs/audits/icerik-hatti-kanit-daraltma-2026-09-06.md`

### `tenant_id`

Kanıt tablosu `tenant_id` alanını **taşır** — 2026-09-06'da ölçüldü: 3127/3127 satır dolu,
bugün tek kiracı (`d3b07384-d113-495f-a558-8c38634e0000`). Kiracı ayrımı
sonradan eklenirse veri geriye dönük yeniden üretilmek zorunda kalmasın diye alan baştan var.

### Eğri çizimi — grafikten nokta okuma (KTL-7, kararlar 318 · 319 · 320, 2026-10-08)

**Niçin var.** Hiçbir kitapçık fan eğrisini sayı tablosu olarak vermiyor; eğri her yerde yalnız GRAFİK
(tabloda yalnız model başına azami debi ve azami basınç var). Veritabanındaki 145 eğrinin 141'i üç noktalı
ve ortadaki nokta okunmamış, **hesaplanmış** (kök ve rakamlar: `docs/audits/ktl7-pq-egri-olcumu-2026-10-08.md`).
Üretici eğrileri 8–15 noktalı ve içbükeydir; seçici çalışma noktasını bu eğriden hesapladığı için az nokta
yanlış "yeter/yetmez" demektir. Yukarıdaki "KANITSIZ 208'in 166'sı eğri" satırının cevabı budur.

**Bu, §6.3 kuralının istisnası değil GENİŞLEMESİDİR.** Kuralın amacı "bir kez çıkar, kalıcı tut"tür. Eğri
çizimini okumak PDF'in çizim katmanını açar (metin taraması değil); bunu her ajan kendi başına yapsaydı aynı
sayfa yeniden okunurdu. Bu yüzden okuma dizinin **yeni bir çıktı türü** olarak girer: hash'li, deterministik,
tek betik. Ajan eğri okumaz; `egriler.jsonl`'dan okur.

**Kural 1 — nokta uydurulmaz.** Her nokta kitapçıktaki bir çizgi üzerinde ölçülmüş bir konumdur. Eksik
yeri formülle, komşu modelden ya da "makul değerle" doldurmak yok. Okunamayan sayfa `kapi` alanında
adıyla belirtilir, gizlenmez.

**Kural 2 — türetilen eğri etiketsiz taşınmaz.** `pq_curve` yanında `pq_curve_kaynak` gider
(`spec-axis-standard.md §2.3`: `kitapcik_tablo` · `kitapcik_grafik` · `turetilmis`). Kapı:
`scripts/kademe2-load/planla.mjs` `pqKapisi` — etiketsiz eğri ya da hesapla kurulmuş-ama-ölçüm-diye-etiketli
üçgen plan KIRMIZI (`scripts/kademe2-load/__tests__/planla.test.ts`, kapıyı kaldırınca test kırmızı).

**Çıktı türü.** `kaynak-dizini/egriler.jsonl` (ingestor), eğri başına bir satır. `cikar.py`'nin determinizm
kuralları AYNEN geçerlidir: zaman damgası yok, anahtarlar sıralı, LF, araç ve sürümü satırda.

| Alan | Anlamı |
|---|---|
| `pdf_hash` · `dosya` · `sayfa` | kaynak (`sayfalar.jsonl` ile aynı anahtar) |
| `profil_id` · `egri` | hangi okuma tarifi, hangi eğri (örn. `min_hiz`, `maks_hiz`) |
| `yontem` | `vektor` (A) ya da `raster` (B) |
| `noktalar` · `nokta_sayisi` | `[[Q m³/h, P Pa], …]`, Q artan, 0,1'e yuvarlı |
| `kalibrasyon` | eksen etiketlerinden uydurulan doğrunun azami artığı (Q, P) |
| `cipa` · `sapma_pct` | doğrulama çıpası (kitapçıktaki azami değer) ve ölçülen sapma |
| `kapi` | `tuttu` · `tutmadi` · `cipasiz` · `monoton_degil` · `okunamadi` (bölgede seçilen renkte çizgi bulunamadı) |
| `faz1_girer` | yalnız `kapi = tuttu` olan eğri veritabanına girmeye aday; geri kalanı çıkarılır ama girmez |
| `girdi_ozeti` | `sha256(pdf_hash + okuma tarifi + araç sürümü)`; aynı özet → yeniden çıkarım YOK |

**Yöntem.** Okuma tarifi (`kaynak-dizini/egri-profilleri.json`) sayfa, grafik bölgesi, eksen tipi (doğrusal /
log) ve çıpayı söyler; eksen etiketleri sayfanın kendi metninden okunur.

- **A — vektör (varsayılan).** Eğri PDF'te çizim yoluysa (`get_drawings`) köşe noktaları okunur, etiket
  konumlarıyla kalibre edilir. Çizim hassasiyetinde; görüntü yok.
- **B — raster.** Grafik görüntüyse eğri rengi piksel izlenir. **Yalnız çıpası olan sayfa `tuttu` alabilir**;
  çıpasız raster sayfa çıkarılır ama `cipasiz` işaretlenir ve veritabanına girmez.

**Kapı.** Eğrinin uç noktaları kitapçıktaki azami debi ve azami basınçla **±%2** içinde olmalı ve eğri
monoton azalmalı. Çıpa olarak kitapçıktaki azami değer tablosu kullanılır; tablosu olmayan sayfada (Nicotra:
çalışma noktası etiketi) çıpa tarifte açıkça yazılır, yazılmadıysa `cipasiz`.

**Faz 0 ölçümü (2026-10-08, salt okuma).**

| Sayfa | Yöntem | Sonuç |
|---|---|---|
| Vortice Commercial In-Line s.11–13 (LINEO 315 V0) | vektör, 0 görüntü | **±%2 kapısı TUTTU**: azami debi 1740 / 2301 m³/h (tablo 1740 / 2300), azami basınç 426 / 736 Pa (tablo 426,7 / 735,8); en büyük sapma %0,2; kalibrasyon artığı Q 0,9 m³/h, P 0,5 Pa. Min ve maks hız kademesi iki ayrı eğri olarak grafikte var |
| Nicotra ADH s.8 | vektör, log-log nomogram | çıkarım DENENMEDİ: çok eğrili log-log, azami değer tablosu yok → ayrı kart |
| SEAT 15 fişi s.2 | raster, 1094×1076 px (≈180 dpi), yarı-log | 3 eğri (2870 · 1450 · 930 d/dk) 15 · 8 · 5 nokta; kalibrasyon artığı Q ±2,1 m³/h, P %0,48; kapı SINANAMADI (fişte azami değer tablosu yok) → `cipasiz` |

**Betik.** `scripts/kaynak_dizini/egri_cikar.py` (ingestor, `cikar.py`'nin yanında; peckop/venthub-pdf-ingestor#1).
`python scripts/kaynak_dizini/egri_cikar.py --kontrol` bayat ya da eksik okumayı adıyla basar. İlk profil Faz 0
sayfası: Vortice LINEO 315 V0, maks hız sapma %0,12 · min hız sapma %0,47, ikisi `tuttu`. Sınav:
`scripts/kaynak_dizini/testler/egri_cikar_sinavi.py` (CI, yalnız stdlib: kalibrasyon, kapı, determinizm,
sabotaj) ve `egri_cikar_pdf_sinavi.py` (yerel, PyMuPDF ile sentetik PDF).

---

## 6.4 KATALOG DEFTERİ (NotebookLM) — soru yüzeyi, KANIT DEĞİL (K14, 2026-09-09)

**Recep kararı K14:** katalog kaynakları için **tek** NotebookLM defteri.
Defter kimliği: `8bb600d9-4342-4a74-88f5-e4e47dbeebc9`
İçeriği: **kaynak dizinindeki 58 belgenin birebir kendisi** (+ paket CSV'leri ve aile föyleri
hazır oldukça eklenir).

### ⛔KURAL — defter SORU sorulan yerdir, KANIT üretilen yer DEĞİL

| soru | nereye |
|---|---|
| *"bu ürün hangi katalogda geçiyor, nerede aramalıyım?"* | **defter** — hızlı, geniş, bulucu |
| *"bu değer kaynakta ne yazıyor?"* | **kaynak dizini** — sayfa + alıntı ile |

Defterin cevabı **tek başına bir katalog verisini doğrulamaz.** Her cevap
`kaynak-dizini/sayfalar.jsonl` üzerinde **dosya + sayfa + alıntı** ile karşılanır; karşılanmayan
cevap **kanıtsız** sayılır ve pakete `alinti` kolonu boş girer.

**Niçin bu sınır yazılı:** defter bir dil modelinin özetidir; kaynak dizini deterministik bir
çıkarımdır. İkisi çelişirse **dizin kazanır**. Bu ayrım yazılmazsa defter zamanla "hatırlanan
katalog" hâline gelir ve bu projede tam o sınıf hata yaşandı (bayat ikiz → yanlış hüküm).

### Dizin ↔ defter eşlemesi (kapı)

**Aynı liste kuralı:** kaynak dizinine giren belge **deftere de girer**.
Eşleme `sha256` üzerinden ölçülür — dosya adı değil, çünkü ad değişir içerik aynı kalır
(ya da tersi, ve ikisi de sessizce yanlış eşleşme üretir).

```
dizindeki belge kümesi  ==  defterdeki belge kümesi     → fark 0
fark varsa: dizinde VAR defterde YOK  → deftere eklenir
            defterde VAR dizinde YOK  → ⛔dizine EKLENİR, defterden silinmez
```
İkinci yön özellikle önemli: defterde olup dizinde olmayan belge, **hiçbir kapının görmediği
bir kaynak** demektir — cevaplar ondan gelir ama doğrulanamaz.

**Bugünkü durum:** yükleme OPS'ta, sayı bittiğinde panoya yazılacak. Bu madde kuralı
bağlar; **sayım ayrı bir ölçümdür ve bu belgeye sayı yazılmaz** (bayat sayı yalan söyler).

---

## 6.5 ⛔PDF BİR KEZ AÇILIR — patinaj kuralı (Recep kararı K15, 2026-09-09)

**Karar aynen:** *"PDF çıkarımı BİR KEZ. Eşleştirme MAKİNE işi, bir kez koşulur, sonuç pakete,
konu KAPANIR. Hiçbir iş PDF'i yeniden AÇMAZ."*

### Niçin bu madde var — bedeli ölçüldü

Bu kural bir tercih değil, **yaşanmış bir kaybın karşılığı.** Katalog hattı günlerce aynı
kaynaktan yeniden çıkarım yapmaya hazırlandı; ölçüldüğünde **ürünlerin zaten DB'de olduğu**
görüldü (s.42/43'ün 27 satırı `STORM Serisi` + `JET Serisi` altında, gerçek üretici
kodlarıyla). Yani yeniden üretim **zaten girilmiş verinin kopyasını** üretecekti.

Recep'in kendi teşhisi: *"saçma saçma patinaj çekiyoruz günlerdir"* ·
*"aynı veriyi tekrar tekrar çıkartmaya mı bakıyorsun?"*

⭐**Kök neden — YANLIŞ SORU:** hat *"CSV eksiksiz mi"* sorusunu çözüyordu, doğru soru
**"hedefte ne eksik"**ti. İkisi aynı şey değil. Doğru soru **tek sorguyla** cevaplandı.

### Kural — hangi soru nereye gider

| soru | yer | PDF açılır mı |
|---|---|---|
| *"bu ürün hangi kaynakta geçiyor?"* | **defter** (§6.4) | ❌ |
| *"kaynakta ne yazıyor?"* | **kaynak dizini satırı** (sayfa + alıntı) | ❌ |
| *"bu değer doğru mu?"* | **paket CSV'si** — `kaynak_dosya`/`kaynak_sayfa`/`alinti` kolonları | ❌ |
| *"dizinde hiç yok"* | **dizine EKLENİR** (`cikar.py`) — bir kez | ✅ tek sefer |

⛔**Şüphe PDF açmak için gerekçe DEĞİLDİR.** Şüphe doğduğunda: deftere sor → dizinde doğrula.
Dizin cevap veremiyorsa eksik olan **dizindir**, ve çözüm PDF'i açmak değil **dizini
tamamlamaktır** — bir kez, kalıcı olarak.

### Eşleştirme: bir kez koşar, sonuç PAKETE yazılır

Kaynak eşlemesi (`kaynak_dosya` · `kaynak_sayfa` · `alinti`) **makine işidir**, bir kez koşar,
sonucu pakete girer ve **konu kapanır**. Aynı eşleme ikinci kez koşulacaksa gerekçesi
**kaynağın değişmesidir**, "emin olamadım" değil.
*(Bkz. `work-doesnt-stale-by-time-only-by-change` — iş zamanla bayatlamaz, değişimle bayatlar.)*

### Gözle kontrol: TEK GEÇİŞ, isteğe bağlı, PDF'siz

Recep'in gözle kontrolü **paket CSV'leri üzerinde** yapılır, **tek geçiştir** ve
**isteğe bağlıdır**. *"Gözle okuman lazım"* diye iş geri döndürülmez.
Şüpheli değer **çelişki listesine** yazılır ve **tek kararla** çözülür — döngü açılmaz.

---

## 6.6 BAĞ KURMA — tekillik gereklidir ama YETERLİ DEĞİLDİR (2026-09-09, OPS kabulü)

Belge ↔ aile, kod ↔ ürün, değer ↔ kaynak: bu hattın işi büyük ölçüde **bağ kurmaktır.**
Bağların çoğu bir **simge eşleşmesiyle** kurulur (dizin adı, dosya adı, kod parçası).
Kural üç maddedir ve üçü de sahada ödenmiştir.

**1. Simgenin TEKİL olması bağın DOĞRU olduğunu göstermez — alanın ANLAMI da ölçüte girer.**
`belgeler.csv` koşumunda `jet` simgesi tüm ailelerde tekildi; buna rağmen Vortice'in
*"vort jet fan system"* broşürü SEAT'in **JET ailesine** bağlandı. İki ayrı ürün dünyası,
aynı kelime. Kapı **anlam ekseninden** geldi: belgenin markası ile ailenin markası
ayrışıyorsa bağ **kurulmaz**. Ölçüt keskin olabilir ve yine de yanlış EVRENDE ölçüyor olabilir.

**2. Karşılaştırılan alanın kendisi de ölçülür, varsayılmaz.**
Aynı kapıyı kurarken ailenin markasını `brand_id`'den okumak yetmedi: **kolon çoğu üründe
BOŞTU** (JET serisinin 21 ürününün hepsinde), marka serbest metin `brand` kolonunda
duruyordu. Tek kaynağa güvenen kapı **sessizce kör** olurdu — hiçbir bağı reddetmez,
yeşil görünürdü. *Kolonun dolu olduğu varsayılmaz, sayılır.*

**3. Genel kelime simge değildir.**
`atex` · `evo` · `range` · `serisi` gibi son ekler tesadüfen eşleşip **dört yanlış bağ**
üretti (`vort-e-atex` → `vorticent-cms-atex`, `radon-range` → `deumido-range`).
Simge kademesi **kısa ayırt edici koda** (≤5 karakter, genel-kelime listesi dışı) sınırlanır.

### Bağ bir KANIT MI, NOT MU — kolonda yazar

Dizin adından ya da dosya adından türetilen bağ bir **tahmindir**. Tabloda kalır ama
**hangi kademeden geldiği kolonda adıyla yazılır** (`eslesme_kaynagi`). Hiçbir kademe
tutmazsa satır **yine yazılır**, hedef hücre **boş kalır**: belgeyi tablodan düşürmek onu
görünmez yapardı, kanıtsız bağ kurmak ise yalan olurdu. Bu, `url_kaynagi` kuralının
(`web_kaynagi_ekle.py`, §6.3) aynı kalıbıdır — hat boyunca **tek kalıp**.

## 6.7 TAŞINABİLİR KATALOG PAKETİ — tazelik kuralı (REC-212, OPS hükmü 2026-09-24)

Paket (`<ingestor>/paket/`, git'e girmez) canlı kataloğun dosya kopyasıdır: `ham/*.jsonl` (doğruluk kaynağı,
`katalog-disa-aktar.mjs`) + insan-okur CSV'ler (`katalog-paket-uret.mjs`). İki sınama: ham↔canlı
(`katalog-geri-yukle.mjs`, kuru koşum) ve CSV↔ham (`paket-csv-dogrula.mjs`); ikisi de **sıfır fark** ister.

### ⛔KURAL — bayat paket hiçbir şeyin kaynağı olamaz

Paket her canlı yazımda kendiliğinden bayatlar. **Olay (2026-09-24):** ham döküm 09-10 tarihliydi ve canlıdan
316 satır farklıydı (281 ürün, 34 aile — iki haftanın onaylı yazımları); "paket kazanır" kuralıyla bir
geri yükleme ya da slug/Faz 2 karşılaştırması o yazımları **sessizce geri alırdı**.

- Paket bir işe kaynak olmadan önce (adres yayını, model slug'ı Faz 2, geri yükleme, bayi sürümü, PIM
  aktarımı) `node scripts/icerik-hatti/katalog-karnesi.mjs --kapi` koşulur; **"Katalog paketi tazeliği"
  satırı TAZE değilse iş başlamaz** (çıkış 1). Onarım tek: paketi yeniden üret (iki betik + iki sınama).
- Ölçüt zaman damgası değil **tablo parmak izidir** (`paket-tazelik.mjs`): manifest'teki her tablonun sha256'sı
  canlıdan aynı fonksiyonla yeniden hesaplanır. Damga kıyası körüdür — `categories.updated_at` tetiksiz,
  `product_images`'ta updated_at yok, silinen satır iz bırakmaz.
- Canlıya onaylı bir katalog yazımı yapan iş, yazımdan sonra paketi yeniden üretir ya da raporunda "paket
  bayatladı" diye yazar.

## 6.8 ARAMA MERDİVENİ — "bulunamadı" hükmünün koşulu (KTL-44, Recep'in 15 Ekim 2026 bulgusu)

Bir ürünün resmî üretici belgesi için **"bulunamadı" hükmü altı basamağın hepsi denenip her biri için denenen
adres yazılmadan verilemez.** Kök sebep ölçüldü: iki belge "bulunamadı" listesindeydi ve ikisi de resmî
sitedeydi — Casals AF Catálogo técnico 2024 (1153 s., casals.com flipbook görüntüleyicisinin içinde, indirme
adı sayfa kaynağında yok) ve Nicotra `Katalog-DDMB-DDM-DD-eng.pdf` (181 s., üreticinin İsveç ülke sitesinde).
**Asıl ders menü gezintisidir:** Casals kataloğu sitenin kendi menüsünde duruyordu (casals.com/en → Documentation →
Document library → ATEX fans; kapaktaki "Technical Catalogue" flipbook'u açıp indirmeyi oradan veriyor); arama
kutusuyla ve tek sayfa okumayla yetinildi, Documentation altındaki Certificates, Manuals, Standards, Document
library ve Price lists bölümleri açılmadı. Arama ayrıca tek kanallıydı: küresel site + İngilizce dosya adı.

| Basamak | Nereye bakılır | Not |
|---|---|---|
| 1 | **Menü gezintisi:** üreticinin sitesinde menüden belge bölümüne in (Documentation, Downloads, Document library, Descargas, Katalog…), **her ürün grubunun belge sayfasını tek tek aç** | arama kutusu ve dosya adı araması YETMEZ; başlık araması PDF gövdesini kapsamaz, "0 sonuç" kanıt değil |
| 2 | Üreticinin ülke/bölge siteleri (`.se` `.de` `.it` `.es` `.fr` `.co.uk` `.com.tr` …) | yalnız üreticinin kendi alan adları; distribütör ve bayi sitesi sayılmaz |
| 3 | Çevrimiçi katalog / flipbook görüntüleyicileri (FlippingBook, Issuu, `…/flipbook/…`) | indirme düğmesi çoğu kez adres olarak sayfa kaynağında yok; tarayıcı indirme kaydından (Zone.Identifier `HostUrl`) okunur |
| 4 | Üreticinin kendi dilinde dosya adı ve arama sözcüğü | Catálogo técnico, Katalog, Catalogo generale, fiche technique, Datenblatt |
| 5 | Arama motoru: `site:<üretici alanı> filetype:pdf <seri adı>` | alan adı basamak 1-2'den bilinen üretici alanıdır |
| 6 | Chrome ile 403 / oturum aşımı (claude-in-chrome) | basamak 1-5'te 403 alınan adres varsa denenir; yoksa "denenmedi: 403 yok" yazılır |

**Kurallar**

- Her basamak için en az bir **denenen adres** (ya da "denenmedi: <neden>") ve **sonuç** yazılır; boş basamak
  hüküm vermeyi engeller. Yazılmamış basamak "denenmedi"dir, "yok" değildir.
- "Yok / bulunamadı" hükmünden önce arama kökünün var olduğu ve beklenen sayıda sonuç döndüğü ölçülür
  (var olmayan klasör ya da boş sonuç sessizce "yok" verir; §6.5 patinaj dersi).
- Hüküm dört değerden biridir: **indirildi** (resmî adres, bayt, sha256, klasör yolu) · **gerçekten yok**
  (altı basamağın adresleri + çekirdek ad araması) · **seçici yazılımında** (hesap/oturum gerekir; seçici adresi +
  hesap yok notu) · **aksesuar, veri broşürde** (kalem bağımsız ürün değil, örn. fanın montaj kasası; kod ve açıklama
  üreticinin broşüründe: dosya + sayfa + açıklama yazılır; "gerçekten yok" denmez ve Design'a giden listede
  "veri yok" görünmez).
- Yalnız üreticinin kendi alanı ve yalnız PDF; yönlendirme resmî sayfadan üreticinin kendi belge CDN'ine
  giderse kayda "resmî sayfa → üreticinin belge CDN'i" yazılır, bilinmeyen üçüncü alanda durulur.
- Araştırmacı (alt ajan) raporundaki varlık/sayı/adres iddiası ham kaynağa bakılarak doğrulanmadan hükme girmez.
- **Model kodu bulunamazsa satıcı ekini at.** Distribütörün kodu (motor/sipariş kodu, örn. AVenS `6M06MH`) üreticinin
  belgesinde yazmaz; üretici kendi kodunu yazar (Nicotra `M942`). Önce çekirdek adla ara (seri + boyut: "DD 9/9"),
  sonra kutup/faz/hız/güçle (W) eşle ve **her eşleşmeyi güçle doğrula**; güç uyuşmuyorsa "eşleşti" yazılmaz
  (Nicotra DD: 11909 = M9F0 736 W eşleşti; 11905/11908 750 W satırı için katalogda 750 W motor yok; 11910 iki aday).
  Kod eşleşmesi tabloya yazılır, kod aramasının "yok" sonucu hüküm sayılmaz (KTL-44 düzeltmesi, OPS 15 Ekim).
  Kayıtta ayrı **çekirdek ad araması** sütunu bulunur (aranan çekirdek adlar + sonuç); boşsa kapı KIRMIZI verir.
- **Görülen yeni ya da farklı baskı, içine bakılmadan geçilmez.** Listede ya da sitede görülen farklı boyutlu,
  yeni adlı ya da yeni tarihli dosya "içerik farkı ölçülmedi" denerek bırakılmaz: indirilir, kaynak dizinine
  alınır, içeriği (seri, baskı, model satırları) ölçülür; ancak ondan sonra "aynı" ya da "ilgisiz" denir.
  Boyut eşleşmesi aynı sürüm kanıtı değildir (KTL-42: 18 MB DDDDM görüldü, içine bakılmadan geçildi; Recep'in
  bulduğu belgenin ailesiydi).

**Kapı:** ingestor `kaynak-dizini/bulunamayanlar.json` + `scripts/kaynak_dizini/bulunamayan_kapisi.py`
(CI "kapılar" işinde). `gercekten-yok` ya da `seciciede` satırında altı basamaktan biri ya da `cekirdek_ad`
(çekirdek ad araması: aranan adlar + sonuç) boşsa **KIRMIZI**;
`indirildi` satırında envanterde olmayan dosya yolu **KIRMIZI**. Kapı sabotajla sınanır
(`tests/test_bulunamayan_kapisi.py`: boş basamak, eksik basamak, olmayan dosya).

**Dürüst sınır:** kapı basamakların *doldurulduğunu* ölçer, denenen adresin gerçekten açıldığını ölçmez;
adres doğruluğu yazanın ve incelemecinin işidir.

## 6.9 ⛔PROTOTİPTEN OKUYAN PAKET — kaynak dosya özeti kapısı (KTL-274, OPS hükmü 24 Aralık 2026)

**Niçin:** 24 Aralık'ta paketler Venthub New prototipinin ESKİ bir kopyasından (5 Aralık dışa aktarımı) üretildi; güncel kopya (10 Aralık) başka bir klasördeydi. Paket betikleri hangi dosyadan okuduğunu hiçbir yerde kanıtlamıyordu; fark ancak bir insan uyardığında görüldü. Dosya yolu aynı kalıp içerik değişince betik sessizce yanlış veriyi paketler.

**Kural:** Prototipten (Design dışa aktarımı: `katalog-*.json`, `teknik-degerler-*.json`, `seri-kaydi-*.json`, `aile/*.json` vb.) okuyan her paket manifestte `kaynak_dosyalar: [{ yol, sha256 }]` taşır. Yazıcı betik, kuru koşu dahil HER koşuda diskteki dosyayı okur; dosya yoksa ya da özet farklıysa **durur** (`KAYNAK DOSYA KAPISI`). Onarım tek: paketi doğru kopyadan yeniden üret, yeni özet, yeni OPS onayı.

- Ortak yardımcı: `scripts/db/product-data/_kaynak-ozeti.mjs` (`kaynakDosyaKapisi(manifest)`, `dosyaOzeti(yol)`); özet CRLF → LF çevrilerek alınır.
- Dizinle okuyan paketler (879-881 emsali) dizin özetini başlıkta (`KAYNAK-DIZIN-SHA256`) taşımaya devam eder; bu madde tek dosyadan okuyan paketlerin açığını kapatır.
- **Güncelleme (25 Aralık 2026, KTL-325, OPS kuralı):** yeni ölçüm ve karşılaştırmanın kaynağı HER ZAMAN kalıcı kopyadır: `venthub-pdf-ingestor/icerik-kaynak/prototip` (KAYNAK.json sürümüyle; ortam değişkeni `KATALOG_PROTOTIP_KOPYASI` ile başka bir kalıcı kopya gösterilebilir). `veri-farki-uret.mjs` kopyayı kendi bulur, KAYNAK.json yoksa ya da dosya özeti diskle tutmuyorsa durur, Design sürümüyle tutmayan dosyaları (bugün `icerik/olcu-cizimi-dizin.json` ve `veri/icerik/olcu-etiket-konum-2026-11-27.json`, yerel birleşim) UYARI olarak basar ve rapora kaynak sürümünü yazar. C:/tmp altındaki dışa aktarımlar artık karşılaştırma kaynağı değildir; yazılmış paketlerin manifestindeki kayıtlı kaynak satırlarına dokunulmaz (özetleri değişmesin).
- (Tarihçe, 24 Aralık) Tek kaynak klasörü: `C:/tmp/prototip-icerik-2026-12-24/assets` (24 Aralık 14:02'de ops653 ile eşitlendi, fark 0; eski dışa aktarım `_eski-5aralik` kullanılmaz). Başka klasör kaynak gösterilmez; klasör değişirse OPS yeni yolu emirle bildirir ve bu madde güncellenir.
- Kapsam: kapı OPS onay no 890'dan başlayarak YENİ paketlerde zorunludur; 270/271/272 gibi önceki paketlere geriye dönük uygulanmaz (özetleri değişmesin).
- Sınır (dürüst): kapı dosyanın DEĞİŞMEDİĞİNİ kanıtlar, doğru kopya olduğunu değil; doğru kopya seçimi OPS'un emriyle ve manifestteki `kaynak` alanındaki yolla belgelenir.

## 6.10 ⛔GENEL VERİ PAKETİ YAZICISI — onay numarası paketten gelir (KTL-306 B7, OPS şartı 25 Aralık 2026)

**Kural:** `scripts/db/product-data/veri-paketi-yaz.mjs` başlığında sayı değil sabit işaret `OPS-ONAY-NO: paket` taşır; yazıcı yeni paketle değişmez. Yazım ve geri alma (anahtar yolu dahil) yalnız şu üçü TUTARSA koşar: diskteki `paketler/<ad>.json`, `origin/master`'daki aynı dosya ve master'daki `paketler/onayli-ozetler.json[onay_no]` kaydı aynı özettedir (`paketOnayNo`, GitHub'daki master ile `ls-remote` doğrulamalı). Yazılı onay (YOL 2) numarayı bu paketten alır.

- **Birleştirme okuması (OPS):** paket PR'ını birleştiren OPS, paketteki `onay_no` değerini PR'da OKUR; Recep'in son 24 saatte başka bir iş için "evet" dediği bir numara paketin `onay_no` alanına yazılamaz. Numara kapısı bu açığı daraltır, kapatmaz: paket PR'ının yazarı alanı serbestçe seçer.
- **Çevrimdışıyken geri alma çalışmaz:** geri alma da (anahtar yolu dahil) numara doğrulaması ister; git, ağ (GitHub `ls-remote`) ve master'a birleşmiş paket şarttır. Ağ yokken acil geri alma bu yazıcıdan yapılamaz, ağ gelene kadar beklenir.
- Yeni paket için: paket dosyası + `onayli-ozetler.json` kaydı aynı PR'da; yazıcıya dokunulmaz.
- **Fark satırlarından paket (KTL-342):** `node scripts/icerik-hatti/veri-farki-uret.mjs --unopim-json <döküm> --elenmis <json> --paket-uret <ad> --onay-no <OPS numarası>` paketi `paketler/<ad>.json` olarak üretir (var olanın üstüne yazmaz), `paketIhlalleri`'ni koşar ve `onayli-ozetler.json` satırını yalnız ekrana basar. Pakete yalnız iki tür girer: canlı boş (A1, `beklenen_eski: null`) ve "UnoPIM ile prototip aynı, canlı farklı" (`beklenen_eski` = canlı). Tek kaynaklı fark, çift ad alanı, prototipin föyde başka gösterdiği değer ve gerilimi canlı `voltage_v` ile tutmayan akım pakete girmez, raporda `elle_bakilacak` olur. **Bayat döküm kapısı:** `--unopim-json` dosyası 24 saatten eskiyse ya da tarihi gelecekteyse çıkış 2; bu yalnız rapor koşusunda da geçerlidir. `--bayat-saat` ile eşik gevşetilirse paket üretilmez, yalnız rapor verilir. Kısıt: kapı DOSYA TARİHİNE bakar, dökümü alan komut künye yazmıyor; kopyalanan eski döküm yeni görünür. `--paket-uret` için `--unopim-json` zorunludur (Docker okumasından paket üretilmez: dayanak pakete sha ile girer). Ev dizini altındaki kaynak yolu kullanıcı adı taşır: paket depoya konmadan önce kaynak dosyalar sabit bir `C:/tmp/...` klasörüne kopyalanıp yollar değiştirilir (araç uyarır, paketi kendisi değiştirmez). Onay numarası OPS'tan gelir; uydurulmaz.
- **Düz kolonlar (KTL-338):** model sırası (`katalog_model.sira`), seri görünen adı (`katalog_aile.kisa_ad_tr`/`kisa_ad_en`) ve rehber yazısı EN alanları (`icerik_yazi.baslik_en`/`ozet_en`/`kart_ozeti_en`) bu yazıcının paketidir; KTL-271/272/289 türü iş için yeni betik açılmaz (test: `__tests__/veri-paketi-duz-kolon-eski-paketler.test.ts`).
- **Kim ne yapar (tek cümle, `KATALOG-kurallar.md` ve `OPS-kurallar.md` ile aynı):** Ürün veri paketi PR'ını (`paketler/*.json` ve `onayli-ozetler.json`) KATALOG hazırlar ve açar, birleştirmez; OPS tam farkı okuyup ritüelle birleştirir, canlı yazımı Recep'in numaralı evet sözünden sonra OPS koşar (catalog-ingestion-standard §6.10). Bu, genel "kendi PR'ını sen birleştirirsin" satırının istisnasıdır.
- **Kategori SSS kümesi (KTL-313):** `katalog_kategori_sss` satırının doğal anahtarı yoktur, `katalog_yukle` kategori başına SİL-YAZ yapar. Paket `sss_kumeler` (kategori kodu, `beklenen_eski` TAM küme, `yeni` TAM küme, alıntı; `sss_kume_tavani` = kategori sayısı) taşır. Canlı küme `beklenen_eski` ile satır satır birebir aynı değilse ya da kategori yoksa HİÇBİR ŞEY yazılmaz (çıkış 3); kuru koşu RPC'nin sildiği satırı eski küme, eklediği satırı yeni küme, güncellemeyi 0 olarak doğrular; yazımdan önce kümenin tam yedeği alınır ve canlı küme yeniden okunur; geri alma eski kümeyi PAKETTEN yazar ve yalnız canlı küme yazılan kümeyle aynıysa (eski küme boşsa yeni satırlar `arsiv`). Bir kategori RPC dilimleri arasında bölünmez (en çok 50 satır/kategori). Kod: `veri-paketi-sss.mjs`; testler: `__tests__/veri-paketi-sss.test.ts`. Sınır: yazım ve geri alma yolunun uçtan uca koşusu yerelde sınanmadı (kuru koşu ve saf kurallar sınandı); ilk gerçek yazım OPS penceresinde, kuru koşu çıktısı gözle okunarak yapılır.
- Cetvel: `docs/plans/ktl306-b7-onay-kapisi-tasarimi-2026-12-24.md` (§3, §5 sabotaj testleri S1-S24, §10 uygulama notları).

---

## 7. Provenance / ilişki

Kaynak: çapraz-sorgu (`cross_notebook_query` Vortice-Full + Avensair, 2026-06-19) → Avensair'in 27 gerçek bölümü atıfla.

> ⚠️ **2026-08-17 — YETENEK KAYBI:** ürün değişti (`notebooklm-py`) ve yeni MCP setinde
> **`cross_notebook_query` YOK** (33 aracın hiçbiri çapraz-defter sorgusu yapmıyor).
> Yukarıdaki bulgu geçerli kalır ama **aynı yöntemle tekrar üretilemez**. Geçici yol:
> her defteri `chat_ask` ile ayrı ayrı sorgula, sonuçları elle birleştir.
İlişki: `pricing-standard.md` (€ alış → satış motoru) · `category-taxonomy-standard.md` (2-seviye nihai slug) ·
skill `.agent/skills/venthub-catalog-importer` (çıkarım aracı) · memory `catalog-ingestion-system` · `category-taxonomy-state`.

---

> v1.0 · 2026-06-19 · İlk sürüm. Eksik cetvel boşluğu kapatıldı (skill vardı, cetvel yoktu).
> v1.1 · 2026-08-18 · §6.1 INV-CATALOG-1 (aile↔içerik bütünlüğü, cırcır tabanlı) — T099.
> v1.2 · 2026-08-19 · §6.1 kapı ÖLÇTÜ (07:38Z, PR #666). Kök sertifikanın tek kaynağı depo;
>   `SUPABASE_CA_CERT` sırrı kaldırıldı, sır-üstüne-geçer yolu testle kapatıldı.
> v1.3 · 2026-10-15 · §6.8 ARAMA MERDİVENİ (KTL-44): "bulunamadı" hükmü altı basamak denenmeden verilemez;
>   Casals AF 2024 (flipbook) ve Nicotra DD (ülke sitesi) bulgusundan.
