import type { Dil } from '@/lib/dil'
import { dogrulanmisKunye, type KunyeAlani, markaTanitimi, type MarkaTanitimi } from '@/lib/katalog/icerik/marka-tanitim'
import { BOLUMLER, rotaAdresi } from '@/lib/rota'
import type { KatalogMarka, KatalogMarkaSerisi, KategoriDugumu } from '@/lib/services/katalog'
import { dilAdi, type KokGrubu, seriKartlari, type SeriKarti } from './icerik'
import { markaSerileriniSirala } from './model-sirasi'
import type { SayfaTuru } from './tur'

/** URN-417: marka sayfasında seri sırası: model sayısı azalan, eşitte prototipin mekân sırası (`model-sirasi.ts`), sonra okuma sırası. */
const markaSeriSirasi = (a: KatalogMarkaSerisi): { kod: string; modelSayisi: number } => ({ kod: a.kod, modelSayisi: a.model_sayisi })

/**
 * Marka listesi ve marka sayfasının içeriği (URN-202). SAF: DB satırlarını alır, görünen ad, künye ve bağlantı üretir; sayfa
 * bileşeni yalnız çizer. Prototip: Markalar.dc.html (liste) ve Marka.dc.html (kapak + seriler).
 *
 * Liste prototipteki gibi yayındaki TÜM markaları çizer (OPS 21 Aralık: ürünsüz marka da, Flexiva görselsiz ve çipsiz kart); ürünsüz marka
 * sayfası açık kalır ama arama motoruna kapalıdır (`noindex`). Seri okuması (`markaSerileri`) yayında modeli olmayan seriyi zaten içermez.
 *
 * Bağlantı kuralı: marka sayfası adresi `rotaAdresi('marka', slug, dil)`dir (rota tablosunda yoksa bağlantı verilmez, kart yine çizilir);
 * seri bağlantıları `icerik.ts` `seriKartlari` ile kurulur (tabloda olmayan seri adresi bağlantısız kalır, elle adres yazılmaz).
 */

/** Marka listesinin bölüm adı mı (`markalar` / `brands`)? Başka bölüm ya da dil eşleşmesi `false`. */
export function markalarKokuMu(dil: Dil, bolum: string): boolean {
  return BOLUMLER.markalar[dil] === bolum
}

/** Çözülen sayfa türü marka mı? (Sayfa dosyasında dize sabiti taşımamak için: kaynak bekçisi sayfada yalnız rota durumu adlarına izin verir.) */
export function markaTuruMu(tur: SayfaTuru): boolean {
  return tur === 'marka'
}

/** Marka kartının ürün görseli (seri kapağı); alt metin serinin görünen adıdır. */
export interface MarkaGorseli {
  src: string
  ad: string
}

/** Marka kartının kategori çipi (ürün grubu); hedef rota tablosu çözmüyorsa yok. */
export interface MarkaKategorisi {
  ad: string
  /** Grubun kök kategori kodu; çipin simgesi bundan seçilir (prototip `grupIkon`). Yoksa fan simgesi. */
  kod?: string
  href?: string
}

/** Kartta en çok bu kadar ürün görseli çizilir (prototip Markalar.dc: üçlü kare şerit). */
export const KART_GORSEL_SAYISI = 3

/**
 * Marka listesinin kartı (prototip Markalar.dc: logo şeridi, üçlü ürün görseli şeridi, kategori çipleri, "Markayı incele →"). Ürünsüz marka da
 * listelenir: görselsiz ve çipsiz kart (prototipte Flexiva).
 */
export interface MarkaKarti {
  slug: string
  ad: string
  /** Logo (`logo_yol`); yalnız https adresi geçerlidir. Yoksa alan yazılmaz ve kart ad ile çizilir. */
  logo?: string
  /** Marka sayfası; rota tablosu çözmüyorsa yok. */
  href?: string
  /** Bu dilde adı dolu, yayında modeli olan en az bir seri var mı? Yoksa kart bilgi cümlesi ve teklif bağlantısı çizer (prototip: Flexiva). */
  urunVar: boolean
  /** En çok modeli olan serilerin kapak görselleri, en çok `KART_GORSEL_SAYISI` tane (kapağı olmayan seri atlanır; MK-9). Ürünsüz markada boş. */
  gorseller: MarkaGorseli[]
  /** Markanın serilerinin bulunduğu ürün grupları (ağaç sırasıyla). Ürünsüz markada boş. */
  kategoriler: MarkaKategorisi[]
}

