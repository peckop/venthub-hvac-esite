import type { Dil } from '@/lib/dil'
import { markaListesiIcerigi } from '@/lib/katalog/sayfa/marka'
import { MARKA_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { SayfaKabi } from './liste-bolumleri'
import { MarkaListesi } from './marka-bolumleri'

/**
 * Marka listesi sayfası (URN-202): `/tr/markalar`, `/en/brands`. Marka satırları ve yayında modeli olan seriler katalogdan okunur; yalnız ürünü olan
 * markalar listelenir (`lib/katalog/sayfa/marka.ts`). Okuma hatası fırlatılır (sayfa önbelleğe girmez), boş liste 404 değil boş sayfadır.
 */
export async function markalarGovdesi(dil: Dil) {
  const kartlar = await markaListesiIcerigi(dil, MARKA_YUKLEYICILERI)
  return (
    <SayfaKabi tur="markalar">
      <MarkaListesi dil={dil} kartlar={kartlar} />
    </SayfaKabi>
  )
}
