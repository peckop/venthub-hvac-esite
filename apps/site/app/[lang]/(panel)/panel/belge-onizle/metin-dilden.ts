import { belgeMetni, type BelgeMetni } from '@/components/ds/belge/metin'
import { sozluk } from '@/i18n'
import { enBelge, trBelge } from '@/i18n/sozluk/belge'
import type { Dil } from '@/lib/dil'

/** SUNUCU: istemciye giden sözlük parçası yalnız belge anahtarlarıdır, tam sözlük değil (kural 4). */
export function belgeMetniDilden(dil: Dil): BelgeMetni {
  return belgeMetni(sozluk(dil), dil === 'en' ? enBelge : trBelge)
}
