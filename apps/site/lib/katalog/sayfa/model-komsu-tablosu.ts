import type { ModelKomsusu, ModelSayfaVerisi } from './model-sayfasi'
import { mesafeKumesi } from './ses-mesafe'

/**
 * Komşu model tablosunun saf kurucusu (MD-46; prototip `Urun.dc` `seriSatirlari`). Her komşu bir sütun; satırlar Debi, Statik basınç, Güç ve
 * Ses. Bu modelin sütunu `secili` olur; sütun başlığı ("Ø100") modelin çapından, aynı çapta birden çok model varsa ad farkıyla ("Ø125 T")
 * ayrışır; çapsız modelde kısa model adı yazılır (prototip `Urun.dc.html` `kolonlar`: ad, seri adının sözcükleri ve çap atılarak kalan kısım;
 * kalan yoksa tam ad). Hiçbir sütunda değeri olmayan satır tabloya girmez. Girdi değişmez.
 */

export interface KomsuTablosuEtiketleri {
  debi: string
  basinc: string
  guc: string
  /** Ses satırının mesafesiz adı ("Ses · Lp"): mesafe bilinmiyorsa ya da hücreler farklı mesafedeyse satır adı budur (başlıkta mesafe iddiası yok). */
  ses: string
  /** Tüm ses hücreleri AYNI bilinen mesafedeyse satır adı ("Ses · Lp 3 m"); mesafe sayısı sözlük şablonuna gömülür (URN-341). */
  sesMesafeli?: (m: number) => string
  /** Hücreler farklı mesafedeyse (2 m ve 3 m) her hücrenin değeri kendi mesafesini yazar ("35,3 (3 m)"). Verilmezse karışık satırda mesafe yazılmaz. */
  hucreMesafeli?: (deger: string, m: number) => string
  /** "bu model". */
  buModel: string
  /** "Değerler en yüksek kademede, katalog tablosundan." */
  not: string
}

export interface KomsuTablosuVerisi {
  kolonlar: Array<{ kisa: string; tam: string; href?: string }>
  satirlar: Array<{ ad: string; birim: string; degerler: Array<string | null> }>
  secili: number
  seciliEtiketi: string
  not: string
}

const SATIRLAR = [
  { alan: 'debi', birim: 'm³/h' },
  { alan: 'basinc', birim: 'Pa' },
  { alan: 'guc', birim: 'W' },
  { alan: 'ses', birim: 'dB(A)' },
] as const satisfies ReadonlyArray<{ alan: keyof ModelKomsusu['tablo']; birim: string }>

const kucuk = (w: string): string => w.toLocaleLowerCase('en-US')
const sozcukler = (s: string): string[] => s.split(/\s+/).filter((w) => w !== '')

/** Model adından atılacak sözcükler (büyük/küçük harf farkı yok) çıkarılır: "LINEO 160 T QUIET" − {lineo, quiet} = "160 T". */
function serisiz(ad: string, atilan: ReadonlySet<string>): string[] {
  return sozcukler(ad).filter((w) => !atilan.has(kucuk(w)))
}

/** Çip etiketi: çaplıda "Ø<çap>" (+ aynı çaptaki komşu varsa kalan sözcükler), çapsızda kalan sözcükler; kalan yoksa tam ad (çip asla boş kalmaz). */
function etiketle(k: ModelKomsusu, komsular: readonly ModelKomsusu[], kalan: readonly string[]): string {
  if (k.cap === undefined) return kalan.join(' ') || k.ad
  const ayni = komsular.filter((x) => x.cap === k.cap).length > 1
  const ek = ayni ? kalan.filter((w) => w !== String(k.cap)).join(' ') : ''
  return `\u00D8${k.cap}${ek === '' ? '' : ` ${ek}`}`
}

/**
 * Sütun başlıkları. Atılacak sözcükler = üst aile adı + seri (aile) adı sözcükleri (URN-414: canlıda üst aile "CA MD", aile "VORT Commercial In-Line
 * Yuvarlak Kanal Fanları", model "CA 150 Q MD" → "Ø150 Q"). Atma iki sütunu AYNI yazıya düşürürse (seri adındaki sözcük iki modeli ayırıyorsa) o gruptaki
 * modellerde ortak olmayan, yani ayırt eden sözcükler geri kalır; ortak sözcükler atılmış kalır.
 */
