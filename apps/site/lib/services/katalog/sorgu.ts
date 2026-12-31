import type { Dil } from '@/lib/dil'
import { KatalogOkumaHatasi, type KatalogHataKaynagi } from './hata'
import { bekleOlc, gecerliOkumaKaydi, istekOlc, sonucuKaydet } from './okuma-olcumu'

/**
 * Servislerin ortak sorgu yardımcıları (URN-188 D2).
 *
 * RLS zaten yalnız `durum = 'yayinda'` satırı gösterir; her sorgu bu süzgeci YİNE açıkça koyar (ek savunma:
 * politika bir gün gevşerse ya da servis yönetici oturumuyla çağrılırsa taslak vitrine sızmaz).
 */
export const YAYINDA = 'yayinda'

/** Kolon dizisini PostgREST select dizgisine çevirir; sonuç tipi birleşimin tam yazımıdır. */
type Birlestir<K extends readonly string[]> = K extends readonly [infer Ilk extends string, ...infer Kalan extends readonly string[]]
  ? Kalan extends readonly []
    ? Ilk
    : `${Ilk},${Birlestir<Kalan>}`
  : string

/**
 * `select('*')` kullanılmaz: M2 §11 anon için kolon düzeyi GRANT verdi, yıldız 42501 döner. Dizgi tam yazım tipiyle
 * döner (`'id,ad'`), böylece supabase-js sonuç tipini kolonlardan türetir ve `tipler.ts` türleriyle birebir uyuşur.
 */
export function secim<const K extends readonly string[]>(kolonlar: K): Birlestir<K> {
  return kolonlar.join(',') as Birlestir<K>
}

export function slugKolonu(dil: Dil): 'slug_tr' | 'slug_en' {
  return dil === 'tr' ? 'slug_tr' : 'slug_en'
}

interface Yanit<T> {
  data: T | null
  error: KatalogHataKaynagi | null
}

/** Hata varsa fırlatır; veri yoksa boş dizi (boş katalog hata değildir). */
export function listeSonucu<T>(tablo: string, yanit: Yanit<T[]>): T[] {
  if (yanit.error !== null) throw new KatalogOkumaHatasi(tablo, yanit.error)
  return yanit.data ?? []
}

/** Hata varsa fırlatır; satır yoksa null. */
export function tekilSonucu<T>(tablo: string, yanit: Yanit<T>): T | null {
  if (yanit.error !== null) throw new KatalogOkumaHatasi(tablo, yanit.error)
  return yanit.data
}

/*
 * SINIRLI YENİDEN DENEME (URN-199). Derleme canlı veritabanından önderlenirken TEK geçici hata bütün derlemeyi düşürmesin: 14 Aralık
 * 14:02-14:04 UTC prod migration penceresinde anon `statement_timeout` (3 sn) bir sorguyu iptal etti (57014) ve derleme kırmızı oldu;
 * aynı sorgu normalde ortalama 0,3 ms sürer. Cetvel: docs/standards/rendering-cache-standard.md §5.1.
 *
 * KURAL: yalnız `gecicidirMi`'nin saydığı hatalar yeniden denenir; en çok `EN_COK_YENIDEN_DENEME` kez (toplam çağrı en çok 3), bekleme
 * artarak (`YENIDEN_DENEME_BEKLEMELERI_MS`). Başka her hata (42501, PGRST116, kolon ya da RLS hatası) ilk denemede bugünkü gibi
 * `KatalogOkumaHatasi` ile yükselir ve ikinci çağrı yapılmaz: kalıcı hata beklemekle düzelmez. Denemeler tükenirse SON hata
 * `KatalogOkumaHatasi` olarak yükselir; geçici hata sessizce boş sonuca çevrilmez.
 *
 * NEREDE: tek yerde, burada. Her katalog sorgusu `listeOku` ya da `tekilOku` ile çalışır (kapı: `guvenlik.test.ts`, çıplak
 * `supabase.from(` yok). Servis imzaları (ilk parametre `supabase`, kural 2) ve önbellek (`onbellek.ts`: hata yazılmaz, yalnız sonuç
 * yazılır) bu yüzden değişmez; önbellek yalnız yeniden denemeden SONRAKİ nihai sonucu görür. Fiyat (`fiyat.ts`, oturuma bağlı RPC)
 * derlemede okunmaz ve bu yola girmez.
 *
 * NEDEN SORGUYU DOĞRUDAN YENİDEN AWAIT EDEBİLİRİZ: supabase-js sorgu kurucusu (`PostgrestBuilder.then`) her await'te yeni HTTP isteği atar,
 * sonucu saklamaz (postgrest-js 2.120.0 ölçüldü: aynı kurucu iki kez await edilince iki istek). Bu varsayım `yeniden-deneme.test.ts`
 * içinde GERÇEK supabase-js kurucusuyla kilitlidir; kütüphane bir gün sonucu önbelleğe alırsa o test kırmızı verir.
 *
 * NEDEN YALNIZ 57014 (OPS kararı): postgrest-js 2.120.0 `fetchWithRetry` GET isteğinde ağ hatasını (fetch reddi) ve HTTP 503/520'yi
 * (PGRST000/001/002 dahil) KENDİSİ 1, 2, 4 sn arayla 3 kez dener, 57014'ü (HTTP 500) DENEMEZ (yerelde ölçüldü); ikinci bir katman
 * kesintide yalnız bekleme eklerdi, bu yüzden burada yalnız 57014 yeniden denenir. Kütüphane bu davranışı bırakırsa
 * `yeniden-deneme.test.ts` kontrat testi kırmızı verir (o gün liste yeniden düşünülür).
 */

