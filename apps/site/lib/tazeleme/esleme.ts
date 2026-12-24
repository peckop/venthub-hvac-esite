import { DILLER, type Dil } from '@/lib/dil'
import { BOLUMLER, TUR_BOLUMU, adresUret } from '@/lib/rota/kural'

import {
  UUID_BICIMI,
  etiket,
  type EtiketAlani,
  type ListeTuru,
  type TazelemeProfili,
} from './etiket'
import { VITRIN_KIRACI_ID } from './kiraci'

/**
 * Tablo değişimi -> tazelenecek etiketler (plan §2.11, ALT-261 parça H). Eski uçtaki `route.ts` "tablo -> yol" dalları
 * burada "tablo -> etiket" kuralları olarak yeniden kuruldu; sayfa adresi yalnız rota modülünden (`adresUret`, kural 7)
 * gelir, etiket anahtarında kiracı ve dil vardır (kural 12). SAF fonksiyon: veritabanı, ağ, Next yok.
 *
 * Karar kuralları:
 *  1. Satırın KENDİ sayfası varsa (`sayfa`): yeni adresin ve (UPDATE'te değiştiyse) ESKİ adresin sayfa etiketi tazelenir
 *     (eski uçtaki URN-12 / `U12-a..s` karşılığı: slug A->B, A->B->A, INSERT yalnız yeni, DELETE eski satırı).
 *  2. Satırı listeleyen toplu okumalar (`listeler`): o türün `liste` etiketi.
 *  3. Çocuk satır (`fk`): olay yalnız ebeveyn kimliğini (FK) taşır, adres taşımaz; etiket ebeveynin `id`'siyle kurulur.
 *     FK geçerli UUID değilse kimliksiz GENİŞ etiket çekilir: DARALTILAMAYAN değişim SESSİZCE ATLANMAZ, genişletilir.
 *  4. Profil: fiyat, satış kipi ve yayın durumu (`anlikAlanlar`, `hepAnlik`) `anlik` ({ expire: 0 }); geri kalanı `max`.
 *     INSERT ve DELETE yayın durumunu değiştirir sayılır; UPDATE'te iki görüntü yoksa karşılaştırılamaz, güvenli taraf `anlik`.
 *  5. Aynı etiket iki kuraldan gelirse güçlü profil (`anlik`) kazanır.
 *  6. Ürünler mega menüsü (`menuAlanlari`, ALT-313 P3): menü verisi sayfa listelerinden AYRI `liste(menu)` etiketini taşır (kabuk her
 *     sayfada çizilir; `liste(urun|aile|kategori)` taşısaydı tek bir model yazımı bütün siteyi bayatlatırdı). Menünün okuduğu tabloda
 *     INSERT, DELETE, karşılaştırılamayan UPDATE (eski görüntü yok) ya da menünün OKUDUĞU alanlardan birinin değişimi `liste(menu)`
 *     etiketini (tr ve en) çeker; menüde okunmayan alanın değişimi (model teknik alanı gibi) çekmez. Profil olayın profilidir
 *     (yayın durumu değişimi `anlik`, ad ya da kapak değişimi `max`). Alan listeleri menü okumalarının kolonlarından gelir
 *     (`kategoriAgaci`, `kategoriModelSayilari` ve menü kurucusu `lib/katalog/menu/menu.ts`).
 */

type Kayit = Readonly<Record<string, unknown>>

export type OlayTuru = 'INSERT' | 'UPDATE' | 'DELETE'

export interface WebhookOlayi {
  type: OlayTuru
  table: string
  record: Kayit | null
  old_record: Kayit | null
}

export interface TazelemeEtiketi {
  etiket: string
  alan: EtiketAlani
  profil: TazelemeProfili
}

export type TazelemeKarari =
  | {
      sonuc: 'tazele'
      kiraciIds: readonly string[]
      etiketler: readonly TazelemeEtiketi[]
      /** Üretilemeyen adres/etiket gibi görünür tutulan sorunlar (yanıtta ve günlükte). */
      uyarilar: readonly string[]
      /** UPDATE'te `old_record` gelmedi: eski adres bilinemedi, yalnız yeni adres tazelendi (güvenli düşüş, görünür). */
      eskiDegerYok: boolean
    }
  | { sonuc: 'eslesme-yok' | 'ilgisiz' | 'kayit-yok' | 'kiraci-yok' }

