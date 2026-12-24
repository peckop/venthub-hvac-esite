import { rotaAdresi } from '@/lib/rota'
import { gunluk } from '@/lib/tazeleme/gunluk'

import { CALLBACK_HATA_BAGLANTI, CALLBACK_HATA_PARAMETRESI } from './auth-sozlesmesi'
import { guvenliHedef } from './istek-kapisi'
import { isaretAnahtari, KURTARMA_OMRU_SN, kurtarmaIsaretiUret } from './kurtarma-isareti'

/**
 * `/auth/callback` kararı (ALT-371 aşama 2b; plan §4 "/auth/callback"). Route handler (`app/auth/callback/route.ts`) bu işlevi
 * çağırır; ağ ve çerez dünyası DI ile gelir (kural 2), karar burada test edilir.
 *
 * - Yalnız PKCE `?code=` değişimi (`exchangeCodeForSession`). Hash (implicit) akışı YOK.
 * - Kurtarma kararı adres parametresinden DEĞİL, değişimin sonucundaki `redirectType === 'recovery'` değerindendir
 *   (SDK bunu isteği başlatan tarayıcıdaki PKCE doğrulayıcısından okur; adrese `type=recovery` eklemek hiçbir şey kazandırmaz).
 * - Kurtarmada hedef SABİTTİR (şifre-yenile sayfası); `next` yok sayılır. Diğer girişlerde `next` yalnız `guvenliHedef` ile doğrulanır.
 * - Hata (kod yok, sağlayıcı `error`, geçersiz/kullanılmış kod, ağ) tek değere iner: girişe `?hata=bag`. Hata nesnesi, kod ve belirteç
 *   günlüğe YAZILMAZ ve adrese taşınmaz.
 * - Kurtarma işareti anahtarı yoksa ya da kısaysa işaret ÜRETİLMEZ (şifre-yenile kapalı kalır); oturum yine kurulmuştur.
 */

export interface CallbackIstemcisi {
  readonly auth: {
    exchangeCodeForSession(kod: string): Promise<{
      data: { user: { id: string } | null; session: unknown; redirectType?: string | null } | null
      error: unknown
    }>
  }
}

export interface CallbackGirdisi {
  /** İstek adresinin sorgusu (`code`, `next`, `dil`, `error`). Kullanıcıdan gelir, doğrulanmamıştır. */
  readonly sorgu: URLSearchParams
  /** `null`: istemci kurulamadı (ortam eksik) ya da uç sınırı aşıldı; GoTrue'ya gidilmez, sonuç geçersiz bağlantıyla aynıdır. */
  readonly istemci: CallbackIstemcisi | null
  /** Ortamdaki ham `AUTH_ISARET_ANAHTARI` değeri (yalnız `isaretAnahtari`'na verilir, başka yere gitmez). */
  readonly isaretAnahtariHam: string | undefined
  readonly simdiMs: number
}

export interface CallbackSonucu {
  /** Göreli yönlendirme adresi (aynı site). */
  readonly hedef: string
  /** Kurtarma işareti çerezi: yalnız kurtarma değişimi başarılı ve anahtar geçerliyse. */
  readonly isaret?: { readonly deger: string; readonly omurSn: number }
  readonly tur: 'hata' | 'kurtarma' | 'giris'
}

/** `code` üst uzunluğu: bundan uzunu GoTrue'ya hiç gitmez. */
const KOD_UST_SINIRI = 2048

/**
 * Gerçek bir kod değişimi (Auth `/token` çağrısı) denenebilir mi: `code` var ve sınır içinde, `error`/`error_code` yok VE istekte PKCE
 * doğrulayıcı çerezi var. Route paylaşımlı Auth kotasını YALNIZ bu doğruysa tüketir; boş/bozuk istek kotayı yakamaz.
 */
export function kodDegisimiDenenebilir(sorgu: URLSearchParams, cerezAdlari: readonly string[], oturumAnahtari: string | null): boolean {
  const kod = sorgu.get('code')
  if (sorgu.has('error') || sorgu.has('error_code') || kod === null || kod === '' || kod.length > KOD_UST_SINIRI) return false
  if (oturumAnahtari === null) return false
  // Tam ad: projenin oturum çerez anahtarı + (`-flow-<kimlik>`) + `-code-verifier`. Çerez SAHTELENEBİLİR (kalan sınır: yalnız IP başına
  // 20 ve callback'e özel site tavanı 60 kod değişimi; oturum yenileme kovası etkilenmez).
  // Sunucuda SDK akış kimliği almaz, yalnız bu sabit adı okur: tam eşitlik (yalnız `-flow-*` ya da dizin çerezi taşıyan istek kota yakmaz).
  return cerezAdlari.includes(`${oturumAnahtari}-code-verifier`)
}

export function callbackDili(sorgu: URLSearchParams): 'tr' | 'en' {
  return sorgu.get('dil') === 'en' ? 'en' : 'tr'
}

function hataHedefi(dil: 'tr' | 'en'): CallbackSonucu {
  const giris = rotaAdresi('sabit', 'giris', dil) ?? `/${dil}/auth/login`
  return { tur: 'hata', hedef: `${giris}?${CALLBACK_HATA_PARAMETRESI}=${CALLBACK_HATA_BAGLANTI}` }
}

export async function callbackIsle(girdi: CallbackGirdisi): Promise<CallbackSonucu> {
  const dil = callbackDili(girdi.sorgu)
  const kod = girdi.sorgu.get('code')
  if (girdi.sorgu.has('error') || girdi.sorgu.has('error_code') || kod === null || kod === '' || kod.length > KOD_UST_SINIRI) return hataHedefi(dil)
  if (girdi.istemci === null) return hataHedefi(dil)

  let sonuc: Awaited<ReturnType<CallbackIstemcisi['auth']['exchangeCodeForSession']>>
  try {
    sonuc = await girdi.istemci.auth.exchangeCodeForSession(kod)
  } catch {
    return hataHedefi(dil)
  }
  const kullanici = sonuc.data?.user ?? null
  if (sonuc.error || kullanici === null || !sonuc.data?.session) return hataHedefi(dil)

  if (sonuc.data.redirectType === 'recovery') {
    const hedef = rotaAdresi('sabit', 'sifre-yenile', dil) ?? `/${dil}/auth/reset-password`
    const deger = kurtarmaIsaretiUret({ kullaniciKimligi: kullanici.id, anahtar: isaretAnahtari(girdi.isaretAnahtariHam), simdiMs: girdi.simdiMs })
    if (deger === null) {
      // Anahtar yok ya da kısa (fail-closed): oturum kurulur ama şifre yenileme hep "süresi dolmuş" der; sebebi günlükte görünür olsun (sır yok).
      gunluk('uyari', 'auth-callback-isaret-uretilemedi')
      return { tur: 'kurtarma', hedef }
    }
    return { tur: 'kurtarma', hedef, isaret: { deger, omurSn: KURTARMA_OMRU_SN } }
  }
  return { tur: 'giris', hedef: guvenliHedef(girdi.sorgu.get('next'), dil) }
}
