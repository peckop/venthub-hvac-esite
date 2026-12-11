import type { NextConfig } from 'next'

/**
 * Yeni site Next yapılandırması (ALT-261, Dalga 0). Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.2, §2.12.
 *
 * Dizine kapalı varsayılan: `VENTHUB_YAYIN=canli` verilmedikçe her yanıt `X-Robots-Tag: noindex, nofollow` taşır.
 * Önizleme ve unutulmuş ortam böylece arama motoruna sızmaz; açmak geçiş günü (G) adımıdır, varsayılanı değiştirmek değil.
 */
const canli = process.env.VENTHUB_YAYIN === 'canli'

const yapilandirma: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  reactCompiler: true,
  async headers() {
    if (canli) return []
    return [{ source: '/:yol*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }]
  },
}

export default yapilandirma
