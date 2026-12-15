import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { YAYINDA, listeOku, secim } from './sorgu'
import { YASAL_KOLONLARI, YASAL_OZET_KOLONLARI, type KatalogYasalMetin, type KatalogYasalOzet } from './tipler'

/**
 * Yasal metinler (`icerik_yasal`, URN-197): kiracı başına, kod başına SÜRÜMLÜ metin (M1 `(kiracı, kod, sürüm)` tekildir). Aynı kodun birden çok
 * yayındaki sürümü bir arada durabilir (ör. yürürlüğü yarın başlayacak yeni sürüm, bugün hâlâ geçerli olan eskisi ile); servis bunlardan
 * HANGİSİNİN gösterileceğini TEK yerde (`yururluktekiSurum`) karara bağlar.
 *
 * SÜRÜM KURALI (OPS onayı):
 *  1. Aday kümesi `durum = 'yayinda'` sürümlerdir (taslak ve arşiv hiçbir koşulda seçilmez).
 *  2. Aralarında `yururluk <= bugün` olanlar yürürlüktedir; EN YENİ yürürlük tarihli olan seçilir (gelecek tarihli sürüm yürürlük gününe kadar görünmez).
 *  3. `yururluk = null` "yürürlük tarihi belirtilmemiş" demektir (OPS kararı c): böyle bir sürüm aday DEĞİLDİR ve hiç gösterilmez; sürüm numarası ne
 *     olursa olsun, tek başına da tarihli bir sürümle birlikte de. Bir sürümün görünmesi için yürürlük tarihinin yazılı olması gerekir (yürürlüğü bilinmeyen
 *     bir yasal metin "yürürlükte" sayılmaz: emin olunmayan sürüm göstermemek, belirsiz bir sürümü gösterip yanlış metni yürürlükte sunmaktan güvenlidir).
 *     Aynı yürürlük gününde birden çok sürüm varsa en yeni `surum` seçilir; sıra doğal sayısaldır (1.10 > 1.9), sayısal olarak eşit etiketlerde (1.1 ve 1.01)
 *     ham dizgi sırası bakar (1.1 > 1.01), böylece sonuç hiçbir durumda satır sırasına bağlı değildir.
 *  4. Yürürlükte tarihli sürüm yoksa (yalnız gelecek tarihli sürüm, yalnız tarihsiz sürüm ya da hiç kayıt) sonuç `null`dur: çağıran bunu notFound yoluna
 *     bağlar. Boş metin ya da boş nesne DÖNMEZ. Hata ("okuyamadım", `KatalogOkumaHatasi`) ile "yok" (`null`) ayrı durumlardır.
 *
 * BUGÜN: `yururluk` bir takvim günüdür (`date`); "bugün" Türkiye'nin takvim günüdür (`Europe/Istanbul`, UTC+3, yaz saati yok), sunucunun UTC günü
 * değil: yürürlük günü gece 00:00 (İstanbul) başlar. Parametre `YYYY-AA-GG` dizgisidir ve test için verilebilir; verilmezse gerçek saat kullanılır.
 * Geçersiz parametre `RangeError` fırlatır (veriye ve koda bakmadan): sessizce yanlış sürüm seçmektense çağıranın hatası görünür olur.
 *
 * Gövde (`govde_tr`, `govde_en`) ve başlığın İngilizcesi boş olabilir (M1: yalnız `baslik_tr` zorunlu): servis eksik dili Türkçeyle DOLDURMAZ,
 * iki dilin kolonları olduğu gibi döner; hangi dilin çizileceği ve eksik metnin ne olacağı çizen tarafın kararıdır.
 *
 * Geniş okumadır: sonuç iki dilin kolonlarını taşır; yükleyici onu `etiket.yasal(…)` ile etiketler (`yukleyici.ts`).
 */

/**
 * Yasal kod kalıbı: M1 `icerik_yasal_kod_ck` CHECK kısıtının AYNISI (`yasal.test.ts` migration metniyle karşılaştırır). Bu kalıba uymayan kod
 * veritabanında OLAMAZ: servis sorgu atmadan `null` verir, yükleyici de önbellek girdisi açmaz (kural dışı girdiyle sınırsız girdi açılamaz).
 */
