import type { Dil } from '@/lib/dil'
import { BOLUMLER, rotaAdresi } from '@/lib/rota'
import type { KatalogMarka, KatalogMarkaSerisi, KategoriDugumu } from '@/lib/services/katalog'
import { dilAdi, type KokGrubu, seriKartlari, type SeriKarti } from './icerik'
import type { SayfaTuru } from './tur'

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
    const ad = markaAdi.get(aile.marka_id)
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
export type KunyeAlani = 'mensei' | 'kurulus' | 'merkez' | 'grup'

export interface KunyeSatiri {
  alan: KunyeAlani
  deger: string
}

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
  kunye: KunyeSatiri[]
  seriler: SeriKarti[]
  dallar: MarkaDali[]
  /** Bu dilde adı dolu, yayında modeli olan en az bir seri var mı? Yoksa sayfa `noindex` ve teklif bilgisi çizer. */
  urunVar: boolean
}

/** Kapakta en çok bu kadar dal çizilir (BrandCover bir sırada en çok 8 dal; prototip `slice(0, 8)`). */
export const KAPAK_DAL_SAYISI = 8

const temiz = (ham: string | null | undefined): string => ham?.trim() ?? ''

/** Resmî site adresi: yalnız http ya da https; başka şema ya da boş değer çizilmez. */
function webAdresi(ham: string | null): string | undefined {
  const adres = temiz(ham)
  return /^https?:\/\//i.test(adres) ? adres : undefined
}

/**
 * KÜNYE KAPALI (OPS, 21 Aralık 2026): menşei, kuruluş, merkez ve grup değerleri resmî kaynakla doğrulanmadı; doğrulanmamış beyan sayfaya
 * yazılmaz. Doğrulama bitince `true` yapılır (kart: URN-202 notu). Mantık ve testler hazırdır, yalnız çıktı kapalıdır.
 */
export const KUNYE_ACIK = false

/**
 * Künye: katalogdaki marka satırından, değeri dolu alanlar (Menşei, Kuruluş, Merkez, Grup). Menşei dile göre kolondur ve başka dilden ödünç
 * alınmaz (prototip: değerin EN'i yoksa satır EN'de çizilmez). Kuruluş yılı sayıdır. Boş değer satır üretmez (boş kutu çizilmez).
 */
export function kunyeSatirlari(marka: KatalogMarka, dil: Dil, acik: boolean = KUNYE_ACIK): KunyeSatiri[] {
  const satirlar: KunyeSatiri[] = []
  if (!acik) return satirlar
  const mensei = temiz(dil === 'tr' ? marka.mensei_tr : marka.mensei_en)
  if (mensei !== '') satirlar.push({ alan: 'mensei', deger: mensei })
  if (marka.kurulus_yili !== null && Number.isFinite(marka.kurulus_yili) && marka.kurulus_yili > 0) {
    satirlar.push({ alan: 'kurulus', deger: String(marka.kurulus_yili) })
  }
  const merkez = temiz(marka.merkez)
  if (merkez !== '') satirlar.push({ alan: 'merkez', deger: merkez })
  const grup = temiz(marka.grup)
  if (grup !== '') satirlar.push({ alan: 'grup', deger: grup })
  return satirlar
}

/**
 * Marka sayfasının içeriği: kapak (ad, logo, künye, resmî site, seri dalları) ve seri kartları. Seriler markanın kendi serileridir
 * (`marka_id`), okuma sırasıyla; adı bu dilde boş seri girmez. Kapak dalları ilk `KAPAK_DAL_SAYISI` seridir (prototip: 3 ürün grubundan az
 * ise seri dalları); gruplara ayırma bu dilimde yoktur.
 */
export function markaSayfasi(marka: KatalogMarka, seriler: readonly KatalogMarkaSerisi[], dil: Dil): MarkaSayfasi {
  const kartlar = seriKartlari(markaSerileri(marka.id, seriler, dil), dil)
  const sayfa: MarkaSayfasi = {
    ad: marka.ad.trim(),
    kunye: kunyeSatirlari(marka, dil),
    seriler: kartlar,
    dallar: kartlar.slice(0, KAPAK_DAL_SAYISI).map((kart) => {
      const dal: MarkaDali = { id: kart.slug, ad: kart.kisaAd ?? kart.ad }
      if (kart.foto !== undefined) dal.foto = kart.foto
      if (kart.href !== undefined) dal.href = kart.href
      return dal
    }),
    urunVar: kartlar.length > 0,
  }
  const logo = logoAdresi(marka.logo_yol)
  if (logo !== undefined) sayfa.logo = logo
  const web = webAdresi(marka.web_url)
  if (web !== undefined) sayfa.web = web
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

/** Marka sayfasının içeriği; marka bulunamazsa (çözümden sonra kalkmış) `null` (çağıran 404 verir). Hata yükselir. */
export async function markaSayfasiIcerigi(slug: string, dil: Dil, y: MarkaYukleyicileri): Promise<MarkaSayfasi | null> {
  const [marka, seriler] = await Promise.all([y.marka(slug), y.seriler()])
  return marka === null ? null : markaSayfasi(marka, seriler, dil)
}
