/**
 * Siteden gelen teklif talebi, İSTEMCİ ayağı (STS-79, plan PR-D; uç: `satis-talep-guest`, STS-46 PR-B).
 *
 * NE YAPAR: teklif iste formunun (ya da kabuk panelinin) değerlerinden uç gövdesini kurar, uca gönderir ve cevabı sonuca çevirir.
 * Yazımı Edge yapar (service_role, RLS'i atlar); kimliğin yerini alan kapılar uçtadır (alan doğrulaması, KVKK, honeypot, hız limiti,
 * mükerrer damgası). İstemci yalnız gövdeyi şemaya uygun kurar; alan sınırlarını burada ÇOĞALTMAZ (kopya ayrışır), uçtan dönen
 * kodu kullanıcıya dönük sözlük ANAHTARINA çevirir. Metin burada yazılmaz.
 *
 * SATIŞ KİPİ DEĞİL, GÖNDERİM KAPISI (lib/teklif/gonderim.ts `TALEP_GONDERIMI_ACIK`): kapı `talepGonder`in İLK satırıdır; yalnız boolean
 * `true` ağa çıkar. Dize "true", sayı 1, null ve eksik değer KAPALI sayılır (fail-closed); kapalıyken `functions` yüzüne hiç dokunulmaz.
 * Çağıranlar (form, panel) kapıyı ayrıca denetler; ikisi birbirinin yerine geçmez.
 *
 * TEL BİÇİMİ: anahtar adları Edge ile AYNIDIR ve ÇEVRİLMEZ (`iletisim`, `donusKanallari`, `kvkkOnay`, `website`...). Ürün ADI gönderilmez:
 * sunucu katalogdan çözer (kimlik avı rölesi bulgusu). Bağ testi: misafir-talep.sozlesme.test.ts.
 *
 * KİŞİSEL VERİ: hiçbir yere yazılmaz (log yok); hata nesnesinin `message` ve `details` alanları HİÇ okunmaz, yalnız `name`,
 * `context.status` ve cevap gövdesindeki izinli `error` kodu okunur. Ağ hatası ile sunucu reddi ayrı sonuçtur.
 *
 * ÇİFT GÖNDERİM: istemci kilidi ÇAĞIRANIN sözleşmesidir (art arda iki çağrı iki istek üretir). Uç aynı içeriği 10 dakika içinde 409
 * `ayni_talep_yeni_gonderildi` ile geri çevirir; bu sonuç YALNIZ gövdede bu kod açıkça varsa `zaten-alindi` olur (kodsuz ya da tanınmayan
 * 409 genel hatadır). `zaten-alindi` "talebiniz alındı" DEĞİLDİR: ilk isteğin yazımı bitmemiş olabilir; çağıran bilgi metni gösterir,
 * taslağı ve listeyi SİLMEZ.
 *
 * DI (kural 2): ilk parametre `supabase`; modül düzeyinde istemci yok.
 */
import type { SecimBaglami } from './secim-baglami'
import type { DonusKanali, EvetHayir, FormDegerleri, FormYolu, ProjeDurumu, Rol, SesSiniri, ZamanSecimi } from './form/form-durumu'

export const TALEP_UCU = 'satis-talep-guest'

/**
 * Müşterinin onayladığı KVKK aydınlatma metninin sürümü (`satis_talep.kvkk_aydinlatma_surumu`). Değer, aynı metni gösteren eski uçtaki
 * (`quote-request-guest`) sabitle AYNIDIR; biçim `^[A-Za-z0-9._-]{1,40}$` (uç `kvkk_surum_gecersiz` verir). Aydınlatma metni
 * değişince burası ve eski uçtaki sabit birlikte değişir; eşitlik bağ testindedir.
 */
export const KVKK_AYDINLATMA_SURUMU = '2026-09-09'

/**
 * Ticari ileti izni (`tf.izin`, "Kampanya ve yeni ürünlerden ... haberdar olmak istiyorum") metninin sürümü; izin işaretliyken gövdeyle gider.
 * Metin (TR ya da EN) değişince bu sabit de artırılır: `misafir-talep.sozlesme.test.ts` iki metnin özetini sabitler ve metin değişince kırılır.
 */
