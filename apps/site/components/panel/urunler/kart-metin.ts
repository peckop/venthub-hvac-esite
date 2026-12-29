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
  // komut şeridi grup sekmeleri (liste O-57/O-58): Düzenle, Paylaş ve şerit adı
  'pn.rc3-duzenle', 'pn.rc3-gonder', 'pn.eylemler',
  // özet bandı (UK-3)
  'pk.ob-stok', 'pk.ob-yolda', 'pk.ob-ayrilmis', 'pk.ob-son-alis', 'pk.ob-satis',
  // Genel sekmesi (UK-7, UK-12, VB-1..VB-14)
  'pk.temel', 'st.c-urun-kod', 'pu.ek-kod', 'pu.ek-seri', 'pu.marka', 'pu.ek-ad', 'ma.dil-vars-TR', 'ma.dil-vars-EN',
  'pk.aciklama', 'pk.kisa', 'pk.madde', 'pu.durum', 'pu.d-gorunur', 'pu.d-gizli', 'pu.d-arsiv', 't.yalniz-teklif', 'ds.teklif-evet', 'ds.teklif-hayir', 'pf.kdv-oran',
  'pk.merkezi-salt',
  // Teknik sekmesi (UK-10)
  // Genel özeti satır adları: vitrin kartıyla aynı `kol.<sütun>` metni (URN-423)
  'kol.debi', 'kol.basinc', 'kol.ses', 'kol.guc', 'kol.akim', 'kol.gerilim', 'kol.isitma', 'kol.cap', 'kol.uyumlu',
  'pk.teknik', 'pk.oz-ad', 'pk.oz-deger', 'pk.teknik-yok', 'pk.s-var', 'pk.listede',
  // hata hâli (HL-3)
  'tx.tekrar',
  // yazma (PR2): kayıt çubuğu durum satırı (UK-4) ve eksik alan özeti
  'ma.degisti', 'ma.kaydedildi-kisa', 'pk.eksik',
  // yazma hataları ve eylemler: başka ekranların mevcut anahtarları (yineleme yok)
  'hs.k-adr-zorunlu', 'ys.kod-var', 'pn.sag-yenile', 'hb.h-yetki', 'pk.urunlere', 'pu.ek-seri-sec',
  // kaydedilmemiş değişiklikte menü çıkış sorusu (HL-11)
  'pn.degisti-cik',
  // sözlüğe girdi (#3741): kod değiştirme, firma notu, ham anahtar notu, okuma hatası, yetki
  'pk.unopim-firma', 'pk.teknik-ham-not', 'pk.okunamadi', 'pk.yetkisiz',
  // sözlüğe girdi (STS-99 ek): kayıt hataları, eski sürüm, değişikliklerim, açıklamalar
  'pk.h-gecersiz', 'pk.h-genel', 'sz.h-kayit', 'pk.kayit-ag', 'pk.eski-surum', 'pk.degisikliklerim', 'pk.degisikliklerim-not', 'pk.yok-artik',
  'pk.seri-yok', 'pk.seri-var', 'pk.seri-var-kayitli', 'pk.seri-degisir', 'pk.h-seri-var', 'pk.marka-var', 'pk.marka-ekle', 'pk.seri-liste-okunamadi', 'pu.ek-kod-ac', 'pk.madde-not', 'pk.kaydediliyor', 'pk.teknik-salt',
  // URN-404 (UK-1, UK-3, UK-15, UK-18, UK-22, UK-23): gezinme, bilgi kutusu, eksik bilgiler, ilişkiler, alt kutular. Hepsi üretilmiş sözlükte hazır.
  'pn.onceki', 'pn.sonraki', 'ds.onceki-seri', 'ds.sonraki-seri', 'ds.onceki-seri-yok', 'ds.sonraki-seri-yok',
  'tk.kutu', 'ca.k-eksik', 'tk.kk-eksik', 'kk.duzelt', 'pk.e-gorsel', 'pk.e-teknik', 'pk.e-fiyat', 'pk.e-tedarik', 'pk.e-gtip',
  'pk.k-teklif', 'tk.km-acik', 'tk.hz-kazanilan', 'pk.k-teklif-top', 'pk.k-bag', 'pk.tip',
  'pk.ob-foto-yok', 'pk.ob-foto-n', 'pk.ob-kdv-haric', 'pk.ob-kdv-dahil',
  'pk.il-aksesuar', 'pk.il-zorunlu', 'pk.il-alternatif', 'pk.il-yedek', 'pk.il-uyumsuz', 'pk.il-alt', 'pk.il-bos', 'pk.il-ekle', 'pk.il-tur', 'pn.ac', 'kk.kaldir', 'pp.ac', 'tk.yeni-urun',
  'ur.ek-ub', 'ur.ek-satis', 'ur.ek-depo', 'ur.ek-ilgili', 'ur.ek-sh', 'ur.ek-alis',
  // sekme gövdeleri: Tür, Ürün tipi, Lojistik, Görseller ve belgeler, Satış ve fiyat, Tedarik, Ürün ağacı (veri yolu olmayanlar "Henüz açık değil")
  'pu.tur', 'pu.ek-yeni-seri', 'sf.daha-fazla', 'pk.yeni-marka', 'pk.talep', 'pk.oz-ekle',
  'pk.tip-not', 'pn.diger-islemler', 'pk.b-kg', 'pk.b-adet', 'ds.birim-cap', 'pn.kutu', 'pn.kutu-ac', 'pn.kutu-daralt', 'pk.tip-mamul', 'pk.fat-pol-teslim', 'pk.lj-mensei-ipucu', 'yd.fat-pol', 'yd.gtip', 'yd.mensei', 'yd.barkod',
  'pk.tip-alt', 'pk.fat-pol', 'pk.lojistik', 'pk.lojistik-alt', 'pk.lj-birim', 'pk.lj-gtip', 'pk.lj-mensei', 'pk.lj-agirlik', 'pk.lj-en', 'pk.lj-boy', 'pk.lj-yukseklik', 'pk.lj-koli', 'lc.barkod',
  'pk.gorseller', 'pk.gorsel-alt', 'pk.gorsel-ozet', 'pk.gorsel-ekle', 'pk.belgeler', 'pk.belge-alt', 'pk.belge-ekle',
  'pk.satis', 'pk.stok', 'pk.teslim', 'pk.min', 'pk.birim', 'pk.garanti', 'pk.seri-takip', 'pk.bakim', 'pk.carpan', 'pk.alis-birim', 'pk.alis-carpan', 'pk.kademe',
  'tk.a-para', 'pk.fiyat', 'pk.fiyat-not-merkezi', 'pk.kural', 'pk.kural-alt', 'pk.k-min', 'pk.k-kat', 'pk.k-isk', 'pk.k-kapali',
  'yd.isk-ust', 'pk.carpan-ac', 'pk.alis-carpan-ac', 'pk.bakim-ac', 'pk.kademe-ac', 'pk.gun', 'pk.yil', 'pk.ay', 'pk.s-yok', 'pk.s-adet', 'pk.adet', 'pk.b2-adet', 'pk.alis-birim-yok',
  'pf.fiyat', 'pf.para', 'pf.p-TRY', 'pf.p-USD', 'pf.p-EUR', 'pf.fiyat-kdv', 'pf.kdv-haric', 'pf.kdv-dahil',
  'pk.o-satis', 'pk.o-alis', 'pk.o-marj', 'pk.td-ekle', 'pk.il-ipucu', 'tk.sa-urun', 'pk.tedarik-bos', 'pk.tedarik-alt', 'pk.agac-alt', 'pk.ag-ekle', 'pk.ag-miktar',
  // "+ Yeni seri" bloğu (X1) ve "+ Yeni marka" alanı (X2): hepsi üretilmiş sözlükte hazır
  'pu.ek-seri-ad', 'pu.ek-tur-sec', 'pu.marka', 'pu.istege', 'pk.marka-sec', 'pk.marka-ad', 'pk.talep-not', 'pk.seri-ac', 'pk.seri-ac-not', 'pk.kapak', 'pu.ek-foto-dugme',
  // Teknik (T-2, TY-3) ve Görseller ve belgeler (B-6, B-11, B-12..B-14, B-26, B-28) şablon metinleri: hepsi üretilmiş sözlükte hazır
  'pk.teknik-alt', 'pk.tur-yok', 'pk.ana-foto', 'pk.gorsel-dugme', 'pu.ek-foto-ac', 'kt.yukari', 'kt.asagi', 'kt.kaldir', 'pk.belge-dugme', 'pk.belge-not',
  // URN-423 C: Belgeler satırı (vitrin model sayfasındaki katalog satırıyla aynı metinler): tür adı, sayfa, PDF dili, indirme
  'js.Kataloglar', 'ds.belge-sayfa', 'ds.belge-dil-en', 'ds.belge-indir',
  // Geçmiş sekmesi alt yazısı (H-2): üretilmiş sözlükte hazır
  'pk.gc-alt',
  // Yeni ürün boş metinleri (F7): Ürün ağacı ve Geçmiş
  'pk.agac-bos', 'pk.gc-bos',
] as const

