import type { Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type {
  KatalogAile,
  KatalogAileTam,
  KatalogMarka,
  KatalogMarkaSerisi,
  KatalogModelGorsel,
  KatalogModelKademe,
  KatalogModelOzet,
  KatalogUstAile,
} from '@/lib/services/katalog/tipler'
import { galerileriOku } from './galeri-oku'
import { modelListeAdlari } from './marka-on-eki'
import { modelListeKodu } from './model-kodu'
import { aileMetni, katalogDosyasiAdi, seriKaydiKatalogModu, type AileIcerik } from './aile-icerik'
import { aileKisaAdi, dilAdi, modelBaglantilari, urunlerAdresi, type SeriKarti } from './icerik'
import { kartDegerleri, kategoriSutunlari, sutunSec, type SutunKodu } from './kart-ozellikleri'
import { egriKademeleri, type EgriKademesi } from './model-sayfasi'
import { olcuCizimiOku, olcuyuYayindakilereSuz, type OlcuCizimi } from './olcu-cizimi'
import { seriKaydiOku, seriKaydindanKisaAd, type SeriKaydi } from './seri-kaydi'
import { kasaBolumleri, type KasaBolumu } from './kasa-bolumu'
import { sayfaAtfiniAyikla } from './sayfa-atfi'
import { sonEgrili } from './seri-egri-oneri'
import { otekiSeriler, turOzeti, type TurOzeti } from './tur-ozeti'
import { SES_ANAHTARLARI } from './ses-alani'
import { bulucuDegerleri, type BulucuDegerleri } from './tur-bulucu'
import { mesafeOku, mesafeyeGoreAyir } from './ses-mesafe'

/** Katalog sayfa atıfı "(s.10)" görünmez (prototip `sayfaSil`); veri değişmez, yalnız gösterimde ayıklanır. */
function tanimAyikla(tanim: string | null): string | null {
  return tanim === null ? null : sayfaAtfiniAyikla(tanim)
}

/**
 * Seri sayfası içeriği (TSR-150, şartname SR-1…SR-104'ün URUN payı; URN-221). SAF + DI: okumalar `SeriYukleyicileri` ile gelir (gerçek
 * bağlama `seri-sayfasi-yukleyiciler.ts`), kural burada. Yeni DB okuması YOKTUR: hepsi seri, model, galeri ve ürünler kökünün önbellekli
 * yükleyicileridir. Okuma hatası fırlatılır (sayfa önbelleğe girmez); seri yoksa `null`.
 *
 * Sayım tek kaynağı: başlıktaki "n model", kapak sayaçları ve liste AYNI model kümesinden gelir (adı bu dilde dolu modeller). Kapak
 * sayaçları (en düşük ses, çap aralığı, en yüksek debi, en yüksek basınç) o kümenin teknik alanlarından hesaplanır, sabit yazılmaz.
 * Veri olmayan bölümler (kesit, "hangisi bana göre", ölçü tablosu, aksesuar, ayrıntılar, seri SSS, fan performansı) URN-260'tan beri
 * ÇİZİLİR: prototipteki yerinde ve başlığıyla, gövdesi yer tutucu (`ds.veri-yok`), sonucu ve süzgeci etkilemez (katalogda karşılıkları yoktur:
 * `katalog_aile`te açıklama ve kapaktan başka seri içeriği yok). 3 hızlı ses tablosu koşullu veridir: modellerin `katalog_model_kademe.ses_lp_dba`
 * değerleri varsa (KTL-168) kendiliğinden dolar (`ses`), yoksa yer tutucudur.
 */

export interface SeriYukleyicileri {
  aile(slug: string, dil: Dil): Promise<KatalogAileTam | null>
  aileModelleri(aileId: string): Promise<readonly KatalogModelOzet[]>
  /** Model sırası (URN-286, SR-45; `katalog_model.sira`): [model kimliği, sıra] çiftleri. Verilmezse ya da boşsa sıra debi sırasıdır. */
  aileModelSiralari?(aileId: string): Promise<ReadonlyArray<readonly [string, number]>>
  kategoriAgaci(): Promise<readonly KategoriDugumu[]>
  markalar(): Promise<readonly KatalogMarka[]>
  /** Yayındaki seriler (`kategori_id`, `marka_id`, `model_sayisi` ile): kardeş seriler ve sayılar buradan. */
  seriler(): Promise<readonly KatalogMarkaSerisi[]>
  /** Aynı üst ailedeki seriler. */
  ustAileSerileri(ustAileId: string): Promise<readonly KatalogAile[]>
  /** Üst aile satırı kimlikle (adı ve adresi için); okuma yoksa `null` (bölüm çizilmez). */
  ustAile(ustAileId: string): Promise<KatalogUstAile | null>
  /**
   * Üst ailenin editoryal içeriği (`katalog_ust_aile.icerik`, çözülmüş; aile sayfasındaki `icerik` yükleyicisiyle aynı kaynak). Yalnız "Katalog modu"
   * düğmesinin var olup olmadığını söyler. Bağlı değilse (kolon migration'la gelir, OPS-825) ya da `null` dönerse katalog sayfası yoktur.
   */
  ustAileIcerik?(ustAileId: string): Promise<AileIcerik | null>
  fotografliModeller(): Promise<readonly string[]>
  seriGorselYollari(): Promise<readonly { model_id: string; yol: string }[]>
  modelGorselleri(modelId: string): Promise<readonly KatalogModelGorsel[]>
  /** ALT-460: modellerin galerileri TEK toplu okumayla (tanımlıysa `modelGorselleri` model başına çağrılmaz; bkz. `galeri-oku.ts`). */
  modelGalerileri?(modelIdleri: readonly string[]): Promise<ReadonlyMap<string, readonly KatalogModelGorsel[]>>
  /**
   * Serinin modellerinin Lp dolu kademeleri, TEK toplu okuma (ses değerleri için; seri başına en çok bir kademe okuması, model başına değil).
   * Okunamazsa hata fırlatılır; kademesi olmayan model için satır yoktur.
   */
  seriSesKademeleri(modelIdleri: readonly string[], dil: Dil): Promise<readonly ModelSesKademesi[]>
  /**
   * Serinin modellerinin P-Q eğrisi dolu kademeleri, TEK toplu okuma (URN-278, "Fan performansı" ve ihtiyaç süzmesi). Okunamazsa hata
   * fırlatılır; eğrisi olmayan model için satır yoktur.
   */
  seriEgriKademeleri(modelIdleri: readonly string[], dil: Dil): Promise<readonly ModelEgriKademesi[]>
  /**
   * Verilen SKU'lardan HERHANGİ BİR seride yayında olanlar, TEK toplu okuma (URN-346). Ölçü tablosu başka seride duran kardeş modelleri de taşır
   * (üretici tablosu ortak); yalnız bu serinin dışında kalan sütun SKU'ları sorulur, hiç yoksa çağrılmaz. Bağlı değilse yalnız bu serinin modelleri
   * yayındadır. Dönmeyen SKU yayında değildir; okuma hatası fırlatılır.
   */
  yayindakiSkular?(skular: readonly string[]): Promise<readonly string[]>
  /**
   * `yayindakiSkular` ile aynı süzgeç, adlarıyla (ölçü tablosu sütun başlığı: başka seride duran kardeş model kodla değil adla yazılır, prototip). Bağlıysa o kullanılır;
   * bağlı değilse kod yazılır.
   */
  yayindakiModelAdlari?(skular: readonly string[]): Promise<ReadonlyArray<{ sku: string; ad_tr: string | null; ad_en: string | null }>>
}

/** Eğri okumasının satırı: kademe alanları (ham `egri_pq` dahil) + hangi modele ait olduğu. */
export type ModelEgriKademesi = Pick<KatalogModelKademe, 'kademe_no' | 'etiket_tr' | 'etiket_en' | 'egri_pq'> & { model_id: string }

/**
 * Ses tablosunun okuduğu kademe alanları. `ses_lp` (emiş Lp'nin kaynağı, KTL-314) İSTEĞE BAĞLIDIR: yoksa bugünkü davranış (`ses_lp_dba`).
 */
export type SesKademesi = Pick<KatalogModelKademe, 'kademe_no' | 'etiket_tr' | 'etiket_en' | 'ses_lp_dba' | 'ses_lp_mesafe_m'> & Partial<Pick<KatalogModelKademe, 'ses_lp'>>

/** Eğri kademelerini sıradan adlandırır (girdi değişmez); ad üreticisi yoksa aynı dizi döner. */
export function hizAdlandir<T extends { ad: string }>(egri: readonly T[], hizAdi: ((n: number) => string) | undefined): T[] {
  return hizAdi === undefined ? [...egri] : egri.map((k, i) => ({ ...k, ad: hizAdi(i + 1) }))
}

/**
 * Kademenin ses basıncı değeri (KTL-314; prototip `Aile.dc.html:185` "emiş Lp 3 m"): `ses_lp.emis` sonlu sayıysa o, değilse `ses_lp_dba`. `ses_lp` nesne değilse
 * (null, dizi, dize) emiş yok sayılır. `ses_lp_dba` boşsa `null` (kademe tabloya girmez).
 */
export function kademeLpDegeri(k: Pick<SesKademesi, 'ses_lp_dba' | 'ses_lp'>): number | null {
  const lp = k.ses_lp
  if (typeof lp === 'object' && lp !== null && !Array.isArray(lp)) {
    const emis = lp.emis
    if (typeof emis === 'number' && Number.isFinite(emis)) return emis
  }
  return typeof k.ses_lp_dba === 'number' && Number.isFinite(k.ses_lp_dba) ? k.ses_lp_dba : null
}


/** Toplu okumanın satırı: kademe alanları + hangi modele ait olduğu. */
export type ModelSesKademesi = SesKademesi & { model_id: string }

/** Süzgeç grup kimlikleri: `SeriModeli.suz` anahtarları (DS `ModelList` `suz` sözleşmesi). */
export const SERI_SUZGEC = { cap: 'cap', koruma: 'koruma' } as const
/** Değeri olmayan modelin süzgeç değeri (DS `suzD`: boş değer "—" seçeneğine düşer). */
export const SERI_BELIRTILMEMIS = '\u2014'

export interface SeriModeli {
  sku: string
  ad: string
  href?: string
  kod?: string
  /** Motor tipi ("AC" · "EC"): satır altında kodun yanında (SR-39…50); katalogda yoksa yok. */
  motor?: string
  /** Liste sütunları, `SeriSayfasi.sutunlar` sırasıyla; değeri olmayan sütun `{ v: null }`. */
  degerler: Array<{ v: string | null; birim?: string; ek?: string }>
  suz: Record<string, string | number>
  gorseller: string[]
  seriGorseli?: boolean
  /** Teklif listesine ekleme: iki dilin adı ve adresi (kabuk listesi dili sonradan seçer). */
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  debi: number | null
  /** Bulucu (`?b=`) süzmesi için teknik tercih değerleri (SR-102, `bulucuDegerleri`); fixture'larda yok olabilir (boş sayılır). */
  bul?: BulucuDegerleri
  /**
   * Modelin fan eğrisi kademeleri (URN-278): "Fan performansı" ihtiyaç süzmesi her modeli kendi eğrisiyle değerlendirir (DS `ModelList`
   * `kademeler`). Eğrisi olmayan modelde boş dizi; süzmede elenir.
   */
  egri: EgriKademesi[]
}

/** "Fan performansı" bölümünün modeli: serinin sıralı listesindeki eğrisi olan ilk model (seri kipinde model seçici yoktur, SR-65). */
export interface SeriEgrisi {
  sku: string
  /** Bölüm başlığının altında gösterilen model etiketi (modelin adı). */
  ad: string
  /** Kanal çapı (mm): "basıncı bilmiyorum" tahmini bununla hesaplanır; modelde yoksa yok. */
  cap?: number
  kademeler: EgriKademesi[]
}

export interface SeriSuzgecGrubu {
  id: string
  baslik: string
  secenekler: Array<{ deger: string | number; ad: string; n: number }>
}

export interface SeriOzeti {
  /** Hazır yazılmış değerler; verisi olmayan sayaç `null` (çizilmez). */
  ses: string | null
  cap: string | null
  debi: string | null
  basinc: string | null
}

/**
 * Ses tablosu satırı (DS `SoundTable` sözleşmesi): hız kademesi başına katalog ses basıncı (Lp). `mesafe`: o kademenin ölçüm mesafesi (m, kademe satırındaki
 * `ses_lp_mesafe_m`; `null` = bilinmiyor). Sabit "3 m" varsayımı yoktur (URN-341); farklı mesafeler aynı tabloya girmez (`seriSesGruplari`).
 */
export interface SeriSesModeli {
  sku: string
  ad: string
  foto?: string
  href?: string
  hizlar: Array<{ ad: string; db: number; mesafe: number | null }>
}

/** Aynı ölçüm mesafesindeki ses satırları: her grup ayrı `SoundTable`dır (kendi ölçeği, "en sessizi" cümlesi, sırası ve mesafe notu). */
export interface SeriSesGrubu {
  /** Grubun ortak mesafesi (m); `null` = mesafesi bilinmeyen kademeler (not mesafe iddia etmez). */
  mesafe: number | null
  modeller: SeriSesModeli[]
}

export interface SeriKonumOgesi {
  ad: string
  href?: string
}

/** Serinin bağlı olduğu tür ve öteki seriler (model sayfasıyla ortak okuyucu: `tur-ozeti.ts`). */
export type SeriTuru = TurOzeti

export interface SeriSayfasi {
  ad: string
  /** Serinin kısa adı (SR-14/20/32/83: başlık, kırıntı ve "… modelleri" kısa adla); yoksa ya da addan farksızsa yok. */
  kisaAd?: string
  adres: string
  marka?: { ad: string; logo?: string }
  /** Açıklama paragrafı: boşsa yok. */
  tanim: string | null
  kapakFoto?: string
  /** Kırıntıdaki kategori zinciri (kökten türe); üst aile ve seri çağıranda eklenir. */
  kategoriler: SeriKonumOgesi[]
  ustAile: SeriKonumOgesi | null
  modelSayisi: number
  modeller: SeriModeli[]
  sutunlar: readonly SutunKodu[]
  suzgecler: SeriSuzgecGrubu[]
  ozet: SeriOzeti
  /**
   * Kapak alt başlığı (SR, URN-347): üst ailenin `katalog_ust_aile.icerik.iddia` {tr, en} metni (prototipte `aile.iddia`; seriye değil üst aileye aittir, aile kapağındaki
   * iddiayla aynı alan). Alan boş ya da yoksa (üst aile yok, içerik yok) YOK: kapakta hiçbir şey çizilmez.
   */
  iddia?: string
  /**
   * Serinin üst ailesinin içerik kaydı (`katalog_ust_aile.icerik`) var mı (prototip `ICV = !!L` ve `L.aile`)? Kapaktaki "Fan performansı ↓" düğmesi YALNIZ içerik dosyası olan ailede çizilir
   * (Aile.dc.html `perfVar: kadVar`, AL-24); yoksa (örn. CA ES) yok.
   */
  ustIcerikVar?: true
  /** `ozet`in sayısal hâli (üst aile kapağı alt serilerin sayılarını birleştirir); okuyucu her zaman yazar, fixture'larda yok olabilir. */
  ozetSayi?: SeriOzetiSayi
  /** Çap, debi ve ses için tüm modellerin alt-üst aralığı (aile "arasındaki fark" tablosu); okuyucu her zaman yazar, fixture'larda yok olabilir. */
  aralik?: SeriOlcuAraligi
  /** 3 hızlı ses tablosu satırları; tablo yalnız en az bir modelde ≥2 hız değeri varsa çizilir (`sesTablosuVar`), yoksa bölüm yer tutucudur. */
  ses: SeriSesModeli[]
  sesTablosuVar: boolean
  /** "Fan performansı" bölümünün modeli; seride hiç eğri yoksa `null` (bölüm yer tutucu kalır). */
  egri: SeriEgrisi | null
  /** Aynı üst ailedeki öteki seriler (üst aile adı okunduysa). */
  ailedekiler: Array<SeriKarti & { modelSayisi: number }>
  tur: SeriTuru | null
  /** Ölçü çizimi ve harf tablosu (`katalog_aile.olcu_cizimi`); alan boş ya da bozuksa `null` (bölüm yer tutucu kalır). */
  olcu: OlcuCizimi | null
  /** Ölçü tablosunda bu serinin dışında duran kardeş modellerin SKU → görünen adı (serinin kendi modelleri `modeller`dedir). */
  olcuAdlari: Record<string, string>
  /** Ayrıntılar, aksesuar ve SSS (`katalog_aile.seri_kaydi`); alan boş ya da bozuksa `null` (bölümler yer tutucu kalır). */
  kayit: SeriKaydi | null
  /** "Kasalar ve Valf Grupları" gibi bağlı seri bölümleri (SR-101); ilişki yoksa boş. */
  kasalar: KasaBolumu[]
  /**
   * Katalog modu düğmesi çizilsin mi (SR-30; prototip `Aile.dc.html` 113, KV): üst ailenin `icerik.katalogModu` kataloğu varsa (aile sayfasındaki
   * `katalogModu` kaynağıyla aynı veri); üst ailesi olmayan tek seride `seri_kaydi.katalogModu` (aynı biçim). Serinin kendi sayfa eşlemesi (`sayfa[<seri kodu>]`) bu koşulun parçası DEĞİLDİR: eşleme yoksa (örn. Lineo ES)
   * düğme yine çizilir, kip kataloğun ilk sayfasında açılır ve Tablo/Eğri çipleri çizilmez (`katalogSayfalari` yok). Kaynak (`ustAileIcerik`) bağlı
   * değilse ya da aile kataloğu yoksa `false`/yok: düğme çizilmez.
   */
  katalogSayfasiVar?: boolean
  /** Katalog modunun açılış ve atlama sayfaları (URN-324, KM-4): serinin `[tablo, eğri]` katalog sayfa numaraları; `katalogSayfasiVar` ile aynı kaynak. */
  katalogSayfalari?: { tablo: number; egri: number | null; sonraki: number | null }
  /** Katalog modunun veri dosyası adı (`katalogModu.katalog`); `katalogSayfasiVar` ile birlikte. */
  katalogDosyasi?: string
  /** Katalog modu başlığı (`katalogModu.baslik`'ın bu dildeki metni); yoksa alan yok. */
  katalogBasligi?: string
  /** Serinin kodu (`katalog_aile.kod`); belge dizinindeki `seriler` ile eşleşen anahtar (sayfa sonu katalog adımı, URN-352). Kayıtta yoksa alan yok. */
  kod?: string
}

// ---- teknik alanlar ----------------------------------------------------------------------------------------------------------------

const TEKNIK = {
  cap: ['diameter_mm'],
  koruma: ['ip_rating'],
  debi: ['max_delivery_m3h', 'nominal_delivery_m3h'],
  basinc: ['max_static_pressure_pa', 'nominal_static_pressure_pa', 'max_pressure_pa'],
  ses: SES_ANAHTARLARI,
  motor: ['motor_type'],
} as const satisfies Record<string, readonly string[]>

const nesne = (teknik: Json): Record<string, Json | undefined> | null =>
  teknik !== null && typeof teknik === 'object' && !Array.isArray(teknik) ? teknik : null

function teknikSayi(teknik: Json, anahtarlar: readonly string[]): number | null {
  const t = nesne(teknik)
  if (t === null) return null
  for (const a of anahtarlar) {
    const v = t[a]
    if (typeof v === 'number' && Number.isFinite(v)) return v
  }
  return null
}

function teknikMetni(teknik: Json, anahtarlar: readonly string[]): string | null {
  const t = nesne(teknik)
  if (t === null) return null
  for (const a of anahtarlar) {
    const v = t[a]
    if (typeof v === 'string' && v.trim() !== '') return v.trim()
  }
  return null
}

const yerelKodu = (dil: Dil): string => (dil === 'tr' ? 'tr-TR' : 'en-GB')
const sayiYaz = (n: number, dil: Dil, ondalik: number): string =>
  new Intl.NumberFormat(yerelKodu(dil), { minimumFractionDigits: ondalik, maximumFractionDigits: ondalik }).format(n)

/**
 * Kapak sayaçları (SR-24…27): en düşük ses (bir ondalık), çap aralığı ("Ø100–315"), en yüksek debi (tam sayı), en yüksek basınç
 * (tam sayı). Değeri hiçbir modelde olmayan sayaç `null`. Birim ve etiket çizen tarafta (sözlük).
 */
export function seriOzeti(modeller: ReadonlyArray<{ olcu: { debi: number | null; basinc: number | null; ses: number | null; cap: number | null } }>, dil: Dil): SeriOzeti {
  return ozetiYaz(seriOzetiSayi(modeller), dil)
}

/** Kapak sayaçlarının sayısal hâli (aile kapağı birkaç serinin sayılarını biçimlemeden birleştirir); değeri olmayan alan `null`. */
export interface SeriOzetiSayi {
  ses: number | null
  capAlt: number | null
  capUst: number | null
  debi: number | null
  basinc: number | null
}

export function seriOzetiSayi(modeller: ReadonlyArray<{ olcu: { debi: number | null; basinc: number | null; ses: number | null; cap: number | null } }>): SeriOzetiSayi {
  const sayilar = (k: 'debi' | 'basinc' | 'ses' | 'cap'): number[] => modeller.flatMap((m) => (m.olcu[k] === null ? [] : [m.olcu[k]]))
  const en = (d: number[], f: (...n: number[]) => number): number | null => (d.length === 0 ? null : f(...d))
  const cap = sayilar('cap')
  return {
    ses: en(sayilar('ses'), Math.min),
    capAlt: en(cap, Math.min),
    capUst: en(cap, Math.max),
    debi: en(sayilar('debi'), Math.max),
    basinc: en(sayilar('basinc'), Math.max),
  }
}

/** Bir ölçünün serinin TÜM modelleri üzerindeki en düşük ve en yüksek değeri (aile "arasındaki fark" tablosu; prototip `Aile.dc.html:113` `rg`). */
export interface OlcuAraligi {
  alt: number
  ust: number
}

/** Aile "arasındaki fark" satırlarının sayısal aralıkları; hiçbir modelde değeri olmayan ölçü `null`. Kapak sayaçlarıyla AYNI model ölçülerinden gelir. */
export interface SeriOlcuAraligi {
  cap: OlcuAraligi | null
  debi: OlcuAraligi | null
  ses: OlcuAraligi | null
}

export function seriOlcuAraligi(modeller: ReadonlyArray<{ olcu: { debi: number | null; ses: number | null; cap: number | null } }>): SeriOlcuAraligi {
  const aralik = (k: 'debi' | 'ses' | 'cap'): OlcuAraligi | null => {
    const d = modeller.flatMap((m) => (m.olcu[k] === null ? [] : [m.olcu[k]]))
    return d.length === 0 ? null : { alt: Math.min(...d), ust: Math.max(...d) }
  }
  return { cap: aralik('cap'), debi: aralik('debi'), ses: aralik('ses') }
}

/** Sayısal özetten hazır yazılmış değerler (SR-24…27 biçimi). */
export function ozetiYaz(s: SeriOzetiSayi, dil: Dil): SeriOzeti {
  return {
    ses: s.ses === null ? null : sayiYaz(s.ses, dil, 1),
    cap: s.capAlt === null || s.capUst === null ? null : s.capAlt === s.capUst ? `\u00D8${sayiYaz(s.capAlt, dil, 0)}` : `\u00D8${sayiYaz(s.capAlt, dil, 0)}\u2013${sayiYaz(s.capUst, dil, 0)}`,
    debi: s.debi === null ? null : sayiYaz(s.debi, dil, 0),
    basinc: s.basinc === null ? null : sayiYaz(s.basinc, dil, 0),
  }
}

// ---- model fotoğrafı ----------------------------------------------------------------------------------------------------------------

type Galeri = Pick<KatalogModelGorsel, 'foto_turu' | 'yol'>
const dolu = (yol: string | null | undefined): yol is string => typeof yol === 'string' && yol.trim() !== ''

function dosyaAdi(yol: string): string {
  const son = yol.trim().split(/[?#]/)[0]?.split('/').pop() ?? ''
  const nokta = son.lastIndexOf('.')
  return (nokta > 0 ? son.slice(0, nokta) : son).toLowerCase()
}

/**
 * Model satırı fotoğrafı (SR-39): modelin kendi fotoğrafı, yoksa SKU adlı seri fotoğrafı (aktarım modele özel fotoğrafı `seri` yazar ve
 * dosyayı SKU ile adlandırır), yoksa serinin başka fotoğrafı ya da kapağı ("Seri görseli" etiketli). Hiçbiri yoksa boş.
 */
export function seriModelFotosu(sku: string, galeri: readonly Galeri[], seriYollari: readonly string[], seriKapagi: string | null): { gorseller: string[]; seriGorseli: boolean } {
  const kendi = galeri.find((g) => g.foto_turu === 'model' && dolu(g.yol))
  if (kendi !== undefined) return { gorseller: [kendi.yol.trim()], seriGorseli: false }
  const skuAdli = seriYollari.find((y) => dosyaAdi(y) === sku.toLowerCase())
  if (skuAdli !== undefined) return { gorseller: [skuAdli.trim()], seriGorseli: false }
  const seri = seriYollari.find(dolu) ?? (dolu(seriKapagi) ? seriKapagi.trim() : undefined)
  return seri === undefined ? { gorseller: [], seriGorseli: false } : { gorseller: [seri.trim()], seriGorseli: true }
}

// ---- model satırı -------------------------------------------------------------------------------------------------------------------

type Olcu = { debi: number | null; basinc: number | null; ses: number | null; cap: number | null }
interface OlculuModel {
  id: string
  satir: SeriModeli
  olcu: Olcu
  /** Eğri okumasında `teknik.pq_curve` yedeği için. */
  teknik: Json
}

function modelSatiri(
  model: KatalogModelOzet,
  sutunlar: readonly SutunKodu[],
  dil: Dil,
  foto: { gorseller: string[]; seriGorseli: boolean },
  markaAdi: string | undefined,
  aileKodu: string,
): OlculuModel | null {
  const ad = dilAdi(model.ad_tr, model.ad_en, dil)
  if (ad === null) return null
  const baglanti = modelBaglantilari([model], dil)[0]
  // URN-396 (2): İngilizce debi/basınç yanında ABD birimi, prototip `katalog.js` `modeller` → `ekBirim` (Aile.dc.html:100 `m.degerler`); Türkçede yok.
  const degerler = kartDegerleri(model.teknik, sutunlar, dil, true)
  const cap = teknikSayi(model.teknik, TEKNIK.cap)
  const koruma = teknikMetni(model.teknik, TEKNIK.koruma)
  const motor = teknikMetni(model.teknik, TEKNIK.motor)
  const suz: Record<string, string | number> = {}
  if (cap !== null) suz[SERI_SUZGEC.cap] = cap
  if (koruma !== null) suz[SERI_SUZGEC.koruma] = koruma
  const satir: SeriModeli = {
    sku: model.sku,
    // URN-377 A1: model satırı adı prototipteki gibi HAM (Aile.dc.html:118 `ad: u[0]`); harf düzeni (`adBicim`) yalnız ürün kartı ve model sayfasındadır.
    ad,
    degerler: sutunlar.map((k) => {
      const d = degerler.find((x) => x.k === k)
      if (d === undefined) return { v: null }
      return { v: d.v, ...(d.birim === undefined ? {} : { birim: d.birim }), ...(d.ek === undefined ? {} : { ek: d.ek }) }
    }),
    suz,
    gorseller: foto.gorseller,
    adlar: modelListeAdlari(model, markaAdi, aileKodu),
    adresler: { tr: modelBaglantilari([model], 'tr')[0]?.href ?? null, en: modelBaglantilari([model], 'en')[0]?.href ?? null },
    debi: teknikSayi(model.teknik, TEKNIK.debi),
    bul: bulucuDegerleri(model.teknik),
    egri: [],
  }
  if (baglanti?.href !== undefined) satir.href = baglanti.href
  // Kod satırı (SR-39…50): model kodu; kayıtta yoksa SKU (prototipte satır altı "VRT-17160 · AC"; model sayfası da SKU'yu kod yazar).
  satir.kod = modelListeKodu(model)
  if (motor !== null) satir.motor = motor
  if (foto.seriGorseli) satir.seriGorseli = true
  return { id: model.id, satir, teknik: model.teknik, olcu: { debi: satir.debi, basinc: teknikSayi(model.teknik, TEKNIK.basinc), ses: teknikSayi(model.teknik, TEKNIK.ses), cap } }
}

/**
 * Varsayılan sıra: önce `sira` (SKU → `katalog_model.sira`, 1'den başlayan tam sayı; prototipte `aile.urun` dizisinin sırası, URN-286 SR-45), sırası olan modeller
 * sıra artan; sırasız modeller sonda ve kendi aralarında debi artan (değeri olmayan sonda), eşitlikte SKU (kararlı). Hiç sıra yoksa yalnız debi sırası (davranış aynı).
 */
export function seriModelSirala<M extends { debi: number | null; sku: string }>(modeller: readonly M[], sira: ReadonlyMap<string, number> = new Map()): M[] {
  return [...modeller].sort((a, b) => {
    const sa = sira.get(a.sku)
    const sb = sira.get(b.sku)
    if (sa !== undefined && sb !== undefined && sa !== sb) return sa - sb
    if (sa !== undefined && sb === undefined) return -1
    if (sa === undefined && sb !== undefined) return 1
    if (a.debi === null && b.debi !== null) return 1
    if (a.debi !== null && b.debi === null) return -1
    if (a.debi !== null && b.debi !== null && a.debi !== b.debi) return a.debi - b.debi
    return a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0
  })
}

/** DB'deki genel kademe etiketleri (iki dil): gösterimde sıra numarasına eşlenir (URN-391). */
const GENEL_KADEME_ETIKETLERI: ReadonlySet<string> = new Set(['Min', 'Orta', 'Maks', 'Mid', 'Max'])

/**
 * 3 hızlı ses tablosu satırları (SR-60..64): modelin yayındaki kademelerinin `ses_lp_dba` değerleri, kademe sırasıyla. Değeri olmayan kademe
 * (boş, sayı değil) satıra girmez; hiç değeri olmayan model tabloya girmez. Kademe adı kayıttan (iki dil), yoksa "n. hız" etiketi. Uydurma ya da
 * tahmin değer yoktur: veri gelince (KTL-168) tablo kendiliğinden dolar.
 */
export function seriSesModelleri(
  girdi: ReadonlyArray<{ model: Pick<SeriModeli, 'sku' | 'ad' | 'href' | 'gorseller'>; kademeler: readonly SesKademesi[] }>,
  dil: Dil,
  hizAdi: (n: number) => string,
): SeriSesModeli[] {
  const sonuc: SeriSesModeli[] = []
  for (const { model, kademeler } of girdi) {
    const hizlar = [...kademeler]
      .sort((a, b) => a.kademe_no - b.kademe_no)
      .flatMap((k) => {
        const db = kademeLpDegeri(k)
        if (db === null || typeof k.ses_lp_dba !== 'number' || !Number.isFinite(k.ses_lp_dba)) return [] // `ses_lp_dba` boş kademe tabloya girmez (okuma da getirmez)
        return [{ ad: dilAdi(k.etiket_tr, k.etiket_en, dil) ?? hizAdi(k.kademe_no), db, mesafe: mesafeOku(k.ses_lp_mesafe_m) }]
      })
    if (hizlar.length === 0) continue
    // URN-391: prototip `sesKademe` (katalog.js:218) etiket vermeyen kademeyi sırasıyla "1", "2", "3" yazar; DB'de aynı kademeler Min/Orta/Maks diye durur.
    // Modelin en az iki kademesi var ve hepsinin etiketi genel kümedeyse (Min/Orta/Maks, Mid, Max) gösterimde sıra numarasına eşlenir;
    // karışık etiket ve tek kademeli model (yalnız "Maks") aynen kalır; veri değişmez.
    if (hizlar.length >= 2 && hizlar.every((h) => GENEL_KADEME_ETIKETLERI.has(h.ad))) hizlar.forEach((h, i) => { h.ad = String(i + 1) })
    const satir: SeriSesModeli = { sku: model.sku, ad: model.ad, hizlar }
    const foto = model.gorseller[0]
    if (foto !== undefined) satir.foto = foto
    if (model.href !== undefined) satir.href = model.href
    sonuc.push(satir)
  }
  return sonuc
}

/**
 * Ses satırlarını ölçüm mesafesine göre gruplar (URN-341): her mesafe kendi tablosudur. 2 m'de ölçülen Lp 3 m'dekinden yüksek çıkar; ikisi aynı ölçekte
 * ve aynı sırada durursa "en sessizi" cümlesi ve sıralama yanlış iddia olur. Mesafesi bilinmeyen kademeler ayrı (en sondaki) gruptur ve not mesafe yazmaz;
 * bir model birden çok mesafede kademe taşıyorsa her grupta yalnız o mesafenin kademeleriyle görünür. Tablo çizilmeyecek grup (hiçbir modelde ≥2 hız yok) düşer.
 */
export function seriSesGruplari(ses: readonly SeriSesModeli[]): SeriSesGrubu[] {
  const mesafeler = mesafeyeGoreAyir(ses.flatMap((m) => m.hizlar), (h) => h.mesafe).map((g) => g.m)
  return mesafeler.flatMap((mesafe): SeriSesGrubu[] => {
    const modeller = ses.flatMap((m): SeriSesModeli[] => {
      const hizlar = m.hizlar.filter((h) => h.mesafe === mesafe)
      return hizlar.length === 0 ? [] : [{ ...m, hizlar }]
    })
    return modeller.some((m) => m.hizlar.length >= 2) ? [{ mesafe, modeller }] : []
  })
}

/**
 * Süzgeç grupları (SR-33, SR-34): kanal çapı ve koruma sınıfı. Seçeneği 2'den az olan grup çizilmez. Değeri olmayan modeller ("—") yalnız
 * grupta en az iki ayrı değer varken ayrı seçenek olur (sayılar toplamda tutar). Sayı ve metin sıralıdır.
 */
export function seriSuzgecGrubu(modeller: ReadonlyArray<{ suz: Readonly<Record<string, string | number>> }>, id: string, baslik: string): SeriSuzgecGrubu {
  const harita = new Map<string | number, number>()
  for (const m of modeller) {
    const v = m.suz[id]
    if (v === undefined || v === '') continue
    harita.set(v, (harita.get(v) ?? 0) + 1)
  }
  const secenekler = [...harita.entries()]
    .sort((a, b) => (typeof a[0] === 'number' && typeof b[0] === 'number' ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0]), 'tr')))
    .map(([deger, n]) => ({ deger, ad: String(deger), n }))
  const bos = modeller.length - secenekler.reduce((t, o) => t + o.n, 0)
  if (secenekler.length > 1 && bos > 0) secenekler.push({ deger: SERI_BELIRTILMEMIS, ad: SERI_BELIRTILMEMIS, n: bos })
  return { id, baslik, secenekler }
}

