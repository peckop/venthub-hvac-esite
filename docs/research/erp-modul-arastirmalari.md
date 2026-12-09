# ERP modül araştırmaları — tek kayıt

Sahibi: ALTYAPI departmanı (derleme) · İçeriğin karar sahibi: işletme sahibi, OPS (filo yönetimi) üzerinden · Son doğrulama: 2026-12-09 (depo kaynaklı satırlar; Design ve hafıza kaynaklı satırlar derlemedir) · Kart: ALT-258

> Sabit adres: `https://raw.githubusercontent.com/peckop/venthub-hvac-esite/master/docs/research/erp-modul-arastirmalari.md`
> Kapsam: 2026-11-04 ile 2026-12-09 arasında ERP ekranları için yapılan Odoo, ERPNext ve benzeri uygulama okumaları.

## Nasıl kullanılır

1. Bir ERP modülüne ya da ekranına başlamadan önce aşağıdaki tabloda o modülün satırını oku. Satırda ne okunduğu,
   ne kararlaştırıldığı ve hangi kararın hâlâ açık olduğu yazar. Aynı belgeyi ikinci kez okumadan önce buraya bak.
2. Yeni bir araştırma yaptıysan buraya bir satır ekle: modül, okunan uygulama ve sayfa (adres), karar, tarih, kaynak.
   Karar yazılı değilse "öneri" yaz; "karar" kelimesi yalnız sahibin onayladığı şeye yazılır.
3. Bu dosya kendi başına okunacak biçimde yazıldı. Kaynak sütunundaki etiketler yalnız nereden derlendiğini söyler;
   satırı anlamak için o kaynağı açman gerekmez.
4. Kaynak etiketleri:
   - **[depo]**: bu depodaki dosya.
   - **[hafıza]**: filo yöneticisinin depo dışı özel notları (kişisel bilgi ve yerel yol taşıdığı için depoya konmadı).
     Geçici klasörde yazılmış notlar da hafızaya yedeklendiği için bu etiketle anılır.
   - **[Design New]**: Claude Design "Venthub New" projesinin dosyası (proje 14 Aralık'ta kapanıyor; yedeği depo
     dışında tutulur).
   - Kaynak sütunundaki `tsr46`, `tsr49`, `ops437`, `ops544` iç iş kartı numaralarıdır; `oz-087` gibi kodlar Design
     özellik defterinin satır numarasıdır. Satırı anlamak için açmak gerekmez.
5. Odoo satırlarının çoğu **belge okumasıdır, ürün ekranında denenmedi**. Sürümler 17 ile 20 arasında karışıktır;
   sürümü önemli olan satırda sürüm yazılıdır.

## Bugünkü durum (9 Aralık 2026)

- **ERP'yi kendimiz yazıyoruz.** Odoo kurulmaz; Odoo, ERPNext, Paraşüt, Zoho ve Business Central yalnız örnek alınır,
  kod kopyalanmaz. Sıra: önce kendi şirketimizin kullanımı, kiralama (çok kiracılı) sonra.
- **Kapsam dışı:** bilanço, mizan ve e-Defter mali müşavirin programında kalır; panel müşavire dışa aktarım dosyaları
  verir. e-Fatura, e-Arşiv ve e-İrsaliye kontörlü bir entegratörden kesilir (entegratör seçimi açık).
- **Tasarım ve önizleme yeri değişti:** ERP paneli önizlemesi Claude Design "Venthub New" projesindeydi; o proje
  14 Aralık'ta kapanıyor. İş artık **Vitrin-ERP** sohbetinde (claude.ai) yürüyor, OPS köprü kurar. Design'daki karar ve
  araştırma dosyaları bu tabloya derlendi.
- **VRP-1 (KDV ve e-belge düzeltmeleri, 17 madde):** 17 maddenin hepsi panele işlendi. Birinin dayanağı
  (gelen fatura tip kodları) ilk turda entegratör listesiyle karşılaştırılmıştı; 9 Aralık'ta GİB UBL-TR Kod
  Listeleri V1.43 ile 20 kod olarak doğrulandı (`docs/muhasebe/defter.md` B-29). TCMB kuru otomatik çekilmiyor; elle girilir,
  kaynak ve gün kaydedilir. Kartın kapanması için önizleme ölçümü bekleniyor.
