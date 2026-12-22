import { kesisim } from '@/components/ds/data/fanEgrisi'
import type { EgriKademesi } from './model-sayfasi'

/**
 * Seri sayfası "Fan performansı" için seri içi öneri (URN-287): görünen modelin hiçbir kademesi girilen çalışma noktasını (debi, basınç)
 * karşılamıyorsa serideki ÖTEKİ modellerin eğrilerine bakılır; yetenlerin en küçüğü (en düşük azami debili) "Bir büyüğü" olarak önerilir.
 * Önerisiz "Bu üründe girdiğiniz değerleri karşılayan model yok" hükmü seride gerçekten yeten model yokken yazılır (SR-70).
 * Yeterlilik DS `Performance` ve `ModelList` ile AYNI kuraldır (`kesisim`: sistem eğrisi ile fan eğrisinin kesişimi, kesişim debisi ≥ ihtiyaç).
 */

export interface SeriEgriAdayi {
  sku: string
  ad: string
  href?: string
  kademeler: EgriKademesi[]
}

export interface SeriOnerisi {
  sku: string
  ad: string
  /** Yeten ilk (en düşük) kademenin adı. */
  kademe: string
  href?: string
}

/** Kademe, çalışma noktasını (debi, basınç) karşılıyor mu? */
export function kademeYeterli(kademe: EgriKademesi, debi: number, basinc: number): boolean {
  const pq = [...kademe.pq].sort((a, b) => a[0] - b[0])
  const x = pq.length >= 2 ? kesisim(pq, debi, basinc) : null
  return x !== null && x.q / debi >= 1
}

const azamiDebi = (kademeler: EgriKademesi[]): number => kademeler.reduce((en, k) => k.pq.reduce((e, nokta) => Math.max(e, nokta[0]), en), 0)

/**
 * Görünen model (`gorunenSku`) dışındaki modellerden çalışma noktasını karşılayan en küçüğü. Aday yoksa null (hüküm "seride yok" kalır).
 * Geçersiz giriş (debi sonlu pozitif ya da basınç sonlu sıfır üstü değil) önerisiz kalır.
 */
export function seriBuyuguBul(adaylar: readonly SeriEgriAdayi[], gorunenSku: string, debi: number, basinc: number): SeriOnerisi | null {
  if (!(Number.isFinite(debi) && debi > 0 && Number.isFinite(basinc) && basinc >= 0)) return null
  let secilen: { aday: SeriEgriAdayi; kademe: EgriKademesi; azami: number } | null = null
  for (const aday of adaylar) {
    if (aday.sku === gorunenSku) continue
    const kademe = aday.kademeler.find((k) => kademeYeterli(k, debi, basinc))
    if (kademe === undefined) continue
    const azami = azamiDebi(aday.kademeler)
    if (secilen === null || azami < secilen.azami) secilen = { aday, kademe, azami }
  }
  if (secilen === null) return null
  return { sku: secilen.aday.sku, ad: secilen.aday.ad, kademe: secilen.kademe.ad, ...(secilen.aday.href === undefined ? {} : { href: secilen.aday.href }) }
}
