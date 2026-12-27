/* Üretilmiştir değil: elle bakım. Kaynak: prototip panel/templates/_kart/modul-plan.js (VHModulPlan, 11-04; modül derinlik planı + erp-plan-2026-11-04.md). Kapsam metinleri prototipten AYNEN (TR). */

export interface PlanKarti {
  readonly baslik: string
  readonly maddeler: readonly string[]
}

export interface ModulPlani {
  readonly ad: string
  readonly ozet: string
  readonly bag: string
  readonly adim: string
  readonly menu: readonly string[]
  readonly kartlar: readonly PlanKarti[]
}

/** Planı olan sekiz modül (prototip `VHModulPlan`, PM-1). */
export const MODUL_PLANI = {
  satis: {
    ad: "Satış",
    ozet: "Talepten siparişe. Proje, teklif, revizyon, onay, sipariş.",
    bag: "Cari (zorunlu) · Katalog (ürün, fiyat) · Stok (canlı miktar, rezervasyon) · Satınalma (eksik) · Ön muhasebe (fatura, risk)",
    adim: "1 · İlk gerçek teklif (Takip derinliği 2. adım)",
    menu: ["Takip","Talepler","Teklifler","Projeler","Siparişler","Teklif ürünleri"],
    kartlar: [
      { baslik: "Takip", maddeler: [
        "Bugün aranacaklar, hatırlatmalar",
        "Onay bekleyenler (eşik nedeniyle)",
        "Müşteri gördü / görmedi",
        "Bu hafta süresi dolanlar",
        "Rev. istenenler",
        "Satışçıya göre süzgeç (yönetici)",
      ] },
      { baslik: "Talep", maddeler: [
        "Kaynak: site, e-posta, telefon, WhatsApp, fuar",
        "Cari eşleme (vergi no, e-posta, telefon) ya da aday cari",
        "Proje ve yer bağlama, mükerrer uyarısı",
        "İhtiyaç alanları: debi, basınç, ses, ölçü, adet",
        "Ek dosya: proje çizimi, föy, şartname",
        "Teklife çevir · reddet (neden)",
      ] },
      { baslik: "Teklif başlığı", maddeler: [
        "Teklif no (firma biçimi) · revizyon no",
        "Cari, yetkili kişi, teslim ve fatura adresi",
        "Proje, yerler, alıcı rolü",
        "Para birimi, kur, kur sabitleme",
        "Geçerlilik, ödeme, teslim, montaj, garanti koşulları",
        "Dil (TR/EN), PDF şablonu, sorumlu, etiket",
      ] },
      { baslik: "Teklif satırları", maddeler: [
        "Alan (mutfak, otopark…) · çarpan (×6) · bağlı kopya",
        "Ürün: katalog, teklif ürünü, serbest satır",
        "Adet, birim (adet, m, m², takım), birim fiyat",
        "Satır iskontosu (çoklu: %10+5), genel iskonto",
        "Alternatif kalem, opsiyonel kalem, ara toplam",
        "Maliyet, kâr payı (yetkiliye), KDV oranı, teslim süresi",
      ] },
      { baslik: "Revizyon ve onay", maddeler: [
        "Revizyon: eskisi kilitli, fark işaretli",
        "Karşılaştır: Rev.1 ↔ Rev.2 satır satır",
        "İç onay: eşik (iskonto, tutar, kâr), onaylayan rol",
        "Müşteri onayı: sitede tek tık, imzalı PDF yükleme",
        "Kısmi kabul: yer ya da satır seçerek",
        "Kaybedildi: neden zorunlu, rakip ve fiyat isteğe bağlı",
      ] },
      { baslik: "Sipariş", maddeler: [
        "Tekliften (tamamı / seçili yerler / satırlar)",
        "Teslim planı: tarih, adres, kısmi sevk",
        "Stok durumu satır satır: hazır, rezerve, eksik",
        "Eksikten satınalma önerisi",
        "Avans ve ödeme planı → ön muhasebe",
        "İrsaliye, fatura, iade",
      ] },
      { baslik: "İade ve garanti", maddeler: [
        "Satış iadesi: talep → onay → iade irsaliyesi → kontrol (sağlam · hasarlı · eksik) → karar (stoğa · tamire · tedarikçiye · hurda) → iade faturası ya da para iadesi (11-07 · repo: returns-reverse-logistics)",
        "Cayma hakkı (site satışı, 14 gün) ve kurumsal iade ayrı kural; iade nedeni listesi (raporlanır)",
        "Garanti talebi üreticiye/ithalatçıya: seri no, arıza, fotoğraf; üreticiden gelen parça/kredi takip edilir",
        "Tedarikçiye iade (kusurlu mal): mal kabulden ya da satış iadesinden açılır, alış iade faturası",
      ] },
      { baslik: "Raporlar", maddeler: [
        "Teklif hunisi: adet ve tutar, durum durum",
        "Kazanma oranı: satışçı, cari rolü, tür, şehir",
        "Kayıp nedenleri",
        "Proje bazında açık ve kazanılan",
        "Ortalama iskonto, ortalama kâr payı",
        "Teklif–sipariş süresi",
      ] },
    ],
  },
  cari: {
    ad: "Cari",
    ozet: "Müşteri, tedarikçi ve aracı firmaların tek kartı. Rol birden çok olabilir.",
    bag: "Satış (teklif, sipariş) · Satınalma (tedarikçi) · Ön muhasebe (hesap, bakiye) · Site (Hesabım)",
    adim: "1 · İlk gerçek teklif",
    menu: ["Cariler","Kişiler","Gruplar","Mutabakat"],
    kartlar: [
      { baslik: "Cari kart", maddeler: [
        "Kod, unvan, kısa ad, tür (tüzel / şahıs)",
        "Vergi dairesi ve no / TCKN · e-fatura mükellefi mi (GİB sorgusu)",
        "Adresler: fatura, sevk, şantiye (çoklu)",
        "Yetkililer: ad, unvan, telefon, e-posta, rol",
        "Rol: müşteri, tedarikçi, müteahhit, mekanik firma, müşavir, işletmeci",
        "Etiket, sorumlu satışçı, kaynak",
      ] },
      { baslik: "Ticari koşul", maddeler: [
        "Müşteri grubu → fiyat listesi ve iskonto",
        "Vade (gün), ödeme şekli",
        "Risk limiti, açık sipariş + bakiye kontrolü",
        "Para birimi tercihi",
        "Teslim koşulu (fabrika, şantiye)",
        "Kara liste / blokaj, neden",
      ] },
      { baslik: "Cari sayfası sekmeleri", maddeler: [
        "Özet: bakiye, vadesi geçen, risk kullanımı",
        "Teklifler, siparişler, faturalar",
        "Projeler ve rolü",
        "Hesap ekstresi",
        "Notlar, görüşmeler, dosyalar",
        "Etkinlik geçmişi",
      ] },
    ],
  },
  stok: {
    ad: "Stok",
    ozet: "Depo depo miktar, rezervasyon, hareket ve sayım.",
    bag: "Satış (rezervasyon, sevk) · Satınalma (mal kabul, yolda) · Katalog (ürün) · Ön muhasebe (stok değeri)",
    adim: "3 · Siparişe çevirme",
    menu: ["Ürün stokları","Depolar","Hareketler","Rezervasyonlar","Sayım","Transfer"],
    kartlar: [
      { baslik: "Ürün stoğu", maddeler: [
        "Depo × ürün: miktar, rezerve, kullanılabilir, yolda",
        "Kritik seviye, sipariş miktarı (ürün ya da depo bazında)",
        "Raf / göz",
        "Seri no (motorlu ürün) · parti (isteğe bağlı)",
        "Maliyet: ağırlıklı ortalama",
        "Son giriş, son çıkış, hareketsiz gün",
        "Öneri hesabı envanter durumuyla: eldeki + yolda − rezerve (yalnız eldekiyle değil; çift sipariş olmaz) (11-07 · repo kıyası)",
        "Kritik seviye önerisi: ortalama tüketim × tedarik süresi + emniyet stoğu; tedarikçinin termin sapması büyükse emniyet artar (11-07)",
        "Sipariş katı (koli, palet) ve en az sipariş miktarı (11-07)",
        "ABC sınıfı (kâr payına göre): A sık sayılır ve önerisi elle bakılır, C seyrek (11-07)",
        "Stok değerleme: hareketli ağırlıklı ortalama (varsayılan; sonradan değiştirilmez) (11-07)",
      ] },
      { baslik: "Hareket", maddeler: [
        "Giriş: mal kabul, iade, sayım fazlası",
        "Çıkış: sevk, fire, sayım eksiği",
        "Transfer: depodan depoya (yolda durumu)",
        "Her hareket belgeye bağlı (MK, İR, SY)",
        "Geri alınmaz, ters kayıtla düzeltilir",
        "Kullanıcı ve zaman damgası",
      ] },
      { baslik: "Rezervasyon", maddeler: [
        "Kaynak: kazanılan teklif, sipariş, elle (onaylı)",
        "Süre: teklif geçerliliği, uyarı 1 gün önce",
        "Sıra: önce gelen önce; yönetici öne alabilir",
        "Kısmi rezervasyon ve eksik miktar",
        "Düşme nedeni: süre, kayıp, iptal",
        "Rapor: rezerve değer, en eski rezervasyon",
      ] },
      { baslik: "Sayım", maddeler: [
        "Depo ya da raf seçerek sayım listesi",
        "Barkod / kod ile sayım (mobil)",
        "Fark listesi, onay, düzeltme hareketi",
        "Sayım sırasında hareket kilidi (isteğe bağlı)",
      ] },
    ],
  },
  satinalma: {
    ad: "Satınalma",
    ozet: "İhtiyaçtan mal kabule.",
    bag: "Stok (kritik, yolda, giriş) · Satış (eksikli sipariş) · Cari (tedarikçi) · Ön muhasebe (alış faturası, ödeme)",
    adim: "3 · Siparişe çevirme",
    menu: ["Öneriler","Tedarikçi teklifleri","Siparişler","Mal kabul","Tedarikçiler"],
    kartlar: [
      { baslik: "Öneri", maddeler: [
        "Kaynak: eksikli sipariş, kritik stok, elle (elle talep: talep eden rol · kişi · gerekçe, rol yöneticisi onaylar · 11-07)",
        "Masraf yeri ya da proje (11-07)",
        "Tedarikçiye göre grupla",
        "Önerilen miktar: eksik + kritik + sipariş miktarı",
        "Son alış fiyatı ve termin",
      ] },
      { baslik: "Tedarikçi teklifi", maddeler: [
        "Birden çok tedarikçiye aynı liste",
        "Gelen fiyatları yan yana karşılaştır",
        "Para birimi, termin, ödeme koşulu",
        "Kazanan → satınalma siparişi",
        "Tedarikçi fiyat listesi: ürün × tedarikçi, miktar kademeli fiyat, tedarik süresi (gün) · siparişte kendiliğinden seçilir (11-07 · Odoo kıyası)",
        "Çerçeve sözleşme: yıllık anlaşmalı fiyat ve miktar, siparişler ondan düşer (11-07 · Odoo kıyası)",
      ] },
      { baslik: "Sipariş", maddeler: [
        "SA no, tedarikçi, para birimi, kur",
        "Satır: ürün, miktar, fiyat, iskonto, termin",
        "Bağlı satış siparişi (hangi müşteri için)",
        "Durum: verildi, kısmi kabul, tamamlandı",
        "Tedarikçiye PDF / e-posta",
      ] },
      { baslik: "Mal kabul", maddeler: [
        "Siparişten seçerek kabul (kısmi)",
        "Depo ve raf",
        "Eksik, fazla, hasarlı",
        "Seri no girişi",
        "Bekleyen rezervasyon önce dolar",
        "Alış faturasıyla eşleme → ön muhasebe · fatura miktarı kabul edilen miktara göre denetlenir, sipariş miktarına göre değil (11-07 · Odoo kıyası)",
        "Uygunsuzluk kaydı: hasarlı/yanlış satırdan, tedarikçi cevabı, kapanış (11-07 · BELGE NCR v1)",
        "Uygunsuzluk kararı: olduğu gibi kullan · yeniden işle · tedarikçiye iade · hurda; karar veren ve gerekçe (11-07 · repo: quality-nonconformance)",
        "Düzeltici faaliyet (DÖF): tekrar eden uygunsuzlukta tedarikçiden kök neden ve önlem istenir, son tarih, etkinlik kontrolü (11-07)",
        "Giriş kontrol sıklığı tedarikçi karnesine göre: sorunsuz tedarikçide azalır, sorunlu tedarikçide artar (11-07)",
      ] },
    ],
  },
  muhasebe: {
    ad: "Ön muhasebe",
    ozet: "Fatura, tahsilat, ödeme, kasa, banka, çek-senet, cari hesap. Resmi defter değil; muhasebeciye aktarılır.",
    bag: "Satış (satış faturası, avans) · Satınalma (alış faturası, ödeme) · Cari (bakiye, risk) · Stok (maliyet)",
    adim: "4 · Ön muhasebe + e-Fatura",
    menu: ["Faturalar","Tahsilat","Ödeme","Kasa","Banka","Çek-senet","Masraflar","Raporlar","Aktarım"],
    kartlar: [
      { baslik: "Fatura", maddeler: [
        "Satış: siparişten / irsaliyeden / serbest",
        "Alış: satınalmadan, mal kabulle eşleme",
        "e-Fatura · e-Arşiv · e-İrsaliye (entegratör üzerinden)",
        "KDV oranları, tevkifat, istisna kodu",
        "Döviz faturası, TL karşılığı, kur günü",
        "İade faturası, iptal (GİB kuralına göre)",
        "Dönem kilidi: kapanan ay değiştirilemez, düzeltme ters kayıtla (11-07 · repo: accounting)",
        "Vergi kuralı cariden: ihracat (KDV istisnası), tevkifatlı iş, yurt içi; satırda elle seçilmez (11-07)",
      ] },
      { baslik: "Tahsilat ve ödeme", maddeler: [
        "Nakit, havale/EFT, kredi kartı, çek, senet",
        "Faturaya kapama (FIFO ya da seçerek)",
        "Avans: siparişe bağlı, faturada mahsup",
        "Kur farkı faturası (döviz cari)",
        "Vadesi geçen listesi, hatırlatma e-postası",
        "Sanal POS tahsilatı (site ödeme ile ortak)",
      ] },
      { baslik: "Kasa ve banka", maddeler: [
        "Kasa hesapları (TL, USD, EUR)",
        "Banka hesapları, IBAN",
        "Banka hareketi içe aktar (Excel / MT940)",
        "Eşleme: hareket ↔ tahsilat / ödeme",
        "Virman",
        "Gün sonu bakiye",
      ] },
      { baslik: "Çek ve senet", maddeler: [
        "Portföy: alınan, verilen",
        "Durum: portföyde, ciro, tahsile, teminat, karşılıksız",
        "Vade takvimi",
        "Ciro zinciri",
      ] },
      { baslik: "Masraf", maddeler: [
        "Kategori (kira, yakıt, nakliye, montaj)",
        "Projeye ve teklife bağlama → proje kârlılığı",
        "Fiş / fatura fotoğrafı",
        "KDV indirimi",
      ] },
      { baslik: "Raporlar", maddeler: [
        "Cari ekstre, yaşlandırma (0-30-60-90+)",
        "Nakit akışı: beklenen tahsilat ve ödeme",
        "KDV özeti (aylık)",
        "Proje kârlılığı: satış − alış − masraf",
        "Kur farkı özeti",
      ] },
      { baslik: "Aktarım", maddeler: [
        "Muhasebe programına: Logo, Mikro, Luca, Netsis (Excel / XML)",
        "Hesap planı eşleme (120, 320, 600, 153…)",
        "Dönem kilidi: aktarılan ay değiştirilemez",
        "Muhasebeci kullanıcısı (salt okunur + aktarım)",
      ] },
    ],
  },
  katalog: {
    ad: "Katalog",
    ozet: "Ürün, teknik alan, fiyat. Kurulu: Ürünler, Ürün formu, Teknik alanlar, Fiyatlar.",
    bag: "Satış (teklif satırı) · Stok (miktar) · Satınalma (son alış) · Site (vitrin)",
    adim: "1 · İlk gerçek teklif (Setler)",
    menu: ["Ürünler","Seriler","Teknik alanlar","Fiyat listeleri","Markalar"],
    kartlar: [
      { baslik: "Ürün ilişkileri", maddeler: [
        "Bağ türleri: aksesuar · alternatif · yedek parça · set bileşeni (miktarıyla)",
        "Teklifte: set ürün açılır, eksik aksesuar uyarısı (gönderim öncesi kontrol)",
        "Ürün kartında İlişkiler sekmesi; Excel ile toplu bağ",
        "Canlıda UnoPim association types ile 1:1 (surec/unopim-esleme-2026-11-05.md)",
      ] },
      { baslik: "Ölçü birimleri", maddeler: [
        "Ölçü aileleri: debi (m³/h · l/s · CFM), basınç (Pa · mbar), ses (dB(A)), güç (W · kW), boyut (mm)",
        "Teknik alan birimi bu tablodan seçilir; EN sayfada çevrim",
        "Teklif satırı birimi: adet · m · m² · takım",
        "Canlıda UnoPim measurement ile 1:1",
      ] },
      { baslik: "Eksik derinlik", maddeler: [
        "Fiyat listesi birden çok: perakende, bayi, proje",
        "Liste para birimi ve geçerlilik tarihi",
        "Ürün birimi ve dönüşüm (adet ↔ koli, m ↔ top)",
        "Barkod",
        "Alış fiyatı ve tedarikçi (ürün kartında)",
        "Ürün seti / paket (davlumbaz + fan + ızgara)",
      ] },
    ],
  },
  servis: {
    ad: "Servis",
    ozet: "Montaj ve servis: cihaz parkından hakedişe.",
    bag: "Cari (müşteri) · Satış (siparişten cihaz) · Stok (parça) · Ön muhasebe (hakediş faturası)",
    adim: "4 · Montaj ve servis (ilk sürümde)",
    menu: ["Bugünkü işler","İş emirleri","Planlama","Cihaz parkı","Bakım sözleşmeleri","Hakediş"],
    kartlar: [
      { baslik: "Cihaz parkı", maddeler: [
        "Tekliften/siparişten kurulan cihaz",
        "Seri no, konum, garanti bitişi",
        "Cihaz QR: müşteri okutur servis çağırır",
      ] },
      { baslik: "Bakım sözleşmesi", maddeler: [
        "Cihaz × periyot × bakım adedi",
        "Periyodik bakım teklifi",
        "Geçerlilik (ay), yenileme",
      ] },
      { baslik: "Planlama", maddeler: [
        "Takvim: teknisyen, ekip",
        "İş emrini sürükle-ata",
        "Yol tarifi",
      ] },
      { baslik: "İş emri", maddeler: [
        "Yapılan iş, kullanılan parça (stoktan düşer)",
        "Fotoğraf, müşteri imzası",
        "Çevrimdışı çalışır",
      ] },
      { baslik: "Hakediş", maddeler: [
        "Yapılan işlerden fatura",
        "Sözleşmeye göre",
      ] },
    ],
  },
  uretim: {
    ad: "Üretim",
    ozet: "Fason öncelikli: talep → stoktan / iç / fason → fasona malzeme sevki → kabul → maliyet.",
    bag: "Satış (tekliften/siparişten talep, set ürün ağacı) · Stok (malzeme, kabul) · Satınalma (fason sipariş) · Ön muhasebe (maliyet)",
    adim: "3 · Siparişe çevirme ile birlikte",
    menu: ["Üretim talepleri","Fason siparişler","Malzeme sevki","Kabul","Maliyet"],
    kartlar: [
      { baslik: "Talep", maddeler: [
        "Tekliften/siparişten doğar; set ürün ağacı açılır",
        "Satır başına karar: stoktan · iç üretim · fason",
      ] },
      { baslik: "Fason sipariş", maddeler: [
        "Fasoncu cari, termin, fiyat",
        "Fasona gönderilen malzeme listesi",
      ] },
      { baslik: "Kabul ve maliyet", maddeler: [
        "Kabul miktarı, fire",
        "Gerçekleşen maliyet → ürün maliyeti",
      ] },
    ],
  },
} as const satisfies Record<string, ModulPlani>

