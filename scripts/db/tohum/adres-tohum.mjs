/**
 * URN-188 D5 — `apps/site/lib/rota/tohum/adres.json` -> `katalog_*` paket satırları. SAF ÜRETİCİ: ağ yok, veritabanı yok,
 * dosya yazımı yok. Veritabanına yazan kısım `yazici.mjs`'tedir (kapılar, kuru koşu, kimlik çözümü orada).
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * NE ÜRETİR
 * ══════════════════════════════════════════════════════════════════════════════
 * `[{ tablo, satirlar }]` — FK sırasıyla: marka -> kategori (kademe başına ayrı adım) -> kategori bağlantısı -> üst aile
 * -> aile (seri) -> model. Satırlar yalnız PAKET yazıcının yazabildiği kolonları taşır (M2 `katalog_tablo_kurali`);
 * `durum`, `sira`, `id`, `tenant_id` hiçbir satırda yoktur: paket satırı `taslak` doğar (panel kolonu), kiracı
 * yalnız `p_tenant_id` parametresinden gelir. Ebeveyne bağlanan kolonlar `{ $ref: <tablo>, anahtar: [<kod>] }` taşır;
 * yazıcı bunları veritabanı kimliğine çevirir (`id` sistem kolonudur, istemci veremez).
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * SLUG KURALI (apps/site/lib/rota/kural.ts, A1-A3)
 * ══════════════════════════════════════════════════════════════════════════════
 * Adres `/<dil>/<bölüm>/<ad>`; slug adresin son parçasıdır, bölüm öneki dilden gelir (urunler/products,
 * markalar/brands). Model adresi `<slug>-p-<sku küçük harf>`; veritabanında `slug_tr`/`slug_en` SONEKSİZ saklanır
 * (M1: adres dizgisi `slug || '-p-' || lower(sku)`). Kurala uymayan HER adres üretimi durdurur (fail-closed).
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * adres.json'DA OLMAYAN ZORUNLU KOLONLAR -> YER TUTUCU (uydurma değer yok; hepsi `rapor.yerTutucu`da)
 * ══════════════════════════════════════════════════════════════════════════════
 * · marka.ad: adres.json yalnız `aileSayfa.<x>.marka` ile Vortice'in adını taşır; ötekilerde ad = marka kodu.
 * · kategori.ad_tr: `ad` alanı olan kategori gerçek adı taşır; olmayanda ad_tr = kategori kodu. `ad_en` yalnız doluysa yazılır.
 * · aile.ad_tr ve model.ad_tr: adres.json ad taşımaz; ad = seri kodu / SKU.
 * · aile.kategori_id (M1'de NOT NULL): adres.json seriye kategori vermez. TEK dayanak adres kuralıdır: "canlıda
 *   karşılığı olmayan seri: <marka>-<seri adı>-<tür adresi>" (kural.seri). Bu yüzden YALNIZ `canliTr` alanı OLMAYAN
 *   seriler, TR slug'ının sonundaki tür adresiyle TEK yaprak kategoriye bağlanır. Canlı adresli serilerde (46) sonek
 *   tesadüf olabilir; bağlanmaz. Bağlanamayan seri `tohum-yer-tutucu` kategorisine (kademe 1, sayfasız başlık
 *   düğümü, slug yok) girer. Bu bir kategori ATAMASI DEĞİLDİR; gerçek atama Katalog paketinin işidir.
 *
 * ADRES.JSON'DAN TÜRETİLEMEYEN, YAZILMAYAN: model.aile'si boş olan kayıt (SEA-61102010), kademe-1 hedefe giden
 * kategori bağlantısı (konut -> dehumidifiers; M2 kuralı kademe+1), uygulama alanı/mahal, rehber yazısı, görsel,
 * seri_kodu, açıklama, marka künyesi. Atlananlar `rapor.atlanan`da nedenleriyle yazılıdır.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { yoldanSlug } from '../../icerik-hatti/adres-haritasi-kurallar.mjs'

export const ADRES_JSON_GORELI = 'apps/site/lib/rota/tohum/adres.json'
/** `kaynak` kolonu: tohum satırlarının izi (silinirken ve denetimde ayırt edilsin). */
export const KAYNAK_ETIKETI = 'adres-tohum'
export const YER_TUTUCU_KATEGORI = 'tohum-yer-tutucu'

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const SKU = /^[A-Z0-9-]+$/
const BOLUMLER = { urunler: { tr: 'urunler', en: 'products' }, markalar: { tr: 'markalar', en: 'brands' } }
const EN_FAZLA_KADEME = 3

const ref = (tablo, kod) => ({ $ref: tablo, anahtar: [kod] })
const doluMetin = (v) => typeof v === 'string' && v.trim() !== ''

