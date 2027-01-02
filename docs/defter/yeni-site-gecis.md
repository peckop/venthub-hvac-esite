# OPS defteri: yeni site geçişi (tek süreç)

Sahibi: OPS · Son doğrulama: 2026-12-24; Altyapı'ya düşen satırlar 2026-12-26'da yayındaki siteyle yeniden ölçüldü (ALT-366 satırı da orada) (kısmi: elle satırların kart durumları Kanban ile karşılaştırıldı, bayat 7 satır düzeltildi; Kanban numara araması: URN-166 Done (#2543); ALT-260 ayrı kart değil, plan adıdır (alt kartlar ALT-276, 301, 315, 316, 318, 322); OPS-334 ve ALT-177 OPS teyidiyle satırlarda güncellendi; KTL-82, REC-357, SEO-76, SEO-68, OPS-632, OPS-331, OPS-332 için başlıkta numarası geçen kart bulunamadı, yalnız başka kartların metninde anılıyor (kartsız; OPS listesi bekleniyor, kart açılmadı)) · Cetvel: `docs/standards/departman-defter-standard.md` · Kaynak: OPS-180 (ana kart), OPS-258, HRT-128, OPS-685 (HRT-155: tek giriş)

**Son tarih: Design projesi 14 Aralık 2026'da kapanıyor.** Design'daki içerik, adres verisi, görseller ve makaleler o tarihten önce kalıcı depoya alınır (kart OPS-228).

"Canlıya geçiş" dendiğinde konuşulan tek süreç budur. Adres, Design, ürün verisi ve dizin bu sürecin parçalarıdır; ayrı araştırma ya da ayrı iş
olarak açılmaz, ilgili parçanın alt defterine ve kartına yazılır. Karar verilmiş konu yeniden soru olarak getirilmez; yeni karar gelince
bu defter güncellenir. Depo herkese açıktır: söz tırnaklanmaz, karar ve kaynak yazılır; maliyet ve sır yoktur.
İçerik 6 Kasım yol haritası ve Design eksik listesinden (OPS çalışma notları, depo dışı) birebir taşınmıştır; 9 Kasım ekleri 1. bölümde işaretlidir.
**Bu defter yeni site geçişinin tek girişidir (OPS-685, 10 Aralık).** Geçişle ilgili her soru önce aşağıdaki tabloya bakar; belge
yazılmadan önce burada yeri aranır, aynı konuda ikinci belge açılmaz. Esas plan 10 Aralık'tan beri ALT-260'tır; 1 Kasım tek resmi
kapsam ve sıra için devredildi, sözleşme ve şart kataloğu olarak geçerlidir.

## Hangi soru → hangi belge

| Soru | Belge (esas) |
|---|---|
| Süreç ne durumda, ne karar verildi, hangi parça kimde? | bu defter (4. bölüm kararlar, 3. bölüm sırada) |
| `apps/site` nasıl kurulur: depo, sürümler, iki kabuk, tasarım sistemi, servis ve yetki? | `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §2 (ALT-260; kalıcı hâli Dalga 0'da `docs/standards/yeni-site-standard.md`) |
| Hangi sayfayı hangi departman, hangi dalgada yazar? | ALT-260 §4 |
| Bir sayfa PR'ı hangi kapıdan geçer? | ALT-260 §5 |
| Bekleyen kararlar (K1-K20)? | ALT-260 §6 |
| G günü girme şartları ve adım sırası? | `docs/plans/gecis-gunu-kitabi-2026-12-14.md` §1, §4 (ALT-259) |
| Geri dönüş nasıl, eski sistemler ne kadar tutulur? | geçiş kitabı §6, §7 |
| Hangi tablo, hangi migration sırasıyla? | `docs/plans/yeni-site-katalog-sema-taslak-2026-11-01.md` §6 (katalog, M1-M5) ve ALT-260 §3 (ERP-0..4) |
| Veritabanı Türkiye'ye nasıl taşınır, KVKK dayanağı ne? | `docs/plans/supabase-tr-kendi-barindirma-2026-12-08.md` (ALT-247) ve `docs/olcum/kvkk-yurt-disi-aktarim.md` |
| Barındırma kuralı? | `docs/standards/barindirma-standard.md` |
| Adres kuralı ve eski adreslerden 308? | `docs/standards/adres-semasi-standard.md` §1A, `docs/defter/urun-adres.md`, `docs/plans/rec-300-adres-esleme/README.md` |
| Yeni sitenin uyacağı 10 sözleşme ve 99 şart? | `docs/plans/yeni-site-gecis-tek-resim-2026-11-01.md` §2, §3 (Dalga 0'da yeni-site-standard'a taşınır) |
| Satış kipi tek anahtar, şirket açılış günü? | `docs/standards/satis-kipi-gecis-standard.md` §8 ve 4. bölüm 2026-11-06 karar 4 |
| Arama sıralaması geçişte nasıl korunur, dizin? | `docs/defter/geo-seo-dizin.md`; `docs/plans/seo-transition-blueprint.md` (Haziran planı, yeni siteye uyarlanmadı; GEO-SEO) |

Açık, Altyapı'da (OPS-685 hüküm tablosundan iletildi): geçiş kitabının ALT-260 ile çelişkileri (§8 ayrı depo önerisi, tek imaj, iskelet süresi,
bakım kipi, noindex, site haritası ve dizin adımı); `docs/plans/yedek-barindirma-netlify-2026-11-15.md` emekliliği; katalog şeması belgesinin
durum başlığı. Bitmiş taşıma kaydı `docs/plans/tasima-do-coolify-2026-11-15.md` tarihseldir.

## Bu süreç ne kapsar

| Parça | Ne | Alt defter ya da kart |
|---|---|---|
| Prototip ve şartname | Yeni sitenin ve panelin prototipi Vitrin-ERP'de (claude.ai sohbeti: vitrin yapıtı + dört ERP bölmesi + Venthub New tasarım sistemi). Vitrin-ERP şartnamenin, kaynağın ve kural sınamalarının sahibidir, her modül için devir paketi verir (ilk paket Teklif). Claude Design 14 Aralık'ta kapanıyor; tasarım sistemi kaynak arşivi depo dışında, OPS'ta | OPS-672, OPS-679, OPS-683; ALT-260 §2.5 |
| Kod | Yeni site aynı depoda, `apps/site` altında; sayfaları departmanlar dalga dalga yazar (Dalga 0 ortak temel Altyapı, Dalga 1 Ürün, Tasarım, Admin, Satış); her dalganın sonunda ortak kapı koşar | ALT-260, ALT-261 |
| Kurumsal belgeler | Basılı/PDF belgelerin (teklif, sipariş onayı, fatura, irsaliye, makbuz, mutabakat, satınalma seti, e-postalar) sahibi ayrı Design projesi "VentHub Kurumsal Belgeler"; panel kopyayı alır ve kaydı tek `veri` alanıyla verir | 4. bölüm (18 Kasım); TSR-27, OPS-334 |
| Adres | Tek önek şeması, eski adreslerin yeni adreslere 308 yönlendirmesi | `docs/defter/urun-adres.md`; URN-157, ALT-177, SEO-76 |
| UnoPIM / ürün verisi | Ürün verisinin tek kaynağı; Design ile sayı farkı ve görselsiz ürünler | KTL-82 (Katalog); 2. bölüm A |
| Arka uç | Veritabanı, sipariş, teklif, ödeme, sunucu fonksiyonları canlıdan olduğu gibi alınır. Veritabanı Türkiye'de kendi sunucuya taşınıyor (ALT-247). | OPS-180 (kapsam: yeni site mevcut arka uca bağlanır) |
| Önizleme | `onizleme.venthub.com.tr` (Cloudflare) şimdilik prototip kopyasıdır; Vitrin-ERP her yeni sürüm verdiğinde OPS günceller. Dalga 0 bitince yeni sitenin kendi önizlemesi gelir (noindex) | OPS-661, ALT-260 §2 |
| Dizin | Yeni sitenin arama motorlarında görünmesi, eski adreslerin dizindeki karşılıkları | `docs/defter/geo-seo-dizin.md`; SEO-76 |

## 1 Ne yaptık

<!-- DEFTER-KANBAN:ne-yaptik BASLA — Kanban'dan üretilir (defter:yeni-site-gecis etiketi), elle düzenleme; node scripts/hijyen/defter-uret.cjs --bolum kartlari yeni-site-gecis --yaz · Üretildi: 2026-12-24 -->
| Kapanış | Kart | İş | Sahip |
|---|---|---|---|
| 2026-12-24 | URN-238 | Prototip farkı | URUN |
| 2026-12-24 | URN-237 | Prototip farkı | URUN |
| 2026-12-24 | TSR-107 | Yeni site panel kabuğu | TASARIM |
| 2026-12-24 | TSR-105 | Yeni site Dalga 1 | TASARIM |
| 2026-12-24 | OPS-730 | Yeni site vitrini nasıl dolsun | OPS |
| 2026-12-24 | OPS-722 | Yeni site: canlı katalog yüklemesinin sırası (katalog_* tabloları canlıda boş) | OPS |
| 2026-12-24 | OPS-707 | Yeni site K3 | OPS |
| 2026-12-24 | OPS-706 | Yeni site K1 | OPS |
| 2026-12-24 | OPS-705 | Yeni site: Google ile giriş sonrası dönüş adresi kararı | OPS |
| 2026-12-24 | OPS-699 | Coolify'da yeni site önizleme uygulaması açılsın mı | Recep |
| 2026-12-24 | OPS-394 | KVKK yurt dışı aktarım | OPS |
| 2026-12-24 | OPS-317 | TSR-24 yeni site urun grubu/kategori adlari ve duman egzoz grubu | Sen |
| 2026-12-24 | OPS-261 | KTL-91 sonucu | OPS |
| 2026-12-24 | ALT-358 | Yeni site imajına NEXT_PUBLIC_BELGE_PDF_KOKU | ALTYAPI |
| 2026-12-23 | URN-242 | Prototip farkı | URUN |
| 2026-12-23 | URN-241 | Prototip farkı | URUN |
| 2026-12-23 | URN-234 | Prototip farkı | URUN |
| 2026-12-23 | URN-233 | Prototip farkı | URUN |
| 2026-12-23 | URN-230 | Prototip farkı | URUN |
| 2026-12-23 | URN-228 | Prototip farkı | URUN |
| 2026-12-23 | URN-222 | Prototip farkı | URUN |
| 2026-12-23 | URN-221 | Prototip farkı | URUN |
| 2026-12-23 | URN-220 | Prototip farkı | URUN |
| 2026-12-23 | URN-218 | Prototip farkı | URUN |
| 2026-12-23 | URN-217 | Prototip farkı | URUN |
| 2026-12-23 | URN-215 | Prototip farkı | URUN |
| 2026-12-23 | URN-214 | Prototip farkı | URUN |
| 2026-12-23 | URN-212 | Yeni site V1 | URUN |
| 2026-12-23 | URN-208 | Yeni site V2 | URUN |
| 2026-12-23 | URN-206 | Yeni site V2 | URUN |
| … | +80 kart daha (Kanban'da `defter:` etiketiyle ara) | | |
<!-- DEFTER-KANBAN:ne-yaptik BITIS -->

| Tarih | İş | Sonuç | Kart |
|---|---|---|---|
| 2026-11-18 | Kurumsal belge şablonları incelendi (15 belge ve hâlleri, 8 yeni e-posta); şablon bulguları Kurumsal Belgeler projesine, panel önizleme eksikleri Venthub New'e gitti; Venthub New dört belgeyi panel önizlemesine bağlayacak | Ağır 8 bulgu: koşullarda çiğ alan adları, fatura tahsil/vade çelişkisi, yurt dışı irsaliyede tek GTİP, makbuzda çek yer tutucusu; tevkifat ve ihracat hesabı doğru | TSR-27, OPS-334 |
| 2026-11-18 | E-posta şablonlarındaki noktalı alan adları (`{{alici.yetkili}}`) ölçüldü: mevcut motor (`supabase/functions/_shared/kodlama.ts` renderTemplate) yalnız düz adı çözüyor | Yeni panelin e-postaları koda geçerken motor nokta yolunu çözmeli; şablon adları değişmez | OPS-334 |
| 2026-11-18 | Önizleme Design Venthub New'in son hâliyle yeniden yayınlandı (karar 410 menü yapısı) | Tasarım ölçümü geçti | OPS-329 |
| 2026-11-18 | Vortice belgeleri (Radon, AE ES, Torrette, In-Line, Tiracamino) Design Venthub New'e yüklendi, İçerik işledi; AE ES'de yeni kataloga göre 41228-41231 çıkarıldı | Ürün içeriği yeni kataloga göre | OPS-327, OPS-330 |
| 2026-11-18 | Rehber yazısında tarih gizleme pilotu eski sitede tek yazıda canlıya çıktı (sayfada ve yapılandırılmış veride tarih yok, site haritası `lastmod` kalır) | Yeni sitede aynı kural Design'a iletildi | BLG-87, TSR-26, OPS-332 |
| 2026-11-09 | Yeni sitenin tek önek adres şeması cetvele işlendi (`/urunler`, `/uygulama-alanlari`, `/rehber`) | `adres-semasi-standard.md` v0.3, #2449; adres ayrıntısı `urun-adres.md` | URN-159 |
| 2026-11-09 | 308 takip paylaşımı: eşleştirme tablosu ve yönlendirme URUN, rota dili ve arama yönlendirmesi ALTYAPI, ölçüm GEO-SEO | Üç kart: URN-157 (beklemede), ALT-177, SEO-76 | URN-157, ALT-177, SEO-76 |
| 2026-11-09 | Dizin süreci ve adres süreci kendi alt defterlerine alındı; bu defter ikisini tek süreç altında toplar | `urun-adres.md`, `geo-seo-dizin.md` (pilot) | OPS-258 |
| 2026-11-09 | Departman defter düzeni kuruldu; bu defter OPS'un ilk defteri | `departman-defter-standard.md`, manifest | OPS-258, HRT-128 |
| 2026-11-06 | Yol haritası ve Design eksik listesi yazıldı (7 karar, A/B/C eksikleri); o gün depoda değil OPS çalışma ağacındaydı, bu defter onları depoya alır | Aşağıdaki 3. ve 4. bölüm | OPS-180 |
| 2026-11-02 | Yeni sitenin adres şeması kararı verildi | 4. bölümde 2026-11-02 karar 7 | OPS-180 |
| 2026-11-01 | Yeni site geçiş planı ve katalog şeması taslağı yazıldı | `docs/plans/yeni-site-gecis-tek-resim-2026-11-01.md` | OPS-180 |

## 2 Envanter

<!-- DEFTER-OLCUM:envanter BASLA — kaynak izi değişince ölçülür, değişmediyse bayat sayılmaz; node scripts/hijyen/defter-uret.cjs --bolum envanter yeni-site-gecis --yaz · Üretildi: 2026-12-24 -->
| Ölçüm | Son sonuç | Ölçüm tarihi | Kaynak izi |
|---|---|---|---|
| Design ↔ UnoPIM fark | 1165 üründe fark 0; teknik değer: 4130 kontrol, 0 fark | 2026-11-15 | kaynak değişmedi — son ölçüm 2026-11-15 |
| UnoPIM görsel / fiyat-KDV | görsel 1157/1165 (11-04) · liste fiyatı 343/1165 yazıldı, kaynakta 348 (11-05) · KDV %20: 1165/1165 (11-05) | 2026-11-05 | ⚠ ölçülemedi (iz üretilemedi) |
| Adres eşleştirme kapsama | taslak 2402 satır; slug kapsamı kategori 28/29, ürün 6/47, marka 0/7, bilgi merkezi 0/6 | 2026-11-04 | kaynak değişmedi — son ölçüm 2026-11-04 |
| Dizin | SAPMA (anlikGoruntu, gun, sha256, adresSayisi, kapsam, kararlar): arşivde daha yeni anlık görüntü var (defter 2026-12-07, arşiv 2026-12-24); defterin  | 2026-12-24 | ölçüldü |
<!-- DEFTER-OLCUM:envanter BITIS -->

Ölçüm tarihi 2026-11-09 (içerik 6 Kasım listesinden devralındı; sayı yanında kaynak kartı yazılıdır, bu turda yeniden ölçülmemiştir).

### A. Site (vitrin) eksikleri

| No | Eksik | Durum | Kaynak |
|---|---|---|---|
| A1 | Sepet ve satış kipi sayfaları: sepet, ödeme adımları (adres, kargo, ödeme), ödeme sonucu (başarılı/başarısız), hesapta sipariş ayrıntısı. Satış kipi düğmesi var, sayfaların çizimi yok. Ödeme sağlayıcısı (iyzico) canlıdaki mevcut kodla bağlanır; Design yalnız ekranları çizer | Açık | Design notları |
| A2 | Ürün galerisi ve görsel açıklamaları: Design'da 718 ürün klasörü, her birinde tek fotoğraf; ek fotoğraf ve alt metin yok. UnoPIM'de iki alan açıldı, boş | Açık | KTL-82 |
| A3 | Görseli olmayan 8 ürün: VRT-HP-1400, VRT-HP-1400-D, SEA-810105, SEA-61102010, AVE-13050, AVE-13051, VRT-25095, VRT-25096 | Açık | KTL-82 |
| A4 | Ürün sayısı farkı: Design'da 1206 model, UnoPIM'de 1165 ürün idi; fark 41 modeldi (6 Kasım, KTL-83: Design'da fazla DAN-80141 ve EDF-* 40 model). Çift kod Design'da çözüldü: önekli kod kaldı, `adres.json` model sayısı 1206'dan 1165'e indi, öneksiz EDF-* `cevir` ile VRT-EDF-*'e çözülür (Design `surec/ops-cevap-2026-11-07-galeri-ve-cift-kod.md`) | Kapandı 7 Kasım: Design 1165 = UnoPIM 1165 | KTL-82 |
| A5 | Bekleyen üç içerik cevabı: Notus 11177 ve 11903 adları katalog tablolarında yer değiştirmiş görünüyor; AVE-80141 için önek kararı (kapandı 7 Kasım: önekli kod AVE-80141 kalır, DAN-80141 `adres-model-dan.json`'dan çıkarıldı; A4); Sanikit'in 2 modelinde debi, basınç, güç değerleri yok | Açık | Katalog raporları |
| A5a | İçerik projesinde kalanlar: NIC AT ailesinin 8 ürününün özeti boş, 51 ürünün seri kaydı yok, SEA-61102010 adı boş | Açık | OPS-219 |
| A5b | Kanal tipi fan kategori sayfası önerisi: yuvarlak ve dikdörtgen kesit ayrımı, çeşit tablosu, teklif metni, aileler arası denge | Öneri | OPS-220 |
| A5c | Aynı ürün iki SKU anahtarıyla: Design'daki 40 EDF modeli hem önekli (VRT-EDF-xxx) hem öneksiz (EDF-xxx) kayıtlı, UnoPIM önekli olanı kullanıyor; DAN-80141 de aynı (Design hem AVE-80141 hem DAN-80141). Kanonik olan önekli kod; Design 7 Kasım'da çözdü (A4). UnoPIM'deki 1165 ürünün hepsinin Design'da adresi var | Kapandı 7 Kasım | KTL-82 |
| A6 | Teklif kipi metinleri: fiyatı olmayan ürünlerde "Teklif iste"; kapsam liste fiyatı olmayan 822 ürün | Karar verildi (4. bölüm, 2026-11-06 karar 4) | Design |

### B. Design'ın kendi açık listesi (devir öncesi)

| No | Eksik | Durum |
|---|---|---|
| B7 | Veri katmanı arayüz tanımı (VHKatalog.d.ts) yazılmadı; canlıya geçişte servisler buna göre yazılacak | Açık |
| B8 | 17 şablonda sözlük yükleme kodu kopya; tek yere toplanacak | Açık |
| B9 | 5 Kasım akşamı yapılanların hiçbiri ölçülmedi: teklif ekranı, tam ekran ürün seçici, geri gitme davranışı, dar pencere düzeni, cari kartının yeni sekmeleri | Açık |
| B10 | Devir paketi: hangi ekran hangi kaynak dosyayı ve veriyi kullanıyor, canlıda hangi tabloya karşılık geliyor; Design panelin ilk üç işinden sonra hazırlayacak | Açık |

### C. Yönetim paneli (ERP)

| No | Eksik | Durum |
|---|---|---|
| C11 | Design'ın sıradaki işleri: kayıt kartı kalıbı, ürün kartı (tedarik, ilişkiler, set), teklif satır davranışları, teklif listesinin tam hali | Sürüyor |
| C12 | Stok, Satınalma, Servis, Üretim ve Muhasebe şimdilik yalnız iskelet: 46 sayfa planlı, içleri boş | Açık |

## 3 Sırada ve yapılabilecekler

<!-- DEFTER-KANBAN:sirada BASLA — Kanban'dan üretilir (defter:yeni-site-gecis etiketi), elle düzenleme; node scripts/hijyen/defter-uret.cjs --bolum kartlari yeni-site-gecis --yaz · Üretildi: 2026-12-24 -->
| Kart | İş | Durum | Sahip |
|---|---|---|---|
| 1f9c27d4 | ALT: Yeni site /sitemap.xml ve /robots.txt (rota tablosu × yayındaki katalog… | Backlog | ALTYAPI |
| ALT-177 | Yeni site geçişi | In Progress | ALTYAPI |
| ALT-202 | Yeni site geçişi öncesi iki eski DEFINER işlev | Backlog | ALTYAPI |
| ALT-222 | Sentry tünelinin yeni davranışı | Backlog | ALTYAPI |
| ALT-237 | PARK: CI testleri kişisel hesapla koşuyor; yeni site kurulumunda ayrı test… | Backlog | ALTYAPI |
| ALT-261 | Yeni site Dalga 0 | In Progress | ALTYAPI |
| ALT-263 | Yeni site adres çekişme tablosu | In Progress | ALTYAPI |
| ALT-264 | Yeni site proxy | Backlog | ALTYAPI |
| ALT-265 | Yeni site: ?sku= sorgulu 862 eski model adresinin yönlendirmesi (proxy yalnız… | Backlog | ALTYAPI |
| ALT-266 | Yeni site Tailwind keyfi değer kuralı kapsamı | Backlog | ALTYAPI |
| ALT-276 | ERP-0..ERP-3 migration'ları | Backlog | altyapi |
| ALT-277 | Yeni site dalga kapısı ve birleştirme sahipliği | Backlog | altyapi |
| ALT-281 | order_invoices | Backlog | ALTYAPI |
| ALT-285 | Varsayılan adres ve fatura profili bayrağı tek deyimde atansın | Backlog | ALTYAPI |
| ALT-286 | Aynı siparişe sınırsız iade talebi açılabiliyor | Backlog | ALTYAPI |
| ALT-301 | K19 stokun tek kaynağı | Backlog | ALTYAPI |
| ALT-308 | cari_dosya — cari belge eki tablosu + kiracı kapsamlı depolama kovası ve… | Backlog | ALTYAPI |
| ALT-310 | canlı denetim izi kapısı | Backlog | ALTYAPI |
| ALT-366 | AÇILIŞ ÖNCESİ MADDE | Backlog | ALTYAPI |
| ALT-370 | Yeni site durum sayfaları | To Do | ALTYAPI |
| ALT-371 | Yeni site giriş, kayıt, şifre yenileme | To Do | ALTYAPI |
| ALT-373 | Yeni kullanıcı tetikleyicisinde kiracı ataması gözden geçirilecek | To Do | ALTYAPI |
| ALT-374 | global-error.tsx gerçek hatayla doğrulansın | Backlog | ALTYAPI |
| ALT-427 | Geçiş günü: yeni site imaj derlemesine VENTHUB_YAYIN=canli verilsin; duman testi… | Backlog | ALTYAPI |
| ALT-465 | Yayın geçişinde eski kapsayıcı kaldırılırken tek istek ~4 sn donuyor (502 seyrek): müşteriye açılıştan önce Traefik yeniden deneme etiketi belgeden doğrulanıp ayrıca onaya gelir | Backlog | ALTYAPI |
| ALT-497 | Açılış öncesi (müşteriye açılmadan): kapanış günlük satırları (`kapanis-*`) kapsayıcı silinince gidiyor; günlük sürücüsünün kalıcı yere bağlanması (barındırma ayarı) OPS kararıyla bekliyor. 1 Ocak ölçümü: iki yayın geçişinde 1 ve 0 hatalı istek (geçiş başına tek 504 beklenir), drain etkisi kanıtlanamadı | Backlog | ALTYAPI |
| EDG-8 | order-housekeeping ve admin-iyzico-reconcile | Backlog | EDGE |
| KTL-159 | Sonradan açılan 142 ürün + 3 görselsiz | Backlog | KATALOG |
| OPS-180 | Yeni vitrin geçişi | To Do | OPS |
| OPS-219 | Design İçerik'e KTL-80 eksik içerik notu | To Do | OPS |
| OPS-220 | Design Venthub New'e yeni site kanal tipi fan kategori girdisi | To Do | OPS |
| OPS-305 | Vitrin kontrolü | Backlog | OPS |
| … | +65 kart daha (Kanban'da `defter:` etiketiyle ara) | | |
<!-- DEFTER-KANBAN:sirada BITIS -->

Sıra yol haritasındandır; üç iş aynı anda yürür, sonra ortak kontrol, en son canlıya aktarım. Ana kart OPS-180.

| Madde | Gerekçe | Öncelik | Kart |
|---|---|---|---|
| Design eksiklerini Design ile yaptırmak (2. bölüm A, B, C) | Esas Design'dır; Design ile OPS konuşmaz, eksik listesini OPS verir, Design ile Recep konuşur | yüksek | OPS-180 |
| Design'ın adres dosyalarından UnoPIM'e adres yazmak; görselsiz 8 ürünü listelemek | UnoPIM eksiksiz olmadan hiçbir ürün yayına girmez (41 ürünlük sayı farkı 7 Kasım'da kapandı, A4) | yüksek | KTL-82 |
| Fotoğrafsız 18 ürün: Design'da kaynağı yok, görsel üretici kataloğundan ya da Supabase'den gelmeli | Design cevabında çıkan ek bulgu (7 Kasım); UnoPIM eksiksiz olmadan ürün yayına girmez | yüksek | KTL-82 |
| Design içeriğini, adres verisini, görselleri ve makaleleri kalıcı depoya almak | KAPANDI (24 Aralık ölçümü): OPS-228 Done; Venthub New 5 Aralık'ta taşındı (OPS-333), 14 Aralık tarihi geçti | tamam | OPS-228 |
| Veri aktarımı engeli: UnoPIM'den canlıya yazma kolu açılmaz | Yazma kolu plan-challenger tarafından 5 koşulla BLOK (`docs/olcum/pim-unopim.md`); koşullar kapanmadan aktarım başlamaz. GÜNCEL (26 Aralık ölçümü, Altyapı): karar 413 ile köprünün doğrudan yazma kolu hiç açılmaz; siteye yazma yalnız `katalog_yukle` RPC'sinden. Tablolar ve RPC canlıda (M1 #2807, M2 #2816, 9 Aralık; ALT-245 Done). Kalan: kuru koşu ve gerçek yükleme Katalog'un işi, ayrı söz | yüksek | REC-357 §6 (başlığında numarası geçen kart yok); ALT-245 (Done) |
| Önizlemeyi güncel tutmak; Design ile UnoPIM arasındaki farkı ölçmek | Kontrol önizlemede yapılır | yüksek | OPS-180 |
| Ortak önizleme kontrolü: sayfa sayfa, masaüstü ve mobil, Türkçe ve İngilizce; bulgular Design'a (tasarım) ya da Katalog'a (ürün verisi) | İki taraf "tamam" diyene kadar tekrarlanır; canlıya aktarım ondan sonra konuşulur | yüksek | OPS-180 |
| Canlı adresten yeni tek önekli adrese eşleştirme tablosu ve 308 yönlendirmesi | Eski adreslerin yeni adreslere gitmesi geçişin şartı | yüksek | URN-157 (Done; tablo 11 Aralık'ta #2856 ile girdi), 308 yönlendirmesi ALT-177. BİTTİ, yol anahtarlı adresler (26 Aralık, yayındaki yeni site): `/tr/category/fanlar` → 308 `/tr/urunler`; kalan `?sku=` kolu bir alt satırda |
| 308 kuralları CI kapıları (eski→yeni 200 tek sıçrama, boyut bütçesi, zincir ve çakışma); `?sku=` yönlendirmesi | Barındırma Cloudflare'e taşınabilir kalır, kural sağlayıcıya özgü yazılmaz | yüksek, tetik bekliyor (geçiş tarihi) | ALT-177 (Sürüyor). `?sku=` kolu YAYINDA (ALT-265, #3952, 26 Aralık ölçüldü, sürüm 0cefaaa5c): 10 canlı örnekte (TR/EN, küçük harf, eşleşmeyen sku, utm'li) tek 308 ve hedef 200; model sayfasına gider, eşlemesiz sku seri sayfasına düşer, utm taşınır, sku düşer. Kapı INV-ADRES-SKU-1 (eşleme csv'sinde `sku=` taşıyan 882 satırın hepsi) |
| Dondurulmuş eski adres evreni ve dizinli adreslerin ölçümü | GEO-SEO ölçer, URUN tabloya alır | orta | SEO-76 (beklemede) |
| Dizin: yeni sitenin ve eski adreslerin arama motorlarındaki durumu | Geçişte dizin kaybı olmasın | orta | `geo-seo-dizin.md` |
| Ürün durumu SQL'le değişince site haritası tazelenmiyor | 17 Kasım: yuvarlak kanal fanı ailesinin 7 ürünü SQL ile yeniden yayına alındı, sayfa 200 oldu ama `sitemap.xml` önbellekte kaldı (en çok 6 saat); yeni sitede ürün durumu değişimi haritayı tazelemeli, yoksa IndexNow kapısı yeni adresi reddeder (SEO-68). KAPANDI (kod okuması 26 Aralık, kart ALT-385 ile): tazeleme ucu sayfa ekleme/silme, yayın durumu ve adres değişiminde kiracı+dil `sitemap` etiketini çeker (`lib/tazeleme/esleme.ts`, webhook dalı); harita önbelleği bu etiketleri taşımıyordu (yalnız `vh-site-haritasi`), `revalidateTag` sessiz no-op'tu, 6 saat bayatlık gerçekti; `lib/harita/onbellek.ts` artık iki dilin `sitemap` etiketini taşır, `bekleme.ts`'ten `sitemap` çıktı, testle tutulur (`onbellek.test.ts`, `esleme.eslik.test.ts`). Canlı örnekleme geçişten sonra | orta | SEO-68 (başlığında numarası geçen kart yok), ALT-385 |
| Yeni sitede `/sitemap.xml` ve `/robots.txt` (kart ALT-385): tek harita, rota tablosu × yayındaki katalog satırları; kod master'da (23 Aralık, #3525); canlıda yalnız `/api/` ve panel kapalı. ÖLÇÜLDÜ (26 Aralık, yeni.venthub.com.tr): şalter kapalı olduğundan önizlemede `/sitemap.xml` 404 ve `/robots.txt` yalnız `Allow: /` (tasarım gereği, `canliYayinMi()`); canlı hâli geçiş gününde ALT-427 ile açılır, örnekleme ölçümü ondan sonra | `lib/harita/` + `app/sitemap.xml/route.ts` + `app/robots.ts`. Derlemede üretilmez, 6 saat önbellek, okuma hatasında 503 (eldeki son iyi harita varsa o sunulur). `lastmod` yok: `updated_at` anon için okunamaz. Webhook bağı KAPANDI (26 Aralık, yukarıdaki SQL ile yayına alma satırı): harita `sitemap` etiketini taşır, 6 saat yalnız emniyet süresidir; geçişten sonra canlıda örnekleme ölçümü (GEO-SEO) | orta | kart ALT-385 |
| llms.txt sayıları otomatik üretilsin | Eski sitede `llms.txt`'teki "N indexable URLs" ve "N categories" sayıları elle yazılıyordu; katalog değişince (17 Kasım: ürün geri alma, 101→102 ve 28→29) canlı kapı LLMS-SAYFA kırmızı verdi ve elle düzeltme gerekti. Yeni sitede `llms.txt` baştan üretilirken bu iki sayı site haritasından üretilmeli, elle yazılmamalı (OPS 18 Kasım: eski siteye araç yazılmaz, sayı satırı taşınmaz). DURUM (26 Aralık ölçümü): yeni sitede `llms.txt` YOK (yayında `/llms.txt` 404, `apps/site` içinde rota ya da üretici yok); sayılar henüz üretilmiyor. Şart yazılacak sayfayla birlikte geçerli; sayfanın içeriği GEO-SEO kararı, sayıları üretecek kaynak hazır (`lib/harita/girdiler.ts` kümeleri) | düşük | kart yok (eski numara SEO-120 başka işe aitti, 24 Aralık ölçümü) |
| Yeni sitede canlı kapı LANG ve YONLENDIRME-ZINCIRI yeşil olmalı | Eski sitede iki kusur bilerek açık bırakıldı: LANG (`/en` ve `/en/products` `<html lang="tr">` basıyor, kök layout dili sabit; kayıt REC-373) ve YONLENDIRME-ZINCIRI (`/category/fanlar` 308→307→308, 3 sıçrama, en çok 2; kayıt REC-495). İkisinin kaydı 1 Kasım'da yeni siteye bırakıldığı için iptal edildi (OPS-196, karar 412); canlı kapı bu yüzden "yeni" kırmızı gösteriyor ve OPS'un kararıyla susturulmuyor (18 Kasım). Şart: yeni sitede `node scripts/seo/canli-kapi.mjs` bu iki kodu KIRMIZI vermemeli (dil başlığı sayfa diline göre, eski öneksiz adres en çok 2 sıçramayla hedefe) | orta | SEO-22 (kusur listesi; SEO-119 başka işti, 24 Aralık ölçümü). BİTTİ, kanıt (26 Aralık, yayındaki yeni site, `curl`): `/tr` `<html lang="tr">`, `/en` `<html lang="en">`; `/category/fanlar` 307 `/tr/category/fanlar` 308 `/tr/urunler` (2 sıçrama, sınır 2). Kalan: kapının kendisi (`canli-kapi.mjs`) yeni adrese karşı koşulmadı; sıçrama ilk adımı 307 (dil öneki), 308'e geçiş geçiş gününe bağlı |
| Bilinmeyen model adresi önbelleğe yazılmasın (açılış öncesi madde) | 22 Aralık ölçümü: uydurma `-p-<sku>` adresinin 404'ü ISR girdisi yazıyordu (MISS, HIT, HIT), her adres bir girdi, disk sınırsız büyür. #3481 (ALT-375, `proxy.ts` bilinmeyen adres işareti) sonrası BİTTİ, kanıt (26 Aralık, yayında 2 uydurma adres, 3 GET): 404 yanıtı `X-Nextjs-Cache` ve `X-Nextjs-Prerender` başlığı taşımıyor, geçerli sayfalar taşıyor. Ölçülmedi: `.next/server` disk boyutu (karar 22 Aralık: ek gözcü kurulmaz; sunucu disk denetimi gece 23:00, eşik %80) | düşük | ALT-366 (kanıt: #3481 birleşti) |
| Kategori sayfasında "ilgili rehberler" yayın tarihine göre değil konuya göre seçilsin | Eski sitede yeni yazılar konusu uyan eski yazıları (sessiz fan, radyal-aksiyel) kutudan düşürüyor; karar 412 gereği eski sitede düzeltilmez, yeni sitede baştan konuya göre kurulur | orta | OPS-180 |
| Rehber yazılarında tarih sayfada ve arama sonucunda görünmez; botlar görebilir (site haritası `lastmod`) | Eski sitede 19 Kasım'da 13 yazının hepsinde canlı (BLG-88, #2617). Yeni sitede: Design önizlemesinde görünen tarih yok (19 Kasım, tur 27); TSR-26 Done (20 Kasım, #2618). Yapılandırılmış veride `datePublished`/`dateModified` olmaması ve site haritası `lastmod`'un korunması prototipte ölçülemez; yeni site kodu yazılınca ölçülür | orta | TSR-26, OPS-332 |
| Kurumsal belgeler panel önizlemesine bağlanır | Kurumsal Belgeler projesi düzeltmeleri bitirince Venthub New güncel kopyayla bağlar; panel önizlemedeki künye/ETTN/sevk saati eksikleri çoğunlukla kendiliğinden kapanır | sonra, ERP belge baskısıyla (vitrin ve panelden sonra) | OPS-334, TSR-27 |
| Design projesinin taşınması: taşıma en çok 5.000 dosya okuyor, Venthub New 5.311 dosya | KAPANDI (24 Aralık ölçümü): taşıma 5 Aralık'ta geçti, silme sorusu konusuz (OPS-333 Done) | tamam | OPS-333, OPS-228 |
| Satış kipi: şirket kurulunca tek anahtarla geçiş; o gün yeni iş yapılmaz | İki kip de Design'da hazırlanır, sepet ve satış kipi şirket kurulmadan test edilir | orta | OPS-180 |
| Ürün asistanı (hesap yapmayan, Claude Haiku) yeni sitede kurulur | 15 Kasım onayı (OPS-287); eski sitede kurulum yapılmaz (karar 412, 9 Aralık). Şart metni siteden bağımsız: `docs/standards/urun-asistani-standard.md` ve `docs/plans/urun-asistani-kapsam-guvenlik-notu-2026-11-15.md` (yalnız katalog verisi, her cevapta kaynak ürün sayfası, fiyat/stok sözü yok, hesap isteyen soru teklif formuna, konu dışı ret, istek sınırı, KVKK metni Satış'ta). Süzgeç altyapısı aramadaki sayısal süzgeçle ortak | orta | URN-171 (kapandı, şart buraya taşındı) |
| Ses değeri yeni sitede seri başına tek eksenden okunur: serinin bir ürününde "3 metrede ses basıncı" (`noise_lpa_3m_db`) varsa seri bu eksende gösterilir, yoksa üretici beyanı (`noise_level_db_a`); iki eksen aynı sütunda karıştırılmaz | Eski sitede sihirbaz, kanal fanı seçimi ve mühendislik özeti OPS-632 ile bu kurala geçti (9 Aralık ölçümü: 73 üründe yeni alan, 68 aktif üründe yalnız yeni alan, 5 üründe iki alan farklı). Yeni sitede karşılığı Vitrin/ERP sohbetiyle kurulur | orta | OPS-632 |
| Aramada sayısal süzgeç ve sayının anlamı ("125 mm fan" → çap; debi, IP, ATEX) | Design Venthub New D8 davranışı; eski sitede yapılmaz (karar 412, 9 Aralık). Eski sitede ölçülen kusur: "125 mm fan" sorgusu ATEX T3/125°C ürününü öne getiriyor (URN-166); yeni site kodunda bu vaka kırmızı testle başlar. Şartname: arama karar belgesi §3a (D1-D8) | orta | URN-172 (kapandı, şart buraya taşındı) |
| Canlıya aktarım planı | Önizleme "tamam" olunca konuşulur; kapsam 4. bölümde | düşük | OPS-180 |
| Bu defter için `olcum` komutu (manifest, plan dosyası ve alt defterlerdeki kart numaralarının tutarlılığı) | Defter `kontrolsuz` kalmasın; şimdilik `pilot` | düşük | açılacak |

Canlıya aktarımın kapsamı şimdiden belli: yeni site sıfırdan kurulur (Next 16); mevcut arka uca bağlanır; ürünler UnoPIM'den taşınır; eski adresler yeni adreslere yönlendirilir; eski vitrin kodu ve testleri silinir.
Bu arada eski sitede yalnız iki tür iş yapılır: bugün zarar veren sorunların düzeltilmesi ve sonucu yeni siteye aynen taşınan işler (karar 412). Rehber yazıları ve arama görünürlüğü işleri sürer.

## 4 Kararlar

| Tarih | Karar | Not |
|---|---|---|
| 2026-12-10 | 1. Yeni site aynı depoda, `apps/site` altında kurulur; eski vitrin kodu geçişten sonra silinir | OPS kararı; ALT-260 §2.1, K20 |
| 2026-12-10 | 2. Yeni sitenin sayfalarını departmanlar yazar; Vitrin-ERP şartname, kaynak ve kural sınamalarının sahibidir, her modül için devir paketi verir (ilk paket Teklif, OPS-683) | OPS kararı; ALT-260 §4, K18 |
| 2026-12-10 | 3. Kurallar ve hesaplar önce test edilir: kural sınaması ve sözleşme testi kod yazılmadan önce yazılır, kod onlara göre yazılır | OPS kararı |
| 2026-12-10 | 4. Ekranlar önce kurulur, sonra ölçülür: her ekran prototiple yan yana kıyaslanır, her dalganın sonunda ortak kapı koşar | OPS kararı; ALT-260 §5 |
| 2026-12-21 | 5. Sayfa şartnamesiz kodlanmaz: önce satır numaralı şartname, sonra tüm satırlar kod, sonra tek yan yana ölçüm (1366 ve 375); şartnamesi olmayan sayfaya kod işi verilmez | OPS-786; cetvel `docs/standards/yeni-site-sayfa-yapim-standard.md` |
| 2026-11-18 | Kurumsal belgelerin (basılı/PDF) tek kaynağı "VentHub Kurumsal Belgeler" Design projesidir; panel kopyayı alır, kaydı tek `veri` alanıyla verir | OPS-334 |
| 2026-11-18 | Rehber yazılarında tarih sayfada ve aramada görünmez, botlar görebilir; önce tek yazıda pilot, sonra hepsi | BLG-87, OPS-332 |
| 2026-11-18 | Rehber yazılarının yayın kararı yazı başına Recep'tedir | OPS-331 |
| 2026-11-09 | Yeni site geçişi tek süreçtir; adres, Design ve dizin onun parçasıdır, ayrı araştırma ya da iş açılmaz | Bu defterin varlık nedeni |
| 2026-11-06 | 1. Esas Design'dır: yeni sitenin kaynağı Design'daki "Venthub New" projesi, canlı vitrin taşınmaz; canlıdan yalnız arka uç (veritabanı, sipariş, teklif, ödeme, sunucu fonksiyonları) ve eski adreslerin yeni adreslere yönlendirmesi alınır | OPS-180 |
| 2026-11-06 | 2. Ürün verisinin tek kaynağı UnoPIM; Design'da tamamlanan içerik UnoPIM'e alınır; UnoPIM eksiksiz olmadan hiçbir ürün yayına girmez | OPS-180 |
| 2026-11-06 | 3. Design'daki eksikleri Recep yaptırır (görsel ve galeri, sepet ve ödeme sayfaları, seri sayfası ve benzerleri); OPS eksik listesini verir, Design'a kendisi yazmaz | OPS-180 |
| 2026-11-06 | 4. Site kiple çalışır: ilk açılışta teklif kipi açık; sepet ve satış kipi şirket kurulmadan eksiksiz yapılır ve test edilir; şirket kurulunca tek anahtarla satış kipine geçilir, o gün yeni iş yapılmaz; iki kip de Design'da hazırlanır; fiyatı olmayan ürünlerde "Teklif iste" görünür | OPS-180 |
| 2026-11-06 | 5. Ödeme: Design'da yapılabilen her şey Design'da; yapılamayan kısım ayrı tutulur ve canlıdaki mevcut kod kullanılır | OPS-180 |
| 2026-11-06 | 6. Kontrol önizlemede (`onizleme.venthub.com.tr`, Cloudflare); OPS önizlemeyi Design her değiştiğinde günceller; kontrolü Recep ve OPS birlikte yapar; canlıya aktarım ikisi de "tamam" dedikten sonra konuşulur | OPS-180 |
| 2026-11-02 | 7. Adres şeması: ürünler ve kategoriler `/tr/urunler/`, uygulama alanları `/tr/uygulama-alanlari/`, rehber yazıları `/tr/rehber/` altında; 9 Kasım'da cetvele işlendi (adres-semasi v0.3, §1A) | OPS-180, URN-159 |
| karar 412 | Eski sitede yalnız bugün zarar veren sorunlar ve sonucu yeni siteye aynen taşınan işler yapılır | Yeni iş yeni site hattında |
| 2026-11-09 | 308 sahipliği: URUN tablo ve yönlendirme, ALTYAPI rota dili ve arama yönlendirmesi, GEO-SEO ölçüm | SEO-76 görüşü |