export const PAZARLAMA_IZNI_METIN_SURUMU = '2026-12-24'

/** İzin metninin dili (uç `pazarlama_izni_dil`: 'tr' | 'en'). */
export type PazarlamaIzniDili = 'tr' | 'en'

/** Uç `referans` alanı: kimliğin son 8 hanesi, büyük harf (ardışık numara DEĞİL). */
export const TALEP_REFERANS_DESENI = /^[0-9A-F]{8}$/

/**
 * `satis-talep-guest` ucunun `{ error }` ile döndürdüğü her kod (index.ts + dogrulama.ts; testle uç kaynağına bağlı).
 * `ayni_talep_yeni_gonderildi` listededir ama sonuçta HATA değil `zaten-alindi` olur.
 */
export const TALEP_EDGE_HATALARI = [
  'CONFIG_MISSING',
  'ad_gecersiz',
  'ayar_okunamadi',
  'ayni_talep_yeni_gonderildi',
  'cok_fazla_istek',
  'eposta_gecersiz',
  'firma_gecersiz',
  'govde_cok_buyuk',
  'govde_gecersiz',
  'hmac_sirri_eksik',
  'ihtiyac_gecersiz',
  'ihtiyac_gerekli',
  'il_gecersiz',
  'iletisim_eksik',
  'internal_error',
  'invalid_json',
  'kanal_gecersiz',
  'katalog_okunamadi',
  'kvkk_onay_gerekli',
  'kvkk_surum_gecersiz',
  'method_not_allowed',
  'montaj_gecersiz',
  'muadil_gecersiz',
  'not_gecersiz',
  'pazarlama_izni_gecersiz',
  'proje_adi_gecersiz',
  'proje_durumu_gecersiz',
  'rate_limit_unavailable',
  'rol_gecersiz',
  'saklama_ayari_eksik',
  'sektor_gecersiz',
  'siklik_gecersiz',
  'tablo_yok',
  'talep_yazilamadi',
  'teknik_gecersiz',
  'telefon_gecersiz',
  'telefon_gerekli',
  'tur_gecersiz',
  'urun_adet_gecersiz',
  'urun_gecersiz',
  'urun_gerekli',
  'urun_not_gecersiz',
  'urun_sayisi_gecersiz',
  'urun_sku_gecersiz',
  'urunler_cok_buyuk',
  'yol_gecersiz',
  'zaman_gecersiz',
] as const
export type TalepEdgeHatasi = (typeof TALEP_EDGE_HATALARI)[number]

/** Sonuçta HATA olarak görünen kodlar: uç kodları (mükerrer hariç) artı iki istemci kodu (`ag_hatasi`, `bilinmiyor`). */
export type TalepHataKodu = Exclude<TalepEdgeHatasi, 'ayni_talep_yeni_gonderildi'> | 'ag_hatasi' | 'bilinmiyor'

/**
 * Uç sınırlarıyla AYNI istemci sınırları (dogrulama.ts `SINIR`; bağ testi: misafir-talep.sozlesme.test.ts). Liste bu sınırlara
 * uymuyorsa istek uca hiç gitmez ve kullanıcıya görünür söylenir (sessiz kırpma ve düşürme yok).
 */
export const TALEP_SINIRLARI = { kalem: 50, kalemNotu: 300, adet: 999, sku: 64, projeAdi: 200, projeNotu: 4000, ihtiyac: 4000 } as const

/** Kod noktası sayısı (uç da karakter sayar; yüzey çifti tek karakterdir). */
function uzunluk(metin: string): number {
  return Array.from(metin.trim()).length
}

/** Uç SKU kuralı: büyük harfe çevrildikten sonra `^[A-Z0-9-]+$`, en çok 64 karakter. */
export const TALEP_SKU_DESENI = /^[A-Z0-9-]+$/

export function skuUygunMu(sku: string): boolean {
  const kod = sku.trim().toUpperCase()
  return kod !== '' && kod.length <= TALEP_SINIRLARI.sku && TALEP_SKU_DESENI.test(kod)
}