export type PlanModulKimligi = keyof typeof MODUL_PLANI

/** Sayfa kimliğinin modülü: sekiz plan modülü ve planı olmayan Mağaza (prototipte `site-siparisler` Mağaza modülünde, `VHModulPlan` kaydı yok). */
export type SayfaModulKimligi = PlanModulKimligi | 'magaza'

export interface PlanSayfasi {
  readonly modul: SayfaModulKimligi
  /** Prototipteki Türkçe ad (yedek); görünen ad sözlükte `pn.<kimlik>`. */
  readonly ad: string
  /** Planda ilgili kart başlığı (PI-5); yoksa modülün bütün kartları gösterilir. */
  readonly ilgili: string | null
}

/** Henüz kurulmamış sayfa kimlikleri (PM-1 `SAYFA` 58 + panel sayfaları + TSR-285 dokuzu). Sayfa kurulunca satırı SİLİNİR (PM-3). */
export const PLAN_SAYFALARI = {
  "s-rapor": { modul: "satis", ad: "Satış özeti", ilgili: "Satış özeti" },
  "c-ekstre": { modul: "cari", ad: "Cari ekstresi", ilgili: "Cari ekstresi" },
  "c-ayarlar": { modul: "cari", ad: "Cari ayarları", ilgili: "Cari ayarları" },
  "c-takip": { modul: "cari", ad: "Tahsilat takibi", ilgili: null },
  "st-rapor": { modul: "stok", ad: "Stok raporları", ilgili: "Stok raporları" },
  "st-ayarlar": { modul: "stok", ad: "Stok ayarları", ilgili: "Stok ayarları" },
  "sa-ayarlar": { modul: "satinalma", ad: "Satınalma ayarları", ilgili: "Satınalma ayarları" },
  "sv-ayarlar": { modul: "servis", ad: "Servis ayarları", ilgili: "Servis ayarları" },
  "ur-ayarlar": { modul: "uretim", ad: "Üretim ayarları", ilgili: "Üretim ayarları" },
  "mu-ayarlar": { modul: "muhasebe", ad: "Muhasebe ayarları", ilgili: "Muhasebe ayarları" },
  "k-iliski": { modul: "katalog", ad: "Ürün ilişkileri", ilgili: "Ürün ilişkileri" },
  "k-birim": { modul: "katalog", ad: "Ölçü birimleri", ilgili: "Ölçü birimleri" },
  takip: { modul: "satis", ad: "Takip", ilgili: "Takip" },
  // TSR-285: prototip moduller.js menüsünde olup bu planda olmayan dokuz kimlik (prototip SAYFA tablosunda satırı yoktur: orada kurulu sayfadır, burada kurulmadığı için iskelettir). Ad: prototip sözlüğü (pn.<kimlik>); ilgili kart: modül planındaki en yakın başlık, yoksa null (modülün bütün kartları).
  firsatlar: { modul: "satis", ad: "Fırsatlar", ilgili: null },
  talepler: { modul: "satis", ad: "Talepler", ilgili: "Talep" },
  teklifler: { modul: "satis", ad: "Teklifler", ilgili: "Teklif başlığı" },
  siparisler: { modul: "satis", ad: "Siparişler", ilgili: "Sipariş" },
  projeler: { modul: "satis", ad: "Projeler", ilgili: null },
  "teklif-urunleri": { modul: "satis", ad: "Teklif ürünleri", ilgili: null },
  // TSR-285 düzeltme: prototip moduller.js menü satırı `ay-satis` ("Satış ayarları", 13/ayar grubu); teklif, PDF ve koşul prototipte onun sekmeleridir (`AYAR_SEKMELERI`).
  "ay-satis": { modul: "satis", ad: "Satış ayarları", ilgili: null },
  "ay-teklif": { modul: "satis", ad: "Teklif ayarları", ilgili: null },
  "ay-pdf": { modul: "satis", ad: "Teklif PDF", ilgili: null },
  "ay-kosul": { modul: "satis", ad: "Koşul kütüphanesi", ilgili: null },
  "ay-numara": { modul: "satis", ad: "Numara biçimleri", ilgili: null },
  "ay-eposta": { modul: "satis", ad: "E-posta şablonları", ilgili: null },
  "ay-onay-kural": { modul: "satis", ad: "Onay kuralları", ilgili: "Revizyon ve onay" },
  "ay-ortak": { modul: "satis", ad: "Ortak listeler", ilgili: null },
  kisiler: { modul: "cari", ad: "Kişiler", ilgili: null },
  mutabakat: { modul: "cari", ad: "Mutabakat", ilgili: null },
  urunler: { modul: "katalog", ad: "Ürünler", ilgili: null },
  seriler: { modul: "katalog", ad: "Seriler", ilgili: null },
  "site-siparisler": { modul: "magaza", ad: "Site siparişleri", ilgili: null },
  markalar: { modul: "magaza", ad: "Markalar", ilgili: null },
  yazilar: { modul: "magaza", ad: "Yazılar", ilgili: null },
  gorseller: { modul: "magaza", ad: "Görseller", ilgili: null },
  sayfalar: { modul: "magaza", ad: "Sayfalar", ilgili: null },
  menuler: { modul: "magaza", ad: "Menüler", ilgili: null },
  anasayfa: { modul: "magaza", ad: "Ana sayfa", ilgili: null },
  rehberler: { modul: "magaza", ad: "Bilgi Merkezi", ilgili: null },
  "site-bilgi": { modul: "magaza", ad: "Site bilgileri", ilgili: null },
  "site-yonlendirme": { modul: "magaza", ad: "Yönlendirmeler", ilgili: null },
  gorunum: { modul: "magaza", ad: "Site görünümü", ilgili: null },
  "site-urunler": { modul: "magaza", ad: "Sitede ürünler", ilgili: null },
  "site-siparis-durum": { modul: "magaza", ad: "Sipariş durumu", ilgili: null },
  "site-iadeler": { modul: "magaza", ad: "İadeler", ilgili: null },
  "site-kuponlar": { modul: "magaza", ad: "Kuponlar", ilgili: null },
  "site-kullanicilar": { modul: "magaza", ad: "Site üyeleri", ilgili: null },
  "site-sepetler": { modul: "magaza", ad: "Yarım kalan sepetler", ilgili: null },
  // STS-128: Panel › Kullanıcılar (personel ve roller, STS-126). Prototip VHModulPlan'da menü satırı yoktur (ekran `panel-kullanicilar` sayfası); satır Mağaza ayar grubuna konur, sözlük adı `pn.kullanicilar`.
  kullanicilar: { modul: "magaza", ad: "Kullanıcılar", ilgili: null },
  "site-satis": { modul: "magaza", ad: "Ödeme ve kargo", ilgili: null },
  "site-yasal": { modul: "magaza", ad: "Yasal ve arama motoru", ilgili: null },
  "site-bayi": { modul: "magaza", ad: "Bayi koşulları", ilgili: null },
  "site-seo": { modul: "magaza", ad: "Arama motoru", ilgili: null },
  fiyatlar: { modul: "katalog", ad: "Fiyat listeleri", ilgili: null },
  teknik: { modul: "katalog", ad: "Teknik alanlar", ilgili: null },
  "st-urun-stok": { modul: "stok", ad: "Ürün stokları", ilgili: "Ürün stoğu" },
  "st-hareket": { modul: "stok", ad: "Hareketler", ilgili: "Hareket" },
  "st-rezervasyon": { modul: "stok", ad: "Rezervasyonlar", ilgili: "Rezervasyon" },
  "st-sayim": { modul: "stok", ad: "Sayım", ilgili: "Sayım" },
  "st-transfer": { modul: "stok", ad: "Transfer", ilgili: null },
  "st-ek-maliyet": { modul: "stok", ad: "Ek maliyet dağıtımı", ilgili: null },
  "st-sevkiyat": { modul: "stok", ad: "Sevkiyat", ilgili: null },
  "st-depolar": { modul: "stok", ad: "Depolar", ilgili: null },
  "sa-oneri": { modul: "satinalma", ad: "Malzeme planı", ilgili: "Öneri" },
  "sa-tedarikci-teklif": { modul: "satinalma", ad: "Tedarikçi teklifleri", ilgili: "Tedarikçi teklifi" },
  "sa-siparis": { modul: "satinalma", ad: "Siparişler", ilgili: "Sipariş" },
  "sa-cerceve": { modul: "satinalma", ad: "Çerçeve sözleşmeler", ilgili: "Tedarikçi teklifi" },
  "sa-mal-kabul": { modul: "satinalma", ad: "Mal kabul", ilgili: "Mal kabul" },
  "sa-tedarikciler": { modul: "satinalma", ad: "Tedarikçiler", ilgili: null },
  // TSR-285 düzeltme: prototip moduller.js menüsünde olup canlı planda olmayan on bir kimlik (satır numaraları `modul-plan.test.ts` PROTOTIP_MENU yorumunda).
  "st-irsaliye": { modul: "satis", ad: "İrsaliyeler", ilgili: null },
  yerler: { modul: "satis", ad: "Yerler", ilgili: null },
  "bayi-basvuru": { modul: "cari", ad: "Bayi başvuruları", ilgili: null },
  cariler: { modul: "cari", ad: "Cariler", ilgili: "Cari kart" },
  "sv-talepler": { modul: "servis", ad: "Destek talepleri", ilgili: null },
  "mu-alis": { modul: "muhasebe", ad: "Alış faturaları", ilgili: "Fatura" },
  "mu-gelen": { modul: "muhasebe", ad: "Gelen e-faturalar", ilgili: "Fatura" },
  "mu-acilis": { modul: "muhasebe", ad: "Açılış faturaları", ilgili: "Fatura" },
  "mu-butce": { modul: "muhasebe", ad: "Bütçe", ilgili: null },
  "mu-kdv": { modul: "muhasebe", ad: "KDV ön hazırlığı", ilgili: "Raporlar" },
  "mu-butce-rapor": { modul: "muhasebe", ad: "Bütçe-Gerçekleşen", ilgili: "Raporlar" },
  // Ayarlar şeridinin ilk grubu (prototip `ayarGenel`): Firma bilgileri kurulu sayfadır (`ayarlar/firma`, KURULU_SAYFALAR); sözlük adı `pn.firma`.
  firma: { modul: "magaza", ad: "Firma bilgileri", ilgili: null },
  "sv-bugun": { modul: "servis", ad: "Bugünkü işler", ilgili: "İş emri" },
  "sv-is-emri": { modul: "servis", ad: "İş emirleri", ilgili: "İş emri" },
  "sv-planlama": { modul: "servis", ad: "Servis planı", ilgili: "Planlama" },
  "sv-cihaz": { modul: "servis", ad: "Cihaz parkı", ilgili: "Cihaz parkı" },
  "sv-sozlesme": { modul: "servis", ad: "Bakım sözleşmeleri", ilgili: "Bakım sözleşmesi" },
  "sv-hakedis": { modul: "servis", ad: "Hakediş", ilgili: "Hakediş" },
  "ur-talep": { modul: "uretim", ad: "Üretim talepleri", ilgili: "Talep" },
  "ur-fason": { modul: "uretim", ad: "Fason siparişler", ilgili: "Fason sipariş" },
  "ur-sevk": { modul: "uretim", ad: "Malzeme sevki", ilgili: "Fason sipariş" },
  "ur-kabul": { modul: "uretim", ad: "Kabul", ilgili: "Kabul ve maliyet" },
  "ur-maliyet": { modul: "uretim", ad: "Maliyet", ilgili: "Kabul ve maliyet" },
  "mu-fatura": { modul: "muhasebe", ad: "Faturalar", ilgili: "Fatura" },
  "mu-tahsilat": { modul: "muhasebe", ad: "Tahsilat", ilgili: "Tahsilat ve ödeme" },
  "mu-odeme": { modul: "muhasebe", ad: "Ödeme", ilgili: "Tahsilat ve ödeme" },
  "mu-odeme-kosul": { modul: "muhasebe", ad: "Ödeme koşulları", ilgili: "Tahsilat ve ödeme" },
  "mu-esles-kural": { modul: "muhasebe", ad: "Eşleştirme kuralları", ilgili: "Kasa ve banka" },
  "mu-kasa": { modul: "muhasebe", ad: "Kasa", ilgili: "Kasa ve banka" },
  "mu-banka": { modul: "muhasebe", ad: "Banka", ilgili: "Kasa ve banka" },
  "mu-cek": { modul: "muhasebe", ad: "Çek-senet", ilgili: "Çek ve senet" },
  "mu-masraf": { modul: "muhasebe", ad: "Masraflar", ilgili: "Masraf" },
  "mu-raporlar": { modul: "muhasebe", ad: "Raporlar", ilgili: "Raporlar" },
  "mu-aktarim": { modul: "muhasebe", ad: "Aktarım", ilgili: "Aktarım" },
} as const satisfies Record<string, PlanSayfasi>

