import { alanYazilabilirMi, type UrunKarti, type UrunKaynagi } from './kart-tipleri'
import { teslimMetniniOku } from './teslim-gun'
import type { UrunDurumu } from './tipler'
import type { YeniSeriGirdisi } from './yeni-seri-tipleri'
import { SINIRLAR, type AlanHatasi } from './yazma-tipleri'

/**
 * Ürün kartı form modeli (TSR-260 PR2; UK-4, VB-8, VB-23, HL-7): SAF işlevler. Form değeri metindir; sunucuya yalnız DEĞİŞEN alanlar, tipli olarak gider.
 *  - UnoPIM kaynaklı üründe yalnız durum, teklif_modu, kdv_orani karşılaştırılır ve gönderilir (başka alan bu modülden çıkamaz).
 *  - `ekstra` (maddeler) BÜTÜN dizidir: değişmediyse hiç gönderilmez, değiştiyse tam dizi gider; tanınmayan biçimdeki değer ASLA gönderilmez.
 *  - Teknik değer yalnız mevcut anahtarlar için ve yalnız düz sayı, `[sayı, birim]`, metin, `true` biçimleri için düzenlenir; boşaltılan anahtar `null` (siler).
 *  - `hiz_profili`, `isi_egrisi`, `sku` (güncellemede), `kaynak`, `tenant_id`, `id`, `updated_at` bu modülde HİÇ yoktur. `aile_id` yalnız elle eklenen üründe ve yalnız seri DEĞİŞTİYSE gider (URN-430).
 */

export type TeknikTuru = 'sayi' | 'sayi-birim' | 'metin' | 'evet' | 'salt'

export interface TeknikAlani {
  anahtar: string
  tur: TeknikTuru
  birim: string | null
}

export interface FormDegeri {
  adTr: string
  adEn: string
  kisaTr: string
  kisaEn: string
  /** Yalnız yeni ürün: model kodu = SKU. */
  kod: string
  /** Yalnız yeni ürün: seri kimliği. */
  aileId: string
  /** Satır başına bir madde. */
  maddeler: string
  durum: UrunDurumu
  teklifModu: boolean
  kdv: string
  /** Teslim günü metni (URN-409): boş = belirtilmemiş (NULL); 0-365 tam sayı. */
  teslim: string
  /** Anahtar → metin gösterimi (`evet` türünde 'true' / 'false'). */
  teknik: Record<string, string>
  /** Yalnız yeni ürün, URN-409: Seri seçicisinde "+ Yeni seri" seçili; açıksa `seriAd`, `turId`, `markaId` kullanılır ve `aileId` istenmez (sunucu seriyi açıp kimliğini koyar). */
  yeniSeri: boolean
  seriAd: string
  /** Tür = yayında yaprak kategorinin kimliği (`katalog_kategori.id`). */
  turId: string
  markaId: string
  /** "+ Yeni marka" seçili: `yeniMarkaAd` kullanılır, `markaId` yok sayılır (RPC ikisini birlikte kabul etmez). Yalnız "+ Yeni seri" açıkken anlamlıdır. */
  yeniMarka: boolean
  yeniMarkaAd: string
  /** Seri tanıtımı (`aciklama_tr`, en çok 4000 karakter). Seri kapak fotoğrafı yoktur (kapalı). */
  seriAciklama: string
}

/** `katalog_seri_ekle` sınırları (marka adı 120, açıklama 4000). */
const MARKA_AD_EN_COK = 120
const SERI_ACIKLAMA_EN_COK = 4000

export type Hatalar = Record<string, AlanHatasi>

const sayiMi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

/** `[sayı, birim]` biçimi: iki eleman, ilki sonlu sayı, ikincisi boş olmayan metin. Form ve içe aktarma yazımı AYNI koşulu kullanır. */
export const sayiBirimMi = (ham: unknown): ham is readonly [number, string] => Array.isArray(ham) && ham.length === 2 && sayiMi(ham[0]) && typeof ham[1] === 'string' && ham[1].trim() !== ''

export function teknikAlanlari(kart: UrunKarti | null): TeknikAlani[] {
  if (kart === null) return []
  return kart.teknik.map((s): TeknikAlani => {
    const ham = s.ham
    if (sayiMi(ham)) return { anahtar: s.anahtar, tur: 'sayi', birim: null }
    if (sayiBirimMi(ham)) return { anahtar: s.anahtar, tur: 'sayi-birim', birim: ham[1].trim() }
    if (typeof ham === 'string' && ham.trim() !== '') return { anahtar: s.anahtar, tur: 'metin', birim: null }
    if (ham === true) return { anahtar: s.anahtar, tur: 'evet', birim: null }
    return { anahtar: s.anahtar, tur: 'salt', birim: null }
  })
}

