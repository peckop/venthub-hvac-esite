import type { Dil } from '@/lib/dil'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogKategori, KatalogKategoriSss, KatalogMarka, KatalogModelGorsel, KatalogModelOzet, KatalogUstAile } from '@/lib/services/katalog/tipler'
import { turTekilAdlari } from './anasayfa'
import { galerileriOku } from './galeri-oku'
import { teknikMetni } from './grup'
import { onGecer, type BulucuModeli } from './grup-bulucu'
import { TASLAK_BULUCU_VERISI } from './grup-bulucu-veri'
import { seriKartlari } from './icerik'
import { kategoriSutunlari, sutunSec } from './kart-ozellikleri'
import { seriModelSirala } from './seri-sayfasi'
import { farkTablosu, markaAdi, modelFotosu, turModeli, turOzeti, turSeriGruplari, turSerileri, turSirala, turSss, type TurModeli, type TurSayfasi, type TurUstAilesi } from './tur-sayfasi'

/**
 * URN-317: bu türü hedefleyen her iş için, işin ön süzgecine uyan modellerin SKU'ları (prototip `isUyan(bS, {[türId]:true})`). Hedefi bu tür olmayan iş
 * yazılmaz (sayfa o işi yok sayar, yalnız teknik tercihleri süzer); hiçbir modele uymayan iş de yazılmaz (boş sayfa üretmez).
 */
export function isSkularEkle(turKodu: string, modeller: readonly TurModeli[], bayrak: ReadonlyMap<string, Pick<BulucuModeli, 'a' | 'r' | 'z' | 'u'>>): { isSkular?: Record<string, string[]> } {
  const sonuc: Record<string, string[]> = {}
  for (const is of TASLAK_BULUCU_VERISI.isler) {
    const hedefler = is.hedef.filter(([kod]) => kod === turKodu)
    if (hedefler.length === 0) continue
    const skular = modeller.filter((m) => hedefler.some(([, on]) => onGecer(on, bayrak.get(m.sku) ?? {}))).map((m) => m.sku)
    if (skular.length > 0) sonuc[is.id] = skular
  }
  return Object.keys(sonuc).length === 0 ? {} : { isSkular: sonuc }
}

/** Seri türü galeri satırı (model kimliği + yol): ana sayfa yükleyicisiyle aynı okuma (`seriGorselYollariYukle`). */
export interface TurSeriGorseli {
  model_id: string
  yol: string
}

/**
 * Ürün türü sayfasının okuduğu yükleyiciler. Hepsi MEVCUT önbellekli yükleyicilerdir (`React.cache` + etiketli kalıcı önbellek); yeni DB
 * okuması yoktur: tür serileri, serinin modelleri, SSS, marka ve galeri. Hata yutulmaz (sayfa önbelleğe girmez).
 */
export interface TurYukleyicileri {
  kategori(slug: string, dil: Dil): Promise<KatalogKategori | null>
  kategoriAgaci(): Promise<readonly KategoriDugumu[]>
  kategoriSerileri(kategoriId: string): Promise<readonly KatalogAile[]>
  aileModelleri(aileId: string): Promise<readonly KatalogModelOzet[]>
  markalar(): Promise<readonly KatalogMarka[]>
  kategoriSss(kategoriId: string): Promise<readonly KatalogKategoriSss[]>
  fotografliModeller(): Promise<readonly string[]>
  seriGorselYollari(): Promise<readonly TurSeriGorseli[]>
  modelGorselleri(modelId: string): Promise<readonly KatalogModelGorsel[]>
  /** ALT-460: modellerin galerileri TEK toplu okumayla (tanımlıysa `modelGorselleri` model başına çağrılmaz; bkz. `galeri-oku.ts`). */
  modelGalerileri?(modelIdleri: readonly string[]): Promise<ReadonlyMap<string, readonly KatalogModelGorsel[]>>
  /** ALT-460: serilerin modelleri ve model sıraları TEK toplu okumayla (tanımlıysa `aileModelleri` ve `aileModelSiralari` seri başına çağrılmaz). Modeli olmayan seri haritada yoktur. */
  seriModelleriToplu?(aileIdleri: readonly string[]): Promise<ReadonlyMap<string, { modeller: readonly KatalogModelOzet[]; sira: ReadonlyMap<string, number> }>>
  /** URN-417: serinin model sırası (`katalog_model.sira`, seri sayfasıyla AYNI okuma); yoksa seri içi sıra debi artandır (seri sayfasının sırasız hâli). */
  aileModelSiralari?(aileId: string): Promise<ReadonlyArray<readonly [string, number]>>
  /** Üst aile satırı (kimlikle; URN-281 TR-52/53 seri kartı toplulaştırması). Satır yoksa `null`: seriler tek tek kalır. */
  ustAile(ustAileId: string): Promise<KatalogUstAile | null>
  /** URN-317: seri → uygulama alanı anahtarları (`grup.ts` ile aynı okuma); yoksa `alan:` hedefli işler süzmez. */
  aileAlanKodlari?: () => Promise<ReadonlyMap<string, ReadonlySet<string>>>
}

