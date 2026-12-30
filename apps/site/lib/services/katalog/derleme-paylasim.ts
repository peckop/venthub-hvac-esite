import { mkdir, open, readFile, readdir, rename, rm, stat, writeFile, type FileHandle } from 'node:fs/promises'
import path from 'node:path'
import { scheduler } from 'node:timers/promises'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'
import { DERLEME_DIZINI_ENV, DERLEME_KIMLIGI_ENV, type Ortam } from '@/lib/supabase/derleme-kimligi'

/**
 * DERLEME İŞÇİLERİ ARASI PAYLAŞIM (ALT-460 madde 2). `derleme-okuma.ts` anlık görüntüyü süreç başına bir kez okur; `next build` birden çok işçi süreci
 * (sayfa verisi toplama ve statik üretim havuzları) açtığı için her işçi aynı tabloları Supabase'ten yeniden okuyordu (çıkış kotası). Bu modül okumayı
 * SÜREÇLER ARASI bir kez yapar: ilk okuyan satırları diske yazar, diğer işçiler dosyadan okur.
 *
 * KİM OKUR (kilit): `<kimlik>.<ad>.lock` dosyasını `wx` ile (yoksa oluştur, varsa hata) yaratan süreç okuyucudur; sonucu geçici dosyaya yazıp `rename` ile yerine koyar
 * (aynı dizinde atomik: okuyucu yarım dosya görmez) ve kilidi siler. Kilit varken gelenler 100 ms aralıkla dosyayı bekler. Sınırlar: kilit `KILIT_OMRU_MS`ten eskiyse
 * (okuyucu öldü) silinir; bekleme `BEKLEME_ZAMAN_ASIMI_MS`i aşarsa süreç KENDİ canlı okumasını yapar (uyarı günlüğüyle). Paylaşım yalnız tasarruftur, doğruluk koşulu değildir.
 *
 * SESSİZ HATA YOK: dosya yoksa okunur (okuyucu olarak) ya da beklenir; dosya bozuksa (JSON değil, dizi değil, zarf başka derlemeye, kiracıya, veritabanına ya da tabloya
 * ait) UYARI günlüğü yazılır ve canlı okunur; yazma başarısız olursa uyarı yazılır ve okunan veri yine döner. Okuma hatası (`oku` fırlatırsa) AYNEN yükselir (kilit
 * bırakılır; yarım dosya yazılmaz), bekleyenler sırayla kendi canlı okumasını dener ve aynı hatayı görür: derleme eskisi gibi düşer, boş veri yayınlanmaz.
 *
 * BAYATLIK YOK: dosya adı ve zarf, `derleme-kimligi.ts`in her derlemede ürettiği rastgele kimliği taşır; eski derlemenin dosyası (kalıcı `.next/cache`) bu kimlikle eşleşmez
 * ve okunmaz. Kural 12: zarfta kiracı (`VITRIN_KIRACI_ID`, okuma RLS'te de kiracıya kapsanır) ve veritabanı kaynağı (adres kökü) vardır, ikisi de eşleşmezse dosya reddedilir.
 * Anlık görüntü dilden bağımsızdır (iki dilin slug kolonları birlikte gelir, `derleme-okuma.ts` dil indeksini kurar), bu yüzden zarfta dil yoktur.
 *
 * ÇALIŞMA ANI: kimlik ve dizin ortam değişkenleri yalnız `next build` ana sürecinde kurulur (`next.config.ts`); `next start` ve testler kurmaz, `paylasimAyari` `null` döner
 * ve `surecArasiOku` doğrudan `oku`yu çağırır (eski davranış, aynen).
 *
 * VERİ: ham PostgREST satırlarıdır (JSON'dan gelir, JSON'a gider: gidiş-dönüş kayıpsız); herkese açık katalog verisi, sır ya da kişisel veri içermez.
 */

