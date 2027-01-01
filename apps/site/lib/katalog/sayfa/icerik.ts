import type { Dil } from '@/lib/dil'
import { modelAdresParcasi } from '@/lib/katalog/model-adresi'
import { BOLUMLER, adresCoz, type RotaTuru } from '@/lib/rota'
import type { KatalogKategoriSayimi, KategoriDugumu } from '@/lib/services/katalog'
import { turSirasiylaDiz } from '@/lib/services/katalog/aile'
import type { KatalogAile, KatalogMarka, KatalogMarkaSerisi, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { sayfaYolu } from './cozum'
import { kasaSerisiMi } from './kasa-iliskisi'
import { seriKaydiOku, seriKisaAdMetni } from './seri-kaydi'
import { eslenmisSeriAdi } from './seri-adi-esleme'

/**
 * Ürünler kökü, kategori ve seri sayfalarının liste içeriği (URN-189 kök + D1 + D2, OPS-754). SAF: DB satırlarını alır,
 * görünen ad ve bağlantı üretir; sayfa bileşeni yalnız çizer.
 *
 * Bağlantı kuralı: adres DB slug'ından kurulur (`/<dil>/<ürünler bölümü>/<slug>`) ama YALNIZ rota tablosu o adresi aynı
 * dilde ve beklenen türde çözüyorsa verilir. Sayfa çözümü yalnız tablodaki adresi tanıdığı için tabloda olmayan adres 404
 * döner; tabloda olmayan kayda bağlantı vermek kullanıcıyı 404'e götürürdü. Bağlantısız kayıt yine listelenir (adı görünür).
 *
 * Ad kuralı (kural 7): o dilin kolonu, kırpılmış; boşsa kayıt bu dilde LİSTEYE GİRMEZ (başka dilden ödünç alınmaz).
 */

/** Ürünler kökünün bu dildeki bölüm adı mı (`urunler` / `products`)? Başka bölüm ya da dil eşleşmesi `false`. */
export function urunlerKokuMu(dil: Dil, bolum: string): boolean {
  return BOLUMLER.urunler[dil] === bolum
}

/** Kaydın bu dildeki adı: kolon kırpılır, boşsa `null`. */
export function dilAdi(tr: string | null, en: string | null, dil: Dil): string | null {
  const ad = (dil === 'tr' ? tr : en)?.trim() ?? ''
  return ad === '' ? null : ad
}

/**
 * Serinin kısa adı: `katalog_aile.kisa_ad_*`, boşsa `seri_kaydi.kisaAd` (canlıda kolon boş, kısa ad seri kaydında; URN-245/SR-14/20/21). Hiçbiri yoksa
 * `null` (çağıran tam ada düşer). Her seri kısa adı bu işlevden okunur ki kart, başlık ve kırıntı aynı adı göstersin.
 */
export function aileKisaAdi(
  aile: Pick<KatalogAile, 'kisa_ad_tr' | 'kisa_ad_en' | 'kisa_ad_kayit'> & { seri_kaydi?: unknown; kod?: string | null },
  dil: Dil,
): string | null {
  // Seri adı eşlemesi (URN-363 ayrımı): kod eşlemede varsa prototip yazımı kazanır; yoksa veri adı aynen (genel dönüşüm yok).
  return eslenmisSeriAdi(aile.kod) ?? aileKisaAdiVeri(aile, dil)
}

/** Eşlemeden ÖNCE, veri adı (UnoPIM yazımı): arama eski yazımla da bulsun diye ayrıca açık (URN-363 ayrımı). Görünen ad için `aileKisaAdi` kullanılır. */
export function aileKisaAdiVeri(
  aile: Pick<KatalogAile, 'kisa_ad_tr' | 'kisa_ad_en' | 'kisa_ad_kayit'> & { seri_kaydi?: unknown },
  dil: Dil,
): string | null {
  // ALT-460: liste satırı ham `seri_kaydi` taşımaz; yedek `kisa_ad_kayit` (= `seri_kaydi.kisaAd`, JSON yolu) alanıdır. Tek seri satırı (tam kolon) `seri_kaydi` verebilir (URN-403).
  return dilAdi(aile.kisa_ad_tr, aile.kisa_ad_en, dil) ?? seriKisaAdMetni(aile.kisa_ad_kayit, dil) ?? seriKaydiOku(aile.seri_kaydi, dil)?.kisaAd ?? null
}

/**
 * Serinin görünen adı, TEK çözücü (URN-244; menü, site haritası, yazı seri bağlantıları ve kart/başlık aynı adı gösterir): önce `kisa_ad_*`, sonra
 * `seri_kaydi.kisaAd` (`kisaAdKaydi`: `{ tr, en }`, tüm kayıt okunmadan), sonra `ad_*`. Hiçbiri yoksa `null` (seri o dilde listeye girmez).
 */
export function seriGorunenAdi(
  seri: { kisa_ad_tr: string | null; kisa_ad_en: string | null; ad_tr: string | null; ad_en: string | null; kod?: string | null },
  kisaAdKaydi: unknown,
  dil: Dil,
): string | null {
  return eslenmisSeriAdi(seri.kod) ?? dilAdi(seri.kisa_ad_tr, seri.kisa_ad_en, dil) ?? seriKisaAdMetni(kisaAdKaydi, dil) ?? dilAdi(seri.ad_tr, seri.ad_en, dil)
}

/**
 * Ürünler bölümündeki bir kaydın bu dildeki adresi; rota tablosu aynı dilde ve beklenen türlerden biriyle çözmüyorsa
 * `undefined`. Boş slug `undefined`.
 */
export function urunlerAdresi(dil: Dil, slug: string | null, turler: readonly RotaTuru[]): string | undefined {
  const temiz = slug?.trim() ?? ''
  if (temiz === '') return undefined
  const yol = sayfaYolu(dil, BOLUMLER.urunler[dil], temiz)
  const hedef = adresCoz(yol)
  if (hedef === null || hedef.dil !== dil || !turler.includes(hedef.tur)) return undefined
  return yol
}

const slugKolonu = (satir: { slug_tr: string | null; slug_en: string | null }, dil: Dil): string | null =>
  dil === 'tr' ? satir.slug_tr : satir.slug_en

/** Kategori kartının alt satırı (alt kategori bağlantısı). */
export interface AltBaglanti {
  ad: string
  href?: string
}

export interface KategoriKarti {
  slug: string
  ad: string
  href?: string
  /** Kart fotoğrafı (`gorsel_yol`); yoksa alan yazılmaz, kart kayıtlı kararla aynı boyda boş fotoğraf alanı çizer. */
  foto?: string
  /** Kartta "n model": düğümün ve (bu dilde adı dolu) altlarının yayındaki model toplamı. Sayım verilmezse alan yazılmaz. */
  modelSayisi?: number
  altlar: AltBaglanti[]
}

/**
 * Kategori başına model sayısı (servis satırlarından). Kural menüdekiyle AYNI (`lib/katalog/menu/menu.ts` `sayiHaritasi`):
 * kimlik başına tek kayıt, aynı kimlik iki kez gelirse ilki geçerlidir; sayı olmayan ya da negatif değer 0'dır. Ayrışırsa
 * kart ile menü aynı grup için farklı sayı yazar.
 */
export function modelSayisiHaritasi(sayimlar: readonly KatalogKategoriSayimi[]): ReadonlyMap<string, number> {
  const harita = new Map<string, number>()
  for (const s of sayimlar) {
    if (harita.has(s.kategori_id)) continue
    harita.set(s.kategori_id, Number.isFinite(s.model_sayisi) ? Math.max(0, s.model_sayisi) : 0)
  }
  return harita
}

/**
 * Düğümün model toplamı: kendi serilerindeki modeller + adı bu dilde dolu altlarının toplamı. Menüdeki tür/grup sayısıyla
 * aynı tanım (`lib/katalog/menu/menu.ts`, prototip `katalog.js` `grup()`): adı boş dal kartta da menüde de görünmez,
 * sayısı da toplama girmez.
 */
function dalToplami(dugum: KategoriDugumu, dil: Dil, sayilar: ReadonlyMap<string, number>): number {
  let toplam = sayilar.get(dugum.id) ?? 0
  for (const cocuk of dugum.cocuklar) {
    if (dilAdi(cocuk.ad_tr, cocuk.ad_en, dil) === null) continue
    toplam += dalToplami(cocuk, dil, sayilar)
  }
  return toplam
}

/** Görsel adresi: kırpılmış, boşsa yok. Dilden bağımsızdır (görsel her dilde aynı). Şema süzgeci bileşende (`guvenliGorselCss`, `MedyaImg`). */
const gorsel = (yol: string | null): string | undefined => {
  const temiz = yol?.trim() ?? ''
  return temiz === '' ? undefined : temiz
}

/**
 * Kategori düğümlerinden kart listesi; adı bu dilde boş düğüm (ve onun altları) girmez. Sıra ağaçtaki sıradır.
 * `sayilar` verilirse kart "n model" taşır (`dalToplami`); verilmezse alan yazılmaz ve kart sayı satırı çizmez.
 */
export function kategoriKartlari(dugumler: readonly KategoriDugumu[], dil: Dil, sayilar?: ReadonlyMap<string, number>): KategoriKarti[] {
  const kartlar: KategoriKarti[] = []
  for (const dugum of dugumler) {
    const ad = dilAdi(dugum.ad_tr, dugum.ad_en, dil)
    if (ad === null) continue
    const altlar: AltBaglanti[] = []
    for (const cocuk of dugum.cocuklar) {
      const altAd = dilAdi(cocuk.ad_tr, cocuk.ad_en, dil)
      if (altAd === null) continue
      const href = urunlerAdresi(dil, slugKolonu(cocuk, dil), ['kategori'])
      altlar.push(href === undefined ? { ad: altAd } : { ad: altAd, href })
    }
    const slug = slugKolonu(dugum, dil) ?? dugum.kod
    const href = urunlerAdresi(dil, slugKolonu(dugum, dil), ['kategori'])
    const kart: KategoriKarti = { slug, ad, altlar }
    if (href !== undefined) kart.href = href
    const foto = gorsel(dugum.gorsel_yol)
    if (foto !== undefined) kart.foto = foto
    if (sayilar !== undefined) kart.modelSayisi = dalToplami(dugum, dil, sayilar)
    kartlar.push(kart)
  }
  return kartlar
}

/** Ürünler kökünde bir seri (yan ağacın seri kademesi): yalnız yayında modeli olan, adı bu dilde dolu seri. */
export interface KokSerisi {
  slug: string
  ad: string
  /** Marka adı (ağaçta seriler marka başlığı altında toplanır); marka satırı okunamadıysa yazılmaz. */
  marka?: string
  href?: string
  foto?: string
  modelSayisi: number
}

/**
 * Yan ağaçtaki seri düğümü (prototip `katalog.js` `agac`: `seri.kart:false` olan kasa serisi tür listesinde YOK, ad `s.kisa || s.ad`): modeli olmayan, adı bu dilde boş
 * ve kasa serisi (`kasaSerisiMi`, ör. AVENS QE-B Kasa: kendi kartı ve ağaç satırı yoktur, üst serinin kasalar bölümündedir) `null`. Görünen ad kısa ad, yoksa tam ad.
 */
function kokSerisi(aile: KatalogMarkaSerisi, dil: Dil, markaAdi: ReadonlyMap<string, string>): KokSerisi | null {
  if (!(aile.model_sayisi > 0) || kasaSerisiMi(aile.kod)) return null
  const [kart] = seriKartlari([aile], dil)
  if (kart === undefined) return null
  const seri: KokSerisi = { slug: kart.slug, ad: kart.kisaAd ?? kart.ad, modelSayisi: aile.model_sayisi }
  const marka = aile.marka_id === null ? undefined : markaAdi.get(aile.marka_id) // KTL-391: markasız seri ağaçta marka başlığı almaz
  if (marka !== undefined && marka !== '') seri.marka = marka
  if (kart.href !== undefined) seri.href = kart.href
  if (kart.foto !== undefined) seri.foto = kart.foto
  return seri
}

/** Ürünler kökünde bir ürün türü (grubun alt kategorisi): ad, adres, fotoğraf, model toplamı ve serileri. */
export interface KokTuru {
  slug: string
  ad: string
  href?: string
  foto?: string
  modelSayisi: number
  seriler: KokSerisi[]
}

/** Ürünler kökünde bir ürün grubu ve türleri (prototip `Urunler.dc.html`: yan ağaç, grup kartı, telefon grup satırı hep bu veriden). */
export interface KokGrubu {
  slug: string
  /** Kök kategorinin `kod`u (menü grup kimliği ile aynı); simge eşlemesi bununla yapılır. Yoksa fan simgesi. */
  kod?: string
  ad: string
  href?: string
  foto?: string
  modelSayisi: number
  turler: KokTuru[]
}

/**
 * Ürünler kökü verisi: kök kategoriler (grup) ve adı bu dilde dolu alt kategorileri (tür). Sıra ağaçtaki sıradır; adı boş düğüm
 * girmez. Model sayıları `kategoriKartlari` ile AYNI tanımdan (`dalToplami`), kart ile ağaç aynı grup için farklı sayı yazmaz.
 */
export function kokGruplari(
  dugumler: readonly KategoriDugumu[],
  dil: Dil,
  sayilar: ReadonlyMap<string, number>,
  seriler: readonly KatalogMarkaSerisi[] = [],
  markalar: readonly KatalogMarka[] = [],
): KokGrubu[] {
  const markaAdi = new Map(markalar.map((m) => [m.id, m.ad.trim()]))
  // Yan ağaçta seriler tür sayfasındaki sırayla (prototip `agac` → `tur()` → `d.aile` sırası = `tur_sira`, KTL-225; menü de aynı): `tur_sira` > 0 önce, 0 sonda, eşitlikte okuma sırası (`sira`, `kod`, `id`).
  const turSirali = turSirasiylaDiz(seriler)
  const gruplar: KokGrubu[] = []
  for (const dugum of dugumler) {
    const ad = dilAdi(dugum.ad_tr, dugum.ad_en, dil)
    if (ad === null) continue
    const turler: KokTuru[] = []
    for (const cocuk of dugum.cocuklar) {
      const turAd = dilAdi(cocuk.ad_tr, cocuk.ad_en, dil)
      if (turAd === null) continue
      const turSerileri: KokSerisi[] = []
      for (const aile of turSirali) {
        // Eşleme aile.kategori_id üzerinden; modeli olmayan seri kaynak yükleyicide zaten yok, yine de sayı 0 ise girmez.
        if (aile.kategori_id !== cocuk.id) continue
        const seri = kokSerisi(aile, dil, markaAdi)
        if (seri !== null) turSerileri.push(seri)
      }
      const tur: KokTuru = { slug: slugKolonu(cocuk, dil) ?? cocuk.kod, ad: turAd, modelSayisi: dalToplami(cocuk, dil, sayilar), seriler: turSerileri }
      const href = urunlerAdresi(dil, slugKolonu(cocuk, dil), ['kategori'])
      if (href !== undefined) tur.href = href
      // Kendi fotoğrafı yoksa ilk serinin kapağı (URN-203 fotoğraf kusuru: kartlar boş kalmasın).
      const foto = gorsel(cocuk.gorsel_yol) ?? turSerileri.find((x) => x.foto !== undefined)?.foto
      if (foto !== undefined) tur.foto = foto
      turler.push(tur)
    }
    // Yaprak kök (alt kategorisi yok, serileri doğrudan köke bağlı, ör. Jet Fanlar): ağaçta ve kartta tek tür satırı kökün kendisidir (GR-22/23).
    const dogrudanSeriler: KokSerisi[] = []
    if (dugum.cocuklar.length === 0) {
      for (const aile of turSirali) {
        if (aile.kategori_id !== dugum.id) continue
        const seri = kokSerisi(aile, dil, markaAdi)
        if (seri !== null) dogrudanSeriler.push(seri)
      }
    }
    const grup: KokGrubu = { slug: slugKolonu(dugum, dil) ?? dugum.kod, kod: dugum.kod, ad, modelSayisi: dalToplami(dugum, dil, sayilar), turler }
    const href = urunlerAdresi(dil, slugKolonu(dugum, dil), ['kategori'])
    if (href !== undefined) grup.href = href
    // Kendi fotoğrafı yoksa ilk türün (o da yoksa ilk serinin) fotoğrafı: Ürünler kökü kartı ve menü aynı kaynağı kullanır (KB-40).
    const foto = gorsel(dugum.gorsel_yol) ?? turler.find((x) => x.foto !== undefined)?.foto ?? dogrudanSeriler.find((x) => x.foto !== undefined)?.foto
    if (foto !== undefined) grup.foto = foto
    if (dogrudanSeriler.length > 0) {
      const tur: KokTuru = { slug: grup.slug, ad, modelSayisi: grup.modelSayisi, seriler: dogrudanSeriler }
      if (grup.href !== undefined) tur.href = grup.href
      if (foto !== undefined) tur.foto = foto
      turler.push(tur)
    }
    gruplar.push(grup)
  }
  return gruplar
}

/** Ağaçta kimliği verilen düğümün çocukları; düğüm yoksa boş liste. */
export function altKategoriler(agac: readonly KategoriDugumu[], kategoriId: string): KategoriDugumu[] {
  for (const dugum of agac) {
    if (dugum.id === kategoriId) return dugum.cocuklar
    const derin = altKategoriler(dugum.cocuklar, kategoriId)
    if (derin.length > 0) return derin
  }
  return []
}

export interface SeriKarti {
  slug: string
  ad: string
  kisaAd?: string
  href?: string
  /** Seri kapak fotoğrafı (`kapak_gorsel_yol`); yoksa alan yazılmaz. */
  foto?: string
  /** Yayındaki model sayısı ("n model"); sayım verilmediyse ya da seri sayımda yoksa alan yazılmaz (uydurma 0 yok). */
  modelSayisi?: number
}

/** Seri satırlarından kart listesi; adı bu dilde boş seri girmez. Bağlantı seri ya da üst aile türüne çözülmelidir. */
export function seriKartlari(aileler: readonly KatalogAile[], dil: Dil, modelSayilari?: ReadonlyMap<string, number>): SeriKarti[] {
  const kartlar: SeriKarti[] = []
  for (const aile of aileler) {
    const ad = dilAdi(aile.ad_tr, aile.ad_en, dil)
    if (ad === null) continue
    const kart: SeriKarti = { slug: slugKolonu(aile, dil) ?? aile.kod, ad }
    const sayi = modelSayilari?.get(aile.id)
    if (sayi !== undefined) kart.modelSayisi = sayi
    const kisaAd = aileKisaAdi(aile, dil)
    if (kisaAd !== null && kisaAd !== ad) kart.kisaAd = kisaAd
    const href = urunlerAdresi(dil, slugKolonu(aile, dil), ['aile'])
    if (href !== undefined) kart.href = href
    const foto = gorsel(aile.kapak_gorsel_yol)
    if (foto !== undefined) kart.foto = foto
    kartlar.push(kart)
  }
  return kartlar
}

export interface ModelBaglantisi {
  sku: string
  ad: string
  href?: string
}

/** Serinin model satırlarından bağlantı listesi (`<slug>-p-<sku>`); adı bu dilde boş model girmez. */
export function modelBaglantilari(modeller: readonly KatalogModelOzet[], dil: Dil): ModelBaglantisi[] {
  const liste: ModelBaglantisi[] = []
  for (const model of modeller) {
    const ad = dilAdi(model.ad_tr, model.ad_en, dil)
    if (ad === null) continue
    const slug = slugKolonu(model, dil)?.trim() ?? ''
    const href = slug === '' ? undefined : urunlerAdresi(dil, modelAdresParcasi(slug, model.sku), ['urun'])
    liste.push(href === undefined ? { sku: model.sku, ad } : { sku: model.sku, ad, href })
  }
  return liste
}