export type PlanSayfaKimligi = keyof typeof PLAN_SAYFALARI

export interface PanelMenuGrubu {
  /** Ara başlığın sözlük anahtarı (`pn.g-...`). */
  readonly baslik: string
  readonly sayfalar: readonly PlanSayfaKimligi[]
}

export interface PanelMenuModulu {
  readonly kimlik: SayfaModulKimligi
  /** Modül adının sözlük anahtarı (`pn.g-...`). */
  readonly ad: string
  readonly gruplar: readonly PanelMenuGrubu[]
}

/**
 * Modül menüsü: prototip `moduller.js` `MODULLER` (satır 8-35) modül içi grup ve madde sırası; modül SIRASI `SIRA` dizisindendir (satır 38,
 * `mh` hariç: Müşteri hizmetleri firma ayarına bağlı, canlıda ayarı yok). Planlanan ve kurulu sayfaların hepsi. Her modülde dört grup:
 * İşler · Kayıtlar · Raporlar · Ayarlar (boş grup yok). Ayarlar şeridi modülü bu listeden TÜRER (`menu.ts`; satır 77-82): ayrı kopya veri yoktur.
 */
export const PANEL_MENUSU: readonly PanelMenuModulu[] = [
  {
    kimlik: "satis",
    ad: "pn.g-satis",
    gruplar: [
      { baslik: "pn.g-isler", sayfalar: ["takip","firsatlar","talepler","teklifler","siparisler","st-irsaliye","mu-fatura","mu-tahsilat"] },
      { baslik: "pn.g-kayitlar", sayfalar: ["projeler","yerler","teklif-urunleri"] },
      { baslik: "pn.g-s-rapor", sayfalar: ["s-rapor"] },
      { baslik: "pn.g-ayar-s", sayfalar: ["ay-satis"] },
    ],
  },
  {
    kimlik: "satinalma",
    ad: "pn.g-satinalma",
    gruplar: [
      { baslik: "pn.g-sa-is", sayfalar: ["sa-oneri","sa-tedarikci-teklif","sa-siparis","sa-cerceve","sa-mal-kabul"] },
      { baslik: "pn.g-sa-kayit", sayfalar: ["sa-tedarikciler"] },
      { baslik: "pn.g-sa-ayar", sayfalar: ["sa-ayarlar"] },
    ],
  },
  {
    kimlik: "stok",
    ad: "pn.g-stok",
    gruplar: [
      { baslik: "pn.g-st-is", sayfalar: ["st-urun-stok","st-hareket","st-rezervasyon","st-sayim","st-transfer","st-ek-maliyet","st-sevkiyat"] },
      { baslik: "pn.g-st-kayit", sayfalar: ["st-depolar"] },
      { baslik: "pn.g-st-rapor", sayfalar: ["st-rapor"] },
      { baslik: "pn.g-st-ayar", sayfalar: ["st-ayarlar"] },
    ],
  },
  {
    kimlik: "uretim",
    ad: "pn.g-uretim",
    gruplar: [
      { baslik: "pn.g-ur-is", sayfalar: ["ur-talep","ur-fason","ur-sevk","ur-kabul"] },
      { baslik: "pn.g-ur-rapor", sayfalar: ["ur-maliyet"] },
      { baslik: "pn.g-ur-ayar", sayfalar: ["ur-ayarlar"] },
    ],
  },
  {
    kimlik: "servis",
    ad: "pn.g-servis",
    gruplar: [
      { baslik: "pn.g-sv-is", sayfalar: ["sv-bugun","sv-talepler","sv-is-emri","sv-planlama"] },
      { baslik: "pn.g-sv-kayit", sayfalar: ["sv-cihaz","sv-sozlesme"] },
      { baslik: "pn.g-sv-rapor", sayfalar: ["sv-hakedis"] },
      { baslik: "pn.g-sv-ayar", sayfalar: ["sv-ayarlar"] },
    ],
  },
  {
    kimlik: "cari",
    ad: "pn.g-cari",
    gruplar: [
      { baslik: "pn.g-c-is", sayfalar: ["mutabakat","bayi-basvuru","c-takip"] },
      { baslik: "pn.g-c-kayit", sayfalar: ["cariler","kisiler"] },
      { baslik: "pn.g-c-rapor", sayfalar: ["c-ekstre"] },
      { baslik: "pn.g-c-ayar", sayfalar: ["c-ayarlar"] },
    ],
  },
  {
    kimlik: "katalog",
    ad: "pn.g-katalog",
    gruplar: [
      { baslik: "pn.g-k-kayit", sayfalar: ["urunler","seriler","fiyatlar"] },
      { baslik: "pn.g-ayar-k", sayfalar: ["teknik","k-iliski","k-birim"] },
    ],
  },
  {
    kimlik: "muhasebe",
    ad: "pn.g-muhasebe",
    gruplar: [
      { baslik: "pn.g-mu-is", sayfalar: ["mu-alis","mu-gelen","mu-odeme","mu-kasa","mu-banka","mu-cek","mu-masraf"] },
      { baslik: "pn.g-mu-kayit", sayfalar: ["mu-acilis","mu-butce"] },
      { baslik: "pn.g-mu-rapor", sayfalar: ["mu-raporlar","mu-kdv","mu-butce-rapor","mu-aktarim"] },
      { baslik: "pn.g-mu-ayar", sayfalar: ["mu-ayarlar","mu-odeme-kosul","mu-esles-kural"] },
    ],
  },
  {
    kimlik: "magaza",
    ad: "pn.g-site",
    gruplar: [
      { baslik: "pn.g-icerik", sayfalar: ["yazilar","gorseller","sayfalar","menuler","anasayfa","rehberler","site-bilgi","site-yonlendirme"] },
      { baslik: "pn.g-site-icerik", sayfalar: ["gorunum","markalar","site-urunler"] },
      { baslik: "pn.g-site-satis", sayfalar: ["site-siparisler","site-siparis-durum","site-iadeler","site-kuponlar","site-kullanicilar","site-sepetler"] },
      { baslik: "pn.g-ayar-m", sayfalar: ["site-satis","site-yasal","site-bayi","site-seo"] },
    ],
  },
]