- **VRP-2 (internet kesilince ERP, çevrimdışı çalışma):** plan onaylandı. Önce Odoo (POS çevrimdışı, Inventory,
  Accounting) ve ERPNext/Frappe (POS offline, eşitleme) resmi belgeleri okunacak; raporda adım başına kaynak adresi
  ve karar yazılacak. Taslak yapı: tarayıcıda yerel kuyruk (IndexedDB), belge numarası = cihaz + yerel sıra,
  gerçek kayıt günü = eşitleme günü.
- **VRP-3 (sırada, henüz uygulanmadı):** reddedilen ticari faturanın düzeltme akışı. Geçerli kural muhasebe
  defterindedir (`docs/muhasebe/defter.md` B-28; MHS-9 OPS kararı, MHS-10 resmî kaynak okuması, 9 Aralık). RED'in
  KDV beyanına etkisini söyleyen resmî hüküm bulunamadı; panel varsayılanı (mali müşavir görüşü bekler): alıcının
  RED yanıtı faturayı KDV beyanından **kendiliğinden çıkarmaz**; satıcı iptal ya da yeni fatura kararını girene kadar fatura beyanda kalır. Yeni faturayı
  eskisine bağlayan RED'e özgü kural yoktur; genel belge referansı alanı kullanılabilir, zorunlu değildir. RED yanıtı
  yalnız ticari fatura senaryosunda vardır. Ayrıca: VUK 231/5 yedi gün uyarısı; gelen fatura tipleri 20 kod
  (18 + HKS satış + HKS komisyoncu); elle TCMB kuru şartları.

## Modül tablosu

