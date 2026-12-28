/**
 * Geçici yenileme hatası ile "oturum yok" ayrımı (ALT-292, OPS gözlemi 28 Aralık 2026).
 *
 * Sorun: proxy oturum yenilemesi geçici bir sebeple yapılamayınca (oran sınırı, 2 sn zaman aşımı, geçici Auth hatası) oturum çerezini YALNIZ aşağı akışa giden
 * istekten düşürür (`oturum-yenile.ts`: aksi halde SDK Server Component'te sınırsız yeniler). O istek anonim görünür: Hesabım girişe atar, panel 404 verir;
 * uzun aradan sonra açılan sekmede çıkış yapılmış gibi görünür, bir sonraki istek (tarayıcı çerezi tuttuğu için) normal gelir.
 *
 * Çözüm: proxy çerez düşürdüğü isteğe DAHİLİ bir işaret başlığı koyar (değer: istenen yol ve sorgu); oturum yoksa karar veren sayfa, işaret varsa
 * girişe ya da 404'e GİTMEDEN aynı adrese BİR KEZ yeniden yönlenir (`?yd=1`, sonraki istek yenilemeyi yeniden dener). İkinci turda işaret yine gelirse
 * (`yd` zaten var) eski davranış sürer: döngü yoktur, en çok bir yeniden deneme.
 *
 * Güvenlik yönü gevşemez: bu yönlendirme hiçbir veri okumaz ve hiçbir yetki vermez; oturum doğrulanmadan sayfa içeriği çizilmez. İşaret başlığı proxy'de her istekte
 * silinip yalnız çerez düşürülünce yeniden konur; sahte işaretin tek etkisi aynı yola bir kez yeniden yönlenmektir.
 */
export const GECICI_YENILEME_BASLIGI = 'x-oturum-yenileme-gecici'

/** Yeniden deneme işareti (sorgu parametresi): bir kez eklenir, ikinci turda eklenmez. */
export const YENIDEN_DENEME_PARAMETRESI = 'yd'

/**
 * İşaret başlığının değerinden (`/yol?sorgu`) yeniden deneme adresini üretir; yeniden deneme yoksa `null`:
 *  - başlık yok, site içi mutlak yol değil (`//`, `\`, şema) ya da ayrıştırılamıyor,
 *  - `yd` zaten var (ikinci tur: döngü yok).
 */
export function yenidenDenemeAdresi(baslikDegeri: string | null | undefined): string | null {
  if (baslikDegeri === null || baslikDegeri === undefined) return null
  if (!baslikDegeri.startsWith('/') || baslikDegeri.startsWith('//') || baslikDegeri.includes('\\')) return null
  let adres: URL
  try {
    adres = new URL(baslikDegeri, 'https://site.invalid')
  } catch {
    return null
  }
  if (adres.origin !== 'https://site.invalid') return null
  if (adres.searchParams.has(YENIDEN_DENEME_PARAMETRESI)) return null
  // Nokta parçaları `new URL` içinde sadeleşir (`/.//x` → `//x`): çıktı yeniden denetlenir, protokolsüz dış adres üretilmez.
  if (adres.pathname.startsWith('//')) return null
  adres.searchParams.set(YENIDEN_DENEME_PARAMETRESI, '1')
  return `${adres.pathname}${adres.search}`
}
