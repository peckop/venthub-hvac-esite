/**
 * Panel › Mağaza ayarları (Ödeme ve kargo, Yasal ve arama motoru, Site bilgileri; TSR-263) metin anahtarları. Bu dosya `@/i18n` içe ALMAZ (bileşenler tam
 * sözlüğü taşımaz, kural 4): sayfanın sunucu bileşeni bu anahtarları sözlükten seçip `metin` olarak verir (`magazaMetniDilden`). Kalıp `firma-metin.ts` ile aynıdır.
 * Üç ekran tek listeyi paylaşır (yineleme yok); ölçen test: `magaza-metin.test.ts` (her anahtar iki dilde sözlükte dolu).
 * Anahtarların çoğu prototip sözlüğündedir ("Tanımlı değil" = `dt.tanimsiz`, küçük harfli; çizimde baş harfi büyütülür); `ma.kip-istek`, `ma.satis-*` ve `fb.magaza-*` `i18n/sozluk/site-ek.ts`'tedir.
 */
export const MAGAZA_ANAHTARLARI = [
  // "Henüz açık değil" (Site görünümü satırı); TSR-288: başlık satırı kırıntısı + telefon geri oku (prototip), okuma ekranlarında kayıt çubuğu yok
  'pu.henuz-acik-degil', 'pn.anasayfa', 'pn.geri',
  // sayfa başlıkları ve alt satırlar (MA-1)
  'pn.site-satis', 'ma.alt-odeme', 'pn.site-yasal', 'ma.alt-yasal', 'pn.site-bilgi', 'ma.alt-site',
  // yükleniyor, okunamadı, yetkisiz
  'ds.konum-yuk', 'pu.yukleniyor', 'tx.tekrar', 'fb.magaza-okunamadi', 'fb.magaza-yetkisiz', 'dt.tanimsiz',
  // satış kartı (MA-9) ve satış durumu (MM-9)
  'ma.satis', 'ma.kip-istek', 'ma.kip-teklif', 'ma.kip-satis', 'ma.kip-ikisi', 'ma.fiyat', 'ma.fiyat-dahil', 'ma.fiyat-haric', 'ma.fiyat-gizli',
  'ma.stok', 'ma.stok-goster', 'ma.stok-sor', 'ma.stok-yok', 'ma.montaj', 'ma.montaj-var', 'ma.montaj-yok',
  'ma.satis-simdi', 'ma.satis-not', 'ma.satis-okunamadi', 't.acik', 't.kapali',
  // teklif notu (MA-10)
  'ma.teklif-not',
  // ödeme (MA-11)
  'ma.odeme-b', 'ma.odKart', 'ma.taksit', 'ma.taksit-1', 'ma.taksit-3', 'ma.taksit-6', 'ma.taksit-9', 'ma.taksit-12', 'ma.odHavale', 'ma.iban', 'ma.ibanAd', 'ma.kapida',
  // kargo (MA-12) ve teslimat (MA-13)
  'ma.kargo-b', 'ma.kTur', 'ma.kTur-sabit', 'ma.kTur-esik', 'ma.kTur-agirlik', 'ma.kUcret', 'ma.kargo', 'ma.kKg', 'ma.kTaban', 'ma.teslim', 'ma.kMaxKg', 'ds.birim-agirlik',
  'ma.teslimat-b', 'ma.tKargo', 'ma.tMagaza', 'ma.tNakliye',
  // yasal ve arama motoru (MA-16)
  'ma.seo-baslik', 'ma.seo-aciklama', 'ma.seo-ac', 'ma.karakter', 'ma.metinler', 'ma.kvkk', 'ma.mesafeli', 'ma.iade', 'pk.sitede-gor',
  // site bilgileri (MA-14, MA-15)
  'pn.site-tanitim', 'ma.tanitim', 'ma.tanitim-ac', 'pn.site-gorunum', 'ma.gorunum-ac', 'ma.katalog', 'kt.baslik', 'kt.kisa',
  // katalog ayarı: yeni seri açarken marka zorunlu (OPS-988); kayıt çubuğu (AyarKabugu) ve hata bandı
  'ma.marka-zorunlu', 'ma.marka-zorunlu-ac', 'pn.kayit', 'ma.kaydet', 'tm.vazgec', 'ks.ipucu-kaydet', 'ma.degisti', 'ma.kayitli', 'pk.kaydediliyor', 'pn.degisti-cik', 'pn.sag-yenile',
  'fb.magaza-eski', 'fb.magaza-kayit-ag', 'fb.magaza-kayit-hata', 'fb.magaza-kayit-yetkisiz',
] as const

export type MagazaMetni = Readonly<Record<string, string>>
