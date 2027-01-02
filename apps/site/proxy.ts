import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { MOBIL_ISARET_BASLIGI, mobilIstekMi, varyantAcikMi, varyantKapsamindaMi } from '@/lib/mobil-istek'
import { BILINMEYEN_ISARET_BASLIGI } from '@/lib/bilinmeyen-adres'
import { hesaplaYonlendirmeHedefi } from '@/lib/hesaplayici/hesapla-hedefi'
import { dilYaniti } from '@/lib/proxy-dil'
import { GECICI_YENILEME_BASLIGI, YENIDEN_DENEME_PARAMETRESI } from '@/lib/yetki/gecici-yenileme'
import { oturumuYenile } from '@/lib/yetki/oturum-yenile'

/**
 * Yeni sitenin proxy'si (Next 16 adı; Node çalışma zamanı). İki iş: (1) oturum yenileme (ALT-371 aşama 1; erişim belirteci
 * dolmadan önce, yalnız oturum çerezi varsa, sınırlı ve oran-sınırlı; `lib/yetki/oturum-yenile.ts`), (2) dil öneki, eski adres
 * 308'i ve kalkmış adres 410'u (`lib/proxy-dil.ts`). Veritabanı sorgusu YOK (kural 12): yalnız Auth HTTP çağrısı.
 *
 * İskelette de dosya şart (ölçüldü 11 Aralık): bu dosya yokken Turbopack, çalışma alanı kökündeki eski sitenin
 * `src/middleware.ts`'ini bu uygulamanın ara katmanı diye topladı ve derleme kırıldı.
 *
 * Matcher dışı: `/api/*` (sağlık ucu dahil), `/_next/*`, favicon, robots, site haritası, statik dosya uzantıları ve dilden
 * bağımsız auth kök rotaları `/auth/callback` ile `/auth/signout` (ALT-371: bunlar matcher'da kalsaydı `/tr/auth/callback`'e
 * 307 verir ve oturum dönüşü kırılırdı; eski sitede `/monitoring` için ALT-46'da ölçülen aynı hata sınıfı). Matcher sabit
 * bir dizge olmak zorundadır (Next derleme anında okur); `lib/dil-oneki.test.ts` örnek yollarla ölçer. Sonradan eklenecek
 * dilden bağımsız kök rotalar (Sentry tüneli `/monitoring`) buraya ayrıca yazılır.
 */
export const config = {
  matcher: [
    '/((?!api(?:/|$)|_next(?:/|$)|auth/(?:callback|signout)/?$|favicon\\.ico$|robots\\.txt$|sitemap(?:/|\\.xml$)|yandex_[0-9a-f]{16}\\.html$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|txt|xml|webmanifest|woff|woff2|ttf|otf|glb|gltf|hdr|exr|mp4|webm|pdf|js|css|map)$).*)',
  ],
}

/**
 * Telefon varyantı (ALT-375): kapsamdaki adreste telefon isteği içeride `/tr` → `/trm`, `/en` → `/enm` olarak yeniden yazılır (görünen adres
 * değişmez); sayfa telefon düzeniyle ÇİZİLMİŞ HTML olarak gelir. Kapsamdaki yanıt (iki varyant da) `Vary: Sec-CH-UA-Mobile, User-Agent`
 * taşır: ara önbellek telefonla masaüstünü karıştırmaz. Bot ve tablet masaüstü kalır (`lib/mobil-istek.ts`). `VENTHUB_MOBIL_VARYANT=0` kapatır.
 * `istekle`: oturum çerezi yenilendiyse `next({ request })` ile aynı istek ilerletilir.
 */
