import { createHash } from 'node:crypto'
// Next'in kendi "başka her şeyden önce içe alınır" dosyası: `AsyncLocalStorage`ı global'e koyar. `next/cache` bu olmadan
// yüklenince `unstable_cache` render dışında "AsyncLocalStorage accessed in runtime where it is not available" ile düşer.
// Bu dosya `next/cache`i (onbellek.ts, yukleyici.ts) içe alan modüllerden ÖNCE içe alınmalıdır (testlerde ilk satırlar).
import 'next/dist/server/node-environment-baseline'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'

/**
 * Katalog servis testlerinin sahte veritabanı (URN-188 D2). YALNIZ testler içe alır; üretim kodu almaz.
 *
 * Neden bellek içi motor: testler "hangi zincir çağrıldı"yı değil "hangi satırlar döndü"yü sınar (durum tabanlı).
 * Sahte, PostgREST'in davranışını bilerek taklit eder:
 *  - `eq`, `in`, `order`, `range`, `maybeSingle` gerçekten çalışır; satırlar yalnız seçilen kolonlarla döner.
 *  - Gömülü okuma (URN-213): `ilişki(id)` ebeveyn satırına çocukların `[{ id }]` listesini ekler; `.eq('ilişki.kolon', x)` yalnız çocuk
 *    satırları süzer, ebeveyn elenmez (PostgREST). Yalnız `GOMULU_ILISKILER`'deki ilişkiler bilinir; ötesi PGRST200. Gömülü SAYIM
 *    `ilişki(count)` 42501 verir: canlıda (16 Aralık, anon anahtar) PostgREST'in gömülü sayım sorgusu bu hatayı verdi (anon'un katalog_model'de
 *    yalnız kolon düzeyi izni var, M2 §11). Sayımın kendisi yasak değildir (anon rol düz SQL'de `count(*)` yapabilir); sahte yalnız
 *    PostgREST'in gömülü biçimini taklit eder. Sayım dizi uzunluğuyla yapılır.
 *  - Tek istek en çok `POSTGREST_AZAMI_SATIR` (1000) satır döndürür ve fazlasını SESSİZCE keser (`db-max-rows`); 1000'den büyük tabloyu
 *    aralıksız okuyan servis testte eksik veri görür.
 *  - Kolon düzeyi GRANT (M2 §11): `select('*')`, `kaynak` ve `*_kaynak` kolonları ile tabloya özel iç kolonlar
 *    (`vitrin_ayari.sirket/yasal_deger/satis_kipi`, `uygulama_alani.onay`) 42501 (yetki yok) verir.
 *  - RLS taklit EDİLMEZ: taslak ve arşiv satırlar tabloda durur; servis kendi `durum` süzgecini koymazsa o satırlar
 *    sonuca sızar ve test kırmızı olur (RLS'e ek savunmanın sınaması budur).
 *  - Fiyat ve stok tabloları ile vitrin dışı her tablo `from` anında fırlatır (anon için GRANT'leri yoktur).
 *  - `rpc` yalnız `vitrin_fiyat` adını kabul eder (D4); yanıtı test `rpcler` ile üretir, çağrılar `rpcCagrilari`na düşer.
 */

export type SatirVerisi = Readonly<Record<string, unknown>>

export interface SahteHata {
  message: string
  code: string
}

export interface CagriKaydi {
  tablo: string
  secim: string | undefined
  suzgecler: Array<{ tur: 'eq' | 'in' | 'notIsNull'; kolon: string; deger: unknown }>
  siralar: Array<{ kolon: string; artan: boolean }>
  tekil: boolean
  /** Aynı istekte gömülü (`ilişki(id)`) okunan tablolar (URN-213). Yalnız gömülü seçim varsa vardır; tablo başına ayrı `from` yoktur. */
  gomulu?: string[]
  /** `range(bas, son)` aralığı (PostgREST `Range` başlığı). Yalnız aralık verildiyse vardır. */
  aralik?: { bas: number; son: number }
}

