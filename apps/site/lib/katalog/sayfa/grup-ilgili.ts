import type { Dil } from '@/lib/dil'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogKategoriSayimi, KatalogMarka, KatalogMarkaSerisi } from '@/lib/services/katalog/tipler'
import { dilAdi, kokGruplari, modelSayisiHaritasi } from './icerik'

/**
 * Ürün grubunun "İlgili ürün türleri" kartları (TSR-150, GR-52/53; prototip `UrunGrubu.dc.html` `bagKart`). SAF.
 * Bağlantı, BAŞKA grubun altındaki türün kodudur: kart o türün adı, fotoğrafı ve model sayısıyla çizilir; tek serili türün kartı seri
 * sayfasına, çok serili olanınki tür sayfasına gider (prototip `KT.turAdres`). Bu dilde adı olmayan, modeli olmayan, ağaçta bulunmayan ya da
 * grubun kendi altında duran bağlantı çizilmez (model sayısı 0 olan kart prototipte de süzülür; uydurma kart yok).
 */
export interface GrupIlgiliTur {
  /** Tür kategori kodu ("single-room-hrv"). */
  kod: string
  slug: string
  ad: string
  modelSayisi: number
  href?: string
  foto?: string
}

const soyunda = (dugum: KategoriDugumu, kod: string): boolean => dugum.kod === kod || dugum.cocuklar.some((c) => soyunda(c, kod))

export function ilgiliTurler(
  baglantilar: readonly string[],
  agac: readonly KategoriDugumu[],
  kendiGrupId: string,
  dil: Dil,
  sayimlar: readonly KatalogKategoriSayimi[],
  seriler: readonly KatalogMarkaSerisi[],
  markalar: readonly KatalogMarka[],
): GrupIlgiliTur[] {
  const sayilar = modelSayisiHaritasi(sayimlar)
  const cikti: GrupIlgiliTur[] = []
  for (const kod of new Set(baglantilar)) {
    const kok = agac.find((k) => k.id !== kendiGrupId && k.cocuklar.some((c) => soyunda(c, kod)))
    if (kok === undefined) continue
    const [grup] = kokGruplari([kok], dil, sayilar, seriler, markalar)
    if (grup === undefined) continue
    // `kokGruplari` adı bu dilde boş çocuğu atlar; eşleme aynı süzgeçle sıralanır.
    const adli = kok.cocuklar.filter((c) => dilAdi(c.ad_tr, c.ad_en, dil) !== null)
    const i = adli.findIndex((c) => soyunda(c, kod))
    const tur = i < 0 ? undefined : grup.turler[i]
    if (tur === undefined || !(tur.modelSayisi > 0)) continue
    const kayit: GrupIlgiliTur = { kod, slug: tur.slug, ad: tur.ad, modelSayisi: tur.modelSayisi }
    const tek = tur.seriler.length === 1 ? tur.seriler[0] : undefined
    const href = tek?.href ?? tur.href
    if (href !== undefined) kayit.href = href
    if (tur.foto !== undefined) kayit.foto = tur.foto
    cikti.push(kayit)
  }
  return cikti
}
