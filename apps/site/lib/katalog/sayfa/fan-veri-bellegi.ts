import type { Dil } from '@/lib/dil'
import type { FanVeriSeti } from '@/lib/hesaplayici/fan-tipler'
import { gunluk } from '@/lib/tazeleme/gunluk'

/**
 * Hesapla fan veri setinin SÜREÇ İÇİ son-iyi-değer katmanı (URN-436, düşme kaydı 31 Aralık).
 *
 * NEDEN: veri seti Next `unstable_cache` girdisidir (etiketli, webhook düşürür). Yayında girdi, tazeleme çağrısı olmadan
 * ısıtmadan 4 dk sonra da bulunamadı (tr 5,8 sn, ziyaretçi soğuk okumayı bekledi). Yerel deney (Next'in kendi `FileSystemCache`i):
 * bellek LRU'dan atılan girdi, disk yazımı çalışıyorsa diskten geri okunur; yani atım tek başına açıklamaz. Yayın günlüğünde
 * 10:59-11:03 arası webhook satırı ve "Failed to update prerender cache" uyarısı yok; asıl sebep ayrışmadı. Bu katman sebepten
 * BAĞIMSIZ koruma verir: süreçte bir kez kurulan değer, düşürülene (webhook) ya da emniyet süresi dolana dek ziyaretçiye soğuk
 * okuma yaptırmaz.
 *
 * TAZELİK ZAMAN DAMGASIYLA ÖLÇÜLÜR (sürümle değil): değer, veritabanından OKUNDUĞU anı (`okunduMs`) taşır; bu damga Next
 * önbellek girdisinin İÇİNDE saklanır. `max` profilli tazelemede Next eski girdiyi sunup arkada yeniler; bellek yenilemesi o eski
 * girdiyi alırsa damgası webhook anından eski kalır ve değer BAYAT sayılmaya devam eder (yeniden denenir), "taze" diye saklanmaz.
 * `revalidateTag` etiketleri isteğin sonunda işlendiği için araya giren okuma da aynı yolla yakalanır.
 *
 * KURALLAR:
 *  - Anahtar KİRACI + DİL (kural 12): `fanVeriBellegiAnahtari`. Girdi sayısı sınırlı (`EN_COK_GIRDI`); sınır aşılırsa en eski girdi atılır.
 *  - İlk okuma (anahtarda değer yok): tek uçuşlu tam okuma; hata FIRLATIR ve hiçbir şey saklanmaz (uç 503 verir).
 *  - Değer var ve taze: aynen döner, okuma yok.
 *  - `max` (içerik: ad, kapak, sıra...): `fanVeriBelleginiDusur()`; değer bayat olur, ESKİ değer hemen döner, yenileme arkada tek uçuşla koşar.
 *    Yenileme düşerse eski değer korunur (günlük uyarı), `YENILEME_HATA_BEKLEMESI_MS` sonra; yenileme hâlâ bayat dönerse
 *    `TEKRAR_ARALIGI_MS` sonra yeniden denenir. Bu profilde eski kalma süresi: yenileme bitene dek (soğuk okuma ~2-6 sn).
 *  - `anlik` (yayın durumu: model yayından kalkar ya da çıkar): rendering-cache-standard "ilk ziyaretçi eskiyi görmez" der;
 *    `fanVeriBelleginiDusur({ anlik: true })` o andan ÖNCE okunmuş her değeri kabul dışı yapar: ziyaretçi eskiyi ASLA görmez, taze okumayı BEKLER
 *    (en çok `TEKRAR_SAYISI` deneme; Next etiketi henüz işlemediyse bayat girdi kabul edilmez, kısa aralıkla yeniden okunur).
 *  - Isıtma isteği (`bekle: true`) bayat değeri de beklemeden dönmez: yenilemeyi bekler (webhook sonrası ısıtma gerçekten ısıtsın).
 *  - VERİ SETİNDE FİYAT YOKTUR (model, eğri, ses, marka, kategori). Veritabanı kesintisinde en çok `BELLEK_OMRU_MS` (24 saat, Next veri
 *    önbelleğinin emniyet kemeriyle aynı) eski kalır; `anlik` olaydan sonra kesintide ziyaretçi 503 görür, eski değer sunulmaz.
 *  - Durum `globalThis`'te: webhook ucu ile hesapla ucu ayrı paketlerdir, modül durumu paylaşmazlar.
 */

