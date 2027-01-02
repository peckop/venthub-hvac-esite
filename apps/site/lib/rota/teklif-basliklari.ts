/**
 * Müşteri teklif onayı adresleri için güvenlik başlıkları (ALT-369; yeni site, belirteç adreste `?k=` ile gelir).
 *
 * NİÇİN: belirteç adres satırında taşınır. Üç sızıntı yolu kapatılır:
 *  - `Referrer-Policy: no-referrer`: sayfadan çıkılan dış bağlantıda (ör. telefon, e-posta, harita) tam adres (belirteç dahil) `Referer` ile gitmesin.
 *  - `Content-Security-Policy: frame-ancestors 'none'` + `X-Frame-Options: DENY`: başka sitede çerçeveye alınıp tıklama kandırması (clickjacking) yapılamasın;
 *    eski tarayıcılar için ikisi birlikte verilir (csp-standard.md: frame-ancestors 'none').
 *  - `X-Robots-Tag: noindex, nofollow`: adres arama sonucuna girmesin. Genel kural (`next.config.ts`) bunu yalnız önizlemede verir, canlıda vermez; bu kural canlıda da geçerlidir.
 *    Değer genel kuralla AYNIDIR (`noindex, nofollow`): önizlemede teklif kuralı genel kuraldan sonra geldiği için daha zayıf bir değer onu gevşetirdi.
 *
 * Yalnız bu iki adres: dil önekli ve DIŞ ad (iç yazım `/tr/teklif/...`, `/en/quote/...` `icYazimKurallari` ile aynı klasöre gider; Next başlık kurallarını
 * istek adresine göre eşler, yani iki dil adresi de ayrı yazılır). `/tr/teklif-iste` gibi benzer önekler `/teklif/` ile bitmediği için girmez.
 */
export const TEKLIF_ONAY_KAYNAKLARI = ['/tr/teklif/:yol*', '/en/quote/:yol*'] as const

export const TEKLIF_ONAY_BASLIKLARI = [
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
] as const
