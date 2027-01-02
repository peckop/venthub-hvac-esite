import { enKucukGovde, PERDE_GOVDE_M } from './perde-govde'

/**
 * Hesapla girdi üst sınırları (TSR-330) ve hava perdesinin alt sınırları (TSR-334, `SINIR_ALT`). Saf modül: sözlüğe, rotaya, ağa ulaşmaz; sunucuda ve istemcide koşar.
 * Sınırı aşan değer KIRPILMAZ ve hesaba girmez: `ihtiyac`, `perde` ve `jet` o girdiyi geçersiz sayar (sonuç alanı boş hâlde kalır),
 * kutu yanında "En çok …" iletisi `Alan` bileşeninden çıkar. Kutuya yazılan ve adresten gelen değer aynı denetimden geçer.
 *
 * Dayanak (alan başına):
 *  - alan, yuk, deg: OPS kararı (alan ≤ 100.000 m², yükseklik ≤ 100 m, saatlik hava değişimi ≤ 1.000).
 *  - hpEn, hpBoy: `perde()`'nin eski sınırı (canlıdaki kapı eni 10 m, boyu 6 m); değişmedi, buraya taşındı.
 *  - hpIc, hpDis (°C), hpVw (m/s): ÖNERİ, dayanak yok (TSR-338): yazım hatasını yakalayan geniş kutu aralığı; aşan değer yalnız kendi satırını (Dm ya da rüzgâr) boş bırakır.
 *  - jfBoy: OPS kararı (15.000 m; kaydırıcı üst ucu 2000 m kalır, büyüğü kutuya yazılır). jfEn, jfTra: kutunun kaydırıcı üst ucu (200 m, 6000 araç/saat).
 *  - jfYuk: OPS yükseklik kuralı (≤ 100 m).
 *  - jfKap: ÖNERİ, dayanak yok (kaydırıcısı yok); OPS'un üç sınırı gibi geniş bir tavan (100.000 araç).
 *  - jfPay (%): hareket eden araç kapasiteyi aşamaz. jfKarsi (Pa): ÖNERİ, dayanak yok (TSR-340), yazım hatasını yakalayan geniş tavan.
 *  - otBoy, otEn, otYuk: OPS kararı (TSR-332: kat 150 × 100 × 8 m). otToplam: ÖNERİ, dayanak yok (yalnız yönetmelik cümlesini etkiler).
 *  - otKolon, otKanal, otHat, otDirsek: onaylı örneğin kutu aralıkları (HS3-114, HS3-200).
 */
export const SINIR = {
  alan: 100_000,
  yuk: 100,
  deg: 1_000,
  hpEn: 10,
  hpBoy: 6,
  hpIc: 50,
  hpDis: 50,
  hpVw: 30,
  jfBoy: 15_000,
  jfEn: 200,
  jfYuk: 100,
  jfKap: 100_000,
  jfTra: 6_000,
  jfPay: 100,
  jfKarsi: 1_000,
  otBoy: 150,
  otEn: 100,
  otYuk: 8,
  otKolon: 20,
  otToplam: 1_000_000,
  otKanal: 6,
  otHat: 200,
  otDirsek: 20,
} as const

export type SinirAlani = keyof typeof SINIR

/** Kutu metnini sayıya çevirir (virgül ya da nokta ondalık); sayı değilse null. Sonsuz (`1e999`) sınırı aşmış sayılır. */
const oku = (v: unknown): number | null => {
  const x = parseFloat(String(v == null ? '' : v).replace(',', '.'))
  return Number.isNaN(x) ? null : x
}

/** Değer sayı ve alanın üst sınırından büyük mü (sınırın kendisi geçerli). Boş ya da sayı olmayan değer sınır aşımı değildir. */
export function sinirAsti(k: SinirAlani, v: unknown): boolean {
  const x = oku(v)
  return x !== null && x > SINIR[k]
}

/**
 * Alt sınırlar (TSR-334); kural üst sınırla aynı: altındaki değer kırpılmaz, hesaba girmez, kutu yanında "En az …" yazar. Kaydırıcının alt ucu da buradan gelir.
 *  - hpEn: en kısa hava perdesinin gövde boyu (`PERDE_GOVDE_M`, üretici ölçü tablosu); elle sayı yazılmaz, ürün değişince sınır değişir.
 *  - hpBoy: `perde()`'nin eski alt sınırı (canlıdaki 1,5 m); değişmedi, buraya taşındı.
 *  - jfPay (%): kaynağın alt ucu (Krarti & Ayari 2001: kapasitenin %3–20’si). jfKarsi (Pa): karşı basınç hava yönüne terstir, eksi olamaz (TSR-340).
 *  - hpIc, hpDis (°C), hpVw (m/s): üst sınırdaki gibi ÖNERİ, kutu aralığı (TSR-338).
 */
export const SINIR_ALT = {
  hpEn: enKucukGovde(PERDE_GOVDE_M),
  hpBoy: 1.5,
  hpIc: -40,
  hpDis: -40,
  hpVw: 0,
  jfPay: 3,
  jfKarsi: 0,
} as const

export type SinirAltAlani = keyof typeof SINIR_ALT

/** Değer sayı ve alanın alt sınırından küçük mü (sınırın kendisi geçerli). Boş ya da sayı olmayan değer sayılmaz. */
export function sinirAltinda(k: SinirAltAlani, v: unknown): boolean {
  const x = oku(v)
  return x !== null && x < SINIR_ALT[k]
}

/** Sınır yazısının ondalık hanesi: 0,9 → 1, 0,95 → 2, 10 → 0 (sınır iletide yuvarlanmaz). */
export const ondalikHane = (x: number): number => String(x).split('.')[1]?.length ?? 0
