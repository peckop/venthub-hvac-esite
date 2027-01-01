import type { Dil } from '@/lib/dil'
import { adBicim } from '@/lib/katalog/ad-bicim'
import { rotaAdresi } from '@/lib/rota'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { OzellikSozlugu } from '@/lib/services/katalog/ozellik'
import type { KatalogAileAgir, KatalogMarka, KatalogMarkaSerisi, KatalogModel, KatalogModelGorsel, KatalogModelKademe, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { markaylaBaslar, modelListeAdlari } from './marka-on-eki'
import { aileKisaAdi, dilAdi, modelBaglantilari, urunlerAdresi } from './icerik'
import { kasaBolumAdresi } from './kasa-iliskisi'
import { kartDegerleri } from './kart-ozellikleri'
import { KARSILASTIR_ADAY_EN_COK, KARSILASTIR_EN_COK, skulerAyikla } from './karsilastir-sku'
import { karsilastirOlcuOzeti } from './karsilastir-olcu'
import { modelKartFotosu } from './model-fotosu'
import { digerOzellikSatirlari, egriKademeleri, kategoriZinciri, sensorOzeti, teknikDegerleri, teknikTablosu, type ModelEtiketleri } from './model-sayfasi'
import { alanAdi } from './teknik-gruplari'

/**
 * Karşılaştır sayfasının verisi (URN-270, şartname KS-5, KS-6, KS-7; TSR-165). SAF + DI: okumalar `KarsilastirYukleyicileri` ile gelir
 * (gerçek bağlama `karsilastir-yukleyiciler.ts`), kural burada. Yeni DB okuması YOKTUR: hepsi ürün sayfasının önbellekli yükleyicileridir
 * ve YALNIZ seçilen en çok 4 model için çağrılır (geniş katalog sorgusu yok; seri/marka/kategori listeleri ürün sayfasıyla ortak önbelleklidir).
 *
 * Kurallar: en çok 4 model; ilk geçerli modelin ürün grubu (kök kategori) dışındakiler sessizce düşer; bilinmeyen ya da yayında olmayan SKU
 * sessizce düşer. Tablo satırları ürün sayfasının teknik gruplarıyla AYNI biçimdedir (değer birimiyle birlikte yazılır); modelde olmayan
 * değer `null` kalır. Eğri: modelin kayıtlı `teknik.pq_curve` eğrisi, yoksa en yüksek kademenin P-Q eğrisi; hiçbiri yoksa eğri yok.
 */

export { KARSILASTIR_ADAY_EN_COK, KARSILASTIR_EN_COK, skulerAyikla }

export interface KarsilastirYukleyicileri {
  model(sku: string): Promise<KatalogModel | null>
  seriler(): Promise<readonly KatalogMarkaSerisi[]>
  /** Modelin KENDİ serisinin ağır alanları (`olcu_cizimi`; ALT-460): `seriler()` liste okumasıdır ve taşımaz. Kimlikle TEK satır okuması; seri yayında değilse `null`. */
  seriAgir(aileId: string): Promise<KatalogAileAgir | null>
  markalar(): Promise<readonly KatalogMarka[]>
  kategoriAgaci(): Promise<readonly KategoriDugumu[]>
  gorseller(modelId: string): Promise<readonly KatalogModelGorsel[]>
  kademeler(modelId: string): Promise<readonly KatalogModelKademe[]>
  ozellikSozlugu(): Promise<OzellikSozlugu>
  aileModelleri(aileId: string): Promise<readonly KatalogModelOzet[]>
}

export interface KarsilastirModeli {
  sku: string
  /** Tam ad (`adBicim`); kısa ad ve tam ad çizimde bundan türer. */
  ad: string
  adlar: { tr: string | null; en: string | null }
  marka?: string
  foto?: string
  href?: string
  /** Ürün sayfası adresi iki dilde (teklif listesine "Ekle": dil değişince liste doğru adrese gider). */
  adresler: { tr: string | null; en: string | null }
}

export interface KarsilastirSatiri {
  grup: string
  ad: string
  /** Satır adının altında yazılan birim (prototip Karsilastir.dc.html: hücrede yalnız sayı); her dolu değer "sayı birim" ve birim aynıysa ayrılır. */
  birim?: string
  degerler: Array<string | null>
}

const SAYI_BIRIM = /^(−?-?\d[\d.,]*) (\S+)$/u

/**
 * Prototip tabloyu birimi satır adının altına koyar, hücreye yalnız sayı yazar (CompareTable `birim`). Yalnız bütün dolu değerler "sayı birim"
 * kalıbındaysa ve birim hepsinde aynıysa ayrılır; aralık, bileşik ("230 V · 50 Hz") ya da karışık birimli satır olduğu gibi kalır (değer kaybolmaz).
 */
export function birimAyir(satir: KarsilastirSatiri): KarsilastirSatiri {
  const dolu = satir.degerler.filter((d): d is string => d !== null)
  const parcalar = dolu.map((d) => SAYI_BIRIM.exec(d))
  const birim = parcalar[0]?.[2]
  if (dolu.length === 0 || birim === undefined || parcalar.some((p) => p === null || p[2] !== birim)) return satir
  return { ...satir, birim, degerler: satir.degerler.map((d) => (d === null ? null : (SAYI_BIRIM.exec(d)?.[1] ?? d))) }
}

/**
 * Ölçüler satırı ("A 210 · B 150 mm"): birim, değerlerin hepsinde aynı son sözcükse satır adının altına alınır (prototip Karsilastir.dc.html:92
 * `birim: r.birim`; URN-391 K-c). Bileşik değerde `birimAyir` ayıramaz, bu yüzden son birim ayrıca ayrılır; hepsi aynı değilse satır olduğu gibi kalır.
 */
export function sonBirimAyir(satir: KarsilastirSatiri): KarsilastirSatiri {
  const dolu = satir.degerler.filter((d): d is string => d !== null)
  const birim = dolu[0]?.split(' ').at(-1)
  if (birim === undefined || birim === '' || dolu.some((d) => !d.includes(' ') || d.split(' ').at(-1) !== birim)) return satir
  return { ...satir, birim, degerler: satir.degerler.map((d) => (d === null ? null : d.slice(0, d.length - birim.length - 1))) }
}

export interface KarsilastirOnerisi {
  sku: string
  ad: string
  /** İlk iki değer, "260 m³/h · 120 Pa" biçiminde; değer yoksa boş. */
  ozet: string
  adlar: { tr: string | null; en: string | null }
}

export interface KarsilastirVerisi {
  modeller: KarsilastirModeli[]
  grup?: { ad: string; href: string }
  satirlar: KarsilastirSatiri[]
  farkYok: boolean
  egriler: Array<{ ad: string; noktalar: Array<[number, number]> }>
  /** Yalnız tek modelde: aynı seriden en çok 6 öneri ve seri bağlantısı. */
  oneri: KarsilastirOnerisi[]
  seri?: { ad: string; href: string }
}

const bos = (s: string | null | undefined): string => s?.trim() ?? ''

function kokKategori(agac: readonly KategoriDugumu[], kategoriId: string | null): KategoriDugumu | null {
  if (kategoriId === null) return null
  const icerir = (d: KategoriDugumu): boolean => d.id === kategoriId || d.cocuklar.some(icerir)
  return agac.find(icerir) ?? null
}

/**
 * Karşılaştırma grafiğinin tek eğrisi (modelin en yüksek kademesinin P-Q eğrisi). Okuma kuralı model ve seri sayfasıyla AYNI (`egriKademeleri`, OPS-967):
 * önce kademe satırlarının eğrisi, hiçbir kademede yoksa modelin tek eğrisi (`teknik.pq_curve`). Eskiden `pq_curve` önce bakılıyordu; iki kaynak da dolu bir modelde
 * karşılaştırma ile model sayfası farklı eğri çizerdi.
 */
function teknikEgri(model: KatalogModel, kademeler: readonly KatalogModelKademe[], dil: Dil): Array<[number, number]> | null {
  return egriKademeleri(kademeler, model.teknik, dil, (n) => String(n)).at(-1)?.pq ?? null
}

export async function karsilastirVerisi(skuler: readonly string[], dil: Dil, y: KarsilastirYukleyicileri, etiketler: ModelEtiketleri): Promise<KarsilastirVerisi> {
  const istenen = skulerAyikla(skuler.join(','), KARSILASTIR_ADAY_EN_COK)
  const bulunan = (await Promise.all(istenen.map((sku) => y.model(sku)))).filter((m): m is KatalogModel => m !== null)
  const bosVeri: KarsilastirVerisi = { modeller: [], satirlar: [], farkYok: false, egriler: [], oneri: [] }
  if (bulunan.length === 0) return bosVeri

  const [seriler, markalar, agac, sozluk] = await Promise.all([y.seriler(), y.markalar(), y.kategoriAgaci(), y.ozellikSozlugu()])
  const seriOf = (m: KatalogModel) => seriler.find((s) => s.id === m.aile_id) ?? null
  const kokOf = (m: KatalogModel) => kokKategori(agac, seriOf(m)?.kategori_id ?? null)

  // KS-6 (prototip Karsilastir.dc.html:52): önce katalogda olmayan kod düştü (bulunan), sonra en çok 4 model; grup süzgeci YOK (farklı gruptan modeller birlikte çizilir).
  // Kırıntıdaki grup (prototip `k0`) yalnız İLK modelin kök kategorisidir.
  const ilkKok = kokOf(bulunan[0] as KatalogModel)
  const secilen = bulunan.slice(0, KARSILASTIR_EN_COK)

  // Ölçü özeti (`karsilastirOlcuOzeti`) serinin `olcu_cizimi` alanını ister; `seriler()` liste okumasıdır ve taşımaz (ALT-460). Ağır alan, seçilen (en çok 4) modelin KENDİ serisi için
  // kimlikle TEK okumadır; ölçü satırı yalnız prototip etiketleri verilince çizildiği için etiket yoksa ya da seri bilinmiyorsa hiç okunmaz.
  const [gorseller, kademeler, seriAgirAlanlari] = await Promise.all([
    Promise.all(secilen.map((m) => y.gorseller(m.id))),
    // Kademeler her modelde okunur: eğri kuralı önce kademeye bakar (`teknikEgri`, model sayfasıyla ortak); `pq_curve` yalnız hiçbir kademede eğri yoksa devreye girer.
    Promise.all(secilen.map((m) => y.kademeler(m.id))),
    Promise.all(secilen.map((m) => (etiketler.karsilastirAdlari === undefined || seriOf(m) === null ? Promise.resolve<KatalogAileAgir | null>(null) : y.seriAgir(m.aile_id)))),
  ])

  const modeller: KarsilastirModeli[] = []
  const egriler: KarsilastirVerisi['egriler'] = []
  const gruplar: Array<{ kod: string; ad: string; satirlar: Map<string, Array<string | null>> }> = []
  const satirYaz = (kod: string, grupAd: string, ad: string, i: number, v: string | null | undefined) => {
    if (v === null || v === undefined || v.trim() === '') return
    let grup = gruplar.find((x) => x.kod === kod)
    if (grup === undefined) {
      grup = { kod, ad: grupAd, satirlar: new Map() }
      gruplar.push(grup)
    }
    let degerler = grup.satirlar.get(ad)
    if (degerler === undefined) {
      degerler = secilen.map(() => null)
      grup.satirlar.set(ad, degerler)
    }
    degerler[i] = v.trim()
  }
  secilen.forEach((m, i) => {
    const seri = seriOf(m)
    const marka = seri === null ? undefined : markalar.find((k) => k.id === seri.marka_id)
    const ad = adBicim(dilAdi(m.ad_tr, m.ad_en, dil) ?? dilAdi(m.ad_tr, m.ad_en, 'tr') ?? m.sku, dil) // KS-7: ad dildeki, yoksa TR, o da yoksa SKU; model listeden düşmez
    // Fotoğraf: ortak kural (`model-fotosu.ts`, URN-448): model fotoğrafı, yoksa SKU adlı seri fotoğrafı, yoksa modelin başka seri fotoğrafı ya da serinin kapağı.
    const galeri = gorseller[i] ?? []
    const foto = modelKartFotosu(m.sku, galeri, galeri.filter((g) => g.foto_turu === 'seri').map((g) => g.yol), seri === null ? null : bos(seri.kapak_gorsel_yol)).gorseller[0] ?? ''
    const href = modelBaglantilari([m], dil)[0]?.href
    const adresler = { tr: modelBaglantilari([m], 'tr')[0]?.href ?? null, en: modelBaglantilari([m], 'en')[0]?.href ?? null }
    const kayit: KarsilastirModeli = { sku: m.sku, ad, adlar: modelListeAdlari(m, marka?.ad.trim(), seri?.kod ?? ''), adresler }
    if (marka !== undefined && bos(marka.ad) !== '') kayit.marka = marka.ad.trim()
    if (foto !== '') kayit.foto = foto
    if (href !== undefined) kayit.href = href
    modeller.push(kayit)

    // URN-361: kıyasta sözlüğün bütün alanları gezilir (prototip Karsilastir.dc.html:78-81: türe bakmadan; değeri olan her alan satır olur: Gerilim, Yalıtım, Filtre).
    // KS-14 (OPS 22 Aralık): ürün sayfasıyla AYNI sözlük ve gruplama (teknik-alanlar.json: Performans, Elektrik, Boyut ve ağırlık, Çalışma koşulu; alan adı ve sıra),
    // türü sözlükte olmayan model eski veritabanı sözlüğüne düşer (teknikTablosu). Canlı katalog_ozellik etiketleri artık satır adını belirlemez.
    const kodlar = kategoriZinciri(agac, seri?.kategori_id ?? null).map((d) => d.kod)
    const adlar = etiketler.karsilastirAdlari
    // OPS 24 Aralık (prototip Karsilastir.dc.html:78-86): bu tabloda "Elektriksel koruma sınıfı" Diğer özellikler grubundadır (model sayfasında Çalışma koşulu'nda kalır, URN-339),
    // "En düşük çalışma sıcaklığı" ayrıca çizilir (model sayfasında URN-350'nin tek "Çalışma sıcaklığı" aralığı kalır).
    const elkoruma = alanAdi('elkoruma', dil)
    let elkorumaDegeri: string | null = null
    for (const g of teknikTablosu(m, sozluk, dil, etiketler, null, kodlar, true)) {
      let grup = gruplar.find((x) => x.kod === g.kod)
      if (grup === undefined) {
        grup = { kod: g.kod, ad: g.ad, satirlar: new Map() }
        gruplar.push(grup)
      }
      for (const s of g.satirlar) {
        if (adlar !== undefined && elkoruma !== null && s.ad === elkoruma) {
          elkorumaDegeri = s.v
          continue
        }
        let degerler = grup.satirlar.get(s.ad)
        if (degerler === undefined) {
          degerler = secilen.map(() => null)
          grup.satirlar.set(s.ad, degerler)
        }
        degerler[i] = s.v
      }
    }
    // KS-14 (prototip Karsilastir.dc.html:73-79): "Genel" grubu (Marka, Ürün = seri, Ürün türü), boyut grubunda birleşik "Ölçüler" satırı, "Diğer özellikler"
    // (türün teknik sözlüğünde yeri olmayan, özellik sözlüğünde adı olan alanlar: elektriksel koruma sınıfı, ErP uyumu, Ölçü A/B/C). Değer yoksa satır YOK (uydurma yok).
    if (adlar !== undefined) {
      satirYaz('genel', adlar.genel, adlar.marka, i, marka?.ad)
      // URN-387: prototip "Ürün" hücresi `konumAd` (marka + kısa ad; ad markayla başlıyorsa ikinci kez yazılmaz), kısa ad yoksa tam ad (`markaOn`, katalog.js).
      const kisaSeriAdi = seri === null ? null : aileKisaAdi(seri, dil)
      const markaAdi = marka === undefined ? '' : marka.ad.trim()
      const seriHucresi =
        seri === null ? null : kisaSeriAdi === null ? dilAdi(seri.ad_tr, seri.ad_en, dil) : markaAdi === '' || markaylaBaslar(kisaSeriAdi, markaAdi) ? kisaSeriAdi : `${markaAdi} ${kisaSeriAdi}`
      satirYaz('genel', adlar.genel, adlar.urun, i, seriHucresi)
      const turDugumu = kategoriZinciri(agac, seri?.kategori_id ?? null).at(-1)
      satirYaz('genel', adlar.genel, adlar.tur, i, turDugumu === undefined ? null : dilAdi(turDugumu.ad_tr, turDugumu.ad_en, dil))
      satirYaz('boyut', gruplar.find((x) => x.kod === 'boyut')?.ad ?? adlar.olculer, adlar.olculer, i, karsilastirOlcuOzeti(m.teknik, seriAgirAlanlari[i]?.olcu_cizimi, m.sku, dil))
      if (adlar.sensorler !== undefined) satirYaz('diger', adlar.diger, adlar.sensorler, i, sensorOzeti(m, sozluk, dil))
      // Prototip sırası (sira 11, 11, sonra Ölçü A/B/C): Elektriksel koruma sınıfı, En düşük çalışma sıcaklığı. Değer yoksa satır yok.
      if (elkoruma !== null) satirYaz('diger', adlar.diger, elkoruma, i, elkorumaDegeri)
      const enDusukAd = alanAdi('enDusukCalisma', dil)
      if (enDusukAd !== null) satirYaz('diger', adlar.diger, enDusukAd, i, teknikDegerleri(m, sozluk, dil, etiketler).get('min_operating_temperature_c'))
      for (const s of digerOzellikSatirlari(m, sozluk, dil, etiketler, kodlar, true)) satirYaz('diger', adlar.diger, s.ad, i, s.v)
    }
    const pq = teknikEgri(m, kademeler[i] ?? [], dil)
    if (pq !== null) egriler.push({ ad, noktalar: pq })
  })

  // Grup sırası prototipteki gibi (`GS`): Genel, sözlük grupları (Performans, Elektrik, Boyut ve ağırlık, Çalışma koşulu), Diğer özellikler.
  const GRUP_SIRASI = ['genel', 'performans', 'elektrik', 'boyut', 'calisma']
  const sirala = (kod: string): number => (kod === 'diger' ? GRUP_SIRASI.length + 1 : GRUP_SIRASI.includes(kod) ? GRUP_SIRASI.indexOf(kod) : GRUP_SIRASI.length)
  gruplar.sort((a, b) => sirala(a.kod) - sirala(b.kod))
  // URN-387 K3 (prototip sözlük sırası: Kanal çapı, Pervane çapı, Ölçüler, Ağırlık, Su haznesi, Montaj yüksekliği): Ölçüler satırı sonradan eklendiği için
  // Ağırlık'ın ardına düşüyordu; boyut grubunda Ağırlık, Su haznesi ya da Montaj yüksekliği satırının önüne alınır (yoksa sonda kalır).
  const boyut = gruplar.find((x) => x.kod === 'boyut')
  const olculerAdi = etiketler.karsilastirAdlari?.olculer ?? null
  if (boyut !== undefined && olculerAdi !== null && boyut.satirlar.has(olculerAdi)) {
    const olculerDegeri = boyut.satirlar.get(olculerAdi) ?? []
    const olculerdenSonra = new Set(['agirlik', 'tank', 'montaj'].flatMap((id) => alanAdi(id, dil) ?? []))
    const yeni = new Map<string, Array<string | null>>()
    let yerlesti = false
    for (const [ad, degerler] of boyut.satirlar) {
      if (ad === olculerAdi) continue
      if (!yerlesti && olculerdenSonra.has(ad)) {
        yeni.set(olculerAdi, olculerDegeri)
        yerlesti = true
      }
      yeni.set(ad, degerler)
    }
    if (!yerlesti) yeni.set(olculerAdi, olculerDegeri)
    boyut.satirlar = yeni
  }
  // URN-398 (prototip Karsilastir.dc.html:82-92 `birim: br`): Gerilim değeri "230 V" / "400/690 V" / "220–240 V" biçimindedir; `birimAyir` yalnız tek sayıyı ayırdığından
  // satırın V birimi hücrede kalıyordu. Ölçüler gibi ortak son sözcük birim olur (karışık birim ya da birimsiz hücre varsa satır olduğu gibi kalır).
  const gerilimAdi = alanAdi('gerilim', dil)
  const birimleAyir = (g: { kod: string }, ad: string): typeof birimAyir =>
    (g.kod === 'boyut' && ad === olculerAdi) || (gerilimAdi !== null && g.kod === 'elektrik' && ad === gerilimAdi) ? sonBirimAyir : birimAyir
  const satirlar: KarsilastirSatiri[] = gruplar.flatMap((g) => [...g.satirlar].map(([ad, degerler]) => birimleAyir(g, ad)({ grup: g.ad, ad, degerler })))
  const farkYok = modeller.length >= 2 && satirlar.every((s) => s.degerler.every((d) => d === s.degerler[0]))
  const veri: KarsilastirVerisi = { modeller, satirlar, farkYok, egriler, oneri: [] }
  if (ilkKok !== null) {
    const ad = dilAdi(ilkKok.ad_tr, ilkKok.ad_en, dil)
    const href = urunlerAdresi(dil, dil === 'tr' ? ilkKok.slug_tr : ilkKok.slug_en, ['kategori'])
    if (ad !== null && href !== undefined) veri.grup = { ad, href }
  }

  if (secilen.length === 1) {
    const m = secilen[0] as KatalogModel
    const seri = seriOf(m)
    if (seri !== null) {
      const seriAd = aileKisaAdi(seri, dil) ?? dilAdi(seri.ad_tr, seri.ad_en, dil)
      const seriHref = kasaBolumAdresi(dil, seri.kod, seriler) ?? urunlerAdresi(dil, dil === 'tr' ? seri.slug_tr : seri.slug_en, ['aile'])
      if (seriAd !== null && seriHref !== undefined) veri.seri = { ad: seriAd, href: seriHref }
      const seriMarka = markalar.find((k) => k.id === seri.marka_id)?.ad.trim()
      const kardesler = (await y.aileModelleri(seri.id)).filter((k) => k.sku !== m.sku).slice(0, 6)
      for (const k of kardesler) {
        const b = modelBaglantilari([k], dil)[0]
        if (b === undefined) continue
        // Prototip Karsilastir.dc.html:68: aday etiketi "+ <ad> · <İLK değer>" (debi; ikinci değer yazılmaz), ad markasız (KT.modeller m.ad).
        const ozet = kartDegerleri(k.teknik, ['debi', 'basinc', 'ses'], dil)
          .slice(0, 1)
          .map((d) => (d.birim === undefined ? d.v : `${d.v} ${d.birim}`))
          .join(' · ')
        const ham = adBicim(b.ad, dil)
        const adMarkasiz = seriMarka !== undefined && seriMarka !== '' && markaylaBaslar(ham, seriMarka) ? ham.slice(seriMarka.length).replace(/^[\s\-–—,.:]+/u, '') : ham
        veri.oneri.push({ sku: k.sku, ad: adMarkasiz === '' ? ham : adMarkasiz, ozet, adlar: modelListeAdlari(k, seriMarka, seri.kod) })
      }
    }
  }
  return veri
}

/** Karşılaştır sayfasının kendi adresi (iki dilde rota tablosundan). */
export function karsilastirAdresi(dil: Dil): string | null {
  return rotaAdresi('sabit', 'karsilastir', dil)
}
