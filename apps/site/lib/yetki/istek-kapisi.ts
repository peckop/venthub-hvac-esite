import { HESAP_SEKMELERI } from '@/components/hesap/sekmeler'
import { adresCoz, rotaAdresi } from '@/lib/rota'
import { siteKoku } from '@/lib/rota/site-koku'

/**
 * Giriş uçlarının ortak istek kapıları (ALT-371 aşama 2; plan §2-6 ve §4 "Çıkış").
 *
 * 1. `ayniKaynakMi`: durum değiştiren istek (çıkış) yalnız sitenin kendi sayfasından gelir. `Origin` yoksa ya da `null` ise RED
 *    (`null`: sandbox iframe ve `Referrer-Policy: no-referrer` form gönderimi de bunu yollar; `allowedOrigins`'e `null` eklenmez).
 *    `Sec-Fetch-Site` varsa ikinci sinyaldir: `same-origin` değilse RED.
 * 2. `guvenliHedef`: giriş sonrası `next` yalnız site içi, rota tablosunda bilinen ve izinli SABİT sayfalardan biri olabilir.
 *    Dış adres, `//`, ters eğik çizgi, şema, denetim karakteri, dil önekinin değişmesi: hepsi varsayılana (hesap) düşer.
 */

/** Giriş sonrası dönülebilecek sabit sayfa kimlikleri (rota tablosundaki `sabit` kimlikleri). Genişletmek bilinçli karardır. */
export const IZINLI_HEDEF_KIMLIKLERI: ReadonlySet<string> = new Set(['hesap'])

export interface AyniKaynakGirdisi {
  readonly basliklar: Headers
  /** Sitenin tam adres kökü; verilmezse ortam değerinden okunur. */
  readonly siteKoku?: string
  /** İstek adresi (Origin'in aynı kaynak olduğunu geliştirme ortamında da doğrulamak için). */
  readonly istekAdresi?: string
}

function kaynakOlarak(deger: string): string | null {
  try {
    const adres = new URL(deger)
    return adres.protocol === 'https:' || adres.protocol === 'http:' ? adres.origin : null
  } catch {
    return null
  }
}

/** `Origin` bu sitenin kendi kaynağı mı? Eksik/`null`/yabancı/`Sec-Fetch-Site` uyumsuz ise `false`. */
export function ayniKaynakMi(girdi: AyniKaynakGirdisi): boolean {
  const origin = girdi.basliklar.get('origin')
  if (origin === null || origin === '' || origin === 'null') return false
  const kaynak = kaynakOlarak(origin)
  if (kaynak === null) return false

  const izinli = new Set<string>()
  const koku = kaynakOlarak(girdi.siteKoku ?? siteKoku())
  if (koku !== null) izinli.add(koku)
  const istek = girdi.istekAdresi === undefined ? null : kaynakOlarak(girdi.istekAdresi)
  if (istek !== null) izinli.add(istek)
  if (!izinli.has(kaynak)) return false

  const fetchSite = girdi.basliklar.get('sec-fetch-site')
  if (fetchSite !== null && fetchSite !== 'same-origin') return false
  return true
}

/** Denetim karakterleri (C0 ve DEL): adrese sızarsa başlık/günlük enjeksiyonuna yol açar. */
const DENETIM_KARAKTERI = /[\u0000-\u001f\u007f]/

/**
 * `next` parametresini güvenli site içi yola çevirir. Geçersizse `varsayilan` (verilmezse dilin hesap sayfası).
 * Dil öneki `dil` ile aynı olmalıdır; yol sorgu/parça taşımaz (tek istisna: Hesabım'da `?sekme=<izinli sekme kodu>`, STS-160).
 */
export function guvenliHedef(ham: string | null | undefined, dil: 'tr' | 'en', varsayilan?: string): string {
  const yedek = varsayilan ?? rotaAdresi('sabit', 'hesap', dil) ?? `/${dil}`
  if (typeof ham !== 'string' || ham === '' || ham.length > 200) return yedek
  if (DENETIM_KARAKTERI.test(ham) || ham.includes('\\') || ham.includes('%')) return yedek
  if (!ham.startsWith(`/${dil}/`) || ham.startsWith('//') || ham.includes('#')) return yedek
  const soruIndeksi = ham.indexOf('?')
  if (soruIndeksi !== -1) {
    // STS-160: tek istisna Hesabım'ın sekmesi (`?sekme=<izinli kod>`); girişten sonra istenen sekmeye dönülür. Başka sorgu, ikinci parametre, çoklu `?` varsayılana düşer.
    const yol = ham.slice(0, soruIndeksi)
    const sorgu = ham.slice(soruIndeksi + 1)
    const sekme = /^sekme=([a-z-]+)$/.exec(sorgu)?.[1]
    const hesapYolu = rotaAdresi('sabit', 'hesap', dil)
    if (sekme === undefined || hesapYolu === null || yol !== hesapYolu || !(HESAP_SEKMELERI as readonly string[]).includes(sekme)) return yedek
    return ham
  }
  const hedef = adresCoz(ham)
  if (hedef === null || hedef.tur !== 'sabit' || hedef.dil !== dil || !IZINLI_HEDEF_KIMLIKLERI.has(hedef.kimlik)) return yedek
  return ham
}