/** Listeyi uca gidebilenler ve gidemeyenler (SKU biçimi) diye ayırır; gidemeyenler çağıranda kullanıcıya gösterilir. */
export function kalemleriAyir<T extends { sku: string }>(kalemler: readonly T[]): { uygun: T[]; atilan: string[] } {
  const uygun: T[] = []
  const atilan: string[] = []
  for (const kalem of kalemler) {
    if (skuUygunMu(kalem.sku)) uygun.push(kalem)
    else atilan.push(kalem.sku)
  }
  return { uygun, atilan }
}

const GENEL = 'teklifIste.hata-genel'
const ILETISIM = 'teklifIste.hata-iletisim'
const KALICI = 'teklifIste.hata-kalici'
const LISTE_BUYUK = 'teklifIste.hata-liste-buyuk'
const ADET_FAZLA = 'teklifIste.hata-adet-fazla'
/** Alan adını söyleyen sınır metinleri. `NOT_UZUN` ürün kodunu `{sku}` ile taşır; kod yoksa (uçtan gelen ret) `KALICI`ya düşer. */
const NOT_UZUN = 'teklifIste.hata-not-uzun'
const PROJE_ADI_UZUN = 'teklifIste.hata-proje-adi-uzun'
const PROJE_NOTU_UZUN = 'teklifIste.hata-proje-notu-uzun'
const IHTIYAC_UZUN = 'teklifIste.hata-ihtiyac-uzun'

/**
 * Hata kodu → kullanıcıya gösterilecek metnin SÖZLÜK ANAHTARI (hepsi `site-ek.ts` önek `teklifIste.`).
 * Kullanıcının YAPABİLECEĞİ ayrımlar ayrıdır (ağ, hız sınırı, iletişim, liste büyüklüğü, adet); geçici sunucu hataları "yeniden deneyin",
 * kalıcı retler ayrı metin söyler. Ham kod kullanıcıya gösterilmez.
 */
export const TALEP_HATA_ANAHTARLARI: Record<TalepHataKodu, string> = {
  // GEÇİCİ: sunucu ya da hat o an cevap vermedi; aynı talep birazdan yeniden denenebilir.
  ayar_okunamadi: GENEL,
  internal_error: GENEL,
  katalog_okunamadi: GENEL,
  rate_limit_unavailable: GENEL,
  talep_yazilamadi: GENEL,
  // Kullanıcının düzeltebileceği ayrımlar.
  cok_fazla_istek: 'teklifIste.hata-cok-istek',
  ad_gecersiz: ILETISIM,
  eposta_gecersiz: ILETISIM,
  firma_gecersiz: ILETISIM,
  iletisim_eksik: ILETISIM,
  telefon_gecersiz: ILETISIM,
  telefon_gerekli: ILETISIM,
  urunler_cok_buyuk: LISTE_BUYUK,
  urun_sayisi_gecersiz: LISTE_BUYUK,
  urun_adet_gecersiz: ADET_FAZLA,
  // KALICI ret: aynı istek yeniden denenince de reddedilir; "birkaç dakika sonra" doğru söz olmaz.
  CONFIG_MISSING: KALICI,
  govde_cok_buyuk: KALICI,
  govde_gecersiz: KALICI,
  hmac_sirri_eksik: KALICI,
  ihtiyac_gecersiz: IHTIYAC_UZUN,
  ihtiyac_gerekli: KALICI,
  il_gecersiz: KALICI,
  invalid_json: KALICI,
  kanal_gecersiz: KALICI,
  kvkk_onay_gerekli: KALICI,
  kvkk_surum_gecersiz: KALICI,
  method_not_allowed: KALICI,
  montaj_gecersiz: KALICI,
  muadil_gecersiz: KALICI,
  not_gecersiz: PROJE_NOTU_UZUN,
  pazarlama_izni_gecersiz: KALICI,
  proje_adi_gecersiz: PROJE_ADI_UZUN,
  proje_durumu_gecersiz: KALICI,
  rol_gecersiz: KALICI,
  saklama_ayari_eksik: KALICI,
  sektor_gecersiz: KALICI,
  siklik_gecersiz: KALICI,
  tablo_yok: KALICI,
  teknik_gecersiz: KALICI,
  tur_gecersiz: KALICI,
  urun_gecersiz: KALICI,
  urun_gerekli: KALICI,
  urun_not_gecersiz: NOT_UZUN,
  urun_sku_gecersiz: KALICI,
  yol_gecersiz: KALICI,
  zaman_gecersiz: KALICI,
  ag_hatasi: 'teklifIste.hata-ag',
  bilinmiyor: GENEL,
}

