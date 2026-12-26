import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { dilOnekiKarari } from '@/lib/dil-oneki'
import { ESKI_ADRES_HARITASI, GONE_ADRESLERI, GONE_GOVDESI } from '@/lib/yonlendirme'

/** A11: yönlendirme ve 410 yanıtları tarayıcı/ara önbellekte kalıcı durmaz (bayat harita ya da GONE satırı düzeltilebilsin). */
const ONBELLEK_BASLIGI = 'max-age=0, must-revalidate'

/**
 * Dil öneki, eski adres 308'i ve kalkmış adres 410'u yanıtı (eski `proxy.ts` gövdesi; ALT-371 aşama 1'de oturum yenileme
 * eklenince `proxy.ts` asenkron oldu, bu saf-eşzamanlı kısım buraya taşındı). Kararın kendisi saf işlevde
 * (`lib/dil-oneki`); burada yalnız yanıt kurulur. Veritabanı sorgusu YOK (kural 12). Kurallar: adres-semasi-standard
 * A9 (tek sıçrama), A10 (dil tespiti), A11 (308 önbelleği).
 *
 * `gec`: kararın "dokunma" olduğu durumda dönen yanıtı üretir; oturum çerezi yenilendiyse proxy, yenilenen isteği
 * ilerleten `NextResponse.next({ request })` verir (varsayılan düz `NextResponse.next()`).
 */
export function dilYaniti(request: NextRequest, gec: (bilinmeyen?: boolean) => NextResponse = () => NextResponse.next()): NextResponse {
  const karar = dilOnekiKarari({
    yol: request.nextUrl.pathname,
    cerez: request.cookies.get('NEXT_LOCALE')?.value,
    acceptLanguage: request.headers.get('accept-language'),
    harita: ESKI_ADRES_HARITASI,
    gone: GONE_ADRESLERI,
    sorgu: request.nextUrl.search,
  })
  if (karar.tur === 'gec') return gec()
  // Tabloda olmayan katalog adresi (ALT-375): proxy düz metin dönmez; istek işaretlenip geçirilir, `next.config` kuralı tasarımlı 404 sayfasına (önbelleğe girmeyen yakalayıcı) yazar.
  if (karar.tur === 'tabloda-yok') return gec(true)
  if (karar.tur === 'ic-kapali') {
    return new NextResponse('404', { status: karar.durum, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' } })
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
  // Eski adres: hedef sorgusuzdur (A7); tek istisna `?sku=` kuralı (ALT-265): `sku` düşer, ötekiler (utm) taşınır.
  hedef.search = karar.tur === 'eski-adres' ? (karar.sorgu ?? '') : request.nextUrl.search

  const yanit = NextResponse.redirect(hedef, karar.durum)
  // A11: tarayıcı yönlendirmeyi kalıcı önbelleğe almasın; bayat harita düzeltilince ziyaretçi eski hedefe kilitli kalmaz.
  // 307 için de aynı başlık: hedef çereze ve Accept-Language'e bağlı, ortak önbellek yalnız aynı değerlerle yeniden kullanır.
  yanit.headers.set('Cache-Control', ONBELLEK_BASLIGI)
  if (karar.tur === 'dil-oneki') yanit.headers.set('Vary', 'Accept-Language, Cookie')
  return yanit
}
