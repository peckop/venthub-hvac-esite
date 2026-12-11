/**
 * ÜRETİLMİŞ DOSYA, elle düzenlenmez (`scripts/yonlendirme-uret.mjs`). Haritaya GİRMEYEN eski adresler.
 * - KARAR_BEKLIYOR: [eski, aday hedef, neden]. Aday hedef bir öneridir, karar gelene dek yönlendirme YOK.
 * - HEDEFSIZ: [eski, neden]. Neden kodları: urn157-410 (URN-157'de 410 ama başka kaynak da konuşuyor; saf 410 GONE'a gider),
 *   alt263-prototipte-yok (prototipte karşılığı yok), alt263-prototipte-yok-karar-gerek, hedef-bayat (kaynak hedefi güncel
 *   adreslerde yok), urn157-eslesmeyen (URN-157 eslesmeyen.txt), vitrin-disi-kok (anahtar yeni sitenin panel kökünde: hedefi
 *   olsa da anahtar olamaz), eski-uygulama-kok (anahtar eski uygulamada yaşayan admin kökünde), vrp36-bekliyor (oturum
 *   adresi: yeni adresi VRP-36 verecek, haritaya yalnız karar girdisiyle girer; 410 DEĞİL), kaynakta-hedef-yok.
 */
export type KararBekleyen = readonly [eski: string, adayHedef: string, neden: string]
export type HedefsizAdres = readonly [eski: string, neden: string]

export const KARAR_BEKLIYOR: readonly KararBekleyen[] = [

]

export const HEDEFSIZ: readonly HedefsizAdres[] = [
  ['/', 'urn157-eslesmeyen'],
  ['/admin', 'alt263-prototipte-yok'],
  ['/admin/audit-logs', 'alt263-prototipte-yok'],
  ['/admin/categories', 'alt263-prototipte-yok'],
  ['/admin/coupons', 'alt263-prototipte-yok'],
  ['/admin/data-requests', 'alt263-prototipte-yok'],
  ['/admin/error-groups', 'alt263-prototipte-yok'],
  ['/admin/errors', 'alt263-prototipte-yok'],
  ['/admin/inventory', 'alt263-prototipte-yok'],
  ['/admin/inventory/report', 'alt263-prototipte-yok'],
  ['/admin/inventory/settings', 'alt263-prototipte-yok'],
  ['/admin/invoices', 'alt263-prototipte-yok'],
  ['/admin/logistics', 'alt263-prototipte-yok'],
  ['/admin/movements', 'alt263-prototipte-yok'],
  ['/admin/orders', 'alt263-prototipte-yok'],
  ['/admin/pricing', 'alt263-prototipte-yok'],
  ['/admin/pricing/policies', 'alt263-prototipte-yok'],
  ['/admin/pricing/preview', 'alt263-prototipte-yok'],
  ['/admin/pricing/rules', 'alt263-prototipte-yok'],
  ['/admin/products', 'alt263-prototipte-yok'],
  ['/admin/purchasing', 'alt263-prototipte-yok'],
  ['/admin/quotes', 'alt263-prototipte-yok'],
  ['/admin/returns', 'alt263-prototipte-yok'],
  ['/admin/settings', 'alt263-prototipte-yok'],
  ['/admin/users', 'alt263-prototipte-yok'],
  ['/admin/webhook-events', 'alt263-prototipte-yok'],
  ['/category/jet-fans', 'urn157-eslesmeyen'],
  ['/en/auth/callback', 'vrp36-bekliyor'],
  ['/en/auth/forgot-password', 'vrp36-bekliyor'],
  ['/en/auth/login', 'vrp36-bekliyor'],
  ['/en/auth/register', 'vrp36-bekliyor'],
  ['/en/auth/reset-password', 'vrp36-bekliyor'],
  ['/en/destek/konular', 'hedef-bayat'],
  ['/en/destek/merkez', 'hedef-bayat'],
  ['/en/payment-success', 'urn157-eslesmeyen'],
  ['/tr/auth/callback', 'vrp36-bekliyor'],
  ['/tr/auth/forgot-password', 'vrp36-bekliyor'],
  ['/tr/auth/login', 'vrp36-bekliyor'],
  ['/tr/auth/register', 'vrp36-bekliyor'],
  ['/tr/auth/reset-password', 'vrp36-bekliyor'],
  ['/tr/cart', 'urn157-eslesmeyen'],
  ['/tr/checkout', 'urn157-eslesmeyen'],
  ['/tr/payment-success', 'urn157-eslesmeyen'],
]
