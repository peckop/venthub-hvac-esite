import type { Dil } from '@/lib/dil'
import { secSorguDizgisi } from '@/lib/hesaplayici/hesapla-sec'
import { BAS, MEKANLAR, fanSorgusu, mekanDegistir, type Durum } from './hesapla-durum'

/**
 * Açılış ısıtması sorguları (URN-441): sayfanın GERÇEKTEN attığı fan önerisi sorguları, sayfanın kendi işlevlerinden üretilir (elle liste yok).
 * Birincisi sunucunun ilk HTML için hesapladığı varsayılan durumdur (`BAS`, `ilkOneri` ile aynı `fanSorgusu`); sonrakiler ziyaretçinin ilk tıklayacağı
 * öteki mekânlardır (`mekanDegistir`, istemcinin kullandığı aynı geçiş). Debisi olmayan mekân (ev, depo: alan sorulur) sorgu üretmez, atlanır.
 * Varsayılan durum (`BAS`) ya da mekân tablosu değişirse ısıtma sorguları da değişir (sınav: `hesapla-isitma-sorgulari.test.ts`).
 */
export function acilisIsitmaSorgulari(dil: Dil, taban: Durum = BAS): string[] {
  const durumlar = [taban, ...MEKANLAR.map((m) => mekanDegistir(taban, m))]
  const adresler = new Set<string>()
  for (const d of durumlar) {
    const sorgu = fanSorgusu(d, dil)
    if (sorgu !== null) adresler.add(`/api/hesapla-sec?${secSorguDizgisi(sorgu)}`)
  }
  return [...adresler]
}
