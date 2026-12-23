/**
 * Giriş sayfaları (`/tr|en/auth/*`: giriş, kayıt, şifremi unuttum, şifre yenile) için güvenlik başlıkları (ALT-371 aşama 2; plan §4
 * "Başlıklar ve sayfa kuralları"). Teklif onayı kalıbıyla (`teklif-basliklari.ts`) aynıdır, bir fark: `Referrer-Policy: same-origin`.
 *
 * NİÇİN `same-origin`, `no-referrer` DEĞİL: adreste belirteç yok; `no-referrer` klasik form gönderiminde `Origin: null` yollar ve sunucu
 * eylemi/CSRF denetimi (Origin kapısı) sitenin kendi formunu reddederdi. `same-origin`: dış sitelere Referer gitmez, kendi sitemizde
 * `Origin` doğru gelir. (`/auth/callback` yanıtı kendi başlığıyla `no-referrer` verir; dilsiz kök, bu kuralın dışındadır.)
 * `frame-ancestors 'none'` + `X-Frame-Options: DENY`: giriş formu başka sitede çerçeveye alınamaz (tıklama kandırması).
 * `X-Robots-Tag: noindex, nofollow`: genel kural bunu yalnız önizlemede verir; giriş sayfaları canlıda da dizine girmez
 * (değer genel kuralla AYNI: önizlemede sonradan gelen kural daha zayıf bir değerle onu gevşetmesin).
 */
export const AUTH_SAYFA_KAYNAKLARI = ['/tr/auth/:yol*', '/en/auth/:yol*'] as const

export const AUTH_SAYFA_BASLIKLARI = [
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
] as const
