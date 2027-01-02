import { TALEP_ANAHTARLARI, TALEP_ONEKLERI, type TalepMetni, talepMetniTamMi } from '@/components/satis-talep/metin'
import { LISTE_ANAHTARLARI } from '@/components/panel/liste/metin'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

/** SUNUCU: istemciye giden sözlük parçası yalnız talepler anahtarları ve DS önekleridir, tam sözlük değil (kural 4). */
export function talepMetniDilden(dil: Dil): TalepMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of TALEP_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? ''
  // Panel liste kalıbının kendi anahtarları (TSR-258); yeni `liste.*` anahtarları site-ek'e girene dek boş gelebilir.
  for (const anahtar of LISTE_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? metin[anahtar] ?? ''
  for (const [anahtar, deger] of Object.entries(kaynak)) {
    if (TALEP_ONEKLERI.some((onek) => anahtar.startsWith(onek))) metin[anahtar] = deger
  }
  if (!talepMetniTamMi(metin)) throw new Error('talep metni: sabit anahtar eksik')
  return metin
}
