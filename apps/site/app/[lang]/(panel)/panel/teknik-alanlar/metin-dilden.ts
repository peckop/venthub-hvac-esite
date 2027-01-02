import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { TEKNIK_ANAHTARLARI, type TeknikMetni } from './metin'

/** SUNUCU: istemciye giden sözlük parçası yalnız bu ekranın anahtarlarıdır, tam sözlük değil (kural 4). Eksik anahtar boş metin verir. */
export function teknikMetniDilden(dil: Dil): TeknikMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of TEKNIK_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}