/** Kapalı kapı sonucunun metni (gönderim açılana dek formun ve panelin gösterdiği uyarı). */
export const TALEP_KAPALI_ANAHTARI = 'teklifIste.hata-kapali'

/** Adaptörün `supabase` istemcisinden kullandığı tek yüz: gerçek `SupabaseClient` bu yüze yapısal olarak uyar, test sahtesi de. */
export interface TalepIstemcisi {
  functions: {
    invoke(ad: string, secenek: { body: Record<string, unknown> }): Promise<{ data: unknown; error: unknown }>
  }
}

export interface TalepKalemi {
  /** Katalog model kodu; uç büyük harfe çevirir ve `^[A-Z0-9-]+$` arar. Ürün ADI gönderilmez. */
  sku: string
  adet: number
  not?: string | null
  /** Seçim ekranında girilen bilgi; uç izin listesinden geçirir, geçmeyen kısmı düşürür (talebi reddetmez). */
  secimBaglami?: SecimBaglami
}

export interface TalepGirdisi {
  yol: FormYolu
  iletisim: { ad: string; eposta: string; telefon: string; firma: string; rol: Rol | null }
  donusKanallari: readonly DonusKanali[]
  il: string | null
  sektorler: readonly string[]
  projeDurumu: ProjeDurumu | null
  zaman: ZamanSecimi | null
  projeAdi: string
  not: string
  muadil: EvetHayir | null
  montaj: EvetHayir | null
  siklik: 'tek' | 'duzenli' | null
  ihtiyac: string
  teknik: { debi: string; basinc: string; ses: SesSiniri | null } | null
  kalemler: readonly TalepKalemi[]
  /** KVKK aydınlatma beyanı. YALNIZ boolean `true` geçer; başka her değer uca hiç gitmez. */
  kvkkOnay: boolean
  /** Ticari ileti izni. YALNIZ boolean `true` izin sayılır; verilmezse ya da başka değerse `false` gider (alan hep gönderilir). */
  pazarlamaIzni?: boolean
  /** İzin metninin gösterildiği sayfa dili. Yalnız izin true iken gövdeye girer; izin true ve değer 'tr'/'en' değilse ağa çıkılmaz. */
  pazarlamaIzniDil?: PazarlamaIzniDili
  /** Bal tuzağı alanının değeri: gerçek kullanıcı görmez ve doldurmaz, boş gider. */
  website?: string
}

/** `satis-talep-guest` istek gövdesi. İsteğe bağlı alan boşsa anahtar HİÇ gönderilmez (null/boş dize değil). */
export interface TalepGovdesi {
  tur: 'teklif'
  yol: FormYolu
  iletisim: { ad: string; eposta?: string; telefon?: string; firma?: string; rol?: Rol }
  donusKanallari?: DonusKanali[]
  il?: string
  sektorler?: string[]
  projeDurumu?: ProjeDurumu
  zaman?: ZamanSecimi
  projeAdi?: string
  not?: string
  muadil?: EvetHayir
  montaj?: EvetHayir
  siklik?: 'tek' | 'duzenli'
  ihtiyac?: string
  teknik?: { debi?: string; basinc?: string; ses?: SesSiniri }
  urunler?: Array<{ sku: string; adet: number; not?: string; secimBaglami?: SecimBaglami }>
  kvkkOnay: true
  kvkkAydinlatmaSurumu: string
  /** Her zaman gönderilir (işaretsizse false). */
  pazarlamaIzni: boolean
  /** Yalnız izin true iken. */
  pazarlamaIzniMetinSurumu?: string
  /** Yalnız izin true iken (uç 'tr' | 'en' arar). */
  pazarlamaIzniDil?: PazarlamaIzniDili
  website: string
}

