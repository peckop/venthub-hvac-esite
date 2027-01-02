import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Katalog okumalarının SOĞUK yol süre dökümü (URN-436). Hesapla veri seti soğuk kurulurken `modeller` 14 sn ve `kademe` 9 sn sürdü, canlı DB'de aynı sorgular
 * 28 ms'dir (EXPLAIN ANALYZE): sürenin DB dışında nerede harcandığını ayıran üç kalem burada toplanır:
 *  1. istek: PostgREST isteğinin `await`i (supabase-js: ağ + yanıt gövdesinin çözülmesi; ikisi kütüphane içinde ayrılamaz),
 *  2. dönüştürme: önbellek parçasının okuma geri çağrısının kalanı (satırları haritaya çevirme; süre - istek - yeniden deneme beklemesi),
 *  3. önbellek: `katalogOnbellegi` toplam süresi - okuma geri çağrısı (girdi arama + yazım + JSON).
 *
 * MALİYET: ölçüm YALNIZ `okumaOlcumuKapsaminda` içinde çalışır (soğuk veri seti koşusu). Kapsam yoksa her giriş noktası tek `getStore()` aramasıyla çıkar:
 * `performance.now`, `JSON.stringify` ve kayıt tutma yoktur. Bu modül `supabase` bağlamaz (DI kuralı: istemci çağıranda kalır). Kişisel veri taşımaz:
 * yalnız önbellek girdisi adı, ms, satır ve tahmini bayt (`JSON.stringify` uzunluğu; ham gövde boyutuna supabase-js erişim vermez).
 */

/** Bir okuma kümesinin (önbellek parçası ya da parçasız okumalar) toplayıcısı. Süreler ms. */
export interface OkumaKaydi {
  /** `await sorgu` süreleri toplamı (yeniden denemeler dahil). */
  istekMs: number
  /** Yeniden deneme beklemesi toplamı. */
  bekleMs: number
  /** Atılan istek sayısı (yeniden denemeler dahil). */
  istekSayisi: number
  /** İlk denemeden sonraki ek istekler. */
  yenidenDeneme: number
  /** Yeniden denemeye yol açan hata kodları (sıra: deneme sırası); 57014 mü 25P02 mi ayrışsın (URN-436). */
  yenidenKodlar: string[]
  /** Dönen satır sayısı (`listeOku` dizi uzunluğu, `tekilOku` 1 ya da 0). */
  satir: number
  /** Tahmini bayt: sonuç satırlarının `JSON.stringify` uzunluğu (UTF-8). Ham ağ gövdesi değildir. */
  bayt: number
}

/** Bir `katalogOnbellegi` çağrısının (önbellek parçasının) ölçümü. */
export interface ParcaOlcumu extends OkumaKaydi {
  /** Önbellek girdisinin kararlı adı (`katalogOnbellegi` `ad`). */
  ad: string
  /** Parçanın bağlı olduğu veri seti aşaması (`asamaOlc` adı); aşama dışı parça için boş. */
  asama: string
  /** `unstable_cache` çağrısının toplam süresi (arama + okuma + yazım). */
  toplamMs: number
  /** Okuma geri çağrısının süresi; önbellek isabetinde 0. */
  okuMs: number
  /** Geri çağrı hiç koşmadıysa true (önbellek isabeti). */
  isabet: boolean
}

interface OlcumKapsami {
  parcalar: ParcaOlcumu[]
  asama: string
  kayit: OkumaKaydi
}

const kapsam = new AsyncLocalStorage<OlcumKapsami>()

function bosKayit(): OkumaKaydi {
  return { istekMs: 0, bekleMs: 0, istekSayisi: 0, yenidenDeneme: 0, yenidenKodlar: [], satir: 0, bayt: 0 }
}

export interface OkumaOlcumu {
  /** Önbellek parçaları (bitiş sırasıyla). */
  parcalar: readonly ParcaOlcumu[]
  /** Hiçbir `katalogOnbellegi` parçasına girmeyen okumalar (doğrudan sorgular). */
  parcasiz: OkumaKaydi
}

