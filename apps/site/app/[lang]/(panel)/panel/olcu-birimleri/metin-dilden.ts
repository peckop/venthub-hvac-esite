import { LISTE_ANAHTARLARI, LISTE_ONEKLERI } from '@/components/panel/liste/metin'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { BIRIM_ANAHTARLARI, type BirimMetni } from '@/lib/panel/olcu-birimleri/metin'

/** SUNUCU: istemciye giden sözlük parçası yalnız Ölçü birimleri ve liste kalıbı anahtarları ile DS önekleridir, tam sözlük değil (kural 4). */
export function birimMetniDilden(dil: Dil): BirimMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of [...LISTE_ANAHTARLARI, ...BIRIM_ANAHTARLARI]) metin[anahtar] = kaynak[anahtar] ?? ''
  for (const [anahtar, deger] of Object.entries(kaynak)) {
    if (LISTE_ONEKLERI.some((onek) => anahtar.startsWith(onek))) metin[anahtar] = deger
  }
  return metin
}
