import type { Dil } from '@/lib/dil'
import { kokGruplari, modelSayisiHaritasi, type KokGrubu } from '@/lib/katalog/sayfa/icerik'
import { LISTE_YUKLEYICILERI, MARKA_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'

/** Ürünler kökünün grupları (ağaç ve "öteki türler" için): `agacVerisi` ile aynı önbellekli okumalar. Tür ve model sayfası aynı okuyucuyu kullanır. */
export async function gruplariOku(dil: Dil): Promise<KokGrubu[]> {
  const [agac, sayimlar, seriler, markalar] = await Promise.all([
    LISTE_YUKLEYICILERI.kategoriAgaci(),
    LISTE_YUKLEYICILERI.modelSayilari(),
    MARKA_YUKLEYICILERI.seriler(),
    MARKA_YUKLEYICILERI.markalar(),
  ])
  return kokGruplari(agac, dil, modelSayisiHaritasi(sayimlar), seriler, markalar)
}