/** `is`i ölçüm kapsamında çalıştırır; içeride biten her önbellek parçası ve doğrudan okuma `olcum`e yazılır. Hata düşerse hata yükselir. */
export async function okumaOlcumuKapsaminda<T>(is: () => Promise<T>): Promise<{ sonuc: T; olcum: OkumaOlcumu }> {
  const parcalar: ParcaOlcumu[] = []
  const kayit = bosKayit()
  const sonuc = await kapsam.run({ parcalar, asama: '', kayit }, is)
  return { sonuc, olcum: { parcalar, parcasiz: kayit } }
}

/** `is`i aşama adıyla çalıştırır: içinde başlayan önbellek parçaları o aşamaya yazılır. Kapsam yoksa `is` aynen çalışır. */
export function okumaAsamasinda<T>(asama: string, is: () => Promise<T>): Promise<T> {
  const mevcut = kapsam.getStore()
  return mevcut === undefined ? is() : kapsam.run({ ...mevcut, asama }, is)
}

/** `listeOku`/`tekilOku` için: kapsam varsa geçerli kayıt, yoksa undefined (sıcak yol). */
export function gecerliOkumaKaydi(): OkumaKaydi | undefined {
  return kapsam.getStore()?.kayit
}

/** `await sorgu` süresini kayda ekler; `kayit` yoksa `is` aynen çalışır (`performance.now` çağrılmaz). */
export async function istekOlc<T>(kayit: OkumaKaydi | undefined, is: () => PromiseLike<T>): Promise<T> {
  if (kayit === undefined) return is()
  const bas = performance.now()
  kayit.istekSayisi += 1
  try {
    return await is()
  } finally {
    kayit.istekMs += performance.now() - bas
  }
}

/** Yeniden deneme beklemesini kayda ekler (`kod`: denemeye yol açan hata kodu); `kayit` yoksa `is` aynen çalışır. */
export async function bekleOlc(kayit: OkumaKaydi | undefined, is: () => Promise<void>, kod?: string): Promise<void> {
  if (kayit === undefined) return is()
  const bas = performance.now()
  kayit.yenidenDeneme += 1
  kayit.yenidenKodlar.push(kod ?? 'bilinmiyor')
  try {
    await is()
  } finally {
    kayit.bekleMs += performance.now() - bas
  }
}

/** Dönen satırları sayar ve tahmini baytı ekler (`JSON.stringify` yalnız kayıt varsa). Boş/null veri 0 satırdır. */
export function sonucuKaydet(kayit: OkumaKaydi | undefined, veri: unknown): void {
  if (kayit === undefined) return
  const satir = Array.isArray(veri) ? veri.length : veri === null || veri === undefined ? 0 : 1
  kayit.satir += satir
  if (satir > 0) kayit.bayt += Buffer.byteLength(JSON.stringify(veri))
}

export interface ParcaOlcer {
  /** Okuma geri çağrısını sarar: kendi kaydını kurar, süresini ölçer. Önbellek isabetinde çağrılmaz. */
  sar<T>(oku: () => Promise<T>): () => Promise<T>
  /** `unstable_cache` çağrısı bitince (hata dahil) parçayı kapsama yazar. */
  bitir(): void
}

/**
 * `katalogOnbellegi` girişi: ölçüm kapsamı varsa parça ölçer döner, yoksa undefined (sıcak yol: tek `getStore()`).
 * Hata düşen parça da yazılır (süre hata öncesine kadardır).
 */
export function parcaOlcuruBaslat(ad: string): ParcaOlcer | undefined {
  const mevcut = kapsam.getStore()
  if (mevcut === undefined) return undefined
  const bas = performance.now()
  const kayit = bosKayit()
  let okuMs = 0
  let calisti = false
  return {
    sar: (oku) => () => {
      calisti = true
      const okuBas = performance.now()
      return kapsam.run({ ...mevcut, kayit }, oku).finally(() => {
        okuMs = performance.now() - okuBas
      })
    },
    bitir: () => {
      mevcut.parcalar.push({ ...kayit, ad, asama: mevcut.asama, toplamMs: performance.now() - bas, okuMs, isabet: !calisti })
    },
  }
}
