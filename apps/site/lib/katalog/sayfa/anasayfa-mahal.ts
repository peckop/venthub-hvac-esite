import type { Dil } from '@/lib/dil'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogMahal } from '@/lib/services/katalog/tipler'
import { kategoriAdlari, urunKarti, type UrunKartiVerisi } from './anasayfa'
import { adresYedekli, kokAdresi, UYGULAMA_ALANLARI_BOLUMU } from './anasayfa-adres'
import { modelinFotografi, type SeriGorseli } from './anasayfa-bant'
import type { AnaSayfaYukleyicileri } from './anasayfa-yukle'
import { dilAdi } from './icerik'
import { kategoriSutunlari } from './kart-ozellikleri'
import { anaSayfaBlokAileleri, mahalAileKimlikleri, mahalSecimleri, type KategoriBilgisi, type MahalDunyasi } from './mahal'

/**
 * Ana sayfa mahal seçimi (URN-212 D3) verisinin bileşimi: servis satırları → `mahal.ts` seçimi → istemciye giden DÜZ veri. Prototip:
 * `AnaSayfa.dc.html` satır 113-116 (sekmeler, mekân çipleri), 215-225 (kapak metni), 175-181 (şeritler). İstemci ucu bu veriyi `?mekan=` ile seçer;
 * sunucu HTML'i Genel'i çizer, tüm mahal verisi bir kez hazırlanır (sayfa statik/ISR kalır, `searchParams` okunmaz).
 *
 * Yük küçültme: bir model birçok mahalde çıkar (banyo bölümü konut, ofis, mağaza, spa ve banyo mekânında). Kartlar `sku` haritasında BİR kez durur,
 * şeritler yalnız `sku` listesi taşır; her model fotoğrafı da bir kez okunur.
 *
 * Boş veri (mahal yok, bina yok, adı olan bina yok) `null` verir: sekme çizilmez, Genel düzeni bozulmaz. Okuma hatası YUTULMAZ: yükleyici düşerse
 * burası da düşer, ISR yenilemesi son iyi sayfayı korur (`anasayfa-yukle.ts` ile aynı politika).
 */

/**
 * Bina sekmelerinin sırası: prototipin sırası (`uygulama-alani.json` mahaller dizisi). `uygulama_mahal` tablosunda sıra kolonu YOKTUR (16 Aralık canlı
 * şema), bu yüzden sıra burada sabittir; listede olmayan bina sona, koda göre eklenir. Kolon gelince bu sabit kalkar (KATALOG'a istek).
 */
export const BINA_SIRASI = ['konut', 'ofis-ticari', 'endustriyel-tesis', 'magaza-avm', 'spor-spa'] as const

/** "Genel" sekmesindeki sık aranan mekân çipleri (prototip `AnaSayfa.dc.html` satır 221: Genel'de sabit liste). */
export const GENEL_MEKANLAR = ['banyo-tuvalet', 'mutfak', 'kapali-havuz-spa', 'laboratuvar', 'bina-girisi', 'siginak'] as const

export interface MahalSekmesi {
  kod: string
  ad: string
  /** Mahal sayfası (SEO bağlantısı); tıklama sayfayı değiştirmez, `?mekan=` süzgecini kurar. */
  href: string
}

export interface MahalSeritVerisi {
  /** DOM kimliği `as-m-<alan>-<bölüm>`: bandın "bu sayfadaki bölümler" kısayolları buraya kaydırır. */
  id: string
  ad: string
  /** `MahalSayfaVerisi.kartlar` anahtarları, şerit sırasıyla. */
  skular: string[]
}

export interface MahalIcerigi {
  kod: string
  tip: 'bina' | 'mekan'
  ad: string
  /** Kapak başlığı (h1): mahalin başlığı, yoksa adı. */
  baslik: string
  /** Kapak alt yazısı: mahalin alt yazısı, yoksa hikâye metni, yoksa boş. */
  alt: string
  /** Kapak fotoğrafı: prototip `mUrun`un (serilerin ilk fotoğraflı modelleri) ilk fotoğrafı; yoksa alan yok. */
  gorsel?: string
  /** Mahal sayfası (rota tablosu): şeritlerin "Tümü →" ve "… için tüm çözümler →" hedefi; her zaman vardır (`adresYedekli`, URN-262). */
  href: string
  /** Bina için: sekmenin altındaki mekân çipleri (tabloda var ve adı olanlar, `mekanlar` sırasıyla). Mekânda boş. */
  mekanlar: MahalSekmesi[]
  seritler: MahalSeritVerisi[]
}

