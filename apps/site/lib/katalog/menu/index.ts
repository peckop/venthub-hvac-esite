import { cache } from 'react'
import type { MegaMenuGrup } from '@/components/ds/shell/MegaMenu'
import type { Dil } from '@/lib/dil'
import { kategoriAgaciYukle, kategoriModelSayilariYukle } from '@/lib/services/katalog/yukleyici'
import { ortamiOku } from '@/lib/supabase/ortam'
import { menuGruplariOku, type MenuBagimliliklari } from './oku'

/**
 * Ürünler mega menüsünün sunucu yükleyicisi (URN-213). Kabuk (header) her sayfada çağırır; veri `MegaMenuGrup[]` olarak
 * `components/ds/shell/MegaMenu`ye gider. Kurucu `./menu`, hata davranışı `./oku`dadır (okuma düşerse FIRLATMAZ, `[]` verir).
 *
 * İKİ KATMAN: iki okuma da kalıcı veri önbelleğindedir (`kategoriAgaciYukle`: `liste(kategori)`; `kategoriModelSayilariYukle`:
 * `liste(aile)` ve `liste(urun)`; webhook düşürür) ve çerezsiz anon istemciyle okur, yani `cookies()` açmaz ve sayfa statik kalır.
 * Menünün kendisi (kurma) saf ve ucuzdur; `React.cache` aynı render'daki çağrıları (üst bant ve alt çekmece) tek kuruluma indirir.
 * Sonuç dile bağlıdır (ad ve adres), dil argümandır (dizgi: `React.cache` `Object.is` ile karşılaştırır).
 */

/**
 * Supabase okuma ortamı kurulu mu? `process.env.NEXT_PUBLIC_*` burada DOĞRUDAN yazılır (Next bunları derlemede yalnız bu biçimde satır
 * içine alır; bkz. `lib/supabase/ortam.ts`). Doğrulama okuma fabrikasıyla aynı kuraldır (`ortamiOku`); `katalog/sayfa/yukleyiciler.ts`
 * aynı denetimi kendi dosyasında yapar (o işlev dışa verilmedi, o şerit bu kartın dışındadır).
 */
function okumaOrtamiHazirMi(): boolean {
  try {
    ortamiOku({ url: process.env.NEXT_PUBLIC_SUPABASE_URL, anahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY })
    return true
  } catch {
    return false
  }
}

const MENU_BAGIMLILIKLARI: MenuBagimliliklari = {
  ortamHazirMi: okumaOrtamiHazirMi,
  kategoriAgaci: () => kategoriAgaciYukle(),
  modelSayilari: () => kategoriModelSayilariYukle(),
  uyar: (mesaj) => process.emitWarning(mesaj),
}

/** Dilin menü grupları; okunamazsa boş liste (menü düz bağlantıya düşer). Asla fırlatmaz. */
export const menuGruplariYukle = cache(async (dil: Dil): Promise<MegaMenuGrup[]> => menuGruplariOku(dil, MENU_BAGIMLILIKLARI))
