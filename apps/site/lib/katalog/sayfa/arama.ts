import { aramaNorm } from '@/components/ds/listing/arama'
import { sozluk, type SozlukAnahtari } from '@/i18n'
import { serileriSirala, turModelleriniSirala } from './model-sirasi'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogKategoriSss, KatalogMarka, KatalogModelGorsel, KatalogModelOzet, KatalogUstAile } from '@/lib/services/katalog/tipler'
import { galerileriOku } from './galeri-oku'
import { modelKartFotosu } from './model-fotosu'
import { modelListeAdlari } from './marka-on-eki'
import esAnlamDosyasi from './arama-es-anlam.json'
import kokDalDosyasi from './arama-kok-dal.json'
import tetikDosyasi from './arama-sayfa-tetikleri.json'
import { teknikMetni } from './grup'
import { markasizAd, modelSatirAdi } from './grup-istemci'
import { seriSatiri } from '@/lib/katalog/tur-sozcukleri'
import { kartDegerleri, kategoriSutunlari, type SutunKodu } from './kart-ozellikleri'
import { aileKisaAdi, dilAdi, modelBaglantilari, seriKartlari, urunlerAdresi, type SeriKarti } from './icerik'

/**
 * Arama sonuç sayfasının verisi (URN-203 D1). Veritabanına sorgu atılmaz: önbellekli katalog okumalarından (kategori ağacı, yayındaki
 * seriler, serilerin modelleri) gelen satırlar TS'te süzülür; `ilike` YOKTUR. Eşleme `components/ds/listing/arama.tsx` ile aynıdır
 * (`aramaNorm`: Türkçe harf farkı yok sayılır; yazım hatası eşlemede TOLERE EDİLMEZ, AR-9: öneri olarak çıkar). Kiracı sunucuda sabittir: yükleyiciler
 * vitrin kiracısına bağlıdır (`VITRIN_KIRACI_ID`), bu işlev kiracı almaz ve istekten bir kiracı okunamaz.
 *
 * Davranış prototipten (`templates/arama/Arama.dc.html`, `_kart/katalog.js` `ara()`): gruplar Doğrudan git → Seriler → Modeller → Sayfalar;
 * sonuç yokken önce "bunu mu demek istediniz" (≥4 harfli sözcük, ≥7 harfte mesafe ≤2, katalog sözcüğüne), sonra sözcük bırakarak gevşetme
 * (sayı içeren sözcük önce; yalnız sayı kalacaksa gevşetme yok). Sıra: tam (0) → baştan (1) → her sorgu sözcüğü bir ad sözcüğünün başı (2) →
 * içinde geçer (3); eşitte kısa ad, sonra alfabe. Doğrudan git yokken adı eşleşen en çok 3 kategorinin bütün modelleri listeye girer (AR-18).
 *
 * Hata yutulmaz: bir okuma düşerse arama düşer (yarım sonuç dönmez). Ad kuralı (kural 7): o dilin adı boş olan seri, model ve kategori
 * sonuca girmez; başka dilden ödünç alınmaz.
 */

/** Sorgu sınırları: kırpılmış 2-64 karakter. Altı `kisa` durumudur. */
export const ARAMA_EN_AZ = 2
export const ARAMA_EN_FAZLA = 64
/** Sözcük bırakarak gevşetme tavanları (her deneme tam katalog taraması; oran sınırı istek sayar, maliyet saymaz). */
export const GEVSETME_SOZCUK_TAVANI = 8
export const GEVSETME_DENEME_TAVANI = 4
/** Model grubunun sayfa boyu (prototip: 24/sayfa). */
export const ARAMA_SAYFA_BOYUTU = 24

/** Aramanın okuduğu yükleyiciler; DI ile bağlanır (gerçek bağlama `arama-yukleyiciler.ts`), testte sahtelenir. */
export interface AramaYukleyicileri {
  kategoriAgaci(): Promise<readonly KategoriDugumu[]>
  yayindakiSeriler(): Promise<readonly KatalogAile[]>
  aileModelleri(aileId: string): Promise<readonly KatalogModelOzet[]>
  /** Marka süzgeci çipleri için (URN-203 AR-13); mevcut önbellekli marka listesi, yeni sorgu değil. Verilmezse marka çipi çıkmaz (öneri ucu bu okumayı yapmaz). */
  markalar?(): Promise<readonly KatalogMarka[]>
  /** Öneri paneli SSS grubu (AR-P2): bütün yayındaki soru-cevaplar, TEK önbellekli okuma (tür başına sorgu yok). Verilmezse SSS grubu çıkmaz. */
  sss?(): Promise<readonly KatalogKategoriSss[]>
  /**
   * Üst aile satırı (kimlikle; AR-2): sorgu üst aile adıyla eşleşince "Doğrudan git" aile sayfasıdır (prototip: "lineo" → Lineo sayfası). Mevcut önbellekli
   * okuma (`ustAileKimlikleYukle`), yeni sorgu değil. Verilmezse üst aile doğrudanı çıkmaz, davranış değişmez.
   */
  ustAile?(ustAileId: string): Promise<KatalogUstAile | null>
  /**
   * URN-449: model fotoğrafı (tek ortak kural, tür sayfasıyla AYNI okumalar). Hepsi verilirse satırın fotoğrafı modelin kendi fotoğrafı, dosya adı SKU olan
   * seri fotoğrafı (etiketsiz) ya da serinin kapağıdır (etiketli); verilmezse satır yalnız seri kapağını taşır (etiketli, önceki davranış).
   */
  fotografliModeller?(): Promise<readonly string[]>
  seriGorselYollari?(): Promise<readonly { model_id: string; yol: string }[]>
  modelGorselleri?(modelId: string): Promise<readonly KatalogModelGorsel[]>
  modelGalerileri?(modelIdleri: readonly string[]): Promise<ReadonlyMap<string, readonly KatalogModelGorsel[]>>
}

/** Süzgeç çipi (AR-12, AR-13): `deger` adres parametresidir (tür = kategori kodu, marka = marka slug'ı), `sayi` çapraz sayımdır. */
export interface AramaCipi {
  deger: string
  ad: string
  sayi: number
  secili: boolean
}

export interface AramaSuzgeci {
  turler: AramaCipi[]
  markalar: AramaCipi[]
}

export interface AramaDogrudan {
  ad: string
  href?: string
  foto?: string
  seriSayisi: number
  modelSayisi: number
}

/** Seri kartı + serinin (bu dilde adı dolu) model sayısı ("n model"). */
export interface AramaSerisi extends SeriKarti {
  modelSayisi: number
  /** Serinin ürün türünün adı (öneri satırı alt yazısı "Kanal Tipi Fanlar · 42 model", prototip satS); türü bulunamazsa yok. */
  turAd?: string
}

export interface AramaModeli {
  sku: string
  ad: string
  href?: string
  /** Modelin serisinin adı (satırın alt yazısı). */
  seriAd: string
  /** Motor tipi (`teknik.motor_type`, "EC"); değeri yoksa alan yoktur (alt yazıda boşluk bırakılmaz, AR-21). */
  motor?: string
  /** Değer sütunları (AR-22): kategorinin sütunlarından debi + ses (ikisi yoksa ilk ikisi); değeri olmayanın `v`si `null` (satır "—" yazar). */
  degerler: { v: string | null; birim?: string; ek?: string }[]
  /** Modelin fotoğrafı (URN-449, tek ortak kural: `model-fotosu.ts`): kendi fotoğrafı, dosya adı SKU olan seri fotoğrafı ya da serinin kapağı. */
  foto?: string
  /** `foto` serinin fotoğrafıdır: satır "Seri görseli" rozetini çizer (AR-20). Verilmemişse `foto` etiketli sayılır (fotoğraf okumaları bağlı değilse). */
  seriGorseli?: boolean
  /** Teklif listesine ekleme (AR-24): iki dilin adı ve adresi; dil değişince liste doğru adrese gider. */
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  /** Modelin serisinin kodu (`aile.kod`; belge dizininin katalog anahtarı). Destek sayfası `?model=` için seriyi buradan çözer (ALT-488). */
  seriKodu: string
}

export interface AramaSayfasi {
  anahtar: SozlukAnahtari
  href: string
}

/** `bos`: sorgu yok (yalnız "Ne arıyorsunuz?", AR-29). Tek harfli sorgu ayrı durum DEĞİLDİR, sonuçsuz ekranıdır (AR-30). */
export type AramaDurumu = 'bos' | 'sonuc' | 'sonucsuz'

export interface AramaSonucu {
  durum: AramaDurumu
  /** Temizlenmiş sorgu (kırpılmış, boşlukları tekleştirilmiş, en çok 64 karakter). */
  q: string
  dogrudan: AramaDogrudan | null
  seriler: AramaSerisi[]
  /** Yalnız geçerli sayfanın modelleri. */
  modeller: AramaModeli[]
  modelToplam: number
  sayfa: number
  sayfaSayisi: number
  sayfalar: AramaSayfasi[]
  /** "n sonuç": ekranda görünen doğrudan git kartı + seri kartı + model satırı + sayfa bağlantısı sayısı (doğrudan git kartı dahil, AR-7); süzgeçle değişir. */
  toplam: number
  /** Süzgeç çipleri (süzgeçsiz sonuçtan, çapraz sayımla) ve geçerli seçim. */
  suzgec: AramaSuzgeci
  tur: string | null
  marka: string | null
  /** Sonuç ancak sözcük bırakılınca bulunduysa: özgün sorgu ve kullanılan sorgu. */
  gevsek: { q: string; q2: string } | null
  /** Sonuç yok ama yazım düzeltmesiyle bulunacaksa: önerilen ad ve düzeltilmiş sorgu. */
  bunuMu: { ad: string; q: string } | null
}

