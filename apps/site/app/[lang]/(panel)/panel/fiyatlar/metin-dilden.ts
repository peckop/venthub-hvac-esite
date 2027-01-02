import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { FIYAT_ONEKLERI, FIYAT_TUM_ANAHTARLAR, type FiyatMetni } from './metin'

/** SUNUCU: istemciye giden sözlük parçası yalnız Fiyatlar ve liste kalıbı anahtarları ile DS önekleridir, tam sözlük değil (kural 4). */
export function fiyatMetniDilden(dil: Dil): FiyatMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of FIYAT_TUM_ANAHTARLAR) metin[anahtar] = kaynak[anahtar] ?? ''
  for (const [anahtar, deger] of Object.entries(kaynak)) {
    if (FIYAT_ONEKLERI.some((onek) => anahtar.startsWith(onek))) metin[anahtar] = deger
  }
  return metin
}
