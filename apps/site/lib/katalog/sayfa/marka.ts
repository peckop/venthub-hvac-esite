import type { Dil } from '@/lib/dil'
import { BOLUMLER, rotaAdresi } from '@/lib/rota'
import type { KatalogMarka, KatalogMarkaSerisi } from '@/lib/services/katalog'
import { dilAdi, seriKartlari, type SeriKarti } from './icerik'
import type { SayfaTuru } from './tur'

/**
 * Marka listesi ve marka sayfasının içeriği (URN-202). SAF: DB satırlarını alır, görünen ad, künye ve bağlantı üretir; sayfa
 * bileşeni yalnız çizer. Prototip: Markalar.dc.html (liste) ve Marka.dc.html (kapak + seriler).
 *
 * "Ürünü olan marka" kuralı (eski sitedeki kural, URN-202): listede YALNIZ bu dilde adı dolu ve yayında modeli olan serisi bulunan markalar
 * vardır; ürünsüz marka sayfası açık kalır ama arama motoruna kapalıdır (`noindex`). Seri okuması (`markaSerileri`) yayında modeli olmayan
 * seriyi zaten içermez. Prototip ürünsüz markayı da listeler ("Bu marka için teklif iste"); bu bilinçli bir ayrılıştır (OPS emri).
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

/** Marka listesinin kartı. */
export interface MarkaKarti {
  slug: string
  ad: string
  /** Logo (`logo_yol`); yalnız https adresi geçerlidir. Yoksa alan yazılmaz ve kart ad ile çizilir. */
  logo?: string
  /** Marka sayfası; rota tablosu çözmüyorsa yok. */
  href?: string
  /** Bu dilde adı dolu ve yayında modeli olan seri sayısı (hep 1 ya da daha çok). */
  seriSayisi: number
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
 * Marka listesinin kartları: okuma sırasıyla (`markaListesi`: `sira`, `kod`); adı boş marka ve bu dilde serisi olmayan marka girmez.
 * Marka satırı yayında olmasa bile seri okuması başka markanın kimliğini taşıyamaz: eşleşme `marka_id` ile yapılır.
 */
export function markaKartlari(markalar: readonly KatalogMarka[], seriler: readonly KatalogMarkaSerisi[], dil: Dil): MarkaKarti[] {
  const kartlar: MarkaKarti[] = []
  for (const marka of markalar) {
    const ad = marka.ad.trim()
    if (ad === '') continue
    const seriSayisi = markaSerileri(marka.id, seriler, dil).length
    if (seriSayisi === 0) continue
    const kart: MarkaKarti = { slug: marka.slug, ad, seriSayisi }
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

/** Marka listesinin içeriği: marka satırları ve seri okuması birlikte (ikisi bağımsızdır, birlikte beklenir). Hata yükselir. */
export async function markaListesiIcerigi(dil: Dil, y: MarkaYukleyicileri): Promise<MarkaKarti[]> {
  const [markalar, seriler] = await Promise.all([y.markalar(), y.seriler()])
  return markaKartlari(markalar, seriler, dil)
}

/** Marka sayfasının içeriği; marka bulunamazsa (çözümden sonra kalkmış) `null` (çağıran 404 verir). Hata yükselir. */
export async function markaSayfasiIcerigi(slug: string, dil: Dil, y: MarkaYukleyicileri): Promise<MarkaSayfasi | null> {
  const [marka, seriler] = await Promise.all([y.marka(slug), y.seriler()])
  return marka === null ? null : markaSayfasi(marka, seriler, dil)
}
