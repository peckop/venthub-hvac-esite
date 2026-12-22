/**
 * Bilgi Merkezi sayfalarının ortak parçaları (TSR-169, şartname BM-1…BM-244). Saf modül: sözlüğe ulaşmaz (INV-YENI-SITE-SOZLUK-3);
 * metin sunucudan `metin` nesnesiyle (sözlük anahtarı → yazı) gelir, anahtar listeleri sunucu tarafının süzmesi içindir.
 */
export { uaMetinKur as bmMetinKur, type UaMetinFn as BmMetinFn, UA_SERIT_ANAHTARLARI as BM_SERIT_ANAHTARLARI, UA_SAYFA_KABI_SINIFI as BM_SAYFA_KABI_SINIFI } from './uygulama-alanlari-ortak'

/** SearchBox'ın çizdiği sözlük anahtarları (DS `SearchBox` M(...) çağrıları). */
export const BM_ARAMA_ANAHTARLARI: readonly string[] = [
  'ds.arama-dogrudan-git', 'ds.arama-ph', 'ds.arama-ph-kisa', 'ds.arama-son', 'ds.arama-yeri',
  'ds.arama-yok-baslik', 'ds.arama-yok-gruplar', 'ds.arama-yok-teklif', 'ds.arama-yok-yazim',
  't.son-baktiklariniz', 't.teklif-iste', 't.temizle', 'tx.aramaIpucu',
  // SearchBox'ın kalan M(...) çağrıları (URN-285: aria-label "⟦t.ara-2⟧" gösteriyordu; kapı bilgi-merkezi-ortak.test.ts):
  't.ara-2', 'ds.arama-en-az-2', 't.urun-gruplari-2', 't.geri-2',
]

/**
 * Liste sayfasının çizdiği sözlük anahtarları (BM-195, BM-196, OPS hükmü 3 ve 8).
 * `ds.bm-liste-alt`, `ds.bm-ara` ve `ds.bm-bos` bugün sözlükte YOK (Ürün ekler, TR+EN birlikte): yokken gövde mevcut `tx.e_destekKisa`,
 * `tx.e_destekAraPhN` ve `tx.e_esleYok` + `ds.arama-yok-yazim` çiftine düşer (TR doğru; EN karşılıkları başka sayfanın cümlesidir).
 */
export const BM_LISTE_ANAHTARLARI: readonly string[] = [
  'ds.rehberler', 'ds.bm-liste-alt', 'tx.e_destekKisa', 'ds.bm-ara', 'tx.e_destekAraPhN', 'ds.bm-bos',
  'ds.bm-konular', 'ds.bm-tum-yazilar', 'ds.bm-yazi-sayi', 't.tumu', 'tx.e_esleYok', 'ds.arama-yok-yazim', 'ds.yazi-okuma', 'tx.e_anasayfa',
  ...BM_ARAMA_ANAHTARLARI,
]
