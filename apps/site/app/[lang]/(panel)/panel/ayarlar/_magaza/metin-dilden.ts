import { MAGAZA_ANAHTARLARI, type MagazaMetni } from '@/components/panel/ayar/magaza-metin'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

/** SUNUCU: istemciye (AyarDurumu, düğmeler) giden sözlük parçası yalnız Mağaza ayarları anahtarlarıdır, tam sözlük değil (kural 4). Üç sekme paylaşır. */
export function magazaMetniDilden(dil: Dil): MagazaMetni {
  const kaynak: Readonly<Record<string, string | undefined>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of MAGAZA_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}