type FkAlani = Extract<EtiketAlani, 'fiyat' | 'stok' | 'gorsel' | 'kademe' | 'sss'>
type GenisAlani = Extract<EtiketAlani, 'fiyat' | 'ozellik' | 'yasal' | 'vitrin-ayari' | 'satis-kipi' | 'sitemap'>

interface SayfaTanimi {
  /** Sayfa sahibi satırın rota türü (`menu` bir sayfa değildir, URN-213: yalnız `listeler`de görünür). */
  tur: Exclude<ListeTuru, 'menu'>
  /** Payload'da kayıt kimliğini taşıyan alan (model için SKU). */
  kimlikAlani: string
  /** Dil -> slug (ya da tam adres) alanının adı. Değer boş/null ise o dilde sayfa çizilmez. */
  alan: Readonly<Record<Dil, string>>
  /**
   * `slug`: alan değeri adresin son parçasıdır. `model`: `<slug>-p-<sku küçük harf>` (M1 `katalog_model_adres_*_uq`
   * indeksindeki adres biçimi). `adres`: alan değeri `/<dil>/<bölüm>/<ad>` tam yoldur (`uygulama_*.adres_tr/en`).
   */
  bicim: 'slug' | 'model' | 'adres'
}

interface TabloKurali {
  sayfa?: SayfaTanimi
  listeler?: readonly ListeTuru[]
  fk?: ReadonlyArray<{ alan: FkAlani; kimlikAlani: string }>
  genis?: readonly GenisAlani[]
  /** Bu alanlardan biri değişirse (ya da INSERT/DELETE ise) olay `anlik` profildedir. */
  anlikAlanlar?: readonly string[]
  /**
   * Ürünler menüsünün (`liste(menu)`) OKUDUĞU alanlar: bunlardan biri değişirse (ya da INSERT/DELETE/eski görüntü yoksa) olay `liste(menu)`
   * etiketini çeker. `listeler`ten farkı koşulludur: tablonun her olayı değil yalnız menüyü etkileyen olay çeker (kural 6).
   */
  menuAlanlari?: readonly string[]
  /** Fiyat/satış kipi tabloları: her olay `anlik`. */
  hepAnlik?: boolean
  /** Olay `anlik` ise satırın `id`'siyle `fiyat` çocuk etiketi de çekilir (fiyat görünürlüğü satırın kendi alanlarına bağlı). */
  fiyatEtiketi?: boolean
  /** Satırda `tenant_id` yok (yalnız `site_settings`); vitrinin tek kiracısı kullanılır. */
  kiracisiz?: boolean
  /** Yalnız bu anahtar değerli satırlar ilgilidir (yeni ya da eski görüntüde). */
  anahtarSuzgeci?: { alan: string; deger: string }
}

const DURUM: readonly string[] = ['durum']

const SLUG_TR_EN = { tr: 'slug_tr', en: 'slug_en' } as const
const ADRES_TR_EN = { tr: 'adres_tr', en: 'adres_en' } as const

/**
 * Menünün okuduğu alanlar (kural 6). Yayın durumunun kolon adı üç tabloda da `durum`dur (`database.types.ts` Row; menü okumaları
 * `.eq('durum', 'yayinda')` süzer). `tenant_id` kural 12 içindir: satır kiracı değiştirirse iki kiracının menüsü de bayatlar.
 *  - `katalog_kategori`: ağaç (`kategoriAgaci`): kimlik, ebeveyn, kod (menü kimliği), iki dilin slug'ı (menü adresi) ve adı, kategori görseli,
 *    kademe ve sıra (dizilim), yayın durumu.
 *  - `katalog_aile`: sayım ve kapak (`kategoriModelSayilari`): seri hangi kategoride (`kategori_id`), seri kapağı, yayın durumu, ayrıca
 *    `sira` ve `kod`: kapak `sira, kod, id` sırasıyla seçilir (Ürün #3057, URN-213 B7); yalnız sıra değişen seri kapağı değiştirebilir (ALT-327).
 *  - `katalog_model`: gömülü sayım: model hangi seride (`aile_id`) ve yayında mı. Teknik alan (`teknik`, SKU, ad, fiyat görünürlüğü vb.) menüde YOKTUR.
 * `katalog_kategori_aile_baglanti` (ikinci yerleşim) menüde okunmaz: kuralında `menuAlanlari` yoktur.
 */
