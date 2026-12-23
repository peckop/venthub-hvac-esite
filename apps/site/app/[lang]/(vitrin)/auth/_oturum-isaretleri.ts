/**
 * Giriş ekranlarının sunucuda okuduğu işaretler (STS-57); gerçek kaynakları ALTYAPI'dadır (ALT-371), bu dosya dürüst yer tutucudur.
 * ALTYAPI gerçeklerini getirince yalnız bu dosyanın gövdesi (ve `_eylem-baglama.ts`) değişir. Ayrı dosyadır çünkü
 * `_eylem-baglama.ts` 'use server'dır ve yalnız asenkron eylem dışa aktarabilir.
 *
 * - `googleAcikMi`: Google sağlayıcısı açık VE eylem bağlı mı. Eylem bağlı olmadığı için `false`: düğme ÇİZİLMEZ.
 * - `kurtarmaIsaretiVarMi`: istekte geçerli, tek kullanımlık kurtarma işareti var mı. `false` ise şifre yenile ekranı
 *   "bağlantının süresi dolmuş" hâlini çizer ve form hiç çizilmez.
 * - `oturumVarMi`: oturum var mı (şimdilik hiçbir ekran bunu kullanmaz; ALTYAPI bağlantısı için ayrılmıştır).
 *
 * Üçü de çerez, kimlik ya da e-posta döndürmez; yalnız evet/hayır.
 */

/**
 * Kurtarma (şifre yenileme) ucu bağlı mı. ALTYAPI ucu getirene dek `false`: şifre yenile ekranı "şu an açılamıyor" der ve form çizilmez.
 * `true` olunca `kurtarmaIsaretiVarMi()` anlam kazanır: işaret yoksa "bağlantının süresi dolmuş" hâli. (Ucu yokken "süresi dolmuş" demek
 * yanlıştır: bağlantı geçerli olabilir.)
 */
export const KURTARMA_UCU_BAGLI = false

export function googleAcikMi(): boolean {
  return false
}

export async function kurtarmaIsaretiVarMi(): Promise<boolean> {
  return false
}

export async function oturumVarMi(): Promise<boolean> {
  return false
}
