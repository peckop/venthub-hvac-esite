/**
 * Telefon isteği tanıma ve varyant kapsamı (ALT-375). Proxy'de çalışır: yalnız başlık okur, veritabanı sorgusu YOK (kural 12).
 *
 * Tanıma sırası: (1) bot ise HER ZAMAN masaüstü (arama motoru içeriği ve başlıkları masaüstüyle aynı görür; telefon yalnız ilk
 * çizim düzenidir, içerik aynıdır); (2) `Sec-CH-UA-Mobile` varsa o (`?1` telefon; Chromium varsayılan gönderir, izin gerekmez);
 * (3) yoksa `User-Agent` (Safari/Firefox ipucu göndermez): iPhone/iPod, Android+Mobile, Windows Phone. Tablet (iPad, Android
 * tablet) telefon sayılmaz: bugünkü davranış (hidrasyondan sonra `matchMedia`) kalır.
 */

const BOT = /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link preview|pinterest|headless|lighthouse|pagespeed|chrome-lighthouse|gtmetrix|yandex|duckduck|baidu|ahrefs|semrush|mj12|screaming frog/i
const TELEFON_UA = /iPhone|iPod|Windows Phone|(?=.*Android)(?=.*\bMobile\b)|Opera Mini|IEMobile/i

export function mobilIstekMi(basliklar: Headers): boolean {
  const ua = basliklar.get('user-agent') ?? ''
  if (BOT.test(ua)) return false
  const ipucu = basliklar.get('sec-ch-ua-mobile')
  if (ipucu === '?1') return true
  if (ipucu === '?0') return false
  return TELEFON_UA.test(ua)
}

/**
 * Varyant uygulanan adresler (iç yol, dil öneki dahil). Aşamalı açılır: ilk adım yalnız ana sayfa (`/tr`, `/en`); ölçüm sonrası
 * genişler. Yol dil önekli ve normalleştirilmiş (sondaki `/` yok) gelir.
 */
const VARYANT_KOK_ADRESLERI: ReadonlySet<string> = new Set(['/tr', '/en'])

export function varyantKapsamindaMi(yol: string): boolean {
  return VARYANT_KOK_ADRESLERI.has(yol)
}

/** Tek ortam değişkeniyle kapatma anahtarı: `VENTHUB_MOBIL_VARYANT=0` (ya da `kapali`) varyantı kapatır; varsayılan AÇIK. */
export function varyantAcikMi(ham: string | undefined = process.env.VENTHUB_MOBIL_VARYANT): boolean {
  const deger = (ham ?? '').trim().toLowerCase()
  return !(deger === '0' || deger === 'kapali' || deger === 'false')
}
