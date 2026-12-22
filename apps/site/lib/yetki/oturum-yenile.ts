import { type CookieOptions, createServerClient } from '@supabase/ssr'

import { CEREZ_SECENEKLERI } from '@/lib/supabase/cerez-secenekleri'
import { ortamiOku } from '@/lib/supabase/ortam'
import { gunluk } from '@/lib/tazeleme/gunluk'

import { oranSiniri, type OranSiniriSonucu } from './oran-siniri'
import { type CerezOgesi, oturumCerezAnahtari, yenilemeKarari } from './oturum-cerezi'

/**
 * Proxy'de oturum yenileme (ALT-371 aşama 1; plan §3.2). Veritabanı sorgusu YOK (kural 12); yalnız sınırlı, oran-sınırlı,
 * zaman aşımlı Supabase Auth HTTP çağrısı. Kural 12 farkı cetvele yazılı: `docs/standards/yeni-site-standard.md` (oturum yenileme).
 *
 * Savunma katmanları (plan E1):
 *  1. Oturum çerezi yoksa ya da erişim belirteci tazeyse HİÇ ağ çağrısı yapılmaz (`oturum-cerezi.ts`).
 *  2. Sahte, süresi geçmiş çerezle yenileme dalını tetikleyip ortak Auth IP kovasını doldurmak engellenir: yenileme
 *     girişimleri `x-real-ip` anahtarlı AYRI oran sınırından geçer (`uc: 'oturum-yenile'`). Sınır aşılırsa yenileme
 *     yapılmaz, istek anonim devam eder, çereze DOKUNULMAZ.
 *  3. Aynı yenileme belirteciyle eşzamanlı istekler (RSC önyüklemesi) TEK Auth çağrısını paylaşır: ikinci istek "belirteç
 *     zaten kullanıldı" alıp geçerli çerezi silmesin.
 *  4. Zaman aşımı 2 sn: Auth kesintisi statik vitrini bekletmez; aşımda sonuç atılır, çerez kalır.
 *
 * Çerez YAZIMI: SDK yazımları bir tampona alınır; yalnız BAŞARILI yenilemede ya da KESİN retlerde uygulanır. SDK'nın
 * kendi davranışı 429/5xx gibi geçici hatalarda da oturumu silmektir (çerezi temizler); bunu burada tamponu atarak
 * engelleriz: fail-closed olan yetki kararıdır (çerez yoksa/bozuksa kullanıcı anonim sayılır), çerezin varlığı değil.
 */

/** Yenileme girişimi sınırı: IP başına pencerede en çok `YENILEME_SINIRI.azami` gerçek Auth çağrısı. */
export const YENILEME_SINIRI = { uc: 'oturum-yenile', pencereMs: 60_000, azami: 30 } as const

/** Auth çağrısı için üst süre (ms). */
export const YENILEME_ZAMAN_ASIMI_MS = 2_000

/** Çerezi silen kesin ret sınıfı: yenileme belirteci bir daha asla işe yaramaz. 429, 5xx, zaman aşımı, ağ hatası BURADA DEĞİL. */
export const KESIN_RET_KODLARI: ReadonlySet<string> = new Set([
  'refresh_token_not_found',
  'refresh_token_already_used',
  'session_not_found',
  'session_expired',
])

export interface YazilacakCerez {
  readonly name: string
  readonly value: string
  readonly options: CookieOptions
}

export type YenilemeSonucu =
  /** Çerez yok ya da taze: hiçbir şey olmadı. */
  | { readonly tur: 'gerekmedi'; readonly yazilacaklar: readonly [] }
  /** Yenilendi: yeni çerezler yanıta VE aynı isteğe yazılır. */
  | { readonly tur: 'yenilendi'; readonly yazilacaklar: readonly YazilacakCerez[] }
  /** Kesin ret: oturum çerezleri silinir. */
  | { readonly tur: 'temizlendi'; readonly yazilacaklar: readonly YazilacakCerez[] }
  /** Oran sınırı, zaman aşımı ya da geçici hata: istek anonim devam eder, çerez olduğu gibi kalır. */
  | {
      readonly tur: 'atlandi'
      readonly neden: 'oran-siniri' | 'zaman-asimi' | 'gecici-hata' | 'ortam'
      readonly yazilacaklar: readonly []
      /** Aşağı akışa giden İSTEKTEN düşürülecek çerez adları (yanıta `Set-Cookie` YAZILMAZ; tarayıcı çerezi tutar). */
      readonly istektenDusur?: readonly string[]
    }

