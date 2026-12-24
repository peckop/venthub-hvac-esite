# Admin panel ortak altyapı planı (ALT-429, üst kart OPS-901)

Tarih: 2026-12-24. Yalnız plan; kod ve migration yok. Sahip: ALTYAPI.

**Yöneten cetveller:** `docs/standards/yeni-site-standard.md`, `rls-yetki-karari-standard.md`, `migration-safety-standard.md`, `rendering-cache-standard.md`. Panel ekranlarının içeriğini yöneten şartnameler (kaynak): `sartname-panel-liste-kalibi`, `-panelurunler`, `-panelurun`, `-panelyazi`, `KATALOG-KTL298` (OPS notlar klasörü, 2026-12-24).

**ÖNCEKİ ÇALIŞMA:** Kanban ALTYAPI panosu, sage ve Linear'da "admin panel / ürün düzenleme" araması bu planda ÖLÇÜLMEDİ; git geçmişinde eski admin planları var (`docs/plans/admin-enterprise-roadmap-2026-06-13.md`, `faz2-admin-backlog.md`, eski site için). Bu plan yeni site (`apps/site`) içindir; eski belgeler yalnız anılır, taşınmaz.

## 0. Verilmiş kararlar (OPS, 24 Aralık)

1. Liste kalıbı iki kiplidir (istemci ve sunucu); Ürünler sunucu kipidir.
2. Görünüm tercihleri ilk dilimde tarayıcıda kalır.
3. Excel üretimi paketsiz; CSV okumada papaparse; metin alanında Tiptap.
4. Panel günlüğü mevcut `admin_audit_log` tablosuna bağlanır; yeni günlük tablosu açılmaz.
5. UnoPIM'den gelen ürünün ad, kod, teknik özellik, görsel alanları salt okunur; elle eklenen düzenlenir.
6. Ürün ekleme tek ürün RPC'siyle; satıra `kaynak='panel'`; var olan SKU reddedilir.
7. Yeni zamanlı iş kurmak Recep onayı ister: bu planda yazılır, kurulmaz.

## 1. Bugün panelde ne var, ne eksik (kod: HEAD 1390b9fae; canlı: 24 Aralık)

