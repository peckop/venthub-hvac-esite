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
import { z } from 'zod'
import type { Dil } from '@/lib/dil'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { kalanGun } from './bicim'
import { KOSUL_ANAHTARLARI, TEKLIF_DURUMLARI, type TeklifOnayGorunumu } from './gorunum'

export interface TeklifOkumaGirdisi {
  /** Adres parçası (`/tr/teklif/{no}`); sayfa biçimini doğrular (`TEKLIF_NO_KALIBI`). */
  no: string
  /** `?k=` bağlantı belirteci (zorunlu: belirteçsiz istek sağlayıcıya HİÇ gelmez). Günlüğe, hata iletisine ya da yanıt başlığına YAZILMAZ. */
  belirtec: string
  dil: Dil
}

/**
 * Sağlayıcı çıktısının SIKI doğrulaması: yalnız müşteri yüzü alanları geçer; maliyet, kâr, alış, iç not ve bilinmeyen her alan
 * AYIKLANIR (zod nesnesi bilinmeyen anahtarı atar), yani sağlayıcı yanlışlıkla fazladan alan verse de ekrana ve sayfa yüküne gitmez.
 * Bozuk model (sayı olmayan tutar, dolu ama çözülemeyen geçerlilik tarihi, bilinmeyen durum, eksik alan) `yok` olur.
 * `selection_context` ham kalır (görünüm kendi zod'undan geçirir).
 * SAĞLAYICI KARTININ KABUL KOŞULU: kalemler, ekler, mesajlar ve odemePlani öğeleri `z.strictObject` olmalıdır (bilinmeyen alan sızmasın).
 */
const sayi = z.number()
const metinOrNull = z.string().nullable()
const gorunumSemasi = z
  .object({
    no: z.string().min(1),
    surum: z.string().min(1),
    firma: metinOrNull,
    durum: z.enum(TEKLIF_DURUMLARI),
    para: z.enum(['TRY', 'USD', 'EUR']),
    tarih: metinOrNull,
    gecerlilik: metinOrNull,
    musteri: metinOrNull,
    tuketiciMi: z.boolean(),
    kalemler: z.array(
      z.object({
        ad: z.string(),
        aciklama: metinOrNull,
        miktar: sayi,
        fiyat: sayi.nullable(),
        iskontolar: z.array(sayi),
        tutar: sayi,
        selection_context: z.unknown().optional(),
      }),
    ),
    toplamlar: z.object({ araToplam: sayi, kdv: sayi, genel: sayi }),
    kosullar: z.partialRecord(z.enum(KOSUL_ANAHTARLARI), z.string()),
    sorumlu: metinOrNull,
    yeniSurum: z.object({ adres: z.string() }).nullable(),
    kabul: z.object({ ad: z.string(), unvan: metinOrNull, tarih: metinOrNull, tuketici: z.boolean() }).nullable(),
    iletisim: z.object({ tel: metinOrNull, eposta: metinOrNull, whatsapp: metinOrNull }).nullable(),
    imzaliDosyaAdi: metinOrNull,
    // v3 (TO3-21..23, TO3-30): isteğe bağlı GÖRÜNÜM alanları; yoksa ilgili kart çizilmez (plan, ekler) ya da boş kalır (mesajlar).
    belgeDil: z.enum(['tr', 'en']).nullable().optional(),
    odemePlani: z.array(z.object({ ad: z.string(), tarih: metinOrNull, tutar: sayi })).nullable().optional(),
    ekler: z.array(z.object({ ad: z.string() })).nullable().optional(),
    mesajlar: z.array(z.object({ yon: z.enum(['satici', 'musteri']), tarih: metinOrNull, metin: z.string() })).nullable().optional(),
  })
  .refine((g) => g.gecerlilik === null || kalanGun(g.gecerlilik, '2000-01-01') !== null, { path: ['gecerlilik'] })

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
  if (typeof girdi.belirtec !== 'string' || girdi.belirtec === '' || girdi.belirtec.length > BELIRTEC_EN_UZUN) return { tur: 'yok' }
  try {
    const ham = await saglayici.oku(girdi)
    if (ham.tur !== 'bulundu') return { tur: 'yok' }
    const sonuc = gorunumSemasi.safeParse(ham.gorunum)
    if (!sonuc.success) {
      gunluk('hata', 'teklif-okuma-model-gecersiz', { alanlar: sonuc.error.issues.map((s) => s.path.join('.')).slice(0, 5) })
      return { tur: 'yok' }
    }
    return { tur: 'bulundu', gorunum: sonuc.data }
  } catch (hata) {
    // Sunucu günlüğüne TEK satır: belirteç, numara ve hata iletisi YAZILMAZ (sır ve kişisel veri yok); yalnız hata türü.
    gunluk('hata', 'teklif-okuma-hatasi', { tur: hata instanceof Error ? hata.name : typeof hata })
    return { tur: 'yok' }
  }
}
