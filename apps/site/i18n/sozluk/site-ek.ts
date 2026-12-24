/**
 * Yeni sitenin KENDİ metinleri (ALT-261 Dalga 0, TSR-104): elle yazılır, üretilmez.
 *
 * Neden ayrı dosya: `tr.ts` ve `en.ts` ÜRETİLMİŞTİR (`scripts/sozluk-birlestir.mjs`, prototip sözlüklerinden). Elle
 * düzenlenmez: yeniden üretimde ezilir ve `kaynak-ozeti.json` sha256'sı tutmadığı için kapı kırmızı olur. Prototipte
 * bulunmayan, yalnız yeni sitenin yüzeylerine ait metin üretilmiş dosyaya giremez; buraya girer. `sozluk(dil)` ikisini
 * birleştirir (`i18n/index.ts`). Plan §2.7 tek `tr.json` + `en.json` yazar; bu ek, o tek sözlüğün üretilmeyen kısmıdır,
 * kullanıcı için ikisi tek sözlük gibi okunur.
 *
 * Kurallar (ölçen test: `i18n/site-ek.test.ts`):
 *  1. Anahtar üretilmiş sözlükte BULUNAMAZ. Çakışma derleme zamanında (`SITE_EK_CAKISMASI`) ve testte kırmızıdır;
 *     üretilmiş değer sessizce ezilmez.
 *  2. TR ve EN anahtar kümeleri eşit (derleme zamanı mührü `SITE_EK_PARITESI` ve test); boş ya da yalnız-boşluk değer yok.
 *  3. Önce üretilmiş sözlükte aranır: metin prototipte varsa orada durur ve çağıran o anahtara bağlanır; burada YALNIZ
 *     prototipte karşılığı olmayan metin durur. Ölçü: ek değer, üretilmiş sözlükte AYNI DİLDE başka bir anahtarın değeriyle
 *     aynıysa test kırmızıdır (ilk sürümde yedi kabuk metninin beşi böyle yinelenmişti: `pn.menu`, `pn.menu-kisa`,
 *     `pn.icerige-gec`, `tx.e_konumN`, `f.dil`; kabuk onlara bağlandı).
 *  4. Anahtarın öneki sahibi yüzeydir: `kabuk.*` (SiteShell ve PanelShell, tek kaynak `components/kabuk/metin.ts`).
 *     İstisna, adıyla: `js.esles-onay` ve `js.esles-onayla` DS kabuğunundur (`components/ds/shell/SiteShell.tsx`, telefonla
 *     tarama eşleşme onayı; TSR-105, I18-7). Sahipliği `i18n/site-ek.test.ts` `DS_SHELL_EKTE` listesi ve kaynakta kullanım
 *     ölçümüyle tutulur; öksüz kalırsa test kırmızıdır. `cerez.*` çerez bandınındır (`components/kabuk/cerez-bandi.tsx`,
 *     `CEREZ_EKTE` listesi).
 */