function hata(tur, kimlik, neden) {
  return new Error(`adres-tohum: ${tur}:${kimlik} ${neden}`)
}

/** Depo kökünden adres.json'u okur (yalnız okuma). */
export function adresJsonOku(kok = process.cwd()) {
  return JSON.parse(readFileSync(join(kok, ADRES_JSON_GORELI), 'utf8'))
}

function slugKurala(tur, kimlik, deger, etiket) {
  if (!SLUG.test(deger)) throw hata(tur, kimlik, `${etiket} slug kuralina uymuyor: ${JSON.stringify(deger)}`)
  return deger
}

/** `/<dil>/<bölüm>/<ad>` adresinden `<ad>`; bölüm öneki beklenenle başlamıyorsa fırlatır. */
function adresSlugu(tur, kimlik, dil, adres, bolum) {
  const onek = `/${dil}/${BOLUMLER[bolum][dil]}/`
  if (typeof adres !== 'string' || !adres.startsWith(onek)) {
    throw hata(tur, kimlik, `(${dil}) adres ${JSON.stringify(adres)} "${onek}" ile baslamiyor`)
  }
  return adres.slice(onek.length)
}

/** Her iki dilin slug'ı; EN yoksa null. TR zorunludur. */
function ikiDilSlug(tur, kimlik, uc, bolum, { enZorunlu }) {
  const tr = slugKurala(tur, kimlik, adresSlugu(tur, kimlik, 'tr', uc.tr, bolum), 'tr')
  if (uc.en === null || uc.en === undefined) {
    if (enZorunlu) throw hata(tur, kimlik, 'EN adresi yok')
    return { tr, en: null }
  }
  return { tr, en: slugKurala(tur, kimlik, adresSlugu(tur, kimlik, 'en', uc.en, bolum), 'en') }
}

