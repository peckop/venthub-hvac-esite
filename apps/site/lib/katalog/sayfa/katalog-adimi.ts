import type { SeriKatalogu } from '@/lib/belgeler/veri'

/**
 * Seri ve aile sayfası sonundaki "Sırada ne var?" bandının katalog adımı (URN-352; prototip `katalog.js` `seriSonrasi`, "11-24 Recep: serinin kataloğu /
 * teknik belgesi varsa sayfa sonunda da yol; yoksa satır yok"). Üç dal, bu sırayla:
 *  (a) katalog modu varsa adım modu ilk sayfadan açar (`ss.katalog-ac`);
 *  (b) mod yoksa ve serinin katalog PDF'i varsa PDF'i indirir (`ss.katalog-indir`, sayfa sayısıyla);
 *  (c) ikisi de yoksa adım HİÇ çizilmez (`null`).
 * Karar tek yerdedir; iki sayfa da bunu çağırır.
 */
export type KatalogAdimi = { tur: 'ac'; ad: string; alt: string } | { tur: 'indir'; ad: string; alt: string; href: string }

export interface KatalogAdimiMetni {
  /** `ss.katalog-ac`. */
  ac: string
  /** `ss.katalog-indir` ("… (PDF · {n} sayfa)"). */
  indir: string
  /** `ss.alt-katalog` (kartın alt satırı: "Üreticinin kataloğu, sayfa sayfa; model tablosu ve ölçüler."; prototip `katalog.js` `O()`: her eylem `ss.alt-<hedef>`). */
  alt: string
}

/**
 * `kipVar`: katalog modu bu sayfada gerçekten açılabilir (düğme çizilecek; zemin görselleri hazır). `katalog`: serinin dizindeki PDF'i (`seriKatalogu`),
 * yoksa `null`. Sayfa sayısı dizinde yoksa şablondaki sayfa parçası atılır ("Kataloğu indirin (PDF)"); boş ya da uydurma sayı yazılmaz.
 */
export function katalogAdimi(kipVar: boolean, katalog: Pick<SeriKatalogu, 'pdf' | 'sayfa'> | null, metin: KatalogAdimiMetni): KatalogAdimi | null {
  if (kipVar) return { tur: 'ac', ad: metin.ac, alt: metin.alt }
  if (katalog === null || katalog.pdf.trim() === '') return null
  const ad = katalog.sayfa === null ? metin.indir.replace(/\s*·\s*\{n\}[^)]*/, '') : metin.indir.split('{n}').join(String(katalog.sayfa))
  return { tur: 'indir', ad, alt: metin.alt, href: katalog.pdf }
}
