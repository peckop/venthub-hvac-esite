import type { Dil } from '@/lib/dil'
import { KURULU_SAYFALAR, urunKartiAdresi } from '@/lib/panel/adres'
import { YENI_URUN_KODU } from '@/lib/panel/urunler/kart-tipleri'

/**
 * "Yeni ürün" düğmesinin adresi (URN-392): kurulu ürün kartının yeni ürün kabuğu (`/<dil>/panel/urunler/yeni`, `urunKartiAdresi` + `YENI_URUN_KODU`;
 * üst şeridin "+ Yeni" listesi de aynı adrese gider). Kart rotası kurulu sayfalarda yoksa `null`: düğme kapalı kalır ve "Henüz açık değil" der
 * (adres elle yazılmaz, tahmin edilmez). `kurulu` yalnız test içindir.
 */
export function yeniUrunAdresi(dil: Dil, kurulu: Readonly<Record<string, string | undefined>> = KURULU_SAYFALAR): string | null {
  return kurulu.urunler === undefined ? null : urunKartiAdresi(dil, YENI_URUN_KODU)
}
