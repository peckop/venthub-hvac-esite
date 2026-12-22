import type { Dil } from '@/lib/dil'
import { adBicim } from '@/lib/katalog/ad-bicim'
import { turYaziyor } from '@/lib/katalog/tur-sozcukleri'
import { modelAdresParcasi } from '@/lib/katalog/model-adresi'
import { GENEL_SERI_SIRASI, MODEL_SIRASI, siraNo } from '@/lib/katalog/prototip-sira'
import { rotaAdresi } from '@/lib/rota'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogMarka, KatalogModelGorsel, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { kokAdresi, MARKALAR_BOLUMU } from './anasayfa-adres'
import { dilAdi, urunlerAdresi } from './icerik'
import { kartDegerleri, type KartDegeri, type SutunKodu } from './kart-ozellikleri'

/**
 * Ana sayfa (URN-212, D1 + D2) SAF kurucuları: DB satırlarını alır, çizilecek veriyi üretir; sorgu atmaz, çizmez. Prototip:
 * `Vitrin-ERP/templates/anasayfa/AnaSayfa.dc.html`, Amazon düzeni (tek geçerli düzen). Her kural prototipteki satırına dayanır:
 *  - ANA_KATEGORI_SIRASI: `ONC = ['ticari-fan','konut','igk']` (satır 177); ağaçtaki kök kategori `kod`ları aynıdır (canlı DB, 16 Ara).
 *  - Şerit: en çok 3 (satır 178), kartı 3'ten az çıkan şerit çizilmez (satır 182 `L.length < 3`), en çok 10 kart (satır 175).
 *  - Kart seçimi (satır 175 `seritSec`): seriler "ilk modeli fotoğraflı mı" ölçütüyle (fotoğraflı önce), eşitte model sayısına göre azalan;
 *    seride fotoğraflı model önce; her seriden sırayla bir model, sonra ikinci tur. Fotoğrafsız seri ve model atılmaz, boş alanla girer.
 *  - Elenenler: yedek parça, aksesuar, kasa serileri ve modelleri (satır 175 düzenli ifadeleri) ve kök grup kimliği `ak` ile başlayan
 *    kökün serileri (`!/^ak/.test(R.aile[f].k)`: `.k` serinin KÖK GRUBUdur, katalog.js:96 `A.k = d2g[A.d]`; seri kodu değil).
 *  - Banttaki (öne çıkan serilerin ilk modeli) modeller hiçbir şeride girmez (`kul` tohumu; `anasayfa-bant.ts`).
 * Fiyat YOKTUR: model kartı fiyat yüzeyi değildir (`FIYAT_YUZEYLERI['model-karti']` = false); kart, bu modülün ürettiği veride
 * fiyat, teklif notu ve ana değer alanı taşımaz. Üç özellik satırı (`degerler`, URN-245) `kart-ozellikleri.ts`ten gelir.
 *
 * Ad kuralı (kural 7, `icerik.ts` ile aynı): o dilin kolonu, kırpılmış; boşsa kayıt bu dilde GİRMEZ (ödünç yok).
 * Bağlantı kuralı: adres yalnız rota tablosu aynı dilde ve beklenen türde çözüyorsa verilir; çözülmeyen kayıt listelenir ama
 * bağlantısızdır (`icerik.ts` ile aynı).
 */

/** Prototip `ONC`: ürün şeritlerinin kökleri, bu sırayla (kategori `kod`u). */
export const ANA_KATEGORI_SIRASI = ['ticari-fan', 'konut', 'igk'] as const
export const SERIT_EN_COK = 3
export const SERIT_KART_EN_COK = 10
export const SERIT_KART_EN_AZ = 3

/** Prototip satır 175: şeritten çıkarılan ürünler; model adına bakar. */
const MODEL_ELENEN = /kasa|housing|aksesuar|accessor|yedek|spare/i
/** Prototip satır 175: şeritten çıkarılan seriler; "kategori kodu + seri kodu"na bakar. */
const SERI_ELENEN = /yedek|spare|aksesuar|accessor|kasa|housing/i
/** Prototip satır 175 `!/^ak/.test(R.aile[f].k)`: serinin KÖK GRUP kimliği `ak` ile BAŞLIYORSA (aksesuar grubu) seri şeride girmez. */
const GRUP_ELENEN = /^ak/

