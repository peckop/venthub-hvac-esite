import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

import { CEREZ_SECENEKLERI } from '@/lib/supabase/cerez-secenekleri'
import { supabaseCikisIstemcisi } from '@/lib/supabase/cikis-istemcisi'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { cikisYap } from '@/lib/yetki/cikis'
import { ayniKaynakMi } from '@/lib/yetki/istek-kapisi'
import { oranSiniri } from '@/lib/yetki/oran-siniri'
import { cerezdekiOturum, oturumCerezAdlari, oturumCerezAnahtari } from '@/lib/yetki/oturum-cerezi'

/**
 * `POST /auth/signout` (dilsiz kök route handler; ALT-371 aşama 2, plan §4). `proxy.ts` matcher'ı bu adresi dışlar
 * (`lib/dil-oneki.ts` `MUAF_TAM_YOLLAR`), dil öneki eklenmez. Karar `lib/yetki/cikis.ts`'te; burada yalnız ağ/çerez bağı.
 * Yanıt hiçbir zaman önbelleğe alınmaz. Gövdesiz POST: `?kapsam=global` (tüm cihazlar), `?dil=en|tr` (dönüş sayfası).
 *
 * Sunucu iptali ÇEREZSİZ istemciyle yapılır (`supabaseCikisIstemcisi`): SDK'nın oturum yükleme/silme zinciri sonucu etkilemez,
 * çerez silmenin tek sahibi bu route'tur.
 */
/** Uç sınırı (IP başına 10 dk'da 20): aşılırsa YALNIZ sunucu iptali (ağ çağrısı) atlanır; yerel çerez silme sürer. */
export const CIKIS_SINIRI = { uc: 'cikis', pencereMs: 600_000, azami: 20 } as const

export const dynamic = 'force-dynamic'

const BASLIKLAR = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } as const

/**
 * Göreli `Location` (plan §2-6: kök `request.url`'den değil): üretimde `request.url` iç dinleme adresidir (`HOSTNAME=0.0.0.0`),
 * mutlak yönlendirme kullanıcıyı ölü adrese götürürdü. Tarayıcı göreli `Location`'ı kendi adresine göre çözer.
 */
function goreliYonlendirme(yol: string): NextResponse {
  const yanit = new NextResponse(null, { status: 303, headers: { Location: yol } })
  for (const [ad, deger] of Object.entries(BASLIKLAR)) yanit.headers.set(ad, deger)
  return yanit
}

export async function POST(istek: Request): Promise<Response> {
  const adres = new URL(istek.url)
  const cerezler = await cookies()
  const anahtar = oturumCerezAnahtari(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const adlar = anahtar === null ? [] : oturumCerezAdlari(cerezler.getAll(), anahtar)

  // Origin kapısından geçemeyen istek sınırı tüketmesin diye sınır yalnız aynı kaynaktan gelen istekte sayılır.
  const sinirIci = !ayniKaynakMi({ basliklar: istek.headers, istekAdresi: istek.url }) || oranSiniri(CIKIS_SINIRI, istek.headers).izin
  const sonuc = await cikisYap({
    basliklar: istek.headers,
    istekAdresi: istek.url,
    kapsam: adres.searchParams.get('kapsam'),
    dil: adres.searchParams.get('dil'),
    oturumCerezAdlari: adlar,
    erisimBelirteci: anahtar === null || !sinirIci ? null : (cerezdekiOturum(cerezler.getAll(), anahtar)?.erisimBelirteci ?? null),
    istemci: supabaseCikisIstemcisi(),
  })

  if (sonuc.tur === 'reddedildi') return new Response(null, { status: 403, headers: BASLIKLAR })

  if (sonuc.tur === 'iptal-edilemedi') {
    gunluk('uyari', 'cikis-sunucu-iptali-yok', { kapsam: 'global' })
    // Çerezler kalır; sabit hata kodu (kullanıcıdan alınan değer yok). Süresi dolmuş oturumu sonraki sayfa isteğinde proxy yeniler, yeniden denenebilir.
    return goreliYonlendirme(`/${sonuc.dil}?cikis=hata`)
  }

  if (sonuc.tur === 'yeniden-giris-gerekli') {
    gunluk('uyari', 'cikis-global-oturum-yok')
    const y = goreliYonlendirme(`/${sonuc.dil}?cikis=giris`)
    for (const ad of sonuc.silinecek) y.cookies.set(ad, '', { ...CEREZ_SECENEKLERI, path: '/', sameSite: 'lax', maxAge: 0 })
    return y
  }

  // Erişim belirteci süresi dolmuşsa (bu uç proxy yenilemesinden muaf) sunucu iptali yapılamaz: yenileme belirteci sunucuda geçerli
  // kalır. Bilinen sınır, günlüğe yazılır (kişisel veri yok).
  if (!sonuc.sunucuIptali) gunluk('uyari', 'cikis-sunucu-iptali-yok', { kapsam: sonuc.kapsam })

  // 303: tarayıcı çıkış POST'unu yeniden göndermez. Yönlendirme dilin ana sayfasına; adres sabit, kullanıcıdan alınmaz.
  const yanit = goreliYonlendirme(`/${sonuc.dil}`)
  for (const ad of sonuc.silinecek) {
    yanit.cookies.set(ad, '', { ...CEREZ_SECENEKLERI, path: '/', sameSite: 'lax', maxAge: 0 })
  }
  return yanit
}
