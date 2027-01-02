/**
 * Panel › Ürün kartı yazma sözleşmesi (TSR-260 PR2; şartname VB-12..VB-14, VB-23, HL-7..HL-12). Sunucu eylemi ile istemci formu bu tiplerde buluşur.
 * Bu dosya yalnız tip ve sabit taşır (`'use server'` dosyası tip dışındaki değeri dışa açamaz).
 *
 * SIZINTI KURALI: istemciye yalnız `kod` ve alan adları gider. RPC mesajı, SQLSTATE metni, SQL ayrıntısı ve kiracı kimliği sonuçta ASLA yoktur.
 */

/** Alan hatasının türü (HL-7): `zorunlu` = boş, `gecersiz` = biçim/uzunluk/aralık, `var` = kod başka üründe kullanılıyor (23505). */
export type AlanHatasi = 'zorunlu' | 'gecersiz' | 'var'

/**
 * Hata kodları (HL-4, HL-7..HL-10):
 *  - `dogrulama`: 22004/23514 ya da sunucu ön denetimi. `alanlar` boşsa genel (hangi alan olduğu bilinmiyor).
 *  - `eski`: VH409 (HL-8). `yok`: P0002 (HL-9). `yetkisiz`: 42501 ya da oturumda kiracı yok (HL-4).
 *  - `kayit-yapilamadi`: 22023 ve bilinmeyen kod = KOD HATASI (yazılamayan alan gönderildi); ayrıntı kullanıcıya gösterilmez.
 *  - `ag`: ağ kopması, 54000 boyut ve geçici hatalar (HL-10): girdi korunur, aynı beklenen damgayla yeniden denenir.
 */
export type YazmaHatasi =
  | { kod: 'dogrulama'; alanlar: Readonly<Record<string, AlanHatasi>> }
  | { kod: 'eski' }
  | { kod: 'yok' }
  | { kod: 'yetkisiz' }
  | { kod: 'kayit-yapilamadi' }
  | { kod: 'ag' }

export type YazmaIslemi = 'ekle' | 'guncelle' | 'degismez'

/** Eylem dönüşü: SABİT şekil. `guncelleme` = yeni `updated_at` HAM metni (bir sonraki kaydın `p_beklenen_guncelleme` değeri, HL-12). */
export type YazmaSonucu = { ok: true; islem: YazmaIslemi; sku: string; guncelleme: string } | { ok: false; hata: YazmaHatasi }

/** Eylemlerin istemciye verdiği imzalar (`page.tsx` sunucu eylemlerini prop olarak verir; testte sahtesi verilir). */
export type KaydetEylemi = (sku: string, beklenen: string, alanlar: unknown) => Promise<YazmaSonucu>
export type EkleEylemi = (satir: unknown) => Promise<YazmaSonucu>

/** Sunucu doğrulama sınırları (şartname UK-7, UK-12; girdi tavanları). */
export const SINIRLAR = {
  ad: 200,
  kisaAciklama: 2000,
  sku: 100,
  maddeSayisi: 50,
  madde: 500,
  teknikAnahtarSayisi: 200,
  teknikAnahtar: 100,
  teknikMetin: 500,
  teknikBirim: 30,
  /** `teknik` yükünün JSON metni üst sınırı (RPC tavanı 256 KB; burada çok daha sıkı: yalnız değişen anahtarlar gelir). */
  teknikBayt: 32768,
} as const

/** Sunucu eylemlerinin güncellemede KABUL ettiği alanlar (kaynağa göre; ekle için ayrı küme `EKLE_ALANLARI`). */
export const GUNCELLE_PANEL_ALANLARI = ['ad_tr', 'ad_en', 'kisa_aciklama_tr', 'kisa_aciklama_en', 'ekstra', 'teknik', 'durum', 'teklif_modu', 'kdv_orani', 'teslim_gun'] as const
export const GUNCELLE_UNOPIM_ALANLARI = ['durum', 'teklif_modu', 'kdv_orani', 'teslim_gun'] as const
/** Yeni üründe istemcinin gönderebildiği alanlar. `slug_tr`/`slug_en`/`model_kodu` sunucuda türetilir; `kaynak`, `tenant_id`, `id`, tarih alanları HİÇBİR koşulda gönderilmez. */
export const EKLE_ALANLARI = ['sku', 'aile_id', 'ad_tr', 'ad_en', 'kisa_aciklama_tr', 'kisa_aciklama_en', 'ekstra', 'durum', 'teklif_modu', 'kdv_orani', 'teslim_gun'] as const
