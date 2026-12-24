import type { Dil } from '../dil'
import { seriGorunenAdi, urunlerAdresi } from '../katalog/sayfa/icerik'
import { seriKaydindanKisaAd } from '../katalog/sayfa/seri-kaydi'
import { yaziSerileriHaritasi } from '../katalog/sayfa/anasayfa-rehber'
import type { KatalogAile, KatalogRehberAile } from '../services/katalog/tipler'

/**
 * Yazının serileri (URN-204; BM-137, BM-157, BM-158, BM-209, BM-214): "Sırada ne var?" seri satırları ve panelin "İlgili ürünler" çipleri AYNI listeden gelir.
 * `icerik_yazi_aile` bağı `sira` sırasıyla; seri adı kısa ad (yoksa ad), adres rota tablosundan (`urunlerAdresi`, tür `aile`). Adresi çözülemeyen seri
 * listeye GİRMEZ (kırık bağlantı yok). Aynı seri bir kez. Saf: yükleyici okumalarını (`rehberAileBaglari`, `yayindakiSeriler`) çağıran verir.
 */
export interface YaziSerisi {
  ad: string
  href: string
}

export function yaziSerileri(yaziId: string, baglar: readonly KatalogRehberAile[], seriler: readonly KatalogAile[], dil: Dil): YaziSerisi[] {
  const seriById = new Map(seriler.map((s) => [s.id, s] as const))
  const sonuc: YaziSerisi[] = []
  const gorulen = new Set<string>()
  for (const bag of yaziSerileriHaritasi(baglar).get(yaziId) ?? []) {
    if (gorulen.has(bag.aile_id)) continue
    gorulen.add(bag.aile_id)
    const s = seriById.get(bag.aile_id)
    if (s === undefined) continue
    const ad = seriGorunenAdi(s, seriKaydindanKisaAd(s.seri_kaydi), dil)
    const href = urunlerAdresi(dil, dil === 'tr' ? s.slug_tr : s.slug_en, ['aile'])
    if (ad !== null && href !== undefined) sonuc.push({ ad, href })
  }
  return sonuc
}
