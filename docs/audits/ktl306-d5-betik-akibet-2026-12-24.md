# KTL-306 · D5 · Ürün verisi yazıcılarının akıbet tablosu (24 Aralık 2026)

> **Kayıt:** Kanban KTL-306 (D5) · **Cetvel:** `docs/plans/ktl306-urun-verisi-tek-adim-guncelleme-plani-2026-12-24.md` §8 (D5) ve §10b (B9) · **Yöntem:** salt okuma. Betik kaynakları, import zinciri ve git geçmişi (84 commit) okundu; canlı veritabanı ve UnoPIM sorgulanmadı, yazım yok.
> **Ölçüldü / çıkarım ayrımı:** "ölçüldü" yazan satır koddan ya da git'ten okunmuştur. "Çıkarım" yazan satır okunan şeyden varsayılmıştır. `yazıldı mı` çoğunlukla **bilinmiyor**: koşum kaydı (yedek dosyası, yazım defteri) depoda ve `C:/tmp` altında bulunamadı.

## 1 · Evren (ölçüldü)

| küme | sayı |
|---|---|
| `*-yaz.mjs` | 58 |
| `-yaz` dışı, `--apply` taşıyan yazıcı | 10 (`airdoor-akim-fix`, `content-write`, `family-description-write`, `identity-fix`, `katalog-kisa-ad`, `lineo-quiet-ses-fix`, `radon-ca-rm-fix`, `seat-content-write`, `seat-net-agirlik-fix`, `t138-model-split`) |
| `*-motor.mjs` (hepsi kendi `--apply`/`--rollback` girişini taşıyor) | 10 |
| **yazıcı evreni** | **78** |
| kapı (yazım yok, onay kapısı) | `_ops-onay.mjs` (1) |

Plan sürüm 2'deki 68, motorları saymıyordu (B9). Evren 78'dir.

## 2 · Yazıldı mı (ölçüldü: OPS yazım defteri `C:/tmp/yazim-defteri-liste.txt` ile eşlendi)

Bu bölümün ilk taslağı yalnız depoyu ve iki çalışma klasörünü taradığı için "hiçbir yedek bulunamadı" demişti; **yanlıştı**. Yazım klasörleri `C:/tmp/<opsNNN|ktlNNN>-yazim/` biçiminde iş numarasıyla adlanıyor, betik adıyla değil; eşleme commit mesajı + betik içindeki kural/paket adı üzerinden yapıldı. Eşleşmeyen satır "bilinmiyor" kaldı. Klasörlerin içeriği (yedek-*.json, yazim-*.json) bu belgede açılmadı; "yazıldı" hükmü klasörün ve `yazim-*.json` dosyasının varlığına dayanır (çıkarım: içindeki sonucu okumadım).