const sayiYaz = (n: number, dil: 'tr' | 'en'): string => (dil === 'tr' ? String(n).replace('.', ',') : String(n))

/** Metin → sayı: yalnız `12`, `12,5`, `12.5`; boşluk, harf, binlik ayracı reddedilir. */
export function sayiOku(metin: string): number | null {
  const m = metin.trim().replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(m)) return null
  const n = Number(m)
  return Number.isFinite(n) ? n : null
}

/**
 * Kayıtlı kartın (ya da yeni ürünün boş) form değeri. `ilkAd` yalnız yeni üründe anlamlıdır (UK-19: `?ad=` ile açılınca model adı dolu gelir; teklifin hızlı
 * ekleme kutusundan yazılan ad). Kayıtlı kartta yok sayılır.
 */
export function tabanDegeri(kart: UrunKarti | null, dil: 'tr' | 'en', ilkAd: string | null = null): FormDegeri {
  if (kart === null) {
    return { adTr: ilkAd ?? '', adEn: '', kisaTr: '', kisaEn: '', kod: '', aileId: '', maddeler: '', durum: 'taslak', teklifModu: false, kdv: sayiYaz(20, dil), teslim: '', teknik: {}, yeniSeri: false, seriAd: '', turId: '', markaId: '', yeniMarka: false, yeniMarkaAd: '', seriAciklama: '' }
  }
  const teknik: Record<string, string> = {}
  for (const s of kart.teknik) {
    const ham = s.ham
    if (sayiMi(ham)) teknik[s.anahtar] = sayiYaz(ham, dil)
    else if (Array.isArray(ham) && sayiMi(ham[0])) teknik[s.anahtar] = sayiYaz(ham[0], dil)
    else if (typeof ham === 'string') teknik[s.anahtar] = ham.trim()
    else if (ham === true) teknik[s.anahtar] = 'true'
    else teknik[s.anahtar] = ''
  }
  return {
    adTr: kart.adTr,
    adEn: kart.adEn ?? '',
    kisaTr: kart.kisaAciklamaTr ?? '',
    kisaEn: kart.kisaAciklamaEn ?? '',
    kod: kart.sku,
    aileId: kart.aileId ?? '',
    maddeler: kart.maddeler.bicim === 'dizi' ? kart.maddeler.maddeler.join('\n') : '',
    durum: kart.durum,
    teklifModu: kart.teklifModu,
    kdv: sayiYaz(kart.kdvOrani, dil),
    teslim: kart.teslimGun === null ? '' : String(kart.teslimGun),
    teknik,
    yeniSeri: false,
    seriAd: '',
    turId: '',
    markaId: '',
    yeniMarka: false,
    yeniMarkaAd: '',
    seriAciklama: '',
  }
}

export const maddeSatirlari = (metin: string): string[] =>
  metin
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s !== '')

const KDV_ALANI = 'kdv_orani'
const TESLIM_ALANI = 'teslim_gun'

/** Karşılaştırma için normalleştirilmiş görünüm (boşluk farkı değişiklik sayılmaz). */
function norm(v: FormDegeri, anahtarlar: readonly string[]): string {
  return JSON.stringify([
    v.adTr.trim(), v.adEn.trim(), v.kisaTr.trim(), v.kisaEn.trim(), v.kod.trim(), v.aileId, maddeSatirlari(v.maddeler), v.durum, v.teklifModu, v.kdv.trim(), v.teslim.trim(),
    anahtarlar.map((k) => (v.teknik[k] ?? '').trim()),
    v.yeniSeri, v.seriAd.trim(), v.turId, v.markaId, v.yeniMarka, v.yeniMarkaAd.trim(), v.seriAciklama.trim(),
  ])
}

export function degistiMi(taban: FormDegeri, deger: FormDegeri): boolean {
  // Tabanda olmayan (türün boş alanlarına yazılan) anahtarlar da değişiklik sayılır (URN-425).
  const anahtarlar = [...new Set([...Object.keys(taban.teknik), ...Object.keys(deger.teknik)])]
  return norm(taban, anahtarlar) !== norm(deger, anahtarlar)
}

