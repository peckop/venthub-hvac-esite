import type { Dil } from '@/lib/dil'
import type { KategoriDugumu, KatalogKategoriSayimi } from '@/lib/services/katalog'
import type {
  KatalogAile,
  KatalogAileUygulama,
  KatalogBolumKalemi,
  KatalogMahal,
  KatalogMahalParcasi,
  KatalogMarka,
  KatalogModelGorsel,
  KatalogModelOzet,
  KatalogRehber,
  KatalogRehberAile,
  KatalogUygulamaAlani,
  KatalogUygulamaBolumu,
} from '@/lib/services/katalog/tipler'
import {
  anaKategoriAdaylari,
  markaKarolari,
  seriAdaylari,
  seritUrunleri,
  torunlar,
  kategoriAdlari,
  urunKarti,
  type MarkaKarosu,
  type UrunKartiVerisi,
} from './anasayfa'
import { bantModelleri, seritFotograflilari, type SeriGorseli } from './anasayfa-bant'
import { mahalDunyasiOku, mahalVerisi, type MahalSayfaVerisi } from './anasayfa-mahal'
import { rehberVerisi, type RehberKarti } from './anasayfa-rehber'
import { kategoriAdresiYedekli } from './anasayfa-adres'
import { dilAdi } from './icerik'
import { kategoriSutunlari, type SutunKodu } from './kart-ozellikleri'

/**
 * Ana sayfa verisinin okunması (URN-212). Çözüm ve liste katmanlarıyla aynı kalıp: yükleyiciler DI ile bağlanır, testte sahtelenir;
 * gerçek bağlama `anasayfa-yukleyiciler.ts`. Hepsi `React.cache` + kalıcı önbellek sarmalıdır (URN-193); hata YUTULMAZ (ISR
 * yenilemesi düşerse son iyi sayfa korunur). Fiyat yükleyicisi içe alınmaz: ana sayfa fiyat yüzeyi değildir.
 */
export interface AnaSayfaYukleyicileri {
  kategoriAgaci(): Promise<readonly KategoriDugumu[]>
  kategoriSerileri(kategoriId: string): Promise<readonly KatalogAile[]>
  aileModelleri(aileId: string): Promise<readonly KatalogModelOzet[]>
  modelGorselleri(modelId: string): Promise<readonly KatalogModelGorsel[]>
  /** Model fotoğrafı olan model kimlikleri (tüm katalog, tek okuma): şerit seçiminde "fotoğraflı seri ve model önce" kuralı. */
  fotografliModeller(): Promise<readonly string[]>
  /** Seri türündeki galeri satırları: SKU adlı olanlar şerit seçiminde modelin fotoğrafı sayılır (prototip `fV`). */
  seriGorselYollari(): Promise<readonly SeriGorseli[]>
  markaListesi(): Promise<readonly KatalogMarka[]>
  /** Kategori başına yayındaki model sayısı: kimlik bandının "n modelini" sayısı (toplam). */
  modelSayilari(): Promise<readonly KatalogKategoriSayimi[]>
  /** Mahal seçimi (D3): mahal, parça, bölüm, kalem, alan, seri etiketi ve tüm seriler. */
  mahalListesi(): Promise<readonly KatalogMahal[]>
  mahalParcalari(): Promise<readonly KatalogMahalParcasi[]>
  uygulamaBolumleri(): Promise<readonly KatalogUygulamaBolumu[]>
  bolumKalemleri(): Promise<readonly KatalogBolumKalemi[]>
  uygulamaAlanlari(): Promise<readonly KatalogUygulamaAlani[]>
  aileUygulamaEtiketleri(): Promise<readonly KatalogAileUygulama[]>
  yayindakiSeriler(): Promise<readonly KatalogAile[]>
  /** Bilgi Merkezi (D4): yayındaki rehber yazıları ve yazı ↔ seri bağları (kart fotoğrafı). */
  rehberListesi(): Promise<readonly KatalogRehber[]>
  rehberAileBaglari(): Promise<readonly KatalogRehberAile[]>
}

/** Bir ürün şeridi: kök kategori başlığı, "Tümü" bağlantısı ve kartlar. */
export interface UrunSeridiVerisi {
  /** DOM kimliği: `as-g-<kategori kodu>` (prototip `as-g-<grup>`). */
  id: string
  kod: string
  ad: string
  /** "Tümü →" hedefi (her zaman var: tablo adresi, yoksa slug'dan kurulan adres, yoksa Ürünler kökü; `anasayfa-adres.ts`). */
  href: string
  kartlar: UrunKartiVerisi[]
}