/** Ham sorgu parametresini temizler: ilk değer, denetim karakteri boşluk, boşluk tekleştirilir, kırpılır, 64 kod noktasında kesilir. */
export function aramaSorgusu(ham: string | readonly string[] | undefined): string {
  const ilk = Array.isArray(ham) ? ham[0] : ham
  if (typeof ilk !== 'string') return ''
  const temiz = ilk.replace(/\p{C}/gu, ' ').replace(/\s+/gu, ' ').trim()
  return Array.from(temiz).slice(0, ARAMA_EN_FAZLA).join('').trim()
}

/** Sayfa parametresi: yalnız pozitif tam sayı (en çok 6 hane); bozuk değer 1. */
export function aramaSayfasi(ham: string | readonly string[] | undefined): number {
  const ilk = Array.isArray(ham) ? ham[0] : ham
  if (typeof ilk !== 'string' || !/^\d{1,6}$/u.test(ilk)) return 1
  return Math.max(1, Number(ilk))
}

/** Karşılaştırma biçimi: `aramaNorm` + harf ve rakam dışı her şey tek boşluk ("VRT-17160" = "vrt 17160"). */
const sade = (s: string): string => aramaNorm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Prototip katalog.js:158 `EKLER`: çekim ekleri (uzundan kısaya); ek atıldıktan sonra sözcük en az 3 harf kalmalı. */
const EKLER = ['larinin', 'lerinin', 'larini', 'lerini', 'lari', 'leri', 'lar', 'ler', 'inin', 'unun', 'nin', 'nun', 'si', 'su', 'i', 'u'] as const
/** Prototip katalog.js:161 `DOLGU`: ad içindeki dolgu sözcükleri eşleşmede yok sayılır ("kanal fanı" = "Kanal Tipi Fanlar"). */
const DOLGU: Record<Dil, readonly string[]> = { tr: ['tipi', 've', 'ile'], en: ['type', 'and', 'with'] }

/**
 * Prototip `soz` (katalog.js:162): `sade` + dolgu sözcüklerini at + her sözcükten çekim ekini at (TR: `ekAt`; EN: çoğul "s"/"es", yalnız 4 harften uzun sözcükte).
 * Hem ad hem sorgu bu biçimde karşılaştırılır ("kanal fanları" = "kanal fanı" = "Kanal Tipi Fanlar").
 */
export function sozlestir(metin: string, dil: Dil): string {
  return sade(metin)
    .split(' ')
    .filter((w) => w !== '' && !DOLGU[dil].includes(w))
    .map((w) => {
      if (dil === 'en') return w.replace(/(s|es)$/u, (m) => (w.length > 4 ? '' : m))
      const ek = EKLER.find((e) => w.length - e.length >= 3 && w.endsWith(e))
      return ek === undefined ? w : w.slice(0, -ek.length)
    })
    .join(' ')
}

/**
 * Bir metnin sorguya puanı (düşük iyi) ya da eşleşmiyorsa `null`. `sorgu` = `sozlestir(ham sorgu)` (ad da aynı biçimde karşılaştırılır).
 * AR-9: eşleme yazım toleransı TAŞIMAZ (prototip `puan`: 0..3, ardından `null`). Yanlış yazılmış sorgu liste vermez; sonuç boşsa
 * "Bunu mu demek istediniz" önerisi çıkar (`duzelt`). Toleranslı eşleme listeyi dolduruyordu ve öneriyi hiç çıkarmıyordu
 * ("kanall fan" 8 sonuç döndü, öneri yoktu).
 */
function puanla(metin: string, sorgu: string, dil: Dil): number | null {
  const n = sozlestir(metin, dil)
  // Prototip `puan`: sorgu sadeleşince boşsa ("ve", "tipi") eşleşme yok; boş sorgu her adı baştan eşler sayılmaz.
  if (n === '' || sorgu === '') return null
  if (n === sorgu) return 0
  if (n.startsWith(sorgu)) return 1
  const sozler = n.split(' ')
  if (sorgu.split(' ').every((w) => sozler.some((x) => x.startsWith(w)))) return 2
  if (n.includes(sorgu) || n.replace(/ /gu, '').includes(sorgu.replace(/ /gu, ''))) return 3
  return null
}

function enIyiPuan(metinler: readonly string[], sorgu: string, dil: Dil): number | null {
  let en: number | null = null
  for (const m of metinler) {
    const p = puanla(m, sorgu, dil)
    if (p !== null && (en === null || p < en)) en = p
  }
  return en
}

interface Kategori {
  id: string
  /** Süzgeç adres değeri (`tur=`). */
  kod: string
  ad: string
  href?: string
  foto?: string
  /** Kendisi ve bütün altları (adı bu dilde boş olanlar dahil: seri o kategoriye bağlıysa sayılır). */
  kimlikler: ReadonlySet<string>
  /** Ürün grubu (ağacın kökü); değilse ürün türü. */
  kok: boolean
}

interface Seri {
  aile: KatalogAile
  ad: string
  kart: SeriKarti
  turAd?: string
  metinler: readonly string[]
  modelSayisi: number
}

interface Model {
  sku: string
  ad: string
  href?: string
  seriAd: string
  motor?: string
  degerler: { v: string | null; birim?: string; ek?: string }[]
  aileId: string
  kategoriId: string
  markaId: string | null
  foto?: string
  seriGorseli?: boolean
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  seriKodu: string
  metinler: readonly string[]
  /** İsabet satırının (adı ya da kodu aranan model) markalı adı ve seri sütunu: "Vortice Lineo 100" / "Vortice Lineo" (prototip katalog.js:130). */
  isabetAd: string
  isabetSeriAd: string
}

/** Üst aile doğrudanı için en az sorgu uzunluğu (tek/iki harf aile açmaz). */
const UST_AILE_EN_AZ = 3

/** İkiden çok serisi olan üst aile (aile sayfası; AR-2 doğrudan git hedefi). `kisaAd`: marka ön eksiz ad ("Lineo"). */
interface UstAile {
  ad: string
  /** Marka adı (yoksa boş): marka araması ("vortice") üst aileye doğrudan gitmez, yalnız "marka + ad başı" gider. */
  marka: string
  kisaAd: string
  /** Türkçe adres parçası (`slug_tr`, "vortice-lineo-serisi"): eş anlam hedefi "aile:vortice-lineo" bununla eşleşir. */
  slug: string
  href?: string
  /** Üyesi olan serilerin aile kimlikleri. */
  aileKimlikleri: ReadonlySet<string>
}

interface Veri {
  ustAileler: UstAile[]
  kategoriler: Kategori[]
  seriler: Seri[]
  modeller: Model[]
  markalar: readonly KatalogMarka[]
}

const gorselYolu = (yol: string | null): string | undefined => {
  const temiz = yol?.trim() ?? ''
  return temiz === '' ? undefined : temiz
}

function kategoriKimlikleri(dugum: KategoriDugumu, hedef: Set<string>): void {
  hedef.add(dugum.id)
  for (const cocuk of dugum.cocuklar) kategoriKimlikleri(cocuk, hedef)
}

function kategorileriDuzlestir(agac: readonly KategoriDugumu[], dil: Dil, cikti: Kategori[], kok = true): void {
  for (const dugum of agac) {
    const ad = dilAdi(dugum.ad_tr, dugum.ad_en, dil)
    if (ad !== null) {
      const kimlikler = new Set<string>()
      kategoriKimlikleri(dugum, kimlikler)
      const slug = dil === 'tr' ? dugum.slug_tr : dugum.slug_en
      const kategori: Kategori = { id: dugum.id, kod: dugum.kod, ad, kimlikler, kok }
      const href = urunlerAdresi(dil, slug, ['kategori'])
      if (href !== undefined) kategori.href = href
      const foto = gorselYolu(dugum.gorsel_yol)
      if (foto !== undefined) kategori.foto = foto
      cikti.push(kategori)
    }
    // Adı bu dilde boş düğümün altları kendi adlarıyla aranabilir kalır (menü ve kart kuralıyla aynı değil: orada dal gizlenir; burada yalnız kendisi).
    kategorileriDuzlestir(dugum.cocuklar, dil, cikti, false)
  }
}

/**
 * Arama model satırının iki değer sütunu (AR-22, prototip: debi ve ses): kategorinin sütunları (tür/grup listeleriyle aynı kural,
 * `kart-ozellikleri.ts`) debi ve sesi içeriyorsa ikisi; debisi olan (hava) kategoride ses sütunu yoksa da debi + ses (prototip: ses yoksa "—", güç ses
 * yuvasına düşmez, AR-22); debisiz kategoride ilk ikisi. Kategori bilinmiyorsa debi + ses.
 */
