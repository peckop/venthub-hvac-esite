import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { HESAP_ANAHTARLARI, type HesapMetni } from './metin'

/**
 * Hesabım ekranları ile sözlük arasındaki köprü (STS-27). SUNUCU tarafıdır; hiçbir `'use client'` dosyası bunu (ya da `@/i18n`'i)
 * içe almaz (INV-YENI-SITE-SOZLUK-3, `components/kabuk/sozluk-sizma.test.ts`). Dönen nesne yalnız `HESAP_ANAHTARLARI`
 * değerlerini taşır; tam sözlük (~1 MB) istemci paketine ve RSC yüküne girmez (kural 4).
 *
 * Anahtar `Sozluk` türüyle okunur: kümedeki bir anahtar sözlükte yoksa derleme (tsc) kırmızıdır; çalışma anında boş kalan
 * anahtar ekranda `⟦anahtar⟧` görünür (`hesapMetni`).
 */
export function hesapMetniDilden(dil: Dil): HesapMetni {
  const kaynak = sozluk(dil)
  return Object.fromEntries(HESAP_ANAHTARLARI.map((anahtar) => [anahtar, kaynak[anahtar]]))
}
