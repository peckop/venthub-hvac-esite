/**
 * Destek adresinin ön seçimi (TSR-162, şartname J): `?konu=belge[&belge=foy,cad]`. SAF işlev: istemci dosyası bunu içe alır, bu yüzden
 * `i18n/` içe almaz (sözlük istemci paketine sızmaz); geçerli kimlik listelerini çağıran verir. Ham değer hiçbir yere yazılmaz:
 * yalnız izinli listedeki kimlikler geri döner, gerisi sessizce atılır.
 */
export const KONU_EN_UZUN = 16
export const BELGE_EN_UZUN = 64
export const BELGE_EN_COK = 5
/** Belge türü ek alanının kimliği (`destek-belge.ts` alanı bu kimlikle üretir, form bu kimliğe ön dolar). */
export const BELGE_EK_KIMLIGI = 'belge'

export interface DestekIstegi {
  /** Bilinen konu kimliği ya da `null` (varsayılan konu kalır). */
  konu: string | null
  /** Yalnız `konu=belge` iken dolu; izinli, tekrarsız, adres sırasında, en çok 5. */
  belge: string[]
}

/** `URLSearchParams` benzeri okuyucu (`useSearchParams()` ve sahte test nesnesi aynı biçimde geçer). */
export interface IstekOkuyucu {
  get(ad: string): string | null
}

/** Bağlam kutusunun adres değerleri (`?siparis=`, `?model=`; prototipte modelden ve siparişten açılış): kısa, düz kimlik karakterleri. */
export const BAGLAM_EN_UZUN = 40
const BAGLAM_KALIBI = /^[A-Za-z0-9][A-Za-z0-9._\-/#]*$/

export interface DestekBaglami {
  /** Sipariş numarası (ham, doğrulanmış) ya da `null`. */
  siparis: string | null
  /** Model kodu (SKU; ham, doğrulanmış) ya da `null`. */
  model: string | null
}

/** Sipariş numarası yalnız harf, rakam ve tire taşır (metin olarak gösterilir, siparişi sorgulamaz). */
const SIPARIS_KALIBI = /^[A-Za-z0-9][A-Za-z0-9-]*$/

const baglamDegeri = (ham: string | null | undefined, kalip: RegExp): string | null => {
  const d = ham?.trim() ?? ''
  return d !== '' && d.length <= BAGLAM_EN_UZUN && kalip.test(d) ? d : null
}

/**
 * "Soruya eklenecek" kutusunun adres kaynağı: `?siparis=` ve `?model=`. Biçimi bozuk, uzun ya da başka karakter taşıyan değer
 * SESSİZCE atılır (kutuya ham girdi basılmaz); ad çözümü (SKU → ürün adı) çağıranın işidir.
 */
export function destekBaglaminiOku(okuyucu: IstekOkuyucu | null | undefined): DestekBaglami {
  return { siparis: baglamDegeri(okuyucu?.get('siparis'), SIPARIS_KALIBI), model: baglamDegeri(okuyucu?.get('model'), BAGLAM_KALIBI) }
}

export function destekIstegiOku(okuyucu: IstekOkuyucu | null | undefined, konular: readonly string[], belgeTurleri: readonly string[]): DestekIstegi {
  const hamKonu = okuyucu?.get('konu') ?? null
  const konu = hamKonu !== null && hamKonu.length <= KONU_EN_UZUN && konular.includes(hamKonu) ? hamKonu : null
  if (konu !== 'belge') return { konu, belge: [] }
  const ham = okuyucu?.get('belge') ?? ''
  const kesik = ham.length > BELGE_EN_UZUN
  let parcalar = ham.slice(0, BELGE_EN_UZUN).split(',')
  // Sınırda kesilen son parça başka bir kimliğin öneki olabilir (`cad` ← `cadx...`): virgülde bitmiyorsa atılır.
  if (kesik && ham.charAt(BELGE_EN_UZUN) !== ',') parcalar = parcalar.slice(0, -1)
  const belge: string[] = []
  for (const p of parcalar) {
    if (belgeTurleri.includes(p) && !belge.includes(p)) belge.push(p)
    if (belge.length >= BELGE_EN_COK) break
  }
  return { konu, belge }
}
