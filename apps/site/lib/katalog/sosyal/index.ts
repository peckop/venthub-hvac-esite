import { cache } from 'react'
import { okumaOrtamiHazirMi } from '@/lib/katalog/sayfa/yukleyiciler'
import { vitrinAyariYukle } from '@/lib/services/katalog/yukleyici'
import { derlemedeSahteAdresMi, sahteOrtamBayragiVarMi } from '@/lib/supabase/derleme-asamasi'
import { sosyalBaglantilari, type SosyalBaglanti } from './ayikla'

export type { SosyalBaglanti } from './ayikla'

/** Sosyal bağlantıları okuyan işlevin bağımlılıkları (sınavda sahtesi verilir). */
export interface SosyalBagimliliklari {
  ortamHazirMi(): boolean
  ayarOku(): Promise<{ sosyal: unknown } | null>
}

/**
 * Alt bilginin sosyal bağlantıları. Ortam kurulu değilken, yayında ayar satırı yokken ya da kayıt boşken `[]` verir (alt bilgi hiçbir şey çizmez; canlıda
 * sosyal hesap kaydı olmadan hiçbir bağlantı çıkmaz). Okuma düşerse FIRLATIR (menüyle aynı kural, URN-254: sayfa eksik alt bilgiyle önbelleğe girmesin).
 */
export async function sosyalOku(bag: SosyalBagimliliklari): Promise<SosyalBaglanti[]> {
  if (!bag.ortamHazirMi()) return []
  const ayar = await bag.ayarOku()
  return ayar === null ? [] : sosyalBaglantilari(ayar.sosyal)
}

export const sosyalYukle = cache(async (): Promise<SosyalBaglanti[]> =>
  sosyalOku({
    ortamHazirMi: () => okumaOrtamiHazirMi() && !derlemedeSahteAdresMi() && !sahteOrtamBayragiVarMi(),
    ayarOku: () => vitrinAyariYukle(),
  }),
)