export interface AnaSayfaVerisi {
  seritler: UrunSeridiVerisi[]
  /** Şerit adaylarının SONUNCUSU kartlı bir şerit verdi mi ("Tüm ürün ağacı →" yalnız o zaman çizilir; prototip `gi === grSec.length - 1`). */
  sonSeritKartli: boolean
  /** Seri kodu -> kök kategori kodu: tekrar gelen ziyaretçide son bakılan ürünün grubu şeridi başa alınır (AN-39). */
  seriGrubu: Record<string, string>
  markalar: MarkaKarosu[]
  /** Yayındaki toplam model sayısı (kimlik bandı alt yazısı); okunamayan ya da boş katalogda 0 (alt yazı çizilmez). */
  modelSayisi: number
  /** Mahal seçimi (D3); veri yoksa `null`: sekme çizilmez, Genel düzeni bozulmaz. */
  mahal: MahalSayfaVerisi | null
  /** Bilgi Merkezi kartları (D4); boşsa bölüm çizilmez. */
  rehberler: RehberKarti[]
  /** Katalogdaki kontrol grubunun bu dildeki adı (açılış ekranının beşinci adı, AN-17, karar 409); kök yoksa ya da adı boşsa yok. */
  kontrolGrubuAdi?: string
}

/** Açılış ekranının kontrol grubu: kök kategorinin kodu (rota tohumundaki grup kimliği `kontrol`). */
export const KONTROL_GRUBU_KODU = 'kontrol'

/** Kontrol grubunun dildeki adı; kök kategori ya da adı yoksa `undefined` (açılış prototipteki yazıyla kalır). */
export function kontrolGrubuAdi(agac: readonly KategoriDugumu[], dil: Dil): string | undefined {
  const kok = agac.find((d) => d.kod === KONTROL_GRUBU_KODU)
  return kok === undefined ? undefined : (dilAdi(kok.ad_tr, kok.ad_en, dil) ?? undefined)
}

export const BOS_ANA_SAYFA: AnaSayfaVerisi = { seritler: [], sonSeritKartli: false, seriGrubu: {}, markalar: [], modelSayisi: 0, mahal: null, rehberler: [] }

/**
 * Ana sayfanın katalog verisi. Akış: kök kategoriler (en çok 3) → her kökün alt kategorilerindeki seriler → serilerin modelleri
 * → seçilen modellerin (yalnız şerit başına en çok 10) fotoğrafları. Hangi modelin fotoğraflı olduğu (seçim kuralı, prototip
 * `seritSec`) toplu okumalardan gelir ve sayfanın tüm şeritleri onu paylaşır; öne çıkan bant (bu modeller hiçbir şeride girmez) için
 * yayındaki serilerin tamamının modelleri okunur (`anasayfa-bant.ts`). Bir şerit 3'ten az kart verirse çizilmez ve yerine başka
 * kök gelmez (prototip). Markalar ayrıdır.
 */
export async function anaSayfaVerisi(dil: Dil, y: AnaSayfaYukleyicileri): Promise<AnaSayfaVerisi> {
  const [agac, markalar, fotografliKimlikler, sayilar, seriGorselleri, aileler] = await Promise.all([
    y.kategoriAgaci(),
    y.markaListesi(),
    y.fotografliModeller(),
    y.modelSayilari(),
    y.seriGorselYollari(),
    y.yayindakiSeriler(),
  ])
  const markaAdlari = new Map(markalar.map((m) => [m.id, m.ad.trim()] as const))
  const modelFotolu: ReadonlySet<string> = new Set(fotografliKimlikler)
  const sutunlar = kategoriSutunlari(agac)

  const [modelListeleri, mahalOkumasi] = await Promise.all([Promise.all(aileler.map((a) => y.aileModelleri(a.id))), mahalDunyasiOku(dil, y, agac, aileler)])
  const modeller = new Map(aileler.map((a, i) => [a.id, modelListeleri[i] ?? []] as const))
  const fotografli: ReadonlySet<string> = seritFotograflilari(modelFotolu, seriGorselleri, modelListeleri.flat())
  const bant: ReadonlySet<string> = bantModelleri({ agac, aileler, modeller, fotografli, blokAileleri: mahalOkumasi.blokAileleri })

  const [adaySeritler, mahal, rehberler] = await Promise.all([
    Promise.all(anaKategoriAdaylari(agac, dil).map((kok) => seritOku(kok, dil, y, markaAdlari, fotografli, sutunlar, bant, kategoriAdlari(agac, dil)))),
    mahalVerisi(dil, y, agac, markaAdlari, fotografli, mahalOkumasi, { bant, seriGorselleri }),
    rehberVerisi(dil, y, modelFotolu),
  ])
  const kontrolAdi = kontrolGrubuAdi(agac, dil)
  return {
    seritler: adaySeritler.filter((serit): serit is UrunSeridiVerisi => serit !== null),
    // Prototip `devamVar: gi === grSec.length - 1`: "Tüm ürün ağacı →" aday sırasındaki SON adayın şeridine bağlıdır; o aday kartsızsa bağlantı hiç çıkmaz.
    sonSeritKartli: adaySeritler.length > 0 && adaySeritler[adaySeritler.length - 1] !== null,
    seriGrubu: seriGrubuHaritasi(agac, aileler),
    markalar: markaKarolari(markalar, dil),
    modelSayisi: sayilar.reduce((toplam, s) => toplam + s.model_sayisi, 0),
    mahal,
    rehberler,
    ...(kontrolAdi === undefined ? {} : { kontrolGrubuAdi: kontrolAdi }),
  }
}

