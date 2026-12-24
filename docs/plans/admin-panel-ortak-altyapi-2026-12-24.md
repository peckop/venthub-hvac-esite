# Admin panel ortak altyapı planı (ALT-429, üst kart OPS-901)

Tarih: 2026-12-24. Yalnız plan; kod ve migration yok. Sahip: ALTYAPI. Bu belge **tek geçerli metindir**; uygulayıcı baştan sona okur, geçersiz kılınan eski madde yoktur.

**Yöneten cetveller:** `docs/standards/yeni-site-standard.md`, `rls-yetki-karari-standard.md`, `migration-safety-standard.md`, `rendering-cache-standard.md`. İçerik kaynağı (OPS notlar klasörü, 24 Aralık): şartnameler `sartname-panel-liste-kalibi`, `-panelurunler`, `-panelurun`, `-panelyazi`; `KATALOG-KTL298` (ürün kartı alan sahipliği); `panel-birlesik-eksik-veri` (Tasarım, TSR-256).

**ÖNCEKİ ÇALIŞMA:** Kanban ALTYAPI panosu, sage ve Linear'da "admin panel / ürün düzenleme" araması ÖLÇÜLMEDİ; git geçmişinde yalnız eski site admin planları var (`admin-enterprise-roadmap-2026-06-13.md`, `faz2-admin-backlog.md`); taşınmaz.

**Doğrulama:** bağımsız çürütücü planı iki tur okudu (kod + canlı SELECT). İlk turda M1/M2'nin ilk taslağı BLOK çıktı; ikinci turda dilim eşlemesi koşullu geçti. Düzeltmeler bu metne işlendi (özet §9).

## 0. Verilmiş kararlar (OPS, 24 Aralık)

1. Liste kalıbı iki kiplidir (istemci, sunucu); Ürünler sunucu kipidir. Görünüm tercihleri ilk dilimde tarayıcıda kalır.
2. Excel üretimi paketsiz; CSV okumada papaparse; metin alanında Tiptap.
3. Panel günlüğü mevcut `admin_audit_log` tablosuna bağlanır; yeni günlük tablosu açılmaz.
4. UnoPIM'den gelen ürünün ad, kod, teknik özellik ve görselleri panelden **yazılamaz**; elle eklenen düzenlenir.
5. Ürün ekleme tek ürün RPC'siyle; satıra `kaynak='panel'`; var olan SKU reddedilir.
6. Gizleme ve öne çıkarma ayrı tabloda: `katalog_model_vitrin`.
7. Görsel kütüphanesi `katalog_model_gorsel`'den ayrıdır, bağ kolonuyla bağlanır.
8. Belge yükleyicisi (föy, CE) ayrı karttır; görsel kütüphanesinden sonra.
9. Ağırlık ve ölçü `teknik jsonb`'de.
10. Yeni bucket: 10 MB, jpeg/png/webp/avif, SVG kapalı. Yükleme imzalı adresle; dosya sunucuda bayt denetiminden geçmeden kütüphaneye girmez; genel `bodySizeLimit` yükseltilmez. Mevcut iki bucket'a sınır eklemek bu işte yok: ayrı kart.
11. Zamanlı yayın ve önizleme temizliği yeni zamanlı iş sayılır (var olan işin gövdesine eklemek de); Recep onayı o ekran kodlanırken OPS'tan sorulur. O zamana dek: önizlemede tembel temizlik, yayında "yalnız kaydedilir". Bu planda iş kurulmaz.
12. Panel yazım yolu: tek kapı korunur (karar 413), `katalog_tablo_kurali` satır-bağımlı olur.
13. M0b okuma yetkisi **politika yoluyla** (service_role okuması değil); security-reviewer okur, Recep migration onayı ayrıdır.

## 1. Bugün panelde ne var, ne eksik (kod HEAD 1390b9fae, canlı 24 Aralık)

