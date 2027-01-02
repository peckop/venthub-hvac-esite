import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

import { KATALOG_ICERIGI_ANAHTARLARI, type KatalogIcerigiMetni } from './metin'

/** SUNUCU: yalnız bu ekranların anahtarları sözlükten seçilir (kural 4); sözlükte olmayan anahtar boş metin verir. */
export function katalogIcerigiMetniDilden(dil: Dil): KatalogIcerigiMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of KATALOG_ICERIGI_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}