async function seritOku(
  kok: KategoriDugumu,
  dil: Dil,
  y: AnaSayfaYukleyicileri,
  markaAdlari: ReadonlyMap<string, string>,
  fotografli: ReadonlySet<string>,
  sutunlar: ReadonlyMap<string, readonly SutunKodu[]>,
  bant: ReadonlySet<string>,
  kategoriler: ReadonlyMap<string, string>,
): Promise<UrunSeridiVerisi | null> {
  const ad = dilAdi(kok.ad_tr, kok.ad_en, dil)
  if (ad === null) return null

  const dugumler = torunlar(kok)
  const seriler = await Promise.all(dugumler.map((dugum) => y.kategoriSerileri(dugum.id)))
  const adaylar = seriAdaylari(kok, new Map(dugumler.map((dugum, i) => [dugum.id, seriler[i] ?? []] as const)), dil)

  const modeller = await Promise.all(adaylar.map((aday) => y.aileModelleri(aday.aile.id)))
  const secilen = seritUrunleri(adaylar, new Map(adaylar.map((aday, i) => [aday.aile.id, modeller[i] ?? []] as const)), dil, fotografli, { kullanilan: bant })
  if (secilen === null) return null

  const galeriler = await Promise.all(secilen.map((s) => y.modelGorselleri(s.model.id)))
  const kartlar = secilen.map((s, i) => {
    const markaAdi = s.aile.marka_id === null ? undefined : markaAdlari.get(s.aile.marka_id)
    const kategoriAdi = kategoriler.get(s.aile.kategori_id)
    const temel = { dil, gorseller: galeriler[i] ?? [], sutunlar: sutunlar.get(s.aile.kategori_id) ?? [] }
    const baglam = kategoriAdi === undefined ? temel : { ...temel, kategoriAdi }
    return urunKarti(s, markaAdi === undefined || markaAdi === '' ? baglam : { ...baglam, markaAdi })
  })

  // "Tümü →" her zaman çizilir (URN-262 AN-45): tablo çözmezse slug'dan kurulan adres, o da yoksa Ürünler kökü.
  const href = kategoriAdresiYedekli(dil, dil === 'tr' ? kok.slug_tr : kok.slug_en, ['kategori'])
  return { id: `as-g-${kok.kod}`, kod: kok.kod, ad, href, kartlar }
}

/**
 * Seri kodu -> kök kategori kodu (prototip `sonG`: son bakılan ürünün kök grubu). Seri, birincil kategorisinin kökünün grubundadır; yalnız
 * düz veri (yüz kadar kısa satır), istemci son bakılan ürünün serisinden grubu bulur. Köke bağlanamayan seri haritada yoktur.
 */
function seriGrubuHaritasi(agac: readonly KategoriDugumu[], aileler: readonly KatalogAile[]): Record<string, string> {
  const kokByKategori = new Map<string, string>()
  for (const kok of agac) for (const dugum of torunlar(kok)) kokByKategori.set(dugum.id, kok.kod)
  const harita: Record<string, string> = {}
  for (const aile of aileler) {
    const kok = kokByKategori.get(aile.kategori_id)
    if (kok !== undefined) harita[aile.kod] = kok
  }
  return harita
}
