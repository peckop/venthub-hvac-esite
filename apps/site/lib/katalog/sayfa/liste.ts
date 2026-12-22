import type { Dil } from '@/lib/dil'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogKategoriSayimi, KatalogMarkaSerisi, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import {
  altKategoriler,
  kategoriKartlari,
  modelBaglantilari,
  modelSayisiHaritasi,
  seriKartlari,
  type KategoriKarti,
  type ModelBaglantisi,
  type SeriKarti,
} from './icerik'
import type { SayfaTuru } from './tur'

/** Kimliği olan satır (kategori, seri, üst aile): liste okumaları kimlikle yapılır. */
interface Kimlikli {
  readonly id: string
}

/**
 * Liste içeriğinin okuduğu yükleyiciler (URN-189 kök + D1 + D2). Çözüm katmanıyla aynı kalıp: DI ile bağlanır, testte
 * sahtelenir; gerçek bağlama `yukleyiciler.ts`. Hepsi `React.cache` sarmalıdır: sayfa `sayfaCoz`'da okuduğu satırı burada
 * aynı argümanla yeniden ister, ikinci sorgu atılmaz. Hata yutulmaz.
 */
export interface ListeYukleyicileri {
  kategoriAgaci(): Promise<readonly KategoriDugumu[]>
  /** Kategori başına yayındaki model sayısı (kartta "n model"); menüyle aynı önbellekli okuma. */
  modelSayilari(): Promise<readonly KatalogKategoriSayimi[]>
  kategori(slug: string, dil: Dil): Promise<Kimlikli | null>
  kategoriSerileri(kategoriId: string): Promise<readonly KatalogAile[]>
  /** Yayındaki serilerin model sayısı (seri kartında "n model"); marka sayfalarıyla aynı önbellekli okuma. */
  seriSayilari(): Promise<readonly KatalogMarkaSerisi[]>
  aile(slug: string, dil: Dil): Promise<Kimlikli | null>
  aileModelleri(aileId: string): Promise<readonly KatalogModelOzet[]>
  ustAile(slug: string, dil: Dil): Promise<Kimlikli | null>
  ustAileSerileri(ustAileId: string): Promise<readonly KatalogAile[]>
}

/** Sayfanın liste içeriği. Boş dizi = o bölüm çizilmez. */
export interface ListeIcerigi {
  altKategoriler: KategoriKarti[]
  seriler: SeriKarti[]
  modeller: ModelBaglantisi[]
}

/** Her çağrıda yeni nesne: paylaşılan dizi çağıranda değişirse başka sayfaya sızmaz. */
const bos = (): ListeIcerigi => ({ altKategoriler: [], seriler: [], modeller: [] })

/**
 * Türe göre liste içeriği: kategori → alt kategoriler + kendine bağlı seriler; üst aile → serileri; seri → modelleri.
 * Model, uygulama alanı ve marka sayfasının liste içeriği yoktur (marka sayfasının serileri `marka.ts`te kurulur) (model sayfası içeriği D3, uygulama alanı D4). Satır bulunamazsa
 * (çözümden sonra kalkmış) boş içerik.
 */
export async function listeIcerigi(tur: SayfaTuru, slug: string, dil: Dil, y: ListeYukleyicileri): Promise<ListeIcerigi> {
  switch (tur) {
    case 'kategori': {
      const kategori = await y.kategori(slug, dil)
      if (kategori === null) return bos()
      const [agac, seriler, sayimlar, seriSayimlari] = await Promise.all([y.kategoriAgaci(), y.kategoriSerileri(kategori.id), y.modelSayilari(), y.seriSayilari()])
      // Seri kartında "n model": marka sayfalarının önbellekli okuması (yayında seri + yayında model sayısı); yeni DB okuması yok.
      const seriModelSayilari = new Map(seriSayimlari.map((s) => [s.id, s.model_sayisi] as const))
      return {
        altKategoriler: kategoriKartlari(altKategoriler(agac, kategori.id), dil, modelSayisiHaritasi(sayimlar)),
        seriler: seriKartlari(seriler, dil, seriModelSayilari),
        modeller: [],
      }
    }
    case 'aileSayfa': {
      const ustAile = await y.ustAile(slug, dil)
      if (ustAile === null) return bos()
      return { ...bos(), seriler: seriKartlari(await y.ustAileSerileri(ustAile.id), dil) }
    }
    case 'aile': {
      const aile = await y.aile(slug, dil)
      if (aile === null) return bos()
      return { ...bos(), modeller: modelBaglantilari(await y.aileModelleri(aile.id), dil) }
    }
    case 'urun':
    case 'uygulama':
    case 'marka':
      return bos()
  }
}
