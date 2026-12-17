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
 * verirdi; kesin günlük, azami küçük (onlarca) olan anonim uçlarda küçük bellek ister: anahtar başına en çok `azami` damga
 * (`azami` en çok 200), anahtar sayısı `ANAHTAR_TAVANI` ile sınırlı. ÖLÇÜLDÜ (17 Aralık 2026, Node 24, 10.000 dolu anahtar,
 * heap farkı): azami 30 iken 9,6 MB, azami 200 iken 20,5 MB; azami 1000 iken 116,5 MB çıktığı için üst sınır 200'dür
 * (uygulama bellek sınırı 512 MB, yeni-site-standard.md Y20). Daha büyük azami gereken uç sayaç tabanlı ayrı bir karar ister.
 *
 * Saat: `simdi` enjekte edilebilir (testte sahte saat). Varsayılan `performance.now()` MONOTONDUR: duvar saati geri alınırsa
 * (NTP) damgalar gelecekte kalıp anahtarları pencereden uzun kilitlerdi. Aynı `uc` için `pencereMs` ve `azami` sabit olmalıdır.
 *
 * İSTEMCİ ANAHTARI: yalnız `x-real-ip`. ÖLÇÜLMEDİ: kapsayıcının önündeki Traefik'in `x-real-ip` başlığını koyduğu ve
 * istemcinin gönderdiği değerin ÜSTÜNE yazdığı doğrulanmadı; yayından önce doğrulanacak (Y25 doğrulama tarifi). Üstüne
 * yazmıyorsa istemci başlığı döndürerek sınırı aşar ve başkasının kovasını doldurabilir. `x-forwarded-for` HİÇ okunmaz:
 * istemci istediği değeri yazabilir, anahtar yapılırsa her istekte yeni IP ile sınır aşılır (testle kilitli). `x-real-ip`
 * yoksa, uzunluğu 45'i aşıyorsa ya da geçerli IPv4/IPv6 değilse istek ORTAK kovaya (`uc|bilinmiyor`) düşer ve aynı sınıra
 * tabidir; "IP yoksa serbest" fail-open olurdu (kural 11, "varsa kontrol et" yasağı). Bedeli: başlık yayında hiç gelmezse
 * bütün istemciler tek sınırı paylaşır; yayında doğrulama bunu da yakalar.
 *
 * IPv6: adres anahtara yazılmadan /64 önekine indirgenir (`::` ve sıfır dolgusu açılır). Bir istemci kendi /64 bloğunda
 * istek başına farklı adres kullanabilir; adres anahtar olsaydı her adres ayrı kova sayılır, sınır işlemezdi. IPv4-mapped adres
 * (::ffff:a.b.c.d) IPv4 gibi sayılır. Sınır: /64'ten büyük blok sahibi (ör. /48) çok sayıda /64 kullanabilir.
 *
 * TAHLİYE YOK, TAŞMA KOVASI VAR: anahtar sayısı `tavan`a ulaşınca CANLI girdi atılmaz. Atılsaydı saldırgan tavanı yeni
 * anahtarlarla doldurup sınırı aşmış bir istemcinin sayacını sıfırlatırdı. Önce yalnız süresi dolmuş girdiler atılır
 * (süpürme); yer açılamıyorsa bilinmeyen anahtar uç başına TEK ortak taşma kovasına gider ve bu kova tek bir istemci gibi
 * (aynı `azami`, aynı pencere) sayılır: tavan doluyken bilinmeyen bütün istemcilere birlikte `azami` hak düşer. Seçenekler:
 * (a) tavan dolar dolmaz bütün bilinmeyenleri taşmaya göndermek, süresi dolmuş ama henüz süpürülmemiş girdiler yüzünden bile
 * meşru yeni istemcileri ortak kovaya iterdi; (b) önce süresi dolmuşları atıp yer yoksa taşmaya göndermek seçildi.
 * Süpürme erişim anında, en çok SUPURME_ARALIGI_MS'de bir tam tarama olarak koşar (zamanlayıcı yok); tavan doluyken saldırı
 * akışında da maliyet bu sınırla saniyede bir tam taramadır (ölçüldü: 10.000 dolu anahtarda çağrı başına yaklaşık 0,7 ile
 * 4 ms, taramasız çağrı 0,01 ms). Bedel: saldırı sürerken tavandaki istemciler etkilenmez, ama
 * yeni gelen meşru istemciler ortak taşma hakkını paylaşır; son tarama ile süre dolumu arasındaki en çok SUPURME_ARALIGI_MS
 * boyunca yer açılmamış sayılır.
 *
 * Kiracı: imzada yok, uç tek kiracılıdır (vitrin kiracısı, `lib/tazeleme/kiraci.ts`). Çok kiracı açılırsa (kural 12, Faz 2
 * PARK) kiracı `uc` dizesine eklenir (ör. uc: kiraciKimligi + ':arama-oneri'); imza değişmez.
 *
 * Bilinen sınırlar: (1) süreç yeniden başlayınca sayaçlar sıfırlanır; (2) çok örnekte her örnek kendi sayacını tutar (etkin
 * sınır örnek sayısı x azami); (3) IPv4'te NAT arkasındaki istemciler tek adrestir, IPv6'da /64 tek istemci sayılır;
 * (4) tavanı çok sayıda farklı adresle dolduran saldırgan meşru YENİ istemcileri ortak taşma hakkına iter (var olanlar
 * korunur); (5) aynı `uc` iki ayrı paketten çağrılırsa sayaç bölünebilir (ölçülmedi).
 */

/** Genel depodaki anahtar üst sınırı. Dolunca yeni anahtarlar uç başına taşma kovasına gider; canlı girdi atılmaz. */
export const ANAHTAR_TAVANI = 10_000

