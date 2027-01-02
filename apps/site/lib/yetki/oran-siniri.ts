import { isIP } from 'node:net'

import { gunluk } from '@/lib/tazeleme/gunluk'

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
 * Saat: depo kurulurken verilir (`oranDeposuKur(tavan, saat)`, testte sahte saat); `oranSiniri` çağrı başına saat ALMAZ.
 * Bütün uçlar tek süpürme saatini (`sonSupurme`) paylaşır: bir çağrı kendi saatini (ör. `Date.now`) geçebilseydi süpürme o
 * saate göre koşar, başka ucun canlı sayaçlarını silerdi. Varsayılan `performance.now()` MONOTONDUR: duvar saati geri alınırsa
 * (NTP) damgalar gelecekte kalıp anahtarları pencereden uzun kilitlerdi. Aynı `uc` için `pencereMs` ve `azami` sabit olmalıdır.
 *
 * İSTEMCİ ANAHTARI: yalnız `x-real-ip`. ÖLÇÜLMEDİ: kapsayıcının önündeki Traefik'in `x-real-ip` başlığını koyduğu ve
 * istemcinin gönderdiği değerin ÜSTÜNE yazdığı doğrulanmadı; yayından önce doğrulanacak (Y25 doğrulama tarifi). Üstüne
 * yazmıyorsa istemci başlığı döndürerek sınırı aşar ve başkasının kovasını doldurabilir. `x-forwarded-for` HİÇ okunmaz:
 * istemci istediği değeri yazabilir, anahtar yapılırsa her istekte yeni IP ile sınır aşılır (testle kilitli). `x-real-ip`
 * yoksa, uzunluğu 45'i aşıyorsa ya da geçerli IPv4/IPv6 değilse istek ORTAK kovaya (anahtar "bilinmiyor") düşer ve aynı sınıra
 * tabidir; "IP yoksa serbest" fail-open olurdu (kural 11, "varsa kontrol et" yasağı). Bedeli: başlık yayında hiç gelmezse
 * bütün istemciler tek sınırı paylaşır; yayında doğrulama bunu da yakalar.
 *
 * IPv6: adres anahtara yazılmadan /64 önekine indirgenir (`::` ve sıfır dolgusu açılır). Bir istemci kendi /64 bloğunda
 * istek başına farklı adres kullanabilir; adres anahtar olsaydı her adres ayrı kova sayılır, sınır işlemezdi. IPv4-mapped adres
 * (::ffff:a.b.c.d) IPv4 gibi sayılır. Sınır: /64'ten büyük blok sahibi (ör. /48) çok sayıda /64 kullanabilir.
 *
 * TAVAN UÇ BAŞINADIR; SINIRDAKİ GİRDİ ATILMAZ: her uç kendi `tavan` anahtarını taşır, bir ucun anahtarları başka bir ucun
 * yerini dolduramaz. Uç doluyken yeni bir anahtar gelirse önce SÜRESİ DOLMUŞ (son damgası pencereden çıkmış, henüz
 * süpürülmemiş; hiç hak tüketmiyor) en eski girdi aranır; o yoksa o anda sınırı AŞMAMIŞ (pencerede `azami`dan az isteği
 * olan) en eski girdi atılır ve yeni anahtar kendi kovasını alır. Sınıra ulaşmış girdi atılmaz: atılsaydı saldırgan tavanı
 * yeni anahtarlarla doldurup sınırı aşmış bir istemcinin sayacını sıfırlatırdı. Sınır-altı bir girdinin atılması bedelsiz
 * değildir: sayacı sıfırlanır, bu yüzden TAHLİYE EDİLEN ANAHTAR BİR PENCERE İÇİNDE EN ÇOK 2·azami−1 İSTEK ALABİLİR (tahliyeden
 * önce en çok azami−1, sonra taze azami). Süresi dolmuşu önce seçmek bu payı gereksiz yere vermemek içindir (atılan girdi
 * pencerede zaten hak tüketmiyordu). Yalnız uçtaki BÜTÜN girdiler sınırdaysa bilinmeyen anahtar uç başına TEK ortak taşma
 * kovasına gider; kova tek bir istemci gibi (aynı `azami`, aynı pencere) sayılır ve bu yola ilk düşüşte `gunluk('uyari')`
 * ile BİR uyarı yazılır (kova süresi dolup süpürülünce yeni dönemde yeniden); izleme bunu görür. Taşma kovası yalnız bir ucun
 * tavanı kabul edilmiş `azami` x `tavan` isteğiyle sınıra getirilirse devreye girer; ondan önce meşru yeni istemci hizmet
 * dışı kalmaz. (`console.warn` değil `gunluk`: yeni sitenin ESLint'i `no-console`'u error sayar, satır içi kapatma yasak.)
 * Süpürme (süresi dolmuşları kovaların hepsinden siler, boşalan uç kaydını düşürür) erişim anında, en çok
 * SUPURME_ARALIGI_MS'de bir tam tarama olarak koşar (zamanlayıcı yok; ölçüldü: 10.000 dolu anahtarda çağrı başına yaklaşık
 * 0,7 ile 4 ms, taramasız çağrı 0,01 ms). Atılacak girdiyi seçen tarama, süresi dolmuşu bulmak için dolu uçta anahtar sayısı
 * kadar (en çok `tavan`) O(1) kontroldür: süresi dolmuş girdi yoksa her yeni anahtar çağrısı bütün girdileri dolaşır. Bu
 * yola ulaşmak için uçta `tavan` farklı anahtar gerekir (ucuz değil), ama ulaşan istemci (ör. /64 blokları döndüren) çağrı
 * başına bu taramayı ister; bedeli aşağıdaki ölçümdür, çağıran uç bunu isteğin kendi maliyetine ekleyerek düşünür.
 * ÖLÇÜLDÜ (17 Aralık 2026, Node 24, 10.000 anahtarlı dolu uçta yeni anahtar çağrısı, 200 çağrı): hepsi sınırdayken (taşma
 * yolu) ortalama 0,22 ms (p95 0,31 ms); sınırın altında girdi varken, süresi dolmuş yokken (tahliye yolu) azami 2 için
 * ortalama 0,16 ms (p95 0,35 ms), azami 30 için 0,12 ms (p95 0,25 ms). Süresi dolmuşu aramadan önceki tahliye yolu 0,003 ms
 * idi; 0,1 ile 0,2 ms'lik fark süresi dolmuş girdiyi öncelemenin bedelidir.
 *
 * Kiracı: imzada yok, uç tek kiracılıdır (vitrin kiracısı, `lib/tazeleme/kiraci.ts`). Çok kiracı açılırsa (kural 12, Faz 2
 * PARK) kiracı `uc` dizesine eklenir (ör. uc: kiraciKimligi + ':arama-oneri'); imza değişmez. KURAL: kiracı kimliği YALNIZ
 * çözümlenmiş kiracı kaydından gelir (`lib/tazeleme/kiraci.ts`), istek başlığından, çerezden ya da sorgu parametresinden ASLA;
 * `uc` kodda SABİT bir literaldir. İstemci değeri `uc`'ye girerse saldırgan uç adı üreterek hem bellekte uç kaydı açar hem de
 * her yeni adla taze sayaç alır (sınır işlemez). Kodla da savunulur: uç adı en çok `UC_ADI_UZUNLUK_USTSINIR` (64) karakter,
 * uç sayısı en çok `UC_TAVANI` (64); aşılırsa `RangeError` (sessiz izin yok, çağıran hatayı görür).
 *
 * Bilinen sınırlar: (1) süreç yeniden başlayınca sayaçlar sıfırlanır; (2) çok örnekte her örnek kendi sayacını tutar (etkin
 * sınır örnek sayısı x azami); (3) IPv4'te NAT arkasındaki istemciler tek adrestir, IPv6'da /64 tek istemci sayılır;
 * (4) bir ucun BÜTÜN `tavan` anahtarını sınıra getiren (her biri `azami` kabul edilmiş istek; 10.000 farklı adres) saldırgan,
 * o uca gelen meşru YENİ istemcileri ortak taşma hakkına iter; var olan istemciler ve başka uçlar etkilenmez, uyarı yazılır;
 * (5) aynı `uc` iki ayrı paketten çağrılırsa sayaç bölünebilir (ölçülmedi); (6) bellek uç sayısıyla çarpılır (uç başına en
 * çok 10.000 anahtar, ölçüm yukarıda); bugün tek uç. `UC_TAVANI` (64) kodlama hatasına karşı bir üst sınırdır, bellek
 * garantisi DEĞİLDİR: 64 uç x uç başına ölçülen bellek 512 MB uygulama sınırını aşabilir; gerçek kullanım birkaç uçtur ve her
 * uç küçük `azami` seçer.
 */

