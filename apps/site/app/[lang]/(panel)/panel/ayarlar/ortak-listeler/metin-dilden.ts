import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { AD_ANAHTARLARI, BIRIM_AD_ONEKI, ORTAK_ANAHTARLARI, type OrtakMetni, YEDEK_ANAHTARLARI } from '@/lib/panel/ortak-listeler/metin'

/** SUNUCU: bileşenlere giden sözlük parçası yalnız Ortak listeler anahtarları, değer adları ve `pk.b2-*` birim adlarıdır, tam sözlük değil (kural 4). */
export function ortakMetniDilden(dil: Dil): OrtakMetni {
  const kaynak: Readonly<Record<string, string | undefined>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of [...ORTAK_ANAHTARLARI, ...AD_ANAHTARLARI]) metin[anahtar] = kaynak[anahtar] ?? ''
  for (const [anahtar, deger] of Object.entries(kaynak)) {
    if (anahtar.startsWith(BIRIM_AD_ONEKI) && deger !== undefined) metin[anahtar] = deger
  }
  return metin
}

/** İstemci bileşenine (ayar yedeği kartı) giden en küçük parça. */
export function yedekMetni(metin: OrtakMetni): OrtakMetni {
  return Object.fromEntries(YEDEK_ANAHTARLARI.map((k) => [k, metin[k] ?? '']))
}