export type TalepHatasi = { tur: 'hata'; kod: TalepHataKodu; sozlukAnahtari: string; ayrinti?: { sku: string } }
export type TalepKapali = { tur: 'kapali'; sozlukAnahtari: string }
export type TalepGovdeSonucu = { tur: 'hazir'; govde: TalepGovdesi } | TalepHatasi
/**
 * `tamam`: talep kayıtlı, `referans` uçtan (kimliğin son 8 hanesi). `zaten-alindi`: aynı içerik az önce alınmış (409), numara YOK.
 * `kapali`: gönderim kapısı kapalı, ağa çıkılmadı.
 */
export type TalepSonucu = { tur: 'tamam'; referans: string } | { tur: 'zaten-alindi' } | TalepKapali | TalepHatasi

function hata(kod: TalepHataKodu, ayrinti?: { sku: string }): TalepHatasi {
  // Kalem notu metni ürün kodunu söyler; kod bilinmiyorsa (uçtan gelen ret) genel kalıcı ret metni kalır.
  const anahtar = TALEP_HATA_ANAHTARLARI[kod]
  if (anahtar === NOT_UZUN && ayrinti === undefined) return { tur: 'hata', kod, sozlukAnahtari: KALICI }
  return ayrinti === undefined ? { tur: 'hata', kod, sozlukAnahtari: anahtar } : { tur: 'hata', kod, sozlukAnahtari: anahtar, ayrinti }
}

function kayitMi(deger: unknown): deger is Record<string, unknown> {
  return typeof deger === 'object' && deger !== null && !Array.isArray(deger)
}

function edgeHatasiMi(ham: unknown): ham is TalepEdgeHatasi {
  return typeof ham === 'string' && (TALEP_EDGE_HATALARI as readonly string[]).includes(ham)
}

/** Boş (kırpılmış) metin anahtar olarak gitmez. */
function dolu(metin: string | null | undefined): string | undefined {
  const t = typeof metin === 'string' ? metin.trim() : ''
  return t === '' ? undefined : t
}

/**
 * Gövdeyi kurar; ağa ÇIKMADAN önce iki kapı: KVKK beyanı yalnız boolean true ve A yolunda en az bir kalem. Alan biçimi ve sınırları
 * (ad, e-posta, telefon, sku, adet...) uçtadır ve kodla döner; burada kopyalanmaz.
 */