| Parça | Durum | Kanıt | Eksik |
|---|---|---|---|
| Rota kapısı | Var | `app/[lang]/(panel)/panel/layout.tsx:20` `panelKapisi()`; `lib/yetki/index.ts` (yetkisiz → 404) | — |
| Oturum ve rol | Var | `lib/yetki/oturum.ts` (getUser + getClaims), `roller.ts:27` `PANEL_ROLLERI=['super_admin','admin']`, fail-closed | Modül×eylem izni yok (`tenant_roles`/`role_permissions` yok) |
| Kiracı kapısı | **Sayfa kapısında yok, yazma yolunda VAR** | `lib/yetki/kapi.ts:4-5` "kapı tenant_id'ye bakmaz"; canlı `katalog_yetki_coz(p_tenant_id, p_kaynak)`: `auth.role()`, `is_admin_user()`, claim'de `app_metadata.tenant_id` zorunlu ve eşit, `user_profiles` rol+kiracı, tenants'ta var | Yazma RPC'leri bu kapıyı çağırır (§2.2); sayfa kapısı çok kiracı açılınca ayrı karar (Faz 2 PARK, REC-88) |
| Proxy | Var | `proxy.ts:61-85` yalnız oturum yenileme, DB yok | Rol kontrolü sayfa kapısında (kural 12'ye uygun) |
| Kabuk | Kısmen | `components/kabuk/panel-shell.tsx` menü/araç/kırıntı yuvaları opsiyonel; layout vermiyor | Üst menü, kırıntı, komut paleti boş; modül menüsü ve `/panel/plan/<kimlik>` yok |
| Okuma örneği | Var | `talepler/page.tsx`; `lib/satis-talep/okuma.ts` | "Ekle" düğmesi disabled |
| Ürün listesi / kart / yazma | **Yok** | panel altında `urun`/`katalog` rotası yok | Tümü |
| `kullanici_tercih` | **Tablo var, 0 satır** | canlı: kolonlar `tenant_id, kullanici_id, anahtar, deger jsonb, created_at, updated_at` | Araştırma "yeni tablo" demişti; yanlış. Liste tercihleri bu tabloya yazılır (§3.7) |
| `icerik_yazi` | Var, 18 satır | canlı: 25 kolon (`govde jsonb`, `durum`, `yayin_tarihi date`, `kaynak`...) | Kapak görseli, konu, zamanlı yayın, dil durumu kolonları yok |
| `admin_audit_log` | Var, 21.919 satır | canlı: `at, actor, table_name, row_pk, action, before, after, comment, tenant_id, cagiran_kaynak` | Okuyucu (geçmiş sekmesi) yok |
| Menü, belge, sayfa, ürün ilişkisi, marka talebi tabloları | **Yok** | canlı tablo adı taraması (menu/belge/document/iliski/sayfa/page/media/brand request): sonuç yok | Hepsi yeni |
| Depolama | `category-images`, `product-images`: **public, boyut sınırı yok, MIME sınırı yok** | canlı `storage.buckets` | Görsel kütüphanesi için sınır ve SVG kuralı yok (§3.5) |

Plan §çelişkisi: önceki plan "tenant JWT'den gelir" diyordu; kodda kapı yok. Bu plan kodu esas alır.

## 2. Tek ürün RPC'si (soru 2)

> **Çürütücü hükmü: BLOK (M1 ve M2 ilk yazıldığı hâliyle uygulanamaz).** Bu bölümün ve §2.1'in aşağıdaki maddeleri **§2.2'deki düzeltmelerle geçersiz kılınır**: kiracı kapısı (`jwt_tenant_id()` fail-open; doğrusu `katalog_yetki_coz(p_tenant,'panel')`), "atla" davranışı (doğrulayıcı üretemez; `katalog_isle`'de olur), panel yazım yolu (mevcut kolon sınıfı p/y ile çelişir; `katalog.cagiran` etiketi gerekir), iyimser kilit ve denetim yazımı. §2.2'yi okumadan §2/§2.1'i uygulama.

Canlı gerçekler: `katalog_model` 24 kolon, sürüm kolonu YOK, `updated_at` var; tek politika SELECT (`jwt_tenant_id() and durum='yayinda'`); authenticated için INSERT/UPDATE politikası YOK, yazma yalnız RPC; `katalog_yetki_coz(p_kaynak)` 'panel'/'katalog_betigi'/'unopim_paketi' kabul eder, panelde `is_admin_user()` ister; hata kodu deseni 22004/22023; tetikler: `denetim_izi_katalog_model`, `katalog_model_silme_engeli_tg`, `katalog_model_updated_at_tg`, tazeleme kuyruğu tetikleri, `zz_katalog_model_dogrula_tg`. Canlı `kaynak`: unopim 1306, elle eklenmiş 0.

**Tasarım:**

- `katalog_urun_ekle(p_tenant, p_satir jsonb)` ve `katalog_urun_guncelle(p_tenant, p_id, p_alanlar jsonb, p_beklenen_guncelleme timestamptz)`. İkisi SECURITY DEFINER, `set search_path`, açık `revoke all ... from public, anon` + `grant execute ... to authenticated`; içeride `katalog_yetki_coz('panel')`.
- **Kiracı kapısı RPC'de:** `p_tenant` ile `jwt_tenant_id()` eşit değilse 42501. Panel kapısı kiracıya bakmadığı için (kapi.ts) asıl kapı burasıdır; her sorgu kiracı süzgeçli.
- **Ekleme:** `kaynak='panel'` RPC içinde sabit yazılır (istemciden gelen kaynak yok sayılır); var olan (tenant, sku) → `23505` ile reddedilir ("sku var").
- **Güncelleme:** eski satır `kaynak='unopim'` ise `ad_*`, `model_kodu`, `sku`, `teknik`, `ekstra`, görsel yazımı reddedilir (42501 ya da özel kod); `durum`, `teklif_modu`, `kdv_orani`, vitrin alanları kabul edilir (durum panelde; KTL298 §2).
- **Eşzamanlı düzenleme:** iyimser kilit; `p_beklenen_guncelleme` ile `updated_at` karşılaştırılır, uyuşmazsa 40001 ("başkası değiştirdi"). Sürüm kolonu eklenmez (ölçülmedi: `katalog_model_updated_at_tg` tetik gövdesi `updated_at`'i nasıl set ediyor; uygulama öncesi ölçülür).
- **Denetim:** `denetim_izi_katalog_model` tetiği zaten `admin_audit_log` yazıyor (gövde ölçülmedi); RPC `comment` ve `cagiran_kaynak='panel'` ekler. Ürün kartı "Geçmiş" sekmesi `admin_audit_log` okur (okuyucu §3.6).
- **Silme:** panelde yok; `katalog_model_silme_engeli_tg` kalır. STS-86 P1 FK'si (`venthub_order_items.katalog_model_id → katalog_model`) silmeyi zaten engeller; silme istenirse birlikte ölçülür.
- **Hata sözleşmesi:** `errcode` (22004 boş, 22023 geçersiz, 23505 SKU var, 40001 eski sürüm, 42501 yetki/kaynak) → sunucu eylemi sabit bir `{ok:false, kod}` nesnesine çevirir, mesaj sözlükten gelir (kural 7). STS-86 RPC hata sözleşmesi ÖLÇÜLMEDİ; uyum uygulama sırasında kontrol edilir.
- **Tazeleme:** katalog tetikleri kuyruğa zaten yazar; RPC ayrıca bir şey çağırmaz.

### 2.1 Kaynak kuralı: `katalog_satir_dogrula` (en riskli adım)

İmza: `katalog_satir_dogrula(p_tablo text, p_satir jsonb, p_eski jsonb default null)` (`20261208120000_katalog_yukle_m2.sql:333`). Çağıranlar: `zz_katalog_model_dogrula_tg` (UPDATE'te `p_eski = to_jsonb(old)`) ve `katalog_isle` döngüsü (eski satırı geçer). Canlıda gövdede `kaynak`/`unopim` geçmiyor.

**Kural:** karar **eski satırın** `kaynak` değerine göre verilir, gelen satırın değerine göre değil. UnoPIM paketi her yüklemede `kaynak='unopim'` ve `slug_tr/en` gönderdiği için gelen değere bakmak, çakışan SKU'da paketin panel satırını sahiplenmesine ve adresin değişmesine yol açar.

- `p_eski.kaynak='panel'` ve çağıran `unopim_paketi` ya da `katalog_betigi` ise: satır yazılmaz, rapora "elle eklenmiş, atlandı" girer (hata değil, atlama sayısı).
- `p_eski.kaynak='unopim'` ve çağıran `panel`: yalnız izinli alanlar (durum, teklif_modu, kdv_orani, vitrin) değişebilir.
- `p_eski` null (ekleme): kural uygulanmaz.

**Test tablosu** (hem reddeden hem geçiren satır zorunlu; yalnız reddeden test her şeyi reddeden gerçeklemeyi de geçirir):

| # | Eski kaynak | Çağıran | Gelen | Beklenen |
|---|---|---|---|---|
| 1 | (yok) | panel RPC | yeni SKU | Kabul, `kaynak='panel'` |
| 2 | herhangi | panel RPC | var olan SKU (ekleme) | Reddet 23505 |
| 3 | panel | paket | `kaynak='unopim'`, aynı SKU | Atla, "elle eklenmiş, atlandı" |
| 4 | panel | paket | yalnız `sira` | Atla |
| 5 | unopim | paket | aynı SKU | Kabul (bugünkü davranış) |
| 6 | (yok, INSERT) | paket | yeni SKU | Kabul |
| 7 | unopim | panel | ad değişir | Reddet |
| 8 | unopim | panel | teknik değişir | Reddet |
| 9 | unopim | panel | görsel ekler | Reddet |
| 10 | unopim | panel | durum değişir | Kabul |
| 11 | panel | panel | ad değişir | Kabul |
| 12 | herhangi | paket | silme isteği | Reddet |
| 13 | panel | paket | slug_tr/en farklı | Atla, slug değişmez (adres korunur) |

Kapı testleri iki katmanda: (a) PG17 gölge DB'de SQL testi (#1-13), (b) conformance testi: migration dosyasında `p_eski` okunduğunu ve gelen `kaynak`'ın karar dalında kullanılmadığını doğrulayan bekçi; sabotaj kolu: kuralı gelen değere çeviren mutant kırmızı vermeli.

### 2.2 Çürütme düzeltmeleri (bağlayıcı; canlı ölçümlü, 24 Aralık)

**Mevcut tek kapı (yanlış tanınmıştı):** `katalog_yukle(p_tenant_id, p_tablo, p_satirlar, p_kaynak, p_kuru_kosu)` → `katalog_yetki_coz` → `set_config('katalog.cagiran', p_kaynak, true)` → `katalog_isle(p_tenant_id, p_tablo, p_satirlar, p_sinif, p_yaz)` → `katalog_satir_dogrula` (hata listesi `text[]` döner) ve `katalog_tablo_kurali`. `zz_katalog_model_dogrula_tg` etiket (`katalog.cagiran`) yoksa 42501 verir ("tek yol katalog_yukle, karar 413"); `admin_audit_log_cagiran_kapisi` `cagiran_kaynak`'ı aynı ayara bağlar. `katalog_yukle` boş olmayan tek hatada 23514 "hiçbir satır yazılmadı" fırlatır. Canlıda doğrulandı: `katalog_tablo_kurali('katalog_model')` → `p` (paket) = aile_id, sku, model_kodu, ad_*, kisa_aciklama_*, slug_*, teknik, ekstra, kontrol, hiz/isi alanları, kaynak, durum, sira; `y` (panel) = **yalnız** teklif_modu, kdv_orani, durum; anahtar = sku.

**E1 (atla davranışı):** `katalog_satir_dogrula` "atla" üretemez ve çağıranı parametre almaz; "paket + eski panel satırı" kuralını oraya koymak bir panel SKU'su yüzünden tüm paketi 23514 ile durdurur. Düzeltme: M1 **`katalog_isle`'de** yapılır: satır sınıflamasında, eski satırın `kaynak='panel'` ve `current_setting('katalog.cagiran')` ∈ {`unopim_paketi`, `katalog_betigi`} ise satır **atlanır** (yazılmaz, doğrulanmaz, diğer satırları bloklamaz) ve rapor özetine `atlandi` sayacı + SKU listesi eklenir ("elle eklenmiş, atlandı"). Doğrulayıcıda yalnız reddetme kuralları kalır. Rapor sözleşmesi (`ozet`) değişir: Edge/uç tüketicileri ve `katalog-m2-canli.mjs` etkilenir, M1 PR'ı bunları tarar.

**E2 (panel yazım yolu; OPS kararı gerekir):** bugünkü `y` listesiyle panel ne ekleyebilir ne ad değiştirebilir (test #1, #11 reddedilir). İki yol:
- **(a) Önerilen:** tek kapı korunur (karar 413). `katalog_tablo_kurali` **satır-bağımlı** olur: eski satır `kaynak='panel'` ise panel bütün `p` kolonlarını yazabilir; `kaynak='unopim'` ise yalnız `y` (durum, teklif_modu, kdv_orani + yeni vitrin alanları). Ekleme: panel `kaynak='panel'` sabit yazar (RPC, gelen değer yok sayılır). Panel RPC'leri bu kapının üstünde ince sarmalayıcıdır (`katalog_yukle(...,'panel')` çağırır).
- (b) Yeni RPC doğrudan INSERT/UPDATE yapar: `set_config('katalog.cagiran','panel',true)` yazmak ZORUNDA (yoksa 42501) ve karar 413 ayrıca gevşetilir. Önerilmez.

**E3 (kiracı kapısı):** `jwt_tenant_id()` claim yokken/bozukken varsayılan kiracıya düşer (fail-open); `katalog_yetki_coz` bunu açıkça yasaklar. RPC'ler `perform public.katalog_yetki_coz(p_tenant, 'panel')` çağırır; §2'deki "`p_tenant = jwt_tenant_id()`" cümlesi **kaldırıldı**. Karar 7 (§7) düşer: kapı mevcut.

**O3 (iyimser kilit):** `katalog_model_updated_at_tg` = `set_updated_at()`, `NEW.updated_at := now()` (işlem başlangıcı; geç commit eden daha küçük damga yazabilir). Kural: karşılaştırma ve yazma **tek ifadede** (`update ... where id = $1 and updated_at = $2::timestamptz returning ...`, etkilenen satır 0 ise çakışma); damga istemciye/istemciden **ham metin** (mikrosaniye; JS `Date` keser, sürekli çakışma verir); hata kodu 40001 yerine özel SQLSTATE (`VH409`; 40001 ara katmanlarda otomatik yeniden deneme sinyalidir). Sürüm kolonu "ölçülmedi" gerekçesiyle reddedilmişti; gerekçe artık geçersiz, ama tek ifadeli damga karşılaştırması yeterli görülürse kolon eklenmez (uygulayıcı kararı, kanıtla). Katalog tetiği kiracı başına advisory kilitle yazımları serileştirir: RPC ek kilit sırası yaratmamalı (gölgede kilitlenme denemesi).

**O4 (RPC güvenliği):** `set search_path = ''` (canlı fonksiyonların deseni, nitelikli adlar); ACL `postgres, authenticated, service_role` (anon ve PUBLIC yok; `has_function_privilege('anon', ...)` false olduğunu doğrulayan conformance bekçisi eklenir). `p_alanlar jsonb` için **beyaz liste**: bilinmeyen anahtar (özellikle `kaynak`, `tenant_id`, `id`) 22023 ile reddedilir, sessizce yok sayılmaz.

**O2 (denetim):** `admin_audit_log` INSERT/SELECT politikaları authenticated + `is_admin_user()` + `tenant_id = jwt_tenant_id()` + `actor = auth.uid()` ile açık; grant geniş (anon ve authenticated'a UPDATE/DELETE grant'i var, RLS kapatıyor). Toplu işlem günlüğü **yalnız SECURITY DEFINER RPC içinden** yazılır (authenticated doğrudan INSERT ile sahte denetim satırı yazabilir). `denetim_izi_yaz` tetiği `comment`'i kendisi sabit metinle yazar: RPC `comment`'i değiştiremez; panel kaynaklı satır `x-degisiklik-yontemi: panel` başlığıyla ayrılır (kapalı liste: panel, liste, csv, yeniden_hesap, maliyet_yenileme, sistem), bu sözleşme plana girdi. Geçmiş sekmesi için SELECT politikası zaten var: **`admin_audit_gecmis` RPC'si gereksiz**, M6 yalnız doğrudan SELECT + süzgeç (tablo, pk, tarih) olarak kalır. AYRI KAYIT (ALTYAPI, düşük öncelik): `admin_audit_log` anon/authenticated UPDATE-DELETE grant'lerinin daraltılması.

**O1 (`kullanici_tercih`):** politika `kullanici_tercih_sahibi` (tenant = `erp_kiracim()`, kullanıcı = `auth.uid()`); tablo grant'i SELECT/DELETE, INSERT/UPDATE kolon grant'li (UPDATE yalnız `deger`) → upsert çalışır, `updated_at` bayat kalabilir (tetik varlığı ölçülmedi). Kısıt: anahtar ≤ 80 karakter, `deger` ≤ 16.384 bayt. Yeni migration gerekmez; `updated_at` için küçük tetik ihtiyacı uygulama sırasında ölçülür.

**O5 (ad çakışması):** `vitrin_ayari` zaten var (site geneli ayar); gizleme/öne çıkarma tablosu `katalog_vitrin_ayar` adı ona çok yakın. Ad **`katalog_model_vitrin`** (model/aile başına satır) olur; plan taramasına "vitrin" ve "marka" eklendi (`vitrin_ayari`, `katalog_marka` bulundu).

**O6 (depolama):** `product-images` üzerinde authenticated yazma politikaları VAR (admin/moderator ve admin/super_admin iki küme; kiracı klasör kuralı). Yeni `panel-gorseller` için: yazım anahtarı kararı (oturumlu ise `storage.objects` INSERT politikası + kiracı klasör kuralı; service_role ise politikasız), **sunucuda magic-byte denetimi** (`allowed_mime_types` yalnız bildirilen Content-Type'a bakar; public bucket'ta SVG/HTML = stored XSS), ve Next sunucu eylemi gövde sınırı: `serverActions.bodySizeLimit` tanımlı değil (varsayılan 1 MB) → 5 MB görsel sunucu eylemiyle geçmez; ya sınır yükseltilir ya imzalı yükleme adresi kullanılır (karar, §7 madde 5'e eklendi).

**O7 (sıra):** STS-86 P1 `katalog_model`'e yalnız `(tenant_id, id)` bileşik FK ekler (`katalog_model`'in `UNIQUE (tenant_id,id)` kısıtını kullanır); `katalog_satir_dogrula`, `katalog_yetki_coz`, `katalog_tablo_kurali` ve katalog politikalarına dokunmaz → fonksiyon düzeyinde çakışma yok. "Damga P1'den sonra" kuralı gereksiz sıkı: asıl kural **M1 PR'ında P1 merge'ine bağımlılığın açıkça yazılması** ve Recep'in iki ayrı migration onayı. Ardışık damga bekçisi ve ledger/ölü migration cetveli ölçülmedi.

**Test tablosu düzeltmesi (§2.1 tablosunu geçersiz kılar):**
- Yanlış/anlamsız satırlar çıkar: #2 (ekleme SKU çakışması `UNIQUE (tenant_id, sku)` / `katalog_model_sku_uq` ile zaten 23505; kural değil kısıt testi), #7-#8 (bugün `y` listesinde ad/teknik yok, zaten reddediliyor: M1'in getirdiği davranış değil, sahte yeşil riski; yalnız E2(a) sonrası "eski unopim satırında ad reddi" olarak, kuralın satır-bağımlı olduğunu kanıtlayan çifti ile kalır), #9 (görsel `katalog_model_gorsel` tablosudur, `katalog_satir_dogrula('katalog_model')` çağrılmaz; o tablo için kural ayrıca yazılır), #12 (`katalog_silme_engeli` zaten her silmeyi reddeder; kuralı sınamaz).
- Eklenecek: **karışık parti** (panel + unopim satırı bir arada: panel satırı atlanır, unopim satırı yazılır, parti bloklanmaz); **kuru koşu** (`p_kuru_kosu=true`) raporunda atlama sayılır; `p_eski` null ama satır var (upsert yolu); eski `kaynak` NULL (varsayılanı ölçülmedi); paketin `kaynak='panel'` göndermesi (`kaynak` `p` listesinde); `katalog_betigi` ve `unopim_paketi` aynı davranır; **taslak/arşiv** durumunda panel satırı: adres dondurma yalnız eski YAYINDA ise tutar, #13 "slug değişmez" taslakta bugün de değişebilir (testte durum belirtilir); atlanan satırın adresi ve diğer alanları değişmez (önce/sonra karşılaştırması).
- Her yeni kural için **reddeden ve geçiren çift** + sabotaj kolu; semantik kanıt gölge DB testidir (conformance yalnız metin eşlemesi verir).

**Zamanlı iş notu (çürütücü):** plan "kurulmaz" sözüne uyuyor. Canlıda pg_cron + pg_net kurulu, 5 iş var (`tcmb-rates-sync-daily`, `arama-kuyrugu-bosalt`, `rate-limits-temizle`, `katalog-tazeleme-bosalt`, `satis-talep-imha`). OPS'a soru: "var olan işin gövdesine önizleme temizliği eklemek" yeni iş sayılır mı? (Öneri: sayılır; Recep'e sorulur.) `panel_onizleme` için kullanıcı başına satır sınırı eklenir (tembel temizlik yalnız kendi kayıtlarını siler). `yayin_zamani` kolonu yürütücüsüz bir alan yaratır: arayüzde "zamanlı yayın" vaat sayılır; kolon M4'te kalır ama arayüzde "yalnız kaydedilir" yazar (D-4).

## 3. Yeni alanlar (soru 3)

### 3.1 Gizleme ve öne çıkarma
`katalog_model.durum` (taslak/yayinda/arsiv) yayın akışıdır (paket yalnız `yayinda` yapar, panel durum değiştirir). Gizleme ayrı bir kavramsa paket ile çakışmamalı. **Öneri:** `katalog_vitrin_ayar(tenant_id, model_id/aile_id, gizli bool, one_cikar bool, sira int)`; paket bu tabloya yazamaz, panel yazar; vitrin okuma ikisini birleştirir. Risk: iki kaynak (durum ve gizli) tutarsız olabilir; kural: vitrinde görünür = `durum='yayinda' and not gizli`. **Karar OPS D-2'de bekliyor**; plan öneriyi taşır. Öne çıkan seri en çok 10: kısmi unique/check ile sayaç, RPC'de kontrol.

### 3.2 Belgeler (föy, CE, sertifika, kılavuz)
Tablo yok, yükleyici yok. `katalog_model_belge(tenant_id, model_id, tur, dosya_yolu, boyut, mime, sira, created_at)`; yükleme sunucu eylemi: tür/boyut/MIME listesi, ayrı özel bucket (public değil, imzalı adres) ya da `product-images`'tan ayrı herkese açık `belgeler`; karar: föy ve CE vitrinde indirilebilir, yani herkese açık; ama bucket sınırları (§3.5) ile.

### 3.3 Ürün ilişkileri, ürün ağacı, tedarik, marka talebi
Hepsi yeni tablo, hepsi `tenant_id` + RLS + kolon grant'li, yazma yalnız RPC: `katalog_model_iliski(model_id, hedef_id, tur)`, `katalog_urun_agaci(ust_id, bilesen_id, miktar)`, `katalog_tedarik(model_id, cari_id, alis_fiyat, para, termin, koli, birincil)` (cari şartnamesi bu planda okunmadı: cari kimliği ilişkisi doğrulanmadan yazılmaz), `marka_talebi`. Ürün kartının "ilk dilim"inde yalnız okuma ve "henüz açık değil" çizilir (D-4); bu tablolar en son.

### 3.4 Ürün kolonları
Satış kuralları, ürün tipi, lojistik, satış alanları: `katalog_model`'e çok kolon eklemek yerine, **kural**: sorgulanan/süzülen alan kolon (ürün tipi, birim, teslim süresi, min adet, satışa kapalı), sorgulanmayan teknik değer `teknik jsonb` (ağırlık, ölçü, koli içi; KTL298 ile ürün şartnamesi çelişiyor, karar bu: jsonb, süzgeç gerekirse kolona taşınır). Barkod: `katalog_model_stok` 0 satır, kısmi unique indeks (tenant, barkod).

### 3.5 Ortak görsel kütüphanesi
- **Yer:** yeni `gorsel_kutuphane(tenant_id, dosya_yolu, tur, boyut, genislik, yukseklik, alt_tr, alt_en, etiketler, kullanim_sayisi)` + yeni bucket `panel-gorseller`; `katalog_model_gorsel` (2.103 satır, yol/foto_turu/sira/alt) AYRI kalır, kütüphaneye bağ kolonu eklenir (birleştirme paketi ezmez kuralını bozmaz).
- **Sınırlar (bugün YOK):** mevcut iki bucket'ta boyut ve MIME sınırı yok. Yeni bucket: `file_size_limit` (öneri 5 MB), `allowed_mime_types` = jpeg, png, webp, avif. Sınır değerleri ürün ihtiyacına göre OPS onayıyla kesinleşir; mevcut iki bucket'a geriye dönük sınır eklemek AYRI karar (yükleme betikleri etkilenir).
- **SVG:** kapalı başlar. Kabul edilirse yalnız sunucuda temizlenip (script, `on*`, `foreignObject`, dış `href` atılır) `Content-Type` sabit ve `Content-Disposition`/CSP ile servis edilir; temizleyici testi şart. SVG temizleme paketi seçimi ÖLÇÜLMEDİ.
- **Yazma yolu:** istemciden doğrudan depolamaya yazım yok; sunucu eylemi (oturum+rol+kiracı), dosya adı sunucuda üretilir, kullanıcı adı yol parçası olmaz.

### 3.6 Panel günlüğü ve toplu işlem günlüğü
Yeni tablo YOK (karar 4). `admin_audit_log`'a: `table_name` (ör. `katalog_model`, `icerik_yazi`), `action` (insert/update/toplu-alan), `before/after`, `comment`, `cagiran_kaynak='panel'`. Toplu işlem: tek satır, `after` içinde `{liste, alan, deger, adet, kimlikler}` (çok büyükse kimlik sayısı + ilk N). Ölçülecek: bu kullanım sözleşmesinin mevcut tetik ve RLS ile uyumu; okuyucu için `admin_audit_log` SELECT politikası (okuma yetkisi: yalnız panel rolleri) ölçülmedi. Geçmiş sekmesi için RPC: `admin_audit_gecmis(tablo, pk, limit)`.

### 3.7 Kullanıcı liste tercihleri
Karar 2: ilk dilim tarayıcı. Cihazlar arası taşıma gerekirse hazır tablo: `kullanici_tercih(tenant_id, kullanici_id, anahtar, deger jsonb)` zaten var (0 satır; RLS politikaları ölçülmedi). Yeni migration gerekmez; yalnız politika doğrulaması.

### 3.8 Yazı alanları (Yazı şartnamesi E)
`icerik_yazi` kolonları: `kapak_gorsel_id` (→ kütüphane), `konu text`, `yayin_zamani timestamptz` (mevcut `yayin_tarihi date` kalır; zaman verilmişse işlem onu kullanır), `govde jsonb` zaten var: blok şeması (tür, TR, EN, görsel) uygulama katmanında doğrulanır. EN eksik bilgisi türetilir (kolon yok).

## 4. Kaydet/Vazgeç ve tazeleme (soru 4)

- **Taslak:** canlı satırı değiştirmeden tutmak için bugün altyapı yok (taslak = `durum='taslak'` satırı). Ürün kartı Kaydet/Vazgeç çubuğu (prototip, UR-3): **düzenleme istemcide durum olarak tutulur**, "Kaydet" tek RPC çağrısıdır, "Vazgeç" istemci durumunu atar; sunucuda ara taslak tablosu YOK. Gerekçe: anlık yazma kapalı olduğu için ara kayda ihtiyaç yok; kaybolma riski (sekme kapanması) kabul edilir, `beforeunload` uyarısı eklenir.
- **Önizleme geçici kaydı (Yazı, Sayfa):** `panel_onizleme(tenant_id, kullanici_id, anahtar, icerik jsonb, bitis timestamptz default now()+interval '1 hour')`; okuma yalnız sahibine (RLS), sayfa `?onizleme=<anahtar>` ile oturumlu panel kullanıcısına gösterir, vitrin önbelleğine girmez (`no-store`). **Süre dolumu:** okuma sırasında `bitis` süzülür (yanlış göstermez); birikim temizliği zamanlı iş ister: **yeni zamanlı iş, Recep onayı gerekir; kurulmaz.** Onaysız alternatif: her yazma işleminde aynı kullanıcının süresi dolmuş kayıtlarını silmek (tembel temizlik; iş kurmaz).
- **Zamanlı yayın:** `yayin_zamani` geldiğinde durumu yayına çeviren iş = yeni zamanlı iş, Recep onayı gerekir; kurulmaz. Onaysız alternatif: vitrin okuması `durum='yayinda' and (yayin_zamani is null or yayin_zamani <= now())` ile **okuma anında** süzer; ama statik/ISR vitrinde zaman geçince sayfa kendiliğinden yenilenmez, tazelemeyi bir tetik gerektirir. Bu yüzden zamanlı yayın, Recep onaylayana dek "yalnız kaydedilir, vitrinde zamanında görünmesi garantilenmez" olarak çizilir.
- **Tazeleme:** `katalog_model` tetikleri (`katalog_tazeleme_kuyrugu_ekle_tg`, `_guncelle_tg`) kuyruğa yazar; `apps/site/lib/tazeleme/` (isle, esleme, etiket, kiraci) tüketir. İçerikleri bu planda okunmadı; uygulamada `rendering-cache-standard.md` kuralı (statik vitrinde görünen her tablonun DB tetiği + webhook dalı) uyarınca yeni görünen tablolar için (`katalog_vitrin_ayar`, `katalog_model_belge`, `icerik_yazi` yeni kolonlar, kütüphane görselleri) tetik ve `esleme.ts` dalı eklenir; etiket anahtarında `lang` ve `tenantId` (kural 12).

## 5. Migration sırası (soru 5)

Damga hepsinde 20261224210000'dan SONRA (STS-86 P1, dal `claude/satis-sts86p1`, `venthub_order_items.katalog_model_id` FK'si `katalog_model`'e bağlar; P1 Recep kapısından önce geçer). Her biri kendi PR'ı, kendi geri alma betiği (`scripts/db/geri-alma/`), PG17 gölgede ileri/geri/ileri kanıtı; squawk `NOT VALID` kalıbı; **migration'lı PR'ı yalnız Recep onayıyla birleştirir (kural 13)**; şema değişince tip PR'ı (`supabase:gen`) ve şema tabanı aynı gün.

| Sıra | İçerik | Risk | Geri alma |
|---|---|---|---|
| M0b | **Okuma yetkisi** (admin SELECT politikaları, sunucu kipi liste RPC'si, stok/fiyat toplama; §8.1): panel D1a'nın önkoşulu, M1'den önce | orta (yeni politika, security-reviewer) | `drop policy`/`drop function` |
| M0 | Ön ölçüm (migration değil): `katalog_model_updated_at_tg` gövdesi, `admin_audit_log` politikaları, `kullanici_tercih` politikaları, `denetim_izi_katalog_model` gövdesi | — | — |
| M1 | `katalog_satir_dogrula` kaynak kuralı (§2.1) + 13 satırlık gölge testi | **en yüksek** (paket yüklemesi) | eski gövdeye `create or replace` |
| M2 | `katalog_urun_ekle` / `katalog_urun_guncelle` RPC'leri + açık revoke/grant | orta | `drop function` |
| M3 | `katalog_model_vitrin` (D-2 kararından sonra) + barkod kısmi unique indeks | düşük | `drop table`/indeks |
| M4 | `icerik_yazi` yeni kolonlar + `panel_onizleme` | düşük | `drop column`/`drop table` |
| M5 | `gorsel_kutuphane` + bucket `panel-gorseller` + `katalog_model_belge` | orta (depolama) | `drop table`; bucket elle |
| M6 | Geçmiş okuma: doğrudan SELECT + süzgeç; RPC ve yeni politika gerekmez (§2.2 O2) | düşük | — |
| M7 | İlişki, ürün ağacı, tedarik, marka talebi tabloları | düşük (kullanımsız) | `drop table` |

M1 ve M2 arasında bağımlılık var (RPC kuralı kullanır); M3-M6 birbirinden bağımsızdır, ürün kartı dilimleriyle eşleşir (D-1: üç dilim). Her migration şeması değiştiği için aynı kapıdan geçer.

## 6. ÖLÇÜLMEDİ listesi

Kanban/sage/Linear taraması; CLAUDE.md kural 12-13 metni (özetten alındı); squawk INV-MIGRATION-3 kuralları; `lib/tazeleme` içi; STS-86 RPC hata sözleşmesi; trigger gövdeleri (`katalog_model_updated_at_tg`, `denetim_izi_katalog_model`); `admin_audit_log`/`kullanici_tercih` RLS politikaları; `product_costs` (eski site) karşılığı; cari şartnamesi (tedarik); SVG temizleme paketi; `erp_yetki_alan_k` canlıda varlığı; Edge anahtar ailesi.

## 7. Açık kararlar (OPS)

1. Gizleme: `durum` mu, ayrı `katalog_model_vitrin` mı (öneri: ayrı tablo).
2. Görsel kütüphanesi `katalog_model_gorsel` ile birleşsin mi (öneri: ayrı, bağ kolonu).
3. Belge yükleyicisi bu planın M5'inde mi, ayrı kartta mı.
4. Ağırlık/ölçü: `teknik jsonb` (öneri).
5. Yeni bucket boyut/MIME sınırları; mevcut iki bucket'a sınır eklensin mi.
6. Zamanlı yayın ve önizleme temizliği için zamanlı iş: **Recep onayı** gerekir.
7. ~~Kiracı kapısı~~ düştü: yazma yolunda `katalog_yetki_coz(p_tenant,'panel')` kapısı mevcut (§2.2 E3).
8. **Panel yazım yolu (§2.2 E2):** (a) `katalog_tablo_kurali` satır-bağımlı + `katalog_yukle` sarmalayıcı (öneri) mi, (b) doğrudan RPC ve karar 413'ün gevşetilmesi mi.
9. Var olan zamanlı işin gövdesine önizleme temizliği eklemek yeni iş sayılır mı (Recep).
10. Görsel yükleme yolu: `bodySizeLimit` yükseltme mi, imzalı yükleme adresi mi (§2.2 O6).

## 8. Birleşik eksik veri tablosu eşlemesi (TSR-256; `panel-birlesik-eksik-veri-2026-12-24.md`)

Tasarım'ın birleşik tablosu (O-, I-, K-, U-, F-, T-, S-, E- satırları) bu planın kapsamını aşıyor: ürün ve yazı dışında fiyat, tema, menü, sayfa, site yönetimi ve katalog sözlüğü de var. Plan çekirdeği ortak altyapı + ürün + yazı olarak kalır; diğer satırlar aşağıda **hangi migration dilimine gireceği** ile eşlenir. Canlı ölçüm (24 Aralık) tablonun "ölçülmedi/kısmen" satırlarını şöyle kesinleştirir:

| Canlı bulgu | Tablodaki iddia | Sonuç |
|---|---|---|
| `tenant_roles` (`kod, ad, sistem, moduller[], eylemler[]`) ve `role_permissions` (`rol_id, alan, g, e, d, s`) tabloları VAR, ikisi de 0 satır | `roller.ts` yorumu "yok" diyor; O-7 "kısmen" | Yetki tabloları var ama boş; panel kapısı hâlâ `PANEL_ROLLERI` sabit listesine bakıyor. M-yetki: tabloları doldurmak ve kapıyı bağlamak ayrı iş (modül×eylem izni); ürün RPC'si bunu beklemez, `is_admin_user()` ile açılır |
| `vitrin_ayari` VAR, 0 satır; kolonlar `garanti_yil, stok_gosterimi, sirket jsonb, yasal_deger jsonb, satis_kipi, sosyal jsonb` | K-9 "ana sayfa bölüm sırası, gizli bölümler, duyuru" **kısmen** | Bölüm sırası/gizli bölüm/duyuru için kolon YOK; tablo künye ve satış kipi taşıyor. K-9 "yok" sayılır; E-2 (künye) kısmen karşılanır |
| `katalog_model_fiyat` (net, kdv_orani, brut, para_birimi, liste_id, gecerli_bas/bit, turetilmis) VAR, 0 satır; `katalog_fiyat_listesi` (kod, segment, para_birimi) VAR | F-1 "kısmen" | Tutar/para/KDV/geçerlilik karşılanır; **kampanya, kur, müşteri grubu, yuvarlama, fiyat geçmişi tabloları yok** (kur/kampanya/tema/seo/yönlendirme/sepet-izi adlarıyla canlı tablo taraması boş) |
| `katalog_model_stok` (`stok_adedi, dusuk_stok_esigi, depo_yeri, barkod`) VAR, 0 satır | U-5/U-6 | Barkod, kritik eşik, depo yeri karşılanır; birim, teslim süresi, maliyet yok |
| `katalog_model_kademe` 1.345 satır | U-14 | Kademe var; en az adet, katlar, iskonto sınırı, garanti, çarpan, seri takibi yok |
| `katalog_ozellik` (`anahtar, etiket_tr/en, grup, birim, sira, bicim`), `katalog_ozellik_deger`, `katalog_ozellik_grup` VAR | K-1 "kısmen" | Sözlük şeması var; birim EN, örnek, seçenekler, süzgeç/pasif bayrağı yok; yönetim RPC'si yok |
| `katalog_marka` VAR (logo_yol, ad, durum, sira...) | K-10 | Karşılanır |
| `coupons` (code, discount_type/value, minimum_order_amount, usage_limit, used_count, valid_from/until, `tenant_id`) VAR; `venthub_returns` (`refund_amount, status, admin_notes, requested_at...`) VAR (kalem/taşıyıcı/takip yok) | S-2, S-3 | Kupon ve iade temeli var; iade kalem ve takip alanları yok |
| `site_settings` `(key, value jsonb)` VAR | E-2 | Künye/e-belge/kargo/ödeme için serbest jsonb deposu var; şemalı değil |

**Dilimlere eşleme (migration planına eklenen satırlar):**

| Dilim | Kapsam | Satırlar |
|---|---|---|
| M1-M2 | Kaynak kuralı + tek ürün RPC'si (bu planın çekirdeği) | U-11, U-3 |
| M3 | Vitrin ayarı (gizli/öne çıkan) + barkod indeksi | U-1, K-7, K-8, U-20, F-7 |
| M4 | Yazı kolonları + önizleme | I-1, I-2, I-5, O-3 |
| M5 | Görsel kütüphanesi + belge | O-4, O-5, O-6, U-16, T-2 |
| M6 | Denetim okuyucu | O-1, U-8, U-17, F-6 (okuma) |
| M7 | İlişki, ağaç, tedarik, marka talebi | K-5, K-6, U-12, U-13, U-18 |
| **M8 (yeni)** | Sayfa, menü, SEO/yönlendirme: `sayfa`, `sayfa_bolum`, `site_menu`, `seo_kayit`, `yonlendirme` (hepsi `tenant_id`, RLS, yazma RPC; ayrılmış adres listesi rota dosyasından üretilir) | I-6…I-11, E-3 |
| **M9 (yeni)** | Fiyat yönetimi: kur + kur geçmişi, kampanya, müşteri grubu, genel KDV/yuvarlama ayarı, toplu fiyat yazma RPC'si (geri alınabilir, `admin_audit_log`'a tek satır + geri alma için önceki değerler) | F-1…F-8, U-7 |
| **M10 (yeni)** | Mağaza teması (kiracı kaydı), mağaza ayarı şeması (`site_settings`'ten ayrı mı kalacak: karar) | T-1, E-2, E-4 |
| **M11 (yeni)** | Site yönetimi: iade kalem/takip, kupon yönetimi RPC'si, site hesabı yönetimi, sepet izi + hatırlatma rızası + hatırlatma ayarı (varsayılan KAPALI; gönderim açılmadan önce Mevzuat okur) | S-1…S-9 |
| **M12 (yeni)** | Alan sözlüğü yönetimi + alan talebi + modül planı verisi + yetki tablolarının doldurulması ve kapıya bağlanması | K-1…K-4, E-1, E-5, O-7 |
| D3 (Recep onayı) | Zamanlı iş (yayın, sepet hatırlatma, kur çekimi TCMB, önizleme temizliği), e-posta gönderimi, föy PDF metin çıkarma | O-2, F-3, S-8, U-19 |

**Sıra ilkesi:** her şartname dilimi (D1 okuma, D2 yazma, D3 yan işler) kendi migration'ını alır; **D1 okuma dilimi hiçbir yeni tabloya bağımlı olmamalı** (canlıda olan tablolardan okur; yok olan alan "henüz açık değil" çizilir, D-4 kararı), böylece okuma ekranları migration'ları beklemez. M8-M12 birbirinden bağımsızdır; kodlama sırasına (Yazı, Sayfa, Görsel, Teknik, Fiyatlar, TemaSec, Site, KatalogIcerik, YonetimSozluk, Menü, UrunIliski) göre M4/M5 → M8 → M9 → M10/M11 → M12 → M7 olarak çekilir; **M1-M2 (ürün RPC'si) Ürünler/Ürün dilimleri için önce gerekir**. Bu sıra OPS onayına sunulur.

### 8.1 Çürütme düzeltmeleri (bağlayıcı; yukarıdaki §8 tablolarını geçersiz kılar)

Hüküm: KOŞULLU. Canlıda yeniden ölçüldü (24 Aralık).

**Canlı bulgu düzeltmeleri:**
- `tenant_roles` **8 satır** (0 değil); `role_permissions` 0 satır. Okuma politikaları `tenant_id = erp_kiracim()` ve `erp_eylem_k('kullanici')` ister.
- **Kur VAR:** `currency_rates` 186 satır (`base_ccy, quote_ccy, rate, spread_pct, source, effective_date, fetched_at, tenant_id`) ve pg_cron işi `tcmb-rates-sync-daily` canlıda çalışıyor; `price_lists` 3 satır; `product_prices` 1.044 satır (`discount_percentage`, `valid_from/until`: eski sitede kampanya karşılığı). Sonuç: **F-3 "yok" yanlış**; kur tablosu için yeni migration gerekmez, "TCMB çekimi = yeni zamanlı iş" maddesi düşer (iş kurulu). M9 küçülür: kampanya (`katalog_*` tarafında), müşteri grubu, genel KDV/yuvarlama, toplu fiyat RPC'si, kur okuma.
- **`tenant_modules` VAR** (tenant_id, modul; 9 satır): E-5 "modül planı verisi yok" yanlış; M12'den çıkar, okuma olarak D1a.
- `shopping_carts` (2 satır, yalnız `user_id`) ve `cart_items` sepet izi için **yeniden kullanılamaz** (misafir/e-posta yok): M11 yeni tablo açar. `satis_talep` talep kalıbı (+imha günlükleri) alan talebi ve marka talebi için emsal olarak kullanılır. `product_costs` 442 satır.
- `katalog_ozellik.durum` kolonu var; "pasif bayrağı yok" yanlış (okuma politikası yalnız `durum='yayinda'`, bkz. M0b).

**Dilime girmeyen satırlar, atama:** O-10 ve U-6/U-21 → **M0b**; U-9, U-10 (içe aktarma, şablon) → **M2b** (M2'den sonra; toplu yazıcı `katalog_yukle` üzerinden, papaparse istemcide); U-5 (birim, teslim süresi, maliyet), U-14 (satış kuralları), U-15 (ürün tipi, lojistik) → **M3b** (§3.4 kural: sorgulanan alan kolon, diğeri `teknik jsonb`); K-9 (ana sayfa bölüm sırası, duyuru) + E-2 → **M10** tek dilimde (`vitrin_ayari` kolonları veya `site_settings` şeması: karar, uygulayıcı önerir); E-4 (bayi koşulları) → M10; E-6 (hesap iade-servis) → M11; O-8 (kiracı kimliği) her yeni tabloda ZORUNLU kural (dilim değil); O-9 tarayıcıda (kabul); I-3/I-4 migration gerektirmez.
**Çift/yanlış yerler:** F-7 yalnız M3 (M9'dan çıkar); S-1 ve S-9 M11'den çıkar (sipariş yazımı SATIŞ/ALTYAPI siparişi planında; M11 yalnız iade kalem/takip, kupon, hesap, sepet izi); U-7 (fiyat aralığı) D1 olduğu için M9'a bağlanmaz, M0b okuma yetkisine bağlanır.
**Bağımlılıklar ("M8-M12 bağımsız" cümlesi yanlıştı):** M8 (I-10 menüde mi) M4/M8 içeriğine bağlı; T-2 logo M5'e bağlı (M10→M5); M11 hatırlatma gönderimi Mevzuat okumasına bağlı (D3); M12 (yetki dolumu ve kapıya bağlama) hepsinin üstündedir. **Geçici ödün (açık yazıldı):** M12 gelene dek bütün yazan ekranlar yalnız `admin`/`super_admin` (`is_admin_user()`); bayi/içerik rolü ayrımı yoktur.

**D1 ilkesi düzeltmesi:** "D1 yeni tabloya bağımlı olmamalı" bugün sağlanamaz, iki nedenle: (1) **Mevcut tablolar panelden okunamıyor:** `katalog_model_fiyat`, `katalog_fiyat_listesi`, `katalog_model_stok` RLS açık, **0 politika**, anon/authenticated tablo grant'i yok (canlı: `pg_policies` sayısı 0) → yalnız service_role görür; `katalog_model`, `katalog_marka`, `katalog_ozellik`, `vitrin_ayari` okuma politikaları yalnız `durum='yayinda'` → panel taslak ve arşiv satırlarını göremez. (2) Sunucu kipi liste (O-10), toplam stok/fiyat aralığı (U-6, U-7) SQL işlevi ister (`admin_search_products` karşılığı `katalog_*` üzerinde yok).
- **D1 ikiye bölünür:** **D1a** = canlı tabloyla çalışan okuma (M0b'ye bağlı), **D1b** = yeni tabloya bağlı okuma (kendi M'sinden sonra; o zamana dek "henüz açık değil" çizilir). "D1 bitti" ifadesi bu ayrımla yazılır; boş durum ekranı hazır ekran sayılmaz.
- **M0b okuma yetkisi dilimi (YENİ, M1'den önce):** (i) admin SELECT politikaları: `katalog_model`, `katalog_model_fiyat`, `katalog_fiyat_listesi`, `katalog_model_stok`, `katalog_marka`, `katalog_ozellik*`, `vitrin_ayari`, hepsi `tenant_id` eşitliği + `is_admin_user()` (taslak/arşiv dahil); (ii) sunucu kipi liste RPC'si (arama, süzgeç, sıralama, sayfa 50, toplam sayı; silinmiş/arşiv süzgeci açık parametre; kolon düzeyi: alış fiyatı yalnız yetkiliye); (iii) stok toplamı ve fiyat aralığı sorguları. Yeni politika yazmak migration'dır (kural 13) ve **security-reviewer kapsamındadır**; ayrı PR, ayrı Recep onayı. **Alternatif** (OPS kararı): service_role ile sunucudan okuma (`lib/satis-talep/okuma.ts` emsali; içeriği okunmadı): RLS devre dışı kalır, kiracı süzgeci ve yetki kapısı kodda zorlanır, bekçi testi şart; önerim M0b (politika) çünkü kural 12 kiracı kapısını veritabanında tutar.

**Yeni ölçülmedi:** `tenant_roles` 8 satırın içeriği; `erp_eylem_k` ve `erp_yetki_alan_k` gövdeleri; `lib/satis-talep/okuma.ts` okuma yöntemi; `katalog_ozellik_deger/grup` politikaları.

**Eski ölçülmedi (korunur):** `tenant_roles`/`role_permissions` RLS ve içerik biçimi; `vitrin_ayari` RLS; kur/kampanya için eski sitedeki karşılıklar (`product_prices`); `cart_items`/`shopping_carts` tablolarının sepet izi için yeniden kullanılıp kullanılamayacağı (var, ölçülmedi); `satis_talep` kalıbının talep tabloları (alan talebi, marka talebi) için emsal olup olmadığı.
