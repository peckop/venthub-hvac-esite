import { DILLER } from '@/lib/dil'
import type { HaritaGirdisi } from './girdiler'

/**
 * Site haritası XML'i (sitemaps.org 0.9 + hreflang için xhtml:link). Tek dosya: ~6 bin adres, 50.000 URL ve 50 MB sınırının çok altında
 * (`ADRES_SINIRI` aşılırsa fırlatır: bölümlü harita `generateSitemaps` işidir ve sessiz kesme yoktur). `lastmod` yoktur: `updated_at` anon için okunamaz.
 */
export const ADRES_SINIRI = 50000

const BASLIK = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'

export function xmlKacis(deger: string): string {
  return deger.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

/** Her dilin adresi kendi girdisinde de (kendine dönük) hreflang taşır; tek dilli girdi taşımaz. */
export function haritaXml(girdiler: readonly HaritaGirdisi[]): string {
  const satirlar: string[] = []
  let adet = 0
  for (const g of girdiler) {
    const dilli = DILLER.filter((d) => g.diller[d] !== undefined)
    // Sitemap kuralı: her dil sürümü KENDİ <url> girdisidir ve tüm sürümleri (kendisi dahil) alternate olarak taşır.
    for (const d of dilli) {
      adet += 1
      satirlar.push('<url>', `<loc>${xmlKacis(g.diller[d] ?? '')}</loc>`)
      if (dilli.length > 1) {
        for (const e of dilli) satirlar.push(`<xhtml:link rel="alternate" hreflang="${e}" href="${xmlKacis(g.diller[e] ?? '')}"/>`)
      }
      satirlar.push('</url>')
    }
  }
  if (adet > ADRES_SINIRI) throw new Error(`site haritası ${ADRES_SINIRI} adresi aşıyor (${adet}); bölümlü harita gerekir`)
  return `${BASLIK}${satirlar.join('\n')}\n</urlset>\n`
}