export function talepGovdesiKur(girdi: TalepGirdisi): TalepGovdeSonucu {
  if (girdi.kvkkOnay !== true) return hata('kvkk_onay_gerekli')
  if (girdi.yol === 'a' && girdi.kalemler.length === 0) return hata('urun_gerekli')
  // İzin true iken dil 'tr' | 'en' olmak zorunda (uç da ister): dilsiz izin ağa çıkmaz, sessizce false'a da düşmez.
  const izinDili: PazarlamaIzniDili | null = girdi.pazarlamaIzniDil === 'tr' || girdi.pazarlamaIzniDil === 'en' ? girdi.pazarlamaIzniDil : null
  if (girdi.pazarlamaIzni === true && izinDili === null) return hata('pazarlama_izni_gecersiz')
  // Uç sınırları (sessiz kırpma yok): fazlası ağa çıkmadan, kullanıcıya söylenecek koda çevrilir.
  if (girdi.kalemler.length > TALEP_SINIRLARI.kalem) return hata('urunler_cok_buyuk')
  for (const kalem of girdi.kalemler) {
    if (!skuUygunMu(kalem.sku)) return hata('urun_sku_gecersiz')
    if (!Number.isInteger(kalem.adet) || kalem.adet < 1 || kalem.adet > TALEP_SINIRLARI.adet) return hata('urun_adet_gecersiz')
    if (typeof kalem.not === 'string' && uzunluk(kalem.not) > TALEP_SINIRLARI.kalemNotu) return hata('urun_not_gecersiz', { sku: kalem.sku })
  }
  // Alan sınırları (sessiz kırpma yok): hangi alanın aşıldığı kodla döner, metin alanı söyler.
  if (typeof girdi.projeAdi === 'string' && uzunluk(girdi.projeAdi) > TALEP_SINIRLARI.projeAdi) return hata('proje_adi_gecersiz')
  if (typeof girdi.not === 'string' && uzunluk(girdi.not) > TALEP_SINIRLARI.projeNotu) return hata('not_gecersiz')
  if (typeof girdi.ihtiyac === 'string' && uzunluk(girdi.ihtiyac) > TALEP_SINIRLARI.ihtiyac) return hata('ihtiyac_gecersiz')

  const iletisim: TalepGovdesi['iletisim'] = { ad: girdi.iletisim.ad.trim() }
  const eposta = dolu(girdi.iletisim.eposta)
  const telefon = dolu(girdi.iletisim.telefon)
  const firma = dolu(girdi.iletisim.firma)
  if (eposta !== undefined) iletisim.eposta = eposta
  if (telefon !== undefined) iletisim.telefon = telefon
  if (firma !== undefined) iletisim.firma = firma
  if (girdi.iletisim.rol !== null) iletisim.rol = girdi.iletisim.rol

  const govde: TalepGovdesi = { tur: 'teklif', yol: girdi.yol, iletisim, kvkkOnay: true, kvkkAydinlatmaSurumu: KVKK_AYDINLATMA_SURUMU, pazarlamaIzni: girdi.pazarlamaIzni === true, website: girdi.website ?? '' }
  if (girdi.pazarlamaIzni === true && izinDili !== null) {
    govde.pazarlamaIzniMetinSurumu = PAZARLAMA_IZNI_METIN_SURUMU
    govde.pazarlamaIzniDil = izinDili
  }
  if (girdi.donusKanallari.length > 0) govde.donusKanallari = [...girdi.donusKanallari]
  if (girdi.il !== null && girdi.il !== '') govde.il = girdi.il
  if (girdi.sektorler.length > 0) govde.sektorler = [...girdi.sektorler]
  if (girdi.projeDurumu !== null) govde.projeDurumu = girdi.projeDurumu
  if (girdi.zaman !== null) govde.zaman = girdi.zaman
  const projeAdi = dolu(girdi.projeAdi)
  if (projeAdi !== undefined) govde.projeAdi = projeAdi
  const not = dolu(girdi.not)
  if (not !== undefined) govde.not = not
  if (girdi.muadil !== null) govde.muadil = girdi.muadil
  if (girdi.montaj !== null) govde.montaj = girdi.montaj
  if (girdi.siklik !== null) govde.siklik = girdi.siklik
  const ihtiyac = dolu(girdi.ihtiyac)
  if (ihtiyac !== undefined) govde.ihtiyac = ihtiyac
  if (girdi.teknik !== null) {
    const teknik: NonNullable<TalepGovdesi['teknik']> = {}
    const debi = dolu(girdi.teknik.debi)
    const basinc = dolu(girdi.teknik.basinc)
    if (debi !== undefined) teknik.debi = debi
    if (basinc !== undefined) teknik.basinc = basinc
    if (girdi.teknik.ses !== null) teknik.ses = girdi.teknik.ses
    if (Object.keys(teknik).length > 0) govde.teknik = teknik
  }
  if (girdi.kalemler.length > 0) {
    govde.urunler = girdi.kalemler.map((kalem) => {
      const satir: NonNullable<TalepGovdesi['urunler']>[number] = { sku: kalem.sku, adet: kalem.adet }
      const kalemNotu = dolu(kalem.not)
      if (kalemNotu !== undefined) satir.not = kalemNotu
      // Bağlam yoksa anahtar HİÇ yok (null değil): isteğe bağlı alan.
      if (kalem.secimBaglami) satir.secimBaglami = kalem.secimBaglami
      return satir
    })
  }
  return { tur: 'hazir', govde }
}