export function aramaSutunlari(sutunlar: readonly SutunKodu[] | undefined): SutunKodu[] {
  if (sutunlar === undefined || sutunlar.includes('debi')) return ['debi', 'ses']
  return sutunlar.slice(0, 2)
}

/** Üst aile listesi: yalnız modeli olan en az iki serisi bulunan, bu dilde adı dolu üst aile (aile sayfası böyle bir kümedir). */
async function ustAileleriKur(seriler: readonly Seri[], markalar: readonly KatalogMarka[], dil: Dil, y: AramaYukleyicileri): Promise<UstAile[]> {
  if (y.ustAile === undefined) return []
  const yukle = y.ustAile
  const uyeler = new Map<string, Set<string>>()
  for (const s of seriler) {
    const ustId = s.aile.ust_aile_id
    if (ustId === null) continue
    uyeler.set(ustId, (uyeler.get(ustId) ?? new Set<string>()).add(s.aile.id))
  }
  const sonuc = await Promise.all(
    [...uyeler].flatMap(([ustId, kume]) => (kume.size < 2 ? [] : [{ ustId, kume }])).map(async ({ ustId, kume }): Promise<UstAile | null> => {
      const satir = await yukle(ustId)
      const ad = satir?.ad.trim() ?? ''
      if (satir === null || ad === '') return null
      const marka = markalar.find((m) => m.id === satir.marka_id)?.ad.trim() ?? ''
      const kisaAd = markasizAd(ad, marka === '' ? undefined : marka)
      const href = urunlerAdresi(dil, dil === 'tr' ? satir.slug_tr : satir.slug_en, ['aileSayfa'])
      return { ad: marka === '' ? ad : `${marka} ${kisaAd}`, marka, kisaAd, slug: satir.slug_tr, ...(href === undefined ? {} : { href }), aileKimlikleri: kume }
    }),
  )
  return sonuc.flatMap((u) => (u === null ? [] : [u]))
}

async function veriOku(dil: Dil, y: AramaYukleyicileri): Promise<Veri> {
  const [agac, aileler, markalar] = await Promise.all([y.kategoriAgaci(), y.yayindakiSeriler(), y.markalar?.() ?? Promise.resolve<readonly KatalogMarka[]>([])])
  const modelSatirlari = await Promise.all(aileler.map((a) => y.aileModelleri(a.id)))
  // URN-449: model fotoğrafı tür sayfasıyla aynı okumadan (yalnız kendi `model` fotoğrafı olan modelin galerisi okunur; kalanı tek taramalı seri galerisinden).
  const fotoOkumasi =
    y.fotografliModeller !== undefined && y.seriGorselYollari !== undefined && (y.modelGalerileri !== undefined || y.modelGorselleri !== undefined)
      ? { fotolu: new Set(await y.fotografliModeller()), seriGorselleri: await y.seriGorselYollari() }
      : null
  const galeriler =
    fotoOkumasi === null
      ? new Map<string, readonly KatalogModelGorsel[]>()
      : await galerileriOku(
          { modelGorselleri: y.modelGorselleri ?? (async () => []), ...(y.modelGalerileri === undefined ? {} : { modelGalerileri: y.modelGalerileri }) },
          modelSatirlari.flat().filter((m) => fotoOkumasi.fotolu.has(m.id)),
        )
  const seriYollari = new Map<string, string[]>()
  for (const g of fotoOkumasi?.seriGorselleri ?? []) seriYollari.set(g.model_id, [...(seriYollari.get(g.model_id) ?? []), g.yol])
  const kategoriler: Kategori[] = []
  kategorileriDuzlestir(agac, dil, kategoriler)
  const kategoriSutun = kategoriSutunlari(agac)

  const seriler: Seri[] = []
  const modeller: Model[] = []
  aileler.forEach((aile, i) => {
    const kart = seriKartlari([aile], dil)[0]
    if (kart === undefined) return
    const seriModelleri: Model[] = []
    const markaAdi = markalar.find((k) => k.id === aile.marka_id)?.ad.trim()
    const kisaSeriAd = aileKisaAdi(aile, dil) ?? kart.ad
    // Model satırının seri sütunu yalnız seri KISA adıdır (URN-189 / TSR-308; prototip katalog.js:423 `seri: s.ad`): "· kısa tekil tür" eki (URN-403) satırdan kalktı,
    // tür zaten bloğun başlığıdır ve ek satırı kesiyordu ("CA ES · Kanal Tipi Fan…"). Marka satırda ayrı alanda yazılır (URN-374), seri adına girmez (`seriSatiri`, markaAyri).
    const seriAd = seriSatiri({ seriAdi: kisaSeriAd, urunAdi: kart.ad, markaAdi, markaAyri: true, dil }) ?? kart.ad
    for (const satir of modelSatirlari[i] ?? []) {
      const baglanti = modelBaglantilari([satir], dil)[0]
      if (baglanti === undefined) continue
      const model: Model = {
        sku: baglanti.sku,
        ad: baglanti.ad,
        seriAd,
        degerler: aramaSutunlari(kategoriSutun.get(aile.kategori_id)).map((k) => {
          const d = kartDegerleri(satir.teknik, [k], dil, true)[0]
          return d === undefined ? { v: null } : { v: d.v, ...(d.birim === undefined ? {} : { birim: d.birim }), ...(d.ek === undefined ? {} : { ek: d.ek }) }
        }),
        aileId: aile.id,
        kategoriId: aile.kategori_id,
        markaId: aile.marka_id,
        adlar: modelListeAdlari(satir, markalar.find((k) => k.id === aile.marka_id)?.ad.trim(), aile.kod),
        adresler: { tr: modelBaglantilari([satir], 'tr')[0]?.href ?? null, en: modelBaglantilari([satir], 'en')[0]?.href ?? null },
        seriKodu: aile.kod,
        metinler: [baglanti.ad, satir.sku, satir.model_kodu ?? ''],
        isabetAd: markaAdi === undefined || markaAdi === '' ? baglanti.ad : `${markaAdi} ${modelSatirAdi(baglanti.ad, markaAdi)}`,
        isabetSeriAd: markaAdi === undefined || markaAdi === '' ? kisaSeriAd : `${markaAdi} ${markasizAd(kisaSeriAd, markaAdi)}`,
      }
      const motor = teknikMetni(satir.teknik, 'motor_type')
      if (motor !== null) model.motor = motor
      if (fotoOkumasi === null) {
        if (kart.foto !== undefined) model.foto = kart.foto
      } else {
        const foto = modelKartFotosu(satir.sku, galeriler.get(satir.id) ?? [], seriYollari.get(satir.id) ?? [], kart.foto ?? null, true)
        const ilk = foto.gorseller[0]
        if (ilk !== undefined) {
          model.foto = ilk
          model.seriGorseli = foto.seriGorseli
        }
      }
      if (baglanti.href !== undefined) model.href = baglanti.href
      seriModelleri.push(model)
    }
    if (seriModelleri.length === 0) return
    modeller.push(...seriModelleri)
    const kisaAd = aileKisaAdi(aile, dil)
    seriler.push({
      aile,
      ad: kart.ad,
      kart,
      metinler: [kart.ad, kisaAd ?? '', aile.seri_kodu ?? ''],
      modelSayisi: seriModelleri.length,
      ...(turAdi(kategoriler, aile.kategori_id) === undefined ? {} : { turAd: turAdi(kategoriler, aile.kategori_id) as string }),
    })
  })
  const ustAileler = await ustAileleriKur(seriler, markalar, dil, y)
  return { ustAileler, kategoriler, seriler, modeller, markalar }
}

/** Serinin ürün türü: kökü olmayan (tür) kategorilerden, serinin kategorisini içeren en dar olanı; yoksa tanımsız. */
function turAdi(kategoriler: readonly Kategori[], kategoriId: string | null): string | undefined {
  if (kategoriId === null) return undefined
  const adaylar = kategoriler.filter((k) => !k.kok && k.kimlikler.has(kategoriId))
  adaylar.sort((a, b) => a.kimlikler.size - b.kimlikler.size)
  return adaylar[0]?.ad
}

/** Sıralama: puan, sonra kısa ad, sonra alfabe. */
function sirala<T extends { ad: string }>(liste: { oge: T; puan: number }[], dil: Dil): T[] {
  const yerel = dil === 'tr' ? 'tr' : 'en'
  return liste
    .sort((a, b) => a.puan - b.puan || a.oge.ad.length - b.oge.ad.length || a.oge.ad.localeCompare(b.oge.ad, yerel))
    .map((x) => x.oge)
}

/**
 * "Sayfalar" grubu (AR-27): sözcükler koda gömülü değil, prototipin veri dosyasından taşınan `arama-sayfa-tetikleri.json`dadır (sekiz sayfa).
 * Yüklemede her sözcük aynı `sade` kuralıyla sadeleşir (küçük harf, ı/i ş/s ğ/g ç/c ö/o ü/u, noktalama boşluk). Ad sözlük anahtarından gelir;
 * dosyada olmayan anahtar yüklemede hata verir (sessiz boş sayfa grubu çıkmaz).
 */
interface SayfaDosyaKaydi {
  kimlik: string
  anahtar: string
  hedef: { tur: string; kimlik: string; parca?: Record<string, string> }
  tr: readonly string[]
  en: readonly string[]
}
interface SayfaKaydi {
  kimlik: string
  anahtar: SozlukAnahtari
  hedef: { tur: 'sabit' | 'kok'; kimlik: string; parca?: Record<string, string> }
  s: Record<Dil, readonly string[]>
}

