import { ayniKaynakMi } from './istek-kapisi'

/**
 * Çıkış kararı (ALT-371 aşama 2; plan §4 "Çıkış"). Route handler (`app/auth/signout/route.ts`) bu işlevi çağırır; ağ ve
 * çerez dünyası DI ile gelir (kural 2), karar burada test edilir.
 *
 * - Yalnız aynı kaynaktan POST (`istek-kapisi.ts`); aksi hâlde RED, hiçbir şeye dokunulmaz.
 * - Olağan çıkış `scope: 'local'`; yalnız açıkça `kapsam=global` istenirse tüm cihazlardan.
 * - Sunucuda iptal DENENİR (zaman aşımlı). `local`de başarısızlık çıkışı ENGELLEMEZ (çerezler silinir); `global`de iptal olmadıysa çerezler KALIR ve ayrı sonuç döner (yanlış güvence verilmez). Sunucu istemcisi
 *   yenilemeyi ağa çıkarmaz; erişim belirteci reddedilirse (401) yenileme belirteciyle TEK yenileme ve TEK yeniden deneme yapılır (`yenile`).
 *   Yenileme de olmazsa sunucu iptali yapılamaz (kalan sınır: yenileme belirteci sunucuda geçerli kalır; çerez httpOnly olmadığından önceden
 *   kopyalanmış belirteç çıkıştan sonra oturum üretebilir). Sonuç `sunucuIptali` ile bildirilir ve route günlüğe yazar.
 * - Uç sınırı aşılırsa (`iptalAtla`) sunucu iptali hiç denenmez ama SESSİZ değildir: sonuç `atlama: 'sinir'` taşır, route günlüğe yazar;
 *   `global`de çerezler kalır (iptal-edilemedi).
 */

export type CikisKapsami = 'local' | 'global'

export interface CikisIstemcisi {
  readonly auth: {
    /**
     * `auth.admin.signOut(jwt, scope)`: belirtecin kendi oturumunu iptal eder, hatayı YUTMAZ (401/403/404 dahil döner) ve SDK'nın
     * oturum depolamasına (çerez yazımı) DOKUNMAZ. `auth.signOut` kullanılmaz: o hataları yutar ve oturumu depodan siler.
     */
    admin: { signOut(erisimBelirteci: string, kapsam: CikisKapsami): Promise<{ error: unknown }> }
  }
}

export interface CikisGirdisi {
  readonly basliklar: Headers
  readonly istekAdresi: string
  /** İstek adresindeki `kapsam` ve `dil` değerleri (ham). */
  readonly kapsam: string | null
  readonly dil: string | null
  /** İstekteki oturum çerezi adları (tam anahtar ve parçalar). */
  readonly oturumCerezAdlari: readonly string[]
  /** Çerezdeki erişim belirteci; oturum yok/bozuksa `null`. */
  readonly erisimBelirteci: string | null
  /** Çerezdeki yenileme belirteci: erişim belirteci reddedilirse TEK yenileme için (`yenile` ile birlikte). */
  readonly yenilemeBelirteci?: string | null
  /** Yenileme belirteciyle yeni erişim belirteci üretir (ağ DI ile gelir); başarısızsa `null`. */
  readonly yenile?: (yenilemeBelirteci: string) => Promise<string | null>
  /** Uç sınırı aşıldı: sunucu iptali hiç denenmez, sonuç `atlama: 'sinir'` taşır (sessiz atlama yok). */
  readonly iptalAtla?: boolean
  readonly istemci: CikisIstemcisi
  readonly zamanAsimiMs?: number
  readonly siteKoku?: string
}

export type CikisSonucu =
  | { readonly tur: 'reddedildi' }
  /** `global` istendi ama sunucu iptali yapılamadı: çerezler KALIR (kullanıcı yeniden dener), çıkış başarı gösterilmez. */
  | { readonly tur: 'iptal-edilemedi'; readonly dil: 'tr' | 'en'; readonly atlama?: 'sinir' }
  /** `global` istendi, bu oturum sunucuda zaten yok (`session_not_found`): ölü çerezler silinir ama DİĞER cihazlar çıkarılmadı; yeniden giriş gerekir. */
  | { readonly tur: 'yeniden-giris-gerekli'; readonly dil: 'tr' | 'en'; readonly silinecek: readonly string[] }
  | {
      readonly tur: 'cikildi'
      readonly kapsam: CikisKapsami
      readonly dil: 'tr' | 'en'
      /** Silinecek çerez adları. */
      readonly silinecek: readonly string[]
      /** Sunucu tarafı iptal başarılı mı? `false` ise yalnız bu tarayıcıdan çıkıldı. */
      readonly sunucuIptali: boolean
      /** Sunucu iptali denenmedi çünkü uç sınırı aşıldı (route günlüğe yazar). */
      readonly atlama?: 'sinir'
    }

export const CIKIS_ZAMAN_ASIMI_MS = 2_000

/** Bu oturum sunucuda zaten yok. `local` çıkış için istenen sonuçtur; `global` için DEĞİL (diğer cihazlar açık kalabilir). */
function oturumZatenYok(hata: unknown): boolean {
  if (typeof hata !== 'object' || hata === null) return false
  const kod: unknown = Object.getOwnPropertyDescriptor(hata, 'code')?.value
  // auth-js `session_not_found` yanıtını KODSUZ `AuthSessionMissingError`a çevirir (oturum-yenile.ts ile aynı, ölçüldü): ad ikinci işarettir.
  const ad: unknown = Object.getOwnPropertyDescriptor(hata, 'name')?.value
  return kod === 'session_not_found' || ad === 'AuthSessionMissingError'
}