export const YASAL_KOD_KALIBI = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function yasalKoduGecerliMi(kod: string): boolean {
  return YASAL_KOD_KALIBI.test(kod)
}

const ISO_TARIH = /^(\d{4})-(\d{2})-(\d{2})$/

/** Biçim `YYYY-AA-GG` olmalı VE gerçek bir takvim günü olmalı (2026-02-30 geçmez): dizgi karşılaştırması ancak o zaman tarih sırasıdır. */
export function isoTarihGecerliMi(deger: string): boolean {
  const parca = ISO_TARIH.exec(deger)
  if (parca === null) return false
  const yil = Number(parca[1])
  const ay = Number(parca[2])
  const gun = Number(parca[3])
  const tarih = new Date(Date.UTC(yil, ay - 1, gun))
  return tarih.getUTCFullYear() === yil && tarih.getUTCMonth() === ay - 1 && tarih.getUTCDate() === gun
}

const ISTANBUL_GUNU = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' })

/** Verilen anın (varsayılan: şimdi) İstanbul takvim günü, `YYYY-AA-GG`. */
export function bugunTarihi(simdi: Date = new Date()): string {
  const parcalar = ISTANBUL_GUNU.formatToParts(simdi)
  const al = (tur: Intl.DateTimeFormatPartTypes): string => {
    const deger = parcalar.find((p) => p.type === tur)?.value
    if (deger === undefined) throw new Error(`İstanbul tarihi çözülemedi: ${tur}`)
    return deger
  }
  return `${al('year')}-${al('month')}-${al('day')}`
}

function bugunuDenetle(bugun: string): void {
  if (!isoTarihGecerliMi(bugun)) throw new RangeError(`bugün geçerli bir YYYY-AA-GG tarihi değil: ${JSON.stringify(bugun)}`)
}

/** Sürüm seçiminin baktığı iki alan: servis satırları (`KatalogYasalMetin`, `KatalogYasalOzet`) ikisini de taşır. */
export interface YasalSurumAlanlari {
  surum: string
  yururluk: string | null
}

const SURUM_SIRASI = new Intl.Collator('en', { numeric: true })

/** Yürürlük tarihi yazılı (aday) sürüm: tarihsiz (`null`) sürüm aday olmadığı için karşılaştırmaya hiç girmez. */
interface TarihliSurum {
  surum: string
  yururluk: string
}

/**
 * `a`, `b`den daha YENİ mi? İkisi de yürürlüktedir ve tarihlidir: önce yürürlük günü, eşitse sürüm numarası (doğal sayısal sıra).
 *
 * İKİNCİ ANAHTAR: doğal sayısal karşılaştırma `1.1` ile `1.01`i (ve `1` ile `01`i) EŞİT sayar, ama M1 tekilliği (`(kiracı, kod, sürüm)`) metin
 * üzerindendir: iki etiket aynı kodda ve aynı günde bir arada bulunabilir. Eşitlikte "yeni mi" iki yönde de `false` olsaydı satır sırası kazanır,
 * sonuç girdi sırasına bağlı olurdu. Bu yüzden eşitlikte HAM DİZGİ (UTF-16 kod birimi) sırası bakar ve büyük dizgi yenidir
 * (`1.1` > `1.01`, `1` > `01`, `v2` > `v02`: sıfırla doldurulmuş etiket, sade etiketin ESKİ biçimi sayılır). İki dizgi birbirine eşit olamaz
 * (tekillik), yani sıra TAMDIR.
 */
function yenidirMi(a: TarihliSurum, b: TarihliSurum): boolean {
  if (a.yururluk !== b.yururluk) return a.yururluk > b.yururluk
  const sayisal = SURUM_SIRASI.compare(a.surum, b.surum)
  if (sayisal !== 0) return sayisal > 0
  return a.surum > b.surum
}

