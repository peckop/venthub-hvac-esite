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
  // sözlüğe girdi (#3741): kod değiştirme, firma notu, ham anahtar notu, okuma hatası, yetki
  'pk.kod-degistir', 'pk.unopim-firma', 'pk.teknik-ham-not', 'pk.okunamadi', 'pk.yetkisiz',
  // sözlüğe girdi (STS-99 ek): kayıt hataları, eski sürüm, değişikliklerim, açıklamalar
  'pk.h-gecersiz', 'pk.h-genel', 'pk.kayit-yapilamadi', 'pk.kayit-ag', 'pk.eski-surum', 'pk.degisikliklerim', 'pk.degisikliklerim-not', 'pk.yok-artik',
  'pk.seri-yok', 'pk.kod-ac', 'pk.madde-ac', 'pk.kaydediliyor', 'pk.teknik-salt',
] as const

/** Prototipte karşılığı olmayan anahtarlar (sözlüğe girene dek). TR ve EN anahtar kümeleri eşittir (test). */
export const KART_YENI_METIN: { readonly tr: Readonly<Record<string, string>>; readonly en: Readonly<Record<string, string>> } = {
  tr: {},
  en: {},
}

export type KartYeniAnahtar = string

export const KART_YENI_ANAHTARLAR = Object.keys(KART_YENI_METIN.tr) as KartYeniAnahtar[]

/** Ekranın istediği her anahtar (sözlükte bulunan + sözlüğe girmeyi bekleyen). */
export const KART_TUM_ANAHTARLAR: readonly string[] = [...KART_ANAHTARLARI, ...KART_YENI_ANAHTARLAR]

export type UrunKartiMetni = Readonly<Record<string, string>>