| durum | betik | yazım klasörü (tarih, TSİ) |
|---|---|---|
| **yazıldı (yazim + yedek var)** | ktl227 | ktl227-yazim (23 Ara 16:52) |
| | ktl228, ktl229, ktl235 | ktl228/229/235-yazim (23 Ara 17:55) |
| | ktl236 (canlı + **UnoPIM**) | ktl236-yazim (23 Ara 18:00) |
| | ktl238, ktl239 | ktl238/239-yazim (23 Ara 19:58, 20:03) |
| | ktl240-motor/yaz (canlı + **UnoPIM**) | ktl240-yazim (23 Ara 20:03) |
| | ktl242 (canlı + **UnoPIM**) | ktl242-yazim (23 Ara 20:04) |
| | ktl244-yaz, ktl244-egri, ktl244-egri2 | ktl244-yazim (20:03), ktl244-egri-yazim (21:15), ktl244-egri2-yazim (21:16) |
| | ktl246 (canlı + **UnoPIM**), ktl247, ktl248 (canlı + **UnoPIM**), ktl249 | ktl246/247/248/249-yazim (23 Ara 21:2x-21:37) |
| | ops864, ops865 | ops864/865-yazim (23 Ara 22:48) |
| | ops866, ops867, ops869 (canlı + **UnoPIM**), ops868 | ops866/867/868/869-yazim (23 Ara 22:58-23:18) |
| | ops870, ops873, ops875, ops878 | ops870/873/875/878-yazim (24 Ara 09:39) |
| | ops879, ops880, ops882-egri | ops879/880/882-yazim (24 Ara 09:41-09:56) |
| | ops881 | ops881-yazim (24 Ara 10:00; betik adı ile klasör adı tutarlı, commit başlığı değil) |
| | ktl266-lineo-sayfa, ktl266-isil-sinif | ops883/884-yazim (24 Ara 11:06) |
| | ktl271 | ops885-yazim (24 Ara 14:23) |
| | ktl270 | ops887-yazim (24 Ara 15:08) |
| | ktl272, ktl275, ktl277, ktl278-bos | ops888/891/892/893-yazim (24 Ara 15:20-17:21) |
| | ktl289, ktl292 | ops895/897-yazim (24 Ara 18:15) |
| | ktl296, ktl300 | ops899/904-yazim (24 Ara 19:39, 20:39) |
| | ops803 | `ops-yazim-2026-12-22` (22 Ara 13:20; 803 klasörü) |
| **yedek var, yazim-*.json yok** | ktl297, ktl245 | ops903-yazim (yalnız yedek-ktl297; yazıldı mı kesin değil), ktl245-yazim (yazim-ktl245-**taslak**, slug yedeği) |
| **eski site, yedek klasörü var** | airdoor-akim-fix, lineo-quiet-ses-fix, radon-ca-rm-fix (16 Eki), seat-net-agirlik-fix (19 Eki) | `C:/tmp/airdoor-yedek`, `lineo-quiet-yedek`, `radon-yedek`, `seat-agirlik-yedek` (çıkarım: yedek yalnız `--apply` koşusunda yazılır; betikte doğrulanmadı) |
| **kayıt: yazıldı** | identity-fix | commit e30237523 (22 Eylül); yedek klasörü bulunmadı |
| **bilinmiyor (defterde klasör yok)** | adres-yaz, cap-paket-yaz, duzeltme4-yaz, ktl210, ktl215, ktl216, ktl217, katalog-kisa-ad, onaysiz-paket-yaz, sss, sss2, yayin-paketi, yayin-ca-we-d, yayin-sanikit, content-write, seat-content-write, family-description-write, t138-model-split | eşleşen klasör yok; ktl215/216 için ops865/ops872/ops874 klasörleri aynı kaynaktan olabilir (çıkarım, doğrulanmadı) |
| **henüz yazılmadı** | ops908 (KTL-305) | plan klasörü var, yazım OPS tarafından 24 Ara 22:33'te yapıldı (OPS bildirimi) |

**UnoPIM'e fiilen yazılmış:** ktl236, ktl240, ktl242, ktl246, ktl248, ops866, ops867, ops869 (yedek-unopim-*.json klasörde). Bu kollar bugün UnoPIM yazım yasağıyla çelişir; kaldırılır, çalıştırılmaz.

Geri alma kodu 78 betiğin hepsinde var; yedek dosyaları yukarıdaki klasörlerde fiilen mevcut (en az 45 betik için). **D6 ön şartı B10(a) (yedeklerin depo dışı kalıcı yere kopyası ve özeti) hâlâ yapılmadı**: klasörler `C:/tmp` altında, çalışma kopyası temizliğinde silinebilir.

## 3 · Hedef kümeleri (ölçüldü)

| hedef | betikler | not |
|---|---|---|
| **eski site `products` / `product_families`** (service_role, `--out` varsayılan cwd) | airdoor-akim-fix, content-write, family-description-write, identity-fix, lineo-quiet-ses-fix, radon-ca-rm-fix, seat-content-write, seat-net-agirlik-fix, t138-model-split | 9 betik; yeni sitenin kaynağı değil. Eski site yalnız "bugün zarar veren sorun" için yaşar (CLAUDE.md); **bunlar ilk kaldırma dalgası adayı** |
| `katalog_model` (+ UnoPIM REST PUT kolu) | cap-paket, duzeltme4, ktl236, ktl240 (+motor), ktl242, ktl246 (+motor), ktl247 (+motor), ktl248, ops864, onaysiz-paket, ops803, ops866 (+motor), ops867 (+motor), ops869 (+motor) | **UnoPIM'e yazan 6 betik + motorlar**: UnoPIM yazımı bu akışın dışında (OPS: UnoPIM yalnız okunur); bunlar çalıştırılmamalı, kaldırma önceliği yüksek |
| `katalog_model` (yalnız canlı) | ktl238, ktl239, ktl244-yaz, ktl245, ktl266-isil-sinif, ktl270, ktl272, ktl275, ktl278-bos, ops870 (+motor), ops873 (+motor), ops875 (+motor), ops878 (+motor), adres-yaz | genel yazıcı karşılığı var (`katalog_model.teknik`) |
| `katalog_model_kademe` | ktl217, ktl227, ktl228, ktl229, ktl235, ktl244-egri, ktl244-egri2, ktl249, ktl277, ktl296, ktl300, ops868, ops882-egri | genel yazıcıda YOK (D1b, bileşik anahtar) |
| `katalog_aile` (kısa ad, açıklama, ölçü, seri kaydı) | katalog-kisa-ad, ktl210, ktl215, ktl216, ktl271, ops865, ops879 | ölçü/seri kaydı genel yazıcıda var; kısa ad/açıklama D1a |
| `katalog_ust_aile.icerik` | ktl266-lineo-sayfa, ops880, ops881, ktl292 | D1c (iç içe yol) |
| `katalog_ozellik` (+ grup), `katalog_kategori_sss`, `icerik_yazi`, görsel (`yayin-*`) | ktl297, sss, sss2, ktl289, yayin-paketi, yayin-ca-we-d, yayin-sanikit | D1a ya da kapsam dışı |