export function seriSuzgecleri(modeller: ReadonlyArray<{ suz: Readonly<Record<string, string | number>> }>, etiket: { cap: string; koruma: string }): SeriSuzgecGrubu[] {
  return [seriSuzgecGrubu(modeller, SERI_SUZGEC.cap, etiket.cap), seriSuzgecGrubu(modeller, SERI_SUZGEC.koruma, etiket.koruma)].filter((g) => g.secenekler.length > 1)
}

// ---- kırıntı ve kardeşler -----------------------------------------------------------------------------------------------------------

const slugKolonu = (satir: { slug_tr: string | null; slug_en: string | null }, dil: Dil): string | null => (dil === 'tr' ? satir.slug_tr : satir.slug_en)

/** Kökten hedef kategoriye düğüm yolu (kök, ..., hedef); hedef yoksa boş. */
export function kategoriYolu(agac: readonly KategoriDugumu[], kategoriId: string | null | undefined): KategoriDugumu[] {
  if (kategoriId === null || kategoriId === undefined) return []
  for (const dugum of agac) {
    if (dugum.id === kategoriId) return [dugum]
    const alt = kategoriYolu(dugum.cocuklar, kategoriId)
    if (alt.length > 0) return [dugum, ...alt]
  }
  return []
}

const TEMIZ_BOS = (yol: string | null | undefined): string | undefined => (dolu(yol) ? yol.trim() : undefined)