/**
 * PostgREST `db-max-rows` (Supabase varsayılanı): tek istek, istenen aralık ne olursa olsun bundan çok satır döndürmez ve
 * SESSİZCE keser (hata yok). Sahte de aynısını yapar: 1000 satırdan büyük tabloyu aralıksız okuyan servis testte eksik veri görür.
 */
export const POSTGREST_AZAMI_SATIR = 1000

/** Sahtenin bildiği gömülü ilişkiler (`<ebeveyn tablo>.<ilişki adı>` -> çocuk tablo ve çocuktaki FK). Yalnız `ilişki(id)` ve `ilişki(count)` ayrıştırılır; sayım reddedilir. */
const GOMULU_ILISKILER: Readonly<Record<string, { tablo: string; fk: string }>> = {
  'katalog_aile.katalog_model': { tablo: 'katalog_model', fk: 'aile_id' },
}

/** JSON yolu parçası: `takma:kolon->yol`. */
const JSON_YOLU = /^(\w+):(\w+)->(\w+)$/

/** Seçim dizgisini üst düzeydeki virgüllerden böler (parantez içindeki virgül ayırıcı değildir). */
function secimParcala(secim: string): string[] {
  const parcalar: string[] = []
  let derinlik = 0
  let mevcut = ''
  for (const harf of secim) {
    if (harf === '(') derinlik += 1
    if (harf === ')') derinlik -= 1
    if (harf === ',' && derinlik === 0) {
      parcalar.push(mevcut.trim())
      mevcut = ''
      continue
    }
    mevcut += harf
  }
  parcalar.push(mevcut.trim())
  return parcalar
}

const GOMULU_PARCA = /^([a-z_]+)\((id|count)\)$/

/** Bir RPC çağrısı: ad ve gönderilen argüman nesnesi (URN-188 D4). */
export interface RpcKaydi {
  ad: string
  args: Readonly<Record<string, unknown>>
}

/** RPC yanıt üreticisi: gelen argümana göre `{ data, error }` döndürür (gerçek RPC'nin yaptığını test yazar). */
export type RpcYaniti = (args: Readonly<Record<string, unknown>>) => { data: unknown; error: SahteHata | null }

interface SahteSecenek {
  /** Tablo adı -> tablonun TÜM satırları (taslak ve arşiv dahil; yalnız servisin süzgeci onları eler). */
  tablolar: Readonly<Record<string, readonly SatirVerisi[]>>
  /** Tablo adı -> o tabloya her sorguda dönecek hata (kalıcı hata). */
  hatalar?: Readonly<Record<string, SahteHata>>
  /**
   * Tablo adı -> SIRAYLA dönecek geçici hatalar (URN-199): tabloya yapılan i. ÇALIŞTIRMA (i. await) i. hatayı alır; dizi bitince tablo
   * normal yanıt verir (ya da `hatalar`daki kalıcı hatayı). Kuyruk tabloya özeldir ve veritabanı örneği boyunca paylaşılır.
   */
  gecicihatalar?: Readonly<Record<string, readonly SahteHata[]>>
  /** RPC adı -> yanıt üreticisi. Yalnız OKUNABILIR_RPC adları çağrılabilir; kayıtsız yanıt çağrıda fırlatır. */
  rpcler?: Readonly<Record<string, RpcYaniti>>
}

export interface SahteVeritabani {
  istemci: SupabaseClient<Database>
  /** Sorgu KURUCUSU başına bir kayıt (`from()` anında); aynı kurucu yeniden await edilince yeni kayıt eklenmez. */
  cagrilar: CagriKaydi[]
  /**
   * Her ÇALIŞTIRMA (await) için bir tablo adı (URN-199): supabase-js her await'te bir HTTP isteği atar, sahte de öyle sayar. Yeniden
   * denemenin kaç istek attığı buradan okunur; `cagrilar` bunu ölçemez.
   */
  istekler: string[]
  /** `rpc` çağrıları (`cagrilar` yalnız `from` zincirlerini tutar). */
  rpcCagrilari: RpcKaydi[]
}

// Anon için GRANT'i olmayan tablolar (M1: stok, fiyat listesi, model fiyatı). Sabit bir izin listesi değil, sert yasaktır.
const KAPALI_TABLOLAR: readonly string[] = ['katalog_model_fiyat', 'katalog_model_stok', 'katalog_fiyat_listesi']

