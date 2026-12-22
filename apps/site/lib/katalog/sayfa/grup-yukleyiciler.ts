import {
  aileModelleriYukle,
  aileUygulamaEtiketleriYukle,
  kategoriAgaciYukle,
  kategoriModelSayilariYukle,
  kategoriSssYukle,
  kategoriYukle,
  markaListesiYukle,
  markaSerileriYukle,
  uygulamaAlanlariYukle,
} from '@/lib/services/katalog/yukleyici'
import type { GrupYukleyicileri } from './grup'
import { grupBaglantilari } from './grup-baglanti-tohum'
import { TASLAK_BULUCU_VERISI } from './grup-bulucu-veri'

/**
 * Ürün grubu sayfasının gerçek bağlamaları (TSR-150 GR): ürünler kökü ve seri/model listesiyle AYNI önbellekli, çerezsiz yükleyiciler
 * (`yukleyiciler.ts` ile aynı kalıp). Yeni okuma yoktur; kategori SSS'i (`kategoriSssYukle`) URN-195'ten beri vardır. Sarmallar çağrı
 * anında çözülür (bu dosyayı içe alan sayfa testleri yükleyici modülünü kısmen sahteler).
 */
export const GRUP_YUKLEYICILERI: GrupYukleyicileri = {
  kategori: (slug, dil) => kategoriYukle(slug, dil),
  kategoriAgaci: () => kategoriAgaciYukle(),
  modelSayilari: () => kategoriModelSayilariYukle(),
  seriler: () => markaSerileriYukle(),
  markalar: () => markaListesiYukle(),
  aileModelleri: (aileId) => aileModelleriYukle(aileId),
  sss: (kategoriId) => kategoriSssYukle(kategoriId),
  // GR-41: seri ↔ uygulama alanı bağı (ana sayfa ve uygulama alanları sayfasıyla aynı önbellekli okumalar); alan satırı yayında değilse bağ sayılmaz.
  aileAlanKodlari: async () => {
    const [baglar, alanlar] = await Promise.all([aileUygulamaEtiketleriYukle(), uygulamaAlanlariYukle()])
    const kodBy = new Map(alanlar.map((a) => [a.id, a.kod]))
    const harita = new Map<string, Set<string>>()
    for (const b of baglar) {
      const kod = kodBy.get(b.alan_id)
      if (kod === undefined) continue
      const kume = harita.get(b.aile_id) ?? new Set<string>()
      kume.add(kod)
      harita.set(b.aile_id, kume)
    }
    return harita
  },
  // URN-258: katalogda bulucu/koşul alanı yok; prototipten taşınan taslak (grup-bulucu-veri.ts). Veri gelince DB okuması buraya bağlanır.
  bulucuVerisi: () => Promise.resolve(TASLAK_BULUCU_VERISI),
  // URN-281 (GR-52/53): ilgili ürün türleri bağlantıları rota tohumundan (katalog_kategori_baglanti anon okumaya açık değil, DB okuması yok).
  baglantilar: (grupKodu) => Promise.resolve(grupBaglantilari(grupKodu)),
}