function sayfaKayitlari(): SayfaKaydi[] {
  const dosya: { sayfalar: readonly SayfaDosyaKaydi[] } = tetikDosyasi
  const trSozluk = sozluk('tr')
  return dosya.sayfalar.map((k) => {
    if (!Object.hasOwn(trSozluk, k.anahtar)) throw new Error(`arama-sayfa-tetikleri.json: sözlükte olmayan anahtar ${k.anahtar}`)
    const tur = k.hedef.tur
    if (tur !== 'sabit' && tur !== 'kok') throw new Error(`arama-sayfa-tetikleri.json: bilinmeyen hedef türü ${tur}`)
    return { kimlik: k.kimlik, anahtar: k.anahtar as SozlukAnahtari, hedef: { ...k.hedef, tur }, s: { tr: k.tr.map(sade), en: k.en.map(sade) } }
  })
}
const SAYFA_KAYITLARI: readonly SayfaKaydi[] = sayfaKayitlari()

/**
 * Hedef adres rota tablosundan (`rotaAdresi(tur, kimlik, dil)`); elle dil öneki yazılmaz. SSS ve "Nasıl teklif alınır" ayrı sayfa değildir:
 * tablo bunları destek sayfasına yönlendirir (`yonlenSabit`), bağlantı doğrudan hedefe verilir; dosyada `parca` varsa adrese `#` ile eklenir.
 */
function sayfaAdresi(hedef: SayfaKaydi['hedef'], dil: Dil): string | null {
  const adres = rotaAdresi(hedef.tur, hedef.kimlik, dil)
  const parca = hedef.parca?.[dil]
  return adres === null || parca === undefined ? adres : `${adres}#${parca}`
}

function sayfaBul(sorgu: string, dil: Dil): AramaSayfasi[] {
  const bulunan: AramaSayfasi[] = []
  for (const kayit of SAYFA_KAYITLARI) {
    const eslesir = kayit.s[dil].some((w) => w === sorgu || sorgu.startsWith(`${w} `) || (sorgu.length >= 3 && w.startsWith(sorgu)))
    if (!eslesir) continue
    const href = sayfaAdresi(kayit.hedef, dil)
    if (href !== null) bulunan.push({ anahtar: kayit.anahtar, href })
  }
  return bulunan
}

interface Bulgu {
  dogrudan: AramaDogrudan | null
  seriler: Seri[]
  modeller: Model[]
  sayfalar: AramaSayfasi[]
}

const bulguBosMu = (b: Bulgu): boolean => b.dogrudan === null && b.seriler.length === 0 && b.modeller.length === 0 && b.sayfalar.length === 0

/** AR-18: doğrudan git yokken modelleri listeye tümüyle giren, adı sorguyla eşleşen kategori (tür) sayısı (prototip `tur.slice(0, 3)`). */
export const TUR_MODEL_TAVANI = 3

/** Prototip katalog.js:190 `olumsuz`: adın sorguyla başlayan (ona eşit olmayan) sözcüğü "…sız/…suz" ekliyse ("ısıtıcı" → "Isıtıcısız") doğrudan git olmaz. */
function olumsuzAd(ad: string, sorgu: string): boolean {
  const kelimeler = sorgu.split(' ')
  const w = sade(ad).split(' ').find((x) => kelimeler.some((q) => x.startsWith(q) && x !== q))
  return w !== undefined && /s[iu]z(?:$|[iu]n|l[ae]r)/.test(w)
}

/**
 * `kok:<grup>` eş anlam hedefini sitenin kök kategorilerine çözer: prototipin grup kimliği ("fanlar", "aksesuar") sitenin kök kodu DEĞİLDİR
 * (site: konut, ticari-fan, kontrol…). Grup, `arama-kok-dal.json`daki (prototip katalog verisi, betikle üretilir) ürün türlerini içerir; o türleri
 * barındıran her sitenin KÖK kategorisi grubun karşılığıdır. Karşılığı bulunamayan grup boş kalır (testle ölçülür).
 */
function kokKodlari(kategoriler: readonly Kategori[], gruplar: ReadonlySet<string>): Set<string> {
  const kodlar = new Set<string>()
  const dalKodlari = kokDalDosyasi as Readonly<Record<string, readonly string[]>>
  for (const grup of gruplar) {
    // Tür kendisi de kök olabilir (canlıda dehumidifiers, smoke-exhaust-fans kök kategoridir): kök kendi `kimlikler`ini içerir.
    const turler = kategoriler.filter((k) => (dalKodlari[grup] ?? []).includes(k.kod))
    for (const kok of kategoriler) if (kok.kok && turler.some((t) => kok.kimlikler.has(t.id))) kodlar.add(kok.kod)
  }
  return kodlar
}

/** Eş anlam satırı (prototip `assets/veri/arama-es-anlam.json`, URN-371): `s` sözcükleri, `tur` esit/eski/yazim/genis/ihtiyac, `hedef` "dal:<kategori kodu>" / "aile:<üst aile>" / "marka:" / "kok:". */
interface EsAnlamSatiri {
  s: readonly string[]
  tur: string
  hedef: readonly string[]
}

/**
 * Prototip `esBul` (katalog.js:167): satırın sözcüklerinden biri sorguya tam eşitse ya da sorgu o sözcük + boşlukla başlıyorsa eşleşir.
 * Veri dosyası prototipten kopyadır (elle liste yok); dil `tr` / `en`.
 */
export function esAnlamEslesmeleri(sorgu: string, dil: Dil): EsAnlamSatiri[] {
  const satirlar: readonly EsAnlamSatiri[] = (dil === 'tr' ? esAnlamDosyasi.tr : esAnlamDosyasi.en) as readonly EsAnlamSatiri[]
  return satirlar.filter((r) =>
    r.s.some((w) => {
      const n = sozlestir(w, dil)
      return n !== '' && (n === sorgu || sorgu.startsWith(`${n} `))
    }),
  )
}

/** Prototip `tip === 'aile'` (katalog.js:185): eş anlam hedefi üst aileyse ailenin serileri seri listesinin BAŞINA girer (Doğrudan git değildir). */
function esAileSerileri(veri: Veri, sorgu: string, dil: Dil, b: Bulgu): Bulgu {
  const onde: Seri[] = []
  for (const r of esAnlamEslesmeleri(sorgu, dil)) {
    for (const h of r.hedef) {
      const [tip, kod] = h.split(':')
      if (tip !== 'aile' || kod === undefined) continue
      // Prototip `seri(id)` (katalog.js:185 `se.unshift`): hedef bir SERİ kimliğiyse yalnız o seri öne girer ("lineoo" → Lineo, 1 sonuç); seri kodu, sonra adres parçasıyla eşleşir.
      const tekSeri = veri.seriler.find((s) => s.aile.kod === kod || s.aile.slug_tr === kod || s.aile.slug_en === kod)
      if (tekSeri !== undefined) {
        if (!onde.includes(tekSeri)) onde.push(tekSeri)
        continue
      }
      // Seri bulunamazsa üst aile (slug) hedefi: ailenin tüm serileri öne girer.
      const ust = veri.ustAileler.find((u) => u.slug === kod || u.slug === `${kod}-serisi`)
      if (ust === undefined) continue
      for (const s of veri.seriler) if (ust.aileKimlikleri.has(s.aile.id) && !onde.includes(s)) onde.push(s)
    }
  }
  if (onde.length === 0) return b
  return { ...b, seriler: [...serileriSirala(onde, (s) => ({ kod: s.aile.kod, modelSayisi: s.modelSayisi })), ...b.seriler.filter((s) => !onde.includes(s))] }
}

/** Tek bir sade sorgunun bulguları (eş anlam aile hedefleri dahil). */
function bul(veri: Veri, sorgu: string, dil: Dil): Bulgu {
  const qs = sozlestir(sorgu, dil) // prototip Q.s: dolgu sözcüğü atılmış, çekim eki atılmış
  if (qs.replace(/ /gu, '').length < ARAMA_EN_AZ) return { dogrudan: null, seriler: [], modeller: [], sayfalar: [] } // yalnız dolgu sözcüğü ("ve", "tipi"): taranmaz
  return esAileSerileri(veri, qs, dil, bulTemel(veri, qs, dil))
}