/** Kabuğun prototipte karşılığı olmayan iki erişilebilir adı (gezinme ve araç grubu). Kalan beşi `KABUK_ANAHTARLARI`'nda mevcut anahtara bağlı. */
export const trEk = {
  'kabuk.vitrinGezinme': 'Ana gezinme',
  'kabuk.panelAraclar': 'Araçlar',
  // Telefonla tarama eşleşme onayı (SiteShell, ?tara=1&es=...): kullanıcı onaylamadan kamera ve eşleşme başlamaz (TSR-105, I18-7).
  'js.esles-onay': 'Bu bağlantı telefonunuzun kamerasını bir eşleşme kanalına bağlamak istiyor. Yalnız bağlantıyı siz başlattıysanız devam edin.',
  'js.esles-onayla': 'Taramayı başlat',
  // Çerez bandı (TSR-105 Dalga 1): grup adları; açıklama metinleri mevzuat onayı bekliyor.
  'cerez.taslak-aciklama': 'TASLAK: Mevzuat metni bekleniyor',
  // Ana sayfa Bilgi Merkezi kartının konu etiketi (URN-212): `icerik_yazi.raf` kodunun görünen adı; prototipte metin veri dosyasındadır, sözlükte anahtarı yoktur.
  'ds.raf-verimlilik': 'Verimlilik',
  'ds.raf-konfor': 'Konfor',
  'ds.raf-guvenlik': 'Güvenlik',
  // Hesabım adres ve fatura bilgisi ekranları (STS-27): prototipte karşılığı olmayan metinler. `hesap.hata.*` hesabım
  // servislerinin hata kodlarının anahtarlarıdır (lib/hesap/ortak.ts `HESAP_HATA_ANAHTARLARI`), kullanıcıya ekranda gösterilir.
  'hesap.hata.oturum_yok': 'Hesabınızı görmek için giriş yapın.',
  'hesap.hata.yetki_yok': 'Bu bilgilere erişim izniniz yok.',
  'hesap.hata.ag': 'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
  'hesap.hata.genel': 'İşlem şu anda tamamlanamadı. Biraz sonra tekrar deneyin.',
  'hesap.hata.gecersiz_girdi': 'Girdiğiniz bilgiler kabul edilmedi. Alanları kontrol edip tekrar deneyin.',
  'hesap.hata.bulunamadi': 'Kayıt bulunamadı. Sayfayı yenileyip tekrar deneyin.',
  'hesap.form.duzelt': 'Hatalı alanları düzeltin.',
  'hesap.form.uzun': 'Bu alan çok uzun.',
  'hesap.adres.silindi': 'Adres silindi.',
  'hesap.fatura.bos': 'Kayıtlı fatura bilginiz yok.',
  'hesap.fatura.ekle': 'Fatura bilgisi ekle',
  'hesap.fatura.duzenle': 'Fatura bilgisini düzenle',
  'hesap.fatura.ad': 'Adınız',
  'hesap.fatura.soyad': 'Soyadınız',
  'hesap.fatura.ulke': 'Ülke kodu',
  'hesap.fatura.ulke_ipucu': 'İki büyük harf, örneğin TR.',
  'hesap.fatura.hata.ulke': 'Ülke kodu iki büyük harften oluşmalı, örneğin TR.',
  'hesap.fatura.hata.tur_ad': 'Seçtiğiniz fatura türüne uygun ad bilgisini girin.',
  'hesap.fatura.hata.vkn': 'Vergi no yalnız rakamdan oluşmalı: 10 hane (şahıs firmasında 11 hane).',
  // Sipariş durumu etiketleri (prototip satış sözlüğü: sy.d-refunded, sy.o-failed, sy.o-refunded, sy.o-partial_refunded): üretilmiş sözlükte karşılığı yok.
  'hesap.durum.para_iade': 'Para iade edildi',
  'hesap.durum.odeme_alinamadi': 'Ödeme alınamadı',
  'hesap.durum.iade_edildi': 'İade edildi',
  'hesap.durum.kismen_iade': 'Kısmen iade edildi',
  // Gönderdiğim talepler boş durumu (ALT-392): prototipin "Henüz talebiniz yok" metni (`hs.tal-bos`) bu liste için YANLIŞ olur: liste yalnız hesap açıkken gönderilen taleplere bakar
  // (`satis_talep.kullanici_id`); kullanıcı kimliğini yazan uç yayında değilken ve geçmiş kayıtlar için boş döner. Bu metin "talebiniz yok" demez, kapsamı söyler.
  'hesap.fatura.varsayilan': 'Varsayılan fatura bilgisi olarak kaydet',
  'hesap.fatura.silindi': 'Fatura bilgisi silindi.',
  'hesap.fatura.varsayilan_oldu': 'Varsayılan fatura bilgisi güncellendi.',
  // Hesabım durum iletileri (STS-58, TSR-199 HT-3/6/19, HT-4): "kayıt yok" ile "şu an okunamadı" ayrı iletilerdir; sayı okunamazsa "0" yazılmaz.
  'hesap.sayi.okunamadi': 'Şu an okunamadı, yeniden deneyin.',
  'hesap.liste.okunamadi': 'Kayıtlarınız şu an okunamadı, yeniden deneyin.',
  'hesap.cikis.kullanilamaz': 'Çıkış şu an kullanılamıyor.',
  'hesap.cikis.hata': 'Çıkış yapılamadı, tekrar deneyin.',
  'hesap.cikis.giris': 'Oturumunuz kapatıldı. Yeniden giriş yapmak için giriş bağlantısını kullanın.',
  // Ürün türü sayfası (URN-220): "n ürün" sayacının tekili; prototipte yalnız çoğul anahtar (`ds.n-seri`) var, EN'de "1 products" çıkıyordu.
  'tur.n-urun-1': '1 ürün',
  // Teklif iste formu gönderim durumları (STS-45; lib/teklif/form/gonderim-metinleri.ts): prototipte karşılığı olmayan metinler.
  'teklifIste.gonderiliyor': 'Gönderiliyor…',
  'teklifIste.hata-genel': 'Talebiniz gönderilemedi. Lütfen birkaç dakika sonra yeniden deneyin.',
  'teklifIste.hata-ag': 'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip yeniden deneyin.',
  'teklifIste.hata-tekrar': 'Aynı talep az önce gönderilmiş görünüyor ve işleniyor olabilir. Yeniden göndermeden önce bize ulaşın.',
  'teklifIste.hata-cok-istek': 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip yeniden deneyin.',
  'teklifIste.hata-iletisim': 'Ad, e-posta ve telefon bilgilerini kontrol edin.',
  'teklifIste.hata-kapali': 'Gönderim henüz açık değil. Taslağınız bu tarayıcıda saklandı; lütfen bize telefonla ya da e-postayla ulaşın.',
  'teklifIste.dosya-yok': 'Dosya yükleme henüz açık değil; dosyanızı e-postayla iletebilirsiniz.',
  // STS-79: uç sınırları ve kalıcı retler (lib/teklif/misafir-talep.ts). Kalıcı ret "birkaç dakika sonra deneyin" DEMEZ: aynı istek yine reddedilir.
  'teklifIste.hata-liste-buyuk': 'Listeniz çok büyük; ürünleri iki talebe bölerek gönderin.',
  'teklifIste.hata-adet-fazla': 'Bir ürünün adedi 999\u2019u aşıyor. Göndermek için adedi 999 ya da altına düşürün.',
  'teklifIste.hata-kalici': 'Talebiniz bu hâliyle gönderilemedi. Bilgilerinizi kontrol edin; sorun sürerse bize telefonla ya da e-postayla ulaşın.',
  'teklifIste.uyari-sku': 'Şu ürünler talebe eklenemiyor ve gönderilmeyecek: {sku}. Bunları e-postayla ayrıca iletebilirsiniz.',
  'teklifIste.hata-not-uzun': '{sku} ürününün notu 300 karakterden uzun; kısaltıp yeniden gönderin.',
  'teklifIste.hata-proje-adi-uzun': 'Proje adı 200 karakterden uzun; kısaltıp yeniden gönderin.',
  'teklifIste.hata-proje-notu-uzun': 'Proje notu 4000 karakterden uzun; kısaltıp yeniden gönderin.',
  'teklifIste.hata-ihtiyac-uzun': 'İhtiyaç açıklaması 4000 karakterden uzun; kısaltıp yeniden gönderin.',
  // Ürün türü ve ürün grubu süzgeçlerinde değeri olmayan modellerin seçeneği (TR-72/74): prototipte `eb.tur-yok` 'Belirtilmedi', canlı ölçümde 'Belirtilmemiş'.
  'tur.belirtilmemis': 'Belirtilmemiş',
  'tur.kanal-capi-agiz': 'Kanal çapı / ağız',
  // Uygulama alanları liste karosunun sayı satırı (URN-233, kural 4): prototipte yalnız çoğul anahtar (`ds.n-model-n-seri`) var, EN'de "1 series · 1 models" çıkıyordu. Tekil yalnız 1 seri ve 1 model iken; 1 seri çok model ya da çok seri çoğul biçimle doğrudur.
  'ua.n-model-n-seri-1': '1 seri · 1 model',
  // Geri arama paneli (TSR-155, IL-25): gönderim sunucuda yok (STS-45); düğme bunu söyler.
  'geriarama.kapali': 'Gönderim henüz açık değil',
  // Karşılaştır sayfasının hata durumu (URN-270; `[bolum]/_bilesen/karsilastir.tsx`): veri ucu yanıt vermedi ya da ağ yok.
  'karsilastir.hata': 'Karşılaştırma verisi şu anda alınamadı. Bağlantınızı kontrol edip tekrar deneyin.',
  // KS-14: prototipte "Diğer özellikler" grubu eski özellik sözlüğünden gelir; yeni sitede sözlük dosyasında karşılığı yok.
  'karsilastir.diger-ozellikler': 'Diğer özellikler',
  // Model sayfası Ses bölümü (URN-260): prototipin notu ("3 m uzaklıkta") her modele aynı uzaklığı yazıyordu; kataloglarda uzaklık 1, 1,5, 2 ya da 3 m
  // olarak değişiyor ve modelde saklanmıyor. Ölçülmemiş uzaklık yazılmaz: not uzaklığı söylemez.
  'ses.deger-notu-katalog': 'Değerler üretici kataloğundan alınmıştır; ses basıncının ölçüm uzaklığı katalogdaki koşula bağlıdır.',
  // URN-341: ölçüm mesafesi kademe verisinden gelir (prototipten bilinçli sapma).
  'ses.etiket-lp': '{ad} · Lp',
  'ses.etiket-lp-mesafe': '{ad} · Lp {m} m',
  'ses.hucre-mesafe': '{v} ({m} m)',
  'ses.baslik-mesafe': '{m} m · dB(A)',
  'ses.oda-satiri': 'Katalog değeri',
  'ses.deger-notu-mesafe': 'Değerler üretici kataloğundan alınmıştır; ses basıncı {m} m uzaklıkta verilmiştir.',
  'ses.fark-alt-mesafe': '{cap} · {m} m',
  // Model sayfası kabul farkları (URN-281, MD-14/22/51): kapak çap çipi, garanti kaynağı doğrulanana kadar boş değer, belge isteği bağlantısı.
  'md.cap-cip': 'Ø {n} mm',
  'md.belge-iste-ok': 'Belge iste →',
  // Bilgi Merkezi liste sayfası (URN-204, BM-196, OPS hükmü 3): `tx.e_destekKisa` ve `tx.e_destekAraPhN` destek ve belgeler sayfalarıyla ORTAK anahtardır ve EN değerleri
  // başka sayfanın cümlesiydi; bu sayfa kendi anahtarını kullanır. TR değerleri prototipin Bilgi Merkezi metniyle AYNIDIR (kasıtlı yineleme: `site-ek.test.ts` BM_TR_YINELEMESI).
  'ds.bm-liste-alt': 'Havalandırma ürünlerini seçerken sorulan soruların cevapları: nasıl çalışır, nasıl seçilir, nelere dikkat edilir.',
  'ds.bm-ara': 'Yazılarda ara',
  // Hiç yazı yokken (EN kökü dahil) liste sayfasının tek bildirimi; prototipte karşılığı yoktur (BM-39).
  'ds.bm-bos': 'Şu anda yayında yazı yok.',
  // Panel › Müşteri talepleri (STS-47; `components/satis-talep/**`): prototipte karşılığı olmayan metinler. İmha uyarısı tek satırdır;
  // `okunamadi` "kayıt yok"tan AYRIDIR (okuma hatasında boş liste gösterilmez).
  'talep.imha.hic-kosmadi': 'Talep imhası hiç çalışmadı; süresi geçen kayıtlar silinmemiş olabilir.',
  'talep.imha.gecikti': 'Son talep imhası 36 saatten eski; süresi geçen kayıtlar silinmemiş olabilir.',
  'talep.imha.olculemedi': 'Talep imhasının çalışıp çalışmadığı ölçülemedi.',
  'talep.okunamadi': 'Talepler okunamadı. Liste boş değil, okuma başarısız oldu; biraz sonra yeniden deneyin.',
  'talep.imha.eksik': 'Son talep imhası süresi dolan kayıtların bir kısmını silemedi.',
  'talep.yetkisiz': 'Müşteri taleplerini görme yetkiniz yok; bu ekran yetki yokluğunu boş liste olarak göstermez.',
  'talep.kesildi': 'En yeni {n} talep gösteriliyor; arama ve süzgeç yalnız bunlar üzerinde çalışır.',
  'talep.suzgec-bos': 'Süzgece uyan kayıt yok.',
  'talep.t-geri-arama': 'Geri arama',
  'talep.bagli-degil': 'Bu işlem henüz bağlı değil',
  // Hakkımızda yeni yazı (TSR-194, Recep kararı 22 Aralık): prototipten BİLİNÇLİ fark; metinler prototip sözlüğünde yok.
  'hak.giris': 'VentHub, havalandırma ve iklimlendirme ürünlerini tek yerde toplayan yeni bir sitedir. Aradığınız ürünü bulmanız, teknik değerlerini görmeniz ve teklif istemeniz için hazırlandı.',
  'hak.bulursunuz-b': 'Ne bulursunuz?',
  'hak.bulursunuz-m': 'Fanlar, ısı geri kazanım cihazları, hava perdeleri ve bunların aksesuarları marka, tür ve kullanım yerine göre dizilidir. Ürün sayfalarında teknik değerler, ölçüler ve varsa üretici belgeleri yer alır.',
  'hak.kimler-b': 'Kimler için?',
  'hak.kimler-m': 'Evi ya da iş yeri için ürün arayanlar, proje hazırlayan mühendisler ve montaj yapan ekipler için.',
  'hak.kaynak-b': 'Bilgiler nereden geliyor?',
  'hak.kaynak-m': 'Teknik değerleri üreticilerin kataloglarından alırız. Kaynağında bulamadığımız değeri yazmayız.',
  'hak.sayilar-b': 'Sitede neler var',
  'hak.iletisim-on': 'Hangi ürünün uygun olduğundan emin değilseniz ',
  'hak.iletisim-bag': 'bize yazın',
  // Müşteri teklif onay ekranı (STS-52, TSR-200): prototipte karşılığı olmayan üç metin. Gönderim kapalıyken kabul, istek, ret ve dosya düğmeleri bunu söyler (`geriarama.kapali` ile aynı cümle; yüzey öneki ayrıdır).
  'teklifOnay.satis-sorumlusu': 'Satış sorumlusu',
  'teklifOnay.kalem-1': '1 kalem',
  'teklifOnay.gonderim-kapali': 'Gönderim henüz açık değil',
  // Kabul kanıtı (STS-61): kayıtlı tutar KDV HARİÇ toplamdır; sürüm uyuşmazlığı ve satıcı teyidi bekleyen kabul.
  'teklifOnay.kdv-haric-toplam': 'Kabul edeceğiniz tutar: {tutar} (KDV hariç toplam).',
  'teklifOnay.surum-degisti': 'Teklif siz incelerken güncellendi. Güncel KDV hariç toplam: {tutar}. Lütfen sayfayı yenileyip yeniden inceleyin.',
  'teklifOnay.kabul-beklemede': 'Onayınız alındı. Tutar için satıcı teyidi gerekiyor; teklif teyide kadar kabul edilmiş sayılmaz ve size e-postayla bildirilir.',
  // DS `SecimKaydi` (TSR-119) üç yeni siteye özgü anahtarı: seçim yöntemi "yalnız debi", hüküm "fazla büyük" (r > 1,3) ve "kesişim yok". Prototipte karşılığı yok.
  'secim.yontem-debi': 'Yalnız debi',
  'secim.hukum-buyuk': 'Fazla büyük',
  'secim.hukum-yok': 'Kesişim yok',
  // Giriş, kayıt ve şifre yenileme ekranları (STS-57; app/[lang]/(vitrin)/auth): prototipte karşılığı olmayan metinler. Hata iletileri hesap varlığını sızdırmaz.
  'gr.h-giris': 'E-posta ya da şifre hatalı.',
  'gr.h-sunucu': 'Bu işlem şu an açılamıyor. Lütfen biraz sonra yeniden deneyin.',
  'gr.h-cok-deneme': 'Çok fazla deneme yapıldı. Daha sonra yeniden deneyin.',
  'gr.h-baglanti': 'Bağlantı geçersiz ya da süresi dolmuş. Yeni bir bağlantı isteyin.',
  'auth.h-ad': 'Adınızı ve soyadınızı girin.',
  // Kayıt KVKK onay kutusu (STS-64, OPS kararı 23 Aralık): BUGÜNKÜ prototip metni (Hesap.dc.html hs.kvkk-link + hs.kvkk-son); metin OPS-829'da değişebilir, bu yüzden TEK anahtar.
  // Köşeli parantez içi aydınlatma metnine giden bağlantıdır (ekran ayrıştırır). Prototipte karşılığı: hs.kvkk-link, hs.kvkk-son, hs.h-kvkk (üretilmiş sözlükte yoktur).
  'auth.kvkk-onay': '[KVKK aydınlatma metnini] okudum.',
  'auth.h-kvkk': 'Hesap açmak için KVKK onayını işaretleyin.',
  'auth.h-sifre-kural': 'Şifre kurala uymuyor. Eksik olanları tamamlayın.',
  'auth.sifre-kural-baslik': 'Şifre şunları içermeli:',
  'auth.kural-uzunluk': 'En az 8 karakter',
  'auth.kural-kucuk': 'En az bir küçük harf',
  'auth.kural-buyuk': 'En az bir büyük harf',
  'auth.kural-rakam': 'En az bir rakam',
  'auth.kural-sembol': 'En az bir sembol',
  'auth.kural-eksik': '(eksik)',
  'auth.kayit-gonderildi': 'Doğrulama e-postası gönderildi. E-postadaki bağlantıyı açarak kaydınızı tamamlayın.',
  'auth.unuttum-ac': 'Hesabınızın e-posta adresini yazın; şifre yenileme bağlantısını gönderelim.',
  'auth.unuttum-gonderildi': 'Bu e-posta adresiyle bir hesap varsa şifre yenileme bağlantısı gönderildi. Gelen kutunuzu ve istenmeyen klasörünü kontrol edin.',
  // Sepet fiyatsız kalem metinleri (URN-353, SE-10, TASARIM + OPS kararı 22 Aralık): prototipin 22 Aralık sözlük ekinde (`sozluk-ek.tr.json`) vardır;
  // üretilmiş sözlük o tarihten eskidir. Yeniden üretimde üretilmişe geçer, bu üçü çakışma testiyle silinir.
  'sp.fiyat-sorulur': 'Fiyat sorulur',
  'sp.fiyatsiz-1': 'Fiyatsız {n} kalem toplama dahil değildir.',
  'sp.fiyatsiz-n': 'Fiyatsız {n} kalem toplama dahil değildir.',
} as const satisfies Readonly<Record<string, string>>