/** Form değerlerinden gönderim girdisi. `kip === 'satis'` dışında sipariş sıklığı gönderilmez (alan yalnız satış kipinde sorulur). */
export function formdanTalepGirdisi(girdi: {
  form: FormDegerleri
  yol: FormYolu
  kalemler: readonly { sku: string; adet: number }[]
  kvkkOnay: boolean
  pazarlamaIzni?: boolean
  /** Sayfanın dili (izin metninin gösterildiği dil); yalnız izin true iken girdiye geçer. */
  dil?: PazarlamaIzniDili
  satis?: boolean
  website?: string
}): TalepGirdisi {
  const { form: f } = girdi
  return {
    yol: girdi.yol,
    iletisim: { ad: f.ad, eposta: f.eposta, telefon: f.tel, firma: f.firma, rol: f.rol },
    donusKanallari: f.kanal,
    il: f.sehir,
    sektorler: f.sektor,
    projeDurumu: f.prj,
    zaman: f.zaman,
    projeAdi: f.projeAd,
    not: f.not,
    muadil: girdi.yol === 'a' ? f.muadil : null,
    montaj: f.montaj,
    siklik: girdi.yol === 'a' && girdi.satis === true ? f.siklik : null,
    // Yola özgü alanlar yalnız o yolda GÖRÜNÜR: A yolunda ihtiyaç metni ve teknik bilgi, B yolunda muadil ve sıklık eski taslaktan
    // kalmış olabilir; görünmeyen alan gönderilmez.
    ihtiyac: girdi.yol === 'b' ? f.uygulama : '',
    teknik: girdi.yol === 'b' && f.teknik === 'evet' ? { debi: f.debi, basinc: f.basinc, ses: f.ses } : null,
    kalemler: girdi.yol === 'a' ? girdi.kalemler.map((k) => ({ sku: k.sku, adet: k.adet, not: Object.hasOwn(f.satirNotlari, k.sku) ? (f.satirNotlari[k.sku] ?? null) : null })) : [],
    kvkkOnay: girdi.kvkkOnay,
    pazarlamaIzni: girdi.pazarlamaIzni === true,
    ...(girdi.pazarlamaIzni === true && girdi.dil !== undefined ? { pazarlamaIzniDil: girdi.dil } : {}),
    ...(girdi.website === undefined ? {} : { website: girdi.website }),
  }
}

/** Kabuk panelinin (`QuotePanel` `onGonder`) 2. adım bilgileri. */
export interface PanelTalepBilgisi {
  ad: string
  eposta: string
  tel: string
  sehir: string
  projeAdi: string
  not: string
}

/**
 * Panelden talep: ürünler listeden gelir (A yolu), bilgiler panelin 2. adımından. KVKK beyanı ÇAĞIRANIN verdiği değerdir (panelin kutusu);
 * burada sabit `true` yazılmaz. `true` olmayan değer ağa hiç çıkmaz (`talepGovdesiKur`).
 */
export function panelTalepGirdisi(bilgi: PanelTalepBilgisi, kalemler: readonly { sku: string; adet: number }[], kvkkOnay: boolean): TalepGirdisi {
  return {
    yol: 'a',
    iletisim: { ad: bilgi.ad, eposta: bilgi.eposta, telefon: bilgi.tel, firma: '', rol: null },
    donusKanallari: [],
    il: bilgi.sehir === '' ? null : bilgi.sehir,
    sektorler: [],
    projeDurumu: null,
    zaman: null,
    projeAdi: bilgi.projeAdi,
    not: bilgi.not,
    muadil: null,
    montaj: null,
    siklik: null,
    ihtiyac: '',
    teknik: null,
    kalemler: kalemler.map((k) => ({ sku: k.sku, adet: k.adet })),
    kvkkOnay,
    // Panelde izin kutusu yok: açıkça false gider (alan hep gönderilir).
    pazarlamaIzni: false,
  }
}

type CagriHatasi = { tur: 'ag' } | { tur: 'reddedildi'; kod: TalepEdgeHatasi | null; durum: number | null } | { tur: 'bilinmiyor' }

