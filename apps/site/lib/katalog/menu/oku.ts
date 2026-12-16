import type { MegaMenuGrup } from '@/components/ds/shell/MegaMenu'
import type { Dil } from '@/lib/dil'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogKategoriSayimi } from '@/lib/services/katalog/tipler'
import { menuGruplari } from './menu'

/**
 * Menü yükleyicisinin bağımlılıkları (URN-213). Gerçek bağlama `index.ts`'te; DI ile verilir ki mantık saf ve sahtesiz test edilebilsin
 * (`katalog/sayfa/hazirlik.ts` kalıbı).
 */
export interface MenuBagimliliklari {
  /** Supabase okuma ortamı (halka açık URL ve anahtar) kurulu mu? */
  ortamHazirMi(): boolean
  /** Menünün kendi önbellekli kategori ağacı (`menuKategoriAgaciYukle`, `liste(menu)` etiketli; sayfaların ağacı değil). */
  kategoriAgaci(): Promise<readonly KategoriDugumu[]>
  /** Önbellekli kategori başına model sayısı (`kategoriModelSayilariYukle`). */
  modelSayilari(): Promise<readonly KatalogKategoriSayimi[]>
  /** Derleme ve sunucu çıktısına uyarı yazar (`process.emitWarning`); `console` kullanılmaz. */
  uyar(mesaj: string): void
}

/**
 * Menü gruplarını okur ve kurar; HİÇBİR DURUMDA FIRLATMAZ. Kabuk her sayfada çizilir: menü verisi okunamadı diye bütün site düşmemeli.
 * Bu, katalog sayfalarından BİLİNÇLİ bir ayrımdır: kategori sayfası okuyamazsa hatayı error sınırına bırakır (yanlış boş sayfa
 * göstermemek için, `KatalogOkumaHatasi`), menü ise okuyamazsa BOŞ liste verir ve `MegaMenu` bunu düz "Ürünler" bağlantısı olarak çizer
 * (grup verisi yokken açılmayan düğme yerine bağlantı, TSR-105). Boş liste "katalog boş" ile aynı görünür; ikisini ayıran, her okuma
 * hatasında `uyar` ile yazılan uyarıdır (`katalogHazirMi` ile aynı yol: hata yutulur ama görünmez kalmaz).
 *
 * Hata önbelleğe YAZILMAZ: iki okuma da `unstable_cache` içindedir (hata girdi açmaz), bir sonraki istek yeniden okur; `[]` hiçbir
 * yerde saklanmaz (yalnız o render'ın `React.cache` girdisidir).
 */
export async function menuGruplariOku(dil: Dil, bag: MenuBagimliliklari): Promise<MegaMenuGrup[]> {
  if (!bag.ortamHazirMi()) {
    bag.uyar('URN-213: Supabase ortamı kurulu değil; ürünler menüsü düz bağlantı olarak çiziliyor.')
    return []
  }
  try {
    const [agac, sayimlar] = await Promise.all([bag.kategoriAgaci(), bag.modelSayilari()])
    return menuGruplari(agac, sayimlar, dil)
  } catch (hata) {
    const neden = hata instanceof Error ? hata.message : 'bilinmeyen hata'
    bag.uyar(`URN-213: ürünler menüsü verisi okunamadı (${neden}); menü düz bağlantı olarak çiziliyor.`)
    return []
  }
}
