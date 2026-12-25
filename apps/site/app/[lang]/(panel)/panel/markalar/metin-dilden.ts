import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

/** Panel › Markalar sayfasının sözlük anahtarları (URN-375). Sayfa sunucu bileşenidir; yalnız bu anahtarlar okunur, tam sözlük taşınmaz. */
export const MARKA_ANAHTARLARI = [
  'pn.markalar',
  'kt.alt-markalar',
  'ma.kayitli',
  'ma.kaydet',
  'tm.vazgec',
  'pu.henuz-acik-degil',
  'liste.okunamadi',
  'liste.yetkisiz',
  'liste.bos-deger',
  'pu.yukleniyor',
] as const

export type MarkaMetni = Readonly<Record<(typeof MARKA_ANAHTARLARI)[number], string>>

export function markaMetniDilden(dil: Dil): MarkaMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin = {} as Record<(typeof MARKA_ANAHTARLARI)[number], string>
  for (const anahtar of MARKA_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}