/**
 * Ayarlar şeridinin ilk grubu (prototip `moduller.js` `ayarGenel`, satır 77): Firma bilgileri, Numara biçimleri, E-posta şablonları, Onay kuralları,
 * Ortak listeler, Kullanıcılar ve roller. Bu sayfalar hiçbir modülün menüsünde ikinci kez bulunmaz. Grup başlığı `pn.ag-firma`; Kullanıcılar satırının
 * adı prototipte `pn.kullanicilar-roller`dir (`menu.ts`).
 */
export const AYARLAR_GENEL: readonly PlanSayfaKimligi[] = ["firma","ay-numara","ay-eposta","ay-onay-kural","ay-ortak","kullanicilar"]

/**
 * Prototipte bir menü satırının SEKMESİ olan, kendi menü satırı olmayan ayar sayfaları (`moduller.js` satır 13: `s('ay-satis','ay-teklif')`; Teklif, Yazdır / PDF ve
 * Koşul kütüphanesi Satış ayarları sayfasının sekmeleri). Menüde satırı yoktur ama planlanan sayfalar dizininde ve `/panel/plan/<kimlik>` adresinde durur.
 */
export const AYAR_SEKMELERI: Readonly<Record<string, readonly PlanSayfaKimligi[]>> = {
  "ay-satis": ["ay-teklif","ay-pdf","ay-kosul"],
}