| Modül | Okunan uygulama ve sayfa | Alınan karar (ya da öneri) | Tarih | Kaynak |
|---|---|---|---|---|
| ERP genel yön | Odoo, ERPNext, Paraşüt kıyası | Karar (sahip, 24 ve 26 Kasım): Odoo kurulmaz, ERP dar kapsamla kendi yapılır; kiralama sonra. Not: Design'daki 26 Kasım tarihli bir ara not konuyu "sahipte" diye bırakır; aynı günün sonraki kaydı ve ölçüm defteri kararı kesin yazar. | 2026-11-26 | [depo] docs/olcum/e-fatura-muhasebe-erp.md · [Design New] tasarim-panel-denetimi-2026-11-26.md §0, karar-gozden-gecirme-2026-11-26-odoo.md |
| Odoo genel karşılaştırma | Odoo belgeleri: faturalama, üçlü eşleşme, rezervasyon, iade, dönem kilidi | Altı konunun ikisi aynı, dördünde fark var: kısmi sevkte fatura, iade giriş belgesi, rezervasyonda ayrılan ile bekleyen ayrımı, dönem kilidi. Odoo sütunundaki dört satır doğrulanmamış genel bilgidir. | 2026-11-13 | [Design New] erp-karsilastirma-2026-11-13.md |
| Dönem kilidi | Odoo 18.0 belgeleri (Lock dates); Odoo 19.0 kaynak kodu `account/models/company.py`, `account_lock_exception.py` (github.com/odoo/odoo) | Örnek alınır: kilitli dönemde kayıt değişmez, düzeltme ters kayıtla yapılır; istisna kaydı izli tutulur. | 2026-11-25 | [hafıza] tsr46 Odoo desen notu |
| Ön muhasebe ve e-belge | Odoo Follow-up, Reconciliation, Year-end closing, Lock dates, Expenses re-invoice (17–19); Odoo Türkiye lokalizasyonu (18 sayfası 404, 19 okundu, 20 açılamadı) | e-Defter panele girmez; müşavire aktarım ve aktarım öncesi denetim yapılır. Masraf yeniden faturalama altı seçenekle satırda seçilir. | 2026-11-26; 2026-11-28 | [Design New] odoo-tarama-muhasebe-2026-11-28.md, toparla-odoo-x2-2026-11-28.md §F |
| e-belge süreleri | GİB e-Fatura, e-Arşiv, e-İrsaliye kılavuzları; Nilvera belgeleri | Ticari faturaya red 8 gün; e-Arşiv iptali 8 gün; e-İrsaliye yanıtı 7 gün. Süreler ekranda geri sayım olarak gösterilir. | 2026-11-25 | [hafıza] tsr46 karşılaştırma notu |
| Para defteri çekirdeği | pgledger; Lefra; ERPNext Accounting Period | Çift taraflı, değişmez satırlı defter; düzeltme yalnız ters kayıtla. | 2026-11-25 | [depo] docs/olcum/e-fatura-muhasebe-erp.md (EK 2026-11-25) |
| Red gelen fatura ve KDV | GİB ticari fatura yanıtı; Odoo kredi notu akışı | Kesinleşmemiş fiş silinir; kesinleşmiş fiş ters kayıtla kapanır. RED yanıtı faturayı beyandan kendiliğinden çıkarmaz (yukarıdaki VRP-3 maddesi). Ba/Bs formu tasarlanmaz: formu 565 sıra no.lu VUK Genel Tebliği 1 Ekim 2024'te kaldırdı; panel tasarımından 11-27'de çıkarıldı. | 2026-11-27 | [depo] docs/olcum/e-fatura-muhasebe-erp.md (EK 2026-11-27) · [Design New] ozellik-defteri.md (oz-153) |
| Müşavir dışa aktarımı | Müşavir programlarının aktarım biçimleri (Zirve, Mikro, Logo, ETA resmî şablonu bulunamadı); Logo Connect | Müşavire üç dosya verilir: muhasebe fişi, fatura XML/PDF, banka ekstresi. Logo Connect yalnız eLogo ile çalışır; bu koşulludur (tek müşavir adayının görüşü): müşavir Logo kullanırsa ayrı fatura dışa aktarımı gerekmeyebilir. Müşavir henüz belli değil. | 2026-11-25; 2026-11-27 | [depo] docs/olcum/e-fatura-muhasebe-erp.md |
| Teklif → sipariş | Odoo 19 Sale; Paraşüt teklif | Teklif kabulde siparişe döner; revizyon numarası başlıkta görünür. Teklif türü (satış, servis/onarım, bakım sözleşmesi, keşif) kabulde ilgili iş emrini açar (öneri). | 2026-11-25; 2026-11-28 | [hafıza] tsr46 karşılaştırma notu · [Design New] toparla-odoo-x2-2026-11-28.md |
| Satış faturalama politikası | Odoo Invoicing Policy, Re-invoice | Sevksiz fatura kesilirken uyarı ve "Yine de kes" seçeneği. | tarih yok | [Design New] ozellik-defteri.md (oz-087) |
| Cari | Odoo Contacts (18/19), fatura ve teslimat adresi ayrımı, kredi limiti; Paraşüt "Bilgileri Doldur" | Öneri: kredi limitinde Odoo yalnız uyarır, bizde blokaj; açık teklif ve sipariş riske eklenir; şantiye adresi proje yeri olur. VKN ile bilgi doldurma Paraşüt'te var, Odoo ve Zoho'da yok; örnek alınır. | 2026-11-25; 2026-11-28 | [Design New] odoo-tarama-cari-2026-11-28.md · [hafıza] tsr49 notu |
| Tahsilat, ekstre, belge zinciri | Paraşüt, Zoho Books, Odoo | Cari ekstresi ve belge zinciri (teklif → sipariş → irsaliye → fatura → tahsilat) tek ekranda izlenir. | 2026-11-26 | [hafıza] tsr49 rakip notu |
| CRM ve satış fırsatı | Odoo 18–20 Leads/Opportunities, Pipeline, Lost opportunities, Forecast | Fırsat ayrı kayıttır, iki kaynaklıdır (elle açılan, sistemden düşen). Sistemden düşen kayıt yalnız müşteriyle temasla kapanır. Bayat fırsat eşiği açık (önerilen 14 gün, sahip kararı bekliyor). | 2026-11-28 | [Design New] odoo-tarama-crm-2026-11-28.md |
| Stok | Odoo Reordering rules, Replenishment, Reservation methods, Cycle counts, Lot/seri (18.0) | Rezervasyon sipariş açılınca yazılır, iptal edilene kadar tutulur (sahip onayı 11-12). Yeniden sipariş, kısmi sevk ve sayım önerisi açık. | 2026-11-04; 2026-11-28 | [Design New] erp-plan-2026-11-04.md, odoo-tarama-stok-2026-11-28.md · [hafıza] tsr46 Odoo desen notu |
| Satınalma | Odoo Call for tenders, Blanket orders, Bill control policies (18/19), vendor bills | Öneri: çerçeve sözleşme; fatura kontrolünde (üçlü eşleşme) tek tık fark çözümü. Odoo'da üçlü eşleşme Enterprise sürümündedir. | 2026-11-25; 2026-11-28 | [Design New] odoo-tarama-satinalma-2026-11-28.md · [hafıza] tsr46 Odoo desen notu |
| Proje | Odoo 18 Task dependencies, Project profitability, Milestone invoicing, Time and materials, Planning | Proje = yapılan iş; yer = projenin bölümü; teklif = bir alıcıya verilen fiyat; bir projede çok alıcı olabilir. Hafif proje ekranı: ad, şehir, tür, yerler. Bağımlılık, Gantt ve kilometre taşı faturası eksik (tarama bulgusu). | 2026-11-04; 2026-11-28 | [Design New] ds-karar-2026-11-04-erp-mimari.md §5, odoo-tarama-proje-2026-11-28.md |
| Servis | Odoo 18 Helpdesk after-sales, Field Service, Maintenance; Repairs (19); Subscriptions (18) | Montaj ve servis ilk sürümde. Müşteriye yansıtma her teklifte ve masraf satırında seçilir (altı seçenek, sahip kararı 11-28). SLA, iş föyü ve müşteri puanı eksik. Teknisyen çevrimdışı çalışır, bağlanınca gönderir (öneri; VRP-2 ile birlikte ele alınır). | 2026-11-04; 2026-11-28 | [Design New] odoo-tarama-servis-2026-11-28.md, erp-plan-2026-11-04.md |
| İK | Odoo 18 Employees, Certifications, Attendances, Time off, Expenses, Fleet | Değerlendirme ve işe alım İK kapsamında; bordro yapılmaz. İK ayrı modül olarak sonra gelir. Çalışan kaydı kullanıcı kaydıyla tek kayıt (öneri). | 2026-11-04; 2026-11-28 | [Design New] odoo-tarama-ik-2026-11-28.md, erp-plan-2026-11-04.md |
| Üretim, set ve fason | Odoo 18 Kits, Manufacturing, Subcontracting, Quality control points, ECO, Work centers | Üretim şimdi başlamıyor; iç üretim kapsamda. Fason öncelikli; fasoncuya üç yoldan yalnız ikincisi planda. | 2026-11-28 | [Design New] odoo-tarama-uretim-2026-11-28.md |
| Ayarlar | Odoo Settings/Companies; ERPNext Company, Document Naming; Logo Tiger firma tanımları | Bütün ayarlar tek Ayarlar merkezinde; her modül menüsünde Ayarlar satırı kısa yoldur. Firma kimlik alanları (VKN, vergi dairesi, MERSİS, sicil) GİB ya da entegratör belgesiyle doğrulanarak yazılır. | 2026-11-18 | [Design New] ds-karar-2026-11-18-ayarlar.md, ayar-karsilastirma-2026-11-18.md |
| Gezinme ve Masa (ana sayfa) | Odoo ve ERPNext çalışma alanı; Odoo 20 tanıtım videosu (metin tablosu); Paraşüt, Zoho ana sayfaları | Masa + tek arama kutusu (Ctrl K) + kayıt merkezi. Hızlı bakış yerinde açılır, "git" yeni sekme; geri düğmesi geldiğin kayda döner. Masa 12 sütun ızgara, modül şeridi ve yönetim özeti üstte; önerilen şablon "Sade". | 2026-11-04; 2026-11-05; 2026-12-03 | [Design New] ERP-DIZIN.md, ds-karar-2026-11-05-gezinme-kopmama.md, ds-karar-2026-12-03-masa-yerlesim.md · [hafıza] tsr49 rakip 6 ekran notu |
| Ana sayfa, teklif, fatura yerleşimi | Paraşüt; Odoo 19 görünüm XML'i; Zoho Books | Beş desen alındı: Ctrl K komut paleti (Odoo), pano dilimi = filtreli liste (Paraşüt), müşteri ekranı (Paraşüt), gönderimde önizleme (Odoo), gönderim kaydı belge geçmişinde (Odoo). "Açıldı" izlemesi hiçbir üründe yok. Logo için hüküm yok. | 2026-11-26 | [hafıza] tsr46 rakip kıyası, tsr49 notları |
| Panel ekran desenleri | Odoo 20 tanıtım videosu: ana ekran, ürün kartı, görev panosu, teklif, satınalma, ikmal, cari kartı | 33 öneri satırı (D1–D33). Desen alınır, görünüş VentHub token'larıyla kurulur; Odoo kopyası değil (11-27 kararı). Seçim sahipte. Video görüntüsüne bakılmadı, metin tablosu okundu. | 2026-11-29 | [Design New] oneri-panel-yerlesim-2026-11-29.md |
| Liste sütunları | Odoo 17/18/19 liste ayar düğmesi; ERPNext v15/16 List Settings (en çok 10 sütun) | Her listede varsayılan sütunlar (V) ve eklenebilir sütunlar (E) ayrılır; kullanıcı sütun seçer. | 2026-11-15; 2026-12-03 | [Design New] sutun-arastirma-2026-11-15.md · [hafıza] ops544 notu |
| Kilitli belge düzeltme ve iptal | Odoo, ERPNext, Business Central, GİB | Kesinleşmiş belge düzenlenmez; iptal ya da ters belge ile düzeltilir, iz kalır. | 2026-11-29 | [hafıza] ops437 notu |
| Referans: Logo ekranları | Logo Go Wings v3.08 ekran görüntüleri | Başvuru malzemesi, iş açmaz. Örnek belgelerde gerçek müşteri bilgisi var; panelde kullanılmaz. | 2026-11-16 | [Design New] referans/logo-erp-2026-11-16/README.md |
| ERP ekran görselleri | Yapay zekâ ile üretilmiş örnek VentHub ekran görselleri (rakip görüntüsü değil) | Yalnız yerleşim fikri alınır; görseldeki firma, ürün, rakam ve marka alınmaz. Görsel kayıt ayrı defterde tutulur. | 2026-11-30 | [depo] docs/olcum/erp-ekran-gorsel-defteri.md |

