import type { MegaMenuGrup } from '../ds/shell/MegaMenu'
import type { MobileTreeDugum } from '../ds/navigation/MobileTree'

/**
 * Telefondaki "Kategoriler" alt tabakasının ağacı (TSR-136; prototip `VHKatalog.agac`): Ürünler › ürün grubu › ürün türü › seri.
 * Veri mega menüyle AYNIDIR (`menuGruplariYukle`). Modeli olmayan grup, tür ve seri çizilmez; çizilecek grup yoksa `null`
 * (kabuk tam ekran menüye düşer). Seri kademesi yalnız menü verisi 2+ seri verirse açılır (tek serili tür açılmaz);
 * veri yoksa uydurulmaz. Kimlikler önekli: tek türlü grupta grup ve tür aynı kimliği taşıyabilir.
 */
/**
 * Ara kademe (URN-410; prototip `agac`: Aksesuarlar › Elektrik Aksesuarları › türler): grup `kademe` taşıyorsa türler o başlıklar altında toplanır; kademede TEK tür varsa
 * ara düğüm atlanır ve tür doğrudan grubun altında kalır (prototip: "kademede tek tür varsa ara düğüm atlanır"). Kademesi olmayan grup düz kalır; kademede yer almayan
 * tür sonda durur (kaybolmaz). Ara düğümün `seviye`si yoktur: DS `MobileTree` türünde ara kademe seviyesi tanımlı değil (girinti derinlikten gelir; URN-410 raporunda Tasarım'a yazıldı).
 */
function kademeli(g: MegaMenuGrup, turler: readonly MobileTreeDugum[], onClick: () => void): MobileTreeDugum[] {
  if (g.kademe === undefined || g.kademe.length === 0) return [...turler]
  const dugumler = g.kademe.flatMap((k): MobileTreeDugum[] => {
    const uyeler = turler.filter((t) => k.turIds.some((id) => t.id === `t:${id}`))
    if (uyeler.length === 0) return []
    if (uyeler.length === 1) return uyeler
    return [{ id: `k:${k.id}`, ad: k.ad, n: k.model ?? uyeler.reduce((toplam, t) => toplam + Number(t.n ?? 0), 0), onClick, cocuklar: uyeler }]
  })
  const yerlesen = new Set(g.kademe.flatMap((k) => k.turIds.map((id) => `t:${id}`)))
  return [...dugumler, ...turler.filter((t) => !yerlesen.has(t.id))]
}

export function urunAgaci(gruplar: readonly MegaMenuGrup[], kok: { ad: string; href: string }, onClick: () => void): MobileTreeDugum[] | null {
  const dugumler = gruplar.flatMap((g): MobileTreeDugum[] => {
    const turler = g.turler
      .filter((t) => t.model > 0)
      .map((t): MobileTreeDugum => {
        const seriler = (t.seriler ?? [])
          .filter((s) => s.model > 0)
          .map((s): MobileTreeDugum => ({ id: `s:${s.id}`, ad: s.ad, seviye: 'seri', marka: s.marka, n: s.model, foto: s.foto, href: s.href, onClick }))
        const cocuklar = seriler.length > 1 ? seriler : undefined
        return { id: `t:${t.id}`, ad: t.ad, seviye: 'urun-turu', n: t.model, foto: t.foto, href: t.href, onClick, cocuklar }
      })
    const model = g.model ?? g.turler.reduce((toplam, t) => toplam + t.model, 0)
    if (model <= 0) return []
    return [{ id: `g:${g.id}`, ad: g.ad, seviye: 'urun-grubu', n: model, href: g.href, onClick, cocuklar: kademeli(g, turler, onClick) }]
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
