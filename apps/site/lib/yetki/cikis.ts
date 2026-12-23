import { ayniKaynakMi } from './istek-kapisi'

/**
 * Çıkış kararı (ALT-371 aşama 2; plan §4 "Çıkış"). Route handler (`app/auth/signout/route.ts`) bu işlevi çağırır; ağ ve
 * çerez dünyası DI ile gelir (kural 2), karar burada test edilir.
 *
 * - Yalnız aynı kaynaktan POST (`istek-kapisi.ts`); aksi hâlde RED, hiçbir şeye dokunulmaz.
 * - Olağan çıkış `scope: 'local'`; yalnız açıkça `kapsam=global` istenirse tüm cihazlardan.
 * - Sunucuda iptal DENENİR (zaman aşımlı); başarısızlık çıkışı ENGELLEMEZ: oturum çerezleri her durumda silinir. Sunucu istemcisi
 *   yenilemeyi ağa çıkarmadığı için süresi dolmuş oturumda sunucu iptali yapılamayabilir (bilinen sınır: erişim belirteci `exp`'e
 *   kadar RLS'te geçerli kalır; kullanıcı yine de bu tarayıcıda çıkmış olur). Sonuç `sunucuIptali` ile açıkça bildirilir.
 */

export type CikisKapsami = 'local' | 'global'

export interface CikisIstemcisi {
  readonly auth: {
    signOut(secenek: { scope: CikisKapsami }): Promise<{ error: unknown }>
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
  readonly istemci: CikisIstemcisi
  readonly zamanAsimiMs?: number
  readonly siteKoku?: string
}

export type CikisSonucu =
  | { readonly tur: 'reddedildi' }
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

export async function cikisYap(girdi: CikisGirdisi): Promise<CikisSonucu> {
  if (!ayniKaynakMi({ basliklar: girdi.basliklar, istekAdresi: girdi.istekAdresi, ...(girdi.siteKoku === undefined ? null : { siteKoku: girdi.siteKoku }) })) {
    return { tur: 'reddedildi' }
  }
  const kapsam: CikisKapsami = girdi.kapsam === 'global' ? 'global' : 'local'
  const dil = girdi.dil === 'en' ? 'en' : 'tr'

  let sunucuIptali = false
  let zamanlayici: ReturnType<typeof setTimeout> | undefined
  try {
    const is = girdi.istemci.auth.signOut({ scope: kapsam })
    const asim = new Promise<'asim'>((coz) => {
      zamanlayici = setTimeout(() => coz('asim'), girdi.zamanAsimiMs ?? CIKIS_ZAMAN_ASIMI_MS)
    })
    const sonuc = await Promise.race([is, asim])
    if (sonuc === 'asim') is.catch(() => undefined)
    else sunucuIptali = !sonuc.error
  } catch {
    sunucuIptali = false
  } finally {
    clearTimeout(zamanlayici)
  }
  return { tur: 'cikildi', kapsam, dil, silinecek: [...girdi.oturumCerezAdlari], sunucuIptali }
}
