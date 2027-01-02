/**
 * Karşılaştır sayfasının SKU ayıklayıcısı (URN-270): hem sunucu ucu hem istemci ucu kullanır, bu yüzden bağımlılıksız küçük modüldür
 * (istemci paketine rota tablosu ve katalog kodu girmez).
 */
export const KARSILASTIR_EN_COK = 4
/**
 * Aday üst sınırı (KS-6, prototip `Karsilastir.dc.html:52`: `ham.filter(katalogda var).slice(0, 4)`): önce katalogda olmayan kod düşer, sonra en çok 4 model kalır;
 * baştaki kod yoksa sonraki aday yerini alır. Sorgu ucunun DB yükü bu sınırla bağlıdır (URN-358, OPS kararı).
 */
export const KARSILASTIR_ADAY_EN_COK = 8
const SKU_BICIMI = /^[A-Z0-9][A-Z0-9._-]{0,39}$/

/** Ham sorgu dizgisinden (virgül ya da boşlukla ayrılmış) kanonik SKU listesi: büyük harf, biçimi geçen, tekil, en çok `sinir` (varsayılan 4). */
export function skulerAyikla(ham: string | null | undefined, sinir: number = KARSILASTIR_EN_COK): string[] {
  if (ham === null || ham === undefined) return []
  const cikti: string[] = []
  for (const parca of ham.split(/[\s,]+/)) {
    const sku = parca.trim().toUpperCase()
    if (SKU_BICIMI.test(sku) && !cikti.includes(sku)) cikti.push(sku)
    if (cikti.length >= sinir) break
  }
  return cikti
}