/**
 * Prototip `seritSec` elemesi tek yerde (satır 175): kök grup kimliği `ak` ile başlıyorsa (aksesuar grubu) ya da "kategori kodu + seri kodu" yedek, aksesuar, kasa
 * sözcüklerinden birini taşıyorsa seri şeride girmez. Mahal şeritleri (D3) de aynı kuralı kullanır.
 */
export const seriElenirMi = (kokKod: string, kategoriKod: string, aileKodu: string): boolean => GRUP_ELENEN.test(kokKod) || SERI_ELENEN.test(`${kategoriKod} ${aileKodu}`)

const slugKolonu = (satir: { slug_tr: string | null; slug_en: string | null }, dil: Dil): string | null => (dil === 'tr' ? satir.slug_tr : satir.slug_en)

/** Şeritlerin kökleri: önce ana kategoriler (sırasıyla), sonra ağaçtaki diğer kökler; en çok 3. Adı bu dilde boş kök girmez. */
export function anaKategoriAdaylari(agac: readonly KategoriDugumu[], dil: Dil): KategoriDugumu[] {
  const adli = agac.filter((dugum) => dilAdi(dugum.ad_tr, dugum.ad_en, dil) !== null)
  const once: KategoriDugumu[] = []
  for (const kod of ANA_KATEGORI_SIRASI) {
    const bulunan = adli.find((dugum) => dugum.kod === kod)
    if (bulunan !== undefined) once.push(bulunan)
  }
  const sonra = adli.filter((dugum) => !(ANA_KATEGORI_SIRASI as readonly string[]).includes(dugum.kod))
  return [...once, ...sonra].slice(0, SERIT_EN_COK)
}

/** Düğüm ve altındakiler, derinlik öncelikli (ağaç sırası). Seriler yaprak kategorilere bağlıdır; kök şeridi hepsini toplar. */
export function torunlar(dugum: KategoriDugumu): KategoriDugumu[] {
  return [dugum, ...dugum.cocuklar.flatMap(torunlar)]
}

/** Şeride aday seri: serinin bağlı olduğu (birincil) kategorinin kodu elemede kullanılır. */
export interface SeriAdayi {
  aile: KatalogAile
  kategoriKod: string
}

/**
 * Kökün şerit adayları: kategori başına okunan seriler ağaç sırasıyla birleşir, aynı seri tek kez girer. Adı bu dilde boş
 * ve yedek / aksesuar / kasa serileri elenir; kökün kodu `ak` ile başlıyorsa (aksesuar grubu) kökün hiçbir serisi aday olmaz.
 */
export function seriAdaylari(kok: KategoriDugumu, serilerKategoriye: ReadonlyMap<string, readonly KatalogAile[]>, dil: Dil): SeriAdayi[] {
  if (GRUP_ELENEN.test(kok.kod)) return []
  const gorulen = new Set<string>()
  const adaylar: SeriAdayi[] = []
  for (const dugum of torunlar(kok)) {
    for (const aile of serilerKategoriye.get(dugum.id) ?? []) {
      if (gorulen.has(aile.id)) continue
      gorulen.add(aile.id)
      if (dilAdi(aile.ad_tr, aile.ad_en, dil) === null) continue
      if (SERI_ELENEN.test(`${dugum.kod} ${aile.kod}`)) continue
      adaylar.push({ aile, kategoriKod: dugum.kod })
    }
  }
  return adaylar
}

/** Şeritte yer alacak bir model ve ait olduğu seri. */
export interface SecilenUrun {
  aile: KatalogAile
  model: KatalogModelOzet
}

/** Prototip satır 175: yedek parça, aksesuar ve kasa adlı modeller; prototip YALNIZ Türkçe ada bakar (`R.urun[x].a`). */
export const modelElenirMi = (model: KatalogModelOzet): boolean => MODEL_ELENEN.test(model.ad_tr)

const modelUygunMu = (model: KatalogModelOzet, dil: Dil): boolean => dilAdi(model.ad_tr, model.ad_en, dil) !== null && !modelElenirMi(model)

/**
 * `enAz`: şeridin en az kart sayısı (ana sayfa ürün şeridi 3, mahal şeridi 2: prototip `L.length < 3` ve `L.length >= 2`). `kullanilan`: aynı sayfada başka şeritte
 * seçilmiş model kimlikleri (prototip `kul`): bu modeller aday olmaz; çağıran seçileni kümeye ekler.
 */
export interface SeritSecenegi {
  enAz?: number
  kullanilan?: ReadonlySet<string>
  /** Eşit model sayısında seri sırası (seri kodu -> yer); verilmezse Genel sırası. Boş harita: aday sırası kazanır (mekân şeridi sırayı adaylarda kurar). */
  seriSirasi?: ReadonlyMap<string, number>
}