export const ZARF_SURUMU = 1
export const BEKLEME_ARALIGI_MS = 100
export const BEKLEME_ZAMAN_ASIMI_MS = 120_000
/** Okuyucu bu süreden uzun kilit tutuyorsa öldüğü varsayılır (en uzun tablo okuması saniyelerdir). */
export const KILIT_OMRU_MS = 120_000
/** Dizinde bu süreden eski paylaşım dosyaları (önceki derlemeler) okuyucu tarafından silinir. */
const ESKI_DOSYA_OMRU_MS = 24 * 60 * 60 * 1000

export interface PaylasimAyari {
  readonly dizin: string
  readonly kimlik: string
  readonly kiraci: string
  readonly kaynak: string
}

interface Zarf {
  readonly surum: number
  readonly kimlik: string
  readonly kiraci: string
  readonly kaynak: string
  readonly ad: string
  readonly veri: unknown
}

/** Paylaşım açık mı? Kimlik ve dizin ortamda yoksa (çalışma anı, dev, test) `null`: paylaşım yok. */
export function paylasimAyari(env: Ortam = process.env, kiraci: string = VITRIN_KIRACI_ID): PaylasimAyari | null {
  const kimlik = env[DERLEME_KIMLIGI_ENV]
  const dizin = env[DERLEME_DIZINI_ENV]
  if (kimlik === undefined || kimlik === '' || dizin === undefined || dizin === '') return null
  return { dizin, kimlik, kiraci, kaynak: veritabaniKaynagi(env) }
}

/**
 * Süreçler arası paylaşım bu süreçte açık mı (`next build` ana süreci kimlik ve dizin kurduysa)? ALT-490: bir okuyucu, paylaşım AÇIKKEN kendi dar sorgusu yerine
 * paylaşılan tablo satırlarından bellekte türetilebilir (çıktı aynı, canlı okuma bir kez); KAPALIYKEN (çalışma anı, dev, test) kendi sorgusunu AYNEN yapar.
 */
export function paylasimAcikMi(env?: Ortam): boolean {
  return paylasimAyari(env) !== null
}

/** Dosya adı ve zarf için güvenli ad: yalnız `[a-z0-9-]` (yol ayırıcı, nokta ve boşluk içeremez). */
const GECERLI_AD = /^[a-z0-9-]+$/
const GECERLI_KIMLIK = /^[A-Za-z0-9-]+$/

/** Veritabanı adres kökü (herkese açık `NEXT_PUBLIC_SUPABASE_URL`); çözülemezse boş: iki taraf da aynı boşu görür, yine eşleşir ve ayrım yapılamaz. */
function veritabaniKaynagi(env: Ortam): string {
  try {
    return new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? '').origin
  } catch {
    return ''
  }
}

// `scheduler.wait`: `guvenlik.test.ts` zamanlayıcıyı yalnız `sorgu.ts` (yeniden deneme) için serbest bırakır; bu bekleme kilit yoklamasıdır, yeniden deneme değil.
const bekle = (ms: number): Promise<void> => scheduler.wait(ms)
const hataKodu = (e: unknown): string | undefined => (typeof e === 'object' && e !== null && 'code' in e && typeof e.code === 'string' ? e.code : undefined)
const hataIletisi = (e: unknown): string => (e instanceof Error ? e.message : String(e))

type Okuma = { durum: 'tamam'; veri: unknown } | { durum: 'yok' } | { durum: 'bozuk'; neden: string }