/** Marka adı -> kod karşılaştırması için: küçük harf, aksansız, tireli. */
function adaSlug(ad) {
  return String(ad)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function markalariKur(adres) {
  const kodlar = Object.keys(adres.marka).filter((k) => k !== '_liste')
  if (kodlar.length === 0) throw hata('marka', '*', 'tohumda marka yok')
  const gorunenAd = new Map()
  for (const [anahtar, sayfa] of Object.entries(adres.aileSayfa)) {
    const kod = adaSlug(sayfa.marka)
    if (!kodlar.includes(kod)) throw hata('aileSayfa', anahtar, `marka ${JSON.stringify(sayfa.marka)} markalar bolumunde yok`)
    if (!gorunenAd.has(kod)) gorunenAd.set(kod, sayfa.marka)
  }
  const yerTutucu = []
  const satirlar = kodlar.map((kod) => {
    slugKurala('marka', kod, kod, 'kod')
    const uc = adres.marka[kod]
    const { tr, en } = ikiDilSlug('marka', kod, uc, 'markalar', { enZorunlu: true })
    if (tr !== en || tr !== kod) throw hata('marka', kod, `adres slug'i kodla ayni olmali (tr=${tr}, en=${en})`)
    const ad = gorunenAd.get(kod)
    if (ad === undefined) yerTutucu.push(kod)
    return { kod, ad: ad ?? kod, slug: tr, kaynak: KAYNAK_ETIKETI }
  })
  return { kodlar, satirlar, yerTutucu }
}

function kategorileriKur(adres, atlanan) {
  const tum = adres.kategori
  const kademeOnbellek = new Map()
  const kademeBul = (kod, yol = []) => {
    if (kademeOnbellek.has(kod)) return kademeOnbellek.get(kod)
    if (yol.includes(kod)) throw hata('kategori', kod, `grup dongusu: ${[...yol, kod].join(' -> ')}`)
    const v = tum[kod]
    let kademe = 1
    if (v.grup) {
      if (!Object.hasOwn(tum, v.grup)) throw hata('kategori', kod, `grup ${JSON.stringify(v.grup)} tohumda yok`)
      kademe = kademeBul(v.grup, [...yol, kod]) + 1
    }
    if (kademe > EN_FAZLA_KADEME) throw hata('kategori', kod, `kademe ${kademe} > ${EN_FAZLA_KADEME}`)
    kademeOnbellek.set(kod, kademe)
    return kademe
  }

  const yerTutucuAd = []
  const slugTr = new Map()
  const satirlar = Object.entries(tum).map(([kod, v]) => {
    slugKurala('kategori', kod, kod, 'kod')
    const kademe = kademeBul(kod)
    const { tr, en } = ikiDilSlug('kategori', kod, v, 'urunler', { enZorunlu: true })
    slugTr.set(kod, tr)
    const adTr = v.ad && doluMetin(v.ad.tr) ? v.ad.tr : null
    if (adTr === null) yerTutucuAd.push(kod)
    return {
      kod,
      kademe,
      ...(v.grup ? { ust_id: ref('katalog_kategori', v.grup) } : {}),
      slug_tr: tr,
      slug_en: en,
      ad_tr: adTr ?? kod,
      ...(v.ad && doluMetin(v.ad.en) ? { ad_en: v.ad.en } : {}),
      kaynak: KAYNAK_ETIKETI,
    }
  })

  // Kategori bağlantısı: ikinci ebeveyn yerleşimi. M2 kuralı: kategorinin kademesi = ebeveyn kademesi + 1.
  const baglanti = []
  for (const [grup, v] of Object.entries(tum)) {
    for (const hedef of v.baglanti ?? []) {
      const anahtar = `${grup} -> ${hedef}`
      const neden = (n) => atlanan.push({ tablo: 'katalog_kategori_baglanti', anahtar, neden: n })
      if (!Object.hasOwn(tum, hedef)) neden('hedef bir kategori degil (seri kodu olabilir; kategori-aile baglantisi bu dilimde yok)')
      else if (tum[hedef].grup === grup) neden('hedefin birincil ebeveyni zaten bu kategori (M2 reddeder)')
      else if (kademeBul(hedef) !== kademeBul(grup) + 1) {
        neden(`kademe kurali: hedef kademe ${kademeBul(hedef)} <> ebeveyn kademe ${kademeBul(grup)} + 1 (M2: kategori bagi kurulamaz)`)
      } else baglanti.push({ kategori_id: ref('katalog_kategori', hedef), ebeveyn_id: ref('katalog_kategori', grup), kaynak: KAYNAK_ETIKETI })
    }
  }

  // Yaprak: altında kategori olmayan ve bağlantı ebeveyni olmayan (M2: seri yalnız yaprak kategoriye bağlanır).
  const ebeveynler = new Set([
    ...Object.values(tum).map((v) => v.grup).filter(Boolean),
    ...baglanti.map((b) => b.ebeveyn_id.anahtar[0]),
  ])
  const yaprakKodlar = Object.keys(tum).filter((k) => !ebeveynler.has(k))
  return { satirlar, baglanti, yaprakKodlar, slugTr, yerTutucuAd }
}

/** Üst aile sayfası markası `markalariKur`da doğrulanmıştır (tohumdaki bir marka koduna çözülür). */
function ustAileleriKur(adres) {
  return Object.entries(adres.aileSayfa).map(([kod, u]) => {
    slugKurala('aileSayfa', kod, kod, 'kod')
    const { tr, en } = ikiDilSlug('aileSayfa', kod, u, 'urunler', { enZorunlu: false })
    if (!doluMetin(u.ad)) throw hata('aileSayfa', kod, 'ad yok')
    return {
      marka_id: ref('katalog_marka', adaSlug(u.marka)),
      kod,
      ad: u.ad,
      slug_tr: tr,
      ...(en === null ? {} : { slug_en: en }),
      kaynak: KAYNAK_ETIKETI,
    }
  })
}

/** Slug'ın başındaki marka kodu (en uzun eşleşme); yoksa null. */
function markaOnekiBul(slug, markaKodlari) {
  const adaylar = markaKodlari.filter((m) => slug.startsWith(`${m}-`)).sort((a, b) => b.length - a.length)
  return adaylar[0] ?? null
}

function aileleriKur(adres, markaKodlari, kategori) {
  const yerTutucuKategori = []
  const satirlar = Object.entries(adres.aile).map(([kod, a]) => {
    slugKurala('aile', kod, kod, 'kod')
    const { tr, en } = ikiDilSlug('aile', kod, a, 'urunler', { enZorunlu: true })
    const markaTr = markaOnekiBul(tr, markaKodlari)
    const markaEn = markaOnekiBul(en, markaKodlari)
    if (markaTr === null || markaTr !== markaEn) {
      throw hata('aile', kod, `slug marka onekiyle baslamiyor ya da diller ayrisiyor (tr=${markaTr}, en=${markaEn}): ${tr}`)
    }
    let ustAile = null
    if (a.aile) {
      if (!Object.hasOwn(adres.aileSayfa, a.aile)) throw hata('aile', kod, `ust aile sayfasi ${JSON.stringify(a.aile)} tohumda yok`)
      if (adaSlug(adres.aileSayfa[a.aile].marka) !== markaTr) {
        throw hata('aile', kod, `marka (${markaTr}) ust aile markasiyla (${adaSlug(adres.aileSayfa[a.aile].marka)}) ayni olmali`)
      }
      ustAile = a.aile
    }
    // Kategori: yalnız canlı karşılığı olmayan seride, TR slug'ın sonundaki tür adresi TEK yaprakla eşleşiyorsa.
    let kategoriKodu = null
    if (!a.canliTr) {
      const eslesen = kategori.yaprakKodlar.filter((k) => tr.endsWith(`-${kategori.slugTr.get(k)}`))
      if (eslesen.length === 1) kategoriKodu = eslesen[0]
    }
    if (kategoriKodu === null) {
      kategoriKodu = YER_TUTUCU_KATEGORI
      yerTutucuKategori.push(kod)
    }
    return {
      marka_id: ref('katalog_marka', markaTr),
      kategori_id: ref('katalog_kategori', kategoriKodu),
      ...(ustAile === null ? {} : { ust_aile_id: ref('katalog_ust_aile', ustAile) }),
      kod,
      ad_tr: kod,
      slug_tr: tr,
      slug_en: en,
      kaynak: KAYNAK_ETIKETI,
    }
  })
  return { satirlar, yerTutucuKategori }
}

function modelleriKur(adres, atlanan) {
  const satirlar = []
  for (const [sku, m] of Object.entries(adres.model)) {
    if (!SKU.test(sku)) throw hata('model', sku, 'SKU deseni ^[A-Z0-9-]+$ degil')
    if (!m.aile) {
      atlanan.push({ tablo: 'katalog_model', anahtar: sku, neden: 'adres.json model kaydinda aile yok (katalog_model.aile_id zorunlu)' })
      continue
    }
    if (!Object.hasOwn(adres.aile, m.aile)) throw hata('model', sku, `aile ${JSON.stringify(m.aile)} tohumda yok`)
    // Model ayırıcısı tek kaynaktan (INV-YAYINDA-MODEL-6a): adres-haritasi-kurallar.mjs SON ayırıcıdan böler ve sku'yu doğrular.
    const slugDil = (dil) => {
      const tam = adresSlugu('model', sku, dil, m[dil], 'urunler')
      const sonuc = yoldanSlug(tam, dil, sku)
      if (sonuc.hata) throw hata('model', sku, `(${dil}) ${sonuc.hata}: ${tam}`)
      return slugKurala('model', sku, sonuc.slug, dil)
    }
    satirlar.push({
      aile_id: ref('katalog_aile', m.aile),
      sku,
      ad_tr: sku,
      slug_tr: slugDil('tr'),
      slug_en: slugDil('en'),
      kaynak: KAYNAK_ETIKETI,
    })
  }
  return satirlar
}

/**
 * adres.json (nesne) -> `{ adimlar, rapor }`. Girdiyi DEĞİŞTİRMEZ; aynı girdi aynı çıktıyı verir.
 * @param {object} adres
 */
export function tohumSatirlari(adres) {
  const atlanan = []
  const marka = markalariKur(adres)
  const kategori = kategorileriKur(adres, atlanan)
  const ustAile = ustAileleriKur(adres)
  const aile = aileleriKur(adres, marka.kodlar, kategori)
  const model = modelleriKur(adres, atlanan)

  const kategoriSatirlari = [...kategori.satirlar]
  if (aile.yerTutucuKategori.length > 0) {
    // Sayfasız başlık düğümü (M1: slug yalnız baslik=true satırda boş olabilir); altında kategori yok -> yaprak.
    kategoriSatirlari.push({
      kod: YER_TUTUCU_KATEGORI,
      kademe: 1,
      baslik: true,
      ad_tr: 'Yer tutucu (adres tohumu, kategori atanmamis seriler)',
      kaynak: KAYNAK_ETIKETI,
    })
  }
  const kademeler = [...new Set(kategoriSatirlari.map((s) => s.kademe))].sort((a, b) => a - b)
  const adimlar = [
    { tablo: 'katalog_marka', satirlar: marka.satirlar },
    ...kademeler.map((k) => ({ tablo: 'katalog_kategori', satirlar: kategoriSatirlari.filter((s) => s.kademe === k) })),
    { tablo: 'katalog_kategori_baglanti', satirlar: kategori.baglanti },
    { tablo: 'katalog_ust_aile', satirlar: ustAile },
    { tablo: 'katalog_aile', satirlar: aile.satirlar },
    { tablo: 'katalog_model', satirlar: model },
  ].filter((a) => a.satirlar.length > 0)

  const sayim = {}
  for (const a of adimlar) sayim[a.tablo] = (sayim[a.tablo] ?? 0) + a.satirlar.length
  return {
    adimlar,
    rapor: {
      sayim,
      yerTutucu: {
        markaAd: marka.yerTutucu,
        kategoriAd: kategori.yerTutucuAd,
        aileAd: aile.satirlar.length,
        modelAd: model.length,
        aileKategori: aile.yerTutucuKategori,
        kategoriSatiri: aile.yerTutucuKategori.length > 0 ? YER_TUTUCU_KATEGORI : null,
      },
      atlanan,
    },
  }
}