| Parça | Durum | Kanıt | Eksik |
|---|---|---|---|
| Rota kapısı | Var | `app/[lang]/(panel)/panel/layout.tsx:20` `panelKapisi()`; yetkisiz → 404 | — |
| Oturum ve rol | Var | `lib/yetki/oturum.ts`; `roller.ts:27` `PANEL_ROLLERI=['super_admin','admin']`, fail-closed | Modül×eylem izni kapıya bağlı değil (§8, M12) |
| Kiracı kapısı | Sayfa kapısında yok, **yazma yolunda var** | `lib/yetki/kapi.ts:4-5` kapı `tenant_id`'ye bakmaz; canlı `katalog_yetki_coz(p_tenant_id, p_kaynak)`: `auth.role()`, `is_admin_user()`, claim'de `app_metadata.tenant_id` zorunlu ve eşit, `user_profiles`, tenants | Sayfa kapısı çok kiracı açılınca ayrı karar (Faz 2 PARK) |
| Proxy | Var | `proxy.ts:61-85` yalnız oturum yenileme, DB yok | — |
| Kabuk | Kısmen | `components/kabuk/panel-shell.tsx` yuvaları opsiyonel; layout vermiyor | Üst menü, kırıntı, komut paleti, modül menüsü, `/panel/plan/<kimlik>` yok |
| Okuma örneği | Var | `talepler/page.tsx`, `lib/satis-talep/okuma.ts` | "Ekle" düğmesi disabled |
| Ürün listesi/kart/yazma | **Yok** | panel altında `urun`/`katalog` rotası yok | Tümü |
| `kullanici_tercih` | Tablo var, 0 satır | kolonlar `tenant_id, kullanici_id, anahtar, deger jsonb, created_at, updated_at`; politika `kullanici_tercih_sahibi` | `updated_at` tetiği ölçülmedi |
| `icerik_yazi` | Var, 18 satır | 25 kolon (`govde jsonb`, `durum`, `yayin_tarihi date`, `kaynak`…) | Kapak görseli, konu, zamanlı yayın zamanı yok |
| `admin_audit_log` | Var, 21.919 satır | `at, actor, table_name, row_pk, action, before, after, comment, tenant_id, cagiran_kaynak` | Okuyucu yok |
| `katalog_model` | 1.306 satır, hepsi `kaynak='unopim'` | 24 kolon, sürüm kolonu yok | Elle eklenen satır 0 |
| Yetki tabloları | `tenant_roles` 8 satır, `role_permissions` 0 satır | okuma politikası `erp_kiracim()` + `erp_eylem_k('kullanici')` | Kapıya bağlı değil |
| Kur / fiyat | `currency_rates` 186 satır + pg_cron `tcmb-rates-sync-daily`; `price_lists` 3; `product_prices` 1.044; `katalog_model_fiyat` 0; `katalog_fiyat_listesi` var | — | Kampanya, müşteri grubu, yuvarlama, fiyat geçmişi yok |
| Diğer var olanlar | `tenant_modules` 9; `katalog_model_kademe` 1.345; `katalog_model_stok` 0; `katalog_marka` 7; `katalog_ozellik*`; `vitrin_ayari` 0 (künye/satış kipi; bölüm sırası yok); `site_settings` 2; `coupons` 1; `venthub_returns` 1; `product_costs` 442; `satis_talep` (talep kalıbı emsali) | — | — |
| Hiç yok | menü, belge, sayfa, ürün ilişkisi, ağaç, tedarik, marka talebi, SEO/yönlendirme, tema, kampanya, sepet izi (misafir/e-posta; `shopping_carts` yalnız `user_id`) | canlı tablo adı taraması | Hepsi yeni |
| Depolama | `category-images`, `product-images`: public, boyut ve MIME sınırı yok; `product-images` üzerinde authenticated yazma politikaları var | `storage.buckets` | §3.5 |
| **Okuma yetkisi** | `katalog_model_fiyat`, `katalog_fiyat_listesi`, `katalog_model_stok`: RLS açık, **0 politika**, anon/authenticated grant yok; `katalog_model`, `katalog_marka`, `katalog_ozellik`, `vitrin_ayari` okuma politikaları yalnız `durum='yayinda'` | `pg_policies` | Panel taslak/arşiv satırı ve fiyat/stok göremez → M0b |

## 2. Tek ürün yazma yolu

### 2.1 Mevcut tek kapı (canlı)

`katalog_yukle(p_tenant_id, p_tablo, p_satirlar, p_kaynak, p_kuru_kosu)` → `katalog_yetki_coz` → `set_config('katalog.cagiran', p_kaynak, true)` → `katalog_isle(p_tenant_id, p_tablo, p_satirlar, p_sinif, p_yaz)` → `katalog_satir_dogrula(p_tablo, p_satir, p_eski) returns text[]` (hata listesi) ve `katalog_tablo_kurali`. `zz_katalog_model_dogrula_tg` `katalog.cagiran` etiketi yoksa 42501 verir (karar 413); `admin_audit_log_cagiran_kapisi` `cagiran_kaynak`'ı aynı ayara bağlar. `katalog_yukle` boş olmayan tek hatada 23514 "hiçbir satır yazılmadı" fırlatır. `katalog_tablo_kurali('katalog_model')`: `p` (paket) = aile_id, sku, model_kodu, ad_*, kisa_aciklama_*, slug_*, teknik, ekstra, kontrol, hiz/isi alanları, kaynak, durum, sira; `y` (panel) = yalnız teklif_modu, kdv_orani, durum; anahtar = sku. Çağıranlar: `katalog_isle` ve `zz_katalog_model_dogrula_tg` (UPDATE'te `p_eski = to_jsonb(old)`).

