/**
 * Teklif OKUMA SINIRI (STS-52, TSR-200). Müşteri teklif onay sayfası veriyi YALNIZ buradan alır.
 *
 * ⛔ BU PR'DA SAĞLAYICI BAĞLI DEĞİLDİR: yeni sitede müşteri bağlantısıyla teklif okuyan uç yoktur. Bu yüzden `teklifOku()` HER
 * istekte `yok` döner ve sayfa `notFound()` verir: ucu olmayan sayfa canlıda 404'tür; görünüm testlerle kanıtlanır
 * (`components/teklif-onay/*.test.tsx`). Sağlayıcı AYRI kart ve AYRI güvenlik incelemesidir (ödeme, KVKK, yetki alanı:
 * yalnız belge sahibi müşteri, bağlantı belirteciyle erişir; INV-AUTH-DEFINER-ANON-1). O güne dek bu dosyaya sır, anahtar,
 * `service_role` istemcisi ya da anon'a açık DEFINER RPC çağrısı EKLENMEZ.
 *
 * SAĞLAYICI SÖZLEŞMESİ (tasarım, bağlanmadı): `TeklifSaglayici.oku`, teklif numarası + bağlantı belirteci + dil alır ve ya
 * `bulundu` + `TeklifOnayGorunumu` ya da `yok` döner. Sağlayıcının işi:
 *  - belirteci doğrulamak (zorunlu; belirteçsiz açılmaz, rota tablosu `sorgu` notu), eşleşmeyen belirteç ile var olmayan teklif
 *    AYNI `yok` sonucunu verir (teklif numarasının varlığı sızmaz);
 *  - modeli MÜŞTERİ YÜZÜNE indirmek: maliyet, kâr, alış, iç not, bedeli gizli satır, toplamda olmayan satır modele GİRMEZ;
 *  - hata (ağ, yetki, veri) durumunda `yok` döndürmek ya da fırlatmak; ham hata ekrana gitmez (sayfa yakalar, 404 verir).
 * Açık bir "okunamadı" sonucu yoktur: müşteri için "bulunamadı" ile "şu an okunamadı" farkı yeni bilgi vermez ve numara
 * sızdırmaz; ayrım gerekirse sağlayıcı kartında SATIŞ karar verir.
 */
import type { Dil } from '@/lib/dil'
import type { TeklifOnayGorunumu } from './gorunum'

export interface TeklifOkumaGirdisi {
  /** Adres parçası (`/tr/teklif/{no}`); sayfa biçimini doğrular (`TEKLIF_NO_KALIBI`). */
  no: string
  /** `?k=` bağlantı belirteci; yoksa null. Günlüğe, hata iletisine ya da yanıt başlığına YAZILMAZ. */
  belirtec: string | null
  dil: Dil
}

export type TeklifOkumaSonucu = { tur: 'bulundu'; gorunum: TeklifOnayGorunumu } | { tur: 'yok' }

export interface TeklifSaglayici {
  oku(girdi: TeklifOkumaGirdisi): Promise<TeklifOkumaSonucu>
}

/** Teklif numarası kalıbı: harf, rakam, tire ve alt çizgi; 1-40 karakter. Dışındaki adres sağlayıcıya hiç gitmez. */
export const TEKLIF_NO_KALIBI = /^[A-Za-z0-9_-]{1,40}$/

/** Belirteç üst sınırı: sağlayıcıya uzun/yabancı dize gitmez. */
export const BELIRTEC_EN_UZUN = 256

/**
 * Bağlı sağlayıcı. BU PR'DA YOK (`null`): sağlayıcı kartı bağlayınca yalnız bu işlev bir sağlayıcı döndürür.
 * İşlev olarak yazıldı ki tip `null` değerine daralmasın ve sağlayıcıyla kodun öbür dalı derlensin.
 */
export function bagliSaglayici(): TeklifSaglayici | null {
  return null
}

/**
 * Teklifi okur. Sağlayıcı bağlı değilse, girdi geçersizse ya da sağlayıcı fırlatırsa `yok` döner (fırlatmaz, ağ çağrısı yapmaz).
 * `saglayici` yalnız testte verilir; sayfa çağrısında bağlı sağlayıcı kullanılır.
 */
export async function teklifOku(girdi: TeklifOkumaGirdisi, saglayici: TeklifSaglayici | null = bagliSaglayici()): Promise<TeklifOkumaSonucu> {
  if (saglayici === null) return { tur: 'yok' }
  if (!TEKLIF_NO_KALIBI.test(girdi.no)) return { tur: 'yok' }
  if (girdi.belirtec !== null && (girdi.belirtec === '' || girdi.belirtec.length > BELIRTEC_EN_UZUN)) return { tur: 'yok' }
  try {
    return await saglayici.oku(girdi)
  } catch {
    return { tur: 'yok' }
  }
}
