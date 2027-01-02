import type { Dil } from '@/lib/dil'
import { markaKarolari, type MarkaKarosu } from '@/lib/katalog/sayfa/anasayfa'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { KATALOG_HAZIRLIGI, LISTE_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { markaListesiYukle } from '@/lib/services/katalog/yukleyici'
import { siteHaritasiSerileriYukle } from '@/lib/site-haritasi/veri'

/**
 * Hakkımızda sayfasının katalog verisi (URN-208): "Katalog kaydı" sayıları ve marka ızgarası. Sayılar prototiple aynı sırada
 * ve yalnız kayıttan: model, seri, ürün grubu (kök kategori), ürün türü (kök altındaki her kategori). Sıfır olan yazılmaz.
 * Yükleyiciler etiketlidir (rendering-cache-standard §1).
 */

export type KatalogSayiTuru = 'model' | 'seri' | 'grup' | 'tur'

export interface HakkimizdaVerisi {
  sayilar: { id: KatalogSayiTuru; n: number }[]
  markalar: MarkaKarosu[]
}

interface Dugum {
  cocuklar: readonly Dugum[]
}

const altSayisi = (dugum: Dugum): number => dugum.cocuklar.reduce((toplam, c) => toplam + 1 + altSayisi(c), 0)

export async function hakkimizdaVerisi(dil: Dil): Promise<HakkimizdaVerisi> {
  // Derleme anında katalog okunamıyorsa sayfa sayı ve markasız üretilir (site haritasıyla aynı kapı).
  const derleme = process.env.NEXT_PHASE === 'phase-production-build'
  if (derleme && !(await katalogHazirMi(KATALOG_HAZIRLIGI))) return { sayilar: [], markalar: [] }
  const [agac, sayimlar, seriler, markalar] = await Promise.all([
    LISTE_YUKLEYICILERI.kategoriAgaci(),
    LISTE_YUKLEYICILERI.modelSayilari(),
    siteHaritasiSerileriYukle(),
    markaListesiYukle(),
  ])
  const tumu: HakkimizdaVerisi['sayilar'] = [
    { id: 'model', n: sayimlar.reduce((toplam, x) => toplam + x.model_sayisi, 0) },
    { id: 'seri', n: seriler.filter((x) => x.katalog_model.length > 0).length },
    { id: 'grup', n: agac.length },
    { id: 'tur', n: agac.reduce((toplam, kok) => toplam + altSayisi(kok), 0) },
  ]
  return { sayilar: tumu.filter((x) => x.n > 0), markalar: markaKarolari(markalar, dil) }
}