// Vitrinin okuyabildiği tablolar; bu listede olmayan her tablo fırlatır.
const OKUNABILIR_TABLOLAR: readonly string[] = [
  'katalog_aile',
  'katalog_aile_uygulama',
  'katalog_kategori',
  'katalog_kategori_sss',
  'katalog_marka',
  'katalog_model',
  'katalog_model_gorsel',
  'katalog_model_kademe',
  'katalog_ozellik',
  'katalog_ozellik_deger',
  'katalog_ozellik_grup',
  'katalog_ust_aile',
  'icerik_yasal',
  'icerik_yazi',
  'icerik_yazi_aile',
  'uygulama_alani',
  'uygulama_bolum_kalemi',
  'uygulama_bolumu',
  'uygulama_mahal',
  'uygulama_mahal_parca',
  'vitrin_ayari',
]

// M2 §11 `katalog_ic_kolon`: `kaynak` ve `*_kaynak` her tabloda iç kolondur (aşağıda `icKolonMu`); bunlar TABLOYA ÖZEL olanlardır.
// Aynı ad başka tabloda iç kolon değildir (ör. `onay` yalnız `uygulama_alani`nda kapalıdır), bu yüzden anahtar `tablo.kolon`dur.
const TABLOYA_OZEL_IC_KOLONLAR: ReadonlySet<string> = new Set([
  'uygulama_alani.onay',
  'vitrin_ayari.sirket',
  'vitrin_ayari.yasal_deger',
  'vitrin_ayari.satis_kipi',
])

// Vitrinin çağırabildiği RPC'ler: yalnız fiyat yüzeyi (taslak §2). Listeleyen RPC'ler fiyat döndürmez ve vitrin servislerinden çağrılmaz.
const OKUNABILIR_RPC: readonly string[] = ['vitrin_fiyat']

// ---- Next kalıcı veri önbelleğinin sahtesi (URN-193) --------------------------------------------------------------------

/** `unstable_cache`in kalıcı depoya yazdığı bir girdi: sonuç bir kez yazılır, hata yolunda hiç yazılmaz. */
export interface OnbellekYazimi {
  /** Next'in `generateSimpleCacheKey` girdisi: `<kapanış kaynağı>-<keyParts>-<argümanlar>` (anahtar içeriği bu dizgiden okunur). */
  ham: string
  etiketler: readonly string[]
  /** Girdinin saniye cinsinden ömrü (emniyet kemeri). */
  revalidate: number | undefined
}

export interface SahteNextOnbellegi {
  yazimlar: OnbellekYazimi[]
  /** `incrementalCache.get` çağrı sayısı (isabet ve kaçırma birlikte); önbelleğe hiç sorulmadığını ölçer. */
  okumaSayisi(): number
  /** `revalidateTag(t, { expire: 0 })` karşılığı: bu etiketlerden birini taşıyan girdiler düşer; düşen girdi sayısını verir. */
  gecersizKil(etiketler: readonly string[]): number
  /** Girdileri, yazım kayıtlarını ve sayaçları boşaltır (her testin başında: kalıcı önbellek testler arasında taşınmaz). */
  temizle(): void
  /** `globalThis.__incrementalCache` bağını söker. */
  sok(): void
}

interface DepolananGirdi {
  deger: unknown
  etiketler: readonly string[]
}

/**
 * Next'in `unstable_cache`i render dışında (iş deposu yok) `globalThis.__incrementalCache` üzerinden çalışır; bu sahte o
 * yüzeyi (anahtar üretimi, `get`, `set`) bellek içi taklit eder. `unstable_cache`in KENDİSİ gerçektir: hata fırlatan okumanın
 * yazılmadığı, anahtarın argümanlardan kurulduğu ve etiketlerin depoya iletildiği Next'in kodundan gelir, sahteden değil.
 * Taklit edilmeyen: bayat sunma (`'max'` profili); yalnız anlık düşme (`{ expire: 0 }`) vardır.
 */
