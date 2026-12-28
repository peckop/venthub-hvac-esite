/**
 * Müşteri teklif onay ekranının GÖRÜNÜM MODELİ ve saf yardımcıları (STS-52, şartname TSR-200).
 *
 * Bu dosya DURUMSUZDUR: ağ, çerez, saat ya da sözlük okumaz. Sayfa (`app/[lang]/(vitrin)/teklif/[no]/page.tsx`) modeli
 * `teklifOku()` sınırından alır ve görünüme verir; görünüm modelden başka hiçbir yerden veri çekmez (kural 2, 4).
 *
 * MÜŞTERİ YÜZÜ: model maliyet, kâr, alış fiyatı ve iç not alanını TAŞIMAZ (tipte yok; `gorunum.test.ts` kaynak taramasıyla ölçer).
 * Sağlayıcı bu alanları modele koymaz; görünüm de modelin dışından alan okumaz (TO-5).
 */
import type { SecimKaydiVerisi } from '@/components/ds/product/SecimKaydi'
import { secimBaglamiSemasi } from '@/lib/teklif/secim-baglami'
import { UYARI_ESIGI_GUN, kalanGun, type TeklifParaBirimi } from './bicim'

export { UYARI_ESIGI_GUN, bugunIso, kalanGun, paraYaz, tarihYaz } from './bicim'
export type { TeklifParaBirimi } from './bicim'

/**
 * Belge durumları: prototipteki `bl.d-*` sözlük anahtarlarının kümesi (TO3-18). `kismi_siparis`, `is_emrine_dondu` ve `iptal` prototipte
 * müşteri sayfasına gelebilir (TO3-18, matris KSP / İES / İPT): kabul kutusu DEĞİL, kapalı kutu çıkarırlar (`kararDurumu.kabul` yalnız
 * `kabul` ve `siparise_dondu`). Durum geçişlerinin kaynağı `src/lib/quotes/quoteStatusMachine.ts`'tir; bu liste yalnız müşteri yüzünün okuyabildiği kümedir.
 */
export const TEKLIF_DURUMLARI = ['taslak', 'onay_bekliyor', 'gonderildi', 'kabul', 'kismi_siparis', 'siparise_dondu', 'is_emrine_dondu', 'kayip', 'iptal', 'suresi_doldu', 'eski_surum'] as const
export type TeklifDurumu = (typeof TEKLIF_DURUMLARI)[number]

/** Koşul satırları ve sırası (TO-7): yalnız doldurulanlar çizilir. */
export const KOSUL_ANAHTARLARI = ['odeme', 'teslim', 'garanti', 'montaj', 'kur', 'genel'] as const
export type KosulAnahtari = (typeof KOSUL_ANAHTARLARI)[number]

export interface TeklifOnayKalemi {
  ad: string
  /** Kalem açıklaması; yoksa null. */
  aciklama: string | null
  miktar: number
  /** Birim satış fiyatı; fiyatsız kalemde null (TO-5: hücre boş). */
  fiyat: number | null
  /** İskonto yüzdeleri (0'dan büyükler yazılır): `[10, 5]` → "%10 + %5". */
  iskontolar: readonly number[]
  /** Kalemin NET tutarı (iskonto düşülmüş). */
  tutar: number
  /**
   * Kalemde saklanan seçim kaydı (`venthub_quote_items.selection_context`, jsonb). HAM gelir: görünüm zod'dan geçirir
   * (`secimKaydiCoz`), geçmeyen ya da "girilmedi" kayıt için hiçbir şey çizilmez (TO-27).
   */
  selection_context?: unknown
}

export interface TeklifOnayToplamlari {
  araToplam: number
  kdv: number
  genel: number
}

export interface TeklifOnayKabulu {
  ad: string
  unvan: string | null
  /** Kabul tarihi (ISO, gün hassasiyeti yeter). */
  tarih: string | null
  /** Kabul eden tüketici ise özet metni ön bilgilendirme ve sözleşmeyi de anar (`mo.kopya-tuketici`). */
  tuketici: boolean
}