/** Emniyet süresi: bu kadar eski değer bayat sayılır ve arkada yenilenir (Next veri önbelleğinin emniyet kemeriyle aynı: 24 saat). */
export const BELLEK_OMRU_MS = 24 * 60 * 60 * 1000
/** Yenileme düşerse bu süre dolmadan yeni yenileme başlatılmaz (kesinti sırasında her istek veritabanına yüklenmesin). */
export const YENILEME_HATA_BEKLEMESI_MS = 30_000
/** Yenileme hâlâ bayat değer döndürdüyse (Next eski girdiyi sundu) yeniden deneme aralığı; bekleyen yollarda denemeler arası uyku. */
export const TEKRAR_ARALIGI_MS = 1_000
/** Bekleyen yolda (anlik, ısıtma) en çok deneme. */
export const TEKRAR_SAYISI = 3
/** Süreçte tutulan en çok girdi (kiracı × dil); bugün 1 kiracı × 2 dil = 2. */
export const EN_COK_GIRDI = 8

/** Önbelleğe (Next girdisi ve bellek) giden değer: veri + veritabanından okunduğu an (epoch ms, okuma BAŞLARKEN alınır). */
export interface OkunmusFanVeri {
  veri: FanVeriSeti
  okunduMs: number
}

interface Bekleme {
  bas: number
  sure: number
}

interface Kayit {
  girdiler: Map<string, OkunmusFanVeri>
  ucuslar: Map<string, Promise<OkunmusFanVeri>>
  bekleme: Map<string, Bekleme>
  /** Son webhook anı (epoch ms): bu andan önce ya da bu anda okunmuş değer bayattır. */
  dusurmeMs: number
  /** Son `anlik` webhook anı: bu andan önce ya da bu anda okunmuş değer KABUL DIŞIDIR (sunulmaz). */
  anlikMs: number
}

const ANAHTAR = Symbol.for('venthub.fan-veri-bellegi')

/** Kiracı + dil anahtarı (kural 12: kiracılar arası değer sızmaz). */
export function fanVeriBellegiAnahtari(kiraciId: string, dil: Dil): string {
  return `${kiraciId}|${dil}`
}

function kayitMi(x: unknown): x is Kayit {
  return typeof x === 'object' && x !== null && 'girdiler' in x && x.girdiler instanceof Map && 'dusurmeMs' in x && typeof x.dusurmeMs === 'number'
}

function kayit(): Kayit {
  const mevcut: unknown = Reflect.get(globalThis, ANAHTAR)
  if (kayitMi(mevcut)) return mevcut
  const yeni: Kayit = { girdiler: new Map(), ucuslar: new Map(), bekleme: new Map(), dusurmeMs: Number.NEGATIVE_INFINITY, anlikMs: Number.NEGATIVE_INFINITY }
  Reflect.set(globalThis, ANAHTAR, yeni)
  return yeni
}

export interface DusurmeSecenekleri {
  /** Webhook profili `anlik` (yayın durumu): eski değer artık sunulmaz, okuma taze değeri bekler. */
  anlik?: boolean
  simdi?: () => number
}

/**
 * Webhook veri setini düşüren etiketi tazeleyince: o andan önce okunmuş değer bayat olur. `anlik` ise ayrıca kabul dışı olur
 * (bellekteki girdiler ve uçuştaki okumalar silinir; uçuştaki okuma sonucu saklanmaz).
 */
export function fanVeriBelleginiDusur(secenek: DusurmeSecenekleri = {}): void {
  const k = kayit()
  const an = (secenek.simdi ?? Date.now)()
  k.dusurmeMs = an
  if (secenek.anlik === true) {
    k.anlikMs = an
    k.girdiler.clear()
    k.ucuslar.clear()
    k.bekleme.clear()
  }
}

/** Yalnız sınavlar için: süreç durumunu sıfırlar. */
export function fanVeriBellegiSifirla(): void {
  Reflect.deleteProperty(globalThis, ANAHTAR)
}

function sakla(k: Kayit, anahtar: string, g: OkunmusFanVeri): void {
  k.girdiler.delete(anahtar)
  k.girdiler.set(anahtar, g)
  while (k.girdiler.size > EN_COK_GIRDI) {
    const enEski = k.girdiler.keys().next()
    if (enEski.done === true) break
    k.girdiler.delete(enEski.value)
  }
}

