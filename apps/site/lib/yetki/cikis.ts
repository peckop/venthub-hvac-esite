import { ayniKaynakMi } from './istek-kapisi'

/**
 * Çıkış kararı (ALT-371 aşama 2; plan §4 "Çıkış"). Route handler (`app/auth/signout/route.ts`) bu işlevi çağırır; ağ ve
 * çerez dünyası DI ile gelir (kural 2), karar burada test edilir.
 *
 * - Yalnız aynı kaynaktan POST (`istek-kapisi.ts`); aksi hâlde RED, hiçbir şeye dokunulmaz.
 * - Olağan çıkış `scope: 'local'`; yalnız açıkça `kapsam=global` istenirse tüm cihazlardan.
 * - Sunucuda iptal DENENİR (zaman aşımlı). `local`de başarısızlık çıkışı ENGELLEMEZ (çerezler silinir); `global`de iptal olmadıysa çerezler KALIR ve ayrı sonuç döner (yanlış güvence verilmez). Sunucu istemcisi
 *   yenilemeyi ağa çıkarmadığı için süresi dolmuş oturumda sunucu iptali yapılamayabilir (bilinen sınır: erişim belirteci `exp`'e
 *   kadar RLS'te geçerli kalır, YENİLEME BELİRTECİ de sunucuda geçerli kalır; çerez httpOnly olmadığından önceden kopyalanmış belirteç çıkıştan sonra
 *   oturum üretebilir: bilinen sınır). Sonuç `sunucuIptali` ile bildirilir ve route günlüğe yazar.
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
  readonly istemci: CikisIstemcisi
  readonly zamanAsimiMs?: number
  readonly siteKoku?: string
}

export type CikisSonucu =
  | { readonly tur: 'reddedildi' }
  /** `global` istendi ama sunucu iptali yapılamadı: çerezler KALIR (kullanıcı yeniden dener), çıkış başarı gösterilmez. */
  | { readonly tur: 'iptal-edilemedi'; readonly dil: 'tr' | 'en' }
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

export async function cikisYap(girdi: CikisGirdisi): Promise<CikisSonucu> {
  if (!ayniKaynakMi({ basliklar: girdi.basliklar, istekAdresi: girdi.istekAdresi, ...(girdi.siteKoku === undefined ? null : { siteKoku: girdi.siteKoku }) })) {
    return { tur: 'reddedildi' }
  }
  const kapsam: CikisKapsami = girdi.kapsam === 'global' ? 'global' : 'local'
  const dil = girdi.dil === 'en' ? 'en' : 'tr'

  let sunucuIptali = false
  let oturumYok = false
  let zamanlayici: ReturnType<typeof setTimeout> | undefined
  if (girdi.erisimBelirteci !== null) {
    try {
      const is = girdi.istemci.auth.admin.signOut(girdi.erisimBelirteci, kapsam)
      const asim = new Promise<'asim'>((coz) => {
        zamanlayici = setTimeout(() => coz('asim'), girdi.zamanAsimiMs ?? CIKIS_ZAMAN_ASIMI_MS)
      })
      const sonuc = await Promise.race([is, asim])
      if (sonuc === 'asim') is.catch(() => undefined)
      else if (!sonuc.error) sunucuIptali = true
      else if (oturumZatenYok(sonuc.error)) {
        if (kapsam === 'local') sunucuIptali = true
        else oturumYok = true
      }
    } catch {
      sunucuIptali = false
    } finally {
      clearTimeout(zamanlayici)
    }
  }
  // global + oturum sunucuda yok: diğer cihazlar çıkarılamadı (belirteç artık yetkisiz); döngü olmasın diye ölü çerezler silinir, kullanıcı bilgilendirilir.
  if (kapsam === 'global' && oturumYok) return { tur: 'yeniden-giris-gerekli', dil, silinecek: [...girdi.oturumCerezAdlari] }
  // Tüm cihazlardan çıkış istenip sunucu iptali olmadıysa çerezi silip "çıkıldı" demek yanlış güvence verir (diğer cihazlar açık kalır).
  if (kapsam === 'global' && !sunucuIptali) return { tur: 'iptal-edilemedi', dil }
  return { tur: 'cikildi', kapsam, dil, silinecek: [...girdi.oturumCerezAdlari], sunucuIptali }
}