function varyantGecisi(request: NextRequest, istekle: boolean, geciciYenileme = false): (bilinmeyen?: boolean) => NextResponse {
  return (bilinmeyen = false) => {
    const yol = request.nextUrl.pathname
    // İstemciden gelen işaret başlığı HER ZAMAN silinir: telefon kararı yalnız buradan verilir (sahtecilik yok).
    const basliklar = new Headers(request.headers)
    basliklar.delete(MOBIL_ISARET_BASLIGI)
    basliklar.delete(BILINMEYEN_ISARET_BASLIGI)
    basliklar.delete(GECICI_YENILEME_BASLIGI)
    // ALT-292: yenileme geçici başarısız olup çerez bu istekten düşürüldüyse sayfa "oturum yok"u girişe/404'e çevirmeden bir kez yeniden denesin (`lib/yetki/gecici-yenileme.ts`).
    if (geciciYenileme) basliklar.set(GECICI_YENILEME_BASLIGI, `${request.nextUrl.pathname}${request.nextUrl.search}`)
    // Bilinmeyen katalog adresi (ALT-375): işaret konur, telefon varyantı atlanır (masaüstü ilk çizimli 404 sayfası), yanıt dizine girmez.
    if (bilinmeyen) {
      basliklar.set(BILINMEYEN_ISARET_BASLIGI, '1')
      const bilinmeyenYanit = NextResponse.next({ request: { headers: basliklar } })
      bilinmeyenYanit.headers.set('X-Robots-Tag', 'noindex')
      return bilinmeyenYanit
    }
    if (!varyantAcikMi() || !varyantKapsamindaMi(yol)) {
      return istekle ? NextResponse.next({ request: { headers: basliklar } }) : NextResponse.next()
    }
    // Yeniden yazım `next.config` `rewrites().beforeFiles` kurallarındadır (`telefonVaryantKurallari`): proxy'nin kendi `NextResponse.rewrite`'ı
    // hedef adresi sunucunun bağlı adresiyle (127.0.0.1 / 0.0.0.0) karşılaştırır, uyuşmayınca yazımı DIŞ sayıp proxy'ye ikinci kez girer ve
    // `/trm` dışarıdan istenmiş gibi 404 olur (yerelde `next start` ile ölçüldü). İşaret başlığı bu kuralı tetikler.
    if (mobilIstekMi(request.headers)) basliklar.set(MOBIL_ISARET_BASLIGI, '1')
    const yanit = NextResponse.next({ request: { headers: basliklar } })
    yanit.headers.append('Vary', 'Sec-CH-UA-Mobile, User-Agent')
    return yanit
  }
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const yenileme = await oturumuYenile({ cerezler: request.cookies.getAll(), basliklar: request.headers })
  const dusurulecek = yenileme.tur === 'atlandi' ? (yenileme.istektenDusur ?? []) : []
  // ALT-292: yeniden deneme işareti (`?yd=1`) çerez DÜŞÜRÜLMEYEN turda adreste kalmaz: temiz adrese 307 (yenilenen çerezler bu yanıtta taşınır). Çerez yine düşerse işaret kalır
  // (sayfa ikinci turu tanır, döngü yok). Yalnız GET/HEAD; `yd` başka değerlerle dokunulmaz.
  if (dusurulecek.length === 0 && (request.method === 'GET' || request.method === 'HEAD') && request.nextUrl.searchParams.get(YENIDEN_DENEME_PARAMETRESI) === '1') {
    const temiz = request.nextUrl.clone()
    temiz.searchParams.delete(YENIDEN_DENEME_PARAMETRESI)
    const yonlendirme = NextResponse.redirect(temiz, 307)
    for (const c of yenileme.yazilacaklar) yonlendirme.cookies.set(c.name, c.value, c.options)
    yonlendirme.headers.set('Cache-Control', 'private, no-store')
    return yonlendirme
  }
  // TSR-331 (HS3-6): eski sorgulu Hesapla adresi (`/tr/hesapla?arac=jet&detay=1`, `?mekan=mutfak`) sunucuda 308 ile aracın kendi adresine gider; `arac` düşer, kalan sorgu aynen taşınır.
  // İstemcide ayrım YAPILMAZ (sayfa statik: ilk HTML giriş olurdu). Karar saf işlevde (`lib/hesaplayici/hesapla-hedefi.ts`), veritabanı sorgusu yok (kural 12). Yenilenen oturum çerezleri bu yanıtta taşınır.
  if (request.method === 'GET' || request.method === 'HEAD') {
    const hesaplaHedefi = hesaplaYonlendirmeHedefi(request.nextUrl.pathname, request.nextUrl.search)
    if (hesaplaHedefi !== null) {
      const yonlendirme = NextResponse.redirect(new URL(hesaplaHedefi, request.nextUrl.origin), 308)
      for (const c of yenileme.yazilacaklar) yonlendirme.cookies.set(c.name, c.value, c.options)
      yonlendirme.headers.set('Cache-Control', yenileme.yazilacaklar.length > 0 ? 'private, no-store' : 'max-age=0, must-revalidate')
      return yonlendirme
    }
  }
  if (yenileme.yazilacaklar.length === 0 && dusurulecek.length === 0) return dilYaniti(request, varyantGecisi(request, request.headers.has(GECICI_YENILEME_BASLIGI))) // sahte işaret başlığı varsa istek yeniden yazılır, başlık silinir

  // Yenileme yapılamadı (oran sınırı, zaman aşımı, geçici hata) ve SDK payı içindeki oturum: çerez YALNIZ aşağı akışa giden
  // istekten düşer, yanıta `Set-Cookie` yazılmaz (tarayıcı çerezi tutar, sonraki istek yeniden dener). Aksi halde SDK yenilemeyi
  // Server Component'te sınırsız dener ve yeni belirteci yazamaz (plan E1).
  if (yenileme.yazilacaklar.length === 0) {
    for (const ad of dusurulecek) request.cookies.delete(ad)
    return dilYaniti(request, varyantGecisi(request, true, dusurulecek.length > 0))
  }

  // Yenilenen çerezler AYNI isteğe de yazılır: aşağıdaki Server Component yeni belirteci okusun, eskisini yeniden yenilemeye
  // kalkmasın. Yanıta da yazılır (tarayıcı alsın); 307/308/404/410 dönüşleri de taşır (yenileme dönüşten bağımsızdır).
  for (const c of yenileme.yazilacaklar) {
    if (c.value === '') request.cookies.delete(c.name)
    else request.cookies.set(c.name, c.value)
  }
  const yanit = dilYaniti(request, varyantGecisi(request, true))
  for (const c of yenileme.yazilacaklar) yanit.cookies.set(c.name, c.value, c.options)
  // `Set-Cookie` taşıyan yanıt ortak önbelleğe girmez (başka kullanıcıya oturum çerezi sızmasın).
  yanit.headers.set('Cache-Control', 'private, no-store')
  return yanit
}
