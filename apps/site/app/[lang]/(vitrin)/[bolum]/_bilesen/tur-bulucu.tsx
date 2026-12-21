'use client'

import { ProductFinder } from '@/components/ds/navigation/ProductFinder'
import {
  BULUCU_SORULARI,
  bulucuAdaylari,
  kosulKaldir,
  kosulSuz,
  type BulucuDegerleri,
  type BulucuKosulu,
  type BulucuSorusu,
} from '@/lib/katalog/sayfa/tur-bulucu'

/**
 * Ürün türü sayfasının "Seçiminiz" paneli (TR-32…TR-46; prototip `UrunTuru.dc` `bulucu`, DS `ProductFinder` kip 'ozet'). Panel masaüstündedir:
 * telefonda çizilmez (TR-32, prototip aynı). Çipler gerçek katalog teknik alanlarından sayılır (`tur-bulucu.ts`); seçili çip "✕ etiket" olur,
 * tıklayınca kalkar. Seçimin sonucu Modeller listesinde ve kartlarında görünür (süzme `kosulSuz`, sayfada).
 */

export interface TurBulucuPaneliProps {
  modeller: ReadonlyArray<{ bul: BulucuDegerleri }>
  kosul: BulucuKosulu
  onKosul: (yeni: BulucuKosulu) => void
  /** `turBulucuMetni`: "Seçiminiz", "Koşullar" ve `ds.bul-<soru>-<değer>` etiketleri. */
  metin: Record<string, string>
  yerel: string
  mobil: boolean
}

/** Çip etiketi: çap sayıdan ("Ø100 mm"), öteki sorular sözlükten; sözlükte yoksa ham değer. */
function etiket(soru: BulucuSorusu, deger: string, metin: Record<string, string>): string {
  if (soru === 'cap') return `\u00D8${deger} mm`
  return metin[`ds.bul-${soru}-${deger}`] ?? deger
}

export function TurBulucuPaneli({ modeller, kosul, onKosul, metin, yerel, mobil }: TurBulucuPaneliProps) {
  if (mobil) return null
  const kalan = kosulSuz(modeller, kosul)
  const secili = BULUCU_SORULARI.flatMap((q) => {
    const deger = kosul[q]
    if (deger === undefined) return []
    return [{ id: `s-${q}`, ad: `\u2715 ${etiket(q, deger, metin)}`, secili: true, onClick: () => onKosul(kosulKaldir(kosul, q)) }]
  })
  const adaylar = bulucuAdaylari(kalan, kosul).map((a) => ({
    id: `a-${a.soru}-${a.deger}`,
    ad: `${etiket(a.soru, a.deger, metin)} \u00B7 ${a.n.toLocaleString(yerel)}`,
    secili: false,
    onClick: () => onKosul({ ...kosul, [a.soru]: a.deger }),
  }))
  const cipler = [...secili, ...adaylar]
  // Prototip `bulucuVar`: seçili ya da aday çip yoksa panel hiç çizilmez (boş kutu yok).
  if (cipler.length === 0) return null
  return <ProductFinder kip="ozet" kosullar={cipler} metin={metin} mobil={false} />
}
