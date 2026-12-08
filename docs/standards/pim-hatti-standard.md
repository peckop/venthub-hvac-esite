# PIM hattı cetveli: ürün verisi nerede doğar, siteye hangi kapıdan girer, hangi kolonu kim yazar

> **DURUM: TASLAK v0.1** (8 Aralık 2026, KATALOG, Kanban KTL-129). Yönetilen iş: UnoPIM'den siteye ürün aktarımı
> (OPS-180, REC-357 §6). Çerçeve kararı **karar 413** (yeni katalog tabloları, doğrulama tablonun kendisinde,
> tek giriş `katalog_yukle`). Bu cetvel, plan-challenger'ın §6 için koyduğu beş açma koşulunun birincisidir
> (`docs/plans/rec357-faz2-pim-kalici-hat.md` §12). Şema kaynağı: `docs/plans/yeni-site-katalog-sema-taslak-2026-11-01.md`.
> Tablolar henüz yok (M1/M2 migration'ları Altyapı'da, her biri sahip onayıyla); kolon adları taslaktan alındı,
> tablolar inince bu cetvel migration'daki adlarla eşitlenir.
>
> **Sahibi:** KATALOG (içerik) · ALTYAPI (kapı testi ve RPC) · **Son doğrulama:** 2026-12-08 (KATALOG, KTL-129; §3 ALTYAPI M1 taslağıyla (ALT-245, PR 2807) eşitlendi;
> beş koşulun durumu origin/master a251daacc üstünde salt okuma ile ölçüldü; kolonlar şema taslağına karşı, tablolar henüz yok)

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
| ortak (her tablo) | `kaynak` | `durum` (taslak/yayinda/arsiv) | `id`, `tenant_id`, `created_at`, `updated_at` | — |
| katalog_kategori | `ust_id`, `kademe`, `kod`, `slug_tr/en`, `ad_tr/en`, `kisa_ad_tr/en`, `ikon`, `gorsel_yol`, `aciklama_tr/en`, `kart_kolonlari[]` | `sira` | — | — |
| katalog_kategori_sss | `kategori_id`, `soru_tr/en`, `cevap_tr/en` | `sira` | — | — |
| katalog_marka | `kod`, `ad`, `slug`, `logo_yol`, `foto_yollari[]`, `mensei_tr/en`, `kurulus_yili`, `merkez`, `grup`, `web_url` | `yetkili_distributor`, `sira` | — | — |
| katalog_aile | `marka_id`, `kategori_id`, `seri_kodu`, `ad_tr/en`, `kisa_ad_tr/en`, `slug_tr/en`, `aciklama_tr/en`, `kapak_gorsel_yol` | `sira` | — | — |
| katalog_model | `aile_id`, `sku`, `model_kodu`, `ad_tr/en`, `kisa_aciklama_tr/en`, `slug_tr/en`, `teknik` (jsonb) | `teklif_modu`, `kdv_orani` | — | — |
| katalog_model_stok (ortak satırın istisnası: `model_id` PK; `id`, `durum`, `kaynak` yok, `tenant_id` var) | — | `stok_adedi`, `dusuk_stok_esigi`, `depo_yeri`, `barkod` | `model_id`, `tenant_id`, `created_at`, `updated_at` | — |
| katalog_model_gorsel | `model_id`, `yol`, `sira`, `alt_tr/en` | — | — | — |
| katalog_model_kademe | tüm kolonlar (`model_id`, `kademe_no` … `kalite`) | — | — | — |
| katalog_ozellik (+_deger, +_grup) | tüm kolonlar | — | — | — |
| uygulama_* tabloları (kumesi, alani, bolumu, bolum_kalemi, mahal, mahal_parca), katalog_aile_uygulama | tüm kolonlar (`sira` dahil; `adres_tr/en` Design adres.json `uygulama` bloğundan) | — | — | — |
| katalog_fiyat_listesi | — | tüm kolonlar | — | — |
| katalog_model_fiyat | — | — | `brut` (GENERATED) | `model_id`, `liste_id`, `para_birimi`, `net`, `kdv_orani`, `gecerli_bas/bit`, `turetilmis` |
| vitrin_ayari | — | tüm kolonlar (`satis_kipi` hariç) | — | — |
| vitrin_ayari.satis_kipi | — | — | — | yazıcı yok: satış kipinin tek kaynağı `satis-kipi-gecis-standard.md` v1.1 (`site_settings.satis_kipi`, iki değerli, kapalı varsayılan); bu kolon ikinci kaynak olmaz, M1'de kısıtsız ve varsayılansız durur, taşınıp taşınmayacağını o cetvelin sahibi ALTYAPI yazar (OPS hükmü, 8 Aralık 2026) |
| icerik_yazi, icerik_yasal | kapsam dışı: UnoPIM'le ilgisiz, yazıcısı içerik hattı (bu cetvel yönetmez) | | | |

Açık kalemler (taslakta karar yok; tablolar inmeden kapanır):
- `katalog_model.teklif_modu` ve `kdv_orani`: ticari karar olduğu için Y yazıldı. Paket yalnız ilk yüklemede
  varsayılanı (teklif modu açık, KDV 20) bırakır, yazmaz.
- `katalog_model_gorsel.sira`: P yazıldı (UnoPIM galeri sırası). Panelde sıralama istenirse Y'ye geçer.
- `katalog_kategori.sira` ve `katalog_aile.sira`: vitrin düzeni olduğu için Y yazıldı.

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
| 1 Kolon sahiplik cetveli + conformance | Bu dosya (§3) + `INV-PIM-SAHIPLIK-1` | KATALOG cetvel, ALTYAPI test | Cetvel taslak; test tablolar inince |
| 2 Dört admin yazma yolu salt-okuma | Panel formu ve CSV yeni tablolarda `katalog_yukle(p_kaynak='panel')` çağırır; P kolonlarını RPC reddeder | URUN, ALTYAPI | Açık; yeni site panel işiyle |
| 3 Köprü rolü migration'ı | Köprü yazmadığı için rol gereksiz; yerine denetim izinde çağıran ve kaynak ayrımı (§5) | ALTYAPI (migration, sahip onayı) | Açık |
| 4 Kiracı kararı yazılı | §2 | KATALOG | Yazıldı (bu taslak) |
| 5 Kimlik/slug/ad politikası | §4 + paket üreticisi | KATALOG | Kural yazıldı; üretici sırada |

## 7. Değişiklik

- Kolon eklemek ya da yazıcısını değiştirmek bu dosyada başlar, sonra migration'a gider. Ters sıra kapı testinde
  kırmızı verir.
- Sahibi: KATALOG (içerik), ALTYAPI (kapı testi ve RPC).
