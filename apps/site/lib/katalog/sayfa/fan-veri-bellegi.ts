import type { Dil } from '@/lib/dil'
import type { FanVeriSeti } from '@/lib/hesaplayici/fan-tipler'
import { gunluk } from '@/lib/tazeleme/gunluk'

/**
 * Hesapla fan veri setinin SÜREÇ İÇİ son-iyi-değer katmanı (URN-436, düşme kaydı 31 Aralık).
 *
 * NEDEN: veri seti Next `unstable_cache` girdisidir (etiketli, webhook düşürür). Yayında girdi, tazeleme çağrısı olmadan
 * ısıtmadan 4 dk sonra da bulunamadı (tr 5,8 sn, ziyaretçi soğuk okumayı bekledi); Next'in veri önbelleğini düşüren yollar
 * (bellek LRU atımı + disk, etiket bayatlığı, soft etiketler) günlükten ayrışmıyor. Bu katman sebepten BAĞIMSIZ koruma
 * verir: süreçte bir kez kurulan değer, açıkça düşürülene (webhook) ya da emniyet süresi dolana dek ziyaretçiye hiç
 * soğuk okuma yaptırmaz.
 *
 * KURALLAR:
 *  - İlk okuma (süreçte değer yok): tek uçuşlu tam okuma; hata FIRLATIR ve hiçbir şey saklanmaz (uç 503 verir).
 *  - Değer var ve taze: aynen döner, okuma yok.
 *  - Değer var ama bayat (webhook `fanVeriBelleginiDusur` çağırdı ya da emniyet süresi doldu): ESKİ değer hemen döner, yenileme
 *    arkada tek uçuşla koşar; yenileme düşerse eski değer korunur (günlük uyarı), kısa süre sonra yeniden denenir.
 *  - Durum `globalThis`'te: webhook ucu ile hesapla ucu ayrı paketlerdir, modül durumu paylaşmazlar.
 *  - Kiracı yok: vitrinde tek kiracı vardır (dil başına tek girdi); çok kiracılı kullanıma geçilirse anahtar kiracıyı da taşımalıdır (kural 12).
 */

/** Emniyet süresi: bu kadar eski değer bayat sayılır ve arkada yenilenir (Next veri önbelleğinin emniyet kemeriyle aynı: 24 saat). */
export const BELLEK_OMRU_MS = 24 * 60 * 60 * 1000
/** Yenileme düşerse bu süre dolmadan yeni yenileme başlatılmaz (kesinti sırasında her istek veritabanına yüklenmesin). */
export const YENILEME_HATA_BEKLEMESI_MS = 30_000

interface Girdi {
  veri: FanVeriSeti
  kuruldu: number
  /** Kurulduğu andaki düşürme sürümü; güncel sürümden küçükse bayat. */
  surum: number
}

interface Kayit {
  girdiler: Map<Dil, Girdi>
  ucuslar: Map<Dil, Promise<FanVeriSeti>>
  sonHata: Map<Dil, number>
  surum: number
}

const ANAHTAR = Symbol.for('venthub.fan-veri-bellegi')

function kayitMi(x: unknown): x is Kayit {
  return typeof x === 'object' && x !== null && 'girdiler' in x && x.girdiler instanceof Map && 'surum' in x && typeof x.surum === 'number'
}

function kayit(): Kayit {
  const mevcut: unknown = Reflect.get(globalThis, ANAHTAR)
  if (kayitMi(mevcut)) return mevcut
  const yeni: Kayit = { girdiler: new Map(), ucuslar: new Map(), sonHata: new Map(), surum: 0 }
  Reflect.set(globalThis, ANAHTAR, yeni)
  return yeni
}

/** Webhook veri setini düşüren etiketi tazeleyince: mevcut değer bayat olur (bir sonraki okuma eskiyi sunar ve arkada yeniler). */
export function fanVeriBelleginiDusur(): void {
  kayit().surum++
}

/** Yalnız sınavlar için: süreç durumunu sıfırlar. */
export function fanVeriBellegiSifirla(): void {
  Reflect.deleteProperty(globalThis, ANAHTAR)
}

function oku(k: Kayit, dil: Dil, yukle: () => Promise<FanVeriSeti>, simdi: () => number): Promise<FanVeriSeti> {
  const surdu = k.ucuslar.get(dil)
  if (surdu !== undefined) return surdu
  // Sürüm okuma BAŞLARKEN alınır: okuma sürerken webhook gelirse kurulan değer bayat doğar ve bir sonraki okuma yeniler.
  const surum = k.surum
  const ucus = yukle()
    .then((veri) => {
      k.girdiler.set(dil, { veri, kuruldu: simdi(), surum })
      k.sonHata.delete(dil)
      return veri
    })
    .finally(() => {
      k.ucuslar.delete(dil)
    })
  k.ucuslar.set(dil, ucus)
  return ucus
}

/**
 * `yukle` veri setini kurar (soğuk okuma); değer süreçte tutulur. `secenek.simdi` yalnız sınavlar için enjekte edilir.
 * Bayat değerde eskiyi hemen verir, yenilemeyi arkada başlatır; yenileme hatası eski değeri bozmaz.
 */
export interface BellekSecenekleri {
  /** Arka plan yenilemesi için ayrı okuyucu (günlükte kaynağı `yenileme` yazan); verilmezse `yukle` kullanılır. */
  yenile?: () => Promise<FanVeriSeti>
  simdi?: () => number
}

export function fanVeriBellegindenOku(dil: Dil, yukle: () => Promise<FanVeriSeti>, secenek: BellekSecenekleri = {}): Promise<FanVeriSeti> {
  const simdi = secenek.simdi ?? Date.now
  const k = kayit()
  const girdi = k.girdiler.get(dil)
  if (girdi === undefined) return oku(k, dil, yukle, simdi)
  const bayat = girdi.surum !== k.surum || simdi() - girdi.kuruldu >= BELLEK_OMRU_MS
  const beklemede = simdi() - (k.sonHata.get(dil) ?? Number.NEGATIVE_INFINITY) < YENILEME_HATA_BEKLEMESI_MS
  if (bayat && !beklemede && !k.ucuslar.has(dil)) {
    oku(k, dil, secenek.yenile ?? yukle, simdi).catch((hata: unknown) => {
      k.sonHata.set(dil, simdi())
      gunluk('uyari', 'hesapla-fan-veri-seti-yenileme-hatasi', { dil, neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
    })
  }
  return Promise.resolve(girdi.veri)
}
