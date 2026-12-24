'use client'

import type { MouseEvent } from 'react'
import { ProductFinder, type ProductFinderKosul } from '@/components/ds/navigation/ProductFinder'
import {
  BULUCU_SORULARI,
  CIP_SIRASI,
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
  /** "Seçimi kaldır": `b` adresini temizler (prototip `yazB({})`). */
  onTemizle: () => void
  /** "← Seçiminize dön": prototip kuralı (aynı siteden gelindiyse geri, değilse Ürünler köküne `?b=` ile). */
  onDon: () => void
  /** Adreste iş seçimi var mı (`b` ilk parçası, prototip `bS.t`)? "Seçimi kaldır" ve "← Seçiminize dön" YALNIZ o zaman çizilir (TR-32…46, UrunTuru.dc.html satır 110-111). */
  isVar: boolean
  /** Adres ön parçası (`is.banyo`, `sorun.nem`, `ihtiyac.egzoz`) ve seçime uyan model sayısı: başlık yanındaki özet satırı için (TR-32, prototip `isOzet`). Verilmezse özet çizilmez. */
  on?: string
  uygun?: number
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

/**
 * Seçim özeti (prototip `isOzet` + `bOzet`): "<iş adı> · <seçili koşullar> · <N> uygun model". Ön parçanın adı sözlükte yoksa (tanınmayan iş) özet yoktur;
 * uydurulmaz. `uygun = null`: sayı yazılmaz (seri sayfasında seçime uyan model yoksa prototip sayıyı eklemez, Aile.dc.html:200).
 */
export function secimOzeti(on: string, kosul: BulucuKosulu, uygun: number | null, metin: Record<string, string>, yerel: string): string | null {
  const ad = metin[`ozet.${on}`]
  if (ad === undefined || ad === '') return null
  const kosullar = BULUCU_SORULARI.flatMap((q) => (kosul[q] === undefined ? [] : [etiket(q, kosul[q] ?? '', metin)]))
  const sayi = uygun === null ? '' : (metin['ds.bul-uygun'] ?? '').split('{n}').join(uygun.toLocaleString(yerel))
  return [ad, ...kosullar, ...(sayi === '' ? [] : [sayi])].join(' \u00B7 ')
}

export function TurBulucuPaneli({ modeller, kosul, onKosul, onTemizle, onDon, isVar, on, uygun, metin, yerel, mobil }: TurBulucuPaneliProps) {
  if (mobil) return null
  const kalan = kosulSuz(modeller, kosul)
  const secili = BULUCU_SORULARI.flatMap((q): ProductFinderKosul[] => {
    const deger = kosul[q]
    if (deger === undefined) return []
    return [{ id: `s-${q}`, ad: `\u2715 ${etiket(q, deger, metin)}`, secili: true, onClick: () => onKosul(kosulKaldir(kosul, q)) }]
  })
  const adaylar = bulucuAdaylari(kalan, kosul)
  // Prototip `adayCip` (UrunTuru.dc.html satır 101): YALNIZ değer ayıran (en az iki değerli) sorular çip olur; ayırmayan ya da alanı olmayan soru için
  // yer tutucu çip YOKTUR (22 Aralık kabul ölçümü TR-32…46: bizde 7 fazla devre dışı çip vardı). Beklenen veri alanı: `CIP_VERI_ALANLARI` (tur-bulucu.ts).
  const sirali = CIP_SIRASI.flatMap((q): ProductFinderKosul[] => {
    if (Object.entries(kosul).some(([k, v]) => k === q && v !== undefined)) return []
    const buSoru = adaylar.filter((a) => a.soru === q)
    if (buSoru.length > 0) {
      return buSoru.map((a) => ({
        id: `a-${a.soru}-${a.deger}`,
        ad: `${etiket(a.soru, a.deger, metin)} \u00B7 ${a.n.toLocaleString(yerel)}`,
        secili: false,
        onClick: () => onKosul({ ...kosul, [a.soru]: a.deger }),
      }))
    }
    return []
  })
  // Prototip `bulucuVar: !!(donVar || secKos.length || adayCip.length)` (UrunTuru.dc.html satır 110): iş seçimi, seçili koşul ve aday çip yoksa panel hiç çizilmez
  // (az serili türde — örn. Isıtıcısız Hava Perdeleri — boş "Seçiminiz" başlığı 59 px fazladan yer tutuyordu; TSR-205 kabul ikinci tur).
  if (!isVar && secili.length === 0 && sirali.length === 0) return null
  const kaldir = { id: 'sil', ad: `\u2715 ${metin['ds.bul-kaldir'] ?? ''}`, secili: false, onClick: onTemizle }
  const don = (e: MouseEvent): void => {
    e.preventDefault()
    onDon()
  }
  const ozet = isVar && on !== undefined && uygun !== undefined ? secimOzeti(on, kosul, uygun, metin, yerel) : null
  return <ProductFinder kip="ozet" kosullar={[...(isVar ? [kaldir] : []), ...secili, ...sirali]} {...(ozet === null ? {} : { ozet })} {...(isVar ? { onDon: don } : {})} metin={metin} mobil={false} />
}