## 4 · "Canlı artık daha ileri" sütunu

| satır | durum | kanıt |
|---|---|---|
| `katalog-olcu-cizimi.mjs` (icerik-hatti) | **ölçüldü, durduruldu** | 26 aile farkı, canlı daha ileri; PR 3702 yazım bayrağında durduruyor |
| `ops865`, `ops879`, `ktl215` (ölçü çizimi ve seri kaydı yazan `-yaz` betikleri, aynı verinin eski paketini yazar) | **çıkarım:** aynı kaynaktan paket kurdukları için aynı fark olası; ölçülmedi | durdurma önerisi: ayrı PR, önce paketlerinin canlı farkı ölçülmeli |
| `katalog_*` hedefli diğer yazıcılar (≈55) | **ölçülmedi** | canlıya başka yoldan (genel yazıcı, ops865 vb.) yazılan hücreler paketten ileri olabilir; hedef hücre bazında ölçüm gerekir. Öneri: tek tek durdurmak yerine ARC-444 kapısı + D6 kaldırması (aşağıda) |
| eski site `products` betikleri (9) | **uygulanamaz** | yeni site kaynağı değil; kaldırma adayı |

## 5 · Bulgular (ölçüldü)

1. `katalog-kisa-ad.mjs` "yaz-dışı" etiketli ama `katalog_yukle` RPC ile yazıyor; tür etiketi yazım yetkisini yansıtmıyor (9 eski betik de "yaz-dışı", hepsi `products`'a service_role ile yazıyor).
2. Altı betik ve altı motor UnoPIM REST `PUT` kolu taşıyor. OPS kararı gereği UnoPIM'e yazım bu akışta yok; bu kollar **kaldırma önceliği 1**.
3. Sarmalayıcı zinciri: `ktl242 → ktl240-motor`, `ops864 → ktl247-motor`, `yayin-ca-we-d`/`yayin-sanikit → yayin-paketi-yaz`. Envanter satırları bu ilişkiyi göstermiyor; D6'da sarmalayıcı ile motor birlikte kaldırılır.
4. `ops881-yaz`: commit başlığı "R2 görsel yükleme" diyor, kod `katalog_ust_aile.icerik` ve `katalog_aile.seri_kaydi` yazıyor; commit-betik eşlemesi tutarsız, yazıldı mı bilinmiyor.
5. `ktl216`, `ktl271`, `katalog-kisa-ad` için commit'lerde "kuru koşu" ile "yeniden ayıklandı" çelişiyor; yazım durumu belirsiz.
6. Eğri/kademe betiklerinde (ktl217, 227, 228, 229, 235, 244-egri, 244-egri2, 249, 277, 296, 300, ops868, ops882-egri) hedef tablo dosyada değil import zincirinde (`katalog-lineo-es-kademe.mjs`) görünüyor; D1b bu ortak modülü genel yazıcıya taşır.

## 6 · Sonraki adımlar (öneri, bu belge karar değildir)

1. **Önce yazım defteri:** OPS penceresinden her betik için koşum tarihi ve yedek yolu alınır; cevap gelene kadar "bilinmiyor" sayılır.
2. **D6 dalga 1** (kod değil, kayıt): eski site `products` yazıcıları (9) ve UnoPIM PUT kolu taşıyan 6 betik + 6 motor + sarmalayıcıları; her PR'da B10 ön şartları (yedek kopyası ve özeti, eski programın kuru koşusu çıktısı PR gövdesinde).
3. **Kapı:** ARC-444 JSON'una `scripts/db/product-data` + yazım bayrağı kuralı, 78 betiklik muaf liste (bu tablo) D1d olarak eklenir; kaldırılan betik muaf listeden çıkar.
4. **Canlı daha ileri ölçümü:** yalnız yazım defterinde "yazıldı" çıkan ve genel yazıcı ya da başka yoldan sonradan değişmiş hücreler için, hücre bazında; paket başına kuru koşu ile (yazım yok).
5. **B1 örtüşme ölçümü** (prototip `assets/veri/icerik/*.json` ile `icerik-kaynak/*-veri-*.json` ve `ktl280`'in `katalog-2026-10-04.json` okuması): ayrı ölçüm, farklar listelenir, değer seçilmez (OPS kararı).
