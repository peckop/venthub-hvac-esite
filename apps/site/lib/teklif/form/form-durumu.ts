/**
 * Teklif iste formunun durumu ve zorunlu alan denetimi (STS-45; şartname TK-9..15, 20..23, 25, 30, 35).
 *
 * NE YAPAR: formun değerlerini tipler, "gönder" anında hangi zorunlu alanın eksik olduğunu sırayla bulur (ilk eksik alana
 * kaydırma ve eksik listesi bunu kullanır). Saf TypeScript: tarayıcıya, sözlüğe ya da ağa erişmez; metin burada yazılmaz,
 * eksik alanlar sözlük ANAHTARIYLA döner (sayfa çevirir).
 *
 * KAYNAK: prototip `templates/teklif-formu/TeklifFormu.dc.html` (ZOR tablosu, 119-124) ve `_kart/form-kural.js` (metinOk, epostaOk,
 * telefonOk). Kurallar prototiple birebir: ad ve ihtiyaç metni en az 3 karakter, e-posta `x@y.zz`, telefon isteğe bağlıdır ama
 * girilmişse biçimi denetlenir (yalnız açıklama metnini değiştirir, göndermeyi durdurmaz: prototipte zorunlu listede yok).
 */

/** Yol: "Ürünü biliyorum" (a) ya da "İhtiyacımı anlatacağım" (b). Liste doluysa yol hep a'dır ve seçim sorulmaz (prototip 11-23). */
export type FormYolu = 'a' | 'b'

export type ProjeDurumu = 'var' | 'degisiklik' | 'yok'
export type ZamanSecimi = 'hemen' | '1ay' | '3ay' | 'belirsiz'
export type DonusKanali = 'eposta' | 'telefon' | 'whatsapp'
export type EvetHayir = 'evet' | 'hayir'
export type SesSiniri = 'cok-sessiz' | 'normal' | 'onemsiz' | 'bilmiyorum'

/** Prototipteki 6 rol (Chip satırı); sözlük anahtarı `ds.teklif-<rol>` karşılığı sayfada eşlenir. */
export const ROLLER = ['yapi-sahibi-son-kullanici', 'mekanik-muteahhit', 'proje-danismanlik-firmasi', 'bayi-satici', 'tesis-bina-yonetimi', 'diger'] as const
export type Rol = (typeof ROLLER)[number]

export interface FormDegerleri {
  yol: FormYolu | null
  /** Seçili sektör kimlikleri (çoklu; kimlik listesi Katalog'dan gelir). */
  sektor: string[]
  /** B yolunda ihtiyaç metni; A yolunda uygulama yeri (mekân) olarak da taşınır. */
  uygulama: string
  prj: ProjeDurumu | null
  teknik: EvetHayir | null
  debi: string
  basinc: string
  ses: SesSiniri | null
  sehir: string | null
  zaman: ZamanSecimi | null
  projeAd: string
  not: string
  montaj: EvetHayir | null
  muadil: EvetHayir | null
  siklik: 'tek' | 'duzenli' | null
  ad: string
  firma: string
  eposta: string
  tel: string
  rol: Rol | null
  kanal: DonusKanali[]
  /** Kalem başına not (sku → metin). */
  satirNotlari: Record<string, string>
}

export const BOS_FORM: FormDegerleri = {
  yol: null,
  sektor: [],
  uygulama: '',
  prj: null,
  teknik: null,
  debi: '',
  basinc: '',
  ses: null,
  sehir: null,
  zaman: null,
  projeAd: '',
  not: '',
  montaj: null,
  muadil: null,
  siklik: null,
  ad: '',
  firma: '',
  eposta: '',
  tel: '',
  rol: null,
  kanal: [],
  satirNotlari: {},
}

/** En az `n` karakterli (kenar boşlukları atılmış) metin. */
export function metinOk(x: unknown, n = 3): boolean {
  return typeof x === 'string' && x.trim().length >= n
}

export function epostaOk(x: unknown): boolean {
  return typeof x === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x.trim())
}

/** Boşluk, tire, parantez ve nokta atılır; en az 10 hane, başta tek `+` serbest. */
export function telefonOk(x: unknown): boolean {
  return typeof x === 'string' && /^\+?\d{10,}$/.test(x.replace(/[\s\-().]/g, ''))
}

/** Alan kimlikleri `data-form-alan` ile aynıdır (ilk eksik alana kaydırma bunu arar). Sıra ekran sırasıdır. */
export type EksikAlanKimligi = 'yol' | 'liste' | 'sektor' | 'uygulama' | 'prj' | 'ad' | 'eposta' | 'tel' | 'sehir' | 'kvkk'

/** Alan kimliği → eksik listesinde gösterilen adın sözlük anahtarı (prototip ZOR tablosu). */
export const EKSIK_ALAN_ANAHTARLARI: Record<EksikAlanKimligi, string> = {
  yol: 'ds.teklif-yol-soru',
  liste: 'ds.teklif-a-adim-1',
  sektor: 'ds.teklif-sektor',
  uygulama: 'tf.ihtiyac',
  prj: 'ds.teklif-projeniz-var-mi',
  ad: 'tx.e_adSoyadN',
  eposta: 'tx.e_epostaKN',
  tel: 'tx.e_telefonN',
  sehir: 'ds.teklif-sehir',
  kvkk: 'tx.e_kvkkLink',
}

export interface EksikAlan {
  id: EksikAlanKimligi
  sozlukAnahtari: string
}

export interface DenetimGirdisi {
  form: FormDegerleri
  /** Sitenin ortak teklif listesindeki ürün sayısı (A yolu için). */
  listeAdedi: number
  kvkk: boolean
}

/**
 * Zorunlu alanları ekran sırasıyla denetler (TK-35): yol seçilmediyse yalnız yol; A yolunda liste dolu olmalı; B yolunda sektör,
 * ihtiyaç metni ve proje durumu; her iki yolda ad, e-posta, şehir, KVKK. Liste doluysa yol hep a sayılır.
 */
export function eksikAlanlar({ form, listeAdedi, kvkk }: DenetimGirdisi): EksikAlan[] {
  const yol: FormYolu | null = listeAdedi > 0 ? 'a' : form.yol
  const eksik: EksikAlanKimligi[] = []
  if (yol === null) eksik.push('yol')
  else if (yol === 'a') {
    if (listeAdedi <= 0) eksik.push('liste')
  } else {
    if (form.sektor.length === 0) eksik.push('sektor')
    if (!metinOk(form.uygulama)) eksik.push('uygulama')
    if (form.prj === null) eksik.push('prj')
  }
  if (!metinOk(form.ad)) eksik.push('ad')
  if (!epostaOk(form.eposta)) eksik.push('eposta')
  // Dönüş kanalı telefon ya da WhatsApp ise telefon zorunlu ve geçerli olmalı (OPS kararı; prototipte bu bağ yoktur, telefon orada hep isteğe bağlıdır).
  if ((form.kanal.includes('telefon') || form.kanal.includes('whatsapp')) && !telefonOk(form.tel)) eksik.push('tel')
  if (!form.sehir) eksik.push('sehir')
  if (!kvkk) eksik.push('kvkk')
  return eksik.map((id) => ({ id, sozlukAnahtari: EKSIK_ALAN_ANAHTARLARI[id] }))
}

/** Gönder düğmesinin altındaki "kalan" sayısı için ("N zorunlu alan kaldı"): eksik alan adedi. */
export function kalanAdedi(girdi: DenetimGirdisi): number {
  return eksikAlanlar(girdi).length
}
