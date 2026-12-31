/**
 * Hava perdesi gövde boyu (TSR-334), m: ürün kodu → cihazın kapı boyunca uzunluğu. Saf modül, içe alım yok (istemci gövdesine küçük tablo olarak girer).
 * Kaynak: Vortice AIR DOOR RANGE (Air_Conditioning_Air_Door_2.pdf, 07/15) s.7 "DIMENSIONS" tablosu, A sütunu (mm);
 * ürün kaydındaki `technical_specs.size_a_mm` sekiz üründe aynı değeri taşır (31 Aralık 2026'da karşılaştırıldı).
 * `hesap-kaynak-2026-12-11.json` Design kopyası olarak değişmeden durur; boy ve motor gücü `veri.ts`'te modele eklenir. Yeni perde modeli iki tabloya da yazılır (`perde-govde.test.ts` ölçer).
 * TSR-338: cihaz adedi ve ağız genişliği bu boydan çıkar (kapı eninin tamamı örtülür); JSON'daki "kapı genişliği" (`kapiM`, AVenS 2026 s.64) hesaba girmez.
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

/**
 * Fan motorunun gücü, en yüksek hızda, W (TSR-338); ısıtıcının gücü ayrıdır ve buraya girmez.
 * Kaynak: Vortice AIR DOOR RANGE, 2025 baskısı s.6 "MOTOR W max"; 07/15 baskısı s.7 "Fan Power max." sekiz modelde aynı değeri verir.
 * Tabloda olmayan modelde güç satırı çizilmez (Design K7).
 */
export const PERDE_MOTOR_W: Readonly<Record<string, number>> = {
  'VRT-65195': 160,
  'VRT-65196': 200,
  'VRT-65197': 230,
  'VRT-65198': 350,
  'VRT-65155': 160,
  'VRT-65156': 160,
  'VRT-65157': 200,
  'VRT-65158': 230,
}

/** En kısa cihazın gövde boyu: kapı bundan darsa hiçbir model kapıya sığmaz (`SINIR_ALT.hpEn`). */
export const enKucukGovde = (govde: Readonly<Record<string, number>>): number => Math.min(...Object.values(govde))