/**
 * Şeridin kartları (prototip `seritSec`): her serinin uygun modelleri fotoğraflı önce (kararlı: okuma sırası, yani SKU, korunur);
 * seriler "ilk uygun modeli fotoğraflı mı" ölçütüyle fotoğraflı önce, eşitte model sayısına göre azalan, o da eşitse prototip sırası (`prototip-sira.ts`,
 * KTL-165; listede yoksa ağaç sırası). Seri içinde fotoğraflı önce, sonra prototipin model sırası.
 * Sonra her seriden sırayla bir model, seri azsa ikinci, üçüncü model; en çok 10. Fotoğrafsız seri ve model atılmaz, sıranın
 * sonunda boş alanı doldurur. Üçten az kart çıkıyorsa `null` (şerit çizilmez).
 *
 * `fotografli`: model fotoğrafı (`foto_turu = 'model'`) olan model kimlikleri (`fotografliModeller` servisi). Fotoğraf ölçütü
 * ELENMİŞ modellere uygulanmaz: kasa, yedek ya da aksesuar adlı fotoğraflı model seriyi öne almaz. Girdiler değişmez.
 */
export function seritUrunleri(
  adaylar: readonly SeriAdayi[],
  modeller: ReadonlyMap<string, readonly KatalogModelOzet[]>,
  dil: Dil,
  fotografli: ReadonlySet<string>,
  secenek: SeritSecenegi = {},
): SecilenUrun[] | null {
  const enAz = secenek.enAz ?? SERIT_KART_EN_AZ
  const kullanilan = secenek.kullanilan
  const seriSirasi = secenek.seriSirasi ?? GENEL_SERI_SIRASI
  const fotoluMu = (model: KatalogModelOzet | undefined): number => (model !== undefined && fotografli.has(model.id) ? 1 : 0)
  const seriler = adaylar
    .map((aday, sira) => {
      const tum = modeller.get(aday.aile.id) ?? []
      // `filter` yeni dizi üretir: `sort` yalnız onu yerinde sıralar, girdi (`tum`) değişmez. Sıralama kararlıdır (okuma sırası korunur).
      const uygun = tum.filter((model) => modelUygunMu(model, dil) && !(kullanilan?.has(model.id) ?? false)).sort((a, b) => fotoluMu(b) - fotoluMu(a) || siraNo(MODEL_SIRASI, a.sku) - siraNo(MODEL_SIRASI, b.sku))
      return { aile: aday.aile, sira, sayi: tum.length, uygun }
    })
    .filter((seri) => seri.uygun.length > 0)
    .sort((a, b) => fotoluMu(b.uygun[0]) - fotoluMu(a.uygun[0]) || b.sayi - a.sayi || siraNo(seriSirasi, a.aile.kod) - siraNo(seriSirasi, b.aile.kod) || a.sira - b.sira)

  const secilen: SecilenUrun[] = []
  for (let tur = 0; secilen.length < SERIT_KART_EN_COK && seriler.some((seri) => seri.uygun[tur] !== undefined); tur++) {
    for (const seri of seriler) {
      const model = seri.uygun[tur]
      if (model !== undefined && secilen.length < SERIT_KART_EN_COK) secilen.push({ aile: seri.aile, model })
    }
  }
  return secilen.length >= enAz ? secilen : null
}

/**
 * Kartın `ProductCardUrun` alt kümesi (ds/listing/ProductCard.tsx:16). Yalnız düz veri: işlev prop'u (`onSeri`) istemci ucunda
 * kurulur. Fiyat, teklif notu ve ana değer alanı bilerek YOKTUR (dosya başı).
 */
export interface UrunKartiUrunu {
  sku: string
  ad: string
  /** Kart adı her dilde (teklif listesi iki dili de saklar, STS-40); o dilde ad yoksa null. */
  adlar: { tr: string | null; en: string | null }
  /** Model sayfasının yolu her dilde (`href` ile aynı kural); o dilde yoksa null. */
  adresler: { tr: string | null; en: string | null }
  seri?: string
  marka?: string
  seriSlug?: string
  gorseller?: string[]
  seriGorseli?: boolean
  /** Ayrıntılı kartın en çok üç satırı; etiket sözlükte `kol.<k>`. Hiç değer yoksa alan yok. */
  degerler?: KartDegeri[]
}

