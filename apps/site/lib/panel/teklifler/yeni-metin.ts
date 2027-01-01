import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * Panel › Teklifler › Yeni teklif sözlüğü (STS-169). Prototip metni üretilmiş sözlükte VARSA o anahtar kullanılır (`tk.*`, `ttr.*`, `bl.*`, `ql.*`, `pq.*`, `pn.*`);
 * yalnız karşılığı olmayan metinler `yen.*` adıyla burada, iki dilde birlikte durur (parite testi `yeni-metin.test.ts`'tedir). Sayfa sunucu bileşenidir; istemciye YALNIZ bu
 * anahtarlar gider (kural 4). Alt kümeler DS bileşenlerinin okuduğu anahtarlardır: `QuoteLineTable` (`ql.*`, `dt.eylemler`) ve `ProductQuickAdd` (`pq.*`).
 */
export const YENI_SOZLUK_ANAHTARLARI = [
  // Başlık, alanlar, sekmeler
  'tk.yeni', 'tk.oz-genel', 'tk.alt-sekme', 'ttr.baslik', 'ttr.satis', 'ttr.servis', 'ttr.bakim', 'ttr.kesif', 'tk.ad-musteri', 'tk.a-yetkili', 'tk.a-proje', 'tk.a-yerler', 'tk.tarih', 'ta.gecerlilik',
  'tk.a-para', 'pf.p-TRY', 'pf.p-USD', 'pf.p-EUR', 'pj.sorumlu', 'pj.cari-sec', 'tk.once-musteri', 'tk.musteri-yok', 'tk.kur-n', 'tk.gun-kaldi', 'tk.gec-n', 'tk.kalemler', 'tk.oz-teslim', 'tk.kosullar', 'tk.diger', 'tk.not',
  // Komut satırı ve aşama oku
  'tk.ad-gonder', 'tk.kaydet-yazdir', 'tk.onizle', 'pn.diger-islemler', 'tk.gonder-once-musteri', 'tk.gonder-once-urun', 'tk.ad-once-kaydet', 'tk.asama', 'bl.d-taslak', 'bl.d-gonderildi', 'bl.d-kabul', 'bl.d-siparise_dondu',
  // Kalem bölümü
  'tk.hizli', 'tk.hizli-ipucu', 'tk.bos', 'tk.iskonto', 'tk.net', 'tk.genel', 'tk.ds-kdv', 'tk.ds-genel', 'tk.kdv-n', 'tk.vazgec', 'tk.tamam', 'tk.ara', 'tk.kt-cari', 'tk.kt-satir',
  // Sağ kutu
  // Telefon "⋯" menüsü (prototip: Belge · Kalemler · Oluştur grupları)
  'ak.t-belge', 'kk.g-olustur', 'tk.serbest-ekle', 'yns.masraf-ekle', 'tk.bolum-ekle', 'tk.gorsel-gizle', 'tk.metraj', 'tk.kapsam', 'tk.indirim', 'tk.tarihS', 'tk.fy-hepsi', 'bl.e-siparise',
  'tk.kutu', 'pn.kutu', 'pn.kutu-ac', 'pn.kutu-daralt','ak.baslik', 'tk.kk-baslik', 'tk.kk-eksik', 'bl.taraf-yok', 'bl.taraf-musteri', 'tk.km-baslik', 'tk.km-risk', 'tk.km-acik', 'tk.km-gecen', 'tk.km-kazanma', 'tk.k-baslik', 'tk.k-alis', 'tk.k-kar', 'tk.k-oran', 'tk.yeni-durum',
  // Telefon
  'tk.yeni-davet', 'pn.geri', 'ds.teklif-adim-teslimat', 'ta.kt-odeme', 'tk.degistir', 'tk.tum-alanlar', 'tk.sade-gorunum', 'tk.ad-musteri-yok',
  // DS bileşenlerinin okuduğu anahtarlar (QuoteLineTable, ProductQuickAdd)
  'dt.eylemler', 'tk.g-cari', 'ql.aciklama', 'ql.aciklama-bu', 'ql.aciklama-ekle', 'ql.aciklama-farkli', 'ql.aciklama-don', 'ql.aciklama-ipucu', 'ql.ad', 'ql.ad-ipucu', 'ql.adet', 'ql.alis', 'ql.alternatif', 'ql.ara-toplam', 'ql.bolum-eylem', 'ql.bolum-gizli', 'ql.bolum-n',
  'ql.bolum-ops', 'ql.elle', 'ql.fiyat', 'ql.gorsel-buyut', 'ql.hepsini-sec', 'ql.isk', 'ql.isk-asim', 'ql.iz-gelen', 'ql.iz-kalan', 'ql.iz-siparis', 'ql.kapat', 'ql.kar-oran', 'ql.kdv', 'ql.opsiyonel', 'ql.sec', 'ql.secili-n',
  'ql.secimi-kaldir', 'ql.set', 'ql.stok', 'ql.surukle', 'ql.teslim', 'ql.toplu', 'ql.urun', 'ql.yeni', 'ql.tutar', 'pq.coklu', 'pq.hizli-urun', 'pq.katalogda-ara', 'pq.yok',
] as const

const YEREL = {
  tr: {
    'yen.kaydet': 'Kaydet',
    'yen.ara': 'Ara',
    'yen.sec': '— seçin',
    'yen.yeni-cari': '+',
    'yen.yeni-cari-ipucu': 'Yeni cari ekle',
    'yen.cari-baslik': 'Yeni cari',
    'yen.cari-unvan': 'Ünvan',
    'yen.cari-vd': 'Vergi dairesi',
    'yen.cari-vno': 'Vergi no',
    'yen.cari-feposta': 'Fatura e-postası',
    'yen.yetkili-baslik': 'İlk yetkili (isteğe bağlı)',
    'yen.yetkili-ad': 'Yetkili adı',
    'yen.yetkili-tel': 'Telefon',
    'yen.yetkili-eposta': 'E-posta',
    'yen.cari-kaydet': 'Cariyi kaydet',
    'yen.cari-dogrulama': 'Alanları kontrol edin: ünvan zorunlu, vergi no 10 ya da 11 rakam, e-posta ve telefon geçerli olmalı. Yetkili için ad, telefon ya da e-postadan biri gerekir.',
    'yen.cari-yetkisiz-yaz': 'Cari ekleme yetkiniz yok.',
    'yen.cari-ag': 'Bağlantı kesildi; carinin kaydedilip kaydedilmediği doğrulanamadı. Cari listesini yenileyip kontrol edin, sonra yeniden deneyin.',
    'yen.cari-kayit-hata': 'Cari kaydedilemedi; biraz sonra yeniden deneyin.',
    'yen.eposta-yok': 'e-posta yok',
    'yen.yeni-yetkili-ipucu': 'Yeni yetkili ekle',
    'yen.yetkili-form-baslik': 'Yeni yetkili',
    'yen.yetkili-unvan': 'Görevi',
    'yen.yetkili-kaydet': 'Yetkiliyi kaydet',
    'yen.yetkili-dogrulama': 'Alanları kontrol edin: yetkili adı zorunlu; telefon en az 10 rakam, e-posta geçerli olmalı.',
    'yen.yetkili-sunucu-dogrulama': 'Yetkili eklenemedi: seçili cari bulunamadı ya da alanlar geçersiz. Cariyi yeniden seçip deneyin.',
    'yen.yetkili-yetkisiz-yaz': 'Yetkili ekleme yetkiniz yok.',
    'yen.yetkili-ag': 'Bağlantı kesildi; yetkilinin kaydedilip kaydedilmediği doğrulanamadı. Yetkili listesini kontrol edip yeniden deneyin.',
    'yen.yetkili-kayit-hata': 'Yetkili kaydedilemedi; biraz sonra yeniden deneyin.',
    'yen.cari-hata': 'Cari listesi okunamadı; sayfayı yenileyin.',
    'yen.cari-yetkisiz': 'Cari listesini görme yetkiniz yok.',
    'yen.yetkili-yok': 'Bu carinin kayıtlı yetkilisi yok.',
    'yen.yetkili-hata': 'Yetkili listesi okunamadı.',
    'yen.proje-yok': 'Kayıtlı proje yok.',
    'yen.proje-hata': 'Proje listesi okunamadı.',
    'yen.yer-yok': 'Bu proje için kayıtlı yer yok.',
    'yen.yer-hata': 'Yer listesi okunamadı.',
    'yen.kur-yok': 'USD ve EUR kuru okunamadı; yalnız TL seçilebilir.',
    'yen.sorumlu-hata': 'Sorumlu listesi okunamadı.',
    'yen.davet-yok': 'Kullanıcı daveti bu ekrandan yapılmaz; kullanıcılar sayfasından davet edin.',
    'yen.yeni-proje-ipucu': 'Yeni proje',
    'yen.yeni-yer-ipucu': 'Yeni yer',
    'yen.yeni-ekran-yok': 'Yeni proje ve yer bu ekrandan eklenmez; ilgili sayfadan ekleyin.',
    'yen.gecerlilik-hata': 'Geçerlilik tarihi bugünden sonra ve en çok 365 gün olmalı (GG.AA.YYYY).',
    'yen.gecerlilik-hizli': 'Geçerlilik: hızlı seçim (gün)',
    'yen.sekme-kapali': 'Bu bölüm taslakta yok; teklif açıldıktan sonra doldurulur.',
    'yen.urun-hata': 'Ürün araması yapılamadı; biraz sonra yeniden deneyin.',
    'yen.urun-yetkisiz': 'Ürünleri arama yetkiniz yok.',
    'yen.fiyat-yok': 'Liste fiyatı yok; birim fiyatı yazın.',
    'yen.satir-hata': 'Adet 1–9999 tam sayı, KDV 0–100, fiyat en çok iki ondalıklı olmalı.',
    'yen.iskonto-yok': 'İskonto taslağa yazılamıyor; 0 bırakın.',
    'yen.sil': 'Satırı sil',
    'yen.sil-secili': 'Seçili satırları sil',
    'yen.once-kaydet': 'Önce kaydedin.',
    'yen.kaydediliyor': 'Kaydediliyor…',
    'yen.kaydedildi': 'Taslak açıldı. Numara gönderimde alınır.',
    'yen.listeye-don': 'Tekliflere dön',
    'yen.zorunlu': 'Bu alan zorunlu.',
    'yen.gecersiz': 'Değer geçersiz.',
    'yen.hata-sayi': 'Düzeltilecek alan var: işaretli alanlara bakın.',
    'yen.hata-kalem-yok': 'En az bir kalem ekleyin.',
    'yen.hata-kalem-cok': 'En çok {n} kalem eklenebilir.',
    'yen.hata-yetkisiz': 'Teklif açma yetkiniz yok.',
    'yen.hata-dogrulama': 'Girdi kabul edilmedi: cari ya da bir ürün bu firmada bulunmuyor ya da arşivlenmiş olabilir. Seçimleri kontrol edin.',
    'yen.hata-ag': 'Bağlantı kesildi; taslağın açılıp açılmadığı doğrulanamadı. Tekrar Kaydet demeden önce Teklifler listesini kontrol edin.',
    'yen.hata-kayit': 'Taslak açılamadı. Biraz sonra yeniden deneyin.',
    'yen.akis-bos': 'Henüz hareket yok. Kayıttan sonra burada görünür.',
    'yen.ozet-yok': 'Veri henüz bağlı değil',
    'yen.baslik-adi': 'Yeni teklif belgesi',
  },
  en: {
    'yen.kaydet': 'Save',
    'yen.ara': 'Subtotal',
    'yen.sec': '— select',
    'yen.yeni-cari': '+',
    'yen.yeni-cari-ipucu': 'Add new customer',
    'yen.cari-baslik': 'New customer',
    'yen.cari-unvan': 'Company name',
    'yen.cari-vd': 'Tax office',
    'yen.cari-vno': 'Tax no.',
    'yen.cari-feposta': 'Invoice e-mail',
    'yen.yetkili-baslik': 'First contact (optional)',
    'yen.yetkili-ad': 'Contact name',
    'yen.yetkili-tel': 'Phone',
    'yen.yetkili-eposta': 'E-mail',
    'yen.cari-kaydet': 'Save customer',
    'yen.cari-dogrulama': 'Check the fields: company name is required, tax no. must be 10 or 11 digits, e-mail and phone must be valid. A contact needs a name, phone or e-mail.',
    'yen.cari-yetkisiz-yaz': 'You are not allowed to add customers.',
    'yen.cari-ag': 'Connection lost; it could not be confirmed whether the customer was saved. Refresh the customer list to check, then retry.',
    'yen.cari-kayit-hata': 'The customer could not be saved; try again shortly.',
    'yen.eposta-yok': 'no e-mail',
    'yen.yeni-yetkili-ipucu': 'Add new contact',
    'yen.yetkili-form-baslik': 'New contact',
    'yen.yetkili-unvan': 'Job title',
    'yen.yetkili-kaydet': 'Save contact',
    'yen.yetkili-dogrulama': 'Check the fields: contact name is required; phone needs at least 10 digits, e-mail must be valid.',
    'yen.yetkili-sunucu-dogrulama': 'The contact could not be added: the selected customer was not found or the fields are invalid. Select the customer again and retry.',
    'yen.yetkili-yetkisiz-yaz': 'You are not allowed to add contacts.',
    'yen.yetkili-ag': 'Connection lost; it could not be confirmed whether the contact was saved. Check the contact list, then retry.',
    'yen.yetkili-kayit-hata': 'The contact could not be saved; try again shortly.',
    'yen.cari-hata': 'The customer list could not be read; reload the page.',
    'yen.cari-yetkisiz': 'You are not allowed to see the customer list.',
    'yen.yetkili-yok': 'This customer has no registered contact.',
    'yen.yetkili-hata': 'The contact list could not be read.',
    'yen.proje-yok': 'No registered project.',
    'yen.proje-hata': 'The project list could not be read.',
    'yen.yer-yok': 'No registered site for this project.',
    'yen.yer-hata': 'The site list could not be read.',
    'yen.kur-yok': 'USD and EUR rates could not be read; only TRY can be selected.',
    'yen.sorumlu-hata': 'The owner list could not be read.',
    'yen.davet-yok': 'Inviting users is not done from this screen; invite from the users page.',
    'yen.yeni-proje-ipucu': 'New project',
    'yen.yeni-yer-ipucu': 'New site',
    'yen.yeni-ekran-yok': 'New projects and sites are not added from this screen; add them from the related page.',
    'yen.gecerlilik-hata': 'The validity date must be after today and at most 365 days away (DD.MM.YYYY).',
    'yen.gecerlilik-hizli': 'Validity: quick pick (days)',
    'yen.sekme-kapali': 'This section is not in the draft; it is filled in after the quote is opened.',
    'yen.urun-hata': 'Product search failed; try again shortly.',
    'yen.urun-yetkisiz': 'You are not allowed to search products.',
    'yen.fiyat-yok': 'No list price; enter the unit price.',
    'yen.satir-hata': 'Quantity must be a whole number 1–9999, VAT 0–100, price at most two decimals.',
    'yen.iskonto-yok': 'A discount cannot be saved in a draft; leave it 0.',
    'yen.sil': 'Delete line',
    'yen.sil-secili': 'Delete selected lines',
    'yen.once-kaydet': 'Save first.',
    'yen.kaydediliyor': 'Saving…',
    'yen.kaydedildi': 'Draft opened. The number is assigned when it is sent.',
    'yen.listeye-don': 'Back to quotes',
    'yen.zorunlu': 'This field is required.',
    'yen.gecersiz': 'Invalid value.',
    'yen.hata-sayi': 'Some fields need fixing: see the marked fields.',
    'yen.hata-kalem-yok': 'Add at least one line.',
    'yen.hata-kalem-cok': 'At most {n} lines can be added.',
    'yen.hata-yetkisiz': 'You are not allowed to open quotes.',
    'yen.hata-dogrulama': 'The input was not accepted: the customer or a product may not exist in this company or may be archived. Check the selections.',
    'yen.hata-ag': 'Connection lost; it could not be confirmed whether the draft was opened. Check the quotes list before saving again.',
    'yen.hata-kayit': 'The draft could not be opened. Try again shortly.',
    'yen.akis-bos': 'No activity yet. It appears here after saving.',
    'yen.ozet-yok': 'Data is not connected yet',
    'yen.baslik-adi': 'New quote document',
  },
} as const

export const YENI_YEREL_ANAHTARLAR = Object.keys(YEREL.tr)
export const YENI_YEREL_METINLER = YEREL
export type YeniMetin = Readonly<Record<string, string>>

/** SUNUCU: istemciye giden sözlük parçası yalnız bu ekranın anahtarlarıdır. Eksik sözlük anahtarı sessizce boş kalmaz (hata). */
export function yeniTeklifMetniDilden(dil: Dil): YeniMetin {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const a of YENI_SOZLUK_ANAHTARLARI) {
    const deger = kaynak[a]
    if (deger === undefined || deger === '') throw new Error(`yeni teklif metni: sözlük anahtarı eksik: ${a}`)
    metin[a] = deger
  }
  Object.assign(metin, YEREL[dil])
  return metin
}
