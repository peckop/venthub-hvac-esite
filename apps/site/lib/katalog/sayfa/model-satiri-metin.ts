import type { SozlukAnahtari } from '@/i18n'

/**
 * DS model satırının (`ModelRow`) istediği sözlük anahtarları: satırı çizen HER yüzey (arama, grup, seri, model, ürün türü) metin parçasına bunu katar
 * (URN-275: grup listesinde rozet '⟦t.yeter-2⟧' yazdı). Kapı: model-satiri-anahtar.test.ts DS kaynağını tarar.
 */
/** `ModelRow` (+ `AdetHap`, `QuoteRequestButton`, `CompareButton`, `bicim.kdvEtiket`) kaynağındaki `M('...')` çağrıları. */
export const MODEL_SATIRI_ANAHTARLARI = [
  'ds.fiyat-icin-teklif',
  'ds.kaydir-kiyasla',
  'ds.kaydir-kiyastan-cikar',
  'ds.kaydir-listeden-cikar',
  'ds.kaydir-sepetten-cikar',
  'ds.kaydir-teklife',
  'ds.seri-gorseli',
  'ds.teklif-ekle',
  'ds.teklif-listede',
  'ds.tost-cikarildi',
  'ds.tost-eklendi',
  'ds.tost-kiyasa-eklendi',
  'ds.tost-kiyastan-cikti',
  'ds.tost-sepete-eklendi',
  'ds.tost-sepetten-cikarildi',
  'ds.veri-yok',
  't.sepete-ekle',
  't.sinirda-2',
  't.yeter-2',
  't.yetmez-2',
  'ds.teklif-adet-et',
  't.adedi-artir',
  't.adedi-azalt',
  't.listeden-cikar',
  't.sepetten-cikar',
  'ds.sepette',
  'ds.teklif-listesinde',
  't.teklif-listesine-ekle',
  'ds.karsilastirmadan-cikar',
  't.karsilastir-2',
  'ds.kdv-n',
] as const satisfies readonly SozlukAnahtari[]