export function sahteNextOnbellegi(): SahteNextOnbellegi {
  const depo = new Map<string, DepolananGirdi>()
  const hamlar = new Map<string, string>()
  const yazimlar: OnbellekYazimi[] = []
  let okumalar = 0

  const nesne = {
    generateSimpleCacheKey(girdi: string): Promise<string> {
      const anahtar = createHash('sha256').update(girdi).digest('hex')
      hamlar.set(anahtar, girdi)
      return Promise.resolve(anahtar)
    },
    get(anahtar: string): Promise<{ value: unknown; isStale: boolean } | null> {
      okumalar += 1
      const girdi = depo.get(anahtar)
      return Promise.resolve(girdi === undefined ? null : { value: girdi.deger, isStale: false })
    },
    set(anahtar: string, deger: unknown, baglam: { tags?: readonly string[] }): Promise<void> {
      const etiketler = baglam.tags ?? []
      depo.set(anahtar, { deger, etiketler })
      const revalidate =
        typeof deger === 'object' && deger !== null && 'revalidate' in deger && typeof deger.revalidate === 'number'
          ? deger.revalidate
          : undefined
      yazimlar.push({ ham: hamlar.get(anahtar) ?? '', etiketler, revalidate })
      return Promise.resolve()
    },
  }
  Reflect.set(globalThis, '__incrementalCache', nesne)

  return {
    yazimlar,
    okumaSayisi: () => okumalar,
    gecersizKil(etiketler) {
      let dusen = 0
      for (const [anahtar, girdi] of [...depo]) {
        if (girdi.etiketler.some((etiket) => etiketler.includes(etiket))) {
          depo.delete(anahtar)
          dusen += 1
        }
      }
      return dusen
    },
    temizle() {
      depo.clear()
      hamlar.clear()
      yazimlar.length = 0
      okumalar = 0
    },
    sok() {
      Reflect.deleteProperty(globalThis, '__incrementalCache')
    },
  }
}

interface Sonuc {
  data: SatirVerisi[] | SatirVerisi | null
  error: SahteHata | null
}

function icKolonMu(tablo: string, kolon: string): boolean {
  return kolon === 'kaynak' || kolon.endsWith('_kaynak') || TABLOYA_OZEL_IC_KOLONLAR.has(`${tablo}.${kolon}`)
}

function karsilastir(a: unknown, b: unknown): number {
  if (a === b) return 0
  if (a === null || a === undefined) return 1
  if (b === null || b === undefined) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a) < String(b) ? -1 : 1
}

class SahteSorgu implements PromiseLike<Sonuc> {
  private readonly kayit: CagriKaydi
  private readonly eleyiciler: Array<(satir: SatirVerisi) => boolean> = []
  /** Gömülü süzgeçler: ilişki adı -> o ilişkinin çocuk satırlarına uygulanan eleyiciler (`.eq('ilişki.kolon', x)`). */
  private readonly gomuluEleyiciler = new Map<string, Array<(satir: SatirVerisi) => boolean>>()

  constructor(
    tablo: string,
    private readonly satirlar: readonly SatirVerisi[],
    /** Her ÇALIŞTIRMADA çağrılır: sıradaki geçici hata, yoksa kalıcı hata, yoksa `undefined` (yanıt normal). */
    private readonly hataVer: () => SahteHata | undefined,
    cagrilar: CagriKaydi[],
    private readonly istekler: string[],
    /** Gömülü okumanın çocuk satırları için (tablo adı -> satırlar). */
    private readonly tumTablolar: Readonly<Record<string, readonly SatirVerisi[]>> = {},
  ) {
    this.kayit = { tablo, secim: undefined, suzgecler: [], siralar: [], tekil: false }
    cagrilar.push(this.kayit)
  }

  select(secim?: string): this {
    this.kayit.secim = secim
    return this
  }

  range(bas: number, son: number): this {
    this.kayit.aralik = { bas, son }
    return this
  }

