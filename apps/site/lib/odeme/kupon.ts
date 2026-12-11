/**
 * Kupon uygulama, İSTEMCİ ayağı (STS-7 PR-1; eski karşılığı src/hooks/useCheckoutCoupon.ts).
 *
 * NE YAPAR: `apply-coupon` ucuna gidecek isteği kurar ve ucun yanıtını (HTTP durumu + gövde) sonuca çevirir. SAF işlevlerdir:
 * ağ yok. Çağrıyı yapan taraf (Dalga 3 / Sepet-Ödeme ekranı) yanıtın `status` ve gövdesini verir; `fetch` ya da başka taşıyıcı
 * burada seçilmez. Uç, red sebeplerini 400/404/500 gövdelerinde de taşıdığı için çözücü HTTP durumunu ayrıca alır.
 *
 * SÖZLEŞME: istek ve okunan yanıt alanları ortak şemaya (src/lib/sozlesme/edgeSozlesmeleri.ts) bağlıdır. Bu dosya kök src'yi
 * import ETMEZ; bağ testtedir (kupon.sozlesme.test.ts, INV-SOZLESME-KUPON-2). Çözücü YALNIZ şemadaki yanıt alanlarını
 * (`valid`, `reason`, `discount_amount`, `normalized_code`) ve altyapı reddinin `error` alanını okur; `details` (iç hatada ham
 * istisna metni) bilerek OKUNMAZ ve sonuca girmez; `final_total` da okunmaz (aşağıdaki not).
 *
 * BAŞARI YALNIZ `valid === true` İLE VE 2xx İLE (eski davranış: `!resp.ok || !json.valid` = başarısız). Eskiden `valid:true` ama
 * indirimi olmayan yanıt "0 TL'lik kupon uygulandı" olurdu; artık güvenilmez indirim altyapı hatasıdır.
 *
 * TUTAR OTORİTESİ: `apply-coupon` indirimi İSTEMCİNİN verdiği ara toplamdan hesaplar (sunucu sepeti doğrulamaz) ve
 * `iyzico-payment` bugün kupon indirimini tahsil tutarına YANSITMAZ (`coupon_discount: 0`; kod yalnız kaydedilir). Yani bu
 * modülün döndürdüğü `indirim` GÖSTERİM bilgisidir, ödeme tutarının otoritesi DEĞİLDİR; ödemeye `couponCode` olarak gider
 * (odeme-istegi.ts). Kuponlu tahsilat tutarı ayrı bir karardır (rapora yazıldı).
 *
 * KULLANICI METNİ: bu modül i18n'e erişmez. Her red sebebi ve altyapı hatası bir sözlük ANAHTARINA eşlenir
 * (`kupon.red.<sebep>`, `kupon.altyapi.<hata>`); metinleri Dalga 3 / I18N yazar. Eskiden ham `json.error` kullanıcıya
 * toast olarak basılıyordu.
 */

export const KUPON_UCU = 'apply-coupon'

/** Eski ve uç davranışı: kırpılmış kod en az bu kadar karakter olmalı (uç `code.length < 3` → invalid_code). */
export const KUPON_KOD_EN_AZ = 3

/** `valid:false` yanıtının `reason` değerleri (testle ortak şemaya bağlı). */
export const KUPON_RED_SEBEPLERI = [
  'invalid_code',
  'invalid_subtotal',
  'db_error',
  'not_found',
  'not_applicable',
  'zero_discount',
  'internal',
] as const
export type KuponRedSebebi = (typeof KUPON_RED_SEBEPLERI)[number]

/** Altyapı reddi (`{error}` gövdesi; `valid` yok): CORS, yöntem, içerik tipi, boyut, hız, ortam (testle ortak şemaya bağlı). */
export const KUPON_ALTYAPI_HATALARI = [
  'forbidden_origin',
  'method_not_allowed',
  'unsupported_media_type',
  'payload_too_large',
  'rate_limited',
  'missing_env',
] as const
export type KuponAltyapiHatasi = (typeof KUPON_ALTYAPI_HATALARI)[number]

/** Red sebebi → sözlük anahtarı. `Record` olduğu için şemaya yeni değer eklenip burası unutulursa derleme kırılır (test de ölçer). */
export const KUPON_RED_ANAHTARLARI: Record<KuponRedSebebi, string> = {
  invalid_code: 'kupon.red.invalid_code',
  invalid_subtotal: 'kupon.red.invalid_subtotal',
  db_error: 'kupon.red.db_error',
  not_found: 'kupon.red.not_found',
  not_applicable: 'kupon.red.not_applicable',
  zero_discount: 'kupon.red.zero_discount',
  internal: 'kupon.red.internal',
}

/** Altyapı hatası → sözlük anahtarı. */
export const KUPON_ALTYAPI_ANAHTARLARI: Record<KuponAltyapiHatasi, string> = {
  forbidden_origin: 'kupon.altyapi.forbidden_origin',
  method_not_allowed: 'kupon.altyapi.method_not_allowed',
  unsupported_media_type: 'kupon.altyapi.unsupported_media_type',
  payload_too_large: 'kupon.altyapi.payload_too_large',
  rate_limited: 'kupon.altyapi.rate_limited',
  missing_env: 'kupon.altyapi.missing_env',
}

