/**
 * Panel › Satış › Teklifler durum eşlemesi (STS-141; şartname SATIS-teklifler-liste-esleme, bölüm C). Prototip 12 durumlu bir makine çizer; canlı
 * `venthub_quotes.status` CHECK'i 9 değerdir. Eşleme TEK yerde durur: ekran ve CSV buradan okur, koda ikinci bir durum listesi yazılmaz.
 *
 * Canlıda karşılığı OLMAYAN üç durum (onay bekliyor, kısmen siparişte, iş emrine döndü) ekranda prototipteki yerinde kalır ve Durumlar bloğunda sayısı 0'dır
 * (OPS kararı 3): hiçbir canlı değer onlara eşlenmez, kimse bu durumda görünmez; "Onay bekliyor" hızlı görünümü ve sayacı ise gerçek veride sayısız ve kapalıdır
 * ("Henüz açık değil", `HIZLI_KAPALI`), "0 / Bekleyen yok" yalnız ölçüm örneğinde gösterilir.
 */

/** Canlı CHECK değerleri (`venthub_quotes_status_check`). */
export const CANLI_DURUMLAR = ['draft', 'requested', 'quoted', 'accepted', 'rejected', 'expired', 'cancelled', 'superseded', 'converted'] as const
export type CanliDurum = (typeof CANLI_DURUMLAR)[number]

/** Ekranda çizilen durumlar (prototip `bl.d-*` kodları), prototipteki sırayla. */
export const UI_DURUMLARI = [
  'talep',
  'taslak',
  'onay_bekliyor',
  'gonderildi',
  'kabul',
  'kismi_siparis',
  'is_emrine_dondu',
  'siparise_dondu',
  'kayip',
  'iptal',
  'suresi_doldu',
  'eski_surum',
] as const
export type UiDurum = (typeof UI_DURUMLARI)[number]

const ESLEME: Readonly<Record<CanliDurum, UiDurum>> = {
  requested: 'talep',
  draft: 'taslak',
  quoted: 'gonderildi',
  accepted: 'kabul',
  converted: 'siparise_dondu',
  rejected: 'kayip',
  cancelled: 'iptal',
  expired: 'suresi_doldu',
  superseded: 'eski_surum',
}

export const CANLI_KARSILIGI_OLMAYAN: readonly UiDurum[] = ['onay_bekliyor', 'kismi_siparis', 'is_emrine_dondu']

/** Canlı değer → ekran durumu; tanınmayan değer `null` (okuma bütün sonucu bozuk sayar). */
export function durumCoz(canli: unknown): UiDurum | null {
  return typeof canli === 'string' && Object.hasOwn(ESLEME, canli) ? ESLEME[canli as CanliDurum] : null
}

/**
 * Sözlük anahtarı (üretilmiş sözlükte hazır: `bl.d-*`; kayıp = "Reddedildi", eşleme belgesi C). "İş emrine döndü" üretilmiş sözlükte YOKTUR
 * (prototipte de adı yoktu); canlıda hiç oluşmayan bu durumun adı yerel `tkl.d-is_emrine_dondu` anahtarındadır.
 */
export function durumAnahtari(d: UiDurum): string {
  return d === 'is_emrine_dondu' ? 'tkl.d-is_emrine_dondu' : `bl.d-${d}`
}

export type DurumSinifi = 'nesnel' | 'hukum' | 'soluk' | 'tehlike'

const BEKLEYEN: readonly UiDurum[] = ['talep', 'onay_bekliyor', 'gonderildi']
const TAMAM: readonly UiDurum[] = ['kabul', 'kismi_siparis', 'siparise_dondu', 'is_emrine_dondu']
const EDILGEN: readonly UiDurum[] = ['iptal', 'kayip', 'suresi_doldu', 'eski_surum']

/** Rozet sınıfı (prototip `durumSinif`, belge.js:171-172 aileleri): edilgen soluk, bekleyen ve tamamlanan vurgulu, taslak nesnel. */
export function durumSinifi(d: UiDurum): DurumSinifi {
  if (EDILGEN.includes(d)) return 'soluk'
  return BEKLEYEN.includes(d) || TAMAM.includes(d) ? 'hukum' : 'nesnel'
}

/**
 * Durum ROZETİNİN adı (prototip belge.js `durumAd`: `DURUM_AILE.tamam` durumlarında başta "✓ "): kabul, kısmen siparişte, siparişe döndü, iş emrine döndü.
 * Yalnız rozet çizen yerlerde (tablo, hızlı bakış, Kart/Pano) kullanılır; süzgeç etiketi, arama metni, alt yazı ve CSV düz ad (`durumAnahtari`) kalır.
 */
export function durumRozetAdi(d: UiDurum, M: (anahtar: string) => string): string {
  return `${TAMAM.includes(d) ? '✓ ' : ''}${M(durumAnahtari(d))}`
}

/**
 * Pano sütun başı simgesinin ADI (prototip belge.js 177-179: `durumGorunum(d).simge` = `DURUM_SIMGE[DURUM_RENK[d]]`). Ad, kalıbın `venthub-ui-<ad>-22.svg` dosya adının ortasıdır
 * (`DataTablePanoSutun.simge`; kalıp `window.__vhSimgeKok` + ad ile adresler). Siparişle ilgili üç durum (kısmen siparişte, siparişe döndü, iş emrine döndü) aynı simgeyi paylaşır,
 * iptal ve reddedildi de (prototipte renk ailesi başına tek simge).
 */
const SIMGE: Readonly<Record<UiDurum, string>> = {
  talep: 'teklif-iste',
  taslak: 'duzenle',
  onay_bekliyor: 'uyari',
  gonderildi: 'ileri',
  kabul: 'onay',
  kismi_siparis: 'kilit',
  siparise_dondu: 'kilit',
  is_emrine_dondu: 'kilit',
  kayip: 'kaldir',
  iptal: 'kaldir',
  suresi_doldu: 'uyari',
  eski_surum: 'geri',
}

export function durumSimgesi(d: UiDurum): string {
  return SIMGE[d]
}

/** Açık sayılan durumlar (prototip `ACIK`): taslak, onay bekliyor, gönderildi, kabul. */
export const ACIK_DURUMLAR: readonly UiDurum[] = ['taslak', 'onay_bekliyor', 'gonderildi', 'kabul']
/** Geçerliliği işleyen durumlar (prototip `dolacak`). */
export const GECERLILIK_ISLEYEN: readonly UiDurum[] = ['taslak', 'onay_bekliyor', 'gonderildi']
/** Kazanılan: kabul, siparişe döndü, iş emrine döndü (kümeler belge.js:283). */
export const KAZANILAN: readonly UiDurum[] = ['kabul', 'siparise_dondu', 'is_emrine_dondu']
/** Kaybedilen: kayıp (canlıda reddedildi) ve süresi dolan (belge.js:284). */
export const KAYBEDILEN: readonly UiDurum[] = ['kayip', 'suresi_doldu']

/** Süzgeç ve sütun sırası: eski sürüm listede hiç çizilmez (prototip `durL`). */
export const LISTE_DURUMLARI: readonly UiDurum[] = UI_DURUMLARI.filter((d) => d !== 'eski_surum')