/** Uç başına anahtar üst sınırı. Dolunca sınırı aşmamış en eski girdi atılır; hepsi sınırdaysa taşma kovası kullanılır. */
export const ANAHTAR_TAVANI = 10_000

/** Depodaki canlı uç sayısı üst sınırı: `uc` sabit literaldir, bu sınır kodlama hatasını (istemci değerinin `uc`'ye girmesini) yakalar. */
export const UC_TAVANI = 64

/** Uç adı uzunluk üst sınırı (karakter): uzun, değişken bir `uc` bir kodlama hatasının işaretidir. */
export const UC_ADI_UZUNLUK_USTSINIR = 64

/** Süresi geçmiş anahtarların tam süpürmesi en sık bu aralıkta, erişim anında yapılır (zamanlayıcı yok). */
export const SUPURME_ARALIGI_MS = 1_000

/** `azami` üst sınırı: anahtar başına damga listesinin (dolayısıyla belleğin) tavanı; ölçüm başlıkta. */
const AZAMI_USTSINIR = 200

/** Açık anahtarın (hata kilidi) uzunluk üst sınırı: çağıran kısa, opak bir özet verir; uzun değişken girdi bir kodlama hatasının işaretidir. */
export const ANAHTAR_UZUNLUK_USTSINIR = 128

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
  /** Saat çağrıda değil depo kurulurken verilir (bütün uçlar tek süpürme saatini paylaşır). */
  sinirla(ayar: OranSiniriAyari, basliklar: Headers): OranSiniriSonucu
  /**
   * AÇIK ANAHTARLI HATA KİLİDİ (ALT-471, e-posta başına giriş denemesi; şartname §2c): `sinirla`'dan farkı sayacın İSTEMCİ ADRESİNE DEĞİL çağıranın
   * verdiği opak anahtara bağlı olması ve yalnız BAŞARISIZ denemeleri saymasıdır. Üç adım: `anahtarliBak` sayar ama TÜKETMEZ (kilitli mi?),
   * `anahtarliHataKaydet` bir başarısız denemeyi yazar ve `azami`ncı hatada `pencereMs` boyunca kilitler (kilit SON hatadan itibaren başlar ve
   * kilitliyken yeni hata onu uzatmaz), `anahtarliSifirla` sayacı siler (başarılı giriş). Anahtar çağıranın türettiği OPAK dizedir (e-posta ASLA düz
   * metin verilmez: HMAC özeti, `eposta-kilidi.ts`); en çok `ANAHTAR_UZUNLUK_USTSINIR` karakter. Aynı tavan ve tahliye kuralları geçerlidir: kilitli
   * (sınıra ulaşmış) girdi tahliye edilmez; uçtaki bütün girdiler kilitliyse yeni anahtar KAYDEDİLEMEZ (bir uyarı yazılır; IP sınırı sürer; ortak taşma
   * kovası kullanılmaz, çünkü tek ortak kova bir kullanıcının hatasını herkesin kilidi yapardı).
   */
  anahtarliBak(ayar: OranSiniriAyari, anahtar: string): OranSiniriSonucu
  anahtarliHataKaydet(ayar: OranSiniriAyari, anahtar: string): OranSiniriSonucu
  anahtarliSifirla(ayar: OranSiniriAyari, anahtar: string): void
  /**
   * REZERVASYON (eşzamanlılık): kontrol ile hata kaydı arasında `await` varken paralel istekler `azami`dan fazla deneme geçirebilir. `anahtarliRezerve`
   * SENKRON adımda kontrol eder VE bekleyen deneme ekler: izin ancak `kayıtlı hata + bekleyen < azami` iken verilir. İzin verilen her çağrı sonunda
   * `anahtarliRezervasyonuBirak` ile (ağ/5xx, başarı) bırakılır; "giriş" hatasında önce bırakılır, hemen ardından (aralarında await yok) `anahtarliHataKaydet`
   * çağrılır, yani rezervasyon hataya çevrilmiş olur. Bekleyen sayacı süreç belleğindedir ve kayıt başına 0'a inince silinir.
   */
  anahtarliRezerve(ayar: OranSiniriAyari, anahtar: string): OranSiniriSonucu
  anahtarliRezervasyonuBirak(ayar: OranSiniriAyari, anahtar: string): void
  /** Anahtar sayısı (taşma kovaları hariç; test ve izleme için): `uc` verilirse o ucun, verilmezse bütün uçların toplamı. */
  boyut(uc?: string): number
}