/** Erişim belirteci reddedildi (süresi dolmuş ya da geçersiz): Auth `401`/`bad_jwt`/`jwt_expired`. Yenileme belirteciyle TEK yeniden deneme bu durumda yapılır. */
function belirtecReddedildi(hata: unknown): boolean {
  if (typeof hata !== 'object' || hata === null) return false
  const durum: unknown = Object.getOwnPropertyDescriptor(hata, 'status')?.value
  const kod: unknown = Object.getOwnPropertyDescriptor(hata, 'code')?.value
  return durum === 401 || kod === 'bad_jwt' || kod === 'jwt_expired'
}

type DenemeSonucu = 'tamam' | 'oturum-yok' | 'reddedildi' | 'hata'

/** Tek iptal denemesi, zaman aşımlı; hiçbir zaman fırlatmaz (sınıf döner). */
async function iptalDene(girdi: CikisGirdisi, belirtec: string, kapsam: CikisKapsami): Promise<DenemeSonucu> {
  let zamanlayici: ReturnType<typeof setTimeout> | undefined
  try {
    const is = girdi.istemci.auth.admin.signOut(belirtec, kapsam)
    const asim = new Promise<'asim'>((coz) => {
      zamanlayici = setTimeout(() => coz('asim'), girdi.zamanAsimiMs ?? CIKIS_ZAMAN_ASIMI_MS)
    })
    const sonuc = await Promise.race([is, asim])
    if (sonuc === 'asim') {
      is.catch(() => undefined)
      return 'hata'
    }
    if (!sonuc.error) return 'tamam'
    if (oturumZatenYok(sonuc.error)) return 'oturum-yok'
    return belirtecReddedildi(sonuc.error) ? 'reddedildi' : 'hata'
  } catch {
    return 'hata'
  } finally {
    clearTimeout(zamanlayici)
  }
}

export async function cikisYap(girdi: CikisGirdisi): Promise<CikisSonucu> {
  if (!ayniKaynakMi({ basliklar: girdi.basliklar, istekAdresi: girdi.istekAdresi, ...(girdi.siteKoku === undefined ? null : { siteKoku: girdi.siteKoku }) })) {
    return { tur: 'reddedildi' }
  }
  const kapsam: CikisKapsami = girdi.kapsam === 'global' ? 'global' : 'local'
  const dil = girdi.dil === 'en' ? 'en' : 'tr'

  let sunucuIptali = false
  let oturumYok = false
  let yenilendi = false
  // Uç sınırı aşıldıysa ağ çağrısı hiç yapılmaz; bu SESSİZ değildir: sonuç `atlama: 'sinir'` taşır, route günlüğe yazar.
  const atlama: 'sinir' | undefined = girdi.iptalAtla === true ? 'sinir' : undefined
  if (girdi.erisimBelirteci !== null && atlama === undefined) {
    let deneme = await iptalDene(girdi, girdi.erisimBelirteci, kapsam)
    // Süresi dolmuş erişim belirteci (bu uç proxy yenilemesinden muaf): yenileme belirteciyle TEK yenileme, TEK yeniden deneme.
    // Yeni belirteç çerezlere YAZILMAZ (çıkış zaten onları siler). Yenileme belirteci DÖNDÜ (eskisi artık geçersiz): `global` iptal
    // yine de olmazsa çerezler tutmak kullanıcıyı ölü bir oturumla bırakırdı; bu durumda `yeniden-giris-gerekli` döner (aşağıda).
    if (deneme === 'reddedildi' && girdi.yenile !== undefined && girdi.yenilemeBelirteci != null) {
      let yeni: string | null = null
      let zamanlayici: ReturnType<typeof setTimeout> | undefined
      try {
        const is = girdi.yenile(girdi.yenilemeBelirteci)
        const asim = new Promise<null>((coz) => {
          zamanlayici = setTimeout(() => coz(null), girdi.zamanAsimiMs ?? CIKIS_ZAMAN_ASIMI_MS)
        })
        yeni = await Promise.race([is, asim])
        is.catch(() => undefined)
      } catch {
        yeni = null
      } finally {
        clearTimeout(zamanlayici)
      }
      if (yeni !== null) {
        yenilendi = true
        deneme = await iptalDene(girdi, yeni, kapsam)
      }
    }
    if (deneme === 'tamam') sunucuIptali = true
    else if (deneme === 'oturum-yok') {
      if (kapsam === 'local') sunucuIptali = true
      else oturumYok = true
    }
  }
  // global + oturum sunucuda yok: diğer cihazlar çıkarılamadı (belirteç artık yetkisiz); döngü olmasın diye ölü çerezler silinir, kullanıcı bilgilendirilir.
  if (kapsam === 'global' && (oturumYok || (yenilendi && !sunucuIptali))) return { tur: 'yeniden-giris-gerekli', dil, silinecek: [...girdi.oturumCerezAdlari] }
  // Tüm cihazlardan çıkış istenip sunucu iptali olmadıysa çerezi silip "çıkıldı" demek yanlış güvence verir (diğer cihazlar açık kalır).
  if (kapsam === 'global' && !sunucuIptali) return { tur: 'iptal-edilemedi', dil, ...(atlama === undefined ? null : { atlama }) }
  return { tur: 'cikildi', kapsam, dil, silinecek: [...girdi.oturumCerezAdlari], sunucuIptali, ...(atlama === undefined ? null : { atlama }) }
}