async function dosyayiOku(dosya: string, ayar: PaylasimAyari, ad: string): Promise<Okuma> {
  let metin: string
  try {
    metin = await readFile(dosya, 'utf8')
  } catch (e) {
    if (hataKodu(e) === 'ENOENT') return { durum: 'yok' }
    return { durum: 'bozuk', neden: `okunamadı: ${hataKodu(e) ?? hataIletisi(e)}` }
  }
  let zarf: unknown
  try {
    zarf = JSON.parse(metin)
  } catch {
    return { durum: 'bozuk', neden: 'JSON değil' }
  }
  if (typeof zarf !== 'object' || zarf === null) return { durum: 'bozuk', neden: 'zarf nesne değil' }
  const z = zarf as Partial<Zarf>
  if (z.surum !== ZARF_SURUMU) return { durum: 'bozuk', neden: 'zarf sürümü farklı' }
  if (z.kimlik !== ayar.kimlik) return { durum: 'bozuk', neden: 'başka derlemenin dosyası' }
  if (z.kiraci !== ayar.kiraci) return { durum: 'bozuk', neden: 'başka kiracının dosyası' }
  if (z.kaynak !== ayar.kaynak) return { durum: 'bozuk', neden: 'başka veritabanının dosyası' }
  if (z.ad !== ad) return { durum: 'bozuk', neden: 'başka tablonun dosyası' }
  if (!Array.isArray(z.veri)) return { durum: 'bozuk', neden: 'veri dizi değil' }
  return { durum: 'tamam', veri: z.veri }
}

/** Atomik yazma: aynı dizinde geçici dosya, sonra `rename` (okuyucular yarım dosya görmez). Başarısızlıkta geçici dosya silinir ve hata yükselir. */
async function atomikYaz(dosya: string, zarf: Zarf): Promise<void> {
  const gecici = `${dosya}.${process.pid}.${Date.now()}.tmp`
  try {
    await writeFile(gecici, JSON.stringify(zarf), 'utf8')
    await rename(gecici, dosya)
  } catch (e) {
    await rm(gecici, { force: true })
    throw e
  }
}

/** Önceki derlemelerden kalan eski paylaşım dosyalarını siler (kalıcı `.next/cache` şişmesin); başarısızlık önemsizdir ve uyarıyla geçer. */
async function eskileriTemizle(ayar: PaylasimAyari): Promise<void> {
  try {
    const simdi = Date.now()
    for (const ad of await readdir(ayar.dizin)) {
      if (ad.startsWith(`${ayar.kimlik}.`)) continue
      const yol = path.join(ayar.dizin, ad)
      const durum = await stat(yol)
      if (simdi - durum.mtimeMs > ESKI_DOSYA_OMRU_MS) await rm(yol, { force: true })
    }
  } catch (e) {
    gunluk('uyari', 'katalog-derleme-paylasim-temizlik-basarisiz', { neden: hataKodu(e) ?? hataIletisi(e) })
  }
}

export interface PaylasimSecenegi {
  readonly bekleme_araligi_ms?: number
  readonly bekleme_zaman_asimi_ms?: number
  readonly kilit_omru_ms?: number
  /** Yalnız test: kilit alındıktan hemen sonra çağrılır (başka sürecin dosyayı tam bu anda yazmasını simüle eder). */
  readonly kilitten_sonra?: () => Promise<void>
}

/**
 * `oku`nun sonucunu (satır dizisi) derleme işçileri arasında BİR KEZ okunmuş olarak verir. Paylaşım kapalıysa (`ayar === null`) doğrudan `oku()`.
 * `oku` hatası yükselir. Dönen dizi `oku`nun ürettiği biçimdedir (dosyadan gelen JSON gidiş-dönüşü kayıpsızdır).
 */