export interface UrunKartiVerisi {
  urun: UrunKartiUrunu
  /** Model sayfası; rota tablosu çözmüyorsa yok. */
  href?: string
  /** Seri sayfası (kartta seri adı bağlantısı); rota tablosu çözmüyorsa yok. */
  seriHref?: string
}

const doluMu = (yol: string | null): yol is string => yol !== null && yol.trim() !== ''

/** Ad marka adıyla başlıyor mu: marka adı tam sözcük olarak baştadır (ardından boşluk, tire ya da hiçbir şey). Marka adları Latindir: karşılaştırma `en` yereliyle. */
function markaylaBaslar(ad: string, marka: string): boolean {
  const a = ad.toLocaleLowerCase('en')
  const b = marka.toLocaleLowerCase('en')
  return a.startsWith(b) && !/^[\p{L}\p{N}]/u.test(a.slice(b.length))
}

/**
 * Başlığa marka ön eki (URN-245): prototip ön eki ad verisinde yazıyorsa gösterir, yeni veride yazmaz; bu yüzden kural kalıcı olarak
 * aile bazında koddadır (ürün verisine yazılmaz) (20 Aralık, 1297 modelde ölçüldü). Vortice ailelerinde var, iki aile hariç; diğer markalarda
 * yalnız dört ailede. Ad markayla başlıyorsa ikinci kez yazılmaz.
 */
const ON_EKSIZ_VORTICE_AILELERI: ReadonlySet<string> = new Set(['vortice-vort-qbk-sal-kc-evo', 'vortice-vorticent-cms-atex'])
const ON_EKLI_DIGER_AILELER: ReadonlySet<string> = new Set([
  'seat-serisi',
  'avens-hiz-anahtarlari',
  'avens-dikdortgen-kanal-radyal',
  'avens-isi-geri-kazanim',
])

function markaOnEkli(ad: string, marka: string | undefined, aileKodu: string): string {
  if (marka === undefined || markaylaBaslar(ad, marka)) return ad
  const onEkli =
    marka.toLocaleLowerCase('en') === 'vortice' ? !ON_EKSIZ_VORTICE_AILELERI.has(aileKodu) : ON_EKLI_DIGER_AILELER.has(aileKodu)
  return onEkli ? `${marka} ${ad}` : ad
}

/**
 * Kartta TEK fotoğraf: modelin ilk fotoğrafı (`foto_turu = 'model'`); yoksa seri fotoğrafı ya da serinin kapağı ve
 * `seriGorseli` işareti ("Seri görseli" etiketi: model fotoğrafı gibi sunulmaz). Hiçbiri yoksa boş liste. Prototipte ana sayfa
 * kartında galeri yoktur (model başına tek görsel: nokta ve üstüne gelince değişme çizilmez).
 */
function kartGorselleri(aile: KatalogAile, gorseller: readonly KatalogModelGorsel[]): { gorseller: string[]; seriGorseli: boolean } {
  const modelFotosu = gorseller.find((g) => g.foto_turu === 'model' && doluMu(g.yol))?.yol.trim()
  if (modelFotosu !== undefined) return { gorseller: [modelFotosu], seriGorseli: false }
  const seriFotosu = gorseller.find((g) => g.foto_turu === 'seri' && doluMu(g.yol))?.yol.trim() ?? (doluMu(aile.kapak_gorsel_yol) ? aile.kapak_gorsel_yol.trim() : null)
  return seriFotosu === null ? { gorseller: [], seriGorseli: false } : { gorseller: [seriFotosu], seriGorseli: true }
}

export interface UrunKartiBaglami {
  dil: Dil
  /** Serinin markasının adı (marka listesinden); bilinmiyorsa kartta marka yok. */
  markaAdi?: string
  /** Serinin kategorisinin bu dildeki adı (`kategoriAdlari`); seri adı türü söylemiyorsa satıra eklenir. */
  kategoriAdi?: string
  /** Modelin galerisi (`katalog_model_gorsel`, okuma sırasıyla). */
  gorseller: readonly KatalogModelGorsel[]
  /** Serinin kategorisinin kart sütunları (`kategoriSutunlari`); yoksa özellik satırı yok. */
  sutunlar?: readonly SutunKodu[]
}

/** Kategori kimliğinden bu dildeki ada; adı boş kategori girmez. */
export function kategoriAdlari(agac: readonly KategoriDugumu[], dil: Dil): Map<string, string> {
  const harita = new Map<string, string>()
  const gez = (dugum: KategoriDugumu): void => {
    const ad = dilAdi(dugum.ad_tr, dugum.ad_en, dil)
    if (ad !== null) harita.set(dugum.id, ad)
    dugum.cocuklar.forEach(gez)
  }
  agac.forEach(gez)
  return harita
}