/** Prototipte karşılığı olmayan anahtarlar (sözlüğe girene dek). TR ve EN anahtar kümeleri eşittir (test). */
export const KART_YENI_METIN: { readonly tr: Readonly<Record<string, string>>; readonly en: Readonly<Record<string, string>> } = {
  // URN-404: İlişkiler sekmesi okuma hatası (kayıt yok ile okunamadı ayrıdır, HL-3). `site-ek.ts` başka şeridin dosyasıdır: sözlüğe girene dek burada durur.
  tr: {
    'pk.il-okunamadi': 'İlişkili ürünler okunamadı. Kayıt yok demek değil, okuma başarısız oldu; biraz sonra yeniden deneyin.',
    // URN-423: Görseller sekmesi okuma hatası (fotoğraf yok ≠ okunamadı).
    'pk.gorsel-okunamadi': 'Fotoğraflar okunamadı. Fotoğraf yok demek değil, okuma başarısız oldu; biraz sonra yeniden deneyin.',
    // URN-423 C: Belgeler okuma hatası (belge yok ≠ okunamadı).
    'pk.belge-okunamadi': 'Belgeler okunamadı. Belge yok demek değil, okuma başarısız oldu; biraz sonra yeniden deneyin.',
    // Satış ve fiyat fiyat notu (S-47, K-5): prototipteki `pk.fiyat-not` "Fiyat Fiyatlar sayfasıyla aynı kayıttır." diye sözcüğü iki kez yazar; sitede tekrarsız hâli.
    'pk.fiyat-not-fiyatlar': 'Fiyatlar sayfasıyla aynı kayıttır.',
  },
  en: {
    'pk.il-okunamadi': 'Related products could not be read. This does not mean there are none; the read failed, try again shortly.',
    'pk.gorsel-okunamadi': 'The photos could not be read. This does not mean there are none; the read failed, try again shortly.',
    'pk.belge-okunamadi': 'The documents could not be read. This does not mean there are none; the read failed, try again shortly.',
    'pk.fiyat-not-fiyatlar': 'Same record as on the Prices page.',
  },
}

export type KartYeniAnahtar = string

export const KART_YENI_ANAHTARLAR = Object.keys(KART_YENI_METIN.tr) as KartYeniAnahtar[]

/** Ekranın istediği her anahtar (sözlükte bulunan + sözlüğe girmeyi bekleyen). */
export const KART_TUM_ANAHTARLAR: readonly string[] = [...KART_ANAHTARLARI, ...KART_YENI_ANAHTARLAR]

export type UrunKartiMetni = Readonly<Record<string, string>>
