/**
 * Panel › Ürün kartı istemci metni (TSR-260 PR1). Bu dosya `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4): sayfanın sunucu
 * bileşeni bu anahtarları sözlükten seçip `metin` olarak verir.
 *
 * İki küme (ölçen test: `kart-metin.test.ts`):
 *  - `KART_ANAHTARLARI`: gerçek sözlükte (üretilmiş `tr.ts`/`en.ts` ya da `site-ek.ts`) bulunan anahtarlar; prototip anahtarına bağlanır, yineleme yok.
 *  - `KART_YENI_METIN`: prototipte karşılığı olmayan anahtarlar. Sözlük sahibi `site-ek.ts` bu PR'ın dosya alanında DEĞİLDİR (Satış şeridi yazar); anahtarlar
 *    sözlüğe girene dek metin burada durur ve `kartMetniDilden` yalnız sözlükte BULUNMAYAN anahtar için bunu kullanır. Sözlüğe girince test kırmızı olur
 *    ve bu tablodan ilgili satır SİLİNİR (iki yerde aynı anahtar yaşamaz).
 */
export const KART_ANAHTARLARI = [
  // konum, sekmeler (UK-1, UK-2). "Diğer": sığmayan sekmelerin menüsü.
  'pn.urunler', 'pn.konum', 'ks.sekme', 'pk.b-diger',
  'pk.s-genel', 'pk.s-teknik', 'pk.s-gorsel', 'pk.s-satis', 'pk.s-tedarik', 'pk.s-iliski', 'pk.s-agac', 'se.gecmis',
  // başlık, alt satır, yükleniyor (HL-1)
  'pk.yeni', 'pk.alt', 'pk.alt-merkezi', 'ds.konum-yuk', 'pu.yukleniyor',
  // kayıt çubuğu (UK-4) ve arka ucu olmayan her öğe için tek anahtar
  'ma.kayitli', 'ma.yeni-kayitsiz', 'ma.kaydet', 'tm.vazgec', 'pu.henuz-acik-degil',
  // üst eylemler (UK-5): arka ucu olmayan düğmeler yerinde, devre dışı
  'pk.foyden', 'pk.sitede-gor', 'pk.stok-hareket',
  // özet bandı (UK-3)
  'pk.ob-stok', 'pk.ob-yolda', 'pk.ob-ayrilmis', 'pk.ob-son-alis', 'pk.ob-satis',
  // Genel sekmesi (UK-7, UK-12, VB-1..VB-14)
  'pk.temel', 'st.c-urun-kod', 'pu.ek-kod', 'pu.ek-seri', 'pu.marka', 'pu.ek-ad', 'ma.dil-vars-TR', 'ma.dil-vars-EN',
  'pk.aciklama', 'pk.kisa', 'pk.madde', 'pu.durum', 'pu.d-gorunur', 'pu.d-gizli', 'pu.d-arsiv', 't.yalniz-teklif', 'ds.teklif-evet', 'ds.teklif-hayir', 'pf.kdv-oran',
  'pk.merkezi-salt',
  // Teknik sekmesi (UK-10)
  'pk.teknik', 'pk.oz-ad', 'pk.oz-deger', 'pk.teknik-yok', 'pk.s-var',
  // hata hâli (HL-3)
  'tx.tekrar',
  // yazma (PR2): kayıt çubuğu durum satırı (UK-4) ve eksik alan özeti
  'ma.degisti', 'ma.kaydedildi-kisa', 'pk.eksik',
  // yazma hataları ve eylemler: başka ekranların mevcut anahtarları (yineleme yok)
  'hs.k-adr-zorunlu', 'ys.kod-var', 'pn.sag-yenile', 'hb.h-yetki', 'pk.urunlere', 'pu.ek-seri-sec',
  // kaydedilmemiş değişiklikte menü çıkış sorusu (HL-11)
  'pn.degisti-cik',
] as const

