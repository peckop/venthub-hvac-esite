/**
 * Alt yığın (TSR-159/URN-268, AR-34): telefonda ekranın altına sabitlenen kabuk öğelerinin (alt sekme çubuğu ya da satın alma
 * çubuğu, üstünde kıyas tepsisi) toplam yüksekliği. Kabuk bunu kökte `--alt-yigin` CSS değişkenine yazar; sayfaların kendi
 * sabit öğeleri (ör. "Filtrele" düğmesi) `bottom: calc(var(--alt-yigin, 0px) + var(--bosluk-12))` ile bu yığının üstünde durur,
 * kıyas tepsisiyle çakışmaz. Masaüstünde yığın yoktur (0).
 */

/** Alt sekme çubuğunun üst kenarı (BottomTabBar: 64 px + 12 alt boşluk + 10 nefes; `bant-tepsiler` kıyas konumuyla aynı). */
export const ALT_SEKME_YUKSEKLIGI = 86
/** Kıyas tepsisi yüksekliği (AR-25 ölçümü 56) ve altındaki aralık. */
export const KIYAS_TEPSI_YUKSEKLIGI = 56
/**
 * Telefonda 2+ modelde tepsi iki satıra sarılır (`KiyasTepsisi`: `flexWrap: wrap`; resimler · Tümünü temizle / n model · Kıyasla): 375'te 3 modelle
 * ölçülen boy 112 (URN-189, TSR-308 ölçümü: tepsi y 614–726). Yığın 56 sayılınca "Filtrele" düğmesi tepsinin üstüne biniyordu.
 */
export const KIYAS_TEPSI_IKI_SATIR_YUKSEKLIGI = 112
export const KIYAS_ARALIK = 12

export interface AltYiginGirdisi {
  mobil: boolean
  /** Başlık kaydırınca gizlenince alt sekme çubuğu da iner (yığın tabanı 0). */
  gizli: boolean
  satinAlVar: boolean
  satinAlYukseklik: number
  kiyasAdet: number
}

export function altYigin({ mobil, gizli, satinAlVar, satinAlYukseklik, kiyasAdet }: AltYiginGirdisi): number {
  if (!mobil) return 0
  const taban = satinAlVar ? satinAlYukseklik : gizli ? 0 : ALT_SEKME_YUKSEKLIGI
  const tepsi = kiyasAdet >= 2 ? KIYAS_TEPSI_IKI_SATIR_YUKSEKLIGI : KIYAS_TEPSI_YUKSEKLIGI
  return taban + (kiyasAdet > 0 ? tepsi + KIYAS_ARALIK : 0)
}