const kabulEdilir = (k: Kayit, g: OkunmusFanVeri): boolean => g.okunduMs > k.anlikMs
const bayatMi = (k: Kayit, g: OkunmusFanVeri, simdi: () => number): boolean => g.okunduMs <= k.dusurmeMs || simdi() - g.okunduMs >= BELLEK_OMRU_MS

function oku(k: Kayit, anahtar: string, okuyucu: () => Promise<OkunmusFanVeri>): Promise<OkunmusFanVeri> {
  const surdu = k.ucuslar.get(anahtar)
  if (surdu !== undefined) return surdu
  const ucus: Promise<OkunmusFanVeri> = okuyucu()
    .then((g) => {
      // `anlik` düşürme uçuşu sildiyse bu sonuç eski bir okumadır: saklanmaz (çağırana yine döner, çağıran kabul edilirliği ayrıca denetler).
      if (k.ucuslar.get(anahtar) === ucus) sakla(k, anahtar, g)
      return g
    })
    .finally(() => {
      if (k.ucuslar.get(anahtar) === ucus) k.ucuslar.delete(anahtar)
    })
  k.ucuslar.set(anahtar, ucus)
  return ucus
}

export interface BellekSecenekleri {
  /** Arka plan yenilemesi için ayrı okuyucu (günlükte kaynağı `yenileme` yazan); verilmezse `yukle` kullanılır. */
  yenile?: () => Promise<OkunmusFanVeri>
  /** `anlik` düşürmeden sonra Next önbelleği hâlâ eski döndürürse SON denemede önbelleği atlayıp doğrudan veritabanından okur (okunduMs okuma başında alınır). */
  dogrudan?: () => Promise<OkunmusFanVeri>
  /** Bayat değerde yenilemeyi BEKLE (ısıtma isteği); yoksa eski değer hemen döner. */
  bekle?: boolean
  simdi?: () => number
  /** Bekleyen yollarda denemeler arası uyku; sınavlarda enjekte edilir. */
  uyku?: (ms: number) => Promise<void>
}

const gercekUyku = (ms: number): Promise<void> => new Promise((coz) => setTimeout(coz, ms))

/** Bekleyen yol: `yeterli` olana dek en çok `TEKRAR_SAYISI` okuma; son denemede ne dönerse onu verir (ısıtma yolu: `max` eskiyi tolere eder). */
async function bekleyerekOku(k: Kayit, anahtar: string, okuyucu: () => Promise<OkunmusFanVeri>, yeterli: (g: OkunmusFanVeri) => boolean, uyku: (ms: number) => Promise<void>): Promise<OkunmusFanVeri> {
  let son: OkunmusFanVeri | undefined
  for (let deneme = 0; deneme < TEKRAR_SAYISI; deneme++) {
    if (deneme > 0) await uyku(TEKRAR_ARALIGI_MS)
    son = await oku(k, anahtar, okuyucu)
    if (yeterli(son)) return son
  }
  if (son === undefined) throw new Error('fan veri bellegi: okuma yapılmadı')
  return son
}

/**
 * `anlik` yolu: değer KABUL EDİLİR olana dek en çok `TEKRAR_SAYISI - 1` okuma (Next önbelleği üzerinden); hâlâ eski dönüyorsa SON deneme Next
 * önbelleğini atlayıp veritabanından doğrudan okur. Eski değer ASLA dönmez: doğrudan okuma yoksa ya da düşerse FIRLATIR (uç 503 verir).
 * Doğrudan okuma `anlik` düşürmeden SONRA başladığı için damgası `anlikMs`in üstüne alınır.
 */
async function tazeOku(k: Kayit, anahtar: string, okuyucu: () => Promise<OkunmusFanVeri>, dogrudan: (() => Promise<OkunmusFanVeri>) | undefined, uyku: (ms: number) => Promise<void>): Promise<OkunmusFanVeri> {
  for (let deneme = 0; deneme < TEKRAR_SAYISI - 1; deneme++) {
    if (deneme > 0) await uyku(TEKRAR_ARALIGI_MS)
    const g = await oku(k, anahtar, okuyucu)
    if (kabulEdilir(k, g)) return g
  }
  if (dogrudan === undefined) throw new Error('fan veri bellegi: anlik düşürmeden sonra taze okuma alınamadı')
  await uyku(TEKRAR_ARALIGI_MS)
  return dogrudanOku(k, anahtar, dogrudan)
}