/** Cevap gövdesinden YALNIZ izinli `error` kodu okunur; gövde okunamazsa null. `message` ve `details` hiç okunmaz. */
async function govdeKodunuOku(baglam: Record<string, unknown>): Promise<TalepEdgeHatasi | null> {
  const okuyucu: unknown = baglam.json
  if (typeof okuyucu !== 'function') return null
  try {
    const govde: unknown = await Reflect.apply(okuyucu, baglam, [])
    if (kayitMi(govde)) {
      const kod = govde.error
      return edgeHatasiMi(kod) ? kod : null
    }
  } catch {
    // Gövde okunamadıysa durum koduna bakılır.
  }
  return null
}

/**
 * `invoke` dönen `error` değerini sınıflar. supabase-js ağ hatasında FIRLATMAZ, `{ data: null, error }` döner:
 * `FunctionsFetchError` = ağ (uca ulaşılamadı); `FunctionsHttpError` = sunucu non-2xx (durum `error.context.status`, gövde `error.context`).
 */
async function cagriHatasiniSinifla(error: unknown): Promise<CagriHatasi> {
  if (!kayitMi(error)) return { tur: 'bilinmiyor' }
  if (error.name === 'FunctionsFetchError') return { tur: 'ag' }
  if (error.name !== 'FunctionsHttpError') return { tur: 'bilinmiyor' }
  const baglam = error.context
  if (!kayitMi(baglam)) return { tur: 'reddedildi', kod: null, durum: null }
  const durum = typeof baglam.status === 'number' && Number.isFinite(baglam.status) ? baglam.status : null
  return { tur: 'reddedildi', kod: await govdeKodunuOku(baglam), durum }
}

/** Gövdesiz/tanınmayan cevapta durumdan çıkarılabilen kodlar. 409 BİLEREK yok: "zaten alındı" yalnız gövdede açık kodla gelirse sayılır. */
const DURUM_KODLARI: Readonly<Record<number, TalepEdgeHatasi>> = {
  413: 'govde_cok_buyuk',
  429: 'cok_fazla_istek',
}

function reddiSonucaCevir(kod: TalepEdgeHatasi | null, durum: number | null): TalepSonucu {
  const sonuc = kod ?? (durum === null ? null : (DURUM_KODLARI[durum] ?? null))
  if (sonuc === 'ayni_talep_yeni_gonderildi') return { tur: 'zaten-alindi' }
  return hata(sonuc ?? 'bilinmiyor')
}

/**
 * Talebi uca gönderir. KAPI İLK SATIRDIR: `acik` boolean `true` değilse (kapalı, "true" dizgesi, 1, null, eksik) ağa çıkılmaz.
 * Başarı yalnız `{ ok: true, referans }` (referans uç biçiminde) cevabıdır; kimlik olmadan başarı SAYILMAZ.
 */
export async function talepGonder(supabase: TalepIstemcisi, acik: boolean, girdi: TalepGirdisi): Promise<TalepSonucu> {
  if (acik !== true) return { tur: 'kapali', sozlukAnahtari: TALEP_KAPALI_ANAHTARI }

  const kurulan = talepGovdesiKur(girdi)
  if (kurulan.tur === 'hata') return kurulan

  let yanit: { data: unknown; error: unknown }
  try {
    yanit = await supabase.functions.invoke(TALEP_UCU, { body: { ...kurulan.govde } })
  } catch {
    return hata('ag_hatasi')
  }

  if (yanit.error !== null && yanit.error !== undefined) {
    const sinif = await cagriHatasiniSinifla(yanit.error)
    if (sinif.tur === 'ag') return hata('ag_hatasi')
    if (sinif.tur === 'bilinmiyor') return hata('bilinmiyor')
    return reddiSonucaCevir(sinif.kod, sinif.durum)
  }

  const data = yanit.data
  if (!kayitMi(data)) return hata('bilinmiyor')
  if (data.ok === true && typeof data.referans === 'string' && TALEP_REFERANS_DESENI.test(data.referans)) {
    return { tur: 'tamam', referans: data.referans }
  }
  // Uç doğrulama reddini 2xx gövdede de taşıyabilir; tanınmayan her şey genel hata.
  return reddiSonucaCevir(edgeHatasiMi(data.error) ? data.error : null, null)
}
