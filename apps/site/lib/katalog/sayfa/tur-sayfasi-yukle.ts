import type { Dil } from '@/lib/dil'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogKategori, KatalogKategoriSss, KatalogMarka, KatalogModelGorsel, KatalogModelOzet, KatalogUstAile } from '@/lib/services/katalog/tipler'
import { seriKartlari } from './icerik'
import { kategoriSutunlari, sutunSec } from './kart-ozellikleri'
import { farkTablosu, markaAdi, modelFotosu, turModeli, turOzeti, turSeriGruplari, turSerileri, turSirala, turSss, type TurModeli, type TurSayfasi, type TurUstAilesi } from './tur-sayfasi'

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
  /** Üst aile satırı (kimlikle; URN-281 TR-52/53 seri kartı toplulaştırması). Satır yoksa `null`: seriler tek tek kalır. */
  ustAile(ustAileId: string): Promise<KatalogUstAile | null>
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
  const sutunlar = kategoriSutunlari(agac).get(kategori.id) ?? sutunSec(kategori.kod, '', kategori.kart_kolonlari)
  const modelListeleri = await Promise.all(aileler.map(async (aile) => ({ aile, modeller: await y.aileModelleri(aile.id) })))
  const fotoluKume = new Set(fotolu)
  const kendiFotolu = modelListeleri.flatMap((l) => l.modeller).filter((m) => fotoluKume.has(m.id))
  const galeriler = new Map<string, readonly KatalogModelGorsel[]>(await Promise.all(kendiFotolu.map(async (m): Promise<[string, readonly KatalogModelGorsel[]]> => [m.id, await y.modelGorselleri(m.id)])))
  const seriYollari = new Map<string, string[]>()
  for (const g of seriGorselleri) seriYollari.set(g.model_id, [...(seriYollari.get(g.model_id) ?? []), g.yol])

  const satirlar: TurModeli[] = []
  for (const { aile, modeller } of modelListeleri) {
    const kart = seriKartlari([aile], dil)[0]
    if (kart === undefined) continue
    const seri = { slug: kart.slug, kod: aile.kod, ad: kart.kisaAd ?? kart.ad, ...(kart.href === undefined ? {} : { href: kart.href }) }
    const marka = markaAdi(markalar, aile.marka_id)
    for (const m of modeller) {
      const foto = modelFotosu(m.sku, galeriler.get(m.id) ?? [], seriYollari.get(m.id) ?? [], kart.foto ?? null)
      const satir = turModeli(m, seri, sutunlar, dil, marka, foto)
      if (satir !== null) satirlar.push(satir)
    }
  }
  const modeller = turSirala(satirlar)
  const sayilar = new Map<string, number>()
  for (const aile of aileler) {
    const kart = seriKartlari([aile], dil)[0]
    if (kart !== undefined) sayilar.set(aile.id, modeller.filter((m) => m.seriSlug === kart.slug).length)
  }
  const seriler = turSerileri(aileler, sayilar, dil)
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
  }
}