export interface YenilemeGirdisi {
  readonly cerezler: readonly CerezOgesi[]
  readonly basliklar: Headers
}

/** Test enjeksiyonu: gerçek davranış varsayılanlardadır. */
export interface YenilemeBagimliliklari {
  readonly supabaseUrl: string | undefined
  readonly anahtar: string | undefined
  readonly simdiSn: () => number
  readonly fetch: typeof globalThis.fetch | undefined
  readonly zamanAsimiMs: number
  readonly sinirla: (basliklar: Headers) => OranSiniriSonucu
}

function varsayilanlar(): YenilemeBagimliliklari {
  return {
    // `process.env.NEXT_PUBLIC_*` DOĞRUDAN yazılır (Next derlemede yalnız bu biçimde satır içine alır).
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anahtar: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    simdiSn: () => Math.floor(Date.now() / 1000),
    fetch: undefined,
    zamanAsimiMs: YENILEME_ZAMAN_ASIMI_MS,
    sinirla: (basliklar) => oranSiniri(YENILEME_SINIRI, basliklar),
  }
}

/** Uçuştaki yenilemeler: yenileme belirteci → ortak söz (madde 3). Süreç içidir; çok örnekte her örnek kendininkini tutar. */
const ucustakiler = new Map<string, Promise<YenilemeSonucu>>()

/** Oturum çerezi adları: tam anahtar ve `anahtar.N` parçaları. */
function oturumCerezAdlari(cerezler: readonly CerezOgesi[], anahtar: string): string[] {
  return cerezler.filter((c) => c.name === anahtar || (c.name.startsWith(`${anahtar}.`) && /^\d+$/.test(c.name.slice(anahtar.length + 1)))).map((c) => c.name)
}

function silmeler(adlar: readonly string[]): YazilacakCerez[] {
  return adlar.map((name) => ({ name, value: '', options: { ...CEREZ_SECENEKLERI, path: '/', sameSite: 'lax', maxAge: 0 } }))
}

/** İstek çerezlerini okuyan, yazımları `yaz`a (tampon) yönlendiren SDK istemcisi; hiçbir çerez doğrudan yazılmaz. */
function tamponluIstemci(
  ortam: { url: string; anahtar: string },
  getirici: typeof globalThis.fetch | undefined,
  cerezler: readonly CerezOgesi[],
  yaz: (liste: YazilacakCerez[]) => void,
) {
  return createServerClient(ortam.url, ortam.anahtar, {
    cookieOptions: { ...CEREZ_SECENEKLERI },
    ...(getirici ? { global: { fetch: getirici } } : null),
    cookies: {
      getAll: () => cerezler.map((c) => ({ name: c.name, value: c.value })),
      setAll: (liste) => yaz(liste.map((c) => ({ name: c.name, value: c.value, options: c.options }))),
    },
  })
}

async function yenile(
  girdi: YenilemeGirdisi,
  anahtar: string,
  sdkYenilerdi: boolean,
  bag: YenilemeBagimliliklari,
  ortam: { url: string; anahtar: string },
): Promise<YenilemeSonucu> {
  // Sınır yalnız GERÇEK Auth çağrısından önce sayılır (ortak söze katılan istek saymaz).
  if (!bag.sinirla(girdi.basliklar).izin) {
    gunluk('uyari', 'oturum-yenile-sinir')
    return { tur: 'atlandi', neden: 'oran-siniri', yazilacaklar: [] }
  }

  let tampon: YazilacakCerez[] = []
  let gecerli = true
  const istemci = tamponluIstemci(ortam, bag.fetch, girdi.cerezler, (liste) => {
    if (gecerli) tampon = tampon.concat(liste)
  })

  // Kalan ömür SDK payının içindeyse `getSession` zaten TEK yenileme yapar; değilse `refreshSession` zorlar.
  // `refreshSession` içeride önce oturumu yükler: payın içindeyken çağrılsa iki kez yenilerdi.
  // `getSession` YETKİ için kullanılmaz: dönen oturum/kullanıcı hiç okunmaz, yalnız yenileme yan etkisi ve hata kodu alınır
  // (`kaynak-kapisi.test.ts` bu dosyaya yalnız bu çağrı için izin verir ve `.user`/`.session` okumasını yasaklar).
  const is = sdkYenilerdi ? istemci.auth.getSession() : istemci.auth.refreshSession()
  let zamanlayici: ReturnType<typeof setTimeout> | undefined
  const asim = new Promise<'asim'>((coz) => {
    zamanlayici = setTimeout(() => coz('asim'), bag.zamanAsimiMs)
  })
  let sonuc: Awaited<typeof is> | 'asim'
  try {
    sonuc = await Promise.race([is, asim])
  } catch {
    gecerli = false
    return { tur: 'atlandi', neden: 'gecici-hata', yazilacaklar: [] }
  } finally {
    clearTimeout(zamanlayici)
  }
  if (sonuc === 'asim') {
    gecerli = false
    // Geç dönen yanıt artık hiçbir şey yazamaz (`gecerli`); sözün reddi yutulur.
    is.catch(() => undefined)
    gunluk('uyari', 'oturum-yenile-zaman-asimi')
    return { tur: 'atlandi', neden: 'zaman-asimi', yazilacaklar: [] }
  }
  gecerli = false

  const hata = sonuc.error
  if (hata) {
    const kod = 'code' in hata && typeof hata.code === 'string' ? hata.code : ''
    // SDK `session_not_found`'u kodsuz `AuthSessionMissingError`a çevirir (ölçüldü, auth-js 2.120): ad ikinci işarettir.
    if (KESIN_RET_KODLARI.has(kod) || hata.name === 'AuthSessionMissingError') {
      return { tur: 'temizlendi', yazilacaklar: silmeler(oturumCerezAdlari(girdi.cerezler, anahtar)) }
    }
    gunluk('uyari', 'oturum-yenile-gecici-hata', { kod: kod || 'bilinmiyor', durum: 'status' in hata ? hata.status : undefined })
    return { tur: 'atlandi', neden: 'gecici-hata', yazilacaklar: [] }
  }
  // Başarı: SDK yazımları (yeni belirteçler) tamponda; yenilemeyen (taze) oturumda tampon boştur.
  if (tampon.length === 0) return { tur: 'gerekmedi', yazilacaklar: [] }
  return { tur: 'yenilendi', yazilacaklar: tampon }
}

