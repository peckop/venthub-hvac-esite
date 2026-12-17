import { isIP } from 'node:net'

/**
 * Anonim uçlar için bellek içi oran sınırı (ALT-329; ilk kullanıcı: arama önerisi ucu, URN-203).
 * Cetvel: docs/standards/yeni-site-standard.md Y25. Kapı: INV-YENI-SITE-ORAN-1 (`oran-siniri.test.ts`).
 *
 * Kullanım (çağıran uç):
 *   const sinir = oranSiniri({ uc: 'arama-oneri', pencereMs: 10_000, azami: 30 }, request.headers)
 *   if (!sinir.izin) return cokFazlaIstek(sinir.retryAfterSn)
 *
 * Neden bellek içi: site tek DigitalOcean damlacığında, tek Coolify kapsayıcısında koşar ve Cloudflare yalnız DNS verir
 * (gri bulut, barindirma-standard.md B1); kenarda hazır bir oran sınırı yoktur. Ortak depo (Redis, veritabanı) bu uç için
 * ek bağımlılık ve ek yük olurdu. Bedeli bilinen sınırlardır (aşağıda ve Y25'te).
 *
 * Algoritma: KAYAN GÜNLÜK. Anahtar başına, pencere içinde KABUL EDİLMİŞ isteklerin zaman damgaları tutulur; pencereden çıkan
 * damgalar her erişimde atılır. Reddedilen istek damga bırakmaz (sürekli vuran istemci kendi kilidini uzatmaz). İki kovalı
 * yaklaşık pencere anahtar başına sabit bellek verirdi, ama sınır kenarında sayıyı yaklaştırır ve `Retry-After`'ı yaklaşık
 * verirdi; kesin günlük, azami küçük (onlarca) olan anonim uçlarda ihmal edilebilir bellek ister: anahtar başına en çok
 * `azami` damga (`azami` 1000 ile sınırlı), anahtar sayısı `ANAHTAR_TAVANI` ile sınırlı; en kötü durum 10.000 x 1000 x 8 bayt
 * (yaklaşık 80 MB, tasarım sınırı, ölçülmedi; uygulama bellek sınırı 512 MB, yeni-site-standard.md Y20) ve tipik azami
 * 30 iken birkaç MB.
 *
 * Saat: `simdi` enjekte edilebilir (testte sahte saat). Varsayılan `performance.now()` MONOTONDUR: duvar saati geri alınırsa
 * (NTP) damgalar gelecekte kalıp anahtarları pencereden uzun kilitlerdi. Aynı `uc` için `pencereMs` ve `azami` sabit olmalıdır.
 *
 * İSTEMCİ ANAHTARI: yalnız `x-real-ip`. Kapsayıcının önündeki Traefik'in bunu koyduğu ve istemcinin yazdığı değeri ezdiği
 * varsayımdır: ÖLÇÜLMEDİ, yayında doğrulanacak (Y25 doğrulama tarifi). `x-forwarded-for` HİÇ okunmaz: istemci istediği
 * değeri yazabilir, anahtar yapılırsa her istekte yeni IP ile sınır aşılır (testle kilitli). `x-real-ip` yoksa, uzunluğu
 * 45'i aşıyorsa ya da geçerli IPv4/IPv6 değilse istek ORTAK kovaya (`uc|bilinmiyor`) düşer ve aynı sınıra tabidir; "IP yoksa
 * serbest" fail-open olurdu (kural 11, "varsa kontrol et" yasağı). Bedeli: başlık yayında hiç gelmezse bütün istemciler tek
 * sınırı paylaşır; yayında doğrulama bunu da yakalar.
 *
 * Kiracı: imzada yok, uç tek kiracılıdır (vitrin kiracısı, `lib/tazeleme/kiraci.ts`). Çok kiracı açılırsa (kural 12, Faz 2
 * PARK) kiracı `uc` dizesine eklenir (ör. uc: kiraciKimligi + ':arama-oneri'); imza değişmez.
 *
 * Bilinen sınırlar: (1) süreç yeniden başlayınca sayaçlar sıfırlanır; (2) çok örnekte her örnek kendi sayacını tutar (etkin
 * sınır örnek sayısı x azami); (3) IPv6'da adres başına sayılır, /64 öbekleme yoktur: saldırgan bir /64 bloğundan çok adres
 * üretirse sınırı aşar; (4) anahtar tavanı dolarsa en az kullanılan anahtar atılır (sayacı sıfırlanır), tavanı dolduracak
 * çok sayıda farklı adres sınırı zayıflatır; (5) aynı `uc` iki ayrı paketten çağrılırsa sayaç bölünebilir (ölçülmedi).
 */