const MENU_KATEGORI_ALANLARI = ['id', 'tenant_id', 'ust_id', 'kod', 'slug_tr', 'slug_en', 'ad_tr', 'ad_en', 'gorsel_yol', 'kademe', 'sira', 'durum'] as const
const MENU_AILE_ALANLARI = ['tenant_id', 'kategori_id', 'kapak_gorsel_yol', 'sira', 'tur_sira', 'kod', 'durum', 'ad_tr', 'ad_en', 'kisa_ad_tr', 'kisa_ad_en', 'seri_kaydi', 'slug_tr', 'slug_en'] as const
const MENU_MODEL_ALANLARI = ['tenant_id', 'aile_id', 'durum'] as const

/**
 * Tablo kuralları. Anahtar = `handle_supabase_webhook()` tetiğinin `TG_TABLE_NAME` değeri. Katalog tablolarının tetikleri
 * katalog M3 migration'ında kurulur (taslak §6; handler önce deploy); bu tabloda olup tetiği henüz kurulmamış tablo zararsızdır.
 * Tabloda OLMAYAN bir tablonun olayı `eslesme-yok` döner ve yanıtta görünür (eski vitrin tabloları `products`, `categories`
 * … yeni vitrini beslemez: M4'te salt okunur olurlar).
 */
const KURALLAR: Readonly<Record<string, TabloKurali>> = {
  // Sayfa sahibi satırlar (rota türüne göre).
  katalog_model: {
    sayfa: { tur: 'urun', kimlikAlani: 'sku', alan: SLUG_TR_EN, bicim: 'model' },
    listeler: ['urun'],
    anlikAlanlar: ['durum', 'teklif_modu', 'kdv_orani'],
    menuAlanlari: MENU_MODEL_ALANLARI,
    fiyatEtiketi: true,
  },
  katalog_aile: {
    sayfa: { tur: 'aile', kimlikAlani: 'kod', alan: SLUG_TR_EN, bicim: 'slug' },
    listeler: ['aile'],
    anlikAlanlar: DURUM,
    menuAlanlari: MENU_AILE_ALANLARI,
  },
  katalog_ust_aile: {
    sayfa: { tur: 'aileSayfa', kimlikAlani: 'kod', alan: SLUG_TR_EN, bicim: 'slug' },
    listeler: ['aileSayfa'],
    anlikAlanlar: DURUM,
  },
  katalog_kategori: {
    sayfa: { tur: 'kategori', kimlikAlani: 'kod', alan: SLUG_TR_EN, bicim: 'slug' },
    listeler: ['kategori'],
    anlikAlanlar: DURUM,
    menuAlanlari: MENU_KATEGORI_ALANLARI,
  },
  katalog_marka: {
    sayfa: { tur: 'marka', kimlikAlani: 'kod', alan: { tr: 'slug', en: 'slug' }, bicim: 'slug' },
    listeler: ['marka'],
    anlikAlanlar: DURUM,
  },
  uygulama_alani: {
    sayfa: { tur: 'uygulama', kimlikAlani: 'kod', alan: ADRES_TR_EN, bicim: 'adres' },
    listeler: ['uygulama'],
    anlikAlanlar: DURUM,
  },
  uygulama_mahal: {
    sayfa: { tur: 'uygulama', kimlikAlani: 'kod', alan: ADRES_TR_EN, bicim: 'adres' },
    listeler: ['uygulama'],
    anlikAlanlar: DURUM,
  },
  icerik_yazi: {
    sayfa: { tur: 'rehber', kimlikAlani: 'kod', alan: SLUG_TR_EN, bicim: 'slug' },
    listeler: ['rehber'],
    anlikAlanlar: DURUM,
  },

  // Çocuk satırlar: ebeveyn FK'sıyla etiketlenir.
  katalog_model_fiyat: { fk: [{ alan: 'fiyat', kimlikAlani: 'model_id' }], hepAnlik: true },
  katalog_fiyat_listesi: { genis: ['fiyat'], hepAnlik: true },
  katalog_model_stok: { fk: [{ alan: 'stok', kimlikAlani: 'model_id' }] },
  katalog_model_gorsel: { fk: [{ alan: 'gorsel', kimlikAlani: 'model_id' }], listeler: ['urun'], anlikAlanlar: DURUM },
  katalog_model_kademe: { fk: [{ alan: 'kademe', kimlikAlani: 'model_id' }], listeler: ['urun'], anlikAlanlar: DURUM },
  katalog_kategori_sss: { fk: [{ alan: 'sss', kimlikAlani: 'kategori_id' }], listeler: ['kategori'], anlikAlanlar: DURUM },

  // Bağ ve sözlük tabloları: toplu okumaları etkiler.
  katalog_kategori_baglanti: { listeler: ['kategori'], anlikAlanlar: DURUM },
  katalog_kategori_aile_baglanti: { listeler: ['kategori', 'aile'], anlikAlanlar: DURUM },
  katalog_aile_uygulama: { listeler: ['aile', 'uygulama'], anlikAlanlar: DURUM },
  icerik_yazi_aile: { listeler: ['rehber', 'aile'], anlikAlanlar: DURUM },
  uygulama_kumesi: { listeler: ['uygulama'], anlikAlanlar: DURUM },
  uygulama_bolumu: { listeler: ['uygulama'], anlikAlanlar: DURUM },
  uygulama_bolum_kalemi: { listeler: ['uygulama'], anlikAlanlar: DURUM },
  uygulama_mahal_parca: { listeler: ['uygulama'], anlikAlanlar: DURUM },
  katalog_ozellik: { genis: ['ozellik'], anlikAlanlar: DURUM },
  katalog_ozellik_deger: { genis: ['ozellik'], anlikAlanlar: DURUM },
  katalog_ozellik_grup: { genis: ['ozellik'], anlikAlanlar: DURUM },
  icerik_yasal: { genis: ['yasal'], anlikAlanlar: DURUM },
  vitrin_ayari: { genis: ['vitrin-ayari'], anlikAlanlar: DURUM },

  /**
   * Satış kipi (karar 412): tek kaynak `site_settings.satis_kipi` (vitrin_ayari.satis_kipi yer tutucudur, okuyanı yok).
   * Fiyat görünürlüğü kipe bağlıdır, bu yüzden `fiyat` de çekilir; site haritası fiyat/kip bilgisine bağlı olabilir.
   * Tetik `WHEN (key = 'satis_kipi')` ile kurulu; buradaki süzgeç ikinci emniyet (eski uçtaki REC-168 dalı), anahtar
   * yeniden adlandırılmışsa eski ad da sayılır.
   */
  site_settings: {
    kiracisiz: true,
    anahtarSuzgeci: { alan: 'key', deger: 'satis_kipi' },
    genis: ['satis-kipi', 'fiyat', 'sitemap'],
    hepAnlik: true,
  },
}

