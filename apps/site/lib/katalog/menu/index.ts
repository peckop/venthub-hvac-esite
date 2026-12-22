import { cache } from 'react'
import type { MegaMenuGrup } from '@/components/ds/shell/MegaMenu'
import type { Dil } from '@/lib/dil'
import { okumaOrtamiHazirMi } from '@/lib/katalog/sayfa/yukleyiciler'
import { derlemedeSahteAdresMi, sahteOrtamBayragiVarMi } from '@/lib/supabase/derleme-asamasi'
import { kategoriModelSayilariYukle, menuKategoriAgaciYukle } from '@/lib/services/katalog/yukleyici'
import { menuGruplariOku, type MenuBagimliliklari } from './oku'

/**
 * Ürünler mega menüsünün sunucu yükleyicisi (URN-213). Kabuk (header) her sayfada çağırır; veri `MegaMenuGrup[]` olarak
 * `components/ds/shell/MegaMenu`ye gider. Kurucu `./menu`, hata davranışı `./oku`dadır (okuma düşerse FIRLATIR, URN-254: sayfa menüsüz önbelleğe girmesin).
 *
 * İKİ KATMAN: iki okuma da kalıcı veri önbelleğindedir ve ikisi de YALNIZ `liste(menu)` etiketini taşır (`menuKategoriAgaciYukle`,
 * `kategoriModelSayilariYukle`): kabuk her sayfada çizildiği için menü, sayfaların `liste(urun|aile|kategori)` etiketlerini taşımaz. Çerezsiz anon
 * istemciyle okurlar, yani `cookies()` açmaz ve sayfa statik kalır. Menünün okuduğu tablolar: `katalog_kategori` (ağaç), `katalog_aile` (kategori, kapak,
 * yayın durumu) ve `katalog_model` (gömülü kimlik; yayın durumu sayıma girer). Ortam denetimi sayfalarla AYNI işlevdir (`okumaOrtamiHazirMi`).
 * Menünün kendisi (kurma) saf ve ucuzdur; `React.cache` aynı render'daki çağrıları (üst bant ve alt çekmece) tek kuruluma indirir.
 * Sonuç dile bağlıdır (ad ve adres), dil argümandır (dizgi: `React.cache` `Object.is` ile karşılaştırır).
 */

const MENU_BAGIMLILIKLARI: MenuBagimliliklari = {
  // Derlemede sahte (loopback) adres "kurulu değil" sayılır: boş menü o derlemenin sayfalarını yazar ama canlı imaj gerçek adresle derler (URN-189 eşi).
  ortamHazirMi: () => okumaOrtamiHazirMi() && !derlemedeSahteAdresMi() && !sahteOrtamBayragiVarMi(),
  kategoriAgaci: () => menuKategoriAgaciYukle(),
  modelSayilari: () => kategoriModelSayilariYukle(),
  uyar: (mesaj) => process.emitWarning(mesaj),
}

/** Dilin menü grupları. Okuma düşerse FIRLATIR (URN-254); yalnız ortam kurulu değilken ya da katalog boşken `[]` verir (düz "Ürünler" bağlantısı). */
export const menuGruplariYukle = cache(async (dil: Dil): Promise<MegaMenuGrup[]> => menuGruplariOku(dil, MENU_BAGIMLILIKLARI))
