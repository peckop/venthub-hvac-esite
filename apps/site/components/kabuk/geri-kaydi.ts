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

/**
 * Katalog kipi açık mı (URN-398; prototip bundle.js:51946-51952 `geriB` ve `CatalogMode` bundle.js:37987): kip `SiteShell`in içinde çizilir ve
 * `serit.geri` taşımaz; telefon başlığındaki ‹ bu sırada üst sayfaya DEĞİL, önceki sayfaya (aynı kaynaktan geldiyse) ya da ana sayfaya gider, adı "Anasayfa"dır.
 * Kayıt (`ustSayfayiYaz`) bozulmaz: kip kapanınca üst sayfa geri gelir.
 */
let katalogKipiAcik = false

export function katalogKipiniYaz(acik: boolean): void {
  if (katalogKipiAcik === acik) return
  katalogKipiAcik = acik
  dinleyiciler.forEach((f) => f())
}

export function katalogKipiniOku(): boolean {
  return katalogKipiAcik
}