function bulTemel(veri: Veri, sorgu: string, dil: Dil): Bulgu {
  // Doğrudan git: adı sorguyla tam ya da baştan eşleşen, yayında modeli olan kategori (tür). Prototip katalog.js:191: `esD || (yakin(tu[0]) && !olumsuz(tu[0]) && !yakin(tu[1]))`:
  // tam ya da baştan eşleşen (puan 0-1) YALNIZ TEK tür varsa ve adı olumsuz ekli ("…sız") değilse gider; iki yakın tür varsa (biri tam eşleşse bile) liste gösterilir.
  // `esD` (eş anlamlı sözlüğü, prototip katalog.js:182) sitede yok; eklenirse ayrı satır olarak buraya girer.
  const adaylar: { kategori: Kategori; puan: number; seriler: Seri[] }[] = []
  for (const kategori of veri.kategoriler) {
    // Prototip katalog.js:173: tür adayı (`tu`) yalnız `G.turler` (dal) satırlarından kurulur; kök (grup) `gr` listesine girer ve Doğrudan git kartı olmaz
    // ("air curtain": kök "Air Curtains" kartı prototipte yok; "hava perdesi", "fan" aynı). Tür de kök olabilir (dehumidifiers): yalnız grup kodları (`arama-kok-dal.json` anahtarları) elenir.
    if (kategori.kok && Object.hasOwn(kokDalDosyasi, kategori.kod)) continue
    // Prototip adres.json `seviye: "grup"` (altında tür olan kök: Kanal Isıtıcıları, Konut Havalandırma Ürünleri, Ticari ve Endüstriyel Fanlar…) tür adayı olmaz (katalog.js:95 `dal = g.tur`: grup yalnız `gr` listesine girer);
    // altı olmayan kök (`grup-tur`: Nem Alma, Jet Fanlar) tür sayılır. Canlıda "kanal": "Kanal Isıtıcıları" (kök, 2 alt) ikinci yakın aday olup Kanal Tipi Fanlar'ın kutusunu düşürüyordu.
    if (kategori.kok && kategori.kimlikler.size > 1) continue
    const puan = puanla(kategori.ad, sorgu, dil)
    if (puan === null || puan > 1) continue
    const seriler = veri.seriler.filter((s) => kategori.kimlikler.has(s.aile.kategori_id))
    if (seriler.length === 0) continue
    adaylar.push({ kategori, puan, seriler })
  }
  // esD (prototip katalog.js:182): eş anlam satırının (esit / eski / yazim) İLK dal hedefi Doğrudan git'tir; kategori kodu hedefle eşleşir ve yayında serisi olmalı.
  let esD: { kategori: Kategori; puan: number; seriler: Seri[] } | null = null
  let esDSatiri: EsAnlamSatiri | null = null
  const esSatirlari = esAnlamEslesmeleri(sorgu, dil)
  for (const r of esSatirlari) {
    if (r.tur !== 'esit' && r.tur !== 'eski' && r.tur !== 'yazim') continue
    const [tip, kod] = (r.hedef[0] ?? '').split(':')
    if (tip !== 'dal' || kod === undefined) continue
    const kategori = veri.kategoriler.find((k) => k.kod === kod)
    const seriler = kategori === undefined ? [] : veri.seriler.filter((s) => kategori.kimlikler.has(s.aile.kategori_id))
    if (kategori === undefined || seriler.length === 0) continue
    esD = { kategori, puan: 0, seriler }
    esDSatiri = r
    break
  }
  // URN-371 (prototip katalog.js:182, `tu.unshift` / `x.p = -1`): esD OLMAYAN dal hedefleri (genis, ihtiyac ve esit/eski/yazim'in sonraki hedefleri) türler listesine p = -1 ile girer;
  // `yakin` yalnız p 0..1'i sayar (−1 yakın DEĞİL, katalog.js:189), −1 her zaman listenin başına sıralandığı için tu[0] yakın olmaz ve d0 null kalır: −1'li herhangi bir aday varsa
  // Doğrudan git OLMAZ ("nem": banyo fanı + nem alma iki aday; "dimmer": tek hedefli genis satırı, tek −1 aday). Aynı kategori adından da gelirse tek kayıt, puan −1.
  for (const r of esSatirlari) {
    r.hedef.forEach((h, hi) => {
      const [tip, kod] = h.split(':')
      if (tip !== 'dal' || kod === undefined) return
      if (esD !== null && r === esDSatiri && hi === 0) return
      const kategori = veri.kategoriler.find((k) => k.kod === kod)
      if (kategori === undefined) return
      const seriler = veri.seriler.filter((s) => kategori.kimlikler.has(s.aile.kategori_id))
      if (seriler.length === 0) return
      const mevcut = adaylar.find((a) => a.kategori === kategori)
      if (mevcut === undefined) adaylar.push({ kategori, puan: -1, seriler })
      else mevcut.puan = -1
    })
  }
  adaylar.sort((x, y) => x.puan - y.puan || x.kategori.ad.length - y.kategori.ad.length)
  // Prototip katalog.js:188-190: `tu.sort(olumsuz sona)` (kararlı), `d0 = yakin(tu[0]) && !olumsuz(tu[0]) && !yakin(tu[1]) ? tu[0] : null`; `yakin` = puan 0..1 (adaylar yalnız 0..1 ve −1 taşır, >1 aday yoktur: yakın değildir).
  const sirali = [...adaylar.filter((a) => !olumsuzAd(a.kategori.ad, sorgu)), ...adaylar.filter((a) => olumsuzAd(a.kategori.ad, sorgu))]
  const ilkAday = sirali[0]
  const yakinMi = (a: { puan: number } | undefined): boolean => a !== undefined && a.puan >= 0
  let dogruKategori: { kategori: Kategori; puan: number; seriler: Seri[] } | null = null
  if (ilkAday !== undefined && yakinMi(ilkAday) && !olumsuzAd(ilkAday.kategori.ad, sorgu) && !yakinMi(sirali[1])) dogruKategori = ilkAday
  if (esD !== null) dogruKategori = esD

  const eslesenModeller = sirala(
    veri.modeller.flatMap((oge) => {
      const puan = enIyiPuan(oge.metinler, sorgu, dil)
      return puan === null ? [] : [{ oge, puan }]
    }),
    dil,
  ).map(isabetSatiri)
  const sayfalar = sayfaBul(sorgu, dil)

  if (dogruKategori !== null) {
    const kategoriSerileri = serileriSirala(dogruKategori.seriler, (s) => ({ kod: s.aile.kod, modelSayisi: s.modelSayisi }))
    const kimlikler = new Set(kategoriSerileri.map((s) => s.aile.id))
    // Prototip Arama.dc.html:58-60: "Seriler: doğrudan tür bulunduysa o türün serileri (çoktan aza), değilse aramanın seri sonucu." Doğrudan git
    // varken ad eşleşmesiyle gelen başka türün serisi ("kanal" → Sulu Batarya, Elektrikli Kanal Isıtıcı) listeye karışmaz; "16 seri · 132 model" ile liste aynı kümedir.
    const seriler = kategoriSerileri
    const kategoriModelleri = turSirasi(veri.modeller.filter((m) => kimlikler.has(m.aileId)), new Map(veri.seriler.map((s) => [s.aile.id, s.aile.kod])))
    const goruldu = new Set(kategoriModelleri.map((m) => m.sku))
    const dogrudan: AramaDogrudan = {
      ad: dogruKategori.kategori.ad,
      seriSayisi: kategoriSerileri.length,
      modelSayisi: kategoriModelleri.length,
    }
    if (dogruKategori.kategori.href !== undefined) dogrudan.href = dogruKategori.kategori.href
    if (dogruKategori.kategori.foto !== undefined) dogrudan.foto = dogruKategori.kategori.foto
    return {
      dogrudan,
      seriler,
      modeller: [...kategoriModelleri.map((m) => turSatiri(m, veri.markalar.find((k) => k.id === m.markaId)?.ad)), ...eslesenModeller.filter((m) => !goruldu.has(m.sku))],
      sayfalar,
    }
  }

  // AR-2: tür doğrudanı yokken sorgu bir üst ailenin (marka ön eksiz) adıyla tam ya da baştan eşleşirse "Doğrudan git" aile sayfasıdır.
  // Yalnız marka ön eksiz ada (en az 3 harf) tam/baştan bakılır; markalı adla tam eşleşme ya da "marka + ad başı" kabul edilir. "vortice", "vort", "li" doğrudan gitmez
  // (marka araması o markanın bir ailesine daraltmaz).
  // Sorgu bir marka adının tamamı ya da başıysa (en az 3 harf; "vortice", "vort") bu bir marka aramasıdır: kısa adı sorguyla başlayan aile ("Vorticel") doğrudan çıkmaz.
  // "vorticel" ya da "vortice vorticel" hiçbir marka adının başı olmadığından aileye gider.
  const markaAramasi = sorgu.length >= UST_AILE_EN_AZ && veri.markalar.some((m) => sade(m.ad).startsWith(sorgu))
  let dogruUst: { ust: UstAile; puan: number } | null = null
  for (const ust of veri.ustAileler) {
    if (sorgu.length < UST_AILE_EN_AZ || markaAramasi) continue
    const markaOnEki = sade(ust.marka)
    const markaVar = markaOnEki !== '' && sorgu.startsWith(`${markaOnEki} `)
    const kalan = markaVar ? sorgu.slice(markaOnEki.length + 1).trim() : ''
    const adaylar = [puanla(ust.kisaAd, sorgu, dil), puanla(ust.ad, sorgu, dil) === 0 ? 0 : null, kalan === '' ? null : puanla(ust.kisaAd, kalan, dil)]
    const puan = adaylar.reduce<number | null>((en, p) => (p === null ? en : en === null || p < en ? p : en), null)
    if (puan === null || puan > 1) continue
    if (dogruUst === null || puan < dogruUst.puan || (puan === dogruUst.puan && ust.kisaAd.length < dogruUst.ust.kisaAd.length)) dogruUst = { ust, puan }
  }
  if (dogruUst !== null) {
    const ust = dogruUst.ust
    const ailenin = veri.seriler.filter((s) => ust.aileKimlikleri.has(s.aile.id)).sort((a, b) => b.modelSayisi - a.modelSayisi)
    // Adı sorguyla eşleşen öteki seriler de listede kalır (ailenin serileri önde); aile doğrudanı sonucu daraltmaz.
    const oteki = sirala(
      veri.seriler.flatMap((oge) => {
        const puan = ust.aileKimlikleri.has(oge.aile.id) ? null : enIyiPuan(oge.metinler, sorgu, dil)
        return puan === null ? [] : [{ oge, puan }]
      }),
      dil,
    )
    const seriler = [...ailenin, ...oteki]
    const ustModelleri = veri.modeller.filter((m) => ust.aileKimlikleri.has(m.aileId)).map(isabetSatiri)
    const goruldu = new Set(ustModelleri.map((m) => m.sku))
    const dogrudan: AramaDogrudan = { ad: ust.ad, seriSayisi: ailenin.length, modelSayisi: ustModelleri.length }
    if (ust.href !== undefined) dogrudan.href = ust.href
    const foto = ailenin.find((s) => s.kart.foto !== undefined)?.kart.foto
    if (foto !== undefined) dogrudan.foto = foto
    return { dogrudan, seriler, modeller: [...ustModelleri, ...eslesenModeller.filter((m) => !goruldu.has(m.sku))], sayfalar }
  }

  const eslesenSeriler = sirala(
    veri.seriler.flatMap((oge) => {
      const puan = enIyiPuan(oge.metinler, sorgu, dil)
      return puan === null ? [] : [{ oge, puan }]
    }),
    dil,
  )

  // AR-18: tür bulunduysa türün bütün modelleri listeye girer (prototip: `R.tur` → `KT.modeller(tür)`, ardından arama sonucu modelleri).
  // Doğrudan git olmayan sorguda (ad kategoriyle baştan değil içeriden eşleşir: "fan" → "Banyo Fanları", "Plug Fanlar") yalnız modelin
  // KENDİ adı sorguyu içeriyorsa sayılırdı; çoğu modelin adında sorgu geçmediği için canlıda "fan" 24 model veriyordu (prototip 217).
  // En çok `TUR_MODEL_TAVANI` kategori: puan, sonra kısa ad, sonra alfabe (`sirala`).
  // URN-371 (prototip katalog.js:182): eş anlam satırının `dal:` hedefleri (genis, ihtiyac ve esit/eski/yazim'in sonraki hedefleri) türler listesinin BAŞINA girer
  // (`p: -1`); tür kendi adıyla da eşleşiyorsa puanı -1'e iner. Türün modelleri listeye bu yolla girer (Arama.dc.html:68), ayrı kart çizilmez.
  const esTurKodlari = new Set(esAnlamEslesmeleri(sorgu, dil).flatMap((r) => r.hedef.flatMap((h) => (h.startsWith('dal:') ? [h.slice(4)] : []))))
  const turler = sirala(
    veri.kategoriler.flatMap((kategori) => {
      const puan = esTurKodlari.has(kategori.kod) ? -1 : puanla(kategori.ad, sorgu, dil)
      if (puan === null || !veri.seriler.some((s) => kategori.kimlikler.has(s.aile.kategori_id))) return []
      return [{ oge: kategori, puan }]
    }),
    dil,
  ).slice(0, TUR_MODEL_TAVANI)
  if (turler.length === 0) return { dogrudan: null, seriler: eslesenSeriler, modeller: eslesenModeller, sayfalar }
  const goruldu = new Set<string>()
  const turModelleri: Model[] = []
  // Prototip Arama.dc.html:64-70 (`KT.modeller(tür)`): türün modelleri katalog `dal.<tür>.aile` (mekân) sırasıyla dizilir, veri sırasıyla değil
  // ("aspiratör": Comfort, Sal, AVenS aspiratörler, HF/S); sitede aynı kural `MEKAN_SERI_SIRASI` (tur-sayfasi.ts:460, mahal.ts:134). Aynı sıra numarasında veri sırası korunur (kararlı).
  const aileKodu = new Map(veri.seriler.map((s) => [s.aile.id, s.aile.kod]))
  for (const tur of turler) {
    const turunku = turSirasi(veri.modeller.filter((m) => tur.kimlikler.has(m.kategoriId) && !goruldu.has(m.sku)), aileKodu)
    for (const m of turunku) {
      if (goruldu.has(m.sku)) continue // aynı SKU iki ailede ya da iki türde gelirse bir kez (eski döngüyle aynı)
      goruldu.add(m.sku)
      // Tür bloğu satırı prototipte markasız (r[0], Arama.dc.html:70); isabet satırı (`eslesenModeller`, katalog.js:174) markalı kalır.
      turModelleri.push(turSatiri(m, veri.markalar.find((k) => k.id === m.markaId)?.ad))
    }
  }
  return { dogrudan: null, seriler: eslesenSeriler, modeller: [...turModelleri, ...eslesenModeller.filter((m) => !goruldu.has(m.sku))], sayfalar }
}

