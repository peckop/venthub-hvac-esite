# PIM hattı cetveli: ürün verisi nerede doğar, siteye hangi kapıdan girer, hangi kolonu kim yazar

> **DURUM: TASLAK v0.1** (8 Aralık 2026, KATALOG, Kanban KTL-129; §6 durumları ve §3c 25 Aralık 2026'da güncellendi, KTL-340). Yönetilen iş: UnoPIM'den siteye ürün aktarımı
> (OPS-180, REC-357 §6). Çerçeve kararı **karar 413** (yeni katalog tabloları, doğrulama tablonun kendisinde,
> tek giriş `katalog_yukle`). Bu cetvel, plan-challenger'ın §6 için koyduğu beş açma koşulunun birincisidir
> (`docs/plans/rec357-faz2-pim-kalici-hat.md` §12). Şema kaynağı: `docs/plans/yeni-site-katalog-sema-taslak-2026-11-01.md`.
> Tablolar ve yazma kapısı canlıda: M1 (PR 2807) ve M2 (PR 2816, `katalog_yukle` / `katalog_onizle`). 10 Aralık 2026
> ölçümünde katalog tabloları boştu (veri yüklemesi henüz yapılmadı). Paket yerel gölgede denendi: `docs/audits/ktl141-paket-kuru-kosu-2026-12-10.md`.
>
> **Sahibi:** KATALOG (içerik) · ALTYAPI (kapı testi ve RPC) · **Son doğrulama:** 2026-12-25 (KATALOG, KTL-129/KTL-340: §6 beş koşul kodla ve iki canlı meta sorguyla ölçüldü; öncesi 2026-12-10, KTL-144: canlı tablo sayımı salt okuma.
> §3 ve §3b 8 Aralık'ta M1 revizyonuna (PR 2807 head 268ef6ce2) karşı eşitlenmişti; M2 kolonlarıyla satır satır karşılaştırma yapılmadı)

## 1. Model

- **UnoPIM ürün verisinin kaynağıdır, siteye yazan değildir.** Yerel çalışma tezgâhıdır (Docker, bu makine);
  kiracıya açılmaz. Çıktısı bir **katalog paketi**dir (dosya).
- **Siteye yazmanın tek yolu `katalog_yukle(p_tenant_id, p_tablo, p_satirlar, p_kaynak, p_kuru_kosu)`
  RPC'sidir** (karar 413; imza şema taslağı §4, ALTYAPI ile eşitlendi). Panel formu, panel CSV'si, katalog betiği ve
  UnoPIM paketi aynı RPC'yi çağırır. Doğrulama `katalog_satir_dogrula` içinde yaşar; tablolarda doğrudan yazma
  yetkisi yoktur. Önce `katalog_onizle(p_tenant_id, p_tablo, p_satirlar)` ile kuru koşu, sonra yazım.
- **Eski köprünün Supabase'e doğrudan yazma kolu açılmaz.** `scripts/pim/unopim-kopru.cjs` yalnız okuma kolu ve
  gölge karşılaştırması (`pim_golge`) olarak kalır. Karar 36 (2026-09-22) ve karar 184 (2026-09-29) içindeki
  "köprü PIM'den Supabase'e tek yazıcı" tarifi **karar 413 ile değişti** (OPS hükmü, 8 Aralık 2026).
- Paket iki kaynaktan beslenir: UnoPIM (model, seri, teknik, görsel, eğri) ve katalog sözlük dosyaları
  (kategori ağacı, özellik sözlüğü, marka bilgisi, uygulama alanları). İkisini de KATALOG hazırlar.

## 2. Kiracı (firma alanı)

Paket **kiracı taşımaz**; satırlarda `tenant_id` alanı bulunmaz, bulunursa RPC satırı reddeder. Kiracı tek bir
yerden, çağrının `p_tenant_id` parametresinden gelir (şema taslağı K2: kolonda DEFAULT yok, sabit kiracı yok).
Upsert anahtarı (`p_tenant_id`, sku|kod) olduğu için aynı paket başka bir kiracıyla çağrılırsa o kiracının
satırlarını yazar, başkasınınkine dokunamaz. RPC `p_tenant_id`'nin `tenants` tablosunda var olduğunu denetler.
**Ek şart (kural 12; ALTYAPI M2, ALT-245 kararı K2):** RPC SECURITY DEFINER olduğu için yalnız varlık denetimi
yetmez. Panel dalı (`p_kaynak = 'panel'`): çağıran yönetici olmalı ve `p_tenant_id = jwt_tenant_id()` (yetki
`app_metadata`'dan) olmalı; uyuşmazsa çağrı reddedilir, hiçbir satır yazılmaz (fail-closed). Servis dalı
(`katalog_betigi`, `unopim_paketi`): yalnız service_role ile çalışır, kiracıyı `p_tenant_id` ile açıkça verir
(bugün tek kiracı VentHub). Dalların ayrıntısı M2 migration'ında kesinleşir; bu cetvel ile şema taslağı aynı imzayı yazar.
Kiracıya özel açıklama ve kampanya metni pakete girmez, panelde doğar (§3, Y).

## 3. Kolon sahiplik tablosu

Yazıcılar:
- **P** = katalog paketi (KATALOG hazırlar; UnoPIM ya da katalog sözlüğü).
- **Y** = yönetim paneli (form ya da CSV; ticari ve yayın kararı).
- **S** = sistem (kolon varsayılanı, tetik, türetme; kimse elle yazmaz).
- **F** = fiyat motoru.

Kural: bir kolonun **tek** yazıcısı vardır. P kolonu panelden gelen çağrıda, Y kolonu paketten gelen çağrıda
reddedilir. Ayrım RPC'ye verilen çağrı kaynağıyla yapılır (§5).

| Tablo | P (paket) | Y (panel) | S (sistem) | F |
|---|---|---|---|---|
| ortak (her tablo) | `kaynak`; `durum` yalnız yayına alma adımında (aşağıdaki not) | `durum` (taslak/yayinda/arsiv) | `id`, `tenant_id`, `created_at`, `updated_at` | — |

> **`durum` iki yazıcılıdır (KTL-148, migration 20261215120000).** "Bir kolonun tek yazıcısı vardır" kuralının tek istisnası budur: panel durumu elle değiştirir; paket ise yalnız yayına alma adımında (`katalog-m2-canli.mjs --yayinla`, kural `yayinPaketi`) `durum:'yayinda'` gönderir. İlk yükleme `durum` göndermez, satırlar `taslak` doğar. Kapsam 19 katalog ve uygulama tablosudur; `vitrin_ayari`, `katalog_fiyat_listesi`, `katalog_model_stok` ve `katalog_kategori_sss` dışındadır. Yayına yalnız etiketli seri ve görselli model girer; görsel, kademe ve uygulama kalemi ebeveyni yayında olana bağlanır, elenenler `yayina-alinmayan-*.json` dosyasına nedenle yazılır. Etiketi açık verilmeyen serinin uygulama etiketi `uygulama-alani.json` bölüm kuralından türetilir (`kaynak = 'design-uygulama-kural'`).
| katalog_kategori | `ust_id` (birincil ebeveyn), `kademe`, `kod`, `baslik`, `slug_tr/en`, `ad_tr/en`, `kisa_ad_tr/en`, `ikon`, `gorsel_yol`, `aciklama_tr/en`, `kart_kolonlari[]`, `sira` (KTL-154/157) | `sira` | — | — |
| katalog_kategori_baglanti (ikinci yerleşim, kategori → kategori) | `kategori_id`, `ebeveyn_id`, `sira` | — | — | — |
| katalog_kategori_aile_baglanti (M2; seri → kategori çapraz bağı) | `kategori_id`, `aile_id`, `sira` | — | — | — |
| katalog_kategori_sss | `kategori_id`, `soru_tr/en`, `cevap_tr/en`, `sira` (kategori başına sil-yaz; `(tenant, kategori, sira)` UNIQUE) | — | — | — |
| katalog_ust_aile | `kod`, `ad`, `slug_tr/en`, `sira` | — | — | — |
| katalog_marka | `kod`, `ad`, `slug`, `logo_yol`, `foto_yollari[]`, `mensei_tr/en`, `kurulus_yili`, `merkez`, `grup`, `web_url`, `sira` (KTL-154/157) | `yetkili_distributor`, `sira` | — | — |
| katalog_aile | `kod` (seri kimliği = Design adres.json aile anahtarı; upsert hedefi, §4 adres dondurmasına tabi), `marka_id`, `kategori_id`, `ust_aile_id`, `seri_kodu` (nullable), `ad_tr/en`, `kisa_ad_tr/en`, `slug_tr/en`, `aciklama_tr/en`, `kapak_gorsel_yol` | `sira` | — | — |
| katalog_model | `aile_id`, `sku`, `model_kodu`, `ad_tr/en`, `kisa_aciklama_tr/en`, `slug_tr/en`, `teknik` (jsonb), `ekstra`, `kontrol`, M2: `hiz_profili`, `isi_egrisi` (+ kaynak) | `teklif_modu`, `kdv_orani` | — | — |
| katalog_model_stok (ortak satırın istisnası: `model_id` PK; `id`, `durum`, `kaynak` yok, `tenant_id` var) | — | `dusuk_stok_esigi`, `depo_yeri`, `barkod` | `model_id`, `tenant_id`, `created_at`, `updated_at`, `stok_adedi` (türetilmiş özet: panel ve paket yazamaz; **yalnız stok_hareket tetiği (K19, ALT-301)**, etiket `stok_hareket`; tetik Adım B'de gelir, o güne dek kimse yazmaz) | — |
| katalog_model_gorsel | `model_id`, `yol`, `foto_turu` (`model`/`seri`), `sira`, `alt_tr/en` | — | — | — |
| katalog_model_kademe | tüm kolonlar (`model_id`, `kademe_no` … `kalite`, `etiket_tr/en`, `basinc_turu`, `ses_lw/lp`) | — | — | — |
| katalog_ozellik (+_deger, +_grup) | tüm kolonlar | — | — | — |
| uygulama_* tabloları (kumesi, alani, bolumu, bolum_kalemi, mahal, mahal_parca), katalog_aile_uygulama | tüm kolonlar (`sira` dahil; `adres_tr/en` Design adres.json `uygulama` bloğundan) | — | — | — |
| katalog_fiyat_listesi | — | tüm kolonlar | — | — |
| katalog_model_fiyat | — | — | `brut` (GENERATED) | `model_id`, `liste_id`, `para_birimi`, `net`, `kdv_orani`, `gecerli_bas/bit`, `turetilmis` |
| vitrin_ayari | — | tüm kolonlar (`satis_kipi` hariç); `sosyal` jsonb (KTL-151, 15 Aralık 2026: en çok 12 öğelik dizi, sıra dizi sırasıdır; öğe `{ad, url}`, sabit platform listesi yok; `url` küçük harfli `https://` ile başlayan ASCII adres (en çok 255 karakter), `kullanıcı:parola@` içermez; CHECK denetler; kolon düzeyi SELECT anon ve authenticated'a açık, kiracı ve yayında süzgecini mevcut RLS uygular) | — | — |
| vitrin_ayari.satis_kipi | — | — | — | yazıcı yok: satış kipinin tek kaynağı `satis-kipi-gecis-standard.md` v1.1 (`site_settings.satis_kipi`, iki değerli, kapalı varsayılan); bu kolon ikinci kaynak olmaz, M1'de kısıtsız ve varsayılansız durur, taşınıp taşınmayacağını o cetvelin sahibi ALTYAPI yazar (OPS hükmü, 8 Aralık 2026) |
| icerik_yazi, icerik_yazi_aile (KTL-161) | — | tüm kolonlar (`kaynak` ve `durum` dahil); UnoPIM'den gelmez, kaynağı içerik hattı: gövde `src/data/bilgiMerkezi/yazilar.ts` (metin değiştirilmez, `govde = [{"t":"md","x":…}]`), künye prototip `rehber.json`; yazım yolu `katalog_yukle` | `durum` | `id`, `tenant_id`, zaman damgaları | yayındaki yazının `slug_tr/en` değeri değişmez; `tarih_gizli` varsayılanı `true` |
| icerik_yasal | kapsam dışı: UnoPIM'le ilgisiz, yazıcısı içerik hattı (bu cetvel yönetmez) | | | |

Açık kalemler (taslakta karar yok; tablolar inmeden kapanır):
- `katalog_model.teklif_modu` ve `kdv_orani`: ticari karar olduğu için Y yazıldı. Paket yalnız ilk yüklemede
  varsayılanı (teklif modu açık, KDV 20) bırakır, yazmaz.
- `katalog_model_gorsel.sira`: P yazıldı (UnoPIM galeri sırası). Panelde sıralama istenirse Y'ye geçer.
- `katalog_kategori.sira` ve `katalog_aile.sira`: vitrin düzeni olduğu için Y yazıldı.
- `katalog_kategori.sira` P'ye de eklendi (KTL-154, 16 Aralık 2026): panelde kategori sıralama ekranı yok, menü alfabetik çıkıyordu. Panel (Y) hakkı sürer. Paket üreticisi `sira` göndermez; bu yüzden yeniden yükleme panelde verilen sırayı ezmez. Panelde sıralama ekranı açılınca vitrin sırası betiği (`katalog-vitrin-alanlari.mjs --is sira`) emekli olur; koşulursa panel sırasını ezer.
- `katalog_marka.sira` da aynı migration'la P'ye eklendi (KTL-157); aynı kural geçerlidir.

## 3c. Eski site tabloları (`products`, `categories`): PIM kolonlarının sahipliği (25 Aralık 2026)

Eski sitenin `products` ve `categories` tabloları bu cetvelin §3 tablolarında yoktu. 25 Aralık ölçümünde dört eski admin yolu bu tabloların ürün/kategori verisi kolonlarına doğrudan yazıyor: ürün formu (`src/components/admin/products/ProductFormModal.tsx`), ürün CSV içe aktarımı (`ProductCsvImport.tsx`), kategori listesi ve oluşturucu (`src/views/admin/CategoriesTableBody.tsx`, `CategoryBuilderView.tsx`) ve kategori formu (`src/components/admin/categories/CategoryFormModal.tsx`). Kural: ürün verisinin kaynağı UnoPIM'dir (CLAUDE.md), eski tabloların PIM kolonlarına yazan yol yeni bir kaynak açmaz; bu yollar yeni sitede yoktur; eski siteye dokunulmaz (karar 412), eski panel emekli olunca ALT-449 ile birlikte kapanır (sahip ALTYAPI; KTL-129 şart 2). Bu bölüm yazıcı değiştirmez; yalnız sahiplik açığını kayda geçirir. Çok satırlı yazma zincirleri 25 Aralık taramasında tek tek ayrıştırılmadı; liste eksik olabilir.

## 3b. Paket eşleme kuralları (Design kaynağı → M1 kolonu)

Kaynak: Design Venthub New veri dosyaları (`katalog-2026-10-04.json`, `katalog-grup-*.json`, `lineo-quiet-veri-*.json`,
`uygulama-alani.json`, adres.json). Her kural M1 şemasına (ALT-245, PR 2807 head 268ef6ce2) karşı ölçüldü
(KTL-129, 8 Aralık 2026: 26 tablo, 14 temiz, 12 bulgu, engel 0). Kural paket üreticisinde uygulanır; kaynak düzelmez.

| Konu | Kural | Ölçüm |
|---|---|---|
| Adres esası | Slug ve adres için adres.json esas alınır; katalog.json ile farklıysa adres.json kazanır ve fark Design'a bildirilir. | 7 dal ve 2 kök farklı |
| Aile kimliği | `katalog_aile.kod` = adres.json aile anahtarı. `seri_kodu` kaynaktaki `kod` alanıdır; boşsa NULL kalır. | 104/104 tekil; seri_kodu 56/104 boş |
| Model–aile bağı | Model ile aile arasındaki bağ `urun.f` alanından kurulur. adres.json'daki aile bilgisi bundan farklıysa sarı uyarı verilir. | 11 bayat bağ |
| Üst aile | Bağ seri kaydının `aile` alanından kurulur. `aileSayfa.seriler` listesi yalnız denetim içindir; seri kaydıyla tutmazsa sarı uyarı verilir. | 17 üst aile, 54 seri |
| Kategori ebeveyni | `ust_id` birincil ebeveyndir. Aynı yaprağın ikinci yerleşimi `katalog_kategori_baglanti` tablosuna girer. Sayfası olmayan düğüm `baslik=true` olur. | 4 yaprak iki ebeveynli, 2 başlık düğümü |
| Grup bağlantısı | Kaynaktaki `baglanti` girdisi tür (kategori) ise `katalog_kategori_baglanti`'ya girer. Seri ise M2'deki `katalog_kategori_aile_baglanti`'ya girer. | 2 kategori bağı, 2 seri bağı |
| Foto türü | `urun.g` → `model`; `urun.gs` → `seri`; `gs` boşsa `aile.g` → `seri`. `urun.g` zaten `aile.g`'yi içeriyorsa o yol model olarak kalır, aynı modele seri satırı olarak eklenmez. Bir modelde tekrar eden yol tekilleştirilir. Lineo `gorsel[].tur='urun'` → `model`. | g ile gs çakışması 0; 314 modelde g aile kapağını içeriyor; VRT-16258'de tekrar |
| Görsel yolu | Yalnız `https://medya.venthub.com.tr/` altındaki yollar kabul edilir. Göreli prototip yolu (`../../assets/...`) önce R2'ye yüklenir, sonra medya adresine çevrilir; medyada olmayan yol kırmızıdır. | 1836 + 98 + 29 yolun hepsi desene uyuyor; 3 hikâye görseli göreli yol |
| Eğri kaynağı | Eğri kaynağı `urun.c` alanıdır (`pq`, `hiz`, `isi`). Kaynak şu sırayla aranır: `urun._kaynak` → lineo dosyasındaki `kaynak[sku]` → `aile.kaynak` ya da `aile._kaynak`. Hiçbiri yoksa eğri yüklenmez. Teknik alandan üretilen eğri `{tur:'turetilmis', yontem}` kaynağıyla yazılır. | 718 pq eğrisinden 133'ü kaynaksız; 8 hiz ve 13 isi eğrisinin hepsi kaynaksız |
| Lineo kademeleri | Lineo dosyası varsa onun 3 kademesi yazılır, `urun.c` eğrisi atlanır (aynı eğrinin ikinci kaydı olurdu). | 12 model |
| Ses | `ses_lw` ve `ses_lp` kademe başına nesne olarak yazılır: `{emis, ufleme, govde}`. Lineo'daki dizi biçimi kademe indeksine göre açılır. | lineo 12 model |
| Durum | `onayli` → `yayinda`. Adresi olmayan alan `taslak` kalır (endustriyel-havalandirma, duman-egzoz). Model ve aile: UnoPIM `status=true` ve Design adres.json'da adres varsa `yayinda`, yoksa `taslak`. Design'ın durum metni (`plan-442`, `uretildi`, aile durumları) kolona yazılmaz, yalnız denetimde okunur (OPS kararı, 8 Aralık 2026, bulgu B4). | uygulama_alani 11/11; model durum metni 442 + 724, aile 19 değer |
| Boş metin | Kaynaktaki boş metin (`""`) NULL yazılır; örnekler avens `web_url` ve boş birim. | — |

## 4. Kimlik, adres ve ad politikası (beş koşulun beşincisi)

- **Kimlik `sku`'dur** ve `scripts/icerik-hatti/kimlik-kurali.mjs` tek kaynaktır (iki hâl: model kodu varsa koddan,
  yoksa addan). Paket üreticisi bu modülü import eder, kopyasını tutmaz; kural kapısı
  `src/__tests__/conformance/kimlik-kurali-kapisi.test.ts`.
- **Adres dondurma:** bir satır bir kez `yayinda` olduktan sonra `slug_tr/en` paketten değiştirilemez. Ad değişse de
  adres kalır. Adres değişikliği yapısal karardır (sahibin kararı): yeni slug yazılırsa eski adres
  `adres_yonlendirme`'ye 308 olarak girer, aynı işlemde. Paket üreticisi yayındaki bir satır için farklı slug
  üretirse satırı yazmaz, "adres değişikliği: karar gerekir" diye raporlar.
- **İki dil:** yayına çıkacak satırda `ad_tr` ve `ad_en` ikisi de doludur (413 doğrulaması yayında EN ad/slug ister).
  UnoPIM'de TR değer `channel_locale_specific.default.tr_TR`, EN değer `...en_US` altındadır; paket ikisini de
  okur. Bugünkü köprü yalnız EN adı okuyor (`unopim-kopru.cjs:61`); paket üreticisi bunu tekrar etmez.
- Ürün adındaki güç, boy gibi değerler teknik alanla çelişemez (örnek: KTL-128, NS4012100 adındaki "4kW" teknik
  alan 3 kW'a inince adla birlikte düzeltildi; adres ayrı karar olarak bırakıldı).

## 5. Tek yazıcı kapısı

- `katalog_yukle` çağrı kaynağını `p_kaynak` ile alır; kapalı liste `'panel'` | `'katalog_betigi'` |
  `'unopim_paketi'`. §3'teki **P** sütunu `katalog_betigi` ve `unopim_paketi`, **Y** sütunu `panel` demektir.
  `katalog_satir_dogrula` §3 tablosundaki kolon kümesine göre karşı yazıcının kolonu dolu gelirse satırı reddeder.
- Denetim izi (`admin_audit_log`) çağıranı ve kaynağı (`cagiran_kaynak` kolonu) ayrı yazar. Bugünkü tetik service_role'de çağıranı boş
  yazıyor (`supabase/migrations/20260909071451_denetim_izi_dml_tetikleri.sql`). Yeni tetikte bu boşluk kapanır;
  bu, beş koşulun üçüncüsünün 413'teki karşılığıdır (Altyapı, migration, sahip onayı).
- **Kapı testi (Altyapı, tablolar inince):** bu dosyadaki §3 tablosunu okuyup RPC'nin kolon kümeleriyle
  karşılaştırır. Biri değişip öbürü değişmezse kırmızı verir. Önerilen ad: `INV-PIM-SAHIPLIK-1`.

## 6. Beş açma koşulunun 413 karşılığı

| Koşul (rec357-faz2 §12) | 413 çerçevesinde | Sahip | Durum (8 Aralık 2026) |
|---|---|---|---|
| 1 Kolon sahiplik cetveli + conformance | Bu dosya (§3) + `INV-PIM-SAHIPLIK-1` | KATALOG cetvel, ALTYAPI test | KISMEN: cetvel var (§3, legacy `products` ve `categories` için §3c eklendi, 25 Aralık); `INV-PIM-SAHIPLIK-1` testi yazılmadı (ALTYAPI) |
| 2 Dört admin yazma yolu salt-okuma | Panel formu ve CSV yeni tablolarda `katalog_yukle(p_kaynak='panel')` çağırır; P kolonlarını RPC reddeder | URUN, ALTYAPI | KISMEN: yeni site paneli katalog ürününü RPC'den yazıyor (`apps/site/lib/panel/urunler/yazma.ts`); canlıda `authenticated` rolünün katalog tablolarında INSERT/UPDATE/DELETE yetkisi yok, ama `service_role`'de var; eski admin yolları `products`/`categories` PIM kolonlarına hâlâ doğrudan yazıyor (§3c): eski siteye dokunulmaz (karar 412), eski panel emekli olunca ALT-449 ile birlikte kapanır; sahip ALTYAPI |
| 3 Köprü rolü migration'ı | Köprü yazmadığı için rol gereksiz; yerine denetim izinde çağıran ve kaynak ayrımı (§5) | ALTYAPI (migration, sahip onayı) | KISMEN: denetim tarafı KAPANDI: `katalog_yukle` çağıranı `admin_audit_log.cagiran_kaynak`'a yazıyor (migration `20261208120000`), kolon canlıda VAR (OPS ölçümü, 25 Aralık). `service_role` yetkisini daraltma migration'ı BEKLİYOR, önce tasarım gerekir: genel yazıcı bugün aynı yetkiyle yazıyor, daraltmadan önce yazımın hangi rol ya da işlevle süreceği tasarlanmalı (ALTYAPI + KATALOG; migration, Recep kapısı) |
| 4 Kiracı kararı yazılı | §2 | KATALOG | KAPANDI: §2 yazılı; `katalog_yukle` `p_tenant_id` null'ı reddeder ve kiracı yetki kapısı vardır; paket yolu kiracıyı sabit onaylı kiracıdan alır |
| 5 Kimlik/slug/ad politikası | §4 + paket üreticisi | KATALOG | AÇIK: kural §4'te ve paket yolunda (`anahtarBicimi`, yayındaki slug değişmez) uygulanıyor; `scripts/pim/unopim-kopru.cjs` kimlik kapısını çağırmıyor, slug dondurma köprüde uygulanmıyor; fark→paket üreticisi yazılmadı (KTL-321 adım 4): UnoPIM ile site arasında otomatik tamamlanabilir (A1) bekleyen fark olmadığı için üretici henüz gerekmiyor; A1 sıfırdan büyük çıkarsa yazılır |

Durum 25 Aralık 2026 ölçümüne göredir (KATALOG, KTL-129 yenileme notu; kanıt dosya:satır orada). Hedef zincir: UnoPIM'de değer değişince fark → paket → kuru koşu → tek onay → `katalog_yukle` yazımı → geri okuma; halkalardan paket üretimi yoktur, site önbellek tazelemesi ölçülmedi.

## 7. Değişiklik

- Kolon eklemek ya da yazıcısını değiştirmek bu dosyada başlar, sonra migration'a gider. Ters sıra kapı testinde
  kırmızı verir.
- Sahibi: KATALOG (içerik), ALTYAPI (kapı testi ve RPC).

## 8. Veri merkezi ve üçlü kontrol (KTL-189)

- **UnoPIM merkezdir.** İçerik seri tabloları (Design İçerik'in güncel PDF'ten çıkardığı `*-veri-*.json`) UnoPIM'i besler; sitenin değeri
  UnoPIM'den gelir. Katalog bir değer kopyası tutmaz.
- **Değer kaynağı (karar K1, Recep 23 Aralık 2026; KTL-306 ile güncellendi):** yeni sitenin ürün verisi **UnoPIM + prototip (Design'ın İçerik
  klasörü)** ikilisinden gelir. PDF zorunlu doğrulama değildir; yalnız iki kaynak çelişince okunur. Kural: ikisi aynı değeri veriyorsa ya da
  yalnız birinde değer varsa değer yazılabilir (yine tek yazıcı kapısından, onaylı pakette); **çelişirse satır yazılmaz**, çelişki listesine
  girer ve Recep'e gider. Her prototip dosyası `SHA256.json` ile (ya da paketin `kaynak_dosyalar` özetiyle) kilitlidir ve salt okunur sayılır;
  yenisi gelince eskisi silinmez, tarihli adla yanında durur. Eski özet dosyası (`katalog-2026-10-04.json`), canlı veritabanı dökümleri ve
  eski katalog baskıları (ör. 2020) değer kaynağı olamaz; özet dosya yalnız seri adı ve sıra için kullanılabilir. (Önceki metin "değer
  kaynağı yalnız İçerik klasörü" diyordu; UnoPIM'i dışarıda bırakıyordu, eskidi.)
- **Değer çelişkisinde hüküm (OPS-936, KTL-354):** önce prototipe ve üretici belgesine bakılır; ikisi aynıysa yukarıdaki kural geçerlidir (UnoPIM = prototip ve canlı farklı → paket adayı; canlı = UnoPIM ve prototip farklı → prototip düzeltmesi, canlıya dokunulmaz), belge yalnız doğrulamadır ve belgeden yeni değer çekilmez. Öbür teknik alanlar `veri-farki-uret.mjs --alanlar` ile (eşleme `veri-farki-alanlar.mjs`, ürün sayfası sözlüğü `teknik-alanlar.json`) aynı kuralla ölçülür; ayrıştırılamayan değer "ölçülemedi" sayılır, sessizce atlanmaz.
- **Üçlü kontrol:** `scripts/icerik-hatti/veri-farki-uret.mjs` (çekirdek `veri-farki-kurallar.mjs`, istisna tablosu `veri-farki-istisna.mjs`; KTL-320: eski üçlü kontrol ve kabul listesi tek araçta) İçerik/prototip ↔ UnoPIM ↔ canlı karşılaştırır ve hücreleri A1/A2/B/C/D/E sınıflar; veritabanlarına salt okurdur, paket yalnız `--paket-uret` ile üretilir (KTL-342, catalog-ingestion-standard §6.10). KTL-325: kaynak her zaman kalıcı prototip kopyasıdır (icerik-kaynak/prototip, KAYNAK.json sürümüyle; yol elle verilmez); `--olcu` ölçü harfi bölümünü (`veri-farki-olcu.mjs`, kayıtlı istisna `veri/olcu-istisna-*.json`) çalıştırır. İstisna hükümleri S, S*, T, X, Y (üretici belgesinde modelin ölçüsü yok, site boş kalır), —; canlı katalog_model'de hiç olmayan modelin boş hücreleri hata değil bilgi sınıfı CANLIDA_YOK'tur (`--siki` bunu saymaz).
  Alan adı **ve ölçüm noktası** birlikte eşleşir (ses: emiş, gövde, mesafe). Ölçüm noktası İçerik'te yazılı olmayan değer, eski
  `noise_level_db_a` alanıyla eşit sayılmaz, atlanır ve sayısı raporlanır. Sitenin okuduğu alan (`SITE_SES_SIRASI`) İçerik'in noktasını
  göstermiyorsa kırmızıdır.
- **Kırmızı verenler:** İçerik klasörü yok · `SHA256.json` yok ya da boş · bir dosya özetini tutmuyor · İçerik'te olmayıp klasörde olan dosya ·
  UnoPIM ya da canlı değeri İçerik'ten farklı · site okuma sırası uyumsuz · bozma testi kör (`BOZMA=1`: bir değer eskiye çevrilince kontrol
  yakalamıyorsa).
- **Değer önerisi sütunları:** bir değeri yazma ya da düzeltme önerisi şu dört sütunu taşır: prototip (İçerik) değeri · UnoPIM değeri · canlı
  değer · sitenin okuduğu alan. Biri eksikse öneri kabul edilmez. PDF sayfası yalnız çelişki incelemesinde eklenir; baskısı ölçülmemiş
  (`kontrol-edilmedi`) belgeden öneri üretilmez (`venthub-pdf-ingestor` `baski_durumu.py ara` bunu satırda uyarır).
- **Yazım sınırı:** kontrol yalnız okur. UnoPIM'e ve canlıya yazım bu bölümün konusu değildir; §5'teki tek yazıcı kapısı geçerlidir.
