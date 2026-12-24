/**
 * Teklif listesini adresle paylaşma (STS-51, TSR-198 TL-20; prototip "Paylaş (Ada 10-27)"): adres yalnız model kodu ve adet taşır
 * (`?liste=VRT-1:2,VRT-2:1`), kişisel bilgi ve sunucu kaydı yoktur. Alıcı adresi açınca liste bir kez içe alınır; adres dışarıdan
 * gelir, bu yüzden okurken kod biçimi, adet aralığı ve satır sayısı sınırlanır.
 */

import { EN_COK_ADET, ESKI_EN_COK_ADET } from './liste-deposu'

export interface PaylasimKalemi {
  sku: string
  adet: number
}

export const PAYLASIM_SORGUSU = 'liste'
const EN_COK_KALEM = 50
/** Ürün kodu: harf, rakam ve `.` `_` `-`; ayraç (`:` `,`) ve boşluk kodda yer alamaz. */
const KOD_KALIBI = /^[A-Za-z0-9._-]{1,64}$/

/** `taban` (örn. `https://site/tr/teklif-iste`) + `?liste=…`; boş listede `null`. */
export function listeAdresi(taban: string, kalemler: readonly PaylasimKalemi[]): string | null {
  const gecerli = kalemler.filter((kalem) => KOD_KALIBI.test(kalem.sku)).slice(0, EN_COK_KALEM)
  if (!gecerli.length) return null
  const sorgu = gecerli.map((kalem) => `${kalem.sku}:${Math.min(EN_COK_ADET, Math.max(1, Math.floor(kalem.adet) || 1))}`).join(',')
  return `${taban}?${PAYLASIM_SORGUSU}=${encodeURIComponent(sorgu).replace(/%3A/gi, ':').replace(/%2C/gi, ',')}`
}

/** Adres sorgusundaki `liste` değeri → kalemler. Biçimi bozuk satır atılır, tekrarlanan kod bir kez sayılır, sayı sınırlıdır. */
export function listeOku(ham: string | null | undefined): PaylasimKalemi[] {
  if (!ham) return []
  const kalemler = new Map<string, number>()
  for (const parca of ham.split(',')) {
    if (kalemler.size >= EN_COK_KALEM) break
    const [sku = '', ham_adet = ''] = parca.split(':')
    if (!KOD_KALIBI.test(sku) || kalemler.has(sku)) continue
    const adet = Number(ham_adet)
    // Okurken eski sınıra (9999) kadar korunur: 999'u aşan adet sessizce kesilmez, listede görünür uyarı doğurur (`adetSiniriAsildi`).
    kalemler.set(sku, Number.isFinite(adet) ? Math.min(ESKI_EN_COK_ADET, Math.max(1, Math.floor(adet))) : 1)
  }
  return [...kalemler].map(([sku, adet]) => ({ sku, adet }))
}

export type PaylasimSonucu = 'paylasildi' | 'kopyalandi' | null

/** Telefonda paylaşım menüsü, yoksa bağlantıyı panoya kopyalar; vazgeçilirse ya da ikisi de yoksa `null`. */
export async function adresiPaylas(
  adres: string,
  ortam: {
    share?: (veri: { title: string; url: string }) => Promise<void>
    yaz?: (metin: string) => Promise<void>
  },
  baslik = 'VentHub',
): Promise<PaylasimSonucu> {
  if (ortam.share) {
    try {
      await ortam.share({ title: baslik, url: adres })
      return 'paylasildi'
    } catch (hata) {
      if (hata instanceof Error && hata.name === 'AbortError') return null
    }
  }
  if (ortam.yaz) {
    try {
      await ortam.yaz(adres)
      return 'kopyalandi'
    } catch {
      return null
    }
  }
  return null
}
