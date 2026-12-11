/**
 * Model (SKU) adres parçası: `<slug>-p-<sku küçük harf>` (cetvel: docs/standards/adres-semasi-standard.md A1/A2;
 * üretici kural `lib/rota/kural.ts` `adresUret`, `urun` türü). Ayırıcıyı ve ayrıştırmayı yalnız bu modül tutar; başka
 * dosya `-p-` yazmaz.
 *
 * Çözüm belirsiz değildir: SKU `-p-` içeremez ve `p-` ile başlayamaz (üretici bunu reddeder), slug ise kendi içinde
 * `-p-` taşıyabilir. Bu yüzden SON `-p-` her zaman slug ile SKU'yu ayırır. Katalog tarafında adres dizgisi bir
 * ifade indeksidir (`slug || '-p-' || lower(sku)`) ve PostgREST ifade süzgeci kurmaz; bu yüzden parça önce
 * (slug, SKU) çiftine ayrılır, sorgu iki kolonu ayrı ayrı eşler.
 */
export const MODEL_ADRES_AYIRICISI = '-p-'

/** Küçük harf, rakam ve tek tire (adres kuralı A3). */
const PARCA = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Slug ve SKU'dan adres parçasını kurar (SKU küçük harfe iner). Geçerliliği denetlemez; kural denetimi `adresUret`indir. */
export function modelAdresParcasi(slug: string, sku: string): string {
  return `${slug}${MODEL_ADRES_AYIRICISI}${sku.toLowerCase()}`
}

/**
 * Adres parçasını (slug, SKU) çiftine ayırır; SKU kanonik (büyük harf) döner. Kanonik olmayan parça (büyük harf, boşluk,
 * çift tire, boş slug ya da SKU, ayırıcı yok) `null` verir: bunların 308'i proxy ve sayfa katmanının işidir.
 */
export function modelAdresiniAyir(parca: string): { slug: string; sku: string } | null {
  const konum = parca.lastIndexOf(MODEL_ADRES_AYIRICISI)
  if (konum <= 0) return null
  const slug = parca.slice(0, konum)
  const sku = parca.slice(konum + MODEL_ADRES_AYIRICISI.length)
  if (!PARCA.test(slug) || !PARCA.test(sku)) return null
  return { slug, sku: sku.toUpperCase() }
}
