/**
 * Giriş ekranlarının sunucuda okuduğu işaretler (STS-57; ALT-371 aşama 2b'de bağlandı). Gerçek kaynak `lib/yetki/oturum-isaretleri.ts`'tir
 * (çerez/ortam okuyan saf çekirdekler testli); bu dosya ekranların içe aktardığı adı korur. Ayrı dosyadır çünkü `_eylem-baglama.ts`
 * 'use server'dır ve yalnız asenkron eylem dışa aktarabilir.
 *
 * - `googleAcikMi`: Google sağlayıcısı açık mı (`AUTH_GOOGLE_ACIK=1`; varsayılan KAPALI, KVKK adımı gelmeden açılmaz).
 * - `kurtarmaIsaretiVarMi`: istekte geçerli (imzalı, süresi dolmamış) kurtarma işareti VE kurtarma oturumu var mı.
 * - `oturumVarMi`: çerezde okunabilir bir oturum var mı (yalnız ipucu; yetki kararı değildir).
 *
 * Üçü de çerez, kimlik ya da e-posta döndürmez; yalnız evet/hayır.
 */

/** Kurtarma (şifre yenileme) ucu bağlı: `/auth/callback` işareti üretir, `sifreYenile` eylemi tüketir. */
export const KURTARMA_UCU_BAGLI = true

export { googleAcikMi, kurtarmaIsaretiVarMi, oturumVarMi } from '@/lib/yetki/oturum-isaretleri'