### 2.2 Tasarım

- **Panel yazımı katalog_yukle sarmalayıcısıdır** (karar 12): `katalog_urun_ekle(p_tenant, p_satir jsonb)` ve `katalog_urun_guncelle(p_tenant, p_id, p_alanlar jsonb, p_beklenen_guncelleme text)` ince SECURITY DEFINER sarmalayıcılardır ve `katalog_yukle(...,'panel')` çağırır; `katalog.cagiran='panel'` etiketi böylece zincirde kendiliğinden yazılır.
- **`katalog_tablo_kurali` satır-bağımlı olur:** eski satır `kaynak='panel'` ise panel bütün `p` kolonlarını yazabilir; `kaynak='unopim'` ise panel yalnız `y` kolonlarını (durum, teklif_modu, kdv_orani) yazabilir. Ekleme: `kaynak='panel'` RPC içinde sabit yazılır, istemciden gelen değer yok sayılır; var olan (tenant, sku) `katalog_model_sku_uq` ile 23505 verir.
- **Paket atlama kuralı `katalog_isle`'de** (doğrulayıcıda değil: `katalog_satir_dogrula` "atla" üretemez, çağıranı almaz, tek hata bütün paketi 23514 ile düşürür): satır sınıflamasında eski satırın `kaynak='panel'` ve `current_setting('katalog.cagiran')` ∈ {`unopim_paketi`, `katalog_betigi`} ise satır **atlanır** (yazılmaz, doğrulanmaz, diğer satırları bloklamaz); rapor özetine `atlandi` sayacı + SKU listesi girer ("elle eklenmiş, atlandı"). Karar eski satırın kaynağına göre verilir, gelen satırın değerine göre değil: UnoPIM paketi her yüklemede `kaynak='unopim'` ve `slug_tr/en` gönderir; gelen değere bakmak çakışan SKU'da paketin panel satırını sahiplenmesine ve adresi değiştirmesine yol açar. Rapor sözleşmesi (`ozet`) değişir: Edge/uç tüketicileri ve `katalog-m2-canli.mjs` etkilenir, M1 PR'ı bunları tarar. Doğrulayıcıda yalnız reddetme kuralları kalır. Paket mevcut satırın `kaynak`'ını `panel`'e çeviremez (reddedilir).
- **Kiracı kapısı:** her RPC `perform public.katalog_yetki_coz(p_tenant, 'panel')` çağırır. `jwt_tenant_id()` kullanılmaz: claim yokken/bozukken varsayılan kiracıya düşer (fail-open), `katalog_yetki_coz` bunu açıkça yasaklar.
- **İyimser kilit:** karşılaştırma ve yazma tek ifadede (`update … where id=$1 and updated_at = $2::timestamptz returning …`; etkilenen satır 0 ise çakışma). `katalog_model_updated_at_tg` `NEW.updated_at := now()` yazar (işlem başlangıcı). Damga istemci ile sunucu arasında **ham metin** taşınır (mikrosaniye; JS `Date` keser, sürekli çakışma verir). Hata kodu özel SQLSTATE `VH409` (40001 ara katmanlarda otomatik yeniden deneme sinyalidir). Sürüm kolonu eklenmez; tek ifadeli damga karşılaştırması gölgede kanıtlanırsa yeterlidir. Katalog tetiği kiracı başına advisory kilitle yazımları serileştirir: RPC ek kilit sırası yaratmamalı (gölgede kilitlenme denemesi).
- **RPC güvenliği:** `set search_path = ''` (nitelikli adlar); ACL `postgres, authenticated, service_role` (anon ve PUBLIC yok; `has_function_privilege('anon', …)` false olduğunu doğrulayan conformance bekçisi). `p_alanlar` için **beyaz liste**: bilinmeyen anahtar (özellikle `kaynak`, `tenant_id`, `id`) 22023 ile reddedilir.
- **Hata sözleşmesi:** 22004 boş, 22023 geçersiz alan, 23505 SKU var, VH409 eski sürüm, 42501 yetki/kaynak. Sunucu eylemi bunları sabit `{ok:false, kod}` nesnesine çevirir; mesaj sözlükten gelir (kural 7). STS-86 RPC hata sözleşmesiyle uyum uygulama sırasında kontrol edilir (ölçülmedi).
- **Silme:** panelde yok; `katalog_model_silme_engeli_tg` kalır; STS-86 P1 FK'si (`venthub_order_items.katalog_model_id → katalog_model`) silmeyi zaten engeller.
- **Denetim:** `denetim_izi_katalog_model` tetiği (`denetim_izi_yaz`, SECURITY DEFINER) `admin_audit_log` yazar; `comment`'i sabit metinle kendisi yazar, RPC değiştiremez. Panel kaynaklı satır `x-degisiklik-yontemi: panel` başlığıyla ayrılır (kapalı liste: panel, liste, csv, yeniden_hesap, maliyet_yenileme, sistem). Toplu işlem günlüğü (tek satır, `after` içinde `{liste, alan, deger, adet, kimlikler}`, çok büyükse sayı + ilk N) **yalnız SECURITY DEFINER RPC içinden** yazılır: authenticated doğrudan INSERT ile sahte denetim satırı yazabilir (INSERT/SELECT politikaları `is_admin_user()` + `actor = auth.uid()` ile açık). Geçmiş sekmesi doğrudan SELECT + süzgeç (tablo, pk, tarih); ayrı RPC gerekmez. AYRI KAYIT: `admin_audit_log` anon/authenticated UPDATE-DELETE grant'lerinin daraltılması (RLS şimdilik kapatıyor).
- **Tazeleme:** `katalog_tazeleme_kuyrugu_ekle_tg` ve `_guncelle_tg` kuyruğa yazar; RPC ayrıca bir şey çağırmaz.
- **`katalog_model_gorsel`** `katalog_satir_dogrula('katalog_model')` ile doğrulanmaz; "unopim görseli panelden yazılamaz" kuralı o tablonun kendi kural satırıyla ayrıca yazılır.