function kisaAdlar(komsular: readonly ModelKomsusu[], atilanAdlar: readonly string[]): string[] {
  const atilan = new Set(atilanAdlar.flatMap((a) => sozcukler(a).map(kucuk)))
  const etiketler = komsular.map((k) => etiketle(k, komsular, serisiz(k.ad, atilan)))
  const gruplar = new Map<string, number[]>()
  etiketler.forEach((e, i) => gruplar.set(e, [...(gruplar.get(e) ?? []), i]))
  for (const idx of gruplar.values()) {
    if (idx.length < 2) continue
    const kumeler = idx.map((i) => new Set(sozcukler(komsular[i]?.ad ?? '').map(kucuk)))
    // Atılmış sözcüklerden yalnız gruptaki HER modelde geçenler atılı kalır; bazı modellerde olmayan (ayıran) sözcük geri gelir.
    const ortak = new Set([...(kumeler[0] ?? [])].filter((w) => atilan.has(w) && kumeler.every((s) => s.has(w))))
    for (const i of idx) {
      const k = komsular[i]
      if (k !== undefined) etiketler[i] = etiketle(k, komsular, serisiz(k.ad, ortak))
    }
  }
  return etiketler
}

/**
 * Seri modelleri, prototipteki "ayni" listesi (`Urun.dc.html`): bu modelle AYNI motor tipindekiler (AC sayfasında AC modeller; motoru bilinmeyen model
 * hepsini görür) ve debiye göre artan sırada (debisi olmayan sona, eşitlikte girdi sırası). "12 model · AC", komşu tablosu ve çekmece bunu kullanır; çap +
 * motor seçicisi ise serinin BÜTÜN modellerini okur (motor ekseni). Girdi değişmez.
 */
export function seriModelleri(sku: string, komsular: readonly ModelKomsusu[]): ModelKomsusu[] {
  const motor = komsular.find((k) => k.sku === sku)?.motor
  const ayni = motor === undefined ? [...komsular] : komsular.filter((k) => k.motor === motor)
  return ayni
    .map((k, i) => ({ k, i }))
    .sort((a, b) => (a.k.debiSayi ?? Number.POSITIVE_INFINITY) - (b.k.debiSayi ?? Number.POSITIVE_INFINITY) || a.i - b.i)
    .map((x) => x.k)
}

export function komsuTablosuKur(veri: Pick<ModelSayfaVerisi, 'sku' | 'komsular' | 'seriAdi' | 'seriTamAdi' | 'seriUstAdi'>, e: KomsuTablosuEtiketleri): KomsuTablosuVerisi {
  const komsular = veri.komsular
  // Prototip `Urun.dc` seriTablo: ad, seri adının sözcükleri ve çap atılarak kalan kısım yazılır ("Ø150 Q"); atılan sözcükler üst aile adı + serinin TAM adı
  // (kısa ad yalnız tam ad yoksa). Canlıda "CA"/"MD" model adında geçer ama aile adında değil, üst aile adındadır (URN-414).
  const kisalar = kisaAdlar(komsular, [veri.seriUstAdi ?? '', veri.seriTamAdi ?? veri.seriAdi ?? ''])
  const kolonlar = komsular.map((k, i) => ({
    kisa: kisalar[i] ?? k.ad,
    tam: k.ad,
    ...(k.href === undefined || k.sku === veri.sku ? {} : { href: k.href }),
  }))
  const satirlar = SATIRLAR.flatMap((r) => {
    let degerler = komsular.map((k) => k.tablo[r.alan])
    if (degerler.every((d) => d === null)) return []
    let ad = e[r.alan]
    if (r.alan === 'ses') {
      // Ses satırı (URN-341): bu modelin hücresi kademe Lp'sidir (kendi mesafesiyle), komşular `noise_lpa_3m_db`dir (3 m). Hepsi aynı bilinen mesafedeyse satır adı
      // mesafeyi yazar; hiçbirinin mesafesi yoksa yazmaz; karışıksa (2 m ve 3 m, ya da bilinen ve bilinmeyen) başlıkta iddia yok, mesafe HÜCREDE yazılır.
      const dolu = komsular.filter((k) => k.tablo.ses !== null)
      const kume = mesafeKumesi(dolu.map((k) => k.tablo.sesMesafe))
      if (kume.tur === 'tek' && e.sesMesafeli !== undefined) ad = e.sesMesafeli(kume.m)
      else if (kume.tur === 'karisik' && e.hucreMesafeli !== undefined) {
        const hucreMesafeli = e.hucreMesafeli
        degerler = komsular.map((k) => (k.tablo.ses === null || k.tablo.sesMesafe === null ? k.tablo.ses : hucreMesafeli(k.tablo.ses, k.tablo.sesMesafe)))
      }
    }
    return [{ ad, birim: r.birim, degerler }]
  })
  return { kolonlar, satirlar, secili: komsular.findIndex((k) => k.sku === veri.sku), seciliEtiketi: e.buModel, not: e.not }
}