/** Modelin o dildeki kart adı (marka ön ekli, harf düzeni düzeltilmiş); o dilde ad yoksa null. */
function kartAdi(model: SecilenUrun['model'], dil: Dil, markaAdi: string | undefined, aileKodu: string): string | null {
  const ad = dilAdi(model.ad_tr, model.ad_en, dil)
  return ad === null ? null : adBicim(markaOnEkli(ad, markaAdi, aileKodu), dil)
}

/** Model sayfasının o dildeki yolu; slug ya da rota yoksa null. */
function modelYolu(model: SecilenUrun['model'], dil: Dil): string | null {
  const slug = slugKolonu(model, dil)?.trim() ?? ''
  return slug === '' ? null : (urunlerAdresi(dil, modelAdresParcasi(slug, model.sku), ['urun']) ?? null)
}

/** Seçilen modelden kart verisi (prototip `KT.kart`'ın ProductCard'a verdiği alanlar, fiyatsız). */
export function urunKarti({ aile, model }: SecilenUrun, { dil, markaAdi, kategoriAdi, gorseller, sutunlar = [] }: UrunKartiBaglami): UrunKartiVerisi {
  // Seri satırı serinin uzun adıdır, katalogda nasılsa öyle (marka dâhil); adı türü söylemiyorsa kategori adı eklenir.
  // Prototipten bilinçli fark: Recep kararı 20 Ara.
  const uzunAd = dilAdi(aile.ad_tr, aile.ad_en, dil)
  const seriAdi = uzunAd !== null && kategoriAdi !== undefined && !turYaziyor(uzunAd, dil) ? `${uzunAd} · ${kategoriAdi.replace(/\s*\([^)]*\)/g, '')}` : uzunAd
  const { gorseller: fotolar, seriGorseli } = kartGorselleri(aile, gorseller)
  const urun: UrunKartiUrunu = {
    sku: model.sku,
    ad: kartAdi(model, dil, markaAdi, aile.kod) ?? adBicim(markaOnEkli(model.sku, markaAdi, aile.kod), dil),
    adlar: { tr: kartAdi(model, 'tr', markaAdi, aile.kod), en: kartAdi(model, 'en', markaAdi, aile.kod) },
    adresler: { tr: modelYolu(model, 'tr'), en: modelYolu(model, 'en') },
    gorseller: fotolar,
    seriSlug: aile.kod,
  }
  if (seriAdi !== null) urun.seri = seriAdi
  if (markaAdi !== undefined) urun.marka = markaAdi
  if (seriGorseli) urun.seriGorseli = true
  const degerler = kartDegerleri(model.teknik, sutunlar, dil)
  if (degerler.length > 0) urun.degerler = degerler

  const href = modelYolu(model, dil) ?? undefined
  const seriHref = urunlerAdresi(dil, slugKolonu(aile, dil), ['aile'])
  const kart: UrunKartiVerisi = { urun }
  if (href !== undefined) kart.href = href
  if (seriHref !== undefined) kart.seriHref = seriHref
  return kart
}

export interface MarkaKarosu {
  slug: string
  ad: string
  logo: string
  /** Marka sayfası; rota tablosu çözmüyorsa Markalar kökü (karo yine bağlantıdır, AN-83). */
  href?: string
}

/**
 * Marka ızgarası (prototip satır 198-199): logosu (`logo_yol`, https) ve adı dolu markalar, okuma sırasıyla. Logosu boş marka
 * çizilmez (boş kutu kuralı: karo logosuz çizilemez); hiç marka kalmazsa liste boştur ve bölüm çizilmez. Marka sayfası çözülmezse karo
 * yine çizilir ve bağlantısı Markalar köküne gider (OPS 22 Aralık: hedef çözülmese de çizilir; AN-83).
 */
export function markaKarolari(markalar: readonly KatalogMarka[], dil: Dil): MarkaKarosu[] {
  const karolar: MarkaKarosu[] = []
  for (const m of markalar) {
    const ad = m.ad.trim()
    const logo = m.logo_yol?.trim() ?? ''
    if (ad === '' || !logo.startsWith('https://')) continue
    karolar.push({ slug: m.slug, ad, logo, href: rotaAdresi('marka', m.slug, dil) ?? kokAdresi(MARKALAR_BOLUMU, dil) })
  }
  return karolar
}
