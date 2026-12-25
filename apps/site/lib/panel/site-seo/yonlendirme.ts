import { GONE_SATIRLARI, type GoneSatiri } from '@/lib/yonlendirme/gone'
import { HARITA_SATIRLARI, type HaritaSatiri } from '@/lib/yonlendirme/harita'

import type { YonlendirmeOkuma, YonlendirmeSatiri } from './tipler'

/**
 * Yönlendirmeler listesi (SS-14, OPS kararı 25 Aralık): sitenin `proxy.ts`inin GERÇEKTEN kullandığı iki tablo salt okunur gösterilir: eski adres → yeni adres
 * 308 haritası (`HARITA_SATIRLARI`) ve kalkmış adresler 410 (`GONE_SATIRLARI`, hedefsiz). Kayıt tablosu ve ziyaret sayısı yoktur, uydurulmaz; türler 301/302 değil
 * sitenin verdiği gerçek durum kodudur. Statik veridir: ağ ve veritabanı yok, hata yolu yok (boş küme `bos`).
 *
 * Şartname SM-8 ("adres.json taşıma yönlendirmeleri bu listede gösterilmez") BU KARARLA ÇELİŞİR: gösterilen veri tam o taşıma tablosudur. OPS kararı kazanır.
 * Harita ile 410 kümesi kesişemez (INV-ADRES-HARITA-1); yine de aynı eski adres iki kez gelirse ilki kalır (308 önce).
 */
export function yonlendirmeSatirlari(harita: readonly HaritaSatiri[] = HARITA_SATIRLARI, gone: readonly GoneSatiri[] = GONE_SATIRLARI): YonlendirmeOkuma {
  const gorulen = new Set<string>()
  const satirlar: YonlendirmeSatiri[] = []
  for (const [eski, yeni] of harita) {
    if (gorulen.has(eski)) continue
    gorulen.add(eski)
    satirlar.push({ eski, yeni, tur: '308' })
  }
  for (const [eski] of gone) {
    if (gorulen.has(eski)) continue
    gorulen.add(eski)
    satirlar.push({ eski, yeni: null, tur: '410' })
  }
  return satirlar.length === 0 ? { durum: 'bos' } : { durum: 'tamam', satirlar }
}
