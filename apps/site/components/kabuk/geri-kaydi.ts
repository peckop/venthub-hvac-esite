'use client'

/**
 * Üst sayfa kaydı (SR-12; prototip bundle.js:52487 `SiteShell`: telefonda geri okunu şerit değil BAŞLIK taşır ve gittiği yer sayfanın
 * `serit.geri` üst sayfasıdır). Sayfa içeriği üst sayfayı bilir, kabuk bilmez (geri-oku.ts): sayfa kendi üst sayfasını buraya yazar, başlıktaki
 * ‹ okur. Kayıt yoksa başlık eskisi gibi davranır (önceki sayfa sitedeyse oraya, değilse ana sayfaya). Sayfadan çıkınca kayıt silinir.
 */

export interface UstSayfa {
  ad: string
  href?: string
  onClick?: (e: React.MouseEvent) => void
}

let kayit: UstSayfa | null = null
const dinleyiciler = new Set<() => void>()

export function ustSayfayiYaz(u: UstSayfa | null): void {
  kayit = u
  dinleyiciler.forEach((f) => f())
}

export function ustSayfayaAbone(f: () => void): () => void {
  dinleyiciler.add(f)
  return () => {
    dinleyiciler.delete(f)
  }
}

export function ustSayfayiOku(): UstSayfa | null {
  return kayit
}