/** Bu markanın, bu dilde adı dolu serileri (yayında modeli olmayan seri `markaSerileri`nde yoktur). Sıra okuma sırasıdır. */
function markaSerileri(markaId: string, seriler: readonly KatalogMarkaSerisi[], dil: Dil): KatalogMarkaSerisi[] {
  return seriler.filter((s) => s.marka_id === markaId && dilAdi(s.ad_tr, s.ad_en, dil) !== null)
}

/** Logo: kırpılmış, yalnız https; diğeri yok sayılır (şema süzgeci bileşendedir, burada yalnız boş değer çizilmesin). */
function logoAdresi(ham: string | null): string | undefined {
  const logo = ham?.trim() ?? ''
  return logo.startsWith('https://') ? logo : undefined
}

/**
 * Ürün grubu başına, altında (kökün kendisi, türleri ve daha derin düğümler) bu dilde adı dolu, yayında modeli olan serisi bulunan marka adları
 * (MK-10). Anahtar grup adresi parçasıdır (`kokGruplari` grup slug'ı: `slug_<dil>`, yoksa `kod`). Neden ayrı: "grup-tur" kökleri (Duman Egzoz, Nem Alma,
 * Korozyona Dayanıklı Fanlar) çocuksuzdur ve seri doğrudan kök düğüme bağlıdır; `kokGruplari`nın tür düzeyi eşlemesi bu serileri görmez. Yeni okuma yok:
 * ağaç ve seri okuması sayfada zaten önbellekli yüklenir. Marka adı `kokGruplari` ile aynı kaynaktan gelir (marka satırı, kırpılmış ad).
 */
export function grupMarkalari(
  agac: readonly KategoriDugumu[],
  seriler: readonly KatalogMarkaSerisi[],
  markalar: readonly KatalogMarka[],
  dil: Dil,
): Map<string, Set<string>> {
  const markaAdi = new Map(markalar.map((m) => [m.id, m.ad.trim()]))
  const kategoriMarkalari = new Map<string, Set<string>>()
  for (const aile of seriler) {
    if (!(aile.model_sayisi > 0) || dilAdi(aile.ad_tr, aile.ad_en, dil) === null) continue
    const ad = aile.marka_id === null ? undefined : markaAdi.get(aile.marka_id) // KTL-391: markasız seri hiçbir marka çipine girmez
    if (ad === undefined || ad === '') continue
    const set = kategoriMarkalari.get(aile.kategori_id) ?? new Set<string>()
    set.add(ad)
    kategoriMarkalari.set(aile.kategori_id, set)
  }
  const topla = (dugum: KategoriDugumu, hedef: Set<string>): void => {
    for (const ad of kategoriMarkalari.get(dugum.id) ?? []) hedef.add(ad)
    for (const cocuk of dugum.cocuklar) topla(cocuk, hedef)
  }
  const sonuc = new Map<string, Set<string>>()
  for (const dugum of agac) {
    const slug = (dil === 'tr' ? dugum.slug_tr : dugum.slug_en) ?? dugum.kod
    const hedef = new Set<string>()
    topla(dugum, hedef)
    sonuc.set(slug, hedef)
  }
  return sonuc
}

/**
 * Markanın serilerinin bulunduğu ürün grupları: ağaç sırası. `eslesme` (`grupMarkalari`) verilirse grubun altında marka serisi varsa çip olur;
 * verilmezse eski kural (tür seviyesi; `kokGruplari` seriye marka adını yazar).
 */
