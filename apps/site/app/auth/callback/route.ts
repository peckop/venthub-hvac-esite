import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

import { CEREZ_SECENEKLERI } from '@/lib/supabase/cerez-secenekleri'
import { supabaseAuthIstemcisi } from '@/lib/supabase/auth-istemcisi'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { callbackIsle, kodDegisimiDenenebilir } from '@/lib/yetki/callback'
import { KURTARMA_CEREZ_ADI } from '@/lib/yetki/kurtarma-isareti'
import { oranSiniri } from '@/lib/yetki/oran-siniri'
import { oturumCerezAnahtari } from '@/lib/yetki/oturum-cerezi'

/**
 * `GET /auth/callback` (dilsiz kök route handler; ALT-371 aşama 2b, plan §4). `proxy.ts` matcher'ı bu adresi dışlar
 * (`lib/dil-oneki.ts` `MUAF_TAM_YOLLAR`), dil öneki eklenmez. Karar `lib/yetki/callback.ts`'te; burada yalnız ağ/çerez bağı.
 * Yanıt hiçbir zaman önbelleğe alınmaz ve `Referer` taşımaz (adreste tek kullanımlık `code` var). Oturum çerezlerini SDK yazar:
 * yazımlar tamponlanır ve yanıta bu route ekler (başarısız değişimde hiçbir oturum çerezi yazılmaz).
 *
 * Uç sınırı: kod değişimi denenebilir olan istekler için IP başına 10 dk'da 20 deneme VE site geneli 10 dk'da 60 deneme (Auth `/token`
 * saatlik kotasını kod değişimlerinin tek başına bitirmesini önler; oturum yenilemenin kovasından AYRIDIR). Aşılırsa GoTrue'ya
 * GİDİLMEZ ve giriş sayfasına `?hata=bag` ile dönülür (geçersiz bağlantıyla aynı sonuç).
 */
export const CALLBACK_SINIRI = { uc: 'auth-callback', pencereMs: 600_000, azami: 20 } as const
export const CALLBACK_GENEL_SINIRI = { uc: 'auth-callback-genel', pencereMs: 600_000, azami: 60 } as const
const GENEL_ANAHTAR_BASLIKLARI = new Headers({ 'x-real-ip': '192.0.2.2' })

let sonTavanUyarisiMs = Number.NEGATIVE_INFINITY

export const dynamic = 'force-dynamic'

const BASLIKLAR = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } as const

/** Göreli `Location` (üretimde `request.url` iç dinleme adresidir; mutlak yönlendirme ölü adrese götürürdü). */
function goreliYonlendirme(yol: string): NextResponse {
  const yanit = new NextResponse(null, { status: 303, headers: { Location: yol } })
  for (const [ad, deger] of Object.entries(BASLIKLAR)) yanit.headers.set(ad, deger)
  return yanit
}

export async function GET(istek: Request): Promise<Response> {
  const adres = new URL(istek.url)
  const cerezler = await cookies()
  const yazimlar: { name: string; value: string; options: Record<string, unknown> }[] = []

  let istemci: ReturnType<typeof supabaseAuthIstemcisi> | null = null
  // Kota YALNIZ gerçek bir kod değişimi denenecekse tüketilir (kod + PKCE doğrulayıcı çerezi var); boş/bozuk istek kotayı yakamaz.
  // Site geneli tavan YALNIZ kod değişimlerinindir (yenileme kovasından ayrı): callback trafiği oturum yenilemeyi kilitleyemez.
  let denenebilir = kodDegisimiDenenebilir(adres.searchParams, cerezler.getAll().map((c) => c.name), oturumCerezAnahtari(process.env.NEXT_PUBLIC_SUPABASE_URL))
  if (denenebilir && !oranSiniri(CALLBACK_SINIRI, istek.headers).izin) denenebilir = false
  if (denenebilir && !oranSiniri(CALLBACK_GENEL_SINIRI, GENEL_ANAHTAR_BASLIKLARI).izin) {
    // Site geneli tavan doldu: sahte çerezle doldurulmuş olabilir ya da gerçek bir yük (kabul edilen kalan risk, kart ALT-371 ek sertleştirme).
    // Günlük görünür olsun diye uyarı yazılır; adres, kod ve IP yazılmaz.
    // Pencere başına tek satır: reddedilen her istek günlüğü şişirmesin.
    const simdi = Date.now()
    if (simdi - sonTavanUyarisiMs >= CALLBACK_GENEL_SINIRI.pencereMs) {
      sonTavanUyarisiMs = simdi
      gunluk('uyari', 'auth-callback-genel-tavan-doldu')
    }
    denenebilir = false
  }
  if (denenebilir) {
    try {
      istemci = supabaseAuthIstemcisi({
        getAll: () => cerezler.getAll().map((c) => ({ name: c.name, value: c.value })),
        setAll: (liste) => {
          yazimlar.push(...liste)
        },
      })
    } catch {
      istemci = null // ortam eksik: ayrıntı kullanıcıya gitmez, sonuç geçersiz bağlantıyla aynıdır
    }
  }
  const sonuc = await callbackIsle({ sorgu: adres.searchParams, istemci, isaretAnahtariHam: process.env.AUTH_ISARET_ANAHTARI, simdiMs: Date.now() })

  const yanit = goreliYonlendirme(sonuc.hedef)
  // SDK yazımları (oturum, doğrulayıcı silme) yanıta eklenir; başarısız değişimde yeni oturum yazımı yoktur.
  for (const { name, value, options } of yazimlar) yanit.cookies.set(name, value, options)
  if (sonuc.isaret) {
    yanit.cookies.set(KURTARMA_CEREZ_ADI, sonuc.isaret.deger, {
      ...CEREZ_SECENEKLERI,
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: sonuc.isaret.omurSn,
    })
  }
  return yanit
}