export interface KaydetHesabi {
  alanlar: Record<string, unknown>
  hatalar: Hatalar
  /** "+ Yeni seri" açıkken (yeni ürün: URN-409; elle eklenen kayıtlı ürün: URN-430) önce açılacak seri. Kiracı kimliği ve başka alan taşımaz. */
  seri?: YeniSeriGirdisi
}

const bos = (s: string): boolean => s.trim() === ''

/**
 * Kayıtlı ürün için gönderilecek alanlar. Kaynak kuralı BURADA da uygulanır (kart kaynağı sunucuda okunan değerdir; sunucu yine doğrular).
 */
/** Türün boş alanlarından yazılabilir olanlar (`teknik-tur.ts` `yeniTeknikAlanlari`): anahtar → tip ve birim. */
export type YeniTeknikAlanlari = Readonly<Record<string, { tur: 'sayi' | 'sayi-birim' | 'metin'; birim: string | null }>>

export function guncellemeHesabi(kart: UrunKarti, taban: FormDegeri, deger: FormDegeri, yeniAlanlar: YeniTeknikAlanlari = {}, markaZorunlu: boolean = MARKA_ZORUNLU): KaydetHesabi {
  const kaynak: UrunKaynagi = kart.kaynak
  const alanlar: Record<string, unknown> = {}
  const hatalar: Hatalar = {}

  if (alanYazilabilirMi(kaynak, 'durum') && deger.durum !== taban.durum) alanlar.durum = deger.durum
  if (alanYazilabilirMi(kaynak, 'teklif_modu') && deger.teklifModu !== taban.teklifModu) alanlar.teklif_modu = deger.teklifModu
  if (alanYazilabilirMi(kaynak, KDV_ALANI) && deger.kdv.trim() !== taban.kdv.trim()) {
    const n = sayiOku(deger.kdv)
    if (n === null || n < 0 || n > 100) hatalar[KDV_ALANI] = bos(deger.kdv) ? 'zorunlu' : 'gecersiz'
    else alanlar[KDV_ALANI] = n
  }
  if (alanYazilabilirMi(kaynak, TESLIM_ALANI) && deger.teslim.trim() !== taban.teslim.trim()) {
    const t = teslimMetniniOku(deger.teslim)
    // Boş = NULL (belirtilmemiş); aralık dışı ya da okunamayan metin sessizce boşa çevrilmez, alan hatasıdır.
    if (t.tur === 'hata') hatalar[TESLIM_ALANI] = 'gecersiz'
    else alanlar[TESLIM_ALANI] = t.tur === 'bos' ? null : t.gun
  }
  if (kaynak !== 'panel') return { alanlar, hatalar }

  // Seri (URN-430): yalnız elle eklenen ürün. "+ Yeni seri" açıksa önce seri açılır (kimlik çağıranda `aile_id` olur); mevcut seri seçildiyse yalnız DEĞİŞTİYSE gider.
  // Marka ve tür ürüne seriden gelir, ayrı alan değildir. Teknik alan seri değişince de dokunulmaz (anahtar bazlı birleştirme; bu hesap onu seri için hiç eklemez).
  let seri: YeniSeriGirdisi | undefined
  if (deger.yeniSeri) seri = yeniSeriHesabi(deger, markaZorunlu, hatalar)
  else if (deger.aileId !== taban.aileId) {
    if (deger.aileId === '') hatalar.aile_id = 'zorunlu'
    else alanlar.aile_id = deger.aileId
  }

  const metinAlani = (alan: string, sinir: number, yeniDeger: string, eskiDeger: string, zorunlu: boolean): void => {
    if (yeniDeger.trim() === eskiDeger.trim()) return
    if (zorunlu && bos(yeniDeger)) hatalar[alan] = 'zorunlu'
    else if (yeniDeger.trim().length > sinir) hatalar[alan] = 'gecersiz'
    else alanlar[alan] = bos(yeniDeger) ? null : yeniDeger.trim()
  }
  metinAlani('ad_tr', SINIRLAR.ad, deger.adTr, taban.adTr, true)
  metinAlani('ad_en', SINIRLAR.ad, deger.adEn, taban.adEn, false)
  metinAlani('kisa_aciklama_tr', SINIRLAR.kisaAciklama, deger.kisaTr, taban.kisaTr, false)
  metinAlani('kisa_aciklama_en', SINIRLAR.kisaAciklama, deger.kisaEn, taban.kisaEn, false)

  // Maddeler: tanınmayan biçim ASLA gönderilmez; değişmediyse hiç gönderilmez; değiştiyse BÜTÜN dizi.
  if (kart.maddeler.bicim !== 'taninmayan') {
    const yeni = maddeSatirlari(deger.maddeler)
    const eski = maddeSatirlari(taban.maddeler)
    if (JSON.stringify(yeni) !== JSON.stringify(eski)) {
      if (yeni.length > SINIRLAR.maddeSayisi || yeni.some((m) => m.length > SINIRLAR.madde)) hatalar.ekstra = 'gecersiz'
      else alanlar.ekstra = yeni.length === 0 ? null : yeni
    }
  }

  const teknik: Record<string, unknown> = {}
  for (const t of teknikAlanlari(kart)) {
    if (t.tur === 'salt') continue
    const yeni = (deger.teknik[t.anahtar] ?? '').trim()
    const eski = (taban.teknik[t.anahtar] ?? '').trim()
    if (yeni === eski) continue
    const alan = `teknik.${t.anahtar}`
    if (yeni === '' || (t.tur === 'evet' && yeni === 'false')) teknik[t.anahtar] = null
    else if (t.tur === 'evet') continue
    else if (t.tur === 'metin') {
      if (yeni.length > SINIRLAR.teknikMetin) hatalar[alan] = 'gecersiz'
      else teknik[t.anahtar] = yeni
    } else {
      const n = sayiOku(yeni)
      if (n === null) hatalar[alan] = 'gecersiz'
      else teknik[t.anahtar] = t.tur === 'sayi-birim' && t.birim !== null ? [n, t.birim] : n
    }
  }
  // Türün boş alanı: yalnız DOLDURULDUYSA yazılır (boş girdi hiçbir şey göndermez); karta ait olmayan anahtara dokunulmaz.
  const mevcut = new Set(kart.teknik.map((s) => s.anahtar))
  for (const [anahtar, t] of Object.entries(yeniAlanlar)) {
    if (mevcut.has(anahtar)) continue
    const yeni = (deger.teknik[anahtar] ?? '').trim()
    if (yeni === '') continue
    const alan = `teknik.${anahtar}`
    if (t.tur === 'metin') {
      if (yeni.length > SINIRLAR.teknikMetin) hatalar[alan] = 'gecersiz'
      else teknik[anahtar] = yeni
    } else {
      const n = sayiOku(yeni)
      if (n === null) hatalar[alan] = 'gecersiz'
      else teknik[anahtar] = t.tur === 'sayi-birim' && t.birim !== null ? [n, t.birim] : n
    }
  }
  if (Object.keys(teknik).length > 0) alanlar.teknik = teknik
  return seri === undefined ? { alanlar, hatalar } : { alanlar, hatalar, seri }
}