/**
 * Planlanan sayfalar dizininin modül sırası: prototip `moduller.js` `MODULLER` DİZİ sırası (satır 8-35; şerit sırası `SIRA`dan farklıdır) ve prototip
 * PanelIskelet `dizin` bu diziyi gezer: Satış, Cari, Stok, Satınalma, Servis, Üretim, Ön muhasebe, Mağaza, Ürün (`mh` hariç).
 */
export const DIZIN_SIRASI: readonly SayfaModulKimligi[] = ["satis","cari","stok","satinalma","servis","uretim","muhasebe","magaza","katalog"]

/**
 * Prototipte gerçek sayfası OLMAYAN (iskelete düşen) menü kimlikleri: `moduller.js` menüsünde `s(id)` hedefsiz çağrılanlar (satır 26; `katalog.js` satır 873
 * `plan: !hedef && !alti`). Öteki bütün maddelerin hedefi `katalog.js` satır 728 `rota` tablosunda gerçek şablondur (171 anahtar; menüdeki bütün hedefler tek tek doğrulandı).
 * Ölçüt "bizde kurulu mu" DEĞİL, "prototipte sayfası var mı": prototipte sayfası olup bizde henüz kurulmayan madde kendi grubunda (plan etiketli) kalır.
 */
export const PROTOTIP_ISKELET: ReadonlySet<PlanSayfaKimligi> = new Set<PlanSayfaKimligi>(["ur-talep","ur-fason","ur-sevk","ur-kabul","ur-maliyet","ur-ayarlar"])

/** Yakında grubunun sözlük anahtarı (`pn.g-yakinda`). */
export const YAKINDA_GRUBU = "pn.g-yakinda"

/**
 * Prototip `yakindaTopla` (`moduller.js` 65-67): iskelete düşen maddeler kendi gruplarından alınıp modülün SONUNA "Yakında" grubu olarak toplanır; boşalan grup düşer.
 * Rol görünürlüğü (satır 67): "Yakında" yalnız yöneticiye (super_admin, admin) çizilir, öteki roller iskelet maddesini hiç görmez; canlıda rol çözümü olmadığı için
 * (Dalga 2) herkes yönetici gibi tam listeyi görür.
 */
export function yakindaToplu(gruplar: readonly PanelMenuGrubu[]): PanelMenuGrubu[] {
  const yakinda: PlanSayfaKimligi[] = []
  const kalan = gruplar
    .map((g) => ({ baslik: g.baslik, sayfalar: g.sayfalar.filter((k) => (PROTOTIP_ISKELET.has(k) ? (yakinda.push(k), false) : true)) }))
    .filter((g) => g.sayfalar.length > 0)
  return yakinda.length > 0 ? [...kalan, { baslik: YAKINDA_GRUBU, sayfalar: yakinda }] : kalan
}
