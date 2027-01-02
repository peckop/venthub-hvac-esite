/**
 * Ses değerinin okunduğu `katalog_model.teknik` alanları (OPS-802, OPS-624 kararı): ÖNCE 3 metredeki ses basıncı (`noise_lpa_3m_db`),
 * eski alan (`noise_level_db_a`) yalnız yedek. Canlıda ikisi de dolu 62 modelin 62'sinde değer farklıdır (Lineo 160 Quiet VRT-17160: eski 26,1,
 * doğru 35,3). Kart, liste, kapak, Teknik tablosu ve süzgeç AYNI sırayı kullanır: tek yerden okunur, burada değişir.
 * Okuyucular bu listeyi sırayla dener (ilk dolu sayı kazanır); sıra yalnız burada tanımlanır.
 */
export const SES_ANAHTARLARI = ['noise_lpa_3m_db', 'noise_level_db_a'] as const

/** `noise_lpa_3m_db` alanının ölçüm mesafesi (m): alan adında yazılıdır ve KADEME mesafesinden bağımsızdır (URN-341); yedek alan `noise_level_db_a` mesafe söylemez. */
export const SES_ALANI_MESAFESI_M = 3

/** Teknik kayıtta okunan ses değerinin mesafesi: `noise_lpa_3m_db` sonlu sayıysa 3 m, aksi hâlde (yedek alan ya da ses yok) bilinmiyor (`null`). */
export function teknikSesMesafesi(teknik: unknown): number | null {
  if (typeof teknik !== 'object' || teknik === null || Array.isArray(teknik)) return null
  const d: unknown = Reflect.get(teknik, SES_ANAHTARLARI[0])
  return typeof d === 'number' && Number.isFinite(d) ? SES_ALANI_MESAFESI_M : null
}