/** Tazelemeye konu olabilen tablolar (eşlik testi ve cetvel tablosu için). */
export const ESLEME_TABLOLARI: readonly string[] = Object.keys(KURALLAR)

function kuralBul(tablo: string): TabloKurali | undefined {
  return Object.hasOwn(KURALLAR, tablo) ? KURALLAR[tablo] : undefined
}

function metin(deger: unknown): string | undefined {
  return typeof deger === 'string' && deger.length > 0 ? deger : undefined
}

function degisti(yeni: Kayit, eski: Kayit, alan: string): boolean {
  return yeni[alan] !== eski[alan]
}

/**
 * Olay bu alanlardan birini değiştirdi sayılır mı? INSERT ve DELETE alanı değiştirir sayılır; UPDATE'te iki görüntü yoksa
 * karşılaştırılamaz, güvenli taraf "değişti" (fazla tazeler, bayat bırakmaz). Aksi hâlde yalnız gerçek değişim sayılır.
 */
function alanDegisti(alanlar: readonly string[], olay: WebhookOlayi): boolean {
  if (olay.type !== 'UPDATE') return true
  if (olay.record === null || olay.old_record === null) return true
  const { record, old_record } = olay
  return alanlar.some((alan) => degisti(record, old_record, alan))
}

function anlikMi(kural: TabloKurali, olay: WebhookOlayi): boolean {
  if (kural.hepAnlik === true) return true
  if (kural.anlikAlanlar === undefined || kural.anlikAlanlar.length === 0) return false
  return alanDegisti(kural.anlikAlanlar, olay)
}

