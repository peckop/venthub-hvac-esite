import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

import { CEREZ_SECENEKLERI } from '@/lib/supabase/cerez-secenekleri'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { cikisYap } from '@/lib/yetki/cikis'
import { cerezdekiOturum, oturumCerezAdlari, oturumCerezAnahtari } from '@/lib/yetki/oturum-cerezi'

/**
 * `POST /auth/signout` (dilsiz kök route handler; ALT-371 aşama 2, plan §4). `proxy.ts` matcher'ı bu adresi dışlar
 * (`lib/dil-oneki.ts` `MUAF_TAM_YOLLAR`), dil öneki eklenmez. Karar `lib/yetki/cikis.ts`'te; burada yalnız ağ/çerez bağı.
 * Yanıt hiçbir zaman önbelleğe alınmaz. Gövdesiz POST: `?kapsam=global` (tüm cihazlar), `?dil=en|tr` (dönüş sayfası).
 */
export const dynamic = 'force-dynamic'

const BASLIKLAR = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } as const

export async function POST(istek: Request): Promise<Response> {
  const adres = new URL(istek.url)
  const cerezler = await cookies()
  const anahtar = oturumCerezAnahtari(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const adlar = anahtar === null ? [] : oturumCerezAdlari(cerezler.getAll(), anahtar)

  const sonuc = await cikisYap({
    basliklar: istek.headers,
    istekAdresi: istek.url,
    kapsam: adres.searchParams.get('kapsam'),
    dil: adres.searchParams.get('dil'),
    oturumCerezAdlari: adlar,
    erisimBelirteci: anahtar === null ? null : (cerezdekiOturum(cerezler.getAll(), anahtar)?.erisimBelirteci ?? null),
    istemci: await supabaseSunucuIstemcisi(),
  })

  if (sonuc.tur === 'reddedildi') return new Response(null, { status: 403, headers: BASLIKLAR })

  if (sonuc.tur === 'iptal-edilemedi') {
    // Çerezler kalır; sabit hata kodu (kullanıcıdan alınan değer yok). Süresi dolmuş oturumu sonraki sayfa isteğinde proxy yeniler, yeniden denenebilir.
    const hata = NextResponse.redirect(new URL(`/${sonuc.dil}?cikis=hata`, istek.url), 303)
    for (const [ad, deger] of Object.entries(BASLIKLAR)) hata.headers.set(ad, deger)
    return hata
  }

  // 303: tarayıcı çıkış POST'unu yeniden göndermez. Yönlendirme dilin ana sayfasına; adres sabit, kullanıcıdan alınmaz.
  const yanit = NextResponse.redirect(new URL(`/${sonuc.dil}`, istek.url), 303)
  for (const [ad, deger] of Object.entries(BASLIKLAR)) yanit.headers.set(ad, deger)
  for (const ad of sonuc.silinecek) {
    yanit.cookies.set(ad, '', { ...CEREZ_SECENEKLERI, path: '/', sameSite: 'lax', maxAge: 0 })
  }
  return yanit
}
