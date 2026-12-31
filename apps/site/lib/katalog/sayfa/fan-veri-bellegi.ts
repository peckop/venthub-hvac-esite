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
 * KURALLAR:
 *  - Anahtar KİRACI + DİL (kural 12): `fanVeriBellegiAnahtari`. Girdi sayısı sınırlı (`EN_COK_GIRDI`); sınır aşılırsa en eski girdi atılır.
 *  - İlk okuma (anahtarda değer yok): tek uçuşlu tam okuma; hata FIRLATIR ve hiçbir şey saklanmaz (uç 503 verir).
 *  - Değer var ve taze: aynen döner, okuma yok.
 *  - Değer var ama bayat (webhook `fanVeriBelleginiDusur` ile SÜRÜMÜ artırdı ya da emniyet süresi doldu): ESKİ değer hemen döner,
 *    yenileme arkada tek uçuşla koşar; yenileme düşerse eski değer korunur (günlük uyarı), `YENILEME_HATA_BEKLEMESI_MS` sonra yeniden denenir.
 *  - ESKİ KALMA SÜRESİ (veri tazeliği; bu veri setinde FİYAT YOKTUR: model, eğri, ses, marka, kategori): normalde yenileme bitene kadar
 *    (soğuk okuma ~2-6 sn); veritabanı kesintisinde en çok `BELLEK_OMRU_MS` (24 saat, Next veri önbelleğinin emniyet kemeriyle aynı).
 *    Yayından kalkan model bu pencerede hesapla önerisinde görünebilir; ürün sayfası etkilenmez (kendi etiketli önbelleği).
 *  - Durum `globalThis`'te: webhook ucu ile hesapla ucu ayrı paketlerdir, modül durumu paylaşmazlar.
 */

/** Emniyet süresi: bu kadar eski değer bayat sayılır ve arkada yenilenir (Next veri önbelleğinin emniyet kemeriyle aynı: 24 saat). */
export const BELLEK_OMRU_MS = 24 * 60 * 60 * 1000
/** Yenileme düşerse bu süre dolmadan yeni yenileme başlatılmaz (kesinti sırasında her istek veritabanına yüklenmesin). */
export const YENILEME_HATA_BEKLEMESI_MS = 30_000
/** Süreçte tutulan en çok girdi (kiracı × dil); bugün 1 kiracı × 2 dil = 2. */
export const EN_COK_GIRDI = 8

interface Girdi {
  veri: FanVeriSeti
  kuruldu: number
  /** Kurulduğu andaki düşürme sürümü; güncel sürümden küçükse bayat. */
  surum: number
}

interface Kayit {
  girdiler: Map<string, Girdi>
  ucuslar: Map<string, Promise<FanVeriSeti>>
  sonHata: Map<string, number>
  surum: number
}

const ANAHTAR = Symbol.for('venthub.fan-veri-bellegi')

/** Kiracı + dil anahtarı (kural 12: kiracılar arası değer sızmaz). */
export function fanVeriBellegiAnahtari(kiraciId: string, dil: Dil): string {
  return `${kiraciId}|${dil}`
}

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

/** Webhook veri setini düşüren etiketi tazeleyince: tüm değerler bayat olur (bir sonraki okuma eskiyi sunar ve arkada yeniler). */
export function fanVeriBelleginiDusur(): void {
  kayit().surum++
}

/** Yalnız sınavlar için: süreç durumunu sıfırlar. */
export function fanVeriBellegiSifirla(): void {
  Reflect.deleteProperty(globalThis, ANAHTAR)
}

function sakla(k: Kayit, anahtar: string, girdi: Girdi): void {
  k.girdiler.delete(anahtar)
  k.girdiler.set(anahtar, girdi)
  while (k.girdiler.size > EN_COK_GIRDI) {
    const enEski = k.girdiler.keys().next()
    if (enEski.done === true) break
    k.girdiler.delete(enEski.value)
  }
}

function oku(k: Kayit, anahtar: string, yukle: () => Promise<FanVeriSeti>, simdi: () => number): Promise<FanVeriSeti> {
  const surdu = k.ucuslar.get(anahtar)
  if (surdu !== undefined) return surdu
  // Sürüm okuma BAŞLARKEN alınır: okuma sürerken webhook gelirse kurulan değer bayat doğar ve bir sonraki okuma yeniler.
  const surum = k.surum
  const ucus = yukle()
    .then((veri) => {
      sakla(k, anahtar, { veri, kuruldu: simdi(), surum })
      k.sonHata.delete(anahtar)
      return veri
    })
    .finally(() => {
      k.ucuslar.delete(anahtar)
    })
  k.ucuslar.set(anahtar, ucus)
  return ucus
}

export interface BellekSecenekleri {
  /** Arka plan yenilemesi için ayrı okuyucu (günlükte kaynağı `yenileme` yazan); verilmezse `yukle` kullanılır. */
  yenile?: () => Promise<FanVeriSeti>
  simdi?: () => number
}

/**
 * `yukle` veri setini kurar (soğuk okuma); değer süreçte tutulur. `secenek.simdi` yalnız sınavlar için enjekte edilir.
 * Bayat değerde eskiyi hemen verir, yenilemeyi arkada başlatır; yenileme hatası eski değeri bozmaz.
 */
export function fanVeriBellegindenOku(anahtar: string, yukle: () => Promise<FanVeriSeti>, secenek: BellekSecenekleri = {}): Promise<FanVeriSeti> {
  const simdi = secenek.simdi ?? Date.now
  const k = kayit()
  const girdi = k.girdiler.get(anahtar)
  if (girdi === undefined) return oku(k, anahtar, yukle, simdi)
  const bayat = girdi.surum !== k.surum || simdi() - girdi.kuruldu >= BELLEK_OMRU_MS
  const beklemede = simdi() - (k.sonHata.get(anahtar) ?? Number.NEGATIVE_INFINITY) < YENILEME_HATA_BEKLEMESI_MS
  if (bayat && !beklemede && !k.ucuslar.has(anahtar)) {
    oku(k, anahtar, secenek.yenile ?? yukle, simdi).catch((hata: unknown) => {
      k.sonHata.set(anahtar, simdi())
      gunluk('uyari', 'hesapla-fan-veri-seti-yenileme-hatasi', { anahtar, neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
    })
  }
  return Promise.resolve(girdi.veri)
}