function markaKategorileri(ad: string, gruplar: readonly KokGrubu[], eslesme?: ReadonlyMap<string, ReadonlySet<string>>): MarkaKategorisi[] {
  const kategoriler: MarkaKategorisi[] = []
  for (const grup of gruplar) {
    const eslesti = eslesme === undefined ? grup.turler.some((tur) => tur.seriler.some((seri) => seri.marka === ad)) : eslesme.get(grup.slug)?.has(ad) === true
    if (!eslesti) continue
    const kategori: MarkaKategorisi = { ad: grup.ad }
    if (grup.kod !== undefined) kategori.kod = grup.kod
    // Hedef: grup sayfasında bu markaya süzülmüş "Tüm modeller" (MK-10; grup sayfası `?marka=<ad>` okur, listeye iner).
    if (grup.href !== undefined) kategori.href = `${grup.href}?marka=${encodeURIComponent(ad)}#k-modeller`
    kategoriler.push(kategori)
  }
  return kategoriler
}

/**
 * Marka listesinin kartları: okuma sırasıyla (`markaListesi`: `sira`, `kod`); adı boş marka girmez. Ürünsüz marka da girer (prototip: Flexiva
 * görselsiz ve çipsiz kart; OPS 21 Aralık: "ürünsüz marka da çizilir"); marka sayfası yine `noindex`tir. Marka satırı yayında olmasa bile seri
 * okuması başka markanın kimliğini taşıyamaz: eşleşme `marka_id` ile yapılır. Kategori çipleri `gruplar` (ürünler kökünün grupları) üzerinden
 * çıkar: yeni okuma yoktur.
 */
export function markaKartlari(
  markalar: readonly KatalogMarka[],
  seriler: readonly KatalogMarkaSerisi[],
  dil: Dil,
  gruplar: readonly KokGrubu[] = [],
  eslesme?: ReadonlyMap<string, ReadonlySet<string>>,
): MarkaKarti[] {
  const kartlar: MarkaKarti[] = []
  for (const marka of markalar) {
    const ad = marka.ad.trim()
    if (ad === '') continue
    const markaninSerileri = markaSerileri(marka.id, seriler, dil)
    const seriSayisi = markaninSerileri.length
    // MK-9: en çok modeli olan en çok üç seri (model sayısı azalan; eşitte okuma sırası), kapağı olanlar.
    const enCokModelli = markaninSerileri.map((s, sira) => ({ s, sira })).sort((a, b) => b.s.model_sayisi - a.s.model_sayisi || a.sira - b.sira)
    const gorseller: MarkaGorseli[] = []
    for (const { s } of enCokModelli) {
      if (gorseller.length >= KART_GORSEL_SAYISI) break
      const [kart] = seriKartlari([s], dil)
      if (kart?.foto !== undefined) gorseller.push({ src: kart.foto, ad: kart.ad })
    }
    const kart: MarkaKarti = { slug: marka.slug, ad, urunVar: seriSayisi > 0, gorseller, kategoriler: seriSayisi === 0 ? [] : markaKategorileri(ad, gruplar, eslesme) }
    const logo = logoAdresi(marka.logo_yol)
    if (logo !== undefined) kart.logo = logo
    const href = rotaAdresi('marka', marka.slug, dil)
    if (href !== null) kart.href = href
    kartlar.push(kart)
  }
  return kartlar
}

/** Künye satırının alanı; etiketi sözlükten çizen taraf seçer (`ds.marka-mensei`, `-kurulus`, `-merkez`, `-grup`). */
export type { KunyeAlani }

export interface KunyeSatiri {
  alan: KunyeAlani
  deger: string
  /** Değerin resmî kaynak adresi (KTL-204 7.1); kaynaksız satır üretilmez. */
  kaynak: string
}

/** Marka sayfasında bir ürün grubu (kök kategori): grubun serileri model sayısı azalan sıradadır. `id` sayfa içi bağlantı hedefidir (`mrk-g-<kök>`). */
export interface MarkaGrubu {
  id: string
  ad: string
  seriler: SeriKarti[]
  /** Grubun fotoğraflı ilk serisinin kapağı (kapak dalı fotoğrafı). */
  foto?: string
}

/** Marka tanıtımı bölümü ("Kimdir?"): kapak cümlesi çıkarıldıktan sonra kalan paragraflar ve kilometre taşları. */
export type MarkaHikayesi = MarkaTanitimi

/** Kapağın seri dalı (BrandCover): en çok `KAPAK_DAL_SAYISI` seri; kısa ad varsa o yazılır. */
export interface MarkaDali {
  id: string
  ad: string
  foto?: string
  href?: string
}