export interface TeklifOnayIletisimi {
  tel: string | null
  eposta: string | null
  /** WhatsApp numarası (kiracı ayarı); kodda ya da testte örnek dışında numara taşınmaz. */
  whatsapp: string | null
}

/** Ödeme planı satırı (TO3-21): ad, tarih (yoksa null) ve tutar (teklif para biriminde). */
export interface TeklifOnayOdemeSatiri {
  ad: string
  tarih: string | null
  tutar: number
}

/** Müşteriye açık ek dosyası (TO3-22): yalnız ad; dosyalar satıcıdan ayrıca iletilir (`mo.ek-not`). */
export interface TeklifOnayEki {
  ad: string
}

/** Mesaj geçmişi satırı (TO3-23): kim yazdı, tarih ve metin. */
export interface TeklifOnayMesaji {
  yon: 'satici' | 'musteri'
  tarih: string | null
  metin: string
}

export interface TeklifOnayGorunumu {
  /** Teklif numarası (örn. `TK-2026-0001`); `bl.tur-teklif` ile "Teklif · {no}" olur. */
  no: string
  /** Belge sürüm damgası (sürüm numarası ya da güncellenme damgası); kabul, istek ve ret çağrısıyla sunucuya gider (`eylemler.ts`). */
  surum: string
  /** Firma (kiracı) adı; yoksa null ve portal başlığında boş kalır (TO-1). */
  firma: string | null
  durum: TeklifDurumu
  para: TeklifParaBirimi
  /** Teklif tarihi (ISO `YYYY-MM-DD`). */
  tarih: string | null
  /** Geçerlilik son günü (ISO `YYYY-MM-DD`). */
  gecerlilik: string | null
  /** Müşteri (cari) adı; cari yoksa null (TO-3: hücre çizilmez). */
  musteri: string | null
  /** Alıcı tüketici mi (carisiz ya da şahıs cari): tüketici onayları ve cayma notu yalnız o zaman, satış kipi açıkken (TO-13). */
  tuketiciMi: boolean
  kalemler: readonly TeklifOnayKalemi[]
  toplamlar: TeklifOnayToplamlari
  kosullar: Readonly<Partial<Record<KosulAnahtari, string>>>
  /** Satış sorumlusu adı; atanmamışsa null (TO-8). */
  sorumlu: string | null
  /** Eski sürümün yerine geçen güncel (gönderilmiş) sürümün adresi; zincirde yoksa null (TO-19). */
  yeniSurum: { adres: string } | null
  /** Kabul kaydı; yalnız kabul edilmiş teklifte dolu (TO-17). */
  kabul: TeklifOnayKabulu | null
  iletisim: TeklifOnayIletisimi | null
  /** Yüklenmiş imzalı dosyanın adı (TO-23). */
  imzaliDosyaAdi: string | null
  /**
   * Teklifin belge dili (S-7, TO3-30): prototipte sayfa dili teklifin `belgeDil`'inden gelir ve rota dilini EZER; verilirse sayfa metni,
   * belge ve kök etiketin `lang` değeri buna uyar. Yoksa rota dili geçerlidir.
   */
  belgeDil?: 'tr' | 'en' | null | undefined
  /** Ödeme planı (S-1): yoksa ya da boşsa kart ÇİZİLMEZ (prototip `planVar`). */
  odemePlani?: readonly TeklifOnayOdemeSatiri[] | null | undefined
  /** Müşteriye açık ekler (S-1): yoksa ya da boşsa kart ÇİZİLMEZ (prototip `ekVar`). */
  ekler?: readonly TeklifOnayEki[] | null | undefined
  /** Mesaj geçmişi (TO3-23); yoksa liste boştur, kart yine çizilir. */
  mesajlar?: readonly TeklifOnayMesaji[] | null | undefined
}

export interface KararDurumu {
  /** Müşteri işlem yapabilir: gönderilmiş ve süresi dolmamış (TO-11). */
  islem: boolean
  /** Kabul edilmiş (kabul ya da siparişe dönmüş) (TO-17). */
  kabul: boolean
  /** İşlem almıyor: ne işlem bekliyor ne kabul edilmiş (TO-18, TO-19). */
  kapali: boolean
  /** Eski sürüm (kapalı kutusunda yeni sürüm başlığı). */
  eskiSurum: boolean
  /** Kalan gün; geçerlilik yoksa null. */
  gun: number | null
  /** Süre dolmuş (kalan gün < 0). */
  bitti: boolean
  /** Uyarı bandı: kabul edilmemiş ve (süre dolmuş ya da kalan gün ≤ eşik) (TO-10). */
  uyari: boolean
}