interface Girdi {
  /** Pencere içindeki kabul edilmiş isteklerin damgaları, artan sırada; uzunluğu en çok `azami`. */
  readonly damgalar: readonly number[]
  /** Son damganın pencereden çıkacağı an; süpürme bu değere bakar. */
  readonly bitis: number
}

interface UcDeposu {
  /** En çok `tavan` anahtar; ekleme sırası = son kullanım sırası (her erişimde silinip yeniden eklenir, baştaki en eskidir). */
  readonly girdiler: Map<string, Girdi>
  /** Uçtaki bütün girdiler sınırdayken bilinmeyen anahtarların tek ortak kovası. */
  tasma: Girdi | undefined
}

const varsayilanSaat = (): number => performance.now()

/** Yapılandırma hatası sessiz izne çevrilmez: açık hata olarak yükselir (kapı kapalı kalır). */
function ayariDogrula(ayar: OranSiniriAyari): void {
  if (typeof ayar.uc !== 'string' || ayar.uc === '') {
    throw new RangeError('oranSiniri: uc boş olamaz')
  }
  if (ayar.uc.length > UC_ADI_UZUNLUK_USTSINIR) {
    throw new RangeError(`oranSiniri: uc en çok ${UC_ADI_UZUNLUK_USTSINIR} karakter olabilir (uc sabit bir literal olmalı)`)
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

/**
 * Tavan dolunca atılacak girdiyi seçer. Önce SÜRESİ DOLMUŞ (son damgası pencereden çıkmış, `bitis <= an`) en eski girdi: o
 * pencerede hak tüketmiyor, atılması kimsenin sayacını sıfırlamaz. O yoksa eklenme sırasına göre ilk (en eski) girdi, yeter ki
 * o an SINIRDA olmasın. Sınırda = pencerede `azami` isteği var: depolanan liste en çok `azami` damga taşır, en eski damga hâlâ
 * pencere içindeyse hepsi pencere içindedir. Hepsi sınırdaysa `undefined`: çağıran taşma kovasına geçer. Süresi dolmuşu
 * bulmak için dolu uçta bütün girdiler dolaşılabilir (tek geçiş, en çok `tavan` O(1) kontrol; ölçüm başlıkta).
 */
function tahliyeAdayi(girdiler: ReadonlyMap<string, Girdi>, azami: number, an: number, esik: number): string | undefined {
  let altinda: string | undefined
  for (const [anahtar, girdi] of girdiler) {
    if (girdi.bitis <= an) return anahtar
    if (altinda === undefined) {
      const sinirda = girdi.damgalar.length >= azami && (girdi.damgalar[0] ?? Number.NEGATIVE_INFINITY) > esik
      if (!sinirda) altinda = anahtar
    }
  }
  return altinda
}

/**
 * Yalıtılmış bir depo kurar. `tavan` UÇ BAŞINA anahtar sayısıdır; `saat` depo ömrünce sabittir (bütün uçlar ve süpürme aynı
 * saati kullanır); `ucTavani` canlı uç sayısı üst sınırıdır (varsayılan `UC_TAVANI`). Genel kullanım `oranSiniri`'dır; bu işlev
 * sahte saatle ve küçük sayılarla tavan, süpürme ve taşma davranışını sınamak içindir.
 */
export function oranDeposuKur(
  tavan: number,
  saat: () => number = varsayilanSaat,
  ucTavani: number = UC_TAVANI,
): OranDeposu {
  if (!Number.isInteger(tavan) || tavan < 1) {
    throw new RangeError('oranDeposuKur: tavan pozitif tam sayı olmalı')
  }
  if (!Number.isInteger(ucTavani) || ucTavani < 1) {
    throw new RangeError('oranDeposuKur: ucTavani pozitif tam sayı olmalı')
  }
  /** Uç adı -> uç deposu. Uç adları kodda sabit dizelerdir (sayısı `ucTavani` ile sınırlı); boşalan kayıt süpürmede düşer. */
  const ucler = new Map<string, UcDeposu>()
  let sonSupurme: number | null = null

  function supur(an: number): void {
    for (const [ad, uc] of ucler) {
      for (const [anahtar, girdi] of uc.girdiler) {
        if (girdi.bitis <= an) uc.girdiler.delete(anahtar)
      }
      if (uc.tasma !== undefined && uc.tasma.bitis <= an) uc.tasma = undefined
      if (uc.girdiler.size === 0 && uc.tasma === undefined) ucler.delete(ad)
    }
  }

  /** Ayarı doğrular, saati okur, gerekirse süpürür ve ucun kaydını (yoksa açarak) verir; `sinirla` ile açık anahtarlı işlevler ortak kullanır. */
  function baslat(ayar: OranSiniriAyari): { an: number; uc: UcDeposu } {
    ayariDogrula(ayar)
    const an = saat()

    if (sonSupurme === null) {
      sonSupurme = an
    } else if (an - sonSupurme >= SUPURME_ARALIGI_MS) {
      supur(an)
      sonSupurme = an
    }

    let uc = ucler.get(ayar.uc)
    if (uc === undefined) {
      // Süpürmeden sonra denetlenir (süresi dolan uçların kaydı düşmüş olur). Aşım açık hatadır, sessiz izin değil.
      if (ucler.size >= ucTavani) {
        throw new RangeError(`oranSiniri: uç sayısı tavanı (${ucTavani}) aşıldı (uc kodda sabit bir literal olmalı)`)
      }
      uc = { girdiler: new Map<string, Girdi>(), tasma: undefined }
      ucler.set(ayar.uc, uc)
    }
    return { an, uc }
  }

  function sinirla(ayar: OranSiniriAyari, basliklar: Headers): OranSiniriSonucu {
    const { an, uc } = baslat(ayar)
    const anahtar = istemciAnahtari(basliklar)

    const esik = an - ayar.pencereMs
    // Uç dolu ve anahtar bilinmiyorsa: önce süresi dolmuş, yoksa sınırı aşmamış en eski girdi atılır;
    // hepsi sınırdaysa istek taşma kovasına gider.
    let tasiyor = false
    if (!uc.girdiler.has(anahtar) && uc.girdiler.size >= tavan) {
      const kurban = tahliyeAdayi(uc.girdiler, ayar.azami, an, esik)
      if (kurban === undefined) tasiyor = true
      else uc.girdiler.delete(kurban)
    }

    const onceki = (tasiyor ? uc.tasma : uc.girdiler.get(anahtar))?.damgalar ?? []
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

    const girdi: Girdi = { damgalar, bitis: (damgalar.at(-1) ?? an) + ayar.pencereMs }
    if (tasiyor) {
      // Taşma kovasının açılışı izleme için tek uyarıdır; istemci adresi yazılmaz (kişisel veri).
      if (uc.tasma === undefined) gunluk('uyari', 'oran-siniri-tasma', { uc: ayar.uc, tavan })
      uc.tasma = girdi
    } else {
      // Sona taşınır: sıra = son kullanım; vuran istemcinin girdisi en eski olmaz.
      uc.girdiler.delete(anahtar)
      uc.girdiler.set(anahtar, girdi)
    }
    return sonuc
  }

  function anahtariDogrula(anahtar: string): void {
    if (typeof anahtar !== 'string' || anahtar === '') throw new RangeError('oranSiniri: anahtar boş olamaz')
    if (anahtar.length > ANAHTAR_UZUNLUK_USTSINIR) throw new RangeError(`oranSiniri: anahtar en çok ${ANAHTAR_UZUNLUK_USTSINIR} karakter olabilir`)
  }

  /** Pencere içindeki (süresi dolmamış) damgalar. */
  function gecerliDamgalar(uc: UcDeposu, anahtar: string, esik: number): readonly number[] {
    return (uc.girdiler.get(anahtar)?.damgalar ?? []).filter((t) => t > esik)
  }

  function kilitliSonuc(gecerli: readonly number[], ayar: OranSiniriAyari, an: number): OranSiniriSonucu {
    return { izin: false, kalan: 0, retryAfterSn: Math.max(1, Math.ceil(((gecerli[0] ?? an) + ayar.pencereMs - an) / 1000)) }
  }

  function anahtarliBak(ayar: OranSiniriAyari, anahtar: string): OranSiniriSonucu {
    anahtariDogrula(anahtar)
    const { an, uc } = baslat(ayar)
    const gecerli = gecerliDamgalar(uc, anahtar, an - ayar.pencereMs)
    if (gecerli.length >= ayar.azami) return kilitliSonuc(gecerli, ayar, an)
    return { izin: true, kalan: ayar.azami - gecerli.length, retryAfterSn: 0 }
  }

  function anahtarliHataKaydet(ayar: OranSiniriAyari, anahtar: string): OranSiniriSonucu {
    anahtariDogrula(anahtar)
    const { an, uc } = baslat(ayar)
    const esik = an - ayar.pencereMs
    const gecerli = gecerliDamgalar(uc, anahtar, esik)
    // Zaten kilitli: yeni hata kilidi UZATMAZ (kilit süresi hatalarla sonsuza uzayıp kasıtlı kilitlemeyi büyütmesin).
    if (gecerli.length >= ayar.azami) return kilitliSonuc(gecerli, ayar, an)

    if (!uc.girdiler.has(anahtar) && uc.girdiler.size >= tavan) {
      const kurban = tahliyeAdayi(uc.girdiler, ayar.azami, an, esik)
      if (kurban === undefined) {
        // Uçtaki bütün girdiler kilitli: yeni anahtar kaydedilemez. Taşma kovası KULLANILMAZ (tek ortak kova herkesi kilitlerdi); IP sınırı sürer.
        if (uc.tasma === undefined) {
          gunluk('uyari', 'oran-siniri-anahtarli-dolu', { uc: ayar.uc, tavan })
          uc.tasma = { damgalar: [an], bitis: an + ayar.pencereMs }
        }
        return { izin: true, kalan: ayar.azami, retryAfterSn: 0 }
      }
      uc.girdiler.delete(kurban)
    }

    const yeni = [...gecerli, an]
    const kilitlendi = yeni.length >= ayar.azami
    // Kilit, SON hatadan itibaren `pencereMs` sürer (prototip giris.js: 5. hatada `t = şimdi + SURE`): damgaların hepsi o ana çekilir.
    const damgalar: readonly number[] = kilitlendi ? Array.from({ length: ayar.azami }, () => an) : yeni
    uc.girdiler.delete(anahtar)
    uc.girdiler.set(anahtar, { damgalar, bitis: an + ayar.pencereMs })
    return kilitlendi ? kilitliSonuc(damgalar, ayar, an) : { izin: true, kalan: ayar.azami - damgalar.length, retryAfterSn: 0 }
  }

  function anahtarliSifirla(ayar: OranSiniriAyari, anahtar: string): void {
    anahtariDogrula(anahtar)
    const { uc } = baslat(ayar)
    uc.girdiler.delete(anahtar)
  }

  /** Bekleyen (rezerve edilmiş, sonucu henüz yazılmamış) deneme sayısı; anahtar = uç + ayırıcı + anahtar. */
  const bekleyenler = new Map<string, number>()
  const bekleyenAnahtari = (ayar: OranSiniriAyari, anahtar: string): string => `${ayar.uc}\u0000${anahtar}`

  function anahtarliRezerve(ayar: OranSiniriAyari, anahtar: string): OranSiniriSonucu {
    anahtariDogrula(anahtar)
    const { an, uc } = baslat(ayar)
    const gecerli = gecerliDamgalar(uc, anahtar, an - ayar.pencereMs)
    if (gecerli.length >= ayar.azami) return kilitliSonuc(gecerli, ayar, an)
    const anahtarB = bekleyenAnahtari(ayar, anahtar)
    const bekleyen = bekleyenler.get(anahtarB) ?? 0
    // Hakların hepsi yoldaki denemelere ayrıldı: bu istek GoTrue'ya GİTMEZ (sonuçlar yazılınca kilit ya da hak netleşir).
    if (gecerli.length + bekleyen >= ayar.azami) return { izin: false, kalan: 0, retryAfterSn: 1 }
    bekleyenler.set(anahtarB, bekleyen + 1)
    return { izin: true, kalan: ayar.azami - gecerli.length - bekleyen - 1, retryAfterSn: 0 }
  }

  function anahtarliRezervasyonuBirak(ayar: OranSiniriAyari, anahtar: string): void {
    anahtariDogrula(anahtar)
    const anahtarB = bekleyenAnahtari(ayar, anahtar)
    const bekleyen = bekleyenler.get(anahtarB) ?? 0
    if (bekleyen <= 1) bekleyenler.delete(anahtarB)
    else bekleyenler.set(anahtarB, bekleyen - 1)
  }

  function boyut(uc?: string): number {
    if (uc !== undefined) return ucler.get(uc)?.girdiler.size ?? 0
    let toplam = 0
    for (const depo of ucler.values()) toplam += depo.girdiler.size
    return toplam
  }

  return { sinirla, anahtarliBak, anahtarliHataKaydet, anahtarliSifirla, anahtarliRezerve, anahtarliRezervasyonuBirak, boyut }
}

const genelDepo = oranDeposuKur(ANAHTAR_TAVANI)

/**
 * Anonim bir ucun isteğini sayar ve karar verir. `basliklar` isteğin başlıklarıdır (`request.headers`); IP yalnız
 * `x-real-ip`'ten gelir. Saat parametresi YOKTUR (genel depo monoton `performance.now()` kullanır; sahte saat gerekiyorsa
 * `oranDeposuKur(tavan, saat)` ile yalıtılmış depo kurulur). Geçersiz ayar ya da aşılan uç tavanı `RangeError` fırlatır.
 */
export function oranSiniri(ayar: OranSiniriAyari, basliklar: Headers): OranSiniriSonucu {
  return genelDepo.sinirla(ayar, basliklar)
}

/**
 * Açık anahtarlı hata kilidi (genel depo; ayrıntı `OranDeposu` açıklamasında): `anahtarliBak` kilitli mi bakar (tüketmez), `anahtarliHataKaydet`
 * başarısız denemeyi yazar ve `azami`ncıda `pencereMs` kilitler, `anahtarliSifirla` başarılı girişte sayacı siler. Anahtar opak ve kısa olmalıdır.
 */
export function anahtarliBak(ayar: OranSiniriAyari, anahtar: string): OranSiniriSonucu {
  return genelDepo.anahtarliBak(ayar, anahtar)
}

export function anahtarliHataKaydet(ayar: OranSiniriAyari, anahtar: string): OranSiniriSonucu {
  return genelDepo.anahtarliHataKaydet(ayar, anahtar)
}

export function anahtarliRezerve(ayar: OranSiniriAyari, anahtar: string): OranSiniriSonucu {
  return genelDepo.anahtarliRezerve(ayar, anahtar)
}

export function anahtarliRezervasyonuBirak(ayar: OranSiniriAyari, anahtar: string): void {
  genelDepo.anahtarliRezervasyonuBirak(ayar, anahtar)
}

export function anahtarliSifirla(ayar: OranSiniriAyari, anahtar: string): void {
  genelDepo.anahtarliSifirla(ayar, anahtar)
}

/** Genel depodaki anahtar sayısı (izleme ve tavan testi için): `uc` verilirse o ucun, verilmezse bütün uçların toplamı. */
export function oranSiniriBoyutu(uc?: string): number {
  return genelDepo.boyut(uc)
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
