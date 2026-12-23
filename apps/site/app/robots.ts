import type { MetadataRoute } from 'next'
import { DILLER } from '@/lib/dil'
import { canliYayinMi } from '@/lib/harita/yayin'
import { siteKoku } from '@/lib/rota/site-koku'

/**
 * `/robots.txt` (kart 1f9c27d4). Statik, derlemede üretilir (şalter derleme argümanıdır).
 *
 *  - ÖNİZLEME (şalter kapalı): tarama AÇIK, `Disallow` YOK, harita satırı YOK. Dizine karşı koruma her yanıttaki `X-Robots-Tag: noindex, nofollow` başlığındadır
 *    (next.config.ts); robots.txt ile kapatsaydık tarayıcı sayfayı hiç görmez, noindex başlığını da okuyamazdı ve adres yine dizinde kalabilirdi.
 *  - CANLI: yalnız `/api/` ve ERP paneli (`/<dil>/panel`) kapalı. Hesap, auth ve teklif sayfaları Disallow EDİLMEZ: onlar kendi `noindex` meta/başlığını
 *    taşır (auth ve teklif ayrıca canlıda da `X-Robots-Tag`), tarayıcının bunu görebilmesi gerekir. Harita adresi sitenin kanonik kökündendir (`siteKoku`).
 */
export default function robots(): MetadataRoute.Robots {
  if (!canliYayinMi()) return { rules: { userAgent: '*', allow: '/' } }
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', ...DILLER.map((dil) => `/${dil}/panel`)] },
    sitemap: `${siteKoku()}/sitemap.xml`,
  }
}
