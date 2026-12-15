import type { Dil } from '@/lib/dil'
import { KatalogOkumaHatasi, type KatalogHataKaynagi } from './hata'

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
 * ÖRTÜŞME (ölçüldü, postgrest-js 2.120.0 `fetchWithRetry`): kütüphane KENDİSİ GET isteğinde fetch reddini (ağ hatası) ve HTTP 503/520'yi
 * 1, 2, 4 sn arayla en çok 3 kez yeniden dener (503'te `Retry-After`'a uyar); 57014 (HTTP 500) kütüphanede yeniden DENENMEZ, bu katman
 * onun içindir. Ağ hatası ve PGRST000/001/002 (503) burada ikinci kat olarak sayılır: kütüphane denemeleri tükettikten sonra bir tur
 * daha. Bedeli: sürekli kesintide sorgu başına en çok yaklaşık 3 x 7 sn beklenir, sonra yine hata yükselir.
 */

/** PostgreSQL `query_canceled`: anon rolünün `statement_timeout` (3 sn) ile iptal ettiği sorgu. */
export const ZAMAN_ASIMI_KODU = '57014'

/** i. yeniden denemeden ÖNCE beklenecek süre (ms); artar. Dizinin uzunluğu en çok yeniden deneme sayısıdır. */
export const YENIDEN_DENEME_BEKLEMELERI_MS = [250, 750] as const

/** İlk denemeden SONRA en çok kaç kez yeniden denenir (toplam çağrı en çok 1 + bu kadar). */
export const EN_COK_YENIDEN_DENEME = YENIDEN_DENEME_BEKLEMELERI_MS.length

/** Bekleme: test için enjekte edilebilir (üretimde gerçek zamanlayıcı). */
export type Bekle = (ms: number) => Promise<void>

const gercekBekle: Bekle = (ms) => new Promise((coz) => setTimeout(coz, ms))

/** Kodu olan hatalardan geçici sayılanlar: statement timeout ve PostgREST bağlantı kodları (HTTP 503). */
const GECICI_POSTGREST_KODLARI: readonly string[] = [ZAMAN_ASIMI_KODU, 'PGRST000', 'PGRST001', 'PGRST002']

/** Kodsuz (ağ) hatada ileti ya da ayrıntıda aranan geçici nedenler; küçük harf (arama `toLocaleLowerCase('en-US')` ile yapılır). */
const GECICI_AG_NEDENLERI: readonly string[] = ['econnreset', 'etimedout', 'eai_again', 'und_err_socket', 'und_err_connect_timeout']

/**
 * Yeniden denenecek hata mı? KAPALI liste; şüpheli durum GEÇİCİ SAYILMAZ. Sayılanlar:
 *  1. `57014`: statement timeout (sorgu iptal edildi).
 *  2. PostgREST bağlantı kodları `PGRST000`, `PGRST001`, `PGRST002` (veritabanına bağlanılamadı, şema önbelleği yüklenemedi; HTTP 503).
 *  3. Ağ hatası: supabase-js'in döndürdüğü hatada kod YOKTUR (boş ya da tanımsız) ve ileti ya da ayrıntı bilinen geçici bir neden
 *     taşır: `ECONNRESET`, `ETIMEDOUT`, `EAI_AGAIN` (geçici DNS hatası), `UND_ERR_SOCKET` (karşı taraf bağlantıyı kapattı),
 *     `UND_ERR_CONNECT_TIMEOUT`.
 * Sayılmayanlar (yerelde ölçüldü, postgrest-js 2.120.0): NEDENİ BİLİNMEYEN `TypeError: fetch failed` (adı çözülemeyen sunucu,
 * geçersiz bağlantı noktası ve TLS hatası da aynı iletiyi verir; nedeni `details`te aranır), `ENOTFOUND`, `ECONNREFUSED`, gövdesi
 * JSON olmayan 502/504 (kod yok, neden yok), `PGRST003` (havuz bağlantı zaman aşımı) ve SQLSTATE `08006` (bu kartta istenmedi), `42501`,
 * `PGRST116` ve kodu olan her başka sunucu hatası.
 */
export function gecicidirMi(hata: KatalogHataKaynagi): boolean {
  const kod = hata.code ?? ''
  if (kod !== '') return GECICI_POSTGREST_KODLARI.includes(kod)
  // Kodsuz hata: yalnız supabase-js'in ağ hatası (fetch reddedildi). Neden küçük harfle aranır (Türkçe İ tuzağı için en-US).
  const metin = `${hata.message}\n${hata.details ?? ''}`.toLocaleLowerCase('en-US')
  return GECICI_AG_NEDENLERI.some((neden) => metin.includes(neden))
}

/**
 * Sorguyu çalıştırır; geçici hatada sınırlı yeniden dener ve SON yanıtı (başarılı ya da hatalı) döner; hatayı fırlatmaz (çağıran
 * `listeSonucu` / `tekilSonucu` ile çevirir). Fırlatan bir sorguyu (beklenmedik istisna) yakalamaz: o bugünkü gibi yükselir.
 */
export async function dayanikliOku<T extends { error: KatalogHataKaynagi | null }>(sorgu: PromiseLike<T>, bekle: Bekle = gercekBekle): Promise<T> {
  let yanit = await sorgu
  for (const ms of YENIDEN_DENEME_BEKLEMELERI_MS) {
    if (yanit.error === null || !gecicidirMi(yanit.error)) return yanit
    await bekle(ms)
    yanit = await sorgu
  }
  return yanit
}

/** Liste okuması: sınırlı yeniden dener, sonra `listeSonucu` gibi davranır (hata `KatalogOkumaHatasi`, veri yoksa boş dizi). */
export async function listeOku<T>(tablo: string, sorgu: PromiseLike<Yanit<T[]>>, bekle?: Bekle): Promise<T[]> {
  return listeSonucu(tablo, await dayanikliOku(sorgu, bekle))
}

/** Tekil okuma: sınırlı yeniden dener, sonra `tekilSonucu` gibi davranır (hata `KatalogOkumaHatasi`, satır yoksa null). */
export async function tekilOku<T>(tablo: string, sorgu: PromiseLike<Yanit<T>>, bekle?: Bekle): Promise<T | null> {
  return tekilSonucu(tablo, await dayanikliOku(sorgu, bekle))
}