export interface MarkaSayfasi {
  ad: string
  logo?: string
  /** Resmî site (`web_url`, http ya da https); yoksa alan yazılmaz. */
  web?: string
  /** Kapak tanıtım cümlesi: tanıtım verisinin ilk paragrafı (kaynaklı); veri yoksa yazılmaz. */
  cumle?: string
  /** "Kimdir?" bölümü; kaynaklı paragraf ya da kilometre yoksa yazılmaz (bölüm çizilmez). */
  hikaye?: MarkaHikayesi
  kunye: KunyeSatiri[]
  seriler: SeriKarti[]
  /** Ürün gruplarına göre seriler (ağaç sırası); ağaç verilmediyse boş. */
  gruplar: MarkaGrubu[]
  /** Hiçbir adlı kök gruba bağlanamayan seriler (okuma sırası); başlıksız ızgarada çizilir. */
  grupsuz: SeriKarti[]
  dallar: MarkaDali[]
  /** Bu dilde adı dolu, yayında modeli olan en az bir seri var mı? Yoksa sayfa `noindex` ve teklif bilgisi çizer. */
  urunVar: boolean
}

/** Seri dalı kipinde (3'ten az ürün grubu) kapakta en çok bu kadar seri dalı çizilir (prototip `slice(0, 8)`). */
export const KAPAK_DAL_SAYISI = 8

/** Grup dalı kipinde (en az 3 ürün grubu) kapakta en çok bu kadar grup dalı çizilir (MRK-12: BrandCover 9 dalı 5 + 4 iki sıraya böler). */
export const KAPAK_GRUP_DAL_SAYISI = 9

/** Kapakta her ürün grubu bir dal olur; bundan az grup varsa kapak seri dallarına döner (şartname MRK-12). */
export const GRUP_DALI_ESIGI = 3

const temiz = (ham: string | null | undefined): string => ham?.trim() ?? ''

/** Resmî site adresi: yalnız http ya da https; başka şema ya da boş değer çizilmez. */
function webAdresi(ham: string | null): string | undefined {
  const adres = temiz(ham)
  return /^https?:\/\//i.test(adres) ? adres : undefined
}

/**
 * KÜNYE AÇIK (OPS ek kararı, 22 Aralık 2026): menşei, kuruluş, merkez ve grup satırları sayfada görünür, ama YALNIZ resmî kaynakla doğrulanmış
 * değerlerle (KTL-204 bölüm 7.1; veri `lib/katalog/icerik/marka-tanitim.json`, kaynak adresi zorunlu). Katalogdaki marka satırı künyeye
 * KAYNAK OLMAZ: canlı satırda doğrulanmamış değer olabilir (ör. SEAT kuruluş 1968) ve doğrulanmamış beyan yazılmaz.
 */
export const KUNYE_ACIK = true

/**
 * Künye: doğrulanmış kayıttan (menşei, kuruluş, merkez, grup sırasıyla), bu dildeki değerle. Doğrulanmamış alan satır üretmez (prototipin boş hâli:
 * satır çizilmez); kaydı olmayan marka künyesizdir. `acik` kapalıysa hiçbir satır çıkmaz.
 */
export function kunyeSatirlari(marka: Pick<KatalogMarka, 'slug'>, dil: Dil, acik: boolean = KUNYE_ACIK): KunyeSatiri[] {
  if (!acik) return []
  return dogrulanmisKunye(marka.slug, dil).map((s) => ({ alan: s.alan, deger: s.deger, kaynak: s.kaynak }))
}

/** Kategori kimliği -> bağlı olduğu kök kategori (ağaçta kendisi dahil). */
function kokHaritasi(agac: readonly KategoriDugumu[]): Map<string, KategoriDugumu> {
  const harita = new Map<string, KategoriDugumu>()
  const dola = (dugum: KategoriDugumu, kok: KategoriDugumu): void => {
    harita.set(dugum.id, kok)
    for (const cocuk of dugum.cocuklar) dola(cocuk, kok)
  }
  for (const kok of agac) dola(kok, kok)
  return harita
}

