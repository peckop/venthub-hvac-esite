/**
 * Panel › Ayarlar › Firma bilgileri metni (TSR-256 PR1). Bu dosya `@/i18n` içe ALMAZ (bileşenler tam sözlüğü taşımaz, kural 4): sayfanın sunucu
 * bileşeni bu anahtarları sözlükten seçip `metin` olarak verir. Kalıp `components/panel/urunler/kart-metin.ts` ile aynıdır.
 *
 * İki küme (ölçen test: `firma-metin.test.ts`):
 *  - `FIRMA_ANAHTARLARI`: gerçek sözlükte (üretilmiş `tr.ts`/`en.ts` ya da `site-ek.ts`) bulunan anahtarlar; prototip anahtarlarına bağlanır, yineleme yok.
 *  - `FIRMA_YENI_METIN`: sözlükte karşılığı olmayan anahtarlar. Sözlük sahibi `site-ek.ts` bu işin dosya alanında DEĞİLDİR (Satış şeridi yazar);
 *    anahtarlar sözlüğe girene dek metin burada durur, `firmaMetniDilden` yalnız sözlükte BULUNMAYAN anahtar için bunu kullanır. Sözlüğe girince
 *    test kırmızı olur ve bu tablodan ilgili satır SİLİNİR (iki yerde aynı anahtar yaşamaz).
 */
export const FIRMA_ANAHTARLARI = [
  // kabuk (MA-1): başlık, alt satır, kırıntı + telefon geri oku (prototip başlık satırı; TSR-288), kayıt çubuğu, logo için "Henüz açık değil"
  'pn.anasayfa', 'pn.geri', 'pn.firma', 'ma.alt-firma', 'ma.kayitli', 'ma.kaydet', 'tm.vazgec', 'pn.kayit', 'ks.ipucu-kaydet', 'pu.henuz-acik-degil',
  // yükleniyor ve hata hâlleri
  'ds.konum-yuk', 'pu.yukleniyor', 'tx.tekrar', 'fb.okunamadi', 'fb.yetkisiz',
  // Düzenleme ve kayıt durumları (PR2; `fb.*` site-ek.ts'te, `pn.degisti-cik` ve `pk.kaydediliyor` mevcut sözlükte)
  'ma.degisti', 'fb.gecersiz', 'ca.secilmedi', 'pn.sag-yenile','fb.eski', 'fb.kayit-ag', 'fb.kayit-hata', 'fb.kayit-yetkisiz',
  'pn.degisti-cik', 'pk.kaydediliyor', 'ma.fy-hata-ayni', 'ma.fy-hata-etiket', 'ma.fy-hata-kayit', 'ma.fy-hata-mersis', 'ma.fy-hata-tckn', 'ma.fy-hata-vkn',
  // Kimlik (MA-3)
  'ma.kimlik', 'ma.firma-ad', 'ma.logo', 'ma.logo-ac', 'ma.logo-var', 'tm.logo-dugme',
  // İletişim (MA-4)
  'ma.iletisim', 'ma.tel', 'ma.whatsapp', 'ma.eposta', 'ma.saat', 'ma.adres', 'ma.instagram', 'ma.linkedin',
  // Yasal bilgiler (MA-5)
  'ma.fy-yasalB', 'ma.fy-yasalAlt', 'ma.fy-kunye-eksik', 'ma.fy-kisi', 'ma.fy-kisi-tuzel', 'ma.fy-kisi-sahis',
  'ma.fy-unvan', 'ma.fy-unvan-ac', 'ma.fy-vkn', 'ma.fy-tckn', 'ma.fy-vd', 'ma.fy-mersis', 'ma.fy-mersis-ac', 'ma.fy-sicil', 'ma.fy-sicil-ac',
  // e-Belge (MA-6)
  'ma.fy-ebelgeB', 'ma.fy-ebelgeAlt', 'ma.fy-eb', 'ma.fy-eb-efatura', 'ma.fy-eb-earsiv', 'ma.fy-eb-yok',
  'ma.fy-entegrator', 'ma.fy-gb', 'ma.fy-pk', 'ma.fy-etiket-ac',
  // Belgede banka hesapları (MA-7)
  'ma.fy-bankaB', 'ma.fy-bankaAlt', 'ma.fy-bankaYok', 'ma.fy-bankaGit',
  // Para ve dönem (MA-8)
  'ma.fy-paraB', 'ma.fy-paraAlt', 'ma.fy-para', 'ma.fy-para-TRY', 'ma.fy-para-USD', 'ma.fy-para-EUR', 'ma.fy-maliyil',
] as const

/** Sözlükte karşılığı olmayan anahtarlar (sözlüğe girene dek). TR ve EN anahtar kümeleri eşittir (test). */
export const FIRMA_YENI_METIN: { readonly tr: Readonly<Record<string, string>>; readonly en: Readonly<Record<string, string>> } = {
  // `fb.*` anahtarları PR2'de `i18n/sozluk/site-ek.ts`'e girdi (Satış şeridinin tek seferlik izniyle); bu tablo şimdilik boştur.
  tr: {},
  en: {},
}

export const FIRMA_YENI_ANAHTARLAR = Object.keys(FIRMA_YENI_METIN.tr)

/** Ekranın istediği her anahtar (sözlükte bulunan + sözlüğe girmeyi bekleyen). */
export const FIRMA_TUM_ANAHTARLAR: readonly string[] = [...FIRMA_ANAHTARLARI, ...FIRMA_YENI_ANAHTARLAR]

export type FirmaMetni = Readonly<Record<string, string>>
