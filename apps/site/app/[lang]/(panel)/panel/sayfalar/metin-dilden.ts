import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { SAYFA_AD_ANAHTARI } from '@/lib/panel/sayfalar/okuma'

/** Panel › Sayfalar sayfasının sözlük anahtarları (TSR-261). Sunucu bileşeni; yalnız bu anahtarlar (ve sayfa adları) okunur, tam sözlük taşınmaz. */
export const SAYFA_ANAHTARLARI = [
  'pn.sayfalar',
  'sy.alt-liste',
  'sy.kodda-sayfalar',
  'sy.ara',
  'sy.yeni',
  'sy.bos',
  'ic.d-yayinda',
  'ma.kayitli',
  'ma.kaydet',
  'tm.vazgec',
  'pu.henuz-acik-degil',
  'pu.yukleniyor',
] as const

export type SayfaMetni = Readonly<Record<string, string>>

/** Sayfa anahtarları + sayfa adı anahtarları (liste satırlarının adı). */
export function sayfaMetniDilden(dil: Dil): SayfaMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of [...SAYFA_ANAHTARLARI, ...Object.values(SAYFA_AD_ANAHTARI)]) metin[anahtar] = kaynak[anahtar] ?? ''
  return metin
}