/**
 * Oturum yenileme kararı ve uygulaması. İstek çerezlerini okur, gerekiyorsa yeniler ve YAZILACAK çerezleri döndürür;
 * yazmayı (yanıta ve isteğe) çağıran (`proxy.ts`) yapar. Hata fırlatmaz: her hata "anonim devam" sonucuna iner.
 */
export async function oturumuYenile(girdi: YenilemeGirdisi, kismi: Partial<YenilemeBagimliliklari> = {}): Promise<YenilemeSonucu> {
  const bag = { ...varsayilanlar(), ...kismi }
  const anahtar = oturumCerezAnahtari(bag.supabaseUrl)
  if (anahtar === null) return { tur: 'gerekmedi', yazilacaklar: [] }

  const karar = yenilemeKarari(girdi.cerezler, anahtar, bag.simdiSn())
  if (karar.tur !== 'yenile') return { tur: 'gerekmedi', yazilacaklar: [] }

  let ortam: { url: string; anahtar: string }
  try {
    ortam = ortamiOku({ url: bag.supabaseUrl, anahtar: bag.anahtar })
  } catch {
    return { tur: 'atlandi', neden: 'ortam', yazilacaklar: [] }
  }

  let sonuc: YenilemeSonucu
  const uctaki = ucustakiler.get(karar.yenilemeBelirteci)
  if (uctaki) {
    sonuc = await uctaki
  } else {
    const soz = yenile(girdi, anahtar, karar.sdkYenilerdi, bag, ortam).catch(
      (): YenilemeSonucu => ({ tur: 'atlandi', neden: 'gecici-hata', yazilacaklar: [] }),
    )
    ucustakiler.set(karar.yenilemeBelirteci, soz)
    try {
      sonuc = await soz
    } finally {
      ucustakiler.delete(karar.yenilemeBelirteci)
    }
  }
  // Yenileme YAPILAMADI ama SDK kalan ömür payının içinde: istek çerezle aşağı akışa giderse SDK yenilemeyi Server Component'te
  // KENDİSİ dener (oran sınırı dışında, çerez de yazılamaz). Bu yüzden çerez yalnız aşağı akışa giden İSTEKTEN düşürülür
  // (tarayıcıdaki çerez durur; `Set-Cookie` yok); o istek anonim işlenir. Taze çerez (SDK payının dışı) dokunulmadan geçer.
  if (sonuc.tur === 'atlandi' && sonuc.neden !== 'ortam' && karar.sdkYenilerdi) {
    return { ...sonuc, istektenDusur: oturumCerezAdlari(girdi.cerezler, anahtar) }
  }
  return sonuc
}

/** Testler için: uçuştaki yenileme sayısı. */
export function ucustakiYenilemeSayisi(): number {
  return ucustakiler.size
}