## Panel tasarım kuralları (Design kararları, 11-04 – 12-03)

1. Odoo ya da Logo kopyası değil; VentHub renkleri ve markası kalır.
2. Tek kabuk: modül kabuğu (ikon şeridi, modül menüsü, sekmeler) panel kabuğunun içinde; ikinci kabuk yok.
3. Her ekran beş desenden birini seçer: defter (liste), detay (kart), kuyruk (iş listesi), masa (pano), kurucu (belge).
4. Detay ve kurucu ekranlarında eylemler alt sabit çubukta durur. Soldan sağa: durum, toplam, diğer işlemler,
   önizle/yazdır, gönder, ileri eylem, Kaydet. Tek dolu düğme: değişiklik varsa Kaydet, yoksa ana eylem.
5. Yazı: işlev yazısı 14 px, tablo başlığı 14/600, tablo satırı 40 px (sıkı 32 px), ikincil yazı 13 px.
6. Rozetler normal harfle; durum ve revizyon başlıkta her zaman görünür.
7. Yeni kayıt düğmesi "Yeni ‹kayıt›". Az alanlı kayıtlar çekmecede; satırlı belgeler (teklif, sipariş, irsaliye,
   fatura, satınalma, mal kabul, servis) ve sekmeli kartlar tam sayfada açılır.
8. Pencere üstüne pencere yok; geri düğmesi geldiğin kaydın adıyla döner.
9. Bütün listeler ve şablonlar Ayarlar'da; modül menüsü en çok iki kat (İşler, Kayıtlar, Raporlar).
10. Akış (not, görüşme, görev, dosya, sistem değişikliği) her kayıtta tek yerde.
11. Ortak listeler (ödeme şekli, teslim şekli, birim, para birimi) Ayarlar > Genel altında.
12. Mobil 390 px'te çalışır; alt sekmeler, liste kart listesine döner (öneri).

## Açık kalanlar

- Bayat fırsat eşiği (önerilen 14 gün).
- Entegratör ve mali müşavir seçimi.
- Odoo 19.0 Türkiye modüllerinin (l10n_tr ve Nilvera e-belge modülleri) durumu 26 Kasım'da ölçüldü (ölçüm defteri);
  tevkifat kodlarının Odoo'daki karşılığı ölçülmedi.
- Design'daki iki büyük dosya (tasarim-panel-denetimi, ozellik-defteri) bu derlemede tam okunmadı; ek kararlar olabilir.
- Vitrin-ERP sohbetinin ham metni ayrıca derlenecek; geldiğinde buraya satır olarak eklenir.