export interface MahalSayfaVerisi {
  /** "Genel"den sonraki bina sekmeleri. */
  sekmeler: MahalSekmesi[]
  /** Mahal kodu → içerik (bina ve mekân). */
  mahaller: Record<string, MahalIcerigi>
  /** Genel sekmesindeki sık aranan mekân çipleri. */
  sikMekanlar: MahalSekmesi[]
  /** `sku` → kart (fiyatsız). */
  kartlar: Record<string, UrunKartiVerisi>
}

/** Kategori kimliği → kod ve kök kod (aksesuar elemesi için). */
export function kategoriBilgileri(agac: readonly KategoriDugumu[]): Map<string, KategoriBilgisi> {
  const sonuc = new Map<string, KategoriBilgisi>()
  const gez = (dugum: KategoriDugumu, kokKod: string): void => {
    sonuc.set(dugum.id, { kod: dugum.kod, kokKod })
    for (const cocuk of dugum.cocuklar) gez(cocuk, kokKod)
  }
  for (const kok of agac) gez(kok, kok.kod)
  return sonuc
}

function binaSirasi(a: KatalogMahal, b: KatalogMahal): number {
  const i = (BINA_SIRASI as readonly string[]).indexOf(a.kod)
  const j = (BINA_SIRASI as readonly string[]).indexOf(b.kod)
  return (i < 0 ? BINA_SIRASI.length : i) - (j < 0 ? BINA_SIRASI.length : j) || a.kod.localeCompare(b.kod)
}

/** Mahal ve bant seçiminin ortak okuması; adı bu dilde boş mahal girmez (ödünç yok). Blok serileri (bant) dilden bağımsızdır. */
export async function mahalDunyasiOku(
  dil: Dil,
  y: AnaSayfaYukleyicileri,
  agac: readonly KategoriDugumu[],
  aileler: readonly KatalogAile[],
): Promise<{ dunya: MahalDunyasi; adlar: ReadonlyMap<string, string>; blokAileleri: ReadonlySet<string> }> {
  const [mahaller, parcalar, bolumler, kalemler, alanlar, etiketler] = await Promise.all([
    y.mahalListesi(),
    y.mahalParcalari(),
    y.uygulamaBolumleri(),
    y.bolumKalemleri(),
    y.uygulamaAlanlari(),
    y.aileUygulamaEtiketleri(),
  ])

  // Adı bu dilde boş mahal girmez (ödünç yok).
  const adlar = new Map<string, string>()
  for (const m of mahaller) {
    const ad = dilAdi(m.ad_tr, m.ad_en, dil)
    if (ad !== null) adlar.set(m.kod, ad)
  }
  const adli = mahaller.filter((m) => adlar.has(m.kod))
  const dunya: MahalDunyasi = { mahaller: adli, parcalar, bolumler, kalemler, alanlar, etiketler, aileler, kategoriler: kategoriBilgileri(agac) }
  return { dunya, adlar, blokAileleri: anaSayfaBlokAileleri(dunya) }
}

