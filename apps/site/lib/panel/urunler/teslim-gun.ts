/**
 * Teslim günü (URN-409): `katalog_model.teslim_gun`, tam sayı 0-365; NULL = belirtilmemiş, 0 = stoktan hemen (veritabanı kısıtı `katalog_model_teslim_gun_ck`).
 * Form (`kart-form.ts`), sunucu doğrulaması (`yazma-dogrulama.ts`), kart okuması ve içe aktarma (`ice-aktar/satir-dogrula.ts`) AYNI sınırı ve AYNI okuyucuyu kullanır.
 * Aralık dışı ya da okunamayan metin `hata` döner: çağıran alan hatası ya da satır uyarısı yazar; değer sessizce boş (NULL) yazılmaz.
 */

export const TESLIM_GUN_EN_AZ = 0
export const TESLIM_GUN_EN_COK = 365

export const teslimGunuMu = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= TESLIM_GUN_EN_AZ && x <= TESLIM_GUN_EN_COK

export type TeslimOkuma = { tur: 'bos' } | { tur: 'hata' } | { tur: 'deger'; gun: number }

/** Boşluk olarak sayılanlar: ASCII boşluk ve bölünmez boşluk (CSV hücresinde sık gelir). */
const bosluklariKirp = (metin: string): string => metin.replace(/^[\s\u00a0]+|[\s\u00a0]+$/g, '')

/** Yalnız ASCII rakam: işaret, ondalık, binlik, birim ve bilimsel yazım okunamayan sayılır. */
export function teslimMetniniOku(metin: string): TeslimOkuma {
  const m = bosluklariKirp(metin)
  if (m === '') return { tur: 'bos' }
  if (!/^[0-9]{1,6}$/.test(m)) return { tur: 'hata' }
  const gun = Number(m)
  return teslimGunuMu(gun) ? { tur: 'deger', gun } : { tur: 'hata' }
}