/**
 * Serileri kök ürün grubuna böler (MRK-36..49): grup sırası ağaç sırasıdır, grup içinde model sayısı azalan (eşitte okuma sırası). Adı bu dilde
 * boş kök grup başlık olamaz: serileri `grupsuz`a düşer (seri kaybolmaz). Grubun fotoğrafı fotoğraflı ilk serisinindir.
 */
function serileriGrupla(
  aileler: readonly KatalogMarkaSerisi[],
  agac: readonly KategoriDugumu[],
  dil: Dil,
): { gruplar: MarkaGrubu[]; grupsuz: SeriKarti[] } {
  const sayilar = new Map(aileler.map((a) => [a.id, a.model_sayisi] as const))
  const kokler = kokHaritasi(agac)
  const grupAilesi = new Map<string, KatalogMarkaSerisi[]>()
  const sahipsiz: KatalogMarkaSerisi[] = []
  for (const aile of aileler) {
    const kok = kokler.get(aile.kategori_id)
    if (kok === undefined || dilAdi(kok.ad_tr, kok.ad_en, dil) === null) {
      sahipsiz.push(aile)
      continue
    }
    const liste = grupAilesi.get(kok.id) ?? []
    liste.push(aile)
    grupAilesi.set(kok.id, liste)
  }
  const gruplar: MarkaGrubu[] = []
  for (const kok of agac) {
    const ad = dilAdi(kok.ad_tr, kok.ad_en, dil)
    const liste = grupAilesi.get(kok.id)
    if (ad === null || liste === undefined) continue
    const sirali = markaSerileriniSirala(liste, markaSeriSirasi)
    const kartlar = seriKartlari(sirali, dil, sayilar)
    const slug = (dil === 'tr' ? kok.slug_tr : kok.slug_en) ?? kok.kod
    const grup: MarkaGrubu = { id: `mrk-g-${slug}`, ad, seriler: kartlar }
    const foto = kartlar.find((k) => k.foto !== undefined)?.foto
    if (foto !== undefined) grup.foto = foto
    if (kartlar.length > 0) gruplar.push(grup)
  }
  return { gruplar, grupsuz: seriKartlari(sahipsiz, dil, sayilar) }
}

/** Kapak dalı: en az `GRUP_DALI_ESIGI` ürün grubu varsa her grup bir dal (sayfa içi bağlantı, en çok `KAPAK_GRUP_DAL_SAYISI`), yoksa ilk `KAPAK_DAL_SAYISI` seri. */
function kapakDallari(gruplar: readonly MarkaGrubu[], kartlar: readonly SeriKarti[]): MarkaDali[] {
  if (gruplar.length >= GRUP_DALI_ESIGI) {
    return gruplar.slice(0, KAPAK_GRUP_DAL_SAYISI).map((grup) => {
      // href yazılmaz: kapak `#<id>` sayfa içi bağlantısını kendisi kurar.
      const dal: MarkaDali = { id: grup.id, ad: grup.ad }
      if (grup.foto !== undefined) dal.foto = grup.foto
      return dal
    })
  }
  return kartlar.slice(0, KAPAK_DAL_SAYISI).map((kart) => {
    const dal: MarkaDali = { id: kart.slug, ad: kart.kisaAd ?? kart.ad }
    if (kart.foto !== undefined) dal.foto = kart.foto
    if (kart.href !== undefined) dal.href = kart.href
    return dal
  })
}

/**
 * Marka sayfasının içeriği: kapak (ad, logo, tanıtım cümlesi, künye, resmî site, dallar), "Kimdir?" bölümü ve gruplanmış seri kartları. Seriler markanın
 * kendi serileridir (`marka_id`), adı bu dilde boş seri girmez; `agac` (ürünler kökünün önbellekli kategori ağacı, yeni okuma değil) verilirse seriler
 * kök ürün grubuna bölünür. Kart model sayısı serinin yayındaki model sayısıdır (`model_sayisi`), koda sabit sayı yazılmaz.
 */