export async function surecArasiOku<T>(
  ad: string,
  oku: () => Promise<T[]>,
  ayar: PaylasimAyari | null = paylasimAyari(),
  secenek: PaylasimSecenegi = {},
): Promise<T[]> {
  if (ayar === null) return oku()
  if (!GECERLI_AD.test(ad) || !GECERLI_KIMLIK.test(ayar.kimlik)) {
    gunluk('uyari', 'katalog-derleme-paylasim-gecersiz-ad', { ad })
    return oku()
  }
  // ÖLÇÜM GÜNLÜĞÜ (build günlüğünden sayılır: tablo başına `canli-okuma` satırı sayısı = gerçek Supabase okuması). Bilgi düzeyi, stdout; sır yok (kimlik ilk 8 hane).
  const canliOku = (): Promise<T[]> => {
    process.stdout.write(`[derleme-paylasim] canli-okuma tablo=${ad} kimlik=${ayar.kimlik.slice(0, 8)} pid=${process.pid}\n`)
    return oku()
  }
  const dosyadan = (veri: unknown): T[] => {
    process.stdout.write(`[derleme-paylasim] dosyadan tablo=${ad} pid=${process.pid}\n`)
    return veri as T[]
  }
  const aralik = secenek.bekleme_araligi_ms ?? BEKLEME_ARALIGI_MS
  const sinir = Date.now() + (secenek.bekleme_zaman_asimi_ms ?? BEKLEME_ZAMAN_ASIMI_MS)
  const kilitOmru = secenek.kilit_omru_ms ?? KILIT_OMRU_MS
  const dosya = path.join(ayar.dizin, `${ayar.kimlik}.${ad}.json`)
  const kilit = `${dosya.slice(0, -'.json'.length)}.lock`

  try {
    await mkdir(ayar.dizin, { recursive: true })
  } catch (e) {
    gunluk('uyari', 'katalog-derleme-paylasim-dizin-acilamadi', { ad, neden: hataKodu(e) ?? hataIletisi(e) })
    return canliOku()
  }

  for (;;) {
    const okuma = await dosyayiOku(dosya, ayar, ad)
    if (okuma.durum === 'tamam') return dosyadan(okuma.veri)
    if (okuma.durum === 'bozuk') {
      gunluk('uyari', 'katalog-derleme-paylasim-dosya-gecersiz', { ad, neden: okuma.neden })
      // Bozuk dosya ile kilitlenip beklemek yok: canlı okunur ve dosya (yazılabiliyorsa) yenisiyle değişir.
    }

    let tutamak: FileHandle
    try {
      tutamak = await open(kilit, 'wx')
    } catch (e) {
      if (hataKodu(e) !== 'EEXIST') {
        gunluk('uyari', 'katalog-derleme-paylasim-kilit-acilamadi', { ad, neden: hataKodu(e) ?? hataIletisi(e) })
        return canliOku()
      }
      // Kilit başkasında: bekle. Kilit ölü okuyucudan kaldıysa kaldır; süre dolduysa kendi canlı okumana dön.
      try {
        if (Date.now() - (await stat(kilit)).mtimeMs > kilitOmru) await rm(kilit, { force: true })
      } catch {
        // kilit az önce silindi: döngü yeniden dener
      }
      if (Date.now() >= sinir) {
        gunluk('uyari', 'katalog-derleme-paylasim-bekleme-doldu', { ad })
        return canliOku()
      }
      await bekle(aralik)
      continue
    }

    // Okuyucu BİZ: kilit tutamağı işi bitene dek açık kalır (Windows'ta açık dosya silinemez, bu yüzden önce kapatılır).
    try {
      await tutamak.close()
      await secenek.kilitten_sonra?.()
      // YARIŞ: önceki okuyucu, biz "dosya yok" gördükten SONRA yazıp kilidi bırakmış olabilir; kilidi alınca dosyaya bir kez daha bak, geçerliyse canlı okuma YAPMA.
      const yeniden = await dosyayiOku(dosya, ayar, ad)
      if (yeniden.durum === 'tamam') return dosyadan(yeniden.veri)
      const veri = await canliOku()
      try {
        await atomikYaz(dosya, { surum: ZARF_SURUMU, kimlik: ayar.kimlik, kiraci: ayar.kiraci, kaynak: ayar.kaynak, ad, veri })
      } catch (e) {
        gunluk('uyari', 'katalog-derleme-paylasim-yazilamadi', { ad, neden: hataKodu(e) ?? hataIletisi(e) })
      }
      await eskileriTemizle(ayar)
      return veri
    } finally {
      await rm(kilit, { force: true })
    }
  }
}
