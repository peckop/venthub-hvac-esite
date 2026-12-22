import type { Dil } from '../dil'
import { adresUret, rotaAdresi } from '../rota'

/**
 * Bilgi Merkezi adresleri (URN-204): tek kaynak rota modülüdür; dil öneki, bölüm adı ve ayırıcı elle yazılmaz (kural 7).
 * Yazı sayfası YALNIZ TR'dir (OPS hükmü 1: EN yazı rotası üretilmez); EN'de yazı adresi yoktur.
 */

/** Yazı adresi: yayındaki satırın `slug_tr`ından kurulur (tabloda henüz olmayan yeni yazı da çözülür). Kural dışı slug ve EN için `null`. */
export function yaziAdresi(kod: string, slugTr: string, dil: Dil): string | null {
  if (dil !== 'tr' || slugTr === '') return null
  return adresUret({ tur: 'rehber', kimlik: kod, slug: { tr: slugTr, en: null } }, 'tr')
}

/** Bilgi Merkezi kökü (`/tr/bilgi-merkezi`, `/en/knowledge-hub`); rota tablosunda her iki dilde de kayıtlıdır. */
export function bilgiMerkeziKoku(dil: Dil): string | null {
  return rotaAdresi('kok', 'bilgi-merkezi', dil)
}
