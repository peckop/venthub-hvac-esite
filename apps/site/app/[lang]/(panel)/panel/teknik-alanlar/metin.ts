/**
 * Panel › Teknik alanlar metin anahtarları (URN-378). Bu dosya `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4): sayfanın
 * sunucu bileşeni (`metin-dilden.ts`) bu anahtarları sözlükten seçip `metin` olarak verir.
 * Sözlükte OLMAYAN anahtar boş metin verir; eksik olanlar `EKSIK_ANAHTARLAR`'da ve raporda listelidir (ekleme sözlük sahibinin işi).
 * Bilerek KULLANILMAYAN prototip anahtarları: `pt.ozet`, `pt.ozet-n`, `pt.sayfa-yazi`, `pt.grup-n` (sayı iddiası: tür → alan eşlemesi 23 Aralık 2026
 * anlık görüntüsüdür), `pt.suzgecte` ("Süzgeçte" verisi canlıda yok, sütun çizilmez), `pt.ornek` (seçenek/örnek verisi yok).
 */
export const TEKNIK_ANAHTARLARI = [
  // başlık, eylem, durumlar
  'pn.teknik', 'pt.alt', 'pt.talep', 'pu.henuz-acik-degil', 'pu.yukleniyor', 'liste.okunamadi', 'liste.yetkisiz', 'pf.g-bos', 'pt.bos',
  // tür seçici, tablo
  'pu.tur', 'pt.alan', 'pt.birim', 'pt.kullanim', 'pk.listede',
  // devre dışı satır menüsü, toplu eylemler, talep paneli
  'pt.guncelle-iste', 'pt.kodlari-kopyala', 'pt.talep-liste', 'pt.talep-alt', 'pt.alan-ad', 'pt.not', 'pt.not-ac', 'pt.gonder', 'isv.vazgec',
] as const

/** Sözlükte bugün bulunmayan, bu ekranın istediği anahtarlar (ölçüldü: i18n/sozluk/{tr,en,site-ek}.ts). Test bunu doğrular; sözlüğe girince test kırılır ve satır silinir. */
export const EKSIK_ANAHTARLAR: readonly string[] = ['pt.bos']

export type TeknikMetni = Readonly<Record<string, string>>
