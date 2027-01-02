import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

import { CEREZ_SECENEKLERI } from '@/lib/supabase/cerez-secenekleri'
import { rotaAdresi } from '@/lib/rota'
import { cikisIcinYenile, supabaseCikisIstemcisi } from '@/lib/supabase/cikis-istemcisi'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { cikisYap } from '@/lib/yetki/cikis'
import { HESAP_CEREZ_ADI, HESAP_CEREZ_SECENEKLERI } from '@/lib/yetki/hesap-cerezi'
import { ayniKaynakMi } from '@/lib/yetki/istek-kapisi'
import { oranSiniri } from '@/lib/yetki/oran-siniri'
import { yenilemeSinirla } from '@/lib/yetki/oturum-yenile'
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

/** `?cikis=` iletisini çizen sayfa (`/tr/hesap`, `/en/account`); adres rota tablosundan, bulunamazsa dilin ana sayfası. */
function hesapAdresi(dil: 'tr' | 'en'): string {
  return rotaAdresi('sabit', 'hesap', dil) ?? `/${dil}`
}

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

/** Hesap seçimi ipucu çerezi (`vh-hesap`, ALT-471) çıkışta silinir; yazıldığı özelliklerle (HttpOnly, Secure, Lax, yol `/`). */
function hesapIpucunuSil(yanit: NextResponse): void {
  yanit.cookies.set(HESAP_CEREZ_ADI, '', { ...HESAP_CEREZ_SECENEKLERI, maxAge: 0 })
}

export async function POST(istek: Request): Promise<Response> {
  const adres = new URL(istek.url)
  const cerezler = await cookies()
  const anahtar = oturumCerezAnahtari(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const adlar = anahtar === null ? [] : oturumCerezAdlari(cerezler.getAll(), anahtar)

  // Origin kapısından geçemeyen istek sınırı tüketmesin diye sınır yalnız aynı kaynaktan gelen istekte sayılır.
  const sinirIci = !ayniKaynakMi({ basliklar: istek.headers, istekAdresi: istek.url }) || oranSiniri(CIKIS_SINIRI, istek.headers).izin
  const oturum = anahtar === null ? null : cerezdekiOturum(cerezler.getAll(), anahtar)
  const sonuc = await cikisYap({
    basliklar: istek.headers,
    istekAdresi: istek.url,
    kapsam: adres.searchParams.get('kapsam'),
    dil: adres.searchParams.get('dil'),
    oturumCerezAdlari: adlar,
    erisimBelirteci: oturum?.erisimBelirteci ?? null,
    yenilemeBelirteci: oturum?.yenilemeBelirteci ?? null,
    // Süresi dolmuş erişim belirteci için TEK yenileme: proxy yenilemesiyle AYNI kotadan (IP + site geneli) tüketir; kota doluysa yenilenmez.
    yenile: async (yenilemeBelirteci) => (yenilemeSinirla(istek.headers).izin ? cikisIcinYenile(yenilemeBelirteci) : null),
    iptalAtla: !sinirIci,
    istemci: supabaseCikisIstemcisi(),
  })

  if (sonuc.tur === 'reddedildi') return new Response(null, { status: 403, headers: BASLIKLAR })

  // Sınır aşıldı: sunucu iptali denenmedi. Sessiz değil: günlüğe yazılır (kişisel veri yok).
  if (sonuc.tur !== 'yeniden-giris-gerekli' && sonuc.atlama === 'sinir') gunluk('uyari', 'cikis-sinir-asildi', { kapsam: sonuc.tur === 'cikildi' ? sonuc.kapsam : 'global' })

  if (sonuc.tur === 'iptal-edilemedi') {
    gunluk('uyari', 'cikis-sunucu-iptali-yok', { kapsam: 'global' })
    // Çerezler kalır; sabit hata kodu (kullanıcıdan alınan değer yok). Süresi dolmuş oturumu sonraki sayfa isteğinde proxy yeniler, yeniden denenebilir.
    // Dönüş /hesap'a: `?cikis=` iletisini yalnız o sayfa çizer (ana sayfa çizmiyordu).
    return goreliYonlendirme(`${hesapAdresi(sonuc.dil)}?cikis=hata`)
  }

  if (sonuc.tur === 'yeniden-giris-gerekli') {
    gunluk('uyari', 'cikis-global-oturum-yok')
    const y = goreliYonlendirme(`${hesapAdresi(sonuc.dil)}?cikis=giris`)
    for (const ad of sonuc.silinecek) y.cookies.set(ad, '', { ...CEREZ_SECENEKLERI, path: '/', sameSite: 'lax', maxAge: 0 })
    hesapIpucunuSil(y)
    return y
  }

  // Erişim belirteci süresi dolmuşsa (bu uç proxy yenilemesinden muaf) sunucu iptali yapılamaz: yenileme belirteci sunucuda geçerli
  // kalır. Bilinen sınır, günlüğe yazılır (kişisel veri yok).
  if (!sonuc.sunucuIptali) gunluk('uyari', 'cikis-sunucu-iptali-yok', { kapsam: sonuc.kapsam })

  // 303: tarayıcı çıkış POST'unu yeniden göndermez. Yönlendirme dilin ana sayfasına; adres sabit, kullanıcıdan alınmaz.
  // `?donus=giris` (hesap seçimi "E-postayı değiştir", ALT-471) dönüşü giriş sayfasına çevirir; yalnız bu SABİT değer tanınır, adres kullanıcıdan alınmaz.
  const donus = adres.searchParams.get('donus') === 'giris' ? (rotaAdresi('sabit', 'giris', sonuc.dil) ?? `/${sonuc.dil}/auth/login`) : `/${sonuc.dil}`
  const yanit = goreliYonlendirme(donus)
  for (const ad of sonuc.silinecek) {
    yanit.cookies.set(ad, '', { ...CEREZ_SECENEKLERI, path: '/', sameSite: 'lax', maxAge: 0 })
  }
  hesapIpucunuSil(yanit)
  return yanit
}
