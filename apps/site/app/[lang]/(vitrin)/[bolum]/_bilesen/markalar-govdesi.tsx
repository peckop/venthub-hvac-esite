import type { Dil } from '@/lib/dil'
import { kokGruplari, modelSayisiHaritasi } from '@/lib/katalog/sayfa/icerik'
import { grupMarkalari, markaListesiIcerigi } from '@/lib/katalog/sayfa/marka'
import { LISTE_YUKLEYICILERI, MARKA_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { SayfaKabi } from './liste-bolumleri'
import { MarkaListesi } from './marka-bolumleri'

/**
 * Marka listesi sayfası (URN-202): `/tr/markalar`, `/en/brands`. Marka satırları ve yayında modeli olan seriler katalogdan okunur; kart üçlü ürün
 * görseli ve kategori çipleri taşır (ürünler kökünün ağaç okumalarıyla AYNI, önbellekli yükleyiciler: yeni DB okuması yok). Ürünsüz marka da
 * listelenir (`lib/katalog/sayfa/marka.ts`). Okuma hatası fırlatılır (sayfa önbelleğe girmez), boş liste 404 değil boş sayfadır.
 */
export async function markalarGovdesi(dil: Dil) {
  const [agac, sayimlar, seriler, markalar] = await Promise.all([
    LISTE_YUKLEYICILERI.kategoriAgaci(),
    LISTE_YUKLEYICILERI.modelSayilari(),
    MARKA_YUKLEYICILERI.seriler(),
    MARKA_YUKLEYICILERI.markalar(),
  ])
  const gruplar = kokGruplari(agac, dil, modelSayisiHaritasi(sayimlar), seriler, markalar)
  const kartlar = await markaListesiIcerigi(dil, MARKA_YUKLEYICILERI, gruplar, grupMarkalari(agac, seriler, markalar, dil))
  return (
    <SayfaKabi tur="markalar">
      <MarkaListesi dil={dil} kartlar={kartlar} />
    </SayfaKabi>
  )
}