/** PostgreSQL `query_canceled`: anon rolünün `statement_timeout` (3 sn) ile iptal ettiği sorgu. */
export const ZAMAN_ASIMI_KODU = '57014'

/**
 * PostgreSQL `in_failed_sql_transaction`: PostgREST havuzunda iptal edilmiş (57014) işlemde kalan bağlantı sonraki isteklere 25P02 verir (23 Aralık
 * 17:11 TSİ olayı, ALT-381). Bağlantı havuzda yenilenince düzelir; yeniden deneme başka (sağlam) bir bağlantıya düşer.
 */
export const YARIM_ISLEM_KODU = '25P02'

/** i. yeniden denemeden ÖNCE beklenecek süre (ms); artar. Dizinin uzunluğu en çok yeniden deneme sayısıdır. */
export const YENIDEN_DENEME_BEKLEMELERI_MS = [250, 750] as const

/** İlk denemeden SONRA en çok kaç kez yeniden denenir (toplam çağrı en çok 1 + bu kadar). */
export const EN_COK_YENIDEN_DENEME = YENIDEN_DENEME_BEKLEMELERI_MS.length

/** Bekleme: test için enjekte edilebilir (üretimde gerçek zamanlayıcı). */
export type Bekle = (ms: number) => Promise<void>

/**
 * Bekleme süresine RASTGELE PAY (ALT-381): aynı anda zaman aşımına düşen çok sayıda istek aynı anda yeniden denerse (ve her denemede
 * aynı anda yeniden yüklenirse) havuz bir kez daha dolar. Taban süre korunur (`ms` en az), üstüne en çok `RASTGELE_PAY_ORANI` kadar eklenir.
 */
export const RASTGELE_PAY_ORANI = 0.4

export function rastgelePayliBekleme(ms: number, rastgele: () => number = Math.random): number {
  return ms + Math.round(ms * RASTGELE_PAY_ORANI * rastgele())
}

const gercekBekle: Bekle = (ms) => new Promise((coz) => setTimeout(coz, rastgelePayliBekleme(ms)))

/** Bu katmanın yeniden denediği hata kodları (KAPALI liste): statement timeout ve yarım işlemde kalmış bağlantı (25P02). */
const GECICI_KODLAR: readonly string[] = [ZAMAN_ASIMI_KODU, YARIM_ISLEM_KODU]

/**
 * Bu katmanda yeniden denenecek hata mı? Yalnız `57014` (statement timeout) ve `25P02` (yarım işlemde kalmış havuz bağlantısı). Başka her hata geçici SAYILMAZ: `42501`, `PGRST116`,
 * kolon ya da RLS hatası kalıcıdır; PGRST000/001/002 (503) ve ağ hataları (`TypeError: fetch failed`) kütüphanenin kendi yeniden
 * denemesindedir (yukarıdaki NEDEN YALNIZ 57014 notu), burada tekrarlanmaz.
 */
export function gecicidirMi(hata: KatalogHataKaynagi): boolean {
  return GECICI_KODLAR.includes(hata.code ?? '')
}

/**
 * Sorguyu çalıştırır; geçici hatada sınırlı yeniden dener ve SON yanıtı (başarılı ya da hatalı) döner; hatayı fırlatmaz (çağıran
 * `listeSonucu` / `tekilSonucu` ile çevirir). Fırlatan bir sorguyu (beklenmedik istisna) yakalamaz: o bugünkü gibi yükselir.
 */
export async function dayanikliOku<T extends { error: KatalogHataKaynagi | null }>(
  sorgu: PromiseLike<T> & SinyalAlabilir,
  bekle: Bekle = gercekBekle,
): Promise<T> {
  // Soğuk yol ölçümü (URN-436): kapsam yoksa `kayit` undefined'dır ve iki yardımcı işi aynen çalıştırır (ölçüm yok).
  const kayit = gecerliOkumaKaydi()
  let yanit = await istekOlc(kayit, () => tazeSinyalle(sorgu))
  for (const ms of YENIDEN_DENEME_BEKLEMELERI_MS) {
    if (yanit.error === null || !gecicidirMi(yanit.error)) return yanit
    await bekleOlc(kayit, () => bekle(ms), yanit.error.code ?? undefined)
    yanit = await istekOlc(kayit, () => tazeSinyalle(sorgu))
  }
  return yanit
}

