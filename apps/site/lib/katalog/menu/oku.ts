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
 * Menü gruplarını okur ve kurar. OKUMA HATASI FIRLATILIR (URN-254, açılış öncesi): kabuk her sayfayı çizer ve sayfa ISR ile 24 saat
 * önbellekte kalır; menü okuması düşünce `[]` verip sayfayı menüsüz üretmek, o sayfayı müşteriye 24 saat menüsüz sunmak demekti. Hata
 * fırlayınca render düşer ve sayfa önbelleğe GİRMEZ (kategori sayfalarıyla aynı kural: `KatalogOkumaHatasi`, [slug]/page.tsx başlık notu);
 * ISR önceki iyi sayfayı sunmaya devam eder, ilk üretimde hata sınırı çizilir ve bir sonraki istek yeniden okur. Hata `uyar` ile de yazılır.
 *
 * Boş liste YALNIZ iki durumda kalır ve ikisi hata değildir: Supabase ortamı kurulu değil (sayfa yükleyicileriyle aynı denetim, yerel ve
 * ortamsız derleme) ve katalog gerçekten boş. Bu ikisinde `MegaMenu` düz "Ürünler" bağlantısı çizer (TSR-105).
 *
 * Hata önbelleğe YAZILMAZ: iki okuma da `unstable_cache` içindedir (hata girdi açmaz), bir sonraki istek yeniden okur.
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
    bag.uyar(`URN-254: ürünler menüsü verisi okunamadı (${neden}); sayfa önbelleğe girmesin diye hata fırlatılıyor.`)
    throw new Error(`ürünler menüsü verisi okunamadı: ${neden}`, { cause: hata })
  }
}