export async function mahalVerisi(
  dil: Dil,
  y: AnaSayfaYukleyicileri,
  agac: readonly KategoriDugumu[],
  markaAdlari: ReadonlyMap<string, string>,
  fotografli: ReadonlySet<string>,
  okuma: Awaited<ReturnType<typeof mahalDunyasiOku>>,
  secimGirdisi: { bant: ReadonlySet<string>; seriGorselleri: readonly SeriGorseli[] },
): Promise<MahalSayfaVerisi | null> {
  const { dunya, adlar } = okuma
  const adli = dunya.mahaller
  const binalar = adli.filter((m) => m.tip !== 'mekan').sort(binaSirasi)
  if (binalar.length === 0) return null

  const aileKimlikleri = mahalAileKimlikleri(dunya)
  const modelListeleri = await Promise.all(aileKimlikleri.map((id) => y.aileModelleri(id)))
  const modeller = new Map(aileKimlikleri.map((id, i) => [id, modelListeleri[i] ?? []] as const))
  const secimler = mahalSecimleri(dunya, dil, modeller, fotografli, secimGirdisi.bant)

  // Her seçilen modelin galerisi BİR kez okunur.
  const modelKimlikleri = [
    ...new Set([...secimler.values()].flatMap((s) => [...s.seritler.flatMap((serit) => serit.secilen), ...s.kapakAdaylari].map((u) => u.model.id))),
  ].sort()
  const galeriListeleri = await Promise.all(modelKimlikleri.map((id) => y.modelGorselleri(id)))
  const galeriler = new Map(modelKimlikleri.map((id, i) => [id, galeriListeleri[i] ?? []] as const))

  const sutunlar = kategoriSutunlari(agac)
  const kategoriler = kategoriAdlari(agac, dil)
  const kartlar: Record<string, UrunKartiVerisi> = {}
  const icerikler: Record<string, MahalIcerigi> = {}
  // Sekme ve çipin bağlantısı mahal sayfasıdır (prototip `href: m.adres[dkM]`, SEO: ctrl-tık oraya gider); tıklama tarayıcıda `?mekan=` süzgecine çevrilir (URN-262 AN-26).
  const mahalSayfasi = (kod: string): string => adresYedekli('uygulama', kod, dil) ?? kokAdresi(UYGULAMA_ALANLARI_BOLUMU, dil)
  const sekme = (kod: string): MahalSekmesi | null => {
    const ad = adlar.get(kod)
    return ad === undefined ? null : { kod, ad, href: mahalSayfasi(kod) }
  }
  const sekmeler = (kodlar: readonly string[]): MahalSekmesi[] => kodlar.map(sekme).filter((s): s is MahalSekmesi => s !== null)

  for (const m of adli) {
    const ad = adlar.get(m.kod) ?? m.kod
    const seritler: MahalSeritVerisi[] = []
    for (const serit of secimler.get(m.kod)?.seritler ?? []) {
      const skular: string[] = []
      for (const secilen of serit.secilen) {
        const sku = secilen.model.sku
        if (kartlar[sku] === undefined) {
          const markaAdi = secilen.aile.marka_id === null ? undefined : markaAdlari.get(secilen.aile.marka_id)
          const gorseller = galeriler.get(secilen.model.id) ?? []
          const kategoriAdi = kategoriler.get(secilen.aile.kategori_id)
          const temel = { dil, gorseller, sutunlar: sutunlar.get(secilen.aile.kategori_id) ?? [] }
          const baglam = kategoriAdi === undefined ? temel : { ...temel, kategoriAdi }
          kartlar[sku] = urunKarti(secilen, markaAdi === undefined || markaAdi === '' ? baglam : { ...baglam, markaAdi })
        }
        skular.push(sku)
      }
      seritler.push({ id: serit.id, ad: serit.ad, skular })
    }
    // Prototip `gorsel`: `mUrun` modellerinin ilk fotoğrafı; yalnız yazılı katalog görseli (dosya adı `448dae0c…`) atlanır.
    const gorsel = (secimler.get(m.kod)?.kapakAdaylari ?? [])
      .map((u) => modelinFotografi(galeriler.get(u.model.id) ?? [], u.model.sku, secimGirdisi.seriGorselleri, u.model.id))
      .find((yol) => yol !== undefined && !yol.includes('448dae0c'))
    // Mahal şeridinin "Tümü →" ve "… için tüm çözümler →" hedefi her zaman vardır (URN-262 AN-56/74): mahal sayfası (tablo; o dilde yoksa
    // öbür dil), kayıt hiç yoksa Uygulama alanları kökü. Sayfa önizlemede yoksa 404 kabul.
    const href = mahalSayfasi(m.kod)
    const icerik: MahalIcerigi = {
      kod: m.kod,
      tip: m.tip === 'mekan' ? 'mekan' : 'bina',
      ad,
      baslik: dilAdi(m.baslik_tr, m.baslik_en, dil) ?? ad,
      alt: dilAdi(m.alt_tr, m.alt_en, dil) ?? dilAdi(m.hikaye_metin_tr, m.hikaye_metin_en, dil) ?? '',
      href,
      mekanlar: m.tip === 'mekan' ? [] : sekmeler(m.mekanlar),
      seritler,
    }
    if (gorsel !== undefined) icerik.gorsel = gorsel
    icerikler[m.kod] = icerik
  }

  return { sekmeler: binalar.map((b) => ({ kod: b.kod, ad: adlar.get(b.kod) ?? b.kod, href: mahalSayfasi(b.kod) })), mahaller: icerikler, sikMekanlar: sekmeler(GENEL_MEKANLAR), kartlar }
}