/** Genel depodaki anahtar üst sınırı. Aşılınca en az kullanılan anahtarlar atılır. */
export const ANAHTAR_TAVANI = 10_000

/** Süresi geçmiş anahtarların tam süpürmesi en sık bu aralıkta, erişim anında yapılır (zamanlayıcı yok). */
export const SUPURME_ARALIGI_MS = 30_000

/** `azami` üst sınırı: anahtar başına damga listesinin (dolayısıyla belleğin) tavanı. */
const AZAMI_USTSINIR = 1_000

const ORTAK_KOVA = 'bilinmiyor'

/** Metin olarak yazılabilen en uzun IPv6 (IPv4 gömülü biçim dahil) 45 karakterdir. */
const IP_UZUNLUK_USTSINIR = 45

export interface OranSiniriAyari {
  /** Uç adı; sayaç anahtarının parçasıdır, uçlar birbirini etkilemez. */
  readonly uc: string
  /** Kayan pencere uzunluğu (ms), sıfırdan büyük sonlu sayı. */
  readonly pencereMs: number
  /** Pencere içinde izin verilen istek sayısı, 1 ile 1000 arası tam sayı. */
  readonly azami: number
}

export interface OranSiniriSonucu {
  readonly izin: boolean
  /** Bu istekten sonra pencerede kalan hak; reddedilince 0. */
  readonly kalan: number
  /** İzin yoksa en az 1 (tam saniye); izin varsa 0. */
  readonly retryAfterSn: number
}

export interface OranDeposu {
  sinirla(ayar: OranSiniriAyari, basliklar: Headers, simdi?: () => number): OranSiniriSonucu
  /** Depodaki anahtar sayısı (test ve izleme için). */
  boyut(): number
}

interface Girdi {
  /** Pencere içindeki kabul edilmiş isteklerin damgaları, artan sırada. */
  readonly damgalar: readonly number[]
  /** Son damganın pencereden çıkacağı an; süpürme bu değere bakar. */
  readonly bitis: number
}

const varsayilanSaat = (): number => performance.now()

/** Yapılandırma hatası sessiz izne çevrilmez: açık hata olarak yükselir (kapı kapalı kalır). */
function ayariDogrula(ayar: OranSiniriAyari): void {
  if (typeof ayar.uc !== 'string' || ayar.uc === '') {
    throw new RangeError('oranSiniri: uc boş olamaz')
  }
  if (!Number.isFinite(ayar.pencereMs) || ayar.pencereMs <= 0) {
    throw new RangeError('oranSiniri: pencereMs sıfırdan büyük sonlu bir sayı olmalı')
  }
  if (!Number.isInteger(ayar.azami) || ayar.azami < 1 || ayar.azami > AZAMI_USTSINIR) {
    throw new RangeError(`oranSiniri: azami 1 ile ${AZAMI_USTSINIR} arasında tam sayı olmalı`)
  }
}

/** İstemci anahtarı: geçerli `x-real-ip` ya da ortak kova. `x-forwarded-for` bilerek okunmaz. */
function istemciAnahtari(basliklar: Headers): string {
  const ham = basliklar.get('x-real-ip')
  if (ham === null) return ORTAK_KOVA
  const ip = ham.trim().toLowerCase()
  if (ip.length === 0 || ip.length > IP_UZUNLUK_USTSINIR) return ORTAK_KOVA
  // `isIP` bölge kimliğini (fe80::1%eth0) kabul eder; anahtarı kirletmesin diye reddedilir.
  if (ip.includes('%') || isIP(ip) === 0) return ORTAK_KOVA
  return ip
}

