import type { MegaMenuGrup } from '../ds/shell/MegaMenu'
import type { MobileTreeDugum } from '../ds/navigation/MobileTree'

/**
 * Telefondaki "Kategoriler" alt tabakasının ağacı (TSR-136; prototip `VHKatalog.agac`): Ürünler › ürün grubu › ürün türü.
 * Veri mega menüyle AYNIDIR (`menuGruplariYukle`). Modeli olmayan grup ve tür çizilmez; çizilecek grup yoksa `null`
 * (kabuk tam ekran menüye düşer). Seri kademesi menü verisinde yoktur, uydurulmaz. Kimlikler önekli: tek türlü grupta
 * grup ve tür aynı kimliği taşıyabilir.
 */
export function urunAgaci(gruplar: readonly MegaMenuGrup[], kok: { ad: string; href: string }, onClick: () => void): MobileTreeDugum[] | null {
  const dugumler = gruplar.flatMap((g): MobileTreeDugum[] => {
    const turler = g.turler
      .filter((t) => t.model > 0)
      .map((t): MobileTreeDugum => ({ id: `t:${t.id}`, ad: t.ad, seviye: 'urun-turu', n: t.model, foto: t.foto, href: t.href, onClick }))
    const model = g.model ?? g.turler.reduce((toplam, t) => toplam + t.model, 0)
    if (model <= 0) return []
    return [{ id: `g:${g.id}`, ad: g.ad, seviye: 'urun-grubu', n: model, href: g.href, onClick, cocuklar: turler }]
  })
  if (dugumler.length === 0) return null
  return [{ id: 'urunler', ad: kok.ad, seviye: 'urunler', href: kok.href, onClick, cocuklar: dugumler }]
}

/** Yolu adresiyle eşleşen düğümün kimliği; en derindeki kazanır (prototipin "Buradasınız" işareti). */
export function yoldakiDugum(dugumler: readonly MobileTreeDugum[], yol: string): string | undefined {
  for (const d of dugumler) {
    const alt = d.cocuklar ? yoldakiDugum(d.cocuklar, yol) : undefined
    if (alt) return alt
    if (d.href === yol) return d.id
  }
  return undefined
}