export const enEk = {
  'kabuk.vitrinGezinme': 'Main navigation',
  'kabuk.panelAraclar': 'Tools',
  'js.esles-onay': 'This link wants to connect your phone camera to a pairing channel. Continue only if you started it yourself.',
  'js.esles-onayla': 'Start scan',
  'cerez.taslak-aciklama': 'DRAFT: legal text pending',
  // Prototip veri dosyası "Efficiency" yazar; o metin üretilmiş sözlükte `t.verim`dir (TR'si "Verim", yani o anahtara bağlanılamaz) ve ek yineleyemez.
  'ds.raf-verimlilik': 'Energy efficiency',
  'ds.raf-konfor': 'Comfort',
  'ds.raf-guvenlik': 'Safety',
  'hesap.hata.oturum_yok': 'Sign in to see your account.',
  'hesap.hata.yetki_yok': 'You do not have permission to view this information.',
  'hesap.hata.ag': 'Could not connect. Check your internet connection and try again.',
  'hesap.hata.genel': 'The operation could not be completed right now. Please try again shortly.',
  'hesap.hata.gecersiz_girdi': 'The details you entered were not accepted. Check the fields and try again.',
  'hesap.hata.bulunamadi': 'The record was not found. Refresh the page and try again.',
  'hesap.form.duzelt': 'Correct the fields with errors.',
  'hesap.form.uzun': 'This field is too long.',
  'hesap.adres.silindi': 'Address deleted.',
  'hesap.fatura.bos': 'You have no saved billing details.',
  'hesap.fatura.ekle': 'Add billing details',
  'hesap.fatura.duzenle': 'Edit billing details',
  'hesap.fatura.ad': 'First name',
  'hesap.fatura.soyad': 'Last name',
  'hesap.fatura.ulke': 'Country code',
  'hesap.fatura.ulke_ipucu': 'Two capital letters, for example TR.',
  'hesap.fatura.hata.ulke': 'The country code must be two capital letters, for example TR.',
  'hesap.fatura.hata.tur_ad': 'Enter the name details that match the invoice type you selected.',
  'hesap.fatura.hata.vkn': 'The tax number must be digits only: 10 digits (11 digits for a sole proprietorship).',
  'hesap.durum.para_iade': 'Refunded',
  'hesap.durum.odeme_alinamadi': 'Payment failed',
  'hesap.durum.iade_edildi': 'Refunded',
  'hesap.durum.kismen_iade': 'Partly refunded',
  'hesap.fatura.varsayilan': 'Save as my default billing details',
  'hesap.fatura.silindi': 'Billing details deleted.',
  'hesap.fatura.varsayilan_oldu': 'Default billing details updated.',
  'hesap.sayi.okunamadi': 'Could not be read right now; try again.',
  'hesap.liste.okunamadi': 'Your records could not be read right now; try again.',
  'hesap.cikis.kullanilamaz': 'Sign-out is not available right now.',
  'hesap.cikis.hata': 'Could not sign out; try again.',
  'hesap.cikis.giris': 'You have been signed out. Use the sign-in link to sign in again.',
  'tur.n-urun-1': '1 product',
  'teklifIste.gonderiliyor': 'Sending…',
  'teklifIste.hata-genel': 'We could not send your request. Please try again in a few minutes.',
  'teklifIste.hata-ag': 'Could not connect. Check your internet connection and try again.',
  'teklifIste.hata-tekrar': 'The same request appears to have just been sent and may still be processing. Please contact us before sending again.',
  'teklifIste.hata-cok-istek': 'Too many attempts. Please wait a moment and try again.',
  'teklifIste.hata-iletisim': 'Please check your name, email and phone details.',
  'teklifIste.hata-kapali': 'Sending is not open yet. Your draft is saved in this browser; please contact us by phone or email.',
  'teklifIste.dosya-yok': 'File upload is not available yet; you can send your file by email.',
  'teklifIste.hata-liste-buyuk': 'Your list is too large; please send it as two requests.',
  'teklifIste.hata-adet-fazla': 'A product quantity exceeds 999. Lower it to 999 or less to send.',
  'teklifIste.hata-kalici': 'Your request could not be sent as it is. Please check your details; if the problem continues, contact us by phone or email.',
  'teklifIste.uyari-sku': 'These products cannot be added to the request and will not be sent: {sku}. You can send them to us by email separately.',
  'teklifIste.hata-not-uzun': 'The note for {sku} is longer than 300 characters; shorten it and send again.',
  'teklifIste.hata-proje-adi-uzun': 'The project name is longer than 200 characters; shorten it and send again.',
  'teklifIste.hata-proje-notu-uzun': 'The project note is longer than 4000 characters; shorten it and send again.',
  'teklifIste.hata-ihtiyac-uzun': 'The requirement description is longer than 4000 characters; shorten it and send again.',
  'tur.belirtilmemis': 'Unspecified',
  'tur.kanal-capi-agiz': 'Duct diameter / spigot',
  'ua.n-model-n-seri-1': '1 series · 1 model',
  'geriarama.kapali': 'Sending is not open yet',
  'karsilastir.hata': 'The comparison data could not be loaded right now. Check your connection and try again.',
  'karsilastir.diger-ozellikler': 'Other features',
  'ses.deger-notu-katalog': "Values are taken from the manufacturer's catalogue; the measurement distance of the sound pressure follows the catalogue's conditions.",
  'ses.etiket-lp': '{ad} · Lp',
  'ses.etiket-lp-mesafe': '{ad} · Lp {m} m',
  'ses.hucre-mesafe': '{v} ({m} m)',
  'ses.baslik-mesafe': '{m} m · dB(A)',
  'ses.oda-satiri': 'Catalogue value',
  'ses.deger-notu-mesafe': "Values are taken from the manufacturer's catalogue; the sound pressure is given at {m} m.",
  'ses.fark-alt-mesafe': '{cap} · {m} m',
  'md.cap-cip': 'Ø {n} mm',
  'md.belge-iste-ok': 'Request a document →',
  'ds.bm-liste-alt': 'Answers to the questions asked when choosing ventilation products: how they work, how to choose, and what to look out for.',
  'ds.bm-ara': 'Search articles',
  'ds.bm-bos': 'There are no articles at the moment.',
  'talep.imha.hic-kosmadi': 'The request purge has never run; expired records may not have been deleted.',
  'talep.imha.gecikti': 'The last request purge is older than 36 hours; expired records may not have been deleted.',
  'talep.imha.olculemedi': 'Could not measure whether the request purge is running.',
  'talep.okunamadi': 'Requests could not be read. The list is not empty, the read failed; try again shortly.',
  'talep.imha.eksik': 'The last request purge could not delete some of the expired records.',
  'talep.yetkisiz': 'You do not have permission to view customer requests; this screen does not show missing permission as an empty list.',
  'talep.kesildi': 'Showing the newest {n} requests; search and filters work only on these.',
  'talep.suzgec-bos': 'No records match the filter.',
  'talep.t-geri-arama': 'Callback request',
  'talep.bagli-degil': 'This action is not connected yet',
  'hak.giris': 'VentHub is a new site that brings ventilation and air-conditioning products together in one place. It is built so that you can find the product you are looking for, see its technical values and request a quote.',
  'hak.bulursunuz-b': 'What will you find?',
  'hak.bulursunuz-m': 'Fans, heat recovery units, air curtains and their accessories are arranged by brand, type and place of use. Product pages show technical values, dimensions and, where available, manufacturer documents.',
  'hak.kimler-b': 'Who is it for?',
  'hak.kimler-m': 'For people looking for products for their home or workplace, engineers preparing projects, and installation crews.',
  'hak.kaynak-b': 'Where does the information come from?',
  'hak.kaynak-m': "We take technical values from manufacturers' catalogs. We do not write a value we cannot find in the source.",
  'hak.sayilar-b': 'What is on the site',
  'hak.iletisim-on': 'If you are not sure which product suits you, ',
  'hak.iletisim-bag': 'write to us',
  'teklifOnay.satis-sorumlusu': 'Sales representative',
  'teklifOnay.kalem-1': '1 item',
  'teklifOnay.gonderim-kapali': 'Sending is not open yet',
  'teklifOnay.kdv-haric-toplam': 'Amount you are accepting: {tutar} (total excluding VAT).',
  'teklifOnay.surum-degisti': 'The quotation was updated while you were reviewing it. Current total excluding VAT: {tutar}. Please refresh the page and review it again.',
  'teklifOnay.kabul-beklemede': 'Your approval has been received. The amount needs seller confirmation; the quotation is not treated as accepted until then, and we will notify you by email.',
  'secim.yontem-debi': 'Airflow only',
  'secim.hukum-buyuk': 'Oversized',
  'secim.hukum-yok': 'No intersection',
  'gr.h-giris': 'Email or password is incorrect.',
  'gr.h-sunucu': 'This is not available right now. Please try again shortly.',
  'gr.h-cok-deneme': 'Too many attempts. Please try again later.',
  'gr.h-baglanti': 'The link is not valid or has expired. Request a new link.',
  'auth.h-ad': 'Enter your first and last name.',
  'auth.kvkk-onay': '[Privacy notice (KVKK)] — I have read it.',
  'auth.h-kvkk': 'Please tick the privacy (KVKK) consent to create an account.',
  'auth.h-sifre-kural': 'The password does not meet the rules. Complete the missing ones.',
  'auth.sifre-kural-baslik': 'The password must contain:',
  'auth.kural-uzunluk': 'At least 8 characters',
  'auth.kural-kucuk': 'At least one lowercase letter',
  'auth.kural-buyuk': 'At least one uppercase letter',
  'auth.kural-rakam': 'At least one digit',
  'auth.kural-sembol': 'At least one symbol',
  'auth.kural-eksik': '(missing)',
  'auth.kayit-gonderildi': 'A verification email was sent. Open the link in the email to complete your registration.',
  'auth.unuttum-ac': 'Enter your account email address and we will send the password reset link.',
  'auth.unuttum-gonderildi': 'If an account exists for this email address, a password reset link has been sent. Check your inbox and spam folder.',
  'sp.fiyat-sorulur': 'Price on request',
  'sp.fiyatsiz-1': '1 item without a price is not included in the total.',
  'sp.fiyatsiz-n': '{n} items without a price are not included in the total.',
} as const satisfies Readonly<Record<string, string>>