/** Uç şemada olmayan bir `reason` döndürürse (ya da hiç döndürmezse) ham değer kullanıcıya sızmaz: bu anahtara iner. */
export const KUPON_RED_BILINMEYEN_ANAHTARI = 'kupon.red.bilinmiyor'
/** Gövde tanınmıyorsa ya da altyapı kodu şemada yoksa bu anahtara iner. */
export const KUPON_ALTYAPI_BILINMEYEN_ANAHTARI = 'kupon.altyapi.bilinmiyor'

/** `apply-coupon` istek gövdesi. Anahtarlar KUPON_ISTEGI_ALANLARI ile birebir aynı olmak zorundadır (testle bağlı). */
export type KuponIstegiGovdesi = { code: string; subtotal: number }

export type KuponIstegiSonucu =
  | { tur: 'hazir'; govde: KuponIstegiGovdesi }
  | { tur: 'reddedildi'; sebep: 'invalid_code' | 'invalid_subtotal'; sozlukAnahtari: string }

export type KuponSonucu =
  | { tur: 'gecerli'; kod: string; indirim: number }
  | { tur: 'reddedildi'; sebep: KuponRedSebebi | 'bilinmiyor'; sozlukAnahtari: string }
  | { tur: 'altyapi'; hata: KuponAltyapiHatasi | 'bilinmiyor'; sozlukAnahtari: string }

/**
 * İsteği kurar. Uçun iki yerel doğrulaması burada da yapılır (kısa kod, geçersiz ara toplam): ağa çıkmadan aynı sebep adıyla
 * döner; uç yine de doğrular (istemci kapısı güvenlik değil, hız ve hız-limiti tasarrufudur).
 */
export function kuponIstegiKur(kod: string, araToplam: number): KuponIstegiSonucu {
  const temiz = kod.trim()
  if (temiz.length < KUPON_KOD_EN_AZ) {
    return { tur: 'reddedildi', sebep: 'invalid_code', sozlukAnahtari: KUPON_RED_ANAHTARLARI.invalid_code }
  }
  if (!Number.isFinite(araToplam) || araToplam <= 0) {
    return { tur: 'reddedildi', sebep: 'invalid_subtotal', sozlukAnahtari: KUPON_RED_ANAHTARLARI.invalid_subtotal }
  }
  return { tur: 'hazir', govde: { code: temiz, subtotal: araToplam } }
}

function redSebebiMi(ham: unknown): ham is KuponRedSebebi {
  return typeof ham === 'string' && (KUPON_RED_SEBEPLERI as readonly string[]).includes(ham)
}

function altyapiHatasiMi(ham: unknown): ham is KuponAltyapiHatasi {
  return typeof ham === 'string' && (KUPON_ALTYAPI_HATALARI as readonly string[]).includes(ham)
}

function altyapiSonucu(hata: KuponAltyapiHatasi | 'bilinmiyor'): KuponSonucu {
  return {
    tur: 'altyapi',
    hata,
    sozlukAnahtari: hata === 'bilinmiyor' ? KUPON_ALTYAPI_BILINMEYEN_ANAHTARI : KUPON_ALTYAPI_ANAHTARLARI[hata],
  }
}

/**
 * Yanıtı çözer. `durum` HTTP durum kodu, `govde` ayrıştırılmış JSON (ayrıştırılamadıysa çağıran `undefined`/`{}` verir:
 * tanınmayan gövde altyapı hatasıdır, ASLA "uygulandı" değildir). `girilenKod` kullanıcının yazdığı koddur; uç
 * `normalized_code` döndürmezse o kullanılır (eski davranış).
 */
export function kuponYanitiCoz(durum: number, govde: unknown, girilenKod: string): KuponSonucu {
  if (govde === null || typeof govde !== 'object') return altyapiSonucu('bilinmiyor')

  const gecerli: unknown = Reflect.get(govde, 'valid')

  if (gecerli === true) {
    const basarili = durum >= 200 && durum < 300
    const indirim: unknown = Reflect.get(govde, 'discount_amount')
    if (!basarili || typeof indirim !== 'number' || !Number.isFinite(indirim) || indirim <= 0) {
      return altyapiSonucu('bilinmiyor')
    }
    const normal: unknown = Reflect.get(govde, 'normalized_code')
    return { tur: 'gecerli', kod: typeof normal === 'string' && normal !== '' ? normal : girilenKod, indirim }
  }

  if (gecerli === false) {
    const sebep: unknown = Reflect.get(govde, 'reason')
    if (redSebebiMi(sebep)) return { tur: 'reddedildi', sebep, sozlukAnahtari: KUPON_RED_ANAHTARLARI[sebep] }
    return { tur: 'reddedildi', sebep: 'bilinmiyor', sozlukAnahtari: KUPON_RED_BILINMEYEN_ANAHTARI }
  }

  const altyapi: unknown = Reflect.get(govde, 'error')
  return altyapiSonucu(altyapiHatasiMi(altyapi) ? altyapi : 'bilinmiyor')
}
