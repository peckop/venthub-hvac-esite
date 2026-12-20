import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { dilOnekiKarari } from '@/lib/dil-oneki'
import { ESKI_ADRES_HARITASI, GONE_ADRESLERI, GONE_GOVDESI } from '@/lib/yonlendirme'

/** A11: yönlendirme ve 410 yanıtları tarayıcı/ara önbellekte kalıcı durmaz (bayat harita ya da GONE satırı düzeltilebilsin). */
const ONBELLEK_BASLIGI = 'max-age=0, must-revalidate'

/** Hiçbir sayfa şablonuyla eşleşmeyen yol (`[bolum]/[slug]` iki parça karşılar, bu üç). */
const IC_KAPALI_YOLU = '/tr/_kapali/_kapali/_kapali'

/**
 * Yeni sitenin proxy'si (Next 16 adı; Node çalışma zamanı). Dil öneki, eski adres 308'i ve kalkmış adres 410'u; veritabanı
 * sorgusu YOK (kural 12). Kararın kendisi saf işlevde (`lib/dil-oneki`); burada yalnız yanıt kurulur. Kurallar:
 * adres-semasi-standard A9 (tek sıçrama), A10 (dil tespiti), A11 (308 önbelleği).
 *
 * İskelette de dosya şart (ölçüldü 11 Aralık): bu dosya yokken Turbopack, çalışma alanı kökündeki eski sitenin
 * `src/middleware.ts`'ini bu uygulamanın ara katmanı diye topladı ve derleme kırıldı.
 *
 * Matcher dışı: `/api/*` (sağlık ucu dahil), `/_next/*`, favicon, robots, site haritası ve statik dosya uzantıları.
 * Matcher sabit bir dizge olmak zorundadır (Next derleme anında okur); `lib/dil-oneki.test.ts` örnek yollarla ölçer.
 * Sonradan eklenecek dilden bağımsız kök rotalar (`/auth/*`, Sentry tüneli `/monitoring`) buraya ayrıca yazılır: aksi
 * `/tr/auth/callback`'e 307 verir ve oturum dönüşü kırılır (eski sitede `/monitoring` için ALT-46'da ölçüldü).
 */
export const config = {
  matcher: [
    '/((?!api(?:/|$)|_next(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap(?:/|\\.xml$)|yandex_[0-9a-f]{16}\\.html$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|txt|xml|webmanifest|woff|woff2|ttf|otf|glb|gltf|hdr|exr|mp4|webm|pdf|js|css|map)$).*)',
  ],
}

export function proxy(request: NextRequest) {
  const karar = dilOnekiKarari({
    yol: request.nextUrl.pathname,
    cerez: request.cookies.get('NEXT_LOCALE')?.value,
    acceptLanguage: request.headers.get('accept-language'),
    harita: ESKI_ADRES_HARITASI,
    gone: GONE_ADRESLERI,
  })
  if (karar.tur === 'gec') return NextResponse.next()
  if (karar.tur === 'ic-yazim' || karar.tur === 'ic-kapali') {
    // `nextUrl.clone()` ŞART: `origin`'den kurulan adres `next start`'ta dış adres sayılıp yeniden proxy'ye girer ve iç yol
    // kuralına takılır (CI'da ölçüldü: /en/account 404). Sorgu klonla birlikte gelir; sondaki `/` bu aşamada yoktur.
    const icAdres = request.nextUrl.clone()
    // Kapalı iç yol hiçbir rotayla eşleşmeyen üç parçaya yazılır: sitenin 404 sayfası, 404 durumuyla.
    icAdres.pathname = karar.tur === 'ic-yazim' ? karar.icYol : IC_KAPALI_YOLU
    return NextResponse.rewrite(icAdres)
  }
  if (karar.tur === 'gone') {
    // Hedefsiz, kalıcı kalkış: 410 (404'ten güçlü sinyal). `noindex` arama motoruna ikinci savunma; önbellek başlığı 308 ile aynı.
    return new NextResponse(GONE_GOVDESI, {
      status: karar.durum,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': ONBELLEK_BASLIGI,
        'X-Robots-Tag': 'noindex',
      },
    })
  }

  // Hedef, isteğin kendi kökeninden kurulur: harita ya da yol ne olursa Location başka bir siteye çıkamaz.
  // `nextUrl.clone()` KULLANILMAZ: NextURL yolu atarken özgün yolun sondaki `/`'ını geri ekler (`/contact/` →
  // `/tr/contact/`), A9'un normalizasyonunu bozar ve Next'in kendi eğik çizgi yönlendirmesine ikinci sıçrama bırakır
  // (testte yakalandı). Sorgu dizesi: dil önekinde aynen taşınır (`/contact?dept=satis`), eski adres hedefinde yoktur (A7).
  const hedef = new URL(request.nextUrl.origin)
  hedef.pathname = karar.hedefYol
  if (karar.tur !== 'eski-adres') hedef.search = request.nextUrl.search

  const yanit = NextResponse.redirect(hedef, karar.durum)
  // A11: tarayıcı yönlendirmeyi kalıcı önbelleğe almasın; bayat harita düzeltilince ziyaretçi eski hedefe kilitli kalmaz.
  // 307 için de aynı başlık: hedef çereze ve Accept-Language'e bağlı, ortak önbellek yalnız aynı değerlerle yeniden kullanır.
  yanit.headers.set('Cache-Control', ONBELLEK_BASLIGI)
  if (karar.tur === 'dil-oneki') yanit.headers.set('Vary', 'Accept-Language, Cookie')
  return yanit
}