/**
 * Doğrudan okuma AYRI uçuş anahtarıyla koşar (`anahtar|dogrudan`): Next yolunda uçuşta olan eski bir okumaya katılmaz. Damga, okuma BAŞLARKEN görülen
 * `anlikMs`in üstüne alınır (okuma sürerken yeni bir `anlik` gelirse damga onu geçmez); dönüşte sonuç yine `kabulEdilir` ile doğrulanır, kabul
 * edilmezse FIRLATIR (eski/yarışta kalmış değer ne saklanır ne verilir).
 */
async function dogrudanOku(k: Kayit, anahtar: string, dogrudan: () => Promise<OkunmusFanVeri>): Promise<OkunmusFanVeri> {
  const uAnahtar = `${anahtar}|dogrudan`
  let ucus = k.ucuslar.get(uAnahtar)
  if (ucus === undefined) {
    const baslangicAnlik = k.anlikMs
    const yeni: Promise<OkunmusFanVeri> = dogrudan()
      .then((d) => ({ veri: d.veri, okunduMs: Math.max(d.okunduMs, baslangicAnlik + 1) }))
      .finally(() => {
        if (k.ucuslar.get(uAnahtar) === yeni) k.ucuslar.delete(uAnahtar)
      })
    k.ucuslar.set(uAnahtar, yeni)
    ucus = yeni
  }
  const g = await ucus
  if (!kabulEdilir(k, g)) throw new Error('fan veri bellegi: doğrudan okuma sürerken yeni anlik düşürme geldi')
  sakla(k, anahtar, g)
  return g
}

/**
 * `yukle` veri setini kurar (soğuk okuma); değer süreçte tutulur. `secenek.simdi` ve `secenek.uyku` yalnız sınavlar için enjekte edilir.
 * Bayat ama kabul edilir değerde eskiyi hemen verir (ısıtma isteğinde yenilemeyi bekler), yenilemeyi arkada başlatır; yenileme hatası eski değeri bozmaz.
 */
export async function fanVeriBellegindenOku(anahtar: string, yukle: () => Promise<OkunmusFanVeri>, secenek: BellekSecenekleri = {}): Promise<FanVeriSeti> {
  const simdi = secenek.simdi ?? Date.now
  const uyku = secenek.uyku ?? gercekUyku
  const yenile = secenek.yenile ?? yukle
  const k = kayit()
  const mevcut = k.girdiler.get(anahtar)

  if (mevcut === undefined || !kabulEdilir(k, mevcut)) {
    // Değer yok ya da `anlik` düşürmeden önce okunmuş: eski sunulmaz, taze okuma beklenir.
    return (await tazeOku(k, anahtar, yukle, secenek.dogrudan, uyku)).veri
  }
  if (!bayatMi(k, mevcut, simdi)) return mevcut.veri

  if (secenek.bekle === true) {
    try {
      const g = await bekleyerekOku(k, anahtar, yenile, (x) => !bayatMi(k, x, simdi), uyku)
      return g.veri
    } catch (hata: unknown) {
      gunluk('uyari', 'hesapla-fan-veri-seti-yenileme-hatasi', { anahtar, neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
      // Beklerken `anlik` düşürme gelmiş olabilir: eski değer yalnız hâlâ kabul edilirse döner; değilse taze okuma (doğrudan) ya da fırlat.
      if (kabulEdilir(k, mevcut)) return mevcut.veri
      return (await tazeOku(k, anahtar, yukle, secenek.dogrudan, uyku)).veri
    }
  }

  const bekleme = k.bekleme.get(anahtar)
  const beklemede = bekleme !== undefined && simdi() - bekleme.bas < bekleme.sure
  if (!beklemede && !k.ucuslar.has(anahtar)) {
    oku(k, anahtar, yenile)
      .then((g) => {
        if (bayatMi(k, g, simdi)) k.bekleme.set(anahtar, { bas: simdi(), sure: TEKRAR_ARALIGI_MS })
        else k.bekleme.delete(anahtar)
      })
      .catch((hata: unknown) => {
        k.bekleme.set(anahtar, { bas: simdi(), sure: YENILEME_HATA_BEKLEMESI_MS })
        gunluk('uyari', 'hesapla-fan-veri-seti-yenileme-hatasi', { anahtar, neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
      })
  }
  return mevcut.veri
}
