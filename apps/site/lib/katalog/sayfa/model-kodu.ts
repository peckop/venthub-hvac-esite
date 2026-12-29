/**
 * Liste satırının kodu (prototip katalog.js:423 `kod: r[1]`, "VRT-11966 · AC · Ariett"): model kodu, yoksa SKU. Canlıda `model_kodu` 1306 modelin hepsinde boştur (29 Aralık
 * 2026, SELECT: toplam 1306, boş 1306, yayında 1301/1301), bu yüzden fiilen SKU yazılır. Tür, grup ve seri listesi aynı kuralı buradan alır (URN-426).
 */
export function modelListeKodu(model: { model_kodu: string | null; sku: string }): string {
  const kod = model.model_kodu?.trim() ?? ''
  return kod !== '' ? kod : model.sku
}
