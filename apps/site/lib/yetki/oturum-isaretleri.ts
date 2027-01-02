import { cookies } from 'next/headers'

import { cerezdekiOturum, oturumCerezAnahtari, type CerezOgesi } from './oturum-cerezi'
import { isaretAnahtari, KURTARMA_CEREZ_ADI, kurtarmaIsaretiDogrula } from './kurtarma-isareti'

/**
 * Giriş ekranlarının sunucuda okuduğu evet/hayır işaretleri (ALT-371 aşama 2b). Üçü de çerez, kimlik, e-posta ya da belirteç
 * DÖNDÜRMEZ. Saf çekirdekler (`...Hesapla`) çerez listesini ve ortamı parametre alır (testte gerçek `cookies()` gerekmez);
 * asenkron kabuklar `next/headers` çerezlerini ve ortamı bağlar.
 *
 * `oturumVarMi` yalnız bir İPUCUDUR: çerezde okunabilir bir oturum var mı (ağ çağrısı yok, imza denetlenmez). Yetki kararı
 * `oturum.ts` `dogrulanmisKimlik`'tedir; bu işaret hiçbir yerde yetki vermez.
 */

/** Google ile devam ortam bayrağı: yalnız tam `1` açar; yoksa ya da başka değerse KAPALI (varsayılan kapalı). */
export const GOOGLE_BAYRAGI = 'AUTH_GOOGLE_ACIK'

export function googleAcikHesapla(ortam: Readonly<Record<string, string | undefined>>): boolean {
  return ortam[GOOGLE_BAYRAGI] === '1'
}

export function googleAcikMi(): boolean {
  return googleAcikHesapla(process.env)
}

export function oturumVarHesapla(cerezler: readonly CerezOgesi[], supabaseUrl: string | undefined): boolean {
  const anahtar = oturumCerezAnahtari(supabaseUrl)
  return anahtar !== null && cerezdekiOturum(cerezler, anahtar) !== null
}

/**
 * Geçerli (imzası doğru, süresi dolmamış, tüketilmemiş) kurtarma işareti VAR ve kurtarma oturumu çerezi de var mı. İkisi birlikte
 * aranır: işaret tek başına şifre değiştiremez, oturum olmadan da form göstermek yanıltıcı olurdu. Anahtar yoksa HER ZAMAN `false`.
 */
export function kurtarmaIsaretiHesapla(
  cerezler: readonly CerezOgesi[],
  ortam: { readonly supabaseUrl: string | undefined; readonly anahtarHam: string | undefined },
  simdiMs: number,
): boolean {
  if (!oturumVarHesapla(cerezler, ortam.supabaseUrl)) return false
  const isaret = cerezler.find((c) => c.name === KURTARMA_CEREZ_ADI)?.value
  return kurtarmaIsaretiDogrula(isaret, isaretAnahtari(ortam.anahtarHam), simdiMs).gecerli
}

export async function oturumVarMi(): Promise<boolean> {
  return oturumVarHesapla((await cookies()).getAll(), process.env.NEXT_PUBLIC_SUPABASE_URL)
}

export async function kurtarmaIsaretiVarMi(): Promise<boolean> {
  return kurtarmaIsaretiHesapla(
    (await cookies()).getAll(),
    { supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, anahtarHam: process.env.AUTH_ISARET_ANAHTARI },
    Date.now(),
  )
}
