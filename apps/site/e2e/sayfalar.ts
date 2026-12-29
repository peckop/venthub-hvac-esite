/**
 * Tarayıcı kapısının (a11y.e2e.ts, INV-YENI-SITE-A11Y-1) taradığı vitrin sayfaları — TEK KAYNAK (ALT-273).
 *
 * Anahtar: `app/` altındaki sayfa dosyasının rota şablonu; rota grupları `(…)` atılmış, `page.tsx` atılmış hâli
 * (`app/[lang]/(vitrin)/page.tsx` → `[lang]`). Değer: o şablonun taranacak somut adresleri, her dil için en az bir tane.
 *
 * Eşlik testi (sayfalar.test.ts, INV-YENI-SITE-A11Y-2) `app/**\/page.tsx` ile bu tabloyu karşılaştırır: vitrin sayfası eklenip buraya
 * girmezse ya da buradaki şablonun sayfası silinirse kırmızıdır. Panel sayfaları oturum ister; PANEL_GRUBU altındakiler tarayıcı
 * kapısının kapsamı dışındadır ve tabloya girmez.
 *
 * Bu dosya bağımlılıksızdır (Playwright içe aktarmaz), Vitest de okur.
 */

/** Tarayıcı kapısının kapsamı dışındaki rota grubu (oturum ister). */
export const PANEL_GRUBU = '(panel)'

/**
 * Panel ölçüm yolunun rota grubu (TSR-257 ek iş; ALTYAPI şeridine OPS izniyle tek seferlik dokunuldu). Üretimde 404 verir, yalnız yerelde ve
 * `VENTHUB_OLCUM_PANEL=1` ile açılır; tarayıcı kapısı taramaz. Dışarıda bırakma TAM rota listesiyledir (kalıp ya da önek yok): yeni bir
 * panel-olcum sayfası bu listeye girmeden eşlik testini (sayfalar.test.ts) kırar, listedeki her sayfanın üretim koşulu ve kapı çağrısı sınanır.
 */
export const PANEL_OLCUM_GRUBU = '(panel-olcum)'

/** Ölçüm yolunun rota şablonları (grup atılmış hâli); eşlik testi bu listeyle `(panel-olcum)` altındaki sayfaları birebir karşılaştırır. */
export const PANEL_OLCUM_SABLONLARI: readonly string[] = [
  '[lang]/panel-olcum',
  '[lang]/panel-olcum/ayarlar/firma',
  '[lang]/panel-olcum/ayarlar/odeme-kargo',
  '[lang]/panel-olcum/ayarlar/ortak-listeler',
  '[lang]/panel-olcum/ayarlar/site-bilgileri',
  '[lang]/panel-olcum/ayarlar/yasal',
  '[lang]/panel-olcum/arama-motoru',
  '[lang]/panel-olcum/fiyatlar',
  '[lang]/panel-olcum/gorseller',
  '[lang]/panel-olcum/iadeler',
  '[lang]/panel-olcum/katalog-icerigi/ana-sayfa',
  '[lang]/panel-olcum/katalog-icerigi/bilgi-merkezi',
  '[lang]/panel-olcum/kuponlar',
  '[lang]/panel-olcum/kullanicilar',
  '[lang]/panel-olcum/markalar',
  '[lang]/panel-olcum/plan',
  '[lang]/panel-olcum/plan/[kimlik]',
  '[lang]/panel-olcum/sayfalar',
  '[lang]/panel-olcum/site-siparisleri',
  '[lang]/panel-olcum/talepler',
  '[lang]/panel-olcum/teknik-alanlar',
  '[lang]/panel-olcum/urun-iliskileri',
  '[lang]/panel-olcum/urunler',
  '[lang]/panel-olcum/urunler/[kod]',
  '[lang]/panel-olcum/urunler/ice-aktar',
  '[lang]/panel-olcum/uyeler',
  '[lang]/panel-olcum/yazilar',
  '[lang]/panel-olcum/yetkisiz',
]

/**
 * Hesabım ölçüm yolunun rota grubu (STS-58): panel ölçüm yoluyla AYNI üç kilitli kapı, üretimde 404, örnek veri; tarayıcı kapısı taramaz. Dışarıda bırakma TAM rota listesiyledir.
 */
export const HESAP_OLCUM_GRUBU = '(hesap-olcum)'

/** Hesabım ölçüm yolunun rota şablonları (grup atılmış hâli); eşlik testi bu listeyle `(hesap-olcum)` altındaki sayfaları birebir karşılaştırır. */
export const HESAP_OLCUM_SABLONLARI: readonly string[] = [
  '[lang]/hesap-olcum/garanti-bos',
  '[lang]/hesap-olcum/garanti-dolu',
  '[lang]/hesap-olcum/iade-servis',
  '[lang]/hesap-olcum/siparisler',
]