### 2.3 Kaynak kuralı test tablosu

Her kuralın hem **reddeden** hem **geçiren** satırı zorunlu; yalnız reddeden test her şeyi reddeden gerçeklemeyi de geçirir. Semantik kanıt PG17 gölge DB testidir (ileri/geri/ikinci ileri); conformance bekçisi yalnız metin eşlemesi verir (migration dosyasında `p_eski`/eski satır kaynağının okunduğu, gelen `kaynak`'ın karar dalında kullanılmadığı; sabotaj kolu: kuralı gelen değere çeviren mutant kırmızı vermeli).

| # | Eski satır | Çağıran | Gelen | Beklenen |
|---|---|---|---|---|
| 1 | (yok) | panel | yeni SKU | Kabul, `kaynak='panel'` |
| 2 | panel | panel | ad değişir | Kabul |
| 3 | unopim | panel | ad değişir | Reddet |
| 4 | unopim | panel | teknik değişir | Reddet |
| 5 | unopim | panel | durum / teklif_modu değişir | Kabul |
| 6 | unopim | panel | `kaynak`, `tenant_id` ya da `id` anahtarı | Reddet 22023 |
| 7 | panel | `unopim_paketi` | aynı SKU, gelen `kaynak='unopim'` | Atla ("elle eklenmiş, atlandı") |
| 8 | panel | `unopim_paketi` | yalnız `sira` | Atla |
| 9 | panel | `katalog_betigi` | aynı SKU | Atla (kaynak etiketi farkı davranışı değiştirmez) |
| 10 | panel | paket | `slug_tr/en` farklı | Atla; slug ve adres değişmez |
| 11 | panel, durum taslak/arşiv | paket | aynı SKU | Atla (adres dondurma yalnız eski YAYINDA ise tutar; atlama durumdan bağımsız) |
| 12 | unopim | paket | aynı SKU | Kabul (bugünkü davranış) |
| 13 | (yok) | paket | yeni SKU | Kabul |
| 14 | unopim | paket | `kaynak='panel'` gönderir | Reddet (kaynak çevrilemez) |
| 15 | panel + unopim satırı bir arada | paket | karışık parti | Panel satırı atlanır, unopim satırı yazılır, parti bloklanmaz |
| 16 | panel | paket | `p_kuru_kosu=true` | Rapor atlamayı sayar, yazım yok |
| 17 | satır var, `p_eski` null (upsert yolu) | paket | — | Eski satır okunur, kural uygulanır |
| 18 | `kaynak` NULL | paket/panel | — | Davranış ÖNCE ölçülür (varsayılan ölçülmedi); sonuç teste yazılır |
| 19 | herhangi | panel | var olan SKU ile ekleme | 23505 (kısıt testi; kural testi değil) |
| 20 | unopim | panel | iki sürücüden biri eski `updated_at` ile | VH409; ikinci yazan güncel damgayla geçer |

Atlanan satırın adresi ve diğer alanları değişmez (önce/sonra karşılaştırması her atlama satırında).

## 3. Yeni alanlar

### 3.1 Gizleme ve öne çıkarma
`katalog_model.durum` (taslak/yayinda/arsiv) yayın akışıdır. Gizleme ve öne çıkarma **`katalog_model_vitrin`** tablosundadır (model veya aile başına satır: `tenant_id`, `model_id`/`aile_id`, `gizli bool`, `one_cikar bool`, `sira int`); paket bu tabloya yazamaz, panel yazar. Vitrinde görünür = `durum='yayinda' and not gizli`. Öne çıkan seri en çok 10: RPC'de sayaç denetimi + kısmi unique/check. `vitrin_ayari` ile karıştırılmaz (o site geneli künye/satış kipi tablosudur).

### 3.2 Belgeler (föy, CE, sertifika, kılavuz)
Tablo ve yükleyici yok. **Ayrı kart, görsel kütüphanesinden sonra** (karar 8): `katalog_model_belge(tenant_id, model_id, tur, dosya_yolu, boyut, mime, sira, created_at)`; yükleme aynı imzalı adres + bayt denetimi deseniyle; bucket ve türler o kartta kesinleşir. Bu planın migration tablosunda yer tutucu olarak M5b.

### 3.3 Ürün ilişkileri, ürün ağacı, tedarik, marka talebi
Hepsi yeni tablo, `tenant_id` + RLS + kolon grant'li, yazma yalnız RPC: `katalog_model_iliski(model_id, hedef_id, tur)`, `katalog_urun_agaci(ust_id, bilesen_id, miktar)`, `katalog_tedarik(model_id, cari_id, alis_fiyat, para, termin, koli, birincil)` (cari şartnamesi okunmadı: cari ilişkisi doğrulanmadan yazılmaz), `marka_talebi` (`satis_talep` kalıbı emsal). Ürün kartında ilk dilimde yalnız okuma, yazılamayan alan "henüz açık değil" çizilir.

### 3.4 Ürün kolonları
Sorgulanan/süzülen alan kolon (ürün tipi, birim, teslim süresi, en az adet, satışa kapalı), diğeri `teknik jsonb` (ağırlık, ölçü, koli içi adet; karar 9). Süzgeç gerekirse kolona taşınır. Barkod: `katalog_model_stok` (0 satır) üzerinde kısmi unique indeks (tenant, barkod).

### 3.5 Ortak görsel kütüphanesi
- **Yer:** `gorsel_kutuphane(tenant_id, dosya_yolu, tur, boyut, genislik, yukseklik, alt_tr, alt_en, etiketler, kullanim_sayisi)` + yeni bucket `panel-gorseller`. `katalog_model_gorsel` (2.103 satır) ayrı kalır; kütüphaneye bağ kolonu eklenir (paketin ezme kuralı bozulmaz).
- **Sınırlar:** `file_size_limit` 10 MB; `allowed_mime_types` jpeg, png, webp, avif; SVG kapalı. `allowed_mime_types` yalnız istemcinin bildirdiği Content-Type'a bakar, içerik koklamaz.
- **Yükleme (karar 10):** sunucu eylemi (oturum+rol+kiracı) kısa ömürlü **imzalı yükleme adresi** üretir; istemci dosyayı doğrudan depolamaya yükler (genel `bodySizeLimit` yükseltilmez; varsayılan 1 MB); sunucu dosyayı **bayt denetiminden** (magic byte: jpeg/png/webp/avif; boyut; çözülebilirlik) geçirmeden `gorsel_kutuphane`'ye kaydetmez ve onaysız nesneyi (geçici yol) süresi dolunca siler/yok sayar. Public bucket'ta SVG/HTML = stored XSS; bu yüzden bayt denetimi zorunlu. Dosya adı sunucuda üretilir, kullanıcı girdisi yol parçası olmaz; yazım anahtarı kararı: oturumlu imzalı adres (`storage.objects` INSERT politikası + kiracı klasör kuralı gerekir) — uygulayıcı kanıtla seçer.
- **SVG:** kapalı. Açılacaksa ayrı karar: sunucuda temizleme (script, `on*`, `foreignObject`, dış `href` atılır), sabit Content-Type, CSP; temizleyici paketi seçimi ölçülmedi.
- **Kullanım bağı:** görsel → yazı kapağı/gövde, sayfa bölümü/paylaşım, logo; "kullanılan görsel silinmez" kuralı RPC'de.
- **Ayrı kart (bu işte yok):** mevcut `category-images` ve `product-images` bucket'larına boyut ve MIME sınırı eklemek (yükleme betikleri etkilenir).

### 3.6 Kullanıcı liste tercihleri
Karar 1: ilk dilim tarayıcı. Cihazlar arası taşıma gerekirse `kullanici_tercih` hazır (anahtar ≤ 80 karakter, `deger` ≤ 16.384 bayt, PK tenant+kullanıcı+anahtar; UPDATE kolon grant'i yalnız `deger`, `updated_at` tetiği ölçülür). Yeni migration gerekmez.

### 3.7 Yazı alanları
`icerik_yazi`: `kapak_gorsel_id` (kütüphane), `konu text` (`raf` değeri + raf sözlüğü), `yayin_zamani timestamptz` (`yayin_tarihi date` kalır), `govde jsonb` blok şeması uygulamada doğrulanır; EN eksik bilgisi türetilir. Görünmeyen alanlar (sss, vurgu, kaynaklar, kart özeti, güncelleme tarihi, tarih gizli, okuma süresi) kayıtta silinmez.

## 4. Kaydet/Vazgeç, önizleme, tazeleme

- **Kaydet/Vazgeç:** düzenleme istemcide durum olarak tutulur; "Kaydet" tek RPC çağrısı, "Vazgeç" istemci durumunu atar; sunucuda ara taslak tablosu yok (anlık yazma kapalı). `beforeunload` uyarısı eklenir.
- **Önizleme:** `panel_onizleme(tenant_id, kullanici_id, anahtar, icerik jsonb, bitis timestamptz default now()+interval '1 hour')`; okuma yalnız sahibine (RLS), `no-store`, vitrin önbelleğine girmez. Süre dolumu okumada süzülür; **tembel temizlik** (her yazmada aynı kullanıcının süresi dolmuş kayıtları silinir) + kullanıcı başına satır üst sınırı. Zamanlı temizlik işi kurulmaz (karar 11).
- **Zamanlı yayın:** `yayin_zamani` kaydedilir; vitrinde zamanında görünmesi garanti edilmez ("yalnız kaydedilir" yazılır, D-4). Okuma anında süzgeç statik/ISR vitrinde sayfayı kendiliğinden yenilemez; tazeleme tetiği gerekir, bu da zamanlı iştir (Recep onayı, karar 11).
- **Tazeleme:** `lib/tazeleme` (isle, esleme, etiket, kiraci) içi bu planda okunmadı. `rendering-cache-standard.md` uyarınca vitrinde görünen yeni tablolar (`katalog_model_vitrin`, `icerik_yazi` yeni kolonlar, kütüphane görselleri, `katalog_model_belge`) için DB tetiği + `esleme.ts` dalı eklenir; etiket anahtarında `lang` ve `tenantId` (kural 12).

## 5. Dilimler (D1a / D1b / D2 / D3)

- **D1a** = canlı tabloyla çalışan okuma (M0b'ye bağlı). **D1b** = yeni tabloya bağlı okuma (kendi M'sinden sonra; o zamana dek "henüz açık değil" çizilir, D-4). "D1 bitti" bu ayrımla söylenir; boş durum ekranı hazır ekran sayılmaz.
- **D2** = yazma (ekleme, değiştirme, toplu işlem, içe aktarma). **D3** = yan işler (zamanlı iş, e-posta gönderimi, föy PDF metin çıkarma); Recep onayı gerekir.
- **Geçici ödün:** M12 (yetki dolumu ve kapıya bağlama) gelene dek bütün yazan ekranlar yalnız `admin`/`super_admin`'dir (`is_admin_user()`); bayi/içerik rolü ayrımı yoktur.

## 6. Birleşik eksik veri tablosunun (TSR-256) dilimlere eşlenmesi

| Dilim | Kapsam | Satırlar |
|---|---|---|
| M0b | Okuma yetkisi, sunucu kipi liste RPC'si, stok/fiyat toplama | O-10, U-6, U-7, U-21 |
| M1 | `katalog_isle` atlama sınıfı + rapor `atlandi` + satır-bağımlı `katalog_tablo_kurali` | U-3 |
| M2 | `katalog_urun_ekle/guncelle` sarmalayıcıları | U-11 |
| M2b | İçe aktarma önizleme+uygulama (`katalog_yukle` üzerinden, papaparse istemcide, `;` ve `,`, BOM), şablon ve teknik sütun sözlüğü | U-9, U-10 |
| M3 | `katalog_model_vitrin` + barkod kısmi unique | U-1, K-7, K-8, U-20, F-7 |
| M3b | Birim, teslim süresi, ürün tipi, lojistik, satış kuralı kolonları (§3.4) | U-5, U-14, U-15 |
| M4 | `icerik_yazi` kolonları + `panel_onizleme` | I-1, I-2, I-5, O-3 |
| M5 | `gorsel_kutuphane` + bucket `panel-gorseller` + bağ kolonu | O-4, O-5, O-6, T-2 |
| M5b (ayrı kart) | `katalog_model_belge` + yükleyici | U-16 |
| M6 | Geçmiş okuma (doğrudan SELECT; migration yok) | O-1, U-8, U-17, F-6 (okuma) |
| M7 | İlişki, ağaç, tedarik, marka talebi | K-5, K-6, U-12, U-13, U-18 |
| M8 | `sayfa`, `sayfa_bolum`, `site_menu`, `seo_kayit`, `yonlendirme`; ayrılmış adres listesi rota dosyasından üretilir (migration gerekmez) | I-6…I-11, E-3 |
| M9 | Kampanya, müşteri grubu, genel KDV/yuvarlama, toplu fiyat yazma RPC'si (geri alınabilir); kur ve `tcmb-rates-sync-daily` **zaten var**, yeni tablo ve iş yok | F-1, F-2, F-4, F-5, F-8 |
| M10 | Mağaza teması, mağaza ayarı şeması (`site_settings` ile `vitrin_ayari` birleşik karar), ana sayfa bölüm sırası/duyuru, bayi koşulları | T-1, E-2, K-9, E-4 |
| M11 | İade kalem/takip, kupon yönetimi RPC'si, site hesabı yönetimi, hesap iade-servis, sepet izi (yeni tablo; `shopping_carts` yeniden kullanılamaz), hatırlatma rızası ve ayarı (varsayılan KAPALI; gönderim açılmadan önce Mevzuat okur). Sipariş yazımı (S-1, S-9) bu planın değil SATIŞ/ALTYAPI sipariş planının işidir | S-2…S-7, E-6 |
| M12 | Alan sözlüğü yönetimi, alan talebi (`satis_talep` kalıbı), yetki tablolarının doldurulması ve kapıya bağlanması, modül planı okuması (`tenant_modules`) | K-1…K-4, E-1, E-5, O-7 |
| D3 | Zamanlı yayın, önizleme temizliği, sepet hatırlatma gönderimi, e-posta, föy PDF metin çıkarma | O-2, S-8, U-19 |

O-8 (kiracı kimliği) dilim değil, **her yeni tabloda zorunlu kuraldır**. O-9 tarayıcıda. I-3 ve I-4 migration gerektirmez.

## 7. Migration sırası

Önkoşul: STS-86 P1 (dal `claude/satis-sts86p1`, `20261224210000_sts86_misafir_sepet_katalog_kalem.sql`) Recep kapısından geçsin. P1 `katalog_model`'e yalnız `(tenant_id, id)` bileşik FK ekler; `katalog_satir_dogrula`, `katalog_yetki_coz`, `katalog_tablo_kurali` ve katalog politikalarına dokunmaz: fonksiyon düzeyinde çakışma yoktur. Her M1 PR'ı P1'in merge durumunu açıkça yazar. Her migration kendi PR'ı ve geri alma betiği (`scripts/db/geri-alma/<damga>_*.geri-al.sql`) ile gelir; PG17 gölgede ileri/geri/ikinci ileri kanıtı; squawk `NOT VALID` kalıbı; açık revoke/grant; **migration'lı PR'ı yalnız Recep onayıyla birleştirir (kural 13)**; şema değişince tip PR'ı (`supabase:gen`) ve şema tabanı aynı gün.

| Sıra | İçerik | Risk | Geri alma |
|---|---|---|---|
| (STS-86 P1) | Satış'ın misafir sepet ve katalog kalemi migration'ı | — | kendi geri alması |
| M0 | Ön ölçüm (migration değil): `katalog_model.kaynak` NULL varsayılanı, `admin_audit_log` ve `kullanici_tercih` tetik/politika ayrıntısı, `erp_eylem_k` gövdesi, `lib/tazeleme` içi | — | — |
| M0b | Okuma yetkisi: `katalog_model`, `katalog_model_fiyat`, `katalog_fiyat_listesi`, `katalog_model_stok`, `katalog_marka`, `katalog_ozellik*`, `vitrin_ayari` için admin SELECT politikaları (kiracı eşitliği + `is_admin_user()`, taslak/arşiv dahil); sunucu kipi liste RPC'si (arama, süzgeç, sıralama, sayfa 50, toplam sayı, silinmiş/arşiv açık parametre, alış fiyatı yalnız yetkiliye); stok toplamı ve fiyat aralığı | orta (yeni politika; security-reviewer okur) | `drop policy`/`drop function` |
| M1 | §2.2 `katalog_isle` atlama + `atlandi` rapor + satır-bağımlı kural; 20 satırlık gölge testi | **en yüksek** (paket yüklemesi) | eski gövdeye `create or replace` |
| M2 | Ürün ekleme/güncelleme sarmalayıcıları | orta | `drop function` |
| M2b | İçe aktarma, şablon | orta | `drop function` |
| M3, M3b | `katalog_model_vitrin` + barkod indeksi; ürün kolonları | düşük | `drop table`/`drop column` |
| M4 | Yazı kolonları + `panel_onizleme` | düşük | `drop column`/`drop table` |
| M5 | Görsel kütüphanesi + bucket | orta (depolama) | `drop table`; bucket elle |
| M8 → M9 → M10/M11 → M12 | §6'ya göre | düşük–orta | `drop table`/`drop function` |
| M7 | İlişki, ağaç, tedarik, marka talebi | düşük (kullanımsız) | `drop table` |

**Sıra:** STS-86 P1 → M0b → M1/M2 → M4/M5 → M8 → M9 → M10/M11 → M12 → M7. **Bağımlılıklar:** M2 M1'e bağlıdır; M8 menü kaydı yazı/sayfa içeriğine (M4/M8) bağlıdır; M10'daki logo M5'e bağlıdır; M11 hatırlatma gönderimi Mevzuat okumasına bağlıdır; M12 kapıyı değiştirir ve hepsinin üstündedir. M3 ve M6 diğerlerinden bağımsızdır.

## 8. ÖLÇÜLMEDİ listesi

Kanban/sage/Linear taraması; `lib/tazeleme` içi; STS-86 RPC hata sözleşmesi; `katalog_model.kaynak` NULL varsayılanı; `admin_audit_log` ve `kullanici_tercih` `updated_at` tetiği; `tenant_roles` 8 satırın içeriği, `erp_eylem_k` ve `erp_yetki_alan_k` gövdeleri; `katalog_ozellik_deger/grup` ve `vitrin_ayari` politikaları; squawk INV-MIGRATION-3 ayrıntısı ve ardışık damga bekçisi; `lib/satis-talep/okuma.ts` okuma yöntemi; SVG temizleme paketi; cari şartnamesi (tedarik); eski `product_prices`'ın kampanya karşılığı; Edge anahtar ailesi.

## 9. Çürütme özeti (en çok beş satır)

1. M1: "atla" doğrulayıcıda yapılamaz, `katalog_isle`'de yapılır; kural eski satırın kaynağına bakar.
2. M2: panel bugün kolon sınıfıyla ürün ekleyemez/ad değiştiremez; `katalog_tablo_kurali` satır-bağımlı olur, yazma `katalog_yukle(...,'panel')` üzerinden gider; kiracı kapısı `katalog_yetki_coz`, `jwt_tenant_id()` değil.
3. Mevcut fiyat/stok tablolarında 0 politika ve katalog okumaları yalnız `yayinda`: panel okuması için M0b şart; "D1 migration beklemez" ilkesi D1a/D1b'ye bölündü.
4. Kur tablosu ve TCMB işi, `tenant_roles`, `tenant_modules`, `kullanici_tercih` zaten canlıda; M9 ve D3 küçüldü.
5. Depolama: bayt denetimi, imzalı yükleme, sunucu eylemi gövde sınırı; toplu işlem günlüğü yalnız RPC içinden.