  eq(kolon: string, deger: unknown): this {
    this.kayit.suzgecler.push({ tur: 'eq', kolon, deger })
    const nokta = kolon.indexOf('.')
    if (nokta > 0) {
      // PostgREST: `ilişki.kolon=eq.x` gömülü kaynağın satırlarını süzer; ebeveyn satırı elenmez (`!inner` yoksa).
      const iliski = kolon.slice(0, nokta)
      const ic = kolon.slice(nokta + 1)
      this.gomuluEleyiciler.set(iliski, [...(this.gomuluEleyiciler.get(iliski) ?? []), (satir) => satir[ic] === deger])
      return this
    }
    this.eleyiciler.push((satir) => satir[kolon] === deger)
    return this
  }

  in(kolon: string, degerler: readonly unknown[]): this {
    this.kayit.suzgecler.push({ tur: 'in', kolon, deger: degerler })
    this.eleyiciler.push((satir) => degerler.includes(satir[kolon]))
    return this
  }

  /** PostgREST `not(kolon, 'is', null)`: yalnız boş olmayan satırlar (başka işleç sahtede yok; yazılırsa açıkça düşer). */
  not(kolon: string, islec: string, deger: unknown): this {
    if (islec !== 'is' || deger !== null) throw new Error(`sahte veritabanı yalnız not(kolon, 'is', null) bilir: ${islec}`)
    this.kayit.suzgecler.push({ tur: 'notIsNull', kolon, deger })
    this.eleyiciler.push((satir) => satir[kolon] !== null && satir[kolon] !== undefined)
    return this
  }

  order(kolon: string, secenek?: { ascending?: boolean }): this {
    this.kayit.siralar.push({ kolon, artan: secenek?.ascending ?? true })
    return this
  }

  maybeSingle(): this {
    this.kayit.tekil = true
    return this
  }