/** Rota şablonu → taranacak somut adresler. Yeni vitrin sayfası eklenince buraya. */
export const VITRIN_SAYFALARI: Readonly<Record<string, readonly `/${string}`[]>> = {
  '[lang]': ['/tr', '/en'],
  // EN adresi dışarıda farklıdır; proxy içeride `hesap` klasörüne yazar (lib/rota/ic-yazim, ALT-320).
  '[lang]/hesap': ['/tr/hesap', '/en/account'],
  // URN-203 arama sonuç sayfası: sorgusuz adres "en az 2 karakter" durumunu çizer ve veritabanı OKUMAZ (aramaYap kısa sorguda yükleyiciyi çağırmaz),
  // bu yüzden DB'siz tarayıcı kapısı tarar. EN adresi dışarıda `search`; proxy içeride `arama` klasörüne yazar (lib/rota/ic-yazim, ALT-320).
  '[lang]/arama': ['/tr/arama', '/en/search'],
  // STS-45 teklif iste formu: sunucuda yalnız sabit metin ve il/sektör listesi çizilir, veritabanı OKUMAZ (ürün arama yalnız yazınca istemciden çağrılır).
  '[lang]/teklif-iste': ['/tr/teklif-iste', '/en/request-quote'],
  // URN-353 talep alındı sayfası (B11; eşlik testi satırı rotayla aynı PR'da ister). EN adresi dışarıda `request-quote/thank-you`.
  '[lang]/teklif-iste/[alt]': ['/tr/teklif-iste/tesekkurler', '/en/request-quote/thank-you'],
  // URN-353 sepet sayfası (Ürün isteği, eşlik testi satırı rotayla aynı PR'da ister). EN adresi dışarıda `cart`.
  '[lang]/sepet': ['/tr/sepet', '/en/cart'],
  // STS-78 sepet vazgeç sayfası (site eki kaydı `sepet-vazgec`, eşlik testi satırı rotayla aynı PR'da ister). EN adresi dışarıda `cart/unsubscribe`.
  '[lang]/sepet/vazgec': ['/tr/sepet/vazgec', '/en/cart/unsubscribe'],
  // URN-353 ödeme sayfası: sunucuda yalnız sözlük metni, adresler ve satış kipi çözülür (kip okuması hata ve belirsizlikte TEKLİF; DB'siz CI'da da çizilir,
  // sepet sayfasıyla aynı). Bugün kip kapalı: "teklifle çalışıyoruz" iletisi çizilir. EN adresi dışarıda `checkout`.
  '[lang]/odeme': ['/tr/odeme', '/en/checkout'],
  // URN-353 ödeme sonucu: sonuç sorguda gelir (`?durum=basarisiz`) ve bu liste sorgu taşıyamaz (adres şablonla eşlenir); sorgusuz adres ödeme
  // sayfasına YÖNLENİR (fail-closed), yani bu satırın taradığı sayfa ödeme sayfasıdır. Ret ekranının axe ölçümü `components/odeme/odeme-reddi.test.tsx`
  // içindedir. EN adresi dışarıda `checkout/result`; proxy içeride `odeme/sonuc` klasörüne yazar (lib/rota/ic-yazim, ALT-320).
  '[lang]/odeme/sonuc': ['/tr/odeme/sonuc', '/en/checkout/result'],
  // STS-52 (TSR-200) müşteri teklif onayı: belirteçli ve kişiye özel; veri sağlayıcısı bağlı olmadığından bugün her istekte `notFound()`
  // verir (VERI_ISTEYEN_SABLONLAR: eşlik tablosunda kalır, taranmaz). Sağlayıcı bağlanınca şablon oradan çıkar ve sahte tohumlu belirteçli adres taranır.
  // Görünümün axe ölçümü `components/teklif-onay` testlerindedir. EN adresi dışarıda `quote`; proxy içeride `teklif` klasörüne yazar.
  '[lang]/teklif/[no]': ['/tr/teklif/TK-0000', '/en/quote/TK-0000'],
  // STS-57 giriş ekranları: sunucuda yalnız sabit metin çizilir, veritabanı OKUMAZ (eylemler yer tutucu, kurtarma işareti yok → şifre yenile "süresi dolmuş" hâlini çizer). İki dilde aynı adres.
  '[lang]/auth/login': ['/tr/auth/login', '/en/auth/login'],
  '[lang]/auth/register': ['/tr/auth/register', '/en/auth/register'],
  '[lang]/auth/forgot-password': ['/tr/auth/forgot-password', '/en/auth/forgot-password'],
  '[lang]/auth/reset-password': ['/tr/auth/reset-password', '/en/auth/reset-password'],
  // ALT-471 hesap seçimi: oturum şartı (oturumsuz istek girişe yönlenir) ve liste veritabanından okunur; bu yüzden VERI_ISTEYEN_SABLONLAR'dadır
  // (eşlik tablosunda kalır, taranmaz). Görünümün axe ölçümü `auth/hesap-sec/hesap-sec.test.tsx` içindedir. İki dilde aynı adres.
  '[lang]/auth/hesap-sec': ['/tr/auth/hesap-sec', '/en/auth/hesap-sec'],
  // Yasal sayfalar (URN-208): DB okumaz, tarayıcı kapısı tarar. EN adresi iç yazımla aynı klasöre gelir.
  '[lang]/yasal/kvkk': ['/tr/yasal/kvkk', '/en/legal/privacy-notice'],
  '[lang]/yasal/gizlilik': ['/tr/yasal/gizlilik', '/en/legal/privacy-policy'],
  '[lang]/yasal/cerez': ['/tr/yasal/cerez', '/en/legal/cookies'],
  '[lang]/yasal/kullanim-kosullari': ['/tr/yasal/kullanim-kosullari', '/en/legal/terms-of-use'],
  '[lang]/yasal/iade': ['/tr/yasal/iade', '/en/legal/returns'],
  // TSR-202: destek grubu (garanti ve teslimat); prototipte `gr: 'destek'`, aynı yasal şablon.
  '[lang]/yasal/garanti': ['/tr/yasal/garanti', '/en/legal/warranty'],
  '[lang]/yasal/teslimat': ['/tr/yasal/teslimat', '/en/legal/delivery'],
  // URN-189 D0: ürünler ve uygulama alanları (kategori, uygulama alanı). Adresler rota tablosundan (lib/rota) seçilmiş gerçek kayıtlardır.
  // URN-189 ürünler kökü (OPS-754, ALTYAPI izni): kök kategoriler kartları. Adresler rota tablosunun kök kaydı (`kok.urunler`).
  '[lang]/[bolum]': ['/tr/urunler', '/en/products'],
  '[lang]/[bolum]/[slug]': [
    '/tr/urunler/konut-havalandirma-urunleri',
    '/en/products/residential-ventilation-products',
    '/tr/uygulama-alanlari/banyo-havalandirmasi',
    '/en/applications/bathroom-ventilation',
  ],
}