/**
 * Tür bloğunun model sırası (prototip `KT.modeller`, katalog.js:372): önce `dal.<tür>.aile` (mekân) seri sırası, ardından KARARLI "değerleri tam olanlar önce,
 * eksikler sona" (Recep 10-27; `dolu` = debi/ses değerinden dolu olanların sayısı, kendi içinde sıra korunur). "çatı fanı": Torrette TR-E, Radon, RF-EU, TR-E-V, en
 * sonda sesi olmayan Slimroof ES (önce seri sırasıyla Slimroof ES başta kalıyordu).
 */
function turSirasi<T extends { aileId: string; degerler: { v: string | null }[] }>(modeller: readonly T[], aileKodu: ReadonlyMap<string, string>): T[] {
  return turModelleriniSirala(modeller, (m) => ({ seri: m.aileId, kod: aileKodu.get(m.aileId), dolu: m.degerler.filter((d) => d.v !== null).length }))
}

/** Yazım düzeltmesi için en çok 2 mesafeli Levenshtein; aşılırsa 9. */
function mesafe(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9
  let onceki = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const simdiki = [i]
    for (let j = 1; j <= b.length; j++) {
      simdiki[j] = Math.min((onceki[j] ?? 0) + 1, (simdiki[j - 1] ?? 0) + 1, (onceki[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    onceki = simdiki
  }
  return onceki[b.length] ?? 9
}

/** Marka ve teknik kısaltmalar düzeltilmez (prototip `KORU`). */
const KORUNAN = new Set(['plug', 'avens', 'seat', 'es', 'ec', 'ac', 'atex', 'erp'])

/** Katalog sözcükleri: kategori ve seri adları (üç harf ve üstü, rakamsız). */
function sozcukDagarcigi(veri: Veri): string[] {
  const kume = new Set<string>()
  const ekle = (metin: string) => {
    for (const w of sade(metin).split(' ')) if (w.length >= 3 && !/\d/u.test(w)) kume.add(w)
  }
  for (const k of veri.kategoriler) ekle(k.ad)
  for (const s of veri.seriler) for (const m of s.metinler) ekle(m)
  return [...kume]
}

/** Her sözcüğü (≥4 harf, rakamsız, korunmayan) en yakın katalog sözcüğüne çeker; hiçbiri değişmediyse `null`. */
function duzelt(sozler: readonly string[], dagarcik: readonly string[]): string | null {
  let degisti = false
  const yeni = sozler.map((w) => {
    if (KORUNAN.has(w) || /\d/u.test(w) || w.length < 4) return w
    const sinir = w.length >= 7 ? 2 : 1
    let en: string | null = null
    let enMesafe = 9
    for (const v of dagarcik) {
      const d = mesafe(w, v)
      if (d < enMesafe) {
        enMesafe = d
        en = v
      }
    }
    if (en !== null && en !== w && enMesafe <= sinir) {
      degisti = true
      return en
    }
    return w
  })
  return degisti ? yeni.join(' ') : null
}

/** Adres parametresi (`tur`, `marka`): ilk değer, küçük harf, yalnız `a-z 0-9 - _ .` ve en çok 64 karakter; bozuk ya da boş değer `null`. */
export function aramaSuzgecDegeri(ham: string | readonly string[] | undefined): string | null {
  const ilk = Array.isArray(ham) ? ham[0] : ham
  if (typeof ilk !== 'string') return null
  const temiz = ilk.trim().toLowerCase()
  return /^[a-z0-9._-]{1,64}$/u.test(temiz) ? temiz : null
}

interface SuzgecGirdisi {
  veri: Veri
  tur: string | null
  marka: string | null
}

interface SuzgecSonucu {
  suzgec: AramaSuzgeci
  tur: string | null
  marka: string | null
  bulgu: Bulgu
}

/**
 * Süzgeç (AR-10..13). Çipler SÜZGEÇSİZ bulgudan çıkar (seçim çipi yok etmez), sayılar çaprazdır: tür çipinin sayısı seçili markaya,
 * marka çipinin sayısı seçili türe göre (prototip: Plug seçilince Vortice 0). Sayılan şey ekranda görünen şeydir: seri kartı + model
 * satırı. Tanınmayan seçim (sonuçta olmayan tür ya da marka) yok sayılır. Çip sırası: sayı azalan, sonra ad.
 */
function suzgecUygula(bulgu: Bulgu, g: SuzgecGirdisi): SuzgecSonucu {
  const kategoriler = new Map(g.veri.kategoriler.map((k) => [k.id, k]))
  const markalar = new Map(g.veri.markalar.map((m) => [m.id, m]))
  const turDe = (kategoriId: string): string | null => kategoriler.get(kategoriId)?.kod.toLowerCase() ?? null
  const markaDe = (markaId: string | null): string | null => (markaId === null ? null : (markalar.get(markaId)?.slug.toLowerCase() ?? null))
  const seriOgeleri = bulgu.seriler.map((s) => ({ tur: turDe(s.aile.kategori_id), marka: markaDe(s.aile.marka_id) }))
  const modelOgeleri = bulgu.modeller.map((m) => ({ tur: turDe(m.kategoriId), marka: markaDe(m.markaId) }))
  // Sıra prototip Arama.dc.html:75-76: kimlikler önce modellerde, sonra serilerde ilk görülme sırasıyla; sayıya göre azalan, eşitte bu sıra (alfabetik değil).
  const ogeler = [...modelOgeleri, ...seriOgeleri]

  const turler = new Set<string>()
  const markaKumesi = new Set<string>()
  for (const o of ogeler) {
    if (o.tur !== null) turler.add(o.tur)
    if (o.marka !== null) markaKumesi.add(o.marka)
  }
  const tur = g.tur !== null && turler.has(g.tur) ? g.tur : null
  const marka = g.marka !== null && markaKumesi.has(g.marka) ? g.marka : null

  const turSayi = new Map<string, number>([...turler].map((k) => [k, 0]))
  const markaSayi = new Map<string, number>([...markaKumesi].map((k) => [k, 0]))
  for (const o of ogeler) {
    if (o.tur !== null && (marka === null || o.marka === marka)) turSayi.set(o.tur, (turSayi.get(o.tur) ?? 0) + 1)
    if (o.marka !== null && (tur === null || o.tur === tur)) markaSayi.set(o.marka, (markaSayi.get(o.marka) ?? 0) + 1)
  }
  const turAd = new Map(g.veri.kategoriler.map((k) => [k.kod.toLowerCase(), k.ad]))
  const markaAd = new Map(g.veri.markalar.map((m) => [m.slug.toLowerCase(), m.ad]))
  const cipler = (sayilar: Map<string, number>, adlar: Map<string, string>, secili: string | null): AramaCipi[] =>
    [...sayilar]
      .map(([deger, sayi]) => ({ deger, ad: adlar.get(deger) ?? deger, sayi, secili: deger === secili }))
      .sort((a, b) => b.sayi - a.sayi)

  const gecer = (o: { tur: string | null; marka: string | null }): boolean => (tur === null || o.tur === tur) && (marka === null || o.marka === marka)
  return {
    suzgec: { turler: cipler(turSayi, turAd, tur), markalar: cipler(markaSayi, markaAd, marka) },
    tur,
    marka,
    bulgu: {
      ...bulgu,
      seriler: bulgu.seriler.filter((_, i) => gecer(seriOgeleri[i] ?? { tur: null, marka: null })),
      modeller: bulgu.modeller.filter((_, i) => gecer(modelOgeleri[i] ?? { tur: null, marka: null })),
    },
  }
}

/** Tür bloğu satırı (ve doğrudan-git modeli): model adı ve seri sütunu markasız (prototip `katalog.js:423` `ad: r[0]`, `seri: s.ad`; URN-339, URN-374). */
function turSatiri<T extends { ad: string; seriAd: string }>(m: T, marka: string | undefined): T {
  return { ...m, ad: modelSatirAdi(m.ad, marka), seriAd: markasizAd(m.seriAd, marka) }
}

/**
 * İsabet satırı (ad ya da kodu sorguyla eşleşen model; tür bloğu değil): prototipte `R.model` satırı `degerler: []`, ad markalı (`u.a`), alt satır "kod · seri", seri markalı
 * (Arama.dc.html:71, katalog.js:130). Debi/ses sütunu yalnız tür bloğunda vardır (Arama.dc.html:70, `KT.modeller(t, ['debi', 'ses'])`); motor tipi de yazılmaz.
 */
function isabetSatiri(m: Model): Model {
  const satir: Model = { ...m, ad: m.isabetAd, seriAd: m.isabetSeriAd, degerler: [] }
  delete satir.motor
  // Prototip isabet satırı (Arama.dc.html:71): `gorseller` yalnız fotoğraf, `seriGorseli` VERİLMEZ, satırda "Seri görseli" etiketi çizilmez (tür bloğu satırları `KT.modeller` ile çizer).
  if (satir.foto !== undefined) satir.seriGorseli = false
  return satir
}

const BOS_SUZGEC: AramaSuzgeci = { turler: [], markalar: [] }

function sonucKur(bulguHam: Bulgu, q: string, sayfaIstegi: number, g?: SuzgecGirdisi): AramaSonucu {
  const suz = g === undefined ? null : suzgecUygula(bulguHam, g)
  const bulgu = suz === null ? bulguHam : suz.bulgu
  const kartlar: AramaSerisi[] = bulgu.seriler.map((s) => ({ ...s.kart, modelSayisi: s.modelSayisi, ...(s.turAd === undefined ? {} : { turAd: s.turAd }) }))
  const modelToplam = bulgu.modeller.length
  const sayfaSayisi = Math.max(1, Math.ceil(modelToplam / ARAMA_SAYFA_BOYUTU))
  const sayfa = Math.min(sayfaSayisi, Math.max(1, Math.trunc(sayfaIstegi) || 1))
  const modeller: AramaModeli[] = bulgu.modeller.slice((sayfa - 1) * ARAMA_SAYFA_BOYUTU, sayfa * ARAMA_SAYFA_BOYUTU).map((m) => {
    const satir: AramaModeli = { sku: m.sku, ad: m.ad, seriAd: m.seriAd, degerler: m.degerler, adlar: m.adlar, adresler: m.adresler, seriKodu: m.seriKodu }
    if (m.motor !== undefined) satir.motor = m.motor
    if (m.href !== undefined) satir.href = m.href
    if (m.foto !== undefined) satir.foto = m.foto
    if (m.seriGorseli !== undefined) satir.seriGorseli = m.seriGorseli
    return satir
  })
  // AR-7 (prototip Arama.dc.html: toplam = (d ? 1 : 0) + seriler + model + sayfa bağlantısı): doğrudan git kartı da sayılır.
  const toplam = (bulgu.dogrudan === null ? 0 : 1) + kartlar.length + modelToplam + bulgu.sayfalar.length
  return {
    // Süzgeç sonucu boşaltsa bile (adresten gelen kombinasyon) sorgunun kendisi sonuç verdi: sonuçsuz ekranı değil, 0 sonuçlu liste.
    durum: bulguBosMu(bulguHam) ? 'sonucsuz' : 'sonuc',
    q,
    dogrudan: bulgu.dogrudan,
    seriler: kartlar,
    modeller,
    modelToplam,
    sayfa,
    sayfaSayisi,
    sayfalar: bulgu.sayfalar,
    toplam,
    suzgec: suz === null ? BOS_SUZGEC : suz.suzgec,
    tur: suz === null ? null : suz.tur,
    marka: suz === null ? null : suz.marka,
    gevsek: null,
    bunuMu: null,
  }
}

/**
 * Arama. `q` ham girdi olabilir (temizlenir); harf/rakam yoksa `bos`, 2 karakterden kısa ise sonuçsuz durumu ve HİÇ okuma yapılmaz.
 * `sayfa` model grubunun sayfasıdır (aralık dışı değer en yakın geçerli sayfaya iner). `tur` ve `marka` süzgeç değerleridir
 * (`aramaSuzgecDegeri` ile temizlenmiş); sonuçta olmayan değer yok sayılır.
 */
export async function aramaYap(girdi: { q: string; sayfa: number; dil: Dil; tur?: string | null; marka?: string | null }, y: AramaYukleyicileri): Promise<AramaSonucu> {
  const { dil } = girdi
  const q = aramaSorgusu(girdi.q)
  const sorgu = sade(q)
  const bosBulgu: Bulgu = { dogrudan: null, seriler: [], modeller: [], sayfalar: [] }
  // AR-29: harf ya da rakam yoksa sorgu yoktur (yalnız "Ne arıyorsunuz?"). AR-30: tek karakter ayrı durum değil, sonuçsuz ekranıdır;
  // katalog taranmaz (tek harf her adı eşler, prototipte de sonuç boştur).
  if (sorgu === '') return { ...sonucKur(bosBulgu, q, 1), durum: 'bos' }
  if (sorgu.replace(/ /gu, '').length < ARAMA_EN_AZ) return sonucKur(bosBulgu, q, 1)

  const veri = await veriOku(dil, y)
  const suz: SuzgecGirdisi = { veri, tur: girdi.tur ?? null, marka: girdi.marka ?? null }
  const ilk = bul(veri, sorgu, dil)
  if (!bulguBosMu(ilk)) return sonucKur(ilk, q, girdi.sayfa, suz)
  const bos = sonucKur(ilk, q, 1)

  const sozler = sorgu.split(' ')
  // 1) Katalog sözcüğüne yazım düzeltmesi: yalnız düzeltilmiş sorgu sonuç veriyorsa önerilir (sonuç listesi yine boştur).
  const duzeltilmis = duzelt(sozler, sozcukDagarcigi(veri))
  if (duzeltilmis !== null) {
    const b2 = bul(veri, duzeltilmis, dil)
    if (!bulguBosMu(b2)) {
      const ad = b2.dogrudan?.ad ?? b2.seriler[0]?.ad ?? b2.modeller[0]?.ad
      if (ad !== undefined) return { ...bos, bunuMu: { ad, q: duzeltilmis } }
    }
  }

  // 2) Sözcük bırakarak gevşetme: sayı içeren sözcük önce, sonra sondan başa; kalanda ≥3 harfli rakamsız sözcük olmalı.
  // Maliyet tavanı (URN-203 D3 güvenlik okuması, bulgu 1): her deneme tam katalog taramasıdır; sözcük sayısı ve deneme sayısı
  // sınırlıdır ve aynı sorgu iki kez taranmaz. 64 karakterlik "x 1 1 1 …" sorgusu tek istekte ~30 tarama açamaz.
  if (sozler.length >= 2 && sozler.length <= GEVSETME_SOZCUK_TAVANI) {
    const sira = sozler.map((_, i) => i).sort((a, b) => Number(/\d/u.test(sozler[b] ?? '')) - Number(/\d/u.test(sozler[a] ?? '')) || b - a)
    const denendi = new Set<string>()
    for (const i of sira) {
      if (denendi.size >= GEVSETME_DENEME_TAVANI) break
      const kalan = sozler.filter((_, j) => j !== i)
      if (!kalan.some((w) => w.length >= 3 && !/\d/u.test(w))) continue
      const q2 = kalan.join(' ')
      if (denendi.has(q2)) continue
      denendi.add(q2)
      const b3 = bul(veri, q2, dil)
      if (!bulguBosMu(b3)) return { ...sonucKur(b3, q, girdi.sayfa, suz), gevsek: { q, q2 } }
    }
  }
  return bos
}

/** Öneri panelinin ad eşlemeli grupları (prototip `ara()`: markalar 3, ürün grupları 2, ürün türleri 3; aramaKur 256-287). */
/** Öneri paneli marka satırı (3, logo https ise). */
export interface OneriMarkaSatiri {
  ad: string
  logo?: string
  href?: string
}

/** Öneri paneli SSS satırı: soru, alt satırda tür adı, tür sayfasına bağlantı (prototip aramaEk: SSS → tür sayfası). */
export interface OneriSssSatiri {
  ad: string
  alt: string
  href?: string
}

export interface OneriEslesmeleri {
  sss: OneriSssSatiri[]
  markalar: OneriMarkaSatiri[]
  gruplar: { ad: string; modelSayisi: number; foto?: string; href?: string }[]
  turler: { ad: string; modelSayisi: number; foto?: string; href?: string }[]
}

export const ONERI_MARKA_AZAMI = 3
export const ONERI_GRUP_AZAMI = 2
export const ONERI_TUR_AZAMI = 3
export const ONERI_SSS_AZAMI = 3

/**
 * Öneri paneli için marka, ürün grubu ve ürün türü adı eşleşmeleri. Aynı `puanla` kuralı (tam, baştan, sözcük başı, içeride; yazım toleransı yok);
 * sıra puan, sonra kısa ad. Yayında modeli olmayan grup ve tür çıkmaz; logosu olmayan marka logosuz çıkar.
 */
export async function aramaOneriEslesmeleri(girdi: { q: string; dil: Dil }, y: AramaYukleyicileri): Promise<OneriEslesmeleri> {
  const bos: OneriEslesmeleri = { markalar: [], gruplar: [], turler: [], sss: [] }
  const sorgu = sade(aramaSorgusu(girdi.q))
  if (sorgu.replace(/ /gu, '').length < ARAMA_EN_AZ) return bos
  const sorguS = sozlestir(sorgu, girdi.dil)
  if (sorguS.replace(/ /gu, '').length < ARAMA_EN_AZ) return bos // yalnız dolgu sözcüğü ("ve", "tipi"): katalog okunmaz
  const veri = await veriOku(girdi.dil, y)
  const sirali = <T extends { ad: string }>(liste: readonly T[]): T[] =>
    liste
      .flatMap((oge) => {
        const puan = puanla(oge.ad, sorguS, girdi.dil)
        return puan === null ? [] : [{ oge, puan }]
      })
      .sort((a, b) => a.puan - b.puan || a.oge.ad.length - b.oge.ad.length || a.oge.ad.localeCompare(b.oge.ad, girdi.dil))
      .map((x) => x.oge)
  const esOnde = (liste: readonly Kategori[], kodlar: ReadonlySet<string>): Kategori[] => [...liste.filter((k) => kodlar.has(k.kod)), ...sirali(liste.filter((k) => !kodlar.has(k.kod)))]
  const modelSayisi = (k: Kategori): number => veri.modeller.filter((m) => k.kimlikler.has(m.kategoriId)).length
  const kategoriSatiri = (k: Kategori) => {
    const satir: OneriEslesmeleri['gruplar'][number] = { ad: k.ad, modelSayisi: modelSayisi(k) }
    if (k.foto !== undefined) satir.foto = k.foto
    if (k.href !== undefined) satir.href = k.href
    return satir
  }
  // URN-371 (prototip katalog.js:180-186, :264-272): eş anlam hedefleri öneri listesinde grup ve tür listesinin BAŞINA (`p: -1`), marka adı eşleşmelerinin ARDINA girer.
  // Doğrudan git olacak satır (esit/eski/yazim'in ilk dal hedefi) varsa prototip öteki grupları çizmez; burada da eş anlam hedefi eklenmez.
  const esSatirlari = esAnlamEslesmeleri(sorguS, girdi.dil)
  const esDogrudan = esSatirlari.some((r) => ['esit', 'eski', 'yazim'].includes(r.tur) && (r.hedef[0] ?? '').startsWith('dal:'))
  const esHedef = (tip: string): Set<string> => new Set(esDogrudan ? [] : esSatirlari.flatMap((r) => r.hedef.flatMap((h) => (h.startsWith(`${tip}:`) ? [h.slice(tip.length + 1)] : []))))
  const esMarka = esHedef('marka')
  const eslesenMarkalar = sirali(veri.markalar.map((m) => ({ ad: m.ad.trim(), m })))
  const markaAdaylari = [...eslesenMarkalar, ...veri.markalar.filter((m) => esMarka.has(m.slug) && !eslesenMarkalar.some((e) => e.m === m)).map((m) => ({ ad: m.ad.trim(), m }))]
  const markalar = markaAdaylari
    .slice(0, ONERI_MARKA_AZAMI)
    .map(({ ad, m }) => {
      const satir: OneriMarkaSatiri = { ad }
      const logo = m.logo_yol?.trim() ?? ''
      if (logo.startsWith('https://')) satir.logo = logo
      const href = rotaAdresi('marka', m.slug, girdi.dil)
      if (href !== null) satir.href = href
      return satir
    })
  const kategoriler = veri.kategoriler.filter((k) => veri.seriler.some((s) => k.kimlikler.has(s.aile.kategori_id)))
  // SSS (AR-P2, prototip aramaEk): yazılan >2 harfli sözcüklerin HEPSİ soru + cevap + tür adında geçiyorsa; en çok 3; satır tür sayfasına gider.
  const sozler = sorgu.split(' ').filter((x) => x.length > 2)
  const sss: OneriSssSatiri[] = []
  if (y.sss !== undefined && sozler.length > 0) {
    // Hata yalıtımı: SSS okuması düşerse yalnız SSS grubu boş kalır; ürün, model ve diğer gruplar gelir.
    const tum = await y.sss().catch((): readonly KatalogKategoriSss[] => [])
    const soruBy = new Map<string, KatalogKategoriSss[]>()
    for (const o of tum) soruBy.set(o.kategori_id, [...(soruBy.get(o.kategori_id) ?? []), o])
    for (const k of kategoriler) {
      const sorular = soruBy.get(k.id) ?? []
      for (const o of sorular) {
        const soru = (girdi.dil === 'en' ? o.soru_en : o.soru_tr)?.trim() ?? ''
        const cevap = (girdi.dil === 'en' ? o.cevap_en : o.cevap_tr)?.trim() ?? ''
        if (soru === '') continue
        const yazi = sade(`${soru} ${cevap} ${k.ad}`)
        if (!sozler.every((x) => yazi.includes(x))) continue
        const satir: OneriSssSatiri = { ad: soru, alt: k.ad }
        if (k.href !== undefined) satir.href = k.href
        sss.push(satir)
      }
    }
  }
  return {
    sss: sss.slice(0, ONERI_SSS_AZAMI),
    markalar,
    gruplar: esOnde(kategoriler.filter((k) => k.kok), kokKodlari(veri.kategoriler, esHedef('kok'))).slice(0, ONERI_GRUP_AZAMI).map(kategoriSatiri),
    turler: esOnde(kategoriler.filter((k) => !k.kok), esHedef('dal')).slice(0, ONERI_TUR_AZAMI).map(kategoriSatiri),
  }
}
