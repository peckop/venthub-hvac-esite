/**
 * Ses değerinin okunduğu `katalog_model.teknik` alanları (OPS-802, OPS-624 kararı): ÖNCE 3 metredeki ses basıncı (`noise_lpa_3m_db`),
 * eski alan (`noise_level_db_a`) yalnız yedek. Canlıda ikisi de dolu 62 modelin 62'sinde değer farklıdır (Lineo 160 Quiet VRT-17160: eski 26,1,
 * doğru 35,3). Kart, liste, kapak, Teknik tablosu ve süzgeç AYNI sırayı kullanır: tek yerden okunur, burada değişir.
 * Okuyucular bu listeyi sırayla dener (ilk dolu sayı kazanır); sıra yalnız burada tanımlanır.
 */
export const SES_ANAHTARLARI = ['noise_lpa_3m_db', 'noise_level_db_a'] as const

