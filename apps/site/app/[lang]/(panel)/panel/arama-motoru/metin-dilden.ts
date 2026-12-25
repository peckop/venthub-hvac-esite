import { LISTE_ANAHTARLARI } from '@/components/panel/liste/metin'
import { SEO_ANAHTARLARI, SEO_ONEKLERI, YEDEK_METIN, type SeoMetni } from '@/components/panel/site-seo/metin'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * SUNUCU: istemciye giden sözlük parçası yalnız bu ekranın anahtarları, liste kalıbının anahtarları ve DS önekleridir, tam sözlük değil (kural 4).
 * Sözlükte olmayan `seo.*` / `yon.*` anahtarı `YEDEK_METIN`'den gelir (sözlük bir anahtarı kazanınca onun değeri geçer); yedeği de olmayan anahtar boş kalır
 * (test bunu yakalar).
 */
export function aramaMotoruMetniDilden(dil: Dil): SeoMetni {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const metin: Record<string, string> = {}
  for (const anahtar of SEO_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? YEDEK_METIN[anahtar]?.[dil] ?? ''
  // Panel liste kalıbının kendi anahtarları (TSR-258).
  for (const anahtar of LISTE_ANAHTARLARI) metin[anahtar] = kaynak[anahtar] ?? metin[anahtar] ?? ''
  for (const [anahtar, deger] of Object.entries(kaynak)) {
    if (SEO_ONEKLERI.some((onek) => anahtar.startsWith(onek))) metin[anahtar] = deger
  }
  return metin
}
