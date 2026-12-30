/**
 * Rota modülü girişi (ALT-261 Dalga 0, parça D). Bağlantı ve sayfa adresi yalnız buradan: `rotaAdresi`, `adresUret`.
 * Not: bu giriş `ROTA_TABLOSU` ile birlikte tohum dosyasını da yükler; tablosuz kural işlevleri için
 * `@/lib/rota/kural` doğrudan içe aktarılır.
 */
export { adresCoz, esDilAdresi, kayitAdresi, rotaAdresi } from './cozucu'
export { BOLUMLER, TUR_BOLUMU, adresDoldur, adresParcala, adresUret, markaTumUrunleriAdresi } from './kural'
export type { AdresParcalari, BolumKimligi } from './kural'
export { ROTA_TABLOSU, adresCakismalari, ortakSonParcalar } from './tablo'
export type { OrtakSonParca } from './tablo'
export type { AdresKaydi, Parametreler, RotaHedefi, RotaKaydi, RotaTuru } from './tipler'
