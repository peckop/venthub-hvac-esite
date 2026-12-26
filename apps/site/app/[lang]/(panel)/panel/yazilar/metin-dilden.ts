import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { RAF_ANAHTARLARI } from '@/lib/katalog/sayfa/anasayfa-metin'

/** Panel › Yazılar sayfasının sözlük anahtarları (TSR-262). Sunucu bileşeni; yalnız bu anahtarlar (ve konu adları) okunur, tam sözlük taşınmaz. */
export const YAZI_ANAHTARLARI = [
  'pn.yazilar',
  'pn.anasayfa',
  'pn.geri',
  'ic.alt-liste',
  'ic.sitede',
  'ic.panelde',
  'ic.panelde-alt',
  'ic.sitede-alt',
  't.ara-2',
  'ic.ara',
  'ic.yeni',
  'ic.d-taslak',
  'ic.d-yayinda',
  'yz.d-arsiv',
  'ic.guncel',
  'ic.en-eksik',
  'yz.yalniz-yayinda',
  'yz.liste-bos',
  'yz.hic-yok',
  'pu.henuz-acik-degil',
  'pu.yukleniyor',
  'liste.okunamadi',
  'liste.yetkisiz',
] as const

export type YaziMetni = Readonly<Record<string, string>>

/** Sayfa anahtarları + konu adı anahtarları (satırdaki konu çipi). */
export function yaziMetniDilden(dil: Dil): YaziMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of [...YAZI_ANAHTARLARI, ...Object.values(RAF_ANAHTARLARI)]) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}

/** Konu kodunun görünen adı; konu yoksa ya da tanımsızsa boş (çip çizilmez). */
export function konuAdiBul(metin: YaziMetni, konu: string): string {
  const anahtar = Object.entries(RAF_ANAHTARLARI).find(([kod]) => kod === konu)?.[1]
  return anahtar === undefined ? '' : (metin[anahtar] ?? '')
}