/** supabase-js kurucusu `abortSignal` taşır (her zincir halkası aynı nesneyi döner); sahte kurucular taşımayabilir. */
type SinyalAlabilir = { abortSignal?: (sinyal: AbortSignal) => unknown }

/**
 * Her denemeden önce kurucuya TAZE bir sinyal verir. Niçin: Next 16 render içinde global fetch'i `createDedupeFetch` ile sarar ve
 * aynı istekteki sinyalsiz, aynı GET'e ilk yanıtın klonunu döndürür (durum koduna bakmaz). Sinyalsiz yeniden deneme render içinde ilk
 * 57014'ün kopyasını alır, kütüphanenin kendi denemeleri de öyle (URN-199 doğrulayıcı ölçümü). Sinyal hiç iptal edilmez; yalnız
 * isteği tekilleştirmenin dışına çıkarır. Bizim tekilleştirmemiz (`React.cache`, `unstable_cache`) bundan etkilenmez.
 */
function tazeSinyalle<T>(sorgu: PromiseLike<T> & SinyalAlabilir): PromiseLike<T> {
  if (typeof sorgu.abortSignal === 'function') sorgu.abortSignal(new AbortController().signal)
  return sorgu
}

/** Liste okuması: sınırlı yeniden dener, sonra `listeSonucu` gibi davranır (hata `KatalogOkumaHatasi`, veri yoksa boş dizi). */
export async function listeOku<T>(tablo: string, sorgu: PromiseLike<Yanit<T[]>> & SinyalAlabilir, bekle?: Bekle): Promise<T[]> {
  const liste = listeSonucu(tablo, await dayanikliOku(sorgu, bekle))
  sonucuKaydet(gecerliOkumaKaydi(), liste)
  return liste
}

/** Tekil okuma: sınırlı yeniden dener, sonra `tekilSonucu` gibi davranır (hata `KatalogOkumaHatasi`, satır yoksa null). */
export async function tekilOku<T>(tablo: string, sorgu: PromiseLike<Yanit<T>> & SinyalAlabilir, bekle?: Bekle): Promise<T | null> {
  const satir = tekilSonucu(tablo, await dayanikliOku(sorgu, bekle))
  sonucuKaydet(gecerliOkumaKaydi(), satir)
  return satir
}

/**
 * Tüm tabloyu sayfa sayfa okumanın sayfa boyutu (ALT-426). PostgREST tek istekte en çok 1000 satır döndürür ve fazlasını SESSİZCE keser (hata
 * vermez); 500, o sınırın altında kalır, yani "sayfa doluysa devam" kuralı kesilmiş sayfayı tam sanmaz (`aile.ts` sayım okumasıyla aynı sayı).
 */
export const TUM_OKUMA_SAYFA_BOYUTU = 500

/**
 * Tablonun TÜM (süzgeçli) satırlarını sayfa sayfa toplar (ALT-426, derleme anlık görüntüsü). `sayfaOku(bas, son)` verilen aralık için sayfayı OKUR: çağıran
 * her sayfayı kendi `listeOku` çağrısıyla okur (yeniden deneme, `KatalogOkumaHatasi`; `guvenlik.test.ts` çıplak sorguyu yakalar). Sıra TAM ve benzersiz olmalıdır
 * (çağıran son anahtar olarak `id` koyar), yoksa eşit anahtarlı satır iki sayfa arasında atlanır ya da tekrarlanır. Bir sayfa düşerse bütün okuma düşer, yarım liste dönmez.
 * Sayfa boyutundan kısa sayfa sonuncudur. Tam dolu son sayfa bir ek (boş) istek ister: 1000 satır = 3 istek (500+500+0), 1001 satır = 3 istek (500+500+1).
 * Sınır: sunucu satır sınırı `TUM_OKUMA_SAYFA_BOYUTU`nun altına inerse kısa sayfa sonuncu sanılır (sınır 1000'dir; aynı varsayım `aile.ts` ve
 * `model.ts` sayfalı okumalarında da vardır). Aynı `id` iki sayfada görünürse (okuma sırasında ekleme) bir kez döner.
 */
export async function tumSatirlariOku<T extends { id: string }>(sayfaOku: (bas: number, son: number) => Promise<T[]>): Promise<T[]> {
  const hepsi: T[] = []
  const gorulen = new Set<string>()
  for (let bas = 0; ; bas += TUM_OKUMA_SAYFA_BOYUTU) {
    const sayfa = await sayfaOku(bas, bas + TUM_OKUMA_SAYFA_BOYUTU - 1)
    for (const satir of sayfa) {
      if (gorulen.has(satir.id)) continue
      gorulen.add(satir.id)
      hepsi.push(satir)
    }
    if (sayfa.length < TUM_OKUMA_SAYFA_BOYUTU) return hepsi
  }
}
