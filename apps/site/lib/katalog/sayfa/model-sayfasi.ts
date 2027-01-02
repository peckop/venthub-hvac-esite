import type { Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { adBicim } from '@/lib/katalog/ad-bicim'
import { rotaAdresi } from '@/lib/rota'
import type { KategoriDugumu } from '@/lib/services/katalog'
import { ozellikleriCoz, type OzellikSozlugu } from '@/lib/services/katalog/ozellik'
import type {
  KatalogAileAgir,
  KatalogKategoriSss,
  KatalogMarka,
  KatalogMarkaSerisi,
  KatalogModel,
  KatalogModelGorsel,
  KatalogModelKademe,
  KatalogModelOzet,
  KatalogUstAile,
  KatalogVitrinAyari,
} from '@/lib/services/katalog/tipler'
import { modelListeAdlari } from './marka-on-eki'
import { modelCizimleri, olcuCizimiOku, type OlcuCizimi } from './olcu-cizimi'
import { aileKisaAdi, dilAdi, modelBaglantilari, urunlerAdresi } from './icerik'
import { kasaBolumAdresi } from './kasa-iliskisi'
import { kartDegerleri, type SutunKodu } from './kart-ozellikleri'
import { degerleriCevir } from './deger-cevirisi'
import { ekBirimYaz } from './ek-birim'
import { ikinciPaketDegerleri } from './ikinci-paket'
import { SES_ALANI_MESAFESI_M, SES_ANAHTARLARI, teknikSesMesafesi } from './ses-alani'
import { baslikMesafesi, mesafeKumesi, mesafeOku, mesafeyeGoreAyir, type MesafeKumesi } from './ses-mesafe'
import { sayfaAtfiniAyikla } from './sayfa-atfi'
import { kullanimYeriMetni, ozetMetniniCapaGore, seriKaydiOku } from './seri-kaydi'
import { gerilimAraligi } from './gerilim-araligi'
import { modelFotograflari, modelKartFotosu } from './model-fotosu'
import { galerileriOku } from './galeri-oku'
import { eslesmeyenAnahtarlar, teknikGruplariProtokol, teknikTuru } from './teknik-gruplari'
import { bulucuDegerleri } from './tur-bulucu'
import { turOzeti, type TurOzeti } from './tur-ozeti'

/**
 * Model (ürün) sayfasının içeriği (TSR-150, şartname MD-1..57'nin URUN payı; prototip `templates/urun/Urun.dc.html`). SAF + DI: okumalar
 * `ModelYukleyicileri` ile gelir (gerçek bağlama `model-sayfasi-yukleyiciler.ts`), kural burada. Yeni DB okuması YOKTUR: hepsi ürün sayfasının
 * mevcut önbellekli yükleyicileridir. Okuma hatası fırlatılır (sayfa önbelleğe girmez).
 *
 * Veri olmayan yerde uydurma yoktur: kademe tablosu, ses değerleri, eğri ve SSS yalnız kayıt varsa çıkar; yoksa alan boş döner ve bölüm
 * (ve sekmesi) çizilmez (MD-5, MD-15, MD-30, MD-35, MD-40, MD-52 "koşullu"). Bilinen veri boşlukları: canlıda VRT-17160'ın tek kademe satırında
 * yalnız P-Q eğrisi var (debi, güç, ses ve Lp/Lw tabloları boş): kademe tablosu ve kapaktaki ses aralığı o modelde çıkmaz; bunlar
 * `katalog_model_kademe` doldurulunca kendiliğinden çıkar (KATALOG kararı). Ses bölümü (MD-40..44, URN-260) kademe satırlarındaki `ses_lp` ve
 * `ses_lw` nesnelerinden kurulur (kademe başına `{emis, ufleme, govde}`, isteğe bağlı `oda`; sayı olmayan ya da sonsuz değer yok sayılır):
 * Lp tablosu yoksa bölüm (ve sekmesi) yoktur, Lw yoksa Lw alt başlığı ve tablosu yoktur, kayıtta olmayan satır çizilmez.
 */

export interface ModelYukleyicileri {
  model(parca: string, dil: Dil): Promise<KatalogModel | null>
  seriler(): Promise<readonly KatalogMarkaSerisi[]>
  /**
   * Modelin KENDİ serisinin ağır alanları (`olcu_cizimi`, `seri_kaydi`; ALT-460): `seriler()` liste okumasıdır ve bunları taşımaz. Seri kimliğiyle TEK satır okuması;
   * seri yayında değilse ya da alanlar boşsa `null` (ölçü çizimi ve seri kaydı bölümleri çizilmez, model yine çizilir).
   */
  seriAgir(aileId: string): Promise<KatalogAileAgir | null>
  markalar(): Promise<readonly KatalogMarka[]>
  kategoriAgaci(): Promise<readonly KategoriDugumu[]>
  gorseller(modelId: string): Promise<readonly KatalogModelGorsel[]>
  kademeler(modelId: string): Promise<readonly KatalogModelKademe[]>
  ozellikSozlugu(): Promise<OzellikSozlugu>
  aileModelleri(aileId: string): Promise<readonly KatalogModelOzet[]>
  sss(kategoriId: string): Promise<readonly KatalogKategoriSss[]>
  vitrinAyari(): Promise<KatalogVitrinAyari | null>
  /** Üst aile satırı (kimlikle; kırıntıdaki "Lineo serisi" katı, MD-4). Verilmezse ya da okunamazsa kat çizilmez. */
  ustAile?(id: string): Promise<KatalogUstAile | null>
  /**
   * URN-449: komşu model satırlarının fotoğrafı (tek ortak kural, `model-fotosu.ts`; tür sayfasıyla AYNI okumalar). Hepsi verilirse satırın görseli modelin
   * kendi fotoğrafı, dosya adı SKU olan seri fotoğrafı (etiketsiz) ya da serinin kapağıdır (etiketli); verilmezse satır yalnız seri kapağını taşır (etiketsiz, önceki davranış).
   */
  fotografliModeller?(): Promise<readonly string[]>
  seriGorselYollari?(): Promise<readonly { model_id: string; yol: string }[]>
  modelGalerileri?(modelIdleri: readonly string[]): Promise<ReadonlyMap<string, readonly KatalogModelGorsel[]>>
}

/** Sözlükten gelen ve veriye girmesi gereken kısa sözcükler (saf modül sözlük içe almaz). */
export interface ModelEtiketleri {
  evet: string
  hayir: string
  /** "{n}. hız". */
  hiz: (n: number) => string
  /** Üst aile kat adı ("Lineo serisi"; sözlükte `ds.seri-kutu-ad`). Verilmezse üst aile katı çizilmez. */
  ustAileAdi?: (ad: string) => string
  /** 3 m ses basıncı satırının adı (`ds.ses-basinci-lp`, model sayfasındaki ses bölümüyle aynı sözlük anahtarı); verilmezse satır sözlüğün etiketiyle kalır. */
  sesAdi?: string
  /**
   * Mesafeli ses değeri (URN-341): "22,2–32,2 dB(A)" + 2 → "22,2–32,2 dB(A) (2 m)" (sözlük `ses.hucre-mesafe`). Mesafe kademe satırından gelir;
   * aynı yüzeyde birden çok mesafe varsa her hücre kendi mesafesini yazar. Verilmezse mesafe hücreye yazılmaz (başlıkta da iddia edilmez).
   */
  sesMesafeli?: (deger: string, m: number) => string
  /** Karşılaştır tablosu değer biçimi (KS-14, prototip `fv`): faz 1 → `mono`, 3 → `tri` ("Monofaze"/"Trifaze"); çap `Ø100 mm`. Verilmezse ham değer yazılır. */
  fazAdlari?: { mono: string; tri: string }
  capOnEki?: string
  /** Karşılaştır tablosunun prototip satır ve grup adları (KS-14, `t.genel`, `js.Marka`, `t.seri`, `ds.urun-turu`, `ds.olculer`, `karsilastir.diger-ozellikler`, `karsilastir.olcu-harf`); verilmezse Genel, Diğer ve ölçü satırları çizilmez. */
  karsilastirAdlari?: { genel: string; marka: string; urun: string; tur: string; olcuHarf: string; diger: string; sensorler?: string }
}

export interface KonumOgesi {
  ad: string
  href?: string
}

export type KapakDegerKodu = 'debi' | 'basinc' | 'guc' | 'ses'

export interface KapakDegeri {
  kod: KapakDegerKodu
  v: string
  birim: string
  /** Yalnız İngilizce `debi` ve `basinc`: ABD birimi, parantezli ("(453 CFM)"); prototip `ekBirim`. Türkçede yok. */
  ek?: string
  /**
   * Yalnız `debi` ve `basinc` (URN-442): değer kaydın EN YÜKSEK değeridir (`max_*` anahtarı); kapak etiketi "Debi · en yüksek" / "Statik basınç · en yüksek" olur.
   * Nominal kayıtta alan yoktur, etiket bugünkü gibi "Debi" / "Statik basınç" kalır. Karışık kayıtta (en yüksek debi, nominal basınç) her değer kendi türünü söyler.
   */
  enYuksek?: true
  /**
   * Yalnız `ses`: değer katalog Lp (kademe kayıtlarından) ise `true`; kapak etiketi "Ses · Lp" (+ mesafe bilinirse " 2 m") olur (prototip Karar 7'den BİLİNÇLİ sapma:
   * prototip her modele "3 m" yazar, vitrin kademe satırındaki mesafeyi okur, URN-341). Tek `noise_level_db_a` değeri Lp değildir, etiket yalnız "Ses" kalır.
   */
  lp?: true
  /** Yalnız `ses` + `lp`: tüm kademelerin ORTAK ve bilinen ölçüm mesafesi (m). Yoksa (bilinmiyor ya da karışık) etiket mesafe iddia etmez; karışıkta `v` her parçanın mesafesini kendisi yazar. */
  mesafe?: number
}

/**
 * Komşu model tablosunun dört satırı (MD-46): biçimli değer, kayıt yoksa `null` (satırın hücresi boş kalır). `sesMesafe`: `ses` hücresinin ölçüm mesafesi (m);
 * `null` = bilinmiyor. Komşular `noise_lpa_3m_db` alanından (3 m) okunur, bu modelin hücresi kademe satırından (kendi mesafesiyle): satır başlığı tek mesafe
 * iddia etmez, mesafe hücrede yazılır (`komsuTablosuKur`).
 */
export interface KomsuTablosu {
  debi: string | null
  basinc: string | null
  guc: string | null
  ses: string | null
  sesMesafe: number | null
}

export interface ModelKomsusu {
  sku: string
  ad: string
  href?: string
  cap?: number
  /** Debi (m³/h, sayı): seri modellerinin prototip sırası (debiye göre artan, `Urun.dc.html` `ayni`); kayıtta yoksa yok. */
  debiSayi?: number
  /** Motor tipi ("AC" · "EC"): çap + motor seçicisinin ikinci ekseni (MD-16, MD-25); kayıtta yoksa yok. */
  motor?: string
  /** Kapak seçicisinin yanındaki değer ("260 m³/h" için sayı ve biçim bileşende). */
  debi?: string
  /** Komşu model tablosu (MD-46): Debi, Statik basınç, Güç, Ses (Lp). */
  tablo: KomsuTablosu
  degerler: { v: string | null; birim?: string }[]
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  gorsel?: string
  /** `gorsel` serinin fotoğrafıdır (modelin kendi fotoğrafı yok): satır "Seri görseli" etiketini çizer (prototip `KT.modeller` `seriGorseli`, URN-449). */
  seriGorseli?: boolean
}

export interface TeknikSatir {
  ad: string
  v: string
}

export interface TeknikGrup {
  kod: string
  ad: string
  satirlar: TeknikSatir[]
}

export interface KademeSatiri {
  ad: string
  debi: string | null
  basinc: string | null
  guc: string | null
  akim: string | null
  devir: string | null
}

export interface EgriKademesi {
  ad: string
  pq: Array<[number, number]>
  /** Güç eğrisi `[[debi, W], ...]` (URN-344; `katalog_model_kademe.egri_pw`): ayrı grafik değil, seçilen çalışma noktasındaki "Emilen güç" ve SFP satırları için okunur (prototip bundle.js:10130-10158). Yoksa o iki satır çizilmez. Yalnız model sayfasında okunur (seri sayfasının toplu okuması ağır eğri okumaz). */
  pw?: Array<[number, number]>
}

export type SesKodu = 'emis' | 'ufleme' | 'govde' | 'oda'

export interface SesSatiri {
  kod: SesKodu
  /** Kademe sırasıyla, biçimli dB(A); o kademede kaydı olmayan hücre `null`. */
  degerler: Array<string | null>
  /** `degerler` ile paralel: hücrenin ölçüm mesafesi (m, kademe satırından); bilinmiyorsa (ve Lw'de hep) `null`. */
  mesafeler: Array<number | null>
}

export interface SesTablosu {
  /** Kademe adları (tabloda değeri olan kademeler, kademe sırasıyla). */
  kolonlar: string[]
  satirlar: SesSatiri[]
  /**
   * Tablodaki değerlerin mesafe durumu: `tek` → başlıkta tek mesafe yazılabilir; `karisik` (2 m ve 3 m, ya da mesafesi bilinen ve bilinmeyen kademe) →
   * başlıkta iddia yok, her hücre kendi mesafesini yazar; `yok` → mesafe yazılmaz.
   */
  mesafe: MesafeKumesi
}

export interface ModelSesi {
  /** Ses basıncı Lp tablosu; bu yoksa `ses` hiç kurulmaz (bölüm yok). */
  lp: SesTablosu
  /** Ses gücü Lw tablosu; yoksa `null` (alt başlık ve tablo çizilmez). */
  lw: SesTablosu | null
  /**
   * Emiş Lp, kademe başına ham sayı (SoundTable ölçeği, MD-41); emiş kaydı yoksa boş. Kademelerin mesafesi karışıksa (2 m ve 3 m) BOŞTUR: ölçek ve
   * "en sessizi" cümlesi farklı mesafeleri kıyaslardı; değerler yine Lp tablosunda hücre mesafesiyle görünür.
   */
  emisHizlari: Array<{ ad: string; db: number }>
  /** `emisHizlari` kademelerinin ortak ve bilinen mesafesi (m); yoksa `null` (not mesafe iddia etmez). */
  emisMesafe: number | null
}

export interface ModelSorusu {
  soru: string
  cevap: string
}

/**
 * Aksesuarı modele göre süzer (prototip Urun.dc.html:83): satırın açıklamasında modelin kodu (SKU'nun harf öneksiz hâli, örn. 17160) geçer ya da
 * "tüm modeller / all models" der. Kod aralığı ("17170–17176") uçlarıyla birlikte içindeki modeli de eşler (prototip yalnız uçları yakalıyordu).
 * Açıklamadan sayfa atfı ayıklanır; açıklaması boş satır modele ait sayılmaz.
 */
export function modelAksesuarlari(ogeler: readonly { b: string; t: string }[], sku: string): ModelAksesuari[] {
  const kod = sku.replace(/^[A-Za-z]+-/, '')
  const sayi = /^\d+$/.test(kod) ? Number(kod) : null
  const eslesir = (t: string): boolean => {
    if (kod !== '' && t.includes(kod)) return true
    if (/tüm modeller|all models/i.test(t)) return true
    if (sayi === null) return false
    for (const m of t.matchAll(/(\d{4,6})\s*[–—-]\s*(\d{4,6})/g)) {
      const a = Number(m[1])
      const b = Number(m[2])
      if (a <= sayi && sayi <= b) return true
    }
    return false
  }
  return ogeler.filter((o) => eslesir(o.t)).map((o): ModelAksesuari => {
    const aciklama = sayfaAtfiniAyikla(o.t)
    return aciklama === '' ? { ad: o.b } : { ad: o.b, aciklama }
  })
}

/** Seri kaydındaki aksesuar satırı (MD-50): `seri_kaydi.aksesuar.ogeler` (b = ad, t = açıklama). */
export interface ModelAksesuari {
  ad: string
  aciklama?: string
  kod?: string
}

export interface ModelSayfaVerisi {
  sku: string
  ad: string
  /** Seri kısa adı (ya da adı); yoksa alt satırda yalnız kod. */
  seriAdi?: string
  /** Serinin TAM adı ("Lineo Quiet Sessiz Kanal Fanları"): çekmece başlığı ve satır alt metni (prototip `seriAd = SE.ad`); `seriAdi` kısa ad. */
  seriTamAdi?: string
  /** Serinin ÜST AİLE adı ("CA MD", "Lineo"); komşu çipinde model adından atılacak sözcüklere katılır (URN-414). Üst ailesi yoksa ya da okunamadıysa yok. */
  seriUstAdi?: string
  /** Serinin kodu (ana sayfa "Son baktıklarınız" kaydı, URN-265): `seri → kök kategori` haritasıyla son bakılan grubu bulur. */
  seriSlug?: string
  kod: string
  marka?: { ad: string; logo?: string; href?: string }
  konum: KonumOgesi[]
  /** Serinin bağlı olduğu tür ve öteki seriler (MD-54; seri sayfasındaki `veri.tur` ile aynı okuyucu); türde başka seri yoksa ya da seri bilinmiyorsa `null`. */
  tur?: TurOzeti | null
  /** Seri sayfası adresi (kırıntı ve "Sırada ne var" için). */
  seriHref?: string
  gorseller: string[]
  /** Galeri yok, seri kapağı kullanıldı. */
  seriGorseli: boolean
  cap?: number
  kapakDegerleri: KapakDegeri[]
  /** Kapaktaki yetkili ürün adresi, iki dilde (teklif listesi dil değişince doğru adrese gider). */
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  aciklama: string | null
  /** "Ne zaman uygun değil" metni (MD-28); kayıtta yoksa `null` ve kart çizilmez. */
  sinir: string | null
  /** Bölüm şeridinde "Ürün hakkında" girişi: prototip koşulu (Urun.dc.html:86) seri özeti varken girer; bölüm gövdesi açıklama varken de çizilir (URN-446, OPS hükmü 1 Ocak). */
  hakkindaSeritte: boolean
  /** Seri aksesuarları (MD-50; seri kaydının aksesuar bölümü); kayıt yoksa boş (bölüm yine çizilir, "kayıt yok" metniyle). */
  aksesuarlar: ModelAksesuari[]
  /** Seri kaydında aksesuar listesi var ama bu modele ait satır yok ("bu model için ürün yok" metni); seride hiç liste yoksa `false`. */
  aksesuarSeriDolu?: boolean
  /** Aksesuar listesinin kaynak satırı ("Vortice LINEO kataloğu, Mayıs 2026 · s.15, 21"); kayıtta yoksa alan yoktur. */
  aksesuarKaynak?: string
  /** Seri kaydının katalog kaynak satırı (URN-426, `seri_kaydi.katalogKaynak`, bu dilin metni); Ses bölümü altında ve modeller notunda çizilir. Alan yoksa ANAHTAR yoktur, satır çizilmez. */
  katalogKaynak?: string
  teknik: TeknikGrup[]
  olculer: TeknikSatir[]
  /**
   * Serinin ölçü çizimi, bu modele daraltılmış (MD-31, MD-32): çizimler modelin çizimleri, tek model sütunu, tüm harfler. Seride çizim ya da bu modelin harf ölçüsü yoksa
   * alan YOKTUR (bugünkü A, B, C satırları kalır; uydurma çizim yok).
   */
  olcu?: OlcuCizimi
  kademeTablosu: KademeSatiri[]
  egri: EgriKademesi[]
  /** Ses bölümü (MD-40..44); kademe Lp kaydı yoksa `null`. */
  ses: ModelSesi | null
  /** Seri içindeki öteki modeller (kendisi dahil, SKU sırasıyla). */
  komsular: ModelKomsusu[]
  sutunlar: readonly SutunKodu[]
  sss: ModelSorusu[]
  garantiYil: number | null
}

/** Kapakta görünen değerlerin `teknik` anahtarları (öncelik sırasıyla; kart sütunlarıyla aynı kural, 20 Aralık ölçümü). */
const DEBI_ANAHTARLARI = ['max_delivery_m3h', 'nominal_delivery_m3h'] as const
const BASINC_ANAHTARLARI = ['max_static_pressure_pa', 'nominal_static_pressure_pa', 'max_pressure_pa'] as const
const GUC_ANAHTARLARI = ['rated_power_w', 'max_absorbed_power_w'] as const
const OLCU_ANAHTARI = /^size_([a-z]+)_mm$/

const yerelOf = (dil: Dil): string => (dil === 'en' ? 'en-GB' : 'tr-TR')

export function sayiYaz(n: number, dil: Dil): string {
  return new Intl.NumberFormat(yerelOf(dil), { maximumFractionDigits: 2 }).format(n)
}

function teknikSayi(teknik: Json, anahtarlar: readonly string[]): number | null {
  return teknikSayiAnahtarli(teknik, anahtarlar)?.n ?? null
}

/** `teknikSayi` ile aynı öncelik; değerin hangi anahtardan geldiğini de verir (kapak etiketi kaydın türünden gelir, URN-442). */
function teknikSayiAnahtarli(teknik: Json, anahtarlar: readonly string[]): { n: number; anahtar: string } | null {
  if (typeof teknik !== 'object' || teknik === null || Array.isArray(teknik)) return null
  for (const a of anahtarlar) {
    const d = teknik[a]
    if (typeof d === 'number' && Number.isFinite(d)) return { n: d, anahtar: a }
  }
  return null
}

/** Kapak debisi ve basıncında kaydın "en yüksek" türü (`max_*`); `nominal_*` bu listede değildir. */
const EN_YUKSEK_ANAHTARLARI: ReadonlySet<string> = new Set(['max_delivery_m3h', 'max_static_pressure_pa', 'max_pressure_pa'])

/** `[[q, p], ...]` dizisi ya da onun JSON dizgisi; en az iki sonlu nokta yoksa `null`. */
export function egriNoktalari(ham: Json | undefined): Array<[number, number]> | null {
  let deger: Json | undefined = ham
  if (typeof deger === 'string') {
    try {
      deger = JSON.parse(deger) as Json
    } catch {
      return null
    }
  }
  if (!Array.isArray(deger)) return null
  const noktalar: Array<[number, number]> = []
  for (const n of deger) {
    if (!Array.isArray(n)) continue
    const q = n[0]
    const p = n[1]
    if (typeof q === 'number' && typeof p === 'number' && Number.isFinite(q) && Number.isFinite(p)) noktalar.push([q, p])
  }
  return noktalar.length >= 2 ? noktalar : null
}

/**
 * Bir modelin fan eğrisi kademeleri (ürün ve seri sayfası AYNI kuralı kullanır): kademe satırlarının P-Q eğrisi, `kademe_no` sırasıyla
 * (geçersiz eğri atlanır); hiçbir kademede yoksa modelin tek eğrisi (`teknik.pq_curve`, katalog grafiği, "1. hız"). Kademe adı kayıttaki
 * iki dilin etiketi, yoksa hız etiketi. Girdi değiştirilmez.
 */
export function egriKademeleri(
  kademeler: ReadonlyArray<{ kademe_no: number; etiket_tr: string | null; etiket_en: string | null; egri_pq: Json | null; egri_pw?: Json | null }>,
  teknik: Json,
  dil: Dil,
  hizAdi: (n: number) => string,
): EgriKademesi[] {
  const egri: EgriKademesi[] = []
  for (const k of [...kademeler].sort((a, b) => a.kademe_no - b.kademe_no)) {
    const pq = egriNoktalari(k.egri_pq)
    if (pq === null) continue
    const pw = egriNoktalari(k.egri_pw)
    egri.push({ ad: dilAdi(k.etiket_tr, k.etiket_en, dil) ?? hizAdi(k.kademe_no), pq, ...(pw === null ? {} : { pw }) })
  }
  if (egri.length === 0 && typeof teknik === 'object' && teknik !== null && !Array.isArray(teknik)) {
    const pq = egriNoktalari(teknik['pq_curve'])
    if (pq !== null) egri.push({ ad: hizAdi(1), pq })
  }
  return egri
}

const sayiMi = (d: number | null): d is number => d !== null && Number.isFinite(d)

function kademeBilgisi(k: KatalogModelKademe, dil: Dil, etiketler: ModelEtiketleri): KademeSatiri | null {
  const yaz = (d: number | null): string | null => (sayiMi(d) ? sayiYaz(d, dil) : null)
  const satir: KademeSatiri = {
    ad: dilAdi(k.etiket_tr, k.etiket_en, dil) ?? etiketler.hiz(k.kademe_no),
    debi: yaz(k.debi_m3h),
    basinc: yaz(k.basinc_pa),
    guc: yaz(k.guc_w),
    akim: yaz(k.akim_a),
    devir: yaz(k.devir_dk),
  }
  return satir.debi === null && satir.basinc === null && satir.guc === null && satir.akim === null && satir.devir === null ? null : satir
}

const SES_KODLARI: readonly SesKodu[] = ['emis', 'ufleme', 'govde', 'oda']

type SesKaydi = Partial<Record<SesKodu, number>>

/** Kademenin `ses_lp` / `ses_lw` nesnesi; nesne değilse ya da hiç sonlu sayı yoksa `null`. */
function sesKaydi(ham: Json | null): SesKaydi | null {
  if (typeof ham !== 'object' || ham === null || Array.isArray(ham)) return null
  const kayit: SesKaydi = {}
  for (const kod of SES_KODLARI) {
    const d = ham[kod]
    if (typeof d === 'number' && Number.isFinite(d)) kayit[kod] = d
  }
  return Object.keys(kayit).length > 0 ? kayit : null
}

/** Ses tablosunun kademe girdisi: kademe adı, değer kaydı ve o kademenin Lp ölçüm mesafesi (m; bilinmiyorsa `null`; Lw'de hep `null`: güç düzeyi mesafesizdir). */
type SesKademeGirdisi = { ad: string; kayit: SesKaydi | null; mesafe: number | null }

function sesTablosu(kademeler: readonly SesKademeGirdisi[], dil: Dil): SesTablosu | null {
  const dolu = kademeler.filter((k) => k.kayit !== null)
  const satirlar = SES_KODLARI.flatMap((kod): SesSatiri[] => {
    const degerler = dolu.map((k) => k.kayit?.[kod])
    if (degerler.every((d) => d === undefined)) return []
    return [{ kod, degerler: degerler.map((d) => (d === undefined ? null : sayiYaz(d, dil))), mesafeler: dolu.map((k, i) => (degerler[i] === undefined ? null : k.mesafe)) }]
  })
  if (satirlar.length === 0) return null
  // Mesafe durumu yalnız DEĞERİ olan hücrelerden kurulur (boş hücrenin mesafesi bir şey söylemez).
  const hucreMesafeleri = satirlar.flatMap((s) => s.mesafeler.filter((_, i) => s.degerler[i] !== null))
  return { kolonlar: dolu.map((k) => k.ad), satirlar, mesafe: mesafeKumesi(hucreMesafeleri) }
}

/**
 * Ses bölümü: Lp tablosu yoksa `null` (bölüm ve sekme çizilmez); Lw yoksa yalnız `lw` boş (MD-40, MD-42, MD-43). Ölçüm mesafesi kademe satırındaki
 * `ses_lp_mesafe_m`'dir (URN-341); sabit "3 m" varsayımı yoktur, mesafesi boş kademe mesafe yazmaz.
 */
function sesBilgisi(kademeler: readonly KatalogModelKademe[], dil: Dil, etiketler: ModelEtiketleri): ModelSesi | null {
  const ad = (k: KatalogModelKademe): string => dilAdi(k.etiket_tr, k.etiket_en, dil) ?? etiketler.hiz(k.kademe_no)
  // Yalnız `ses_lp_dba` dolu kademe (katalog tek Lp değeri): tek satırlı tabloya girer (`oda` kodu); `ses_lp` doluysa o kazanır. Mesafe kademenin kendi mesafesidir.
  const lpKademe: SesKademeGirdisi[] = kademeler.map((k) => ({ ad: ad(k), kayit: sesKaydi(k.ses_lp) ?? (sayiMi(k.ses_lp_dba) ? { oda: k.ses_lp_dba } : null), mesafe: mesafeOku(k.ses_lp_mesafe_m) }))
  const lp = sesTablosu(lpKademe, dil)
  if (lp === null) return null
  const lw = sesTablosu(
    kademeler.map((k) => ({ ad: ad(k), kayit: sesKaydi(k.ses_lw), mesafe: null })),
    dil,
  )
  const emis = lpKademe.flatMap((k) => (k.kayit?.emis === undefined ? [] : [{ ad: k.ad, db: k.kayit.emis, mesafe: k.mesafe }]))
  const emisMesafesi = mesafeKumesi(emis.map((k) => k.mesafe))
  // Karışık mesafede ölçek ve "en sessizi" cümlesi 2 m ile 3 m'yi kıyaslardı: SoundTable beslenmez (değerler Lp tablosunda hücre mesafesiyle durur).
  const emisHizlari = emisMesafesi.tur === 'karisik' ? [] : emis.map((k) => ({ ad: k.ad, db: k.db }))
  return { lp, lw, emisHizlari, emisMesafe: baslikMesafesi(emisMesafesi) }
}

/**
 * Özellik tablosuna HİÇ girmeyen alanlar (URN-264, OPS 22 Aralık yayın ölçümü): eğri (`pq_curve`) Performans bölümünde çizilir, kaynak ve
 * atıf alanları (`*_kaynak`, `*_kaynak_ref`) iç kayıttır, müşteriye görünmez. Dizi/nesne değerli alan ve JSON metni gibi duran metin de
 * girmez (ham `[[0, 298.5], ...]` satırı).
 */
const TABLO_DISI_ANAHTAR = /^pq_curve|_kaynak(_ref)?$/
const JSON_GIBI_METIN = /^\s*[[{]/

export function tabloyaGirer(anahtar: string, deger: Json): boolean {
  if (TABLO_DISI_ANAHTAR.test(anahtar)) return false
  if (deger === null || typeof deger === 'object') return false
  if (typeof deger === 'string' && JSON_GIBI_METIN.test(deger)) return false
  return true
}

/** Sözlükte birimi boş sayısal alanın birimi, anahtar sonekinden (`max_absorbed_power_w` → W). Bilinmeyen sonek birimsiz kalır. */
const SONEK_BIRIMI: readonly (readonly [string, string])[] = [
  ['_db_a', 'dB(A)'],
  ['_m3h', 'm³/h'],
  ['_kw', 'kW'],
  ['_mm', 'mm'],
  ['_kg', 'kg'],
  ['_pa', 'Pa'],
  ['_hz', 'Hz'],
  ['_w', 'W'],
  ['_v', 'V'],
  ['_a', 'A'],
]

export function sonektenBirim(anahtar: string): string {
  return SONEK_BIRIMI.find(([sonek]) => anahtar.endsWith(sonek))?.[1] ?? ''
}


/**
 * Teknik tablosunun ses satırı bağlamı (URN-341). `deger`: kapakta görünen ses değeri ("22,8–35,3" ya da kademesiz modelde tek değer); verilirse
 * Teknik'in ses satırı kapakla AYNI değeri yazar, verilmezse satır kayıttaki ham değerle (`noise_lpa_3m_db`, mesafesi 3 m) kalır. `mesafe`: `deger`in
 * ortak ve bilinen ölçüm mesafesi (m); bilinmiyorsa `null` ve hücreye mesafe yazılmaz. `hamMesafeli`: `deger` yokken ham `noise_lpa_3m_db` hücresine
 * "(3 m)" yaz: sayfada kademeden gelen BAŞKA mesafeli (2 m ya da karışık) bir Lp var, iki sayı mesafesiz yan yana durup birbirinin yerine geçmesin.
 */
export interface TeknikSesi {
  deger: string | null
  mesafe: number | null
  hamMesafeli: boolean
}

type CozulenOzellik = ReturnType<typeof ozellikleriCoz>[number]['ozellikler'][number]

const NOKTALI_ONDALIK = /^-?\d+\.\d+$/

/**
 * Metin olarak tutulan sayısal alan (UnoPIM'de dizgi: "88.9") Türkçede ondalık virgülle yazılır ("88,9"; KTL-400, URN-446). Yalnız birimli alanda
 * (`birimli`) ve tek başına ondalık sayı olan dizgide çalışır: kod, belge numarası ("1.2.3"), ölçü aralığı ("3.5-4.2") ve birimsiz metin olduğu gibi kalır.
 * İngilizcede nokta kalır. Basamaklar ve sıfırlar yazıldığı gibi korunur ("88.90" → "88,90").
 */
export function metinSayisiniYerelle(metin: string, yerel: string, birimli: boolean): string {
  if (!birimli || !yerel.startsWith('tr') || !NOKTALI_ONDALIK.test(metin)) return metin
  return metin.replace('.', ',')
}

/** Tek özelliğin tablo satırı (ad + biçimli değer + birim); değeri yoksa `null`. Teknik gruplarının ve prototip gruplamasının ORTAK biçimlemesi. */
function teknikSatiri(o: CozulenOzellik, yerel: string, etiketler: ModelEtiketleri, ses: TeknikSesi | null): TeknikSatir | null {
  if (!tabloyaGirer(o.anahtar, o.deger)) return null
  let v: string | null = null
  if (o.degerEtiketi !== null) v = o.degerEtiketi
  else if (typeof o.deger === 'number') v = new Intl.NumberFormat(yerel, { maximumFractionDigits: 2 }).format(o.deger)
  else if (typeof o.deger === 'boolean') v = o.deger ? etiketler.evet : etiketler.hayir
  else if (typeof o.deger === 'string') v = metinSayisiniYerelle(o.deger.trim(), yerel, (o.birim?.trim() ?? '') !== '' || sonektenBirim(o.anahtar) !== '')
  const sesAlani = typeof o.deger === 'number' && SES_ANAHTARLARI.some((k) => k === o.anahtar)
  let sesMesafesi: number | null = null
  if (ses !== null && sesAlani) {
    if (ses.deger !== null) {
      v = ses.deger
      sesMesafesi = ses.mesafe
    } else if (ses.hamMesafeli && o.anahtar === SES_ANAHTARLARI[0]) sesMesafesi = SES_ALANI_MESAFESI_M
  }
  if (etiketler.fazAdlari !== undefined && o.anahtar === 'phase') {
    const faz = Number(o.deger)
    if (faz === 1) return { ad: o.etiket, v: etiketler.fazAdlari.mono }
    if (faz === 3) return { ad: o.etiket, v: etiketler.fazAdlari.tri }
  }
  // Teknik özellikler tablosu (Tasarım 24 Aralık, prototip değeri): faz "1~" / "3~" yazılır, ham "1" / "3" değil.
  if (etiketler.fazAdlari === undefined && o.anahtar === 'phase' && (Number(o.deger) === 1 || Number(o.deger) === 3)) return { ad: o.etiket, v: `${Number(o.deger)}~` }
  if (etiketler.capOnEki !== undefined && o.anahtar === 'diameter_mm' && typeof o.deger === 'number' && v !== null) v = `${etiketler.capOnEki}${v}`
  if (v === null || v === '') return null
  const birim = (o.birim?.trim() ?? '') !== '' ? (o.birim ?? '').trim() : typeof o.deger === 'number' ? sonektenBirim(o.anahtar) : ''
  const ad = etiketler.sesAdi !== undefined && o.anahtar === SES_ANAHTARLARI[0] ? etiketler.sesAdi : o.etiket
  const yazi = birim === '' || typeof o.deger === 'boolean' || o.degerEtiketi !== null ? v : `${v} ${birim}`
  return { ad, v: sesMesafesi !== null && etiketler.sesMesafeli !== undefined ? etiketler.sesMesafeli(yazi, sesMesafesi) : yazi }
}

export function teknikGruplari(model: KatalogModel, sozluk: OzellikSozlugu, dil: Dil, etiketler: ModelEtiketleri, ses: TeknikSesi | null = null): TeknikGrup[] {
  const yerel = yerelOf(dil)
  const gruplar: TeknikGrup[] = []
  for (const g of ozellikleriCoz(model.teknik, sozluk, dil)) {
    const satirlar: TeknikSatir[] = []
    for (const o of g.ozellikler) {
      const satir = teknikSatiri(o, yerel, etiketler, ses)
      if (satir !== null) satirlar.push(satir)
    }
    if (satirlar.length > 0) gruplar.push({ kod: g.kod, ad: g.etiket, satirlar })
  }
  return gruplar
}

/** Modelin teknik alanları anahtar → biçimli değer; prototip gruplaması (`teknik-gruplari.ts`) bu değerleri kendi gruplarına dizer. */
export function teknikDegerleri(model: KatalogModel, sozluk: OzellikSozlugu, dil: Dil, etiketler: ModelEtiketleri, ses: TeknikSesi | null = null): Map<string, string> {
  const yerel = yerelOf(dil)
  const harita = new Map<string, string>()
  for (const g of ozellikleriCoz(model.teknik, sozluk, dil)) {
    for (const o of g.ozellikler) {
      // Yok anlamına gelen mantıksal değer (false: bypass, sensör, ErP...) tabloda "Hayır" satırı olmaz; yalnız var olan özellik satır yazar (true: "Evet").
      if (o.deger === false) continue
      const satir = teknikSatiri(o, yerel, etiketler, ses)
      if (satir !== null) harita.set(o.anahtar, satir.v)
    }
  }
  // Besleme: `voltage_v` yoksa min/max gerilim aralığı onun yerine geçer ("220–240 V"); Besleme satırı üç yüzeyde de buradan beslenir (gerilim-araligi.ts).
  if ((harita.get('voltage_v') ?? '') === '') {
    const aralik = gerilimAraligi(model.teknik, dil)
    if (aralik !== null) harita.set('voltage_v', aralik)
  }
  // İkinci paket (URN-338): sözlükte anahtarı olmayan modelde de satır çıksın; frekans "50/60 Hz" birleşimi sözlüğün "50 Hz"ini ezer.
  for (const [anahtar, deger] of ikinciPaketDegerleri(model.teknik, dil, harita)) harita.set(anahtar, deger)
  // Canlıda İngilizce kalan değerler (atış tipi, ATEX bölge/işaret metni) dile göre çevrilir (deger-cevirisi.ts).
  degerleriCevir(harita, dil)
  return harita
}

/** Teknik tablo: kategori türü prototip sözlüğünde varsa prototip gruplaması (Performans, Elektrik, Boyut ve ağırlık, Çalışma koşulu), yoksa veritabanı sözlüğü gruplaması. */
export function teknikTablosu(model: KatalogModel, sozluk: OzellikSozlugu, dil: Dil, etiketler: ModelEtiketleri, ses: TeknikSesi | null, kategoriKodlari: readonly string[], tumAlanlar = false): TeknikGrup[] {
  const tur = teknikTuru(kategoriKodlari)
  if (tur === null) return teknikGruplari(model, sozluk, dil, etiketler, ses)
  return teknikGruplariProtokol(teknikDegerleri(model, sozluk, dil, etiketler, ses), tur, dil, tumAlanlar)
}

/** Serinin ölçü çizimini bu modele daraltır; çizim, harf ya da modelin kaydı yoksa `null`. */
function modelOlcusu(ham: unknown, sku: string, dil: Dil): OlcuCizimi | null {
  const o = olcuCizimiOku(ham, dil)
  if (o === null) return null
  // Değerleri çizimin üstünde yazılı seri (`olcuYeri: 'cizim'`): tablo yok, yalnız modelin çizimi; çizim yoksa bugünkü satırlar kalır.
  if (o.olcuYeri === 'cizim') {
    const yalnizCizim = modelCizimleri(o, sku)
    return yalnizCizim.length === 0 ? null : { ...o, harf: [], modeller: [], cizimler: yalnizCizim }
  }
  if (o.harf.length === 0) return null
  const kayit = o.modeller.find((m) => m.kod === sku)
  const cizimler = modelCizimleri(o, sku)
  if (kayit === undefined || cizimler.length === 0 || !o.harf.some((h) => kayit.degerler[h] != null)) return null
  return { ...o, modeller: [kayit], cizimler }
}

/** Ölçü anahtarı (`size_a_mm`, `size_d_mm`) ölçü harfidir; ölçü çizimi ve harf konumu verisi katalogda yoktur (çizim bu veriyle çıkmaz). */
function olculer(teknik: Json, dil: Dil): TeknikSatir[] {
  if (typeof teknik !== 'object' || teknik === null || Array.isArray(teknik)) return []
  const satirlar: TeknikSatir[] = []
  for (const [anahtar, d] of Object.entries(teknik)) {
    const e = OLCU_ANAHTARI.exec(anahtar)
    if (e === null || typeof d !== 'number' || !Number.isFinite(d)) continue
    satirlar.push({ ad: (e[1] ?? '').toUpperCase(), v: sayiYaz(d, dil) })
  }
  return satirlar.sort((a, b) => a.ad.localeCompare(b.ad, 'en'))
}

/** Ölçü bölümüne giren adlı ölçüler (URN-339): ad özellik sözlüğündeki iki dilli etiket, değer birimiyle ("320 mm"); sıra burada yazılı sıradır. */
const ADLI_OLCU_ANAHTARLARI = ['height_mm', 'width_mm', 'length_mm', 'connection_height_mm', 'connection_width_mm'] as const

/** Ünite ve bağlantı ölçüleri (`height_mm`, `width_mm`, `length_mm`, `connection_*_mm`): harf ölçülerinin ("A", "B") ardından Ölçüler bölümünde; sözlükte adı yoksa ya da değer sayı değilse satır yok. */
export function adliOlculer(teknik: Json, sozluk: OzellikSozlugu, dil: Dil): TeknikSatir[] {
  const cozulen = ozellikleriCoz(teknik, sozluk, dil).flatMap((g) => g.ozellikler)
  return ADLI_OLCU_ANAHTARLARI.flatMap((anahtar): TeknikSatir[] => {
    const o = cozulen.find((x) => x.anahtar === anahtar)
    if (o === undefined || typeof o.deger !== 'number' || !Number.isFinite(o.deger) || o.etiket.trim() === '') return []
    return [{ ad: o.etiket, v: `${sayiYaz(o.deger, dil)} mm` }]
  })
}

/** Ölçülerin tek satırı ("A 210 · B 150 · C 90 mm"; karşılaştır tablosu, prototip "Ölçüler" birleşik satırı); ölçü yoksa `null`. */
export function olcuOzeti(teknik: Json, dil: Dil): string | null {
  const satirlar = olculer(teknik, dil)
  return satirlar.length === 0 ? null : `${satirlar.map((s) => `${s.ad} ${s.v}`).join(' · ')} mm`
}

/**
 * Karşılaştır "Ölçüler" satırı (URN-330): önce modelin teknik `size_<harf>_mm` alanları (`olcuOzeti`); yoksa serinin ölçü çizimi tablosundaki
 * (`katalog_aile.olcu_cizimi`, model sayfasındaki ölçü bölümüyle AYNI kaynak) bu modelin kaydı, aynı "A 159 · B 160 mm" biçiminde.
 * Her ikisi de boşsa `null` (satır düşer; uydurma yok).
 */
export function modelOlcuOzeti(teknik: Json, olcuCizimi: unknown, sku: string, dil: Dil): string | null {
  const teknikten = olcuOzeti(teknik, dil)
  if (teknikten !== null) return teknikten
  const o = olcuCizimiOku(olcuCizimi, dil)
  const kayit = o?.modeller.find((m) => m.kod === sku)
  if (o === null || kayit === undefined) return null
  const parcalar = o.harf.flatMap((h) => {
    const d = kayit.degerler[h]
    return d === null || d === undefined ? [] : [`${h} ${typeof d === 'number' ? sayiYaz(d, dil) : d}`]
  })
  return parcalar.length === 0 ? null : `${parcalar.join(' · ')} ${o.birim}`
}

/**
 * "Diğer özellikler" (karşılaştır, KS-14; prototip `diger` grubu): türün teknik sözlüğünde yeri olmayan ama özellik sözlüğünde adı olan alanlar
 * (elektriksel koruma sınıfı, ErP uyumu, Ölçü A/B/C...). Sensör alanları (`*_sensor`) ve gerilim aralığı anahtarları (`max/min_voltage_v`) prototipte
 * ayrı ele alınır, burada yoktur. Tür sözlükte yoksa (veritabanı gruplaması) tüm alanlar zaten tabloda olduğundan boş döner.
 */
export function digerOzellikSatirlari(model: KatalogModel, sozluk: OzellikSozlugu, dil: Dil, etiketler: ModelEtiketleri, kategoriKodlari: readonly string[], tumAlanlar = false): TeknikSatir[] {
  const tur = teknikTuru(kategoriKodlari)
  if (tur === null) return []
  const yerel = yerelOf(dil)
  const tum = ozellikleriCoz(model.teknik, sozluk, dil).flatMap((g) => g.ozellikler)
  const artik = new Set(eslesmeyenAnahtarlar(tum.map((o) => o.anahtar), tur, tumAlanlar))
  return tum.flatMap((o) => {
    if (!artik.has(o.anahtar) || /_sensor$/.test(o.anahtar) || o.anahtar === 'max_voltage_v' || o.anahtar === 'min_voltage_v') return []
    const satir = teknikSatiri(o, yerel, etiketler, null)
    return satir === null ? [] : [satir]
  })
}

/**
 * "Sensörler" satırı (karşılaştır, KS-14; prototip `Karsilastir.dc.html:86`, "Diğer özellikler" grubunda): modelin `*_sensor` alanlarından değeri olanların adları,
 * adlardaki " sensörü" / " sensor" soneki atılıp virgülle birleşir ("CO₂, VOC, Sıcaklık"). Değeri `false` olan sensör YOK sayılır (prototip anahtar varlığına bakar,
 * sitede `false` "yok" demektir; uydurma satır çizilmez). Sensörü olmayan modelde `null`.
 */
export function sensorOzeti(model: KatalogModel, sozluk: OzellikSozlugu, dil: Dil): string | null {
  const adlar = ozellikleriCoz(model.teknik, sozluk, dil)
    .flatMap((g) => g.ozellikler)
    .filter((o) => /_sensor$/.test(o.anahtar) && o.deger !== false)
    .map((o) => o.etiket.replace(/ sensörü| sensor/i, '').trim())
    .filter((a) => a !== '')
  return adlar.length === 0 ? null : adlar.join(', ')
}

export function kategoriZinciri(agac: readonly KategoriDugumu[], kategoriId: string | null): KategoriDugumu[] {
  if (kategoriId === null) return []
  const yol = (liste: readonly KategoriDugumu[], onceki: KategoriDugumu[]): KategoriDugumu[] | null => {
    for (const d of liste) {
      const bu = [...onceki, d]
      if (d.id === kategoriId) return bu
      const alt = yol(d.cocuklar, bu)
      if (alt !== null) return alt
    }
    return null
  }
  return yol(agac, []) ?? []
}

const bos = (s: string | null | undefined): string => s?.trim() ?? ''

/**
 * Garanti süresinin kaynağı doğrulandı mı (MD-22, OPS 22 Aralık): doğrulanana kadar kapakta süre YAZILMAZ, "—" görünür. `vitrin ayarı`
 * `garanti_yil` değeri resmî kaynakla (üretici garanti koşulu) eşleştirilince bu sabit açılır; testi (`garantiYil`) iki kolu da ölçer.
 */
export const GARANTI_KAYNAGI_DOGRULANDI = false

function komsuOlustur(
  model: KatalogModelOzet,
  dil: Dil,
  sutunlar: readonly SutunKodu[],
  gorsel: { yol: string; seriGorseli: boolean } | undefined,
  markaAdi: string | undefined,
  aileKodu: string,
): ModelKomsusu | null {
  const [b] = modelBaglantilari([model], dil)
  if (b === undefined) return null
  const degerler = sutunlar.map((k) => {
    const d = kartDegerleri(model.teknik, [k], dil)[0]
    return d === undefined ? { v: null } : d.birim === undefined ? { v: d.v } : { v: d.v, birim: d.birim }
  })
  const cap = teknikSayi(model.teknik, ['diameter_mm'])
  const debi = teknikSayi(model.teknik, DEBI_ANAHTARLARI)
  const tabloDegeri = (k: SutunKodu): string | null => kartDegerleri(model.teknik, [k], dil)[0]?.v ?? null
  const satir: ModelKomsusu = {
    sku: model.sku,
    ad: adBicim(b.ad, dil),
    // Komşunun ses hücresi `noise_lpa_3m_db`dir (mesafe 3 m). Yedek alandan (`noise_level_db_a`) gelen, mesafesi bilinmeyen değer bu tabloya GİRMEZ
    // (OPS 24 Aralık, prototip `Urun.dc.html:138`: Ses satırı yalnız katalog Lp ses tablosu olan modelde çizilir; URN-341 bu tabloda geri alındı,
    // Teknik özellikler tablosu aynı değeri yine gösterir).
    tablo: { debi: tabloDegeri('debi'), basinc: tabloDegeri('basinc'), guc: tabloDegeri('guc'), ses: teknikSesMesafesi(model.teknik) === null ? null : tabloDegeri('ses'), sesMesafe: teknikSesMesafesi(model.teknik) },
    degerler,
    adlar: modelListeAdlari(model, markaAdi, aileKodu),
    adresler: { tr: modelBaglantilari([model], 'tr')[0]?.href ?? null, en: modelBaglantilari([model], 'en')[0]?.href ?? null },
  }
  if (b.href !== undefined) satir.href = b.href
  if (cap !== null) satir.cap = cap
  const motor = bulucuDegerleri(model.teknik).motor
  if (motor !== undefined) satir.motor = motor
  if (debi !== null) satir.debi = sayiYaz(debi, dil)
  if (debi !== null) satir.debiSayi = debi
  if (gorsel !== undefined) {
    satir.gorsel = gorsel.yol
    if (gorsel.seriGorseli) satir.seriGorseli = true
  }
  return satir
}

/**
 * Adres parçasından (`<slug>-p-<sku>`) sayfa verisi; model yoksa ya da bu dilde adı boşsa `null` (çağıran "model bulunamadı" mesajını çizer,
 * sessiz boş sayfa vermez). Seri satırı okunamıyorsa (seri kalkmış) model yine çizilir: seri kıyası ve kırıntı katı olmadan.
 */
export async function modelSayfaVerisi(parca: string, dil: Dil, y: ModelYukleyicileri, etiketler: ModelEtiketleri): Promise<ModelSayfaVerisi | null> {
  const model = await y.model(parca, dil)
  if (model === null) return null
  const adHam = dilAdi(model.ad_tr, model.ad_en, dil)
  if (adHam === null) return null
  const ad = adBicim(adHam, dil)

  const [seriler, seriAgirAlanlari, markalar, agac, gorseller, kademeler, sozluk, ayar] = await Promise.all([
    y.seriler(),
    y.seriAgir(model.aile_id),
    y.markalar(),
    y.kategoriAgaci(),
    y.gorseller(model.id),
    y.kademeler(model.id),
    y.ozellikSozlugu(),
    y.vitrinAyari(),
  ])
  const seri = seriler.find((s) => s.id === model.aile_id) ?? null
  const marka = seri === null ? undefined : markalar.find((m) => m.id === seri.marka_id)
  const seriAdiHam = seri === null ? null : (aileKisaAdi(seri, dil) ?? dilAdi(seri.ad_tr, seri.ad_en, dil))
  // Kasa serisinin kendi sayfası yoktur (kart:false): kırıntı ve "seriye dön" üst serinin kasalar bölümüne gider, 308'e uğramaz.
  const seriHref = seri === null ? undefined : (kasaBolumAdresi(dil, seri.kod, seriler) ?? urunlerAdresi(dil, dil === 'tr' ? seri.slug_tr : seri.slug_en, ['aile']))

  // Konum: Anasayfa › Ürünler › kategori zinciri › [seri: yalnız birden çok modelli seride] › model (son öğe bağlantısız).
  const kardesler = seri === null ? [] : await y.aileModelleri(seri.id)
  const seriKapagi = seri === null ? '' : bos(seri.kapak_gorsel_yol)
  const komsular: ModelKomsusu[] = []
  const hamSutunlar: readonly SutunKodu[] = ['debi', 'basinc', 'ses']
  // URN-449: komşu satırın fotoğrafı tek ortak kuraldan (tür sayfasıyla aynı okumalar; yalnız kendi `model` fotoğrafı olan kardeşin galerisi okunur).
  const fotoOkumasi =
    y.fotografliModeller !== undefined && y.seriGorselYollari !== undefined && y.modelGalerileri !== undefined
      ? { fotolu: new Set(await y.fotografliModeller()), seriGorselleri: await y.seriGorselYollari() }
      : null
  const komsuGaleriler =
    fotoOkumasi === null || y.modelGalerileri === undefined
      ? new Map<string, readonly KatalogModelGorsel[]>()
      : await galerileriOku({ modelGorselleri: async () => [], modelGalerileri: y.modelGalerileri }, kardesler.filter((k) => fotoOkumasi.fotolu.has(k.id)))
  const kardesIdleri = new Set(kardesler.map((k) => k.id))
  const komsuSeriYollari = new Map<string, string[]>()
  for (const g of fotoOkumasi?.seriGorselleri ?? []) if (kardesIdleri.has(g.model_id)) komsuSeriYollari.set(g.model_id, [...(komsuSeriYollari.get(g.model_id) ?? []), g.yol])
  for (const k of kardesler) {
    const komsuFoto =
      fotoOkumasi === null
        ? seriKapagi === ''
          ? undefined
          : { yol: seriKapagi, seriGorseli: false }
        : (() => {
            const f = modelKartFotosu(k.sku, komsuGaleriler.get(k.id) ?? [], komsuSeriYollari.get(k.id) ?? [], seriKapagi === '' ? null : seriKapagi, true)
            const ilk = f.gorseller[0]
            return ilk === undefined ? undefined : { yol: ilk, seriGorseli: f.seriGorseli }
          })()
    const komsu = komsuOlustur(k, dil, hamSutunlar, komsuFoto, marka?.ad.trim(), seri?.kod ?? '')
    if (komsu !== null) komsular.push(komsu)
  }
  const zincir = kategoriZinciri(agac, seri?.kategori_id ?? null)
  const konum: KonumOgesi[] = []
  const turKonumu: KonumOgesi[] = []
  for (const d of zincir) {
    const kAd = dilAdi(d.ad_tr, d.ad_en, dil)
    if (kAd === null) continue
    const href = urunlerAdresi(dil, dil === 'tr' ? d.slug_tr : d.slug_en, ['kategori'])
    const oge = href === undefined ? { ad: kAd } : { ad: kAd, href }
    konum.push(oge)
    turKonumu.push(oge)
  }
  // Üst aile katı (MD-4; prototip: kategori › Lineo serisi › Lineo Quiet › model): seri bir üst aileye bağlıysa ve satırı okunduysa.
  const ustId = seri?.ust_aile_id ?? null
  const ustSatiri = ustId === null || y.ustAile === undefined || etiketler.ustAileAdi === undefined ? null : await y.ustAile(ustId)
  if (ustSatiri !== null && etiketler.ustAileAdi !== undefined && ustSatiri.ad.trim() !== '') {
    const ustHref = urunlerAdresi(dil, dil === 'tr' ? ustSatiri.slug_tr : ustSatiri.slug_en, ['aileSayfa'])
    const ustAd = etiketler.ustAileAdi(ustSatiri.ad.trim())
    konum.push(ustHref === undefined ? { ad: ustAd } : { ad: ustAd, href: ustHref })
  }
  if (seriAdiHam !== null && komsular.length > 1) konum.push(seriHref === undefined ? { ad: seriAdiHam } : { ad: seriAdiHam, href: seriHref })
  konum.push({ ad })

  // Galeri (URN-448, OPS hükmü A): ortak kural `model-fotosu.ts`. Model fotoğrafları önce; yoksa dosya adı SKU olan `seri` fotoğrafı modelin kendisidir
  // (etiketsiz); hiçbiri yoksa serinin başka fotoğrafı ya da kapağı "Seri görseli" etiketiyle.
  const { gorseller: gorselListe, seriGorseli } = modelFotograflari(
    model.sku,
    gorseller,
    gorseller.filter((g) => g.foto_turu === 'seri').map((g) => g.yol),
    seriKapagi === '' ? null : seriKapagi,
  )

  // Kapak değerleri: değeri olmayan kart çizilmez. Ses (MD-15, OPS 22 Aralık): kademe kayıtları (katalog Lp) varsa en düşük–en yüksek aralık;
  // kademesiz modelde kapakta kart YOK (URN-399, aşağıda). Teknik'in ses satırı AYNI değeri yazar, aynı sayfada iki farklı Lp görünmez.
  const kapakDegerleri: KapakDegeri[] = []
  const debiKaydi = teknikSayiAnahtarli(model.teknik, DEBI_ANAHTARLARI)
  const basincKaydi = teknikSayiAnahtarli(model.teknik, BASINC_ANAHTARLARI)
  const debi = debiKaydi?.n ?? null
  const basinc = basincKaydi?.n ?? null
  const guc = teknikSayi(model.teknik, GUC_ANAHTARLARI)
  const debiEk = ekBirimYaz('debi', debi, dil)
  const basincEk = ekBirimYaz('basinc', basinc, dil)
  const enYuksekDebi = debiKaydi !== null && EN_YUKSEK_ANAHTARLARI.has(debiKaydi.anahtar)
  const enYuksekBasinc = basincKaydi !== null && EN_YUKSEK_ANAHTARLARI.has(basincKaydi.anahtar)
  if (debi !== null) kapakDegerleri.push({ kod: 'debi', v: sayiYaz(debi, dil), birim: 'm³/h', ...(debiEk === null ? {} : { ek: debiEk }), ...(enYuksekDebi ? { enYuksek: true as const } : {}) })
  if (basinc !== null) kapakDegerleri.push({ kod: 'basinc', v: sayiYaz(basinc, dil), birim: 'Pa', ...(basincEk === null ? {} : { ek: basincEk }), ...(enYuksekBasinc ? { enYuksek: true as const } : {}) })
  if (guc !== null) kapakDegerleri.push({ kod: 'guc', v: sayiYaz(guc, dil), birim: 'W' })
  // Lp'nin ölçüm mesafesi kademe satırından gelir (URN-341; sabit "3 m" yazılmaz). Aynı model içinde mesafe karışıksa (2 m ve 3 m, ya da bilinen ve bilinmeyen)
  // min–max tek aralık OLMAZ: farklı mesafeler kıyaslanmaz, her mesafe kendi aralığını ve mesafesini yazar.
  const lpKayitlari = kademeler.flatMap((k) => (sayiMi(k.ses_lp_dba) ? [{ no: k.kademe_no, db: k.ses_lp_dba, m: mesafeOku(k.ses_lp_mesafe_m) }] : []))
  const sesKumesi = mesafeKumesi(lpKayitlari.map((k) => k.m))
  const tekSes = lpKayitlari.length > 0 ? null : teknikSayi(model.teknik, SES_ANAHTARLARI)
  const aralikYaz = (dbler: readonly number[]): string => {
    const en = Math.min(...dbler)
    const ust = Math.max(...dbler)
    return en === ust ? sayiYaz(en, dil) : `${sayiYaz(en, dil)}–${sayiYaz(ust, dil)}`
  }
  const mesafeliYaz = (v: string, m: number | null): string => (m === null || etiketler.sesMesafeli === undefined ? v : etiketler.sesMesafeli(v, m))
  let sesDegeri: string | null = null
  let enYuksekSes: { db: number; m: number | null } | null = null
  let teknikSesi: TeknikSesi | null = null
  if (lpKayitlari.length > 0) {
    if (sesKumesi.tur === 'karisik') {
      sesDegeri = mesafeyeGoreAyir(lpKayitlari, (k) => k.m).map((g) => mesafeliYaz(aralikYaz(g.kayitlar.map((k) => k.db)), g.m)).join(' · ')
      // Komşu tablosunun hücresi: tek bir kademenin değeri (en yüksek hız), kendi mesafesiyle; mesafeler arası "en yüksek" aranmaz.
      const sonKademe = lpKayitlari.reduce((a, b) => (b.no > a.no ? b : a))
      enYuksekSes = { db: sonKademe.db, m: sonKademe.m }
      teknikSesi = { deger: null, mesafe: null, hamMesafeli: true }
    } else {
      sesDegeri = aralikYaz(lpKayitlari.map((k) => k.db))
      const en = lpKayitlari.reduce((a, b) => (b.db > a.db ? b : a))
      enYuksekSes = { db: en.db, m: en.m }
      const m = baslikMesafesi(sesKumesi)
      // Kademe Lp'si 3 m dışındaki bir mesafedeyse (2 m) Teknik'in ses satırı yine KADEME sesidir (en yüksek kademe, kendi mesafesiyle): ham `noise_lpa_3m_db`
      // (3 m) yalnız kademe yokken okunur (OPS 23 Aralık: VRT-11523 prototip 32,2; ham 25,2 (3 m) aynı sayfada kapakla çelişiyordu).
      teknikSesi = m !== null && m !== SES_ALANI_MESAFESI_M ? { deger: sayiYaz(en.db, dil), mesafe: m, hamMesafeli: false } : { deger: sesDegeri, mesafe: m, hamMesafeli: false }
    }
  } else if (tekSes !== null) {
    sesDegeri = sayiYaz(tekSes, dil)
    enYuksekSes = { db: tekSes, m: teknikSesMesafesi(model.teknik) }
    teknikSesi = { deger: sesDegeri, mesafe: null, hamMesafeli: false }
  }
  // URN-399 (OPS 25 Aralık; prototip Urun.dc.html:97-101,106,141): kapakta ses kartı YALNIZ kademe Lp'si (katalog) varken çizilir. Kademesiz modelde tek
  // `noise_lpa_3m_db`/`noise_level_db_a` değeri kapakta kart olmaz (yedek düz "Ses" kartı kalktı); değer Teknik'in ses satırında ve komşu tablosunda kalır (OPS-624/802).
  if (sesDegeri !== null && lpKayitlari.length > 0) {
    const kapakMesafesi = lpKayitlari.length > 0 ? baslikMesafesi(sesKumesi) : null
    kapakDegerleri.push({ kod: 'ses', v: sesDegeri, birim: 'dB(A)', ...(lpKayitlari.length > 0 ? { lp: true as const } : {}), ...(kapakMesafesi === null ? {} : { mesafe: kapakMesafesi }) })
  }
  // Komşu tablosunda bu modelin sütunu kapakla aynı Lp'yi gösterir: en yüksek kademe (MD-46 "Değerler en yüksek kademede"), kendi mesafesiyle.
  const kendisi = komsular.find((k) => k.sku === model.sku)
  if (kendisi !== undefined && enYuksekSes !== null && (lpKayitlari.length > 0 || enYuksekSes.m !== null)) {
    kendisi.tablo.ses = sayiYaz(enYuksekSes.db, dil)
    kendisi.tablo.sesMesafe = enYuksekSes.m
  } else if (kendisi !== undefined) {
    // Kademe Lp'si yok ve değer mesafesiz yedek alandan: komşu tablosunda hücre boş (yukarıdaki not).
    kendisi.tablo.ses = null
  }

  const siraliKademe = [...kademeler].sort((a, b) => a.kademe_no - b.kademe_no)
  const kademeTablosu = siraliKademe.flatMap((k) => {
    const s = kademeBilgisi(k, dil, etiketler)
    return s === null ? [] : [s]
  })
  const ses = sesBilgisi(siraliKademe, dil, etiketler)
  // Eğri: kademe satırlarının P-Q eğrisi; kademede yoksa modelin tek eğrisi (`teknik.pq_curve`, katalog grafiği).
  const egri = egriKademeleri(siraliKademe, model.teknik, dil, etiketler.hiz)

  // Ürün hakkında ve SSS (prototip `Urun.dc.html`): seri kaydı (`katalog_aile.seri_kaydi`) önce; yoksa modelin kısa açıklaması ve kategori SSS'i.
  const seriKaydi = seri === null ? null : seriKaydiOku(seriAgirAlanlari?.seri_kaydi, dil)
  const modelinOlcusu = seri === null ? null : modelOlcusu(seriAgirAlanlari?.olcu_cizimi, model.sku, dil)
  const hamAciklama = dilAdi(model.kisa_aciklama_tr, model.kisa_aciklama_en, dil)
  const modelCapi = teknikSayi(model.teknik, ['diameter_mm'])
  const ozet = seriKaydi?.ozetMetin ?? null
  const aciklama =
    (ozet === null ? null : ozetMetniniCapaGore(sayfaAtfiniAyikla(ozet.metin), modelCapi)) ?? kullanimYeriMetni(seriKaydi) ?? (hamAciklama === null ? null : sayfaAtfiniAyikla(hamAciklama))
  const kategoriId = seri?.kategori_id ?? null
  const kayitSss = (seriKaydi?.sss ?? []).map((q): ModelSorusu => ({ soru: q.soru, cevap: sayfaAtfiniAyikla(q.cevap) }))
  const sorular = kayitSss.length > 0 || kategoriId === null ? [] : await y.sss(kategoriId)
  const sss = kayitSss.length > 0 ? kayitSss : sorular.flatMap((q): ModelSorusu[] => {
    const soru = dilAdi(q.soru_tr, q.soru_en, dil)
    const cevap = dilAdi(q.cevap_tr, q.cevap_en, dil)
    return soru === null || cevap === null ? [] : [{ soru, cevap }]
  })

  const adresler = {
    tr: modelBaglantilari([model], 'tr')[0]?.href ?? null,
    en: modelBaglantilari([model], 'en')[0]?.href ?? null,
  }
  const veri: ModelSayfaVerisi = {
    sku: model.sku,
    ad,
    kod: model.sku,
    konum,
    tur: seri === null ? null : turOzeti({ tur: turKonumu[turKonumu.length - 1], kategoriId: seri.kategori_id, seriler, benId: seri.id, dil }),
    gorseller: gorselListe,
    seriGorseli,
    kapakDegerleri,
    adlar: modelListeAdlari(model, marka?.ad.trim(), seri?.kod ?? ''),
    adresler,
    aciklama,
    hakkindaSeritte: ozet !== null,
    sinir: ozet?.sinir === undefined ? null : ozetMetniniCapaGore(sayfaAtfiniAyikla(ozet.sinir), modelCapi),
    aksesuarlar: modelAksesuarlari(seriKaydi?.aksesuar?.ogeler ?? [], model.sku),
    ...((seriKaydi?.aksesuar?.ogeler.length ?? 0) > 0 ? { aksesuarSeriDolu: true } : {}),
    ...(seriKaydi?.aksesuar?.kaynak === undefined ? {} : { aksesuarKaynak: seriKaydi.aksesuar.kaynak }),
    ...(seriKaydi?.katalogKaynak == null ? {} : { katalogKaynak: seriKaydi.katalogKaynak }),
    teknik: teknikTablosu(model, sozluk, dil, etiketler, teknikSesi, zincir.map((d) => d.kod)),
    olculer: [...olculer(model.teknik, dil), ...adliOlculer(model.teknik, sozluk, dil)],
    ...(modelinOlcusu === null ? {} : { olcu: modelinOlcusu }),
    kademeTablosu,
    egri,
    ses,
    komsular,
    sutunlar: hamSutunlar,
    sss,
    garantiYil: GARANTI_KAYNAGI_DOGRULANDI && ayar !== null && typeof ayar.garanti_yil === 'number' && ayar.garanti_yil > 0 ? ayar.garanti_yil : null,
  }
  if (seriAdiHam !== null) veri.seriAdi = seriAdiHam
  const seriTam = seri === null ? null : dilAdi(seri.ad_tr, seri.ad_en, dil)
  if (seriTam !== null) veri.seriTamAdi = seriTam
  if (ustSatiri !== null && ustSatiri.ad.trim() !== '') veri.seriUstAdi = ustSatiri.ad.trim()
  if (seri !== null && seri.kod.trim() !== '') veri.seriSlug = seri.kod
  if (seriHref !== undefined) veri.seriHref = seriHref
  const cap = teknikSayi(model.teknik, ['diameter_mm'])
  if (cap !== null) veri.cap = cap
  if (marka !== undefined && bos(marka.ad) !== '') {
    const m: NonNullable<ModelSayfaVerisi['marka']> = { ad: marka.ad.trim() }
    const logo = bos(marka.logo_yol)
    if (logo.startsWith('https://')) m.logo = logo
    const mh = rotaAdresi('marka', marka.slug, dil)
    if (mh !== null) m.href = mh
    veri.marka = m
  }
  return veri
}