/**
 * SÜRÜM KURALININ tek uygulaması (dosya başı): `bugun` günü yürürlükte olan en yeni sürüm ya da `null`. Saftır; girdiyi değiştirmez, seçilen satırı
 * olduğu gibi (aynı nesne) döner, sonuç girdi sırasından bağımsızdır. Yürürlük tarihi `null` olan sürüm aday değildir (kural 3): ilk süzgeç budur ve
 * sorguda değil BELLEKTE yapılır, çünkü kural tek yerde ve testle kalmalıdır. Veritabanından gelen yürürlük değeri ISO tarihi değilse sessizce
 * sıralanmaz, `RangeError` fırlatır (kolon `date` olduğundan bu bir sözleşme ihlalidir).
 */
export function yururluktekiSurum<T extends YasalSurumAlanlari>(surumler: readonly T[], bugun: string): T | null {
  bugunuDenetle(bugun)
  const tarihliler = surumler.filter((s): s is T & TarihliSurum => s.yururluk !== null)
  let secilen: (T & TarihliSurum) | null = null
  for (const aday of tarihliler) {
    if (!isoTarihGecerliMi(aday.yururluk)) {
      throw new RangeError(`sürümün yürürlük tarihi geçerli bir YYYY-AA-GG değil: ${JSON.stringify(aday.yururluk)}`)
    }
    if (aday.yururluk > bugun) continue
    if (secilen === null || yenidirMi(aday, secilen)) secilen = aday
  }
  return secilen
}

/**
 * Bir yasal kodun `bugun` günü yürürlükteki metni; yürürlükte tarihli sürüm yoksa ya da kod kural dışıysa `null` (dosya başındaki kural 4). Kural dışı kod
 * sorgu atmadan `null` verir. Tek sorgu: kodun yayındaki TÜM sürümleri gelir (kodun birkaç sürümü vardır), seçim `yururluktekiSurum`dadır:
 * tarih ve tarihsiz sürüm süzgeci sorguya konmaz, çünkü sürüm kuralı tek yerde, testle kalmalıdır (sorguda tekrarlanırsa iki yerde yaşar).
 */
export async function yasalMetinGetir(
  supabase: SupabaseClient<Database>,
  kod: string,
  bugun: string = bugunTarihi(),
): Promise<KatalogYasalMetin | null> {
  bugunuDenetle(bugun)
  if (!yasalKoduGecerliMi(kod)) return null
  const satirlar = await listeOku('icerik_yasal', supabase.from('icerik_yasal').select(secim(YASAL_KOLONLARI)).eq('kod', kod).eq('durum', YAYINDA))
  return yururluktekiSurum(satirlar, bugun)
}

/**
 * `bugun` günü yürürlükte sürümü olan her yasal kodun tek metni (özet: kod, başlıklar, sürüm, yürürlük; gövde YOK), kod sırasıyla. Yürürlükte
 * sürümü olmayan kod listede yoktur (kural 4): sayfa listesi (`generateStaticParams`) ve site haritası, `null` verecek bir sayfa üretmez.
 */
export async function yasalMetinleri(supabase: SupabaseClient<Database>, bugun: string = bugunTarihi()): Promise<KatalogYasalOzet[]> {
  bugunuDenetle(bugun)
  const satirlar = await listeOku('icerik_yasal', supabase.from('icerik_yasal').select(secim(YASAL_OZET_KOLONLARI)).eq('durum', YAYINDA))
  const kodlara = new Map<string, KatalogYasalOzet[]>()
  for (const satir of satirlar) {
    const grup = kodlara.get(satir.kod)
    if (grup === undefined) kodlara.set(satir.kod, [satir])
    else grup.push(satir)
  }
  const metinler: KatalogYasalOzet[] = []
  for (const surumler of kodlara.values()) {
    const secilen = yururluktekiSurum(surumler, bugun)
    if (secilen !== null) metinler.push(secilen)
  }
  return metinler.sort((a, b) => (a.kod < b.kod ? -1 : 1))
}
