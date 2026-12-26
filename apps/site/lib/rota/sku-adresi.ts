import type { Dil } from '../dil'
import { ROTA_TABLOSU } from './tablo'

/**
 * SKU → model sayfası adresi (ALT-265). Eski sitenin `?sku=` taşıyan model adresleri (URN-157 eşleme tablosunda 882 satır)
 * proxy'de bu arama ile model sayfasına gider. Kaynak rota tablosunun kendisidir (`tur: 'urun'`, kimlik = SKU): ayrı eşleme
 * tablosu, ikinci doğruluk kaynağı ve veritabanı sorgusu yoktur (kural 12). Dizin ilk çağrıda bir kez kurulur.
 */
let dizin: ReadonlyMap<string, string> | null = null

function dizinKur(): ReadonlyMap<string, string> {
  const m = new Map<string, string>()
  for (const kayit of ROTA_TABLOSU) {
    if (kayit.tur !== 'urun') continue
    for (const dil of Object.keys(kayit.adres) as Dil[]) {
      const adres = kayit.adres[dil]
      if (adres !== '') m.set(`${dil}|${kayit.kimlik.toUpperCase()}`, adres)
    }
  }
  return m
}

/** O dilde SKU'nun model sayfası adresi; yoksa `null` (çağıran seri sayfasına düşer). SKU büyük/küçük harf fark etmez. */
export function modelAdresiSkudan(dil: Dil, sku: string): string | null {
  dizin ??= dizinKur()
  return dizin.get(`${dil}|${sku.trim().toUpperCase()}`) ?? null
}
