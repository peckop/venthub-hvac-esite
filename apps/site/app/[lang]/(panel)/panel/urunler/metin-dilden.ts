import { URUN_ONEKLERI, URUN_TUM_ANAHTARLAR, type UrunMetni } from '@/components/panel/urunler/metin'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { TUM_ANAHTARLAR } from '@/lib/panel/urunler/ice-aktar/metin'

/** SUNUCU: istemciye giden sözlük parçası yalnız ürünler ve liste kalıbı anahtarları ile DS önekleridir, tam sözlük değil (kural 4). */
export function urunMetniDilden(dil: Dil): UrunMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of URUN_TUM_ANAHTARLAR) metin[anahtar] = kaynak[anahtar] ?? ''
  for (const [anahtar, deger] of Object.entries(kaynak)) {
    if (URUN_ONEKLERI.some((onek) => anahtar.startsWith(onek))) metin[anahtar] = deger
  }
  return metin
}

/** SUNUCU: İçe aktar kutusunun istediği anahtarlar (URN-408); kutu `@/i18n` içe almaz, tam sözlük istemciye gitmez. */
export function iceAktarMetniDilden(dil: Dil): Readonly<Record<string, string>> {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of TUM_ANAHTARLAR) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}