/** Seri sayfasının içeriği. Seri bulunamazsa ya da bu dilde adı boşsa `null`. */
/**
 * "Hangisi bana göre" kartlarından başka bir serinin kodunu taşıyanlar (örn. Quiet ES kartı, `seri: vortice-lineo-quiet-es`) o serinin kendi
 * sayfasındadır; prototip de ortak kayıttan yalnız bu serinin sürümlerini gösterir (`Aile.dc.html:147`). Süzgeç kayıt kalmazsa kayıt aynen döner.
 */
function buSerininKaydi(kayit: SeriKaydi | null, aileKodu: string): SeriKaydi | null {
  if (kayit === null) return null
  const hangisi = kayit.hangisi.filter((h) => h.seri === undefined || h.seri === aileKodu)
  return hangisi.length === kayit.hangisi.length ? kayit : { ...kayit, hangisi }
}

/**
 * `secenek.sutunlar`: liste sütun kümesini kategoriden değil çağıranın verdiği kümeden alır. Seri ailesi sayfası (URN-312) kategorileri farklı serileri tek
 * listede birleştirir; hepsini aynı sütunlarla (debi, basınç, ses) okutur ki değer yanlış başlığın altına düşmesin.
 */
export async function seriSayfasi(
  slug: string,
  adres: string,
  dil: Dil,
  y: SeriYukleyicileri,
  etiket: { cap: string; koruma: string; hiz: (n: number) => string },
  secenek?: { sutunlar?: readonly SutunKodu[] },
): Promise<SeriSayfasi | null> {
  const aile = await y.aile(slug, dil)
  if (aile === null) return null
  const ad = dilAdi(aile.ad_tr, aile.ad_en, dil)
  if (ad === null) return null
  const ustId = aile.ust_aile_id ?? null
  const [modeller, agac, markalar, seriler, fotolu, seriGorselleri, ustAileSatiri, ustIcerik, modelSiralari] = await Promise.all([
    y.aileModelleri(aile.id),
    y.kategoriAgaci(),
    y.markalar(),
    y.seriler(),
    y.fotografliModeller(),
    y.seriGorselYollari(),
    ustId === null ? Promise.resolve(null) : y.ustAile(ustId),
    ustId === null || y.ustAileIcerik === undefined ? Promise.resolve(null) : y.ustAileIcerik(ustId),
    y.aileModelSiralari === undefined ? Promise.resolve([]) : y.aileModelSiralari(aile.id),
  ])
  // Üst aile satırı okunamadıysa (yok ya da yayında değil) kardeş seriler çizilmez (ad ve adres yok): boşa okuma atılmaz.
  const ustSeriler: readonly KatalogAile[] = ustId === null || ustAileSatiri === null ? [] : await y.ustAileSerileri(ustId)
  const yol = kategoriYolu(agac, aile.kategori_id)
  const hedef = yol[yol.length - 1]
  const sutunlar = secenek?.sutunlar ?? (aile.kategori_id === undefined ? undefined : kategoriSutunlari(agac).get(aile.kategori_id)) ?? sutunSec(hedef?.kod ?? '', yol[0]?.kod ?? '', hedef?.kart_kolonlari ?? [])

  const kapak = TEMIZ_BOS(aile.kapak_gorsel_yol) ?? null
  const fotoluKume = new Set(fotolu)
  const galeriler = await galerileriOku(y, modeller.filter((m) => fotoluKume.has(m.id)))
  const modelIdleri = new Set(modeller.map((m) => m.id))
  const seriYollari = new Map<string, string[]>()
  for (const g of seriGorselleri) if (modelIdleri.has(g.model_id)) seriYollari.set(g.model_id, [...(seriYollari.get(g.model_id) ?? []), g.yol])

  const cifter: OlculuModel[] = []
  for (const m of modeller) {
    const satir = modelSatiri(m, sutunlar, dil, seriModelFotosu(m.sku, galeriler.get(m.id) ?? [], seriYollari.get(m.id) ?? [], kapak), markalar.find((k) => k.id === aile.marka_id)?.ad.trim(), aile.kod)
    if (satir !== null) cifter.push(satir)
  }
  // Ses ve eğri kademeleri: seri başına ikişer TEK toplu okuma (model başına değil), birlikte.
  const cifterIdleri = cifter.map((c) => c.id)
  const [kademeSatirlari, egriSatirlari] = await Promise.all([y.seriSesKademeleri(cifterIdleri, dil), y.seriEgriKademeleri(cifterIdleri, dil)])
  // URN-377 A2: kademe adı veri etiketinden (Min/Orta/Maks) değil sıradan ("1. hız"; prototip Aile.dc.html:114). `egriKademeleri` model sayfasıyla ORTAKTIR ve etiketi korur; sıra adı burada verilir.
  for (const c of cifter) c.satir.egri = hizAdlandir(egriKademeleri(egriSatirlari.filter((k) => k.model_id === c.id), c.teknik, dil, etiket.hiz), etiket.hiz)
  const siraHaritasi = new Map(modelSiralari.flatMap(([id, sira]) => { const c = cifter.find((x) => x.id === id); return c === undefined ? [] : [[c.satir.sku, sira] as const] }))
  const sirali = seriModelSirala(cifter.map((c) => c.satir), siraHaritasi)
  // Fan performansı varsayılan modeli (SR-65; prototip girdi yokken eğrili modellerin SONUNCUSU (Aile.dc.html:124), girdi girilince istemci yeten en küçüğü seçer); hiçbirinde eğri yoksa bölüm yer tutucudur.
  const egriModeli = sonEgrili(sirali)
  const egriOlcusu = egriModeli === undefined ? undefined : cifter.find((c) => c.satir === egriModeli)?.olcu
  const kademeler = new Map<string, SesKademesi[]>()
  for (const c of cifter) kademeler.set(c.satir.sku, kademeSatirlari.filter((k) => k.model_id === c.id))
  const ses = seriSesModelleri(sirali.map((m) => ({ model: m, kademeler: kademeler.get(m.sku) ?? [] })), dil, etiket.hiz)
  const sayilar = new Map(seriler.map((s) => [s.id, s.model_sayisi] as const))

  const marka = markalar.find((m) => m.id === aile.marka_id)
  const markaAdi = marka?.ad.trim() ?? ''
  const logo = TEMIZ_BOS(marka?.logo_yol)
  const kategoriler: SeriKonumOgesi[] = yol.flatMap((d) => {
    const dAd = dilAdi(d.ad_tr, d.ad_en, dil)
    if (dAd === null) return []
    const href = urunlerAdresi(dil, slugKolonu(d, dil), ['kategori'])
    return [href === undefined ? { ad: dAd } : { ad: dAd, href }]
  })
  const ustAdi = ustAileSatiri?.ad.trim() ?? ''
  const ustHref = ustAileSatiri === null ? undefined : urunlerAdresi(dil, slugKolonu(ustAileSatiri, dil), ['aileSayfa'])
  const ustAile: SeriKonumOgesi | null = ustAileSatiri === null || ustAdi === '' ? null : ustHref === undefined ? { ad: ustAdi } : { ad: ustAdi, href: ustHref }

  const turKonumu = kategoriler[kategoriler.length - 1]
  const tur: SeriTuru | null = turOzeti({ tur: turKonumu, kategoriId: hedef?.id, seriler, benId: aile.id, dil })

  // Ölçü tablosu (URN-346): yalnız yayındaki modellerin sütunu. Bu serinin modelleri yayındadır; serinin dışında kalan sütun SKU'ları (başka seride duran
  // kardeş modeller) için tek toplu okuma, yalnız böyle bir SKU varken.
  const olcuHam = olcuCizimiOku(aile.olcu_cizimi, dil)
  const seriSkulari = new Set(sirali.map((m) => m.sku))
  const disSkular = olcuHam === null ? [] : olcuHam.modeller.map((m) => m.kod).filter((kod) => !seriSkulari.has(kod))
  const baskaAdli = disSkular.length > 0 && y.yayindakiModelAdlari !== undefined ? await y.yayindakiModelAdlari(disSkular) : []
  const baskaSeridekiler = baskaAdli.length > 0 ? baskaAdli.map((m) => m.sku) : disSkular.length > 0 && y.yayindakiSkular !== undefined ? await y.yayindakiSkular(disSkular) : []
  const olcu = olcuyuYayindakilereSuz(olcuHam, new Set([...seriSkulari, ...baskaSeridekiler]))
  // Başka seride duran kardeş modelin sütun başlığı ADDIR (prototip); adı olmayan kodla kalır.
  const olcuAdlari: Record<string, string> = {}
  for (const m of baskaAdli) {
    const mAd = dilAdi(m.ad_tr, m.ad_en, dil)
    if (mAd !== null) olcuAdlari[m.sku] = mAd // URN-377 A1: ham ad (prototip adı olduğu gibi basar)
  }

  // Katalog modu verisi: üst ailenin içeriği; üst ailesi olmayan tek seride `seri_kaydi.katalogModu` (aynı biçim, aynı çözümleyici). Üst aile kazanır.
  const katalogModu = ustIcerik?.katalogModu ?? seriKaydiKatalogModu(aile.seri_kaydi)
  const katalogAdi = katalogModu == null ? null : katalogDosyasiAdi(katalogModu, ustAileSatiri?.kod ?? null)

  const sonuc: SeriSayfasi = {
    ad,
    adres,
    tanim: tanimAyikla(dilAdi(aile.aciklama_tr, aile.aciklama_en, dil)),
    kategoriler,
    ustAile,
    modelSayisi: sirali.length,
    modeller: sirali,
    sutunlar,
    suzgecler: seriSuzgecleri(sirali, etiket),
    ozet: seriOzeti(cifter.map((c) => ({ olcu: c.olcu })), dil),
    ozetSayi: seriOzetiSayi(cifter.map((c) => ({ olcu: c.olcu }))),
    aralik: seriOlcuAraligi(cifter.map((c) => ({ olcu: c.olcu }))),
    ses,
    sesTablosuVar: seriSesGruplari(ses).length > 0,
    egri:
      egriModeli === undefined
        ? null
        : { sku: egriModeli.sku, ad: egriModeli.ad, ...(egriOlcusu?.cap === null || egriOlcusu?.cap === undefined ? {} : { cap: egriOlcusu.cap }), kademeler: egriModeli.egri },
    ailedekiler: ustAile === null ? [] : otekiSeriler(ustSeriler, aile.id, sayilar, dil),
    tur,
    olcu,
    olcuAdlari,
    kayit: buSerininKaydi(seriKaydiOku(aile.seri_kaydi, dil), aile.kod),
    // Tek seri satırı (tam kolon) liste tipini beklenen yere kısa ad yedeğiyle verilir: `kisa_ad_kayit` = `seri_kaydi.kisaAd` (ALT-460).
    kasalar: await kasaBolumleri({ aile: { ...aile, kisa_ad_kayit: seriKaydindanKisaAd(aile.seri_kaydi) }, seriler, markalar, dil, y }),
    katalogSayfasiVar: katalogAdi !== null,
  }
  const katalogAraligi = aile.kod == null ? undefined : katalogModu?.sayfa[aile.kod]
  if (katalogAraligi !== undefined) {
    // Eğri eşlemede yoksa görüntüleyici serinin bloğunda (tablo sayfasından bir sonraki serinin başına kadar; prototip Aile.dc.html:128) arar.
    const sonraki = Object.values(katalogModu?.sayfa ?? {}).map((a) => a[0]).filter((n) => n > katalogAraligi[0]).sort((a, b) => a - b)[0]
    sonuc.katalogSayfalari = { tablo: katalogAraligi[0], egri: katalogAraligi[1] ?? null, sonraki: sonraki ?? null }
  }
  const katalogBasligi = aileMetni(katalogModu?.baslik, dil)?.trim() ?? ''
  if (katalogBasligi !== '') sonuc.katalogBasligi = katalogBasligi
  if (katalogAdi !== null) sonuc.katalogDosyasi = katalogAdi
  if (aile.kod != null && aile.kod.trim() !== '') sonuc.kod = aile.kod.trim()
  // SR-21: alt başlık önce serinin kendi kaydından (`seri_kaydi.altBaslik`), yoksa üst ailenin iddiası (URN-347); ikisi de boşsa satır çizilmez.
  const iddia = seriKaydiOku(aile.seri_kaydi, dil)?.altBaslik?.trim() ?? aileMetni(ustIcerik?.iddia, dil)?.trim() ?? ''
  if (iddia !== '') sonuc.iddia = iddia
  if (ustIcerik !== null && ustIcerik !== undefined) sonuc.ustIcerikVar = true
  if (markaAdi !== '') sonuc.marka = logo === undefined ? { ad: markaAdi } : { ad: markaAdi, logo }
  // Kapak fotoğrafı (SR-31): serinin kapağı yoksa ilk modelin fotoğrafı (modelin kendi fotoğrafı serinin yedeğinden önce).
  const kapakYedegi = sirali.find((m) => m.gorseller[0] !== undefined && m.seriGorseli !== true)?.gorseller[0] ?? sirali.find((m) => m.gorseller[0] !== undefined)?.gorseller[0]
  if (kapak !== null) sonuc.kapakFoto = kapak
  else if (kapakYedegi !== undefined) sonuc.kapakFoto = kapakYedegi
  const kisaAd = aileKisaAdi({ kod: aile.kod, kisa_ad_tr: aile.kisa_ad_tr, kisa_ad_en: aile.kisa_ad_en, kisa_ad_kayit: seriKaydindanKisaAd(aile.seri_kaydi) }, dil)
  if (kisaAd !== null && kisaAd !== ad) sonuc.kisaAd = kisaAd
  return sonuc
}
