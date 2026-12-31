/**
 * Hava perdesi gövde boyu (TSR-334), m: ürün kodu → cihazın kapı boyunca uzunluğu. Saf modül, içe alım yok (istemci gövdesine küçük tablo olarak girer).
 * Kaynak: Vortice AIR DOOR RANGE (Air_Conditioning_Air_Door_2.pdf, 07/15) s.7 "DIMENSIONS" tablosu, A sütunu (mm);
 * ürün kaydındaki `technical_specs.size_a_mm` sekiz üründe aynı değeri taşır (31 Aralık 2026'da karşılaştırıldı).
 * `hesap-kaynak-2026-12-11.json` Design kopyası olarak değişmeden durur; boylar `veri.ts`'te modele eklenir. Yeni perde modeli buraya da yazılır (`perde-govde.test.ts` ölçer).
 * Katalogdaki "kapı genişliği" (`kapiM`, AVenS 2026 s.64) ayrı büyüklüktür: modelin örttüğü en geniş kapı; en küçüğü 1 m, gövdesi 0,9 m.
 */
export const PERDE_GOVDE_M: Readonly<Record<string, number>> = {
  'VRT-65195': 0.9,
  'VRT-65196': 1.2,
  'VRT-65197': 1.5,
  'VRT-65198': 2,
  'VRT-65155': 0.95,
  'VRT-65156': 0.95,
  'VRT-65157': 1.23,
  'VRT-65158': 1.51,
}

/** En kısa cihazın gövde boyu: kapı bundan darsa hiçbir model kapıya sığmaz (`SINIR_ALT.hpEn`). */
export const enKucukGovde = (govde: Readonly<Record<string, number>>): number => Math.min(...Object.values(govde))