export function markaSayfasi(marka: KatalogMarka, seriler: readonly KatalogMarkaSerisi[], dil: Dil, agac: readonly KategoriDugumu[] = []): MarkaSayfasi {
  const aileler = markaSerileri(marka.id, seriler, dil)
  const sayilar = new Map(aileler.map((a) => [a.id, a.model_sayisi] as const))
  const kartlar = seriKartlari(aileler, dil, sayilar)
  const { gruplar, grupsuz } = serileriGrupla(aileler, agac, dil)
  const sayfa: MarkaSayfasi = {
    ad: marka.ad.trim(),
    kunye: kunyeSatirlari(marka, dil),
    seriler: kartlar,
    gruplar,
    grupsuz,
    // MRK-12/13: kapak dalları model sayısına göre azalan (eşitte okuma sırası), grup içi sıralamayla aynı kural (GENEL seri sırası: prototip Marka.dc.html:54-61).
    dallar: kapakDallari(
      gruplar,
      seriKartlari(markaSerileriniSirala(aileler, markaSeriSirasi), dil, sayilar),
    ),
    urunVar: kartlar.length > 0,
  }
  const logo = logoAdresi(marka.logo_yol)
  if (logo !== undefined) sayfa.logo = logo
  const web = webAdresi(marka.web_url)
  if (web !== undefined) sayfa.web = web
  const tanitim = markaTanitimi(marka.slug, dil)
  if (tanitim !== null) {
    const [ilk, ...kalan] = tanitim.paragraf
    if (ilk !== undefined) sayfa.cumle = ilk.m
    if (kalan.length > 0 || tanitim.kilometre.length > 0) sayfa.hikaye = { baslik: tanitim.baslik, paragraf: kalan, kilometre: tanitim.kilometre }
  }
  return sayfa
}

/**
 * Marka sayfasının arama motoru kararı: ürünü olmayan marka `noindex` (bağlantılar izlenir). Ürünü olan markada `robots` yazılmaz (varsayılan).
 */
export function markaRobots(urunVar: boolean): { index: false; follow: true } | undefined {
  return urunVar ? undefined : { index: false, follow: true }
}

/**
 * Marka listesi ve marka sayfasının okuduğu yükleyiciler (URN-202); çözüm katmanıyla aynı kalıp: DI ile bağlanır, testte sahtelenir,
 * gerçek bağlama `yukleyiciler.ts`. Hepsi hatayı aynen yükseltir (yutulmaz); sayfa hata verir ve önbelleğe girmez.
 */
export interface MarkaYukleyicileri {
  markalar(): Promise<readonly KatalogMarka[]>
  marka(slug: string): Promise<KatalogMarka | null>
  seriler(): Promise<readonly KatalogMarkaSerisi[]>
}

/**
 * Marka listesinin içeriği: marka satırları ve seri okuması birlikte (ikisi bağımsızdır, birlikte beklenir). `gruplar` ürünler kökünün
 * grupları (kategori çipleri için; çağıran ağaç okumasıyla kurar), verilmezse çip çıkmaz. Hata yükselir.
 */
export async function markaListesiIcerigi(
  dil: Dil,
  y: MarkaYukleyicileri,
  gruplar: readonly KokGrubu[] = [],
  eslesme?: ReadonlyMap<string, ReadonlySet<string>>,
): Promise<MarkaKarti[]> {
  const [markalar, seriler] = await Promise.all([y.markalar(), y.seriler()])
  return markaKartlari(markalar, seriler, dil, gruplar, eslesme)
}

/**
 * Marka sayfasının içeriği; marka bulunamazsa (çözümden sonra kalkmış) `null` (çağıran 404 verir). Hata yükselir. `agac`: ürünler kökünün
 * önbellekli kategori ağacı (serileri ürün grubuna bölmek için; çağıran ağaç okumasını kendi yükleyicisinden verir, verilmezse seriler gruplanmaz).
 */
export async function markaSayfasiIcerigi(slug: string, dil: Dil, y: MarkaYukleyicileri, agac: () => Promise<readonly KategoriDugumu[]> = async () => []): Promise<MarkaSayfasi | null> {
  const [marka, seriler, dugumler] = await Promise.all([y.marka(slug), y.seriler(), agac()])
  return marka === null ? null : markaSayfasi(marka, seriler, dil, dugumler)
}
