/**
 * Panel ortak yazma sözleşmesi (STS-115): sipariş, iade, kupon ve üye ekranlarının yazma eylemleri bu tiplerde buluşur.
 * Ürün kalıbının (`lib/panel/urunler/yazma-tipleri.ts`) genellemesidir; yalnız tip taşır.
 *
 * SIZINTI KURALI: istemciye yalnız `kod` ve alan adları gider. RPC mesajı, SQLSTATE metni, SQL ayrıntısı ve kiracı kimliği sonuçta ASLA yoktur.
 */

/** Alan hatasının türü: `zorunlu` = boş, `gecersiz` = biçim, uzunluk ya da aralık. */
export type AlanHatasi = 'zorunlu' | 'gecersiz'

/**
 * Hata kodları:
 *  - `dogrulama`: sunucu ön denetimi ya da veritabanı kısıtı. `alanlar` boşsa genel (hangi alan olduğu bilinmiyor).
 *  - `eski`: beklenen güncelleme damgası eskimiş (başkası değiştirdi). `yok`: kayıt yok. `yetkisiz`: yetki ya da oturumda kiracı yok.
 *  - `gecis`: durum geçişine izin yok (monoton kural).
 *  - `kayit-yapilamadi`: bilinmeyen kod ve kod hatası; ayrıntı kullanıcıya gösterilmez.
 *  - `ag`: ağ kopması, zaman aşımı ve geçici hatalar: girdi korunur, aynı beklenen damgayla yeniden denenir.
 */
export type YazmaHatasi =
  | { kod: 'dogrulama'; alanlar: Readonly<Record<string, AlanHatasi>> }
  | { kod: 'eski' }
  | { kod: 'yok' }
  | { kod: 'yetkisiz' }
  | { kod: 'gecis' }
  | { kod: 'kayit-yapilamadi' }
  | { kod: 'ag' }

/** Eylem dönüşü: SABİT şekil. `guncelleme` = yeni `updated_at` HAM metni (bir sonraki çağrının `p_beklenen_guncelleme` değeri). */
export type IslemSonucu = { ok: true; guncelleme: string } | { ok: false; hata: YazmaHatasi }