/**
 * Kalemler ve toplamlar birbirini tutuyor mu (STS-105 K2): kalem tutarları toplamı ara toplama, ara toplam + KDV genel toplama eşit olmalı.
 * Tolerans kalem sayısı kadar kuruştur (kalem başı yuvarlama; belge toplamıyla aynı kural). Kalem listesi ya da toplamlar verilmemişse
 * denetlenecek bir şey yoktur (true). Sayılar sonlu değilse tutmuyor sayılır (genel toplam zaten ayrıca denetlenir).
 */
export function toplamlarTutuyor(toplamlar: TeklifOnayToplamlari | undefined, kalemler: ReadonlyArray<Pick<TeklifOnayKalemi, 'tutar'>> | undefined): boolean {
  if (toplamlar === undefined || kalemler === undefined) return true
  const { araToplam, kdv, genel } = toplamlar
  if (![araToplam, kdv, genel].every(Number.isFinite)) return false
  const kurus = (x: number) => Math.round(x * 100)
  const tolerans = Math.max(1, kalemler.length)
  const kalemKurus = kalemler.reduce((t, k) => t + kurus(k.tutar), 0)
  if (!Number.isFinite(kalemKurus)) return false
  return Math.abs(kalemKurus - kurus(araToplam)) <= tolerans && Math.abs(kurus(araToplam) + kurus(kdv) - kurus(genel)) <= tolerans
}

/**
 * Karar durumu. SAĞLAM SINIR: genel toplam sonlu bir sayı değilse (`toplamlar` verilmişse) ya da geçerlilik tarihi DOLU ama çözülemiyorsa
 * müşteri işlem yapamaz (`islem` false, kutu kapalı): bozuk bir belge üzerinde kabul düğmesi açılmaz.
 */
export function kararDurumu(
  g: Pick<TeklifOnayGorunumu, 'durum' | 'gecerlilik'> & { toplamlar?: TeklifOnayToplamlari; kalemler?: ReadonlyArray<Pick<TeklifOnayKalemi, 'tutar'>> },
  bugun: string,
): KararDurumu {
  const gun = kalanGun(g.gecerlilik, bugun)
  const bitti = gun !== null && gun < 0
  const kabul = g.durum === 'kabul' || g.durum === 'siparise_dondu'
  const saglam = (g.toplamlar === undefined || Number.isFinite(g.toplamlar.genel)) && (g.gecerlilik === null || gun !== null) && toplamlarTutuyor(g.toplamlar, g.kalemler)
  const islem = g.durum === 'gonderildi' && !bitti && saglam
  return {
    islem,
    kabul,
    kapali: !islem && !kabul,
    eskiSurum: g.durum === 'eski_surum',
    gun,
    bitti,
    uyari: !kabul && (bitti || (gun !== null && gun <= UYARI_ESIGI_GUN)),
  }
}

/**
 * Kalemin seçim kaydını DS `SecimKaydi` verisine çevirir (TO-27). Zod'dan geçmeyen (bozuk, eksik, bilinmeyen anahtarlı) ve
 * "girilmedi" kayıt için null döner: çağıran satır açmaz, hiçbir şey çizilmez. Fiyat taşımaz (şema sıkı: fiyat alanı zaten reddedilir).
 */
export function secimKaydiCoz(ham: unknown): SecimKaydiVerisi | null {
  if (ham === undefined || ham === null) return null
  const sonuc = secimBaglamiSemasi.safeParse(ham)
  if (!sonuc.success || sonuc.data.yontem === 'girilmedi') return null
  const { yontem, debiM3h, basincPa, kademe, calismaNoktasi, hukum } = sonuc.data
  return { yontem, debiM3h, basincPa, kademe, calismaNoktasi, hukum }
}