/** Prototipte karşılığı olmayan anahtarlar (sözlüğe girene dek). TR ve EN anahtar kümeleri eşittir (test). */
export const KART_YENI_METIN = {
  tr: {
    'pk.kod-degistir': 'Kodu değiştir',
    'pk.unopim-firma': 'Durum, teklif modu ve KDV oranı firmaya aittir; bu üçü değiştirilebilir.',
    'pk.teknik-ham-not': 'Özellik adları ham anahtar olarak gösterilir; alan sözlüğü henüz açık değil.',
    'pk.okunamadi': 'Ürün okunamadı. Kayıt yok demek değil, okuma başarısız oldu; biraz sonra yeniden deneyin.',
    'pk.yetkisiz': 'Bu ürünü görme yetkiniz yok.',
    'pk.h-gecersiz': 'Değer geçerli değil.',
    'pk.h-genel': 'Girilen değerler kabul edilmedi. Alanları kontrol edin.',
    'pk.kayit-yapilamadi': 'Kayıt yapılamadı.',
    'pk.kayit-ag': 'Kayıt yapılamadı, bağlantıyı kontrol edin. Girdileriniz korundu.',
    'pk.eski-surum': 'Bu ürün siz çalışırken değişti. Yenileyin; girdileriniz Değişikliklerimi göster altında saklanır.',
    'pk.degisikliklerim': 'Değişikliklerimi göster',
    'pk.degisikliklerim-not': 'Yenilemeden önce girdiğiniz değerler (kaydedilmedi):',
    'pk.yok-artik': 'Bu ürün artık yok.',
    'pk.seri-yok': 'Seri listesi okunamadı ya da boş; yeni seri ekleme henüz açık değil. Ürün eklenemez.',
    'pk.kod-ac': 'Satırda görünecek kod: büyük harf, rakam ve tire.',
    'pk.madde-ac': 'Her satıra bir madde yazın.',
    'pk.kaydediliyor': 'Kaydediliyor…',
    'pk.teknik-salt': 'Bu değer burada düzenlenemez.',
  },
  en: {
    'pk.kod-degistir': 'Change code',
    'pk.unopim-firma': 'Status, quote mode and VAT rate belong to your company; these three can be changed.',
    'pk.teknik-ham-not': 'Property names are shown as raw keys; the field dictionary is not available yet.',
    'pk.okunamadi': 'The product could not be read. This does not mean it is missing; the read failed, try again shortly.',
    'pk.yetkisiz': 'You do not have access to this product.',
    'pk.h-gecersiz': 'This value is not valid.',
    'pk.h-genel': 'The values were not accepted. Check the fields.',
    'pk.kayit-yapilamadi': 'The record could not be saved.',
    'pk.kayit-ag': 'Could not save, check your connection. Your input is kept.',
    'pk.eski-surum': 'This product changed while you were working. Refresh; your input is kept under Show my changes.',
    'pk.degisikliklerim': 'Show my changes',
    'pk.degisikliklerim-not': 'Values you entered before refreshing (not saved):',
    'pk.yok-artik': 'This product no longer exists.',
    'pk.seri-yok': 'The series list could not be read or is empty; adding a new series is not available yet. A product cannot be added.',
    'pk.kod-ac': 'The code shown on the row: capital letters, digits and hyphens.',
    'pk.madde-ac': 'Write one item per line.',
    'pk.kaydediliyor': 'Saving…',
    'pk.teknik-salt': 'This value cannot be edited here.',
  },
} as const

export type KartYeniAnahtar = keyof (typeof KART_YENI_METIN)['tr']

export const KART_YENI_ANAHTARLAR = Object.keys(KART_YENI_METIN.tr) as KartYeniAnahtar[]

/** Ekranın istediği her anahtar (sözlükte bulunan + sözlüğe girmeyi bekleyen). */
export const KART_TUM_ANAHTARLAR: readonly string[] = [...KART_ANAHTARLARI, ...KART_YENI_ANAHTARLAR]

export type UrunKartiMetni = Readonly<Record<string, string>>
