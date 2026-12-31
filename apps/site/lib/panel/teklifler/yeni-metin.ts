import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * Panel › Teklifler › Yeni teklif sözlüğü (STS-169). Prototip metni üretilmiş sözlükte VARSA o anahtar kullanılır (`tk.*`, `pn.*`); yalnız karşılığı olmayan metinler
 * `yen.*` adıyla burada, iki dilde birlikte durur (parite testi `yeni-metin.test.ts`'tedir). Sayfa sunucu bileşenidir; istemciye YALNIZ bu anahtarlar gider (kural 4).
 */
export const YENI_SOZLUK_ANAHTARLARI = [
  'tk.yeni', 'tk.kalemler', 'tk.kosullar', 'tk.not', 'tk.hizli', 'tk.hizli-ipucu', 'tk.net', 'tk.genel', 'tk.iskonto', 'tk.vazgec', 'tk.oz-genel', 'tk.taslak', 'tk.no-gonderimde', 'tk.kt-satir', 'tk.cari', 'pn.sekme-diger', 'pn.anasayfa', 'pn.geri', 'pn.teklifler',
] as const

const YEREL = {
  tr: {
    'yen.alt': 'Müşteriyi ve kalemleri girin. Kaydet bir taslak açar; numara gönderimde alınır.',
    'yen.musteri-ad': 'Müşteri adı',
    'yen.musteri-eposta': 'E-posta',
    'yen.musteri-telefon': 'Telefon',
    'yen.para': 'Para birimi',
    'yen.sekme-teslim': 'Teslim',
    'yen.sekmeler': 'Teklif bölümleri',
    'yen.sekme-kapali': 'Bu bölüm henüz açık değil.',
    'yen.urun-yok': 'Eşleşen ürün yok.',
    'yen.urun-hata': 'Ürün araması yapılamadı; biraz sonra yeniden deneyin.',
    'yen.urun-yetkisiz': 'Ürünleri arama yetkiniz yok.',
    'yen.kalem-bos': 'Henüz kalem yok. Yukarıdaki kutudan ürün ekleyin.',
    'yen.sil': 'Satırı sil',
    'yen.kalem-sayisi': '{n} kalem',
    'yen.ara-toplam': 'Ara toplam',
    'yen.kdv': 'KDV %{oran}',
    'yen.iskonto-yok': 'Taslakta iskonto yok; iskonto gönderim aşamasında girilir.',
    'yen.kaydet': 'Kaydet',
    'yen.kaydediliyor': 'Kaydediliyor…',
    'yen.kaydedildi': 'Taslak açıldı. Numara gönderimde alınır.',
    'yen.listeye-don': 'Tekliflere dön',
    'yen.zorunlu': 'Bu alan zorunlu.',
    'yen.gecersiz': 'Değer geçersiz.',
    'yen.hata-sayi': 'Düzeltilecek alan var: işaretli alanlara bakın.',
    'yen.hata-kalem-yok': 'En az bir kalem ekleyin.',
    'yen.hata-kalem-cok': 'En çok {n} kalem eklenebilir.',
    'yen.hata-yetkisiz': 'Teklif açma yetkiniz yok.',
    'yen.hata-dogrulama': 'Girdi kabul edilmedi: bir ürün bu firmada bulunmuyor ya da arşivlenmiş olabilir. Kalemleri kontrol edin.',
    'yen.hata-ag': 'Bağlantı kesildi; taslağın açılıp açılmadığı doğrulanamadı. Tekrar Kaydet demeden önce Teklifler listesini kontrol edin.',
    'yen.hata-kayit': 'Taslak açılamadı. Biraz sonra yeniden deneyin.',
  },
  en: {
    'yen.alt': 'Enter the customer and the lines. Save opens a draft; the number is assigned when it is sent.',
    'yen.musteri-ad': 'Customer name',
    'yen.musteri-eposta': 'Email',
    'yen.musteri-telefon': 'Phone',
    'yen.para': 'Currency',
    'yen.sekme-teslim': 'Delivery',
    'yen.sekmeler': 'Quote sections',
    'yen.sekme-kapali': 'This section is not available yet.',
    'yen.urun-yok': 'No matching product.',
    'yen.urun-hata': 'Product search failed; try again shortly.',
    'yen.urun-yetkisiz': 'You are not allowed to search products.',
    'yen.kalem-bos': 'No lines yet. Add a product from the box above.',
    'yen.sil': 'Delete line',
    'yen.kalem-sayisi': '{n} lines',
    'yen.ara-toplam': 'Subtotal',
    'yen.kdv': 'VAT {oran}%',
    'yen.iskonto-yok': 'A draft has no discount; the discount is entered when sending.',
    'yen.kaydet': 'Save',
    'yen.kaydediliyor': 'Saving…',
    'yen.kaydedildi': 'Draft opened. The number is assigned when it is sent.',
    'yen.listeye-don': 'Back to quotes',
    'yen.zorunlu': 'This field is required.',
    'yen.gecersiz': 'Invalid value.',
    'yen.hata-sayi': 'Some fields need fixing: see the marked fields.',
    'yen.hata-kalem-yok': 'Add at least one line.',
    'yen.hata-kalem-cok': 'At most {n} lines can be added.',
    'yen.hata-yetkisiz': 'You are not allowed to open quotes.',
    'yen.hata-dogrulama': 'The input was not accepted: a product may not exist in this company or may be archived. Check the lines.',
    'yen.hata-ag': 'Connection lost; it could not be confirmed whether the draft was opened. Check the quotes list before saving again.',
    'yen.hata-kayit': 'The draft could not be opened. Try again shortly.',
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