/**
 * Veritabanı okuyan vitrin şablonları: eşlik testine girer ama DB'siz tarayıcı kapısı TARAMAZ. Tarayıcı işi yalnız
 * sahte Supabase değişkeniyle (127.0.0.1, ALT-290) derler ve çalışır, veritabanına ulaşamaz; bu sayfalar orada önceden üretilmez (katalog okunamıyor) ve 404 verir, taramanın
 * "HTTP 200" şartı yeşil olamaz. Gölge DB'li tarayıcı işi gelince şablon buradan çıkarılır ve axe kapsamına girer
 * (o güne kadar bu sayfaların kontrast ve a11y ölçümü YOKTUR).
 *
 * Bu sayfaların axe ölçümünü bugün HİÇBİR kapı yapmıyor. Ölçecek olan: URN-189 içerik dilimleri (D1-D4), gölge tohumlu CI.
 * D0 iskeleti yalnız başlık çizer; ölçülecek içerik D1-D4 ile gelir, tarayıcı işi gölge DB'yi tohumlayıp derlediğinde şablon
 * VERI_ISTEYEN_SABLONLAR'dan çıkarılır. `VITRIN_SAYFALARI['[lang]/[bolum]/[slug]']` altındaki 4 adres rota tablosundan seçilmiş
 * gerçek kayıtlardır; veri geldiğinde ilk taranacak adresler bunlardır.
 */
export const VERI_ISTEYEN_SABLONLAR: readonly string[] = ['[lang]/[bolum]', '[lang]/[bolum]/[slug]', '[lang]/teklif/[no]', '[lang]/auth/hesap-sec']

/**
 * Her zaman 404 veren yakalayıcı şablonlar (TSR-157, OPS izni 22 Aralık): sayfası `notFound()` çağırır, taranacak 200 yanıtı yoktur
 * (taramanın "HTTP 200" şartı yeşil olamaz), bu yüzden `VITRIN_SAYFALARI`'na ve taramaya girmez. Eşlik testi yine kapalıdır:
 * `VITRIN_SAYFALARI ∪ HER_ZAMAN_404 = app sayfaları`, yani yeni sayfa bu iki listeden birine girmeden birleşemez. Listedeki
 * her şablonun sayfası `app/` altında olmalı ve `VITRIN_SAYFALARI`'nda bulunmamalıdır (sayfalar.test.ts). Gövdenin `notFound()`
 * olarak kaldığını `[...yakala]/yakala.test.tsx` kilitler. NOT: 404 gövdesinin axe ölçümü bugün HİÇBİR kapıda yapılmıyor
 * (404 yanıtı taranmaz); tarayıcı kapısı 404 bekleyen adres taramayı öğrenince `/tr/a/b/c` ilk adres olur.
 */
export const HER_ZAMAN_404_SABLONLARI: readonly string[] = ['[lang]/[...yakala]']

/** Taranacak bütün adresler (dil önekli); veritabanı isteyen şablonlar hariç. */
export const SAYFALAR: readonly `/${string}`[] = Object.entries(VITRIN_SAYFALARI)
  .filter(([sablon]) => !VERI_ISTEYEN_SABLONLAR.includes(sablon))
  .flatMap(([, adresler]) => adresler)