/** Yalıtılmış bir depo kurar. Genel kullanım `oranSiniri`'dır; bu işlev tavan ve süpürmeyi küçük sayılarla sınamak içindir. */
export function oranDeposuKur(tavan: number): OranDeposu {
  if (!Number.isInteger(tavan) || tavan < 1) {
    throw new RangeError('oranDeposuKur: tavan pozitif tam sayı olmalı')
  }
  // Map ekleme sırası = son kullanım sırası: her erişimde anahtar silinip yeniden eklenir, baştaki en az kullanılandır.
  const girdiler = new Map<string, Girdi>()
  let sonSupurme: number | null = null

  function supur(an: number): void {
    for (const [anahtar, girdi] of girdiler) {
      if (girdi.bitis <= an) girdiler.delete(anahtar)
    }
  }

  function sinirla(ayar: OranSiniriAyari, basliklar: Headers, saat: () => number = varsayilanSaat): OranSiniriSonucu {
    ayariDogrula(ayar)
    const an = saat()

    if (sonSupurme === null) {
      sonSupurme = an
    } else if (an - sonSupurme >= SUPURME_ARALIGI_MS) {
      supur(an)
      sonSupurme = an
    }

    const anahtar = `${ayar.uc}|${istemciAnahtari(basliklar)}`
    const esik = an - ayar.pencereMs
    const onceki = girdiler.get(anahtar)?.damgalar ?? []
    // Damgalar artan sıradadır: ilk pencere-içi damgadan sonrası kalır (esik'e eşit damga pencereden ÇIKMIŞTIR).
    const ilk = onceki.findIndex((t) => t > esik)
    const gecerli = ilk === -1 ? [] : onceki.slice(ilk)
    const enEski = gecerli[0]

    let damgalar: readonly number[]
    let sonuc: OranSiniriSonucu
    if (enEski === undefined || gecerli.length < ayar.azami) {
      damgalar = [...gecerli, an]
      sonuc = { izin: true, kalan: ayar.azami - damgalar.length, retryAfterSn: 0 }
    } else {
      damgalar = gecerli
      sonuc = { izin: false, kalan: 0, retryAfterSn: Math.max(1, Math.ceil((enEski + ayar.pencereMs - an) / 1000)) }
    }

    // Reddedilen anahtar da sona taşınır: vuran istemcinin kaydı tavan baskısında ilk atılan olmasın.
    girdiler.delete(anahtar)
    girdiler.set(anahtar, { damgalar, bitis: (damgalar.at(-1) ?? an) + ayar.pencereMs })

    while (girdiler.size > tavan) {
      const enAzKullanilan = girdiler.keys().next()
      if (enAzKullanilan.done) break
      girdiler.delete(enAzKullanilan.value)
    }
    return sonuc
  }

  return { sinirla, boyut: () => girdiler.size }
}

const genelDepo = oranDeposuKur(ANAHTAR_TAVANI)

/**
 * Anonim bir ucun isteğini sayar ve karar verir. `basliklar` isteğin başlıklarıdır (`request.headers`); IP yalnız
 * `x-real-ip`'ten gelir. `simdi` verilmezse monoton saat kullanılır. Geçersiz ayar `RangeError` fırlatır.
 */
export function oranSiniri(ayar: OranSiniriAyari, basliklar: Headers, simdi?: () => number): OranSiniriSonucu {
  return genelDepo.sinirla(ayar, basliklar, simdi)
}

/** Genel depodaki anahtar sayısı (izleme ve tavan testi için). */
export function oranSiniriBoyutu(): number {
  return genelDepo.boyut()
}

/**
 * Sınır aşılınca dönen yanıt: 429, `Retry-After` (tam saniye, en az 1) ve önbelleksiz gövde. `retryAfterSn` geçersizse
 * (NaN, sonsuz, sıfır, negatif) başlık yine geçerli kalır ve 1 olur.
 */
export function cokFazlaIstek(retryAfterSn: number): Response {
  const sn = Number.isFinite(retryAfterSn) ? Math.max(1, Math.ceil(retryAfterSn)) : 1
  return Response.json(
    { hata: 'cok-fazla-istek' },
    { status: 429, headers: { 'Retry-After': String(sn), 'Cache-Control': 'no-store' } },
  )
}
