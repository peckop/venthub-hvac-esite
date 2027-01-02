import {
  aileModelleriYukle,
  aileUygulamaEtiketleriYukle,
  bolumKalemleriYukle,
  kategoriAgaciYukle,
  kategoriModelSayilariYukle,
  kategoriSssYukle,
  fotografliModellerYukle,
  kategoriYukle,
  markaListesiYukle,
  markaSerileriYukle,
  modelGalerileriYukle,
  modelGorselleriYukle,
  seriGorselYollariYukle,
  uygulamaAlanlariYukle,
  uygulamaBolumleriYukle,
} from '@/lib/services/katalog/yukleyici'
import type { GrupYukleyicileri } from './grup'
import { kategoriBilgileri } from './anasayfa-mahal'
import { grupBaglantilari } from './grup-baglanti-tohum'
import { TASLAK_BULUCU_VERISI } from './grup-bulucu-veri'
import { bolumSeriKumeleri } from './mahal'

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
  // URN-449: model fotoğrafı tek ortak kuraldan (tür sayfasıyla aynı okumalar).
  fotografliModeller: () => fotografliModellerYukle(),
  seriGorselYollari: () => seriGorselYollariYukle(),
  modelGorselleri: (id) => modelGorselleriYukle(id),
  modelGalerileri: (idler) => modelGalerileriYukle(idler),
  sss: (kategoriId) => kategoriSssYukle(kategoriId),
  // GR-41: seri ↔ uygulama alanı bağı VE alan+bölüm kümesi (prototip `alan: { alan, bolum }`, katalog.js V2.isler). Anahtarlar: "<alan kodu>" ve "<alan kodu>/<bölüm kodu>";
  // bölüm kümesi ana sayfa ve uygulama alanları sayfasıyla AYNI kuraldan gelir (`bolumSeriKumeleri`). Alan satırı yayında değilse bağ sayılmaz.
  aileAlanKodlari: async () => {
    const [baglar, alanlar, bolumler, kalemler, seriler, agac] = await Promise.all([
      aileUygulamaEtiketleriYukle(),
      uygulamaAlanlariYukle(),
      uygulamaBolumleriYukle(),
      bolumKalemleriYukle(),
      markaSerileriYukle(),
      kategoriAgaciYukle(),
    ])
    const kodBy = new Map(alanlar.map((a) => [a.id, a.kod]))
    const harita = new Map<string, Set<string>>()
    const ekle = (aileId: string, anahtar: string): void => {
      const kume = harita.get(aileId) ?? new Set<string>()
      kume.add(anahtar)
      harita.set(aileId, kume)
    }
    for (const b of baglar) {
      const kod = kodBy.get(b.alan_id)
      if (kod !== undefined) ekle(b.aile_id, kod)
    }
    const kumeler = bolumSeriKumeleri({ mahaller: [], parcalar: [], bolumler, kalemler, alanlar, etiketler: baglar, aileler: seriler, kategoriler: kategoriBilgileri(agac) })
    for (const { bolum, alanKod, aileler } of kumeler.values()) for (const aile of aileler) ekle(aile.id, `${alanKod}/${bolum.kod}`)
    return harita
  },
  // URN-258: katalogda bulucu/koşul alanı yok; prototipten taşınan taslak (grup-bulucu-veri.ts). Veri gelince DB okuması buraya bağlanır.
  bulucuVerisi: () => Promise.resolve(TASLAK_BULUCU_VERISI),
  // URN-281 (GR-52/53): ilgili ürün türleri bağlantıları rota tohumundan (katalog_kategori_baglanti anon okumaya açık değil, DB okuması yok).
  baglantilar: (grupKodu) => Promise.resolve(grupBaglantilari(grupKodu)),
}