/** Olay ürünler menüsünün okuduğu bir alanı değiştirdi mi (kural 6)? `menuAlanlari` olmayan tablo menüyü hiç çekmez. */
function menuyuCekiyorMu(kural: TabloKurali, olay: WebhookOlayi): boolean {
  if (kural.menuAlanlari === undefined || kural.menuAlanlari.length === 0) return false
  return alanDegisti(kural.menuAlanlari, olay)
}

interface SayfaAdresleri {
  adresler: Partial<Record<Dil, string>>
  uyarilar: string[]
}

/** Kayıttan her dilin sayfa adresi; adres YALNIZ rota kuralından (`adresUret`) gelir, kural dışı slug uyarı olur. */
function sayfaAdresleri(tanim: SayfaTanimi, kayit: Kayit): SayfaAdresleri {
  const adresler: Partial<Record<Dil, string>> = {}
  const uyarilar: string[] = []
  const kimlik = metin(kayit[tanim.kimlikAlani]) ?? '?'
  for (const dil of DILLER) {
    const deger = metin(kayit[tanim.alan[dil]])
    if (deger === undefined) continue
    let slug: string | undefined = deger
    if (tanim.bicim === 'model') {
      const sku = metin(kayit.sku)
      slug = sku === undefined ? undefined : `${deger}-p-${sku.toLowerCase()}`
    } else if (tanim.bicim === 'adres') {
      const onek = `/${dil}/${BOLUMLER[TUR_BOLUMU[tanim.tur]][dil]}/`
      slug = deger.startsWith(onek) ? deger.slice(onek.length) : undefined
    }
    if (slug === undefined) {
      uyarilar.push(`adres-uretilemedi:${tanim.tur}:${dil}`)
      continue
    }
    try {
      const adres = adresUret(
        { tur: tanim.tur, kimlik, slug: { tr: dil === 'tr' ? slug : null, en: dil === 'en' ? slug : null } },
        dil,
      )
      if (adres !== null) adresler[dil] = adres
    } catch {
      uyarilar.push(`adres-uretilemedi:${tanim.tur}:${dil}`)
    }
  }
  return { adresler, uyarilar }
}

function fkEtiketi(alan: FkAlani, kiraciId: string, dil: Dil, kimlik?: string): string {
  switch (alan) {
    case 'fiyat':
      return etiket.fiyat(kiraciId, dil, kimlik)
    case 'stok':
      return etiket.stok(kiraciId, dil, kimlik)
    case 'gorsel':
      return etiket.gorsel(kiraciId, dil, kimlik)
    case 'kademe':
      return etiket.kademe(kiraciId, dil, kimlik)
    case 'sss':
      return etiket.sss(kiraciId, dil, kimlik)
  }
}

function genisEtiketi(alan: GenisAlani, kiraciId: string, dil: Dil): string {
  switch (alan) {
    case 'fiyat':
      return etiket.fiyat(kiraciId, dil)
    case 'ozellik':
      return etiket.ozellik(kiraciId, dil)
    case 'yasal':
      return etiket.yasal(kiraciId, dil)
    case 'vitrin-ayari':
      return etiket.vitrinAyari(kiraciId, dil)
    case 'satis-kipi':
      return etiket.satisKipi(kiraciId, dil)
    case 'sitemap':
      return etiket.sitemap(kiraciId, dil)
  }
}

