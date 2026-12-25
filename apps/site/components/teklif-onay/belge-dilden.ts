import { belgeMetni, type BelgeMetni } from '@/components/ds/belge/metin'
import { sozluk } from '@/i18n'
import { enBelge, trBelge } from '@/i18n/sozluk/belge'
import type { Dil } from '@/lib/dil'

/**
 * Teklif onay sayfasındaki A4 belge önizlemesinin metni (STS-92). SUNUCU tarafıdır: belge bileşeni istemcidir, ona tam sözlük değil
 * yalnız belge anahtarları gider (kural 4; INV-YENI-SITE-SOZLUK-3). Panelin belge önizleme rotasındaki köprüyle aynıdır
 * (`app/[lang]/(panel)/panel/belge-onizle/metin-dilden.ts`); rotalar arası içe aktarma olmasın diye burada ayrıca durur.
 */
export function belgeMetniDilden(dil: Dil): BelgeMetni {
  return belgeMetni(sozluk(dil), dil === 'en' ? enBelge : trBelge)
}