/**
 * Ürün türü sayfasının içeriği (TR-1…TR-109). Tür bulunamazsa `null`. Serinin modeli olmayan (ya da bu dilde adı boş) seri girmez;
 * modelin adı bu dilde boşsa model girmez (kural 7: başka dilden ödünç alınmaz). Model fotoğrafı: yalnız kendi `model` fotoğrafı olan
 * modellerin galerisi okunur (ana sayfa şeridiyle aynı kalıp); öteki modeller tek taramalı seri galerisinden beslenir.
 */
export async function turSayfasi(slug: string, adres: string, ad: string, dil: Dil, y: TurYukleyicileri): Promise<TurSayfasi | null> {
  const kategori = await y.kategori(slug, dil)
  if (kategori === null) return null
  const [agac, aileler, markalar, sssSatirlari, fotolu, seriGorselleri] = await Promise.all([
    y.kategoriAgaci(),
    y.kategoriSerileri(kategori.id),
    y.markalar(),
    y.kategoriSss(kategori.id),
    y.fotografliModeller(),
    y.seriGorselYollari(),
  ])
  const turTekil = turTekilAdlari(agac, dil)
  const sutunlar = kategoriSutunlari(agac).get(kategori.id) ?? sutunSec(kategori.kod, '', kategori.kart_kolonlari)
  // ALT-460: toplu okuma tanımlıysa tüm serilerin modeli ve sırası TEK okumayla gelir (seri başına iki okuma yerine); sonuç aynıdır.
  const toplu = y.seriModelleriToplu === undefined ? null : await y.seriModelleriToplu(aileler.map((a) => a.id))
  const modelListeleri = await Promise.all(
    aileler.map(async (aile) => {
      if (toplu !== null) {
        const kayit = toplu.get(aile.id)
        return { aile, modeller: kayit?.modeller ?? [], sira: kayit?.sira ?? new Map<string, number>() }
      }
      return {
        aile,
        modeller: await y.aileModelleri(aile.id),
        sira: new Map(y.aileModelSiralari === undefined ? [] : await y.aileModelSiralari(aile.id)),
      }
    }),
  )
  const fotoluKume = new Set(fotolu)
  const kendiFotolu = modelListeleri.flatMap((l) => l.modeller).filter((m) => fotoluKume.has(m.id))
  const galeriler = await galerileriOku(y, kendiFotolu)
  const seriYollari = new Map<string, string[]>()
  for (const g of seriGorselleri) seriYollari.set(g.model_id, [...(seriYollari.get(g.model_id) ?? []), g.yol])

  const alanBaglari = y.aileAlanKodlari === undefined ? new Map<string, ReadonlySet<string>>() : await y.aileAlanKodlari()
  const bayrak = new Map<string, Pick<BulucuModeli, 'a' | 'r' | 'z' | 'u'>>()
  const satirlar: TurModeli[] = []
  const seriKodlari = new Map<string, string>()
  for (const { aile, modeller, sira } of modelListeleri) {
    const kart = seriKartlari([aile], dil)[0]
    if (kart === undefined) continue
    const seri = { slug: kart.slug, kod: aile.kod, ad: kart.kisaAd ?? kart.ad, ...(kart.href === undefined ? {} : { href: kart.href }) }
    const marka = markaAdi(markalar, aile.marka_id)
    const seriSatirlari: TurModeli[] = []
    for (const m of modeller) {
      const foto = modelFotosu(m.sku, galeriler.get(m.id) ?? [], seriYollari.get(m.id) ?? [], kart.foto ?? null)
      const satir = turModeli(m, seri, sutunlar, dil, marka, foto, turTekil.get(aile.kategori_id) ?? turTekil.get(kategori.id))
      if (satir === null) continue
      seriSatirlari.push(satir)
      // İş süzmesi bayrakları (`grup.ts` ile aynı kural): ATEX işareti ya da seri adında atex/radon, kararlı seri kodu, uygulama alanı anahtarları.
      const seriMetni = `${kart.slug} ${kart.ad}`.toLocaleLowerCase('en-US')
      const b: Pick<BulucuModeli, 'a' | 'r' | 'z' | 'u'> = {}
      if (teknikMetni(m.teknik, 'atex_zone') !== null || teknikMetni(m.teknik, 'atex_marking') !== null || seriMetni.includes('atex')) b.a = true
      if (seriMetni.includes('radon')) b.r = true
      if (aile.kod !== '') b.z = aile.kod
      const alanlar = alanBaglari.get(aile.id)
      if (alanlar !== undefined && alanlar.size > 0) b.u = [...alanlar]
      bayrak.set(m.sku, b)
    }
    // Seri içi sıra seri sayfasıyla AYNI (URN-417): `sira` olan önce sıra artan, sırasızlar debi artan; SKU yalnız son eşitlik bozucu (seri sayfası gibi). Sıra kimlikle gelir, SKU'ya çevrilir.
    const skuSirasi = new Map(modeller.flatMap((m) => { const n = sira.get(m.id); return n === undefined ? [] : [[m.sku, n] as const] }))
    satirlar.push(...seriModelSirala(seriSatirlari, skuSirasi))
    if (seriSatirlari.length > 0 && aile.kod !== '') seriKodlari.set(kart.slug, aile.kod)
  }
  const modeller = turSirala(satirlar, seriKodlari)
  const sayilar = new Map<string, number>()
  for (const aile of aileler) {
    const kart = seriKartlari([aile], dil)[0]
    if (kart !== undefined) sayilar.set(aile.id, modeller.filter((m) => m.seriSlug === kart.slug).length)
  }
  const seriler = turSerileri(aileler, sayilar, dil, markalar)
  // TR-52/53: bu türde ikiden çok serisi olan üst ailenin satırı okunur (tek serili üst aile kartı zaten seridir, okuma yok).
  const ustAileOf = new Map<string, string>()
  for (const aile of aileler) {
    const ustId = aile.ust_aile_id
    const kart = ustId === null ? undefined : seriKartlari([aile], dil)[0]
    if (ustId !== null && kart !== undefined) ustAileOf.set(kart.slug, ustId)
  }
  const ustSayim = new Map<string, number>()
  for (const s of seriler) {
    const ustId = ustAileOf.get(s.slug)
    if (ustId !== undefined) ustSayim.set(ustId, (ustSayim.get(ustId) ?? 0) + 1)
  }
  const ustAileler = new Map<string, TurUstAilesi>()
  await Promise.all(
    [...ustSayim].flatMap(([ustId, n]) => (n > 1 ? [ustId] : [])).map(async (ustId) => {
      const satir = await y.ustAile(ustId)
      if (satir === null) return
      const marka = markaAdi(markalar, satir.marka_id)
      ustAileler.set(ustId, { ad: satir.ad, ...(marka === undefined ? {} : { marka }), slug_tr: satir.slug_tr, slug_en: satir.slug_en })
    }),
  )
  const seriGruplari = turSeriGruplari(seriler, ustAileOf, ustAileler, dil)
  const kapak = kategori.gorsel_yol?.trim() ?? ''
  return {
    ad,
    adres,
    modelSayisi: modeller.length,
    seriler,
    seriGruplari,
    modeller,
    sutunlar,
    fark: farkTablosu(seriGruplari, modeller, dil),
    ozet: turOzeti(modeller, dil),
    kapakFoto: kapak !== '' ? kapak : (seriler.find((s) => s.foto !== undefined)?.foto ?? null),
    sss: turSss(sssSatirlari, dil),
    ...isSkularEkle(kategori.kod, modeller, bayrak),
  }
}