/**
 * "+ Yeni seri" formunda marka zorunluluğunun VARSAYILANI (OPS-988): zorunlu. Gerçek değer firmanın "Yeni seri açarken marka zorunlu" ayarıdır (`magaza.seri_marka_zorunlu`;
 * sayfa onu `YeniSeriSecenekleri.markaZorunlu` ile verir, `guncellemeHesabi` ve `eklemeHesabi` son parametre olarak alır). Ayar yoksa ya da okunamazsa bu değer geçer (veritabanı da fail-closed).
 * Sunucu (`seri-yazma.ts`) marka alanlarını isteğe bağlı bırakır; kuralı veritabanı (tetik + `katalog_seri_ekle`) aynı ayardan uygular.
 */
export const MARKA_ZORUNLU = true

/**
 * "+ Yeni seri" bloğunun doğrulaması (URN-409; URN-430'dan beri kayıtlı üründe de kullanılır): seri adı, tür ve marka. Hataları `hatalar`a yazar; hatasızsa açılacak seri girdisini döner.
 * Marka: "+ Yeni marka" seçiliyse marka ADI zorunludur (prototip `markaAd`; `markaZorunlu` kapalı olsa da); değilse mevcut marka, `markaZorunlu` ise boşsa hata.
 */
function yeniSeriHesabi(deger: FormDegeri, markaZorunlu: boolean, hatalar: Hatalar): YeniSeriGirdisi | undefined {
  const ad = deger.seriAd.trim()
  if (ad === '') hatalar.seri_ad = 'zorunlu'
  else if (ad.length > SINIRLAR.ad) hatalar.seri_ad = 'gecersiz'
  if (deger.turId === '') hatalar.tur = 'zorunlu'
  const markaAd = deger.yeniMarkaAd.trim()
  if (deger.yeniMarka) {
    if (markaAd === '') hatalar.marka_ad = 'zorunlu'
    else if (markaAd.length > MARKA_AD_EN_COK) hatalar.marka_ad = 'gecersiz'
  } else if (markaZorunlu && deger.markaId === '') hatalar.marka = 'zorunlu'
  const aciklama = deger.seriAciklama.trim()
  if (aciklama.length > SERI_ACIKLAMA_EN_COK) hatalar.seri_aciklama = 'gecersiz'
  if (hatalar.seri_ad !== undefined || hatalar.tur !== undefined || hatalar.marka !== undefined || hatalar.marka_ad !== undefined || hatalar.seri_aciklama !== undefined) return undefined
  return {
    ad_tr: ad,
    kategori_id: deger.turId,
    marka_id: deger.yeniMarka || deger.markaId === '' ? null : deger.markaId,
    marka_ad: deger.yeniMarka ? markaAd : null,
    aciklama_tr: aciklama === '' ? null : aciklama,
  }
}