/** Süresi geçmiş anahtarların tam süpürmesi en sık bu aralıkta, erişim anında yapılır (zamanlayıcı yok). */
export const SUPURME_ARALIGI_MS = 1_000

/** `azami` üst sınırı: anahtar başına damga listesinin (dolayısıyla belleğin) tavanı; ölçüm başlıkta. */
const AZAMI_USTSINIR = 200

const ORTAK_KOVA = 'bilinmiyor'

/** Metin olarak yazılabilen en uzun IPv6 (IPv4 gömülü biçim dahil) 45 karakterdir. */
const IP_UZUNLUK_USTSINIR = 45

export interface OranSiniriAyari {
  /** Uç adı; sayaç anahtarının parçasıdır, uçlar birbirini etkilemez. */
  readonly uc: string
  /** Kayan pencere uzunluğu (ms), sıfırdan büyük sonlu sayı. */
  readonly pencereMs: number
  /** Pencere içinde izin verilen istek sayısı, 1 ile 200 arası tam sayı. */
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
  /** Ana depodaki anahtar sayısı (taşma kovaları hariç; test ve izleme için). */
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

/**
 * Geçerli (`isIP` ile doğrulanmış) IPv6 metnini 8 sayıya açar: `::` kısaltması ve sıfır dolgusu açılır, sondaki gömülü
 * IPv4 (a.b.c.d) iki gruba çevrilir. Beklenmeyen bir biçimde `null` döner (çağıran ortak kovaya düşer).
 */
function ipv6Gruplari(ip: string): number[] | null {
  let metin = ip
  const sonAyirac = metin.lastIndexOf(':')
  const sonParca = metin.slice(sonAyirac + 1)
  if (sonParca.includes('.')) {
    const sekizli = sonParca.split('.').map(Number)
    const [a = 0, b = 0, c = 0, d = 0] = sekizli
    metin = `${metin.slice(0, sonAyirac + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`
  }
  const yarimlar = metin.split('::')
  let gruplar: string[]
  if (yarimlar.length === 1) {
    gruplar = metin.split(':')
  } else if (yarimlar.length === 2) {
    const bas = yarimlar[0] ? yarimlar[0].split(':') : []
    const son = yarimlar[1] ? yarimlar[1].split(':') : []
    const eksik = 8 - bas.length - son.length
    if (eksik < 0) return null
    gruplar = [...bas, ...Array<string>(eksik).fill('0'), ...son]
  } else {
    return null
  }
  if (gruplar.length !== 8) return null
  const sayilar = gruplar.map((g) => Number.parseInt(g, 16))
  return sayilar.some((s) => !Number.isInteger(s)) ? null : sayilar
}

/** IPv6 anahtarı: IPv4-mapped ise IPv4 metni, değilse ilk 64 bit (4 grup) + "::/64". */
function ipv6Anahtari(ip: string): string | null {
  const g = ipv6Gruplari(ip)
  if (g === null) return null
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
    const yuksek = g[6] ?? 0
    const dusuk = g[7] ?? 0
    return `${yuksek >> 8}.${yuksek & 255}.${dusuk >> 8}.${dusuk & 255}`
  }
  return `${g.slice(0, 4).map((x) => x.toString(16)).join(':')}::/64`
}

/** İstemci anahtarı: geçerli `x-real-ip` (IPv6 ise /64) ya da ortak kova. `x-forwarded-for` bilerek okunmaz. */
function istemciAnahtari(basliklar: Headers): string {
  const ham = basliklar.get('x-real-ip')
  if (ham === null) return ORTAK_KOVA
  const ip = ham.trim().toLowerCase()
  if (ip.length === 0 || ip.length > IP_UZUNLUK_USTSINIR) return ORTAK_KOVA
  // `isIP` bölge kimliğini (fe80::1%eth0) kabul eder; anahtarı kirletmesin diye reddedilir.
  if (ip.includes('%')) return ORTAK_KOVA
  const surum = isIP(ip)
  if (surum === 4) return ip
  if (surum === 6) return ipv6Anahtari(ip) ?? ORTAK_KOVA
  return ORTAK_KOVA
}

/** Yalıtılmış bir depo kurar. Genel kullanım `oranSiniri`'dır; bu işlev tavan ve süpürmeyi küçük sayılarla sınamak içindir. */
export function oranDeposuKur(tavan: number): OranDeposu {
  if (!Number.isInteger(tavan) || tavan < 1) {
    throw new RangeError('oranDeposuKur: tavan pozitif tam sayı olmalı')
  }
  /** En çok `tavan` anahtar. Canlı girdi tavan baskısıyla atılmaz (başlıktaki TAHLİYE YOK notu). */
  const girdiler = new Map<string, Girdi>()
  /** Tavan doluyken bilinmeyen anahtarların uç başına tek ortak kovası; anahtar `uc`'dir (sayısı uç sayısıyla sınırlı). */
  const tasma = new Map<string, Girdi>()
  let sonSupurme: number | null = null

  function supur(an: number): void {
    for (const harita of [girdiler, tasma]) {
      for (const [anahtar, girdi] of harita) {
        if (girdi.bitis <= an) harita.delete(anahtar)
      }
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
    // Tavan dolu ve anahtar bilinmiyorsa: canlı girdi atılmaz, istek uç başına tek taşma kovasına gider.
    const tasiyor = !girdiler.has(anahtar) && girdiler.size >= tavan
    const depo = tasiyor ? tasma : girdiler
    const depoAnahtari = tasiyor ? ayar.uc : anahtar

    const esik = an - ayar.pencereMs
    const onceki = depo.get(depoAnahtari)?.damgalar ?? []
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

    depo.set(depoAnahtari, { damgalar, bitis: (damgalar.at(-1) ?? an) + ayar.pencereMs })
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