  then<T1 = Sonuc, T2 = never>(
    onFulfilled?: ((deger: Sonuc) => T1 | PromiseLike<T1>) | null,
    onRejected?: ((neden: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve(this.calistir()).then(onFulfilled, onRejected)
  }

  private calistir(): Sonuc {
    this.istekler.push(this.kayit.tablo)
    const hata = this.hataVer()
    if (hata !== undefined) return { data: null, error: hata }
    const { secim, tablo } = this.kayit
    if (secim === undefined || secim.trim() === '' || secim.trim() === '*') {
      return { data: null, error: { message: 'permission denied for table (kolon düzeyi SELECT)', code: '42501' } }
    }
    const parcalar = secimParcala(secim)
    // Gömülü parçalar (`ilişki(id)`): yalnız sahtenin bildiği ilişkiler ve yalnız kimlik; ötesi PostgREST'in "ilişki bulunamadı" hatasıdır.
    // `ilişki(count)` ilişki bilinse de 42501 verir (canlı ölçüm: PostgREST'in gömülü sayım sorgusu anon için bu hatayı verir; düz SQL `count(*)` verir).
    const gomulular: Array<{ ad: string; tablo: string; fk: string }> = []
    const kolonlar: string[] = []
    // JSON yolu parçası (`takma:kolon->yol`, PostgREST): çıktı anahtarı takma addır, değer kolonun JSON alanıdır (yoksa null).
    const jsonYollari: Array<{ takma: string; kolon: string; yol: string }> = []
    for (const parca of parcalar) {
      const yolEslesmesi = JSON_YOLU.exec(parca)
      if (yolEslesmesi !== null) {
        jsonYollari.push({ takma: yolEslesmesi[1] ?? '', kolon: yolEslesmesi[2] ?? '', yol: yolEslesmesi[3] ?? '' })
        continue
      }
      if (!parca.includes('(')) {
        kolonlar.push(parca)
        continue
      }
      const eslesme = GOMULU_PARCA.exec(parca)
      const ad = eslesme?.[1]
      const iliski = ad === undefined ? undefined : GOMULU_ILISKILER[`${tablo}.${ad}`]
      if (ad === undefined || iliski === undefined) {
        return { data: null, error: { message: `Could not find a relationship for '${parca}' in the schema cache`, code: 'PGRST200' } }
      }
      if (eslesme?.[2] === 'count') {
        return { data: null, error: { message: `permission denied for table ${iliski.tablo}`, code: '42501' } }
      }
      gomulular.push({ ad, ...iliski })
    }
    const ic = [...kolonlar, ...jsonYollari.map((j) => j.kolon)].filter((kolon) => icKolonMu(tablo, kolon))
    if (ic.length > 0) {
      return { data: null, error: { message: `permission denied for column ${ic.join(', ')}`, code: '42501' } }
    }
    if (gomulular.length > 0) this.kayit.gomulu = gomulular.map((g) => g.tablo)
    let bulunan = this.satirlar.filter((satir) => this.eleyiciler.every((eleyici) => eleyici(satir)))
    for (const sira of [...this.kayit.siralar].reverse()) {
      bulunan = [...bulunan].sort((a, b) => (sira.artan ? 1 : -1) * karsilastir(a[sira.kolon], b[sira.kolon]))
    }
    const { aralik } = this.kayit
    // PostgREST: aralık (varsa) uygulanır, sonra db-max-rows keser; ikisi de sessizdir.
    bulunan = bulunan.slice(aralik?.bas ?? 0, aralik === undefined ? undefined : aralik.son + 1).slice(0, POSTGREST_AZAMI_SATIR)
    const secili = bulunan.map((satir) => ({
      ...Object.fromEntries(kolonlar.map((kolon) => [kolon, satir[kolon] ?? null])),
      ...Object.fromEntries(
        jsonYollari.map((j) => {
          const ham = satir[j.kolon]
          const deger = typeof ham === 'object' && ham !== null && !Array.isArray(ham) ? (ham as Record<string, unknown>)[j.yol] : undefined
          return [j.takma, deger ?? null]
        }),
      ),
      ...Object.fromEntries(
        gomulular.map((g) => {
          const eleyiciler = this.gomuluEleyiciler.get(g.ad) ?? []
          const cocuklar = (this.tumTablolar[g.tablo] ?? []).filter((cocuk) => cocuk[g.fk] === satir.id && eleyiciler.every((eleyici) => eleyici(cocuk)))
          return [g.ad, cocuklar.map((cocuk) => ({ id: cocuk.id ?? null }))]
        }),
      ),
    }))
    if (!this.kayit.tekil) return { data: secili, error: null }
    if (secili.length > 1) {
      return { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } }
    }
    return { data: secili[0] ?? null, error: null }
  }
}

/** Testin sahte Supabase istemcisi. Tek tür dönüşümü burada: yalnız servislerin kullandığı zincir yüzeyi vardır. */
export function sahteVeritabani(secenek: SahteSecenek): SahteVeritabani {
  const cagrilar: CagriKaydi[] = []
  const istekler: string[] = []
  const rpcCagrilari: RpcKaydi[] = []
  // Geçici hata kuyrukları tablo başınadır ve her çalıştırmada bir eleman tüketir (sorgu kurucusu değil, örnek paylaşır).
  const gecici = new Map<string, SahteHata[]>(Object.entries(secenek.gecicihatalar ?? {}).map(([tablo, hatalar]) => [tablo, [...hatalar]]))
  const sahte = {
    from(tablo: string): SahteSorgu {
      if (KAPALI_TABLOLAR.includes(tablo)) throw new Error(`vitrin fiyat/stok tablosuna dokunamaz: ${tablo}`)
      if (!OKUNABILIR_TABLOLAR.includes(tablo)) throw new Error(`vitrin dışı tablo: ${tablo}`)
      const hataVer = (): SahteHata | undefined => gecici.get(tablo)?.shift() ?? secenek.hatalar?.[tablo]
      return new SahteSorgu(tablo, secenek.tablolar[tablo] ?? [], hataVer, cagrilar, istekler, secenek.tablolar)
    },
    rpc(ad: string, args: Readonly<Record<string, unknown>>): Promise<{ data: unknown; error: SahteHata | null }> {
      if (!OKUNABILIR_RPC.includes(ad)) throw new Error(`vitrin dışı rpc: ${ad}`)
      const yanit = secenek.rpcler?.[ad]
      if (yanit === undefined) throw new Error(`rpc yanıtı tanımlı değil: ${ad}`)
      rpcCagrilari.push({ ad, args })
      return Promise.resolve(yanit(args))
    },
  }
  return { istemci: sahte as unknown as SupabaseClient<Database>, cagrilar, istekler, rpcCagrilari }
}