export function tazelemeKarari(olay: WebhookOlayi): TazelemeKarari {
  const kural = kuralBul(olay.table)
  if (kural === undefined) return { sonuc: 'eslesme-yok' }
  const aktif = olay.record ?? olay.old_record
  if (aktif === null) return { sonuc: 'kayit-yok' }

  if (kural.anahtarSuzgeci !== undefined) {
    const { alan, deger } = kural.anahtarSuzgeci
    if (aktif[alan] !== deger && olay.old_record?.[alan] !== deger) return { sonuc: 'ilgisiz' }
  }

  const kiraciIds = kural.kiracisiz === true
    ? [VITRIN_KIRACI_ID]
    : [...new Set([metin(olay.record?.tenant_id), metin(olay.old_record?.tenant_id)])].filter(
        (id): id is string => id !== undefined && UUID_BICIMI.test(id),
      )
  if (kiraciIds.length === 0) return { sonuc: 'kiraci-yok' }

  const profil: TazelemeProfili = anlikMi(kural, olay) ? 'anlik' : 'max'
  const menuCekilir = menuyuCekiyorMu(kural, olay)
  const uyarilar: string[] = []
  const harita = new Map<string, TazelemeEtiketi>()
  const ekle = (alan: EtiketAlani, uret: () => string, etiketProfili: TazelemeProfili = profil): void => {
    let metni: string
    try {
      metni = uret()
    } catch {
      uyarilar.push(`etiket-uretilemedi:${alan}`)
      return
    }
    const onceki = harita.get(metni)
    if (onceki === undefined || (onceki.profil === 'max' && etiketProfili === 'anlik')) {
      harita.set(metni, { etiket: metni, alan, profil: etiketProfili })
    }
  }

  // 1. Sayfa sahibi: yeni ve (UPDATE'te) eski adres.
  let eskiDegerYok = false
  let adresDegisti = false
  const sayfaAdresiKumeleri: Partial<Record<Dil, string[]>> = {}
  if (kural.sayfa !== undefined) {
    const yeni = olay.record === null ? undefined : sayfaAdresleri(kural.sayfa, olay.record)
    const eski = olay.old_record === null ? undefined : sayfaAdresleri(kural.sayfa, olay.old_record)
    uyarilar.push(...(yeni?.uyarilar ?? []), ...(eski?.uyarilar ?? []))
    if (olay.type === 'UPDATE' && olay.old_record === null) eskiDegerYok = true
    for (const dil of DILLER) {
      const adresler = [yeni?.adresler[dil], eski?.adresler[dil]].filter((a): a is string => a !== undefined)
      sayfaAdresiKumeleri[dil] = [...new Set(adresler)]
      if (yeni !== undefined && eski !== undefined && yeni.adresler[dil] !== eski.adresler[dil]) adresDegisti = true
    }
  }

  for (const kiraciId of kiraciIds) {
    for (const dil of DILLER) {
      for (const adres of sayfaAdresiKumeleri[dil] ?? []) ekle('sayfa', () => etiket.sayfa(kiraciId, dil, adres))
      for (const tur of kural.listeler ?? []) ekle('liste', () => etiket.liste(kiraciId, dil, tur))
      // Ürünler menüsü: etiket `etiket.liste` kurucusuyla üretilir (okuyan taraf `yukleyici.ts` ile aynı kurucu).
      if (menuCekilir) ekle('liste', () => etiket.liste(kiraciId, dil, 'menu'))
      for (const alan of kural.genis ?? []) ekle(alan, () => genisEtiketi(alan, kiraciId, dil))
      for (const fk of kural.fk ?? []) {
        const kimlikler = [...new Set([metin(olay.record?.[fk.kimlikAlani]), metin(olay.old_record?.[fk.kimlikAlani])])].filter(
          (k): k is string => k !== undefined,
        )
        const gecerli = kimlikler.filter((k) => UUID_BICIMI.test(k))
        // Kimlik yok ya da UUID değil: daraltılamaz, kimliksiz geniş etiket (sessiz atlama yok).
        if (gecerli.length === 0 || gecerli.length !== kimlikler.length) {
          uyarilar.push(`kimlik-kural-disi:${fk.alan}`)
          ekle(fk.alan, () => fkEtiketi(fk.alan, kiraciId, dil))
        }
        for (const kimlik of gecerli) ekle(fk.alan, () => fkEtiketi(fk.alan, kiraciId, dil, kimlik))
      }
      if (kural.fiyatEtiketi === true && profil === 'anlik') {
        const id = metin(aktif.id)
        if (id !== undefined && UUID_BICIMI.test(id)) ekle('fiyat', () => etiket.fiyat(kiraciId, dil, id))
        else {
          uyarilar.push('kimlik-kural-disi:fiyat')
          ekle('fiyat', () => etiket.fiyat(kiraciId, dil))
        }
      }
      // Site haritası: sayfa ekleme/silme, yayın durumu ve adres değişimi (SEO-68).
      if (kural.sayfa !== undefined && (olay.type !== 'UPDATE' || profil === 'anlik' || adresDegisti)) {
        ekle('sitemap', () => etiket.sitemap(kiraciId, dil))
      }
    }
  }

  return {
    sonuc: 'tazele',
    kiraciIds,
    etiketler: [...harita.values()],
    uyarilar: [...new Set(uyarilar)],
    eskiDegerYok,
  }
}
