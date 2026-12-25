/**
 * Panel › Ölçü birimleri metni (URN-389). Saf modül: `@/i18n` içe ALMAZ (istemci bileşeni tam sözlüğü taşımaz, kural 4); sayfanın sunucu bileşeni
 * bu anahtarları sözlükten seçip `metin` olarak verir (`app/[lang]/(panel)/panel/olcu-birimleri/metin-dilden.ts`).
 * Bütün anahtarlar üretilmiş sözlükte vardır (`pn.k-birim`, `st.bi-*`, `ol.*`: #3820); yedek metin yoktur. Anahtar adları sözlükle birebirdir.
 */

export const BIRIM_ANAHTARLARI = [
  // başlık, sütun adı "Tam sayı", yeni birim alanı (devre dışı), arka ucu olmayan öğe, temizleme, yükleniyor, durumlar
  'pn.k-birim', 'st.bi-tam', 'st.bi-yeni', 'st.bi-yeni-yer', 'st.bi-ekle',
  'pu.henuz-acik-degil', 'pu.temizle', 'liste.yukleniyor', 'liste.okunamadi', 'liste.yetkisiz',
  // ekranın kendi metni (prototip ol.*)
  'ol.birim-ac', 'ol.c-kod', 'ol.c-ad', 'ol.bos', 'ol.pasif', 'ol.kullanimda-n', 'ol.kullanilmiyor', 'ol.yeni-ad', 'ol.yer-ad-birim',
] as const

export type BirimMetni = Readonly<Record<string, string>>