/**
 * Yeni ürün: zorunlu seri, model adı TR, model kodu (SKU). Sunucu `slug_*`, `model_kodu` ve `kaynak`ı kendisi koyar.
 * "+ Yeni seri" açıksa (URN-409) seri seçimi istenmez: seri adı, tür ve marka zorunludur (marka şimdilik zorunlu, Katalog `katalog_seri_ekle`) ve `seri` girdisi döner;
 * çağıran önce seriyi açar, dönen kimliği `aile_id` olarak modele koyar.
 */
export function eklemeHesabi(deger: FormDegeri, markaZorunlu: boolean = MARKA_ZORUNLU): KaydetHesabi {
  const alanlar: Record<string, unknown> = {}
  const hatalar: Hatalar = {}
  let seri: YeniSeriGirdisi | undefined
  const ham = deger.kod.trim()
  if (ham === '') hatalar.sku = 'zorunlu'
  else if (!/^[A-Za-z0-9-]+$/.test(ham) || ham.length > SINIRLAR.sku) hatalar.sku = 'gecersiz'
  else alanlar.sku = ham.toLocaleUpperCase('en-US')
  if (deger.yeniSeri) seri = yeniSeriHesabi(deger, markaZorunlu, hatalar)
  else if (deger.aileId === '') hatalar.aile_id = 'zorunlu'
  else alanlar.aile_id = deger.aileId
  if (bos(deger.adTr)) hatalar.ad_tr = 'zorunlu'
  else if (deger.adTr.trim().length > SINIRLAR.ad) hatalar.ad_tr = 'gecersiz'
  else alanlar.ad_tr = deger.adTr.trim()
  const istege = (alan: string, sinir: number, v: string): void => {
    if (bos(v)) return
    if (v.trim().length > sinir) hatalar[alan] = 'gecersiz'
    else alanlar[alan] = v.trim()
  }
  istege('ad_en', SINIRLAR.ad, deger.adEn)
  istege('kisa_aciklama_tr', SINIRLAR.kisaAciklama, deger.kisaTr)
  istege('kisa_aciklama_en', SINIRLAR.kisaAciklama, deger.kisaEn)
  const satirlar = maddeSatirlari(deger.maddeler)
  if (satirlar.length > 0) {
    if (satirlar.length > SINIRLAR.maddeSayisi || satirlar.some((m) => m.length > SINIRLAR.madde)) hatalar.ekstra = 'gecersiz'
    else alanlar.ekstra = satirlar
  }
  alanlar.durum = deger.durum
  alanlar.teklif_modu = deger.teklifModu
  const kdv = sayiOku(deger.kdv)
  if (kdv === null || kdv < 0 || kdv > 100) hatalar[KDV_ALANI] = bos(deger.kdv) ? 'zorunlu' : 'gecersiz'
  else alanlar[KDV_ALANI] = kdv
  const teslim = teslimMetniniOku(deger.teslim)
  if (teslim.tur === 'hata') hatalar[TESLIM_ALANI] = 'gecersiz'
  else if (teslim.tur === 'deger') alanlar[TESLIM_ALANI] = teslim.gun
  return seri === undefined ? { alanlar, hatalar } : { alanlar, hatalar, seri }
}
