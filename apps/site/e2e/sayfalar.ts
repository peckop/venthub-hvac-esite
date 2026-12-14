/**
 * Tarayıcı kapısının (a11y.e2e.ts, INV-YENI-SITE-A11Y-1) taradığı vitrin sayfaları — TEK KAYNAK (ALT-273).
 *
 * Anahtar: `app/` altındaki sayfa dosyasının rota şablonu; rota grupları `(…)` atılmış, `page.tsx` atılmış hâli
 * (`app/[lang]/(vitrin)/page.tsx` → `[lang]`). Değer: o şablonun taranacak somut adresleri, her dil için en az bir tane.
 *
 * Eşlik testi (sayfalar.test.ts, INV-YENI-SITE-A11Y-2) `app/**\/page.tsx` ile bu tabloyu karşılaştırır: vitrin sayfası eklenip buraya
 * girmezse ya da buradaki şablonun sayfası silinirse kırmızıdır. Panel sayfaları oturum ister; PANEL_GRUBU altındakiler tarayıcı
 * kapısının kapsamı dışındadır ve tabloya girmez.
 *
 * Bu dosya bağımlılıksızdır (Playwright içe aktarmaz), Vitest de okur.
 */

/** Tarayıcı kapısının kapsamı dışındaki rota grubu (oturum ister). */
export const PANEL_GRUBU = '(panel)'

/** Rota şablonu → taranacak somut adresler. Yeni vitrin sayfası eklenince buraya. */
export const VITRIN_SAYFALARI: Readonly<Record<string, readonly `/${string}`[]>> = {
  '[lang]': ['/tr', '/en'],
  '[lang]/hesap': ['/tr/hesap', '/en/hesap'],
}

/** Taranacak bütün adresler (dil önekli). */
export const SAYFALAR: readonly `/${string}`[] = Object.values(VITRIN_SAYFALARI).flat()
