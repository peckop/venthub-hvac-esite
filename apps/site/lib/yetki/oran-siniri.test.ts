// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ANAHTAR_TAVANI,
  ANAHTAR_UZUNLUK_USTSINIR,
  SUPURME_ARALIGI_MS,
  anahtarliBak,
  anahtarliHataKaydet,
  anahtarliSifirla,
  UC_ADI_UZUNLUK_USTSINIR,
  UC_TAVANI,
  cokFazlaIstek,
  oranDeposuKur,
  oranSiniri,
  oranSiniriBoyutu,
  type OranDeposu,
  type OranSiniriAyari,
  type OranSiniriSonucu,
} from './oran-siniri'

/**
 * INV-YENI-SITE-ORAN-1 (ALT-329): anonim uçların oran sınırı. Beklenen değerler koddan değil, elle çözülmüş örneklerden
 * gelir (ör. azami 3, pencere 10 sn, ilk istek t=0: reddedilen istek 10 sn sonra yeniden izin alır). Gerçek bekleme yoktur:
 * saat depo kurulurken verilir (`oranDeposuKur(tavan, saat)`); genel `oranSiniri` saat parametresi almaz, çünkü bütün uçlar
 * tek süpürme saatini paylaşır ve çağrı başına saat başka ucun sayaçlarını sildirebilirdi. Testler sahte saati yalıtılmış
 * depo üzerinden verir; genel `oranSiniri` yalnız gerçek saatle, kablolama ve ayar doğrulaması için sınanır.
 */

let sayac = 0
/** Uç adları testlerde de sabit dize gibi davranır; her test kendi adını alır. */
function benzersizUc(): string {
  sayac += 1
  return `test-uc-${sayac}`
}

/** Sahte saat: `simdi` ileri sarılır, gerçek bekleme yoktur. */
function sahteSaat(baslangic = 0): { simdi: () => number; git: (ms: number) => void } {
  let t = baslangic
  return {
    simdi: () => t,
    git: (ms: number) => {
      t = ms
    },
  }
}

/** Sahte saatli yalıtılmış depo: tavan, saat ve uç tavanı testten gelir. */
function yalitilmisDepo(
  tavan: number,
  baslangic = 0,
  ucTavani?: number,
): { depo: OranDeposu; saat: ReturnType<typeof sahteSaat> } {
  const saat = sahteSaat(baslangic)
  return { depo: oranDeposuKur(tavan, saat.simdi, ucTavani), saat }
}

const saatDepolari = new WeakMap<() => number, OranDeposu>()
/**
 * Kısa yol: aynı sahte saati (`saat.simdi`) taşıyan çağrılar tek yalıtılmış depoyu paylaşır, her sahte saat kendi deposunu
 * alır. Genel `oranSiniri`'ya DOKUNMAZ (saat parametresi yoktur); testler birbirini etkilemez.
 */
function sinirla(ayar: OranSiniriAyari, basliklar: Headers, simdi: () => number): OranSiniriSonucu {
  let depo = saatDepolari.get(simdi)
  if (depo === undefined) {
    depo = oranDeposuKur(1_000, simdi)
    saatDepolari.set(simdi, depo)
  }
  return depo.sinirla(ayar, basliklar)
}

function basliklar(ip?: string, ek: Record<string, string> = {}): Headers {
  const b = new Headers(ek)
  if (ip !== undefined) b.set('x-real-ip', ip)
  return b
}

const IP_A = '203.0.113.7'
const IP_B = '203.0.113.8'

afterEach(() => {
  vi.restoreAllMocks()
})

/**
 * Taşma uyarısı `gunluk` ile `process.stderr`'e tek satır JSON yazılır (ESLint `no-console` yasak). Test çıktıyı yakalar,
 * ekrana basmaz; dönen işlev o ana dek yazılan satırları verir.
 */
function stderrYakala(): () => string[] {
  const casus = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  return () => casus.mock.calls.map((cagri) => String(cagri[0]))
}

function tasmaUyarilari(satirlar: readonly string[]): string[] {
  return satirlar.filter((s) => s.includes('"olay":"oran-siniri-tasma"'))
}

describe('sınır içi izin', () => {
  it('ilk azami istek izinli, kalan azalır, retryAfterSn 0', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 3 }
    const sonuclar = [0, 1, 2].map(() => sinirla(ayar, basliklar(IP_A), saat.simdi))
    expect(sonuclar).toEqual([
      { izin: true, kalan: 2, retryAfterSn: 0 },
      { izin: true, kalan: 1, retryAfterSn: 0 },
      { izin: true, kalan: 0, retryAfterSn: 0 },
    ])
  })

  it('genel oranSiniri gerçek monoton saatle çalışır ve saat parametresi almaz (azami 2: izin, izin, red)', () => {
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 60_000, azami: 2 }
    const izinler = [0, 1, 2].map(() => oranSiniri(ayar, basliklar(IP_A)).izin)
    expect(izinler).toEqual([true, true, false])
    // çağrı başına saat, bütün uçların paylaştığı süpürme saatini bölüştürürdü: imza iki parametrede kalır
    expect(oranSiniri.length).toBe(2)
    expect(oranDeposuKur(3).sinirla.length).toBe(2)
  })
})

describe('sınır aşımı', () => {
  it('azami+1. istek reddedilir: izin false, kalan 0, retryAfterSn en eski istek pencereden çıkana dek', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 3 }
    for (let i = 0; i < 3; i += 1) sinirla(ayar, basliklar(IP_A), saat.simdi)
    // en eski istek t=0, pencere 10 sn: t=0'da reddedilen 10 sn sonra izin alır
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: false, kalan: 0, retryAfterSn: 10 })
    saat.git(4_000)
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: false, kalan: 0, retryAfterSn: 6 })
  })

  it('reddedilen istek sayaca eklenmez: sürekli vuran istemci pencere kayınca yine tam hak alır', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 2 }
    sinirla(ayar, basliklar(IP_A), saat.simdi)
    sinirla(ayar, basliklar(IP_A), saat.simdi)
    for (let t = 100; t < 10_000; t += 100) {
      saat.git(t)
      expect(sinirla(ayar, basliklar(IP_A), saat.simdi).izin).toBe(false)
    }
    saat.git(10_000)
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: true, kalan: 1, retryAfterSn: 0 })
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: true, kalan: 0, retryAfterSn: 0 })
  })
})

describe('kayan pencere', () => {
  it('pencere sınırında yeniden izin: t+pencere-1 red, t+pencere izin', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi).izin).toBe(true)
    saat.git(9_999)
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi).izin).toBe(false)
    saat.git(10_000)
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi).izin).toBe(true)
  })

  it('pencere kayar, sabit dilim değildir: istekler t=0, 4, 8 sn (azami 3, pencere 10 sn)', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 3 }
    const hesap = (t: number): OranSiniriSonucu => {
      saat.git(t)
      return sinirla(ayar, basliklar(IP_A), saat.simdi)
    }
    expect([hesap(0).izin, hesap(4_000).izin, hesap(8_000).izin]).toEqual([true, true, true])
    expect(hesap(9_999)).toEqual({ izin: false, kalan: 0, retryAfterSn: 1 })
    // t=10 sn: yalnız t=0 isteği çıktı, tek hak açıldı
    expect(hesap(10_000)).toEqual({ izin: true, kalan: 0, retryAfterSn: 0 })
    // t=0 ve t=4 sn istekleri sayılırken: t=4 sn isteği 14 sn'de çıkar
    expect(hesap(10_001)).toEqual({ izin: false, kalan: 0, retryAfterSn: 4 })
    expect(hesap(14_000)).toEqual({ izin: true, kalan: 0, retryAfterSn: 0 })
  })
})

describe('bağımsız kovalar', () => {
  it('farklı IP\'ler birbirini etkilemez', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 2 }
    sinirla(ayar, basliklar(IP_A), saat.simdi)
    sinirla(ayar, basliklar(IP_A), saat.simdi)
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi).izin).toBe(false)
    expect(sinirla(ayar, basliklar(IP_B), saat.simdi)).toEqual({ izin: true, kalan: 1, retryAfterSn: 0 })
  })

  it('farklı uçlar birbirini etkilemez (aynı IP)', () => {
    const saat = sahteSaat()
    const ucBir = benzersizUc()
    const ucIki = benzersizUc()
    const ayar = (uc: string): OranSiniriAyari => ({ uc, pencereMs: 10_000, azami: 1 })
    expect(sinirla(ayar(ucBir), basliklar(IP_A), saat.simdi).izin).toBe(true)
    expect(sinirla(ayar(ucBir), basliklar(IP_A), saat.simdi).izin).toBe(false)
    expect(sinirla(ayar(ucIki), basliklar(IP_A), saat.simdi)).toEqual({ izin: true, kalan: 0, retryAfterSn: 0 })
  })

  it('IPv6 adresi kendi kovasını alır; büyük ve küçük harf aynı kovadır', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    expect(sinirla(ayar, basliklar('2001:db8::1'), saat.simdi).izin).toBe(true)
    expect(sinirla(ayar, basliklar('2001:db8::1'), saat.simdi).izin).toBe(false)
    expect(sinirla(ayar, basliklar('2001:DB8::1'), saat.simdi).izin).toBe(false)
    // başka bir /64 bloğu (4. grup farklı): ayrı kova
    expect(sinirla(ayar, basliklar('2001:db8:0:1::1'), saat.simdi).izin).toBe(true)
  })
})

describe('IPv6: adres /64 önekine indirgenir (blok içinde adres değiştirerek sınır aşılamaz)', () => {
  const azamiBir = (): OranSiniriAyari => ({ uc: benzersizUc(), pencereMs: 10_000, azami: 1 })

  it('aynı /64 içindeki farklı adresler aynı kovaya düşer', () => {
    const saat = sahteSaat()
    const ayar = azamiBir()
    expect(sinirla(ayar, basliklar('2001:db8:1:2::1'), saat.simdi).izin).toBe(true)
    for (const ip of [
      '2001:db8:1:2::2',
      '2001:db8:1:2:ffff:ffff:ffff:ffff',
      '2001:0db8:0001:0002:0:0:0:9', // sıfır dolgulu açık yazım
      '2001:DB8:1:2:abcd:ef01:2345:6789',
    ]) {
      expect(sinirla(ayar, basliklar(ip), saat.simdi).izin, `aynı /64: ${ip}`).toBe(false)
    }
  })

  it('farklı /64 blokları ayrı kovalara düşer', () => {
    const saat = sahteSaat()
    const ayar = azamiBir()
    expect(sinirla(ayar, basliklar('2001:db8:1:2::1'), saat.simdi).izin).toBe(true)
    for (const ip of ['2001:db8:1:3::1', '2001:db8:2:2::1', '2001:db9:1:2::1', '2002:db8:1:2::1']) {
      expect(sinirla(ayar, basliklar(ip), saat.simdi).izin, `başka /64: ${ip}`).toBe(true)
    }
  })

  it('kısaltılmış biçimler doğru açılır (::, sıfır grupları)', () => {
    const saat = sahteSaat()
    const ayar = azamiBir()
    expect(sinirla(ayar, basliklar('2001:db8::1'), saat.simdi).izin).toBe(true)
    // hepsi 2001:db8:0:0 öneki: aynı /64
    for (const ip of ['2001:db8:0:0::2', '2001:db8:0:0:0:0:0:3', '2001:db8::ffff:ffff:ffff:ffff']) {
      expect(sinirla(ayar, basliklar(ip), saat.simdi).izin, `aynı /64: ${ip}`).toBe(false)
    }
    // :: kısaltması 4. grubu doldurur: 2001:db8:0:1 farklı /64
    expect(sinirla(ayar, basliklar('2001:db8:0:1::1'), saat.simdi).izin).toBe(true)
    // başta :: olan adresler (0:0:0:0 öneki)
    expect(sinirla(ayar, basliklar('::1'), saat.simdi).izin).toBe(true)
    expect(sinirla(ayar, basliklar('::2'), saat.simdi).izin).toBe(false)
    // sonda :: olan adres, ilk 4 grup 2001:db8:5:6
    expect(sinirla(ayar, basliklar('2001:db8:5:6::'), saat.simdi).izin).toBe(true)
    expect(sinirla(ayar, basliklar('2001:db8:5:6:0:0:0:1'), saat.simdi).izin).toBe(false)
  })

  it('IPv4-mapped adres IPv4 gibi ele alınır: ::ffff:1.2.3.4 ile 1.2.3.4 aynı kova', () => {
    const saat = sahteSaat()
    const ayar = azamiBir()
    expect(sinirla(ayar, basliklar('1.2.3.4'), saat.simdi).izin).toBe(true)
    for (const ip of ['::ffff:1.2.3.4', '::FFFF:1.2.3.4', '::ffff:102:304', '0:0:0:0:0:ffff:1.2.3.4']) {
      expect(sinirla(ayar, basliklar(ip), saat.simdi).izin, `IPv4-mapped: ${ip}`).toBe(false)
    }
    // başka bir IPv4'ün mapped biçimi ayrı kovadır
    expect(sinirla(ayar, basliklar('::ffff:1.2.3.5'), saat.simdi).izin).toBe(true)
  })

  it('IPv4-mapped adresler tek bir /64 kovasında TOPLANMAZ (her IPv4 kendi kovası)', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    // hepsi ::ffff:0:0/96 içinde; /64'e indirgenseydi ilk dördü tek kova olurdu
    for (const ip of ['::ffff:10.0.0.1', '::ffff:10.0.0.2', '::ffff:10.0.0.3']) {
      expect(sinirla(ayar, basliklar(ip), saat.simdi).izin, `ayrı IPv4: ${ip}`).toBe(true)
    }
  })

  it('gömülü IPv4 taşıyan diğer adresler (64:ff9b::a.b.c.d) çökmez, /64 olarak sayılır', () => {
    const saat = sahteSaat()
    const ayar = azamiBir()
    expect(sinirla(ayar, basliklar('64:ff9b::1.2.3.4'), saat.simdi).izin).toBe(true)
    expect(sinirla(ayar, basliklar('64:ff9b::5.6.7.8'), saat.simdi).izin).toBe(false)
  })

  it('/64 kovası ortak kovadan ayrıdır; geçersiz IPv6 yine ortak kovaya düşer', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    expect(sinirla(ayar, basliklar('2001:db8:1:2::1'), saat.simdi).izin).toBe(true)
    expect(sinirla(ayar, basliklar(), saat.simdi).izin).toBe(true) // ortak kova hâlâ boş
    expect(sinirla(ayar, basliklar('2001:db8:1:2:::1'), saat.simdi).izin).toBe(false) // ":::" geçersiz: ortak kova doldu
  })
})

describe('x-forwarded-for güvenilmez (istemci sahteleyebilir)', () => {
  it('x-real-ip sabitken XFF değişse de aynı kovaya düşer', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 3 }
    const sonuclar = ['198.51.100.1', '198.51.100.2', '198.51.100.3', '198.51.100.4', '10.0.0.1, 198.51.100.5'].map(
      (xff) => sinirla(ayar, basliklar(IP_A, { 'x-forwarded-for': xff }), saat.simdi).izin,
    )
    expect(sonuclar).toEqual([true, true, true, false, false])
  })

  it('XFF anahtarın parçası değildir: aynı XFF ile farklı x-real-ip ayrı kova alır', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    const xff = { 'x-forwarded-for': '198.51.100.1' }
    expect(sinirla(ayar, basliklar(IP_A, xff), saat.simdi).izin).toBe(true)
    expect(sinirla(ayar, basliklar(IP_A, xff), saat.simdi).izin).toBe(false)
    expect(sinirla(ayar, basliklar(IP_B, xff), saat.simdi).izin).toBe(true)
  })

  it('x-real-ip yokken XFF yedek kaynak OLMAZ: farklı XFF değerleri ortak kovada toplanır', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 2 }
    const sonuclar = ['198.51.100.1', '198.51.100.2', '198.51.100.3'].map(
      (xff) => sinirla(ayar, basliklar(undefined, { 'x-forwarded-for': xff }), saat.simdi).izin,
    )
    expect(sonuclar).toEqual([true, true, false])
  })
})

describe('IP yok ya da geçersiz: ortak kova', () => {
  it('başlık yokken herkes aynı kovayı paylaşır, geçerli IP\'li istemci etkilenmez', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 3 }
    const sonuclar = [0, 1, 2, 3, 4].map(() => sinirla(ayar, basliklar(), saat.simdi))
    expect(sonuclar.map((s) => s.izin)).toEqual([true, true, true, false, false])
    expect(sonuclar[3]).toEqual({ izin: false, kalan: 0, retryAfterSn: 10 })
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: true, kalan: 2, retryAfterSn: 0 })
  })

  it('geçersiz değerlerin hepsi başlıksız istekle AYNI ortak kovaya düşer', () => {
    const gecersizler = [
      'bilinmiyor', // anahtardaki ortak kova adı IP olarak kabul edilmez
      'abc',
      '999.1.1.1',
      '1.2.3',
      '1.2.3.4, 5.6.7.8', // liste (birden çok değer)
      '1.2.3.4:8080', // kapı numarası
      '::g',
      'fe80::1%eth0', // bölge kimliği
      '',
      ' ',
      '1'.repeat(200), // uzunluk sınırı
      `${'a'.repeat(30)}:${'b'.repeat(30)}`,
    ]
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: gecersizler.length }
    for (const deger of gecersizler) {
      expect(sinirla(ayar, basliklar(deger), saat.simdi).izin, `geçersiz değer: "${deger}"`).toBe(true)
    }
    // hepsi aynı kovadaydı: ortak kova doldu, başlıksız istek de reddedilir
    expect(sinirla(ayar, basliklar(), saat.simdi)).toEqual({ izin: false, kalan: 0, retryAfterSn: 10 })
    // geçerli IP kendi kovasında
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi).izin).toBe(true)
  })
})

describe('Retry-After en az 1', () => {
  it('azami 1, pencere 1,5 sn: reddedilen her anda retryAfterSn en az 1 ve elle hesapla uyumlu', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 1_500, azami: 1 }
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi).izin).toBe(true)
    // kalan süre (ms) -> beklenen saniye: 1500 -> 2, 1000 -> 1, 501 -> 1, 1 -> 1
    const beklenen: ReadonlyArray<readonly [number, number]> = [
      [0, 2],
      [500, 1],
      [999, 1],
      [1_499, 1],
    ]
    for (const [t, sn] of beklenen) {
      saat.git(t)
      const s = sinirla(ayar, basliklar(IP_A), saat.simdi)
      expect(s.izin).toBe(false)
      expect(s.retryAfterSn).toBe(sn)
    }
  })

  it('pencere 1 sn altında da en az 1 döner (400 ms pencere, azami 1)', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 400, azami: 1 }
    sinirla(ayar, basliklar(IP_A), saat.simdi)
    saat.git(100)
    expect(sinirla(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: false, kalan: 0, retryAfterSn: 1 })
  })
})

describe('bellek: tavan, süpürme', () => {
  it('tavan aşılınca depo büyümez (tavan 3, 10 farklı IP)', () => {
    stderrYakala() // azami 1: her girdi sınırdadır, taşma uyarısı yazılır
    const { depo } = yalitilmisDepo(3)
    const ayar: OranSiniriAyari = { uc: 'tavan-testi', pencereMs: 60_000, azami: 1 }
    for (let i = 1; i <= 10; i += 1) depo.sinirla(ayar, basliklar(`198.51.100.${i}`))
    expect(depo.boyut()).toBe(3)
  })

  it('süresi geçmiş anahtarlar erişilmeden de süpürülür (setInterval yok, erişimde, saniyede en çok bir tarama)', () => {
    const { depo, saat } = yalitilmisDepo(100)
    const pencereMs = SUPURME_ARALIGI_MS * 1.5
    const ayar: OranSiniriAyari = { uc: 'supurme-testi', pencereMs, azami: 1 }
    const git = (ip: string): void => {
      depo.sinirla(ayar, basliklar(ip))
    }
    for (const ip of ['198.51.100.1', '198.51.100.2', '198.51.100.3']) git(ip) // t=0, bitiş 1,5 aralık
    expect(depo.boyut()).toBe(3)
    saat.git(SUPURME_ARALIGI_MS) // ilk tarama burada koşar; hiçbiri bitmedi
    git('198.51.100.4')
    expect(depo.boyut()).toBe(4)
    // ilk üçü bitti ama son taramadan bu yana aralık dolmadı: tarama koşmaz
    saat.git(2 * SUPURME_ARALIGI_MS - 1)
    git('198.51.100.5')
    expect(depo.boyut()).toBe(5)
    // aralık doldu: tek bir erişim süresi geçmiş üç anahtarı temizler; 4. ve 5. hâlâ pencere içinde
    saat.git(2 * SUPURME_ARALIGI_MS)
    git('198.51.100.6')
    expect(depo.boyut()).toBe(3)
  })
})

describe('uç sayısı ve uç adı uzunluğu sınırlıdır (uc kodda sabit literal olmalı; istemci değeri uç adına girmez)', () => {
  const ucAyari = (uc: string): OranSiniriAyari => ({ uc, pencereMs: 10_000, azami: 2 })

  it('uç sayısı tavanı: sınırın kendisi kabul, sınır+1 RangeError (sessiz izin yok), var olan uç etkilenmez', () => {
    const { depo } = yalitilmisDepo(10, 0, 3)
    for (const uc of ['uc-a', 'uc-b', 'uc-c']) expect(depo.sinirla(ucAyari(uc), basliklar(IP_A)).izin).toBe(true)
    expect(() => depo.sinirla(ucAyari('uc-d'), basliklar(IP_A))).toThrow(RangeError)
    expect(depo.boyut('uc-d')).toBe(0) // reddedilen uç kayıt açmadı
    expect(depo.sinirla(ucAyari('uc-a'), basliklar(IP_B)).izin).toBe(true) // var olan uç çalışır
  })

  it('uç tavanı süpürmeden SONRA denetlenir: süresi dolan uçların kaydı düşünce yer açılır', () => {
    const { depo, saat } = yalitilmisDepo(10, 0, 2)
    depo.sinirla(ucAyari('uc-a'), basliklar(IP_A))
    depo.sinirla(ucAyari('uc-b'), basliklar(IP_A))
    expect(() => depo.sinirla(ucAyari('uc-c'), basliklar(IP_A))).toThrow(RangeError)
    saat.git(10_000) // iki uçun tek girdisi de bitti; erişimde süpürülür ve boşalan uç kayıtları düşer
    expect(depo.sinirla(ucAyari('uc-c'), basliklar(IP_A)).izin).toBe(true)
  })

  it('üretim uç tavanı UC_TAVANI = 64: 64 uç kabul, 65. RangeError', () => {
    expect(UC_TAVANI).toBe(64)
    const { depo } = yalitilmisDepo(10)
    for (let i = 1; i <= UC_TAVANI; i += 1) expect(depo.sinirla(ucAyari(`uc-${i}`), basliklar(IP_A)).izin).toBe(true)
    expect(() => depo.sinirla(ucAyari(`uc-${UC_TAVANI + 1}`), basliklar(IP_A))).toThrow(RangeError)
  })

  it('uç adı uzunluğu: 64 karakter kabul, 65 karakter RangeError', () => {
    expect(UC_ADI_UZUNLUK_USTSINIR).toBe(64)
    const { depo } = yalitilmisDepo(10)
    expect(depo.sinirla(ucAyari('u'.repeat(UC_ADI_UZUNLUK_USTSINIR)), basliklar(IP_A)).izin).toBe(true)
    expect(() => depo.sinirla(ucAyari('u'.repeat(UC_ADI_UZUNLUK_USTSINIR + 1)), basliklar(IP_A))).toThrow(RangeError)
    // genel oranSiniri aynı kuralı uygular (ayar doğrulaması ortak)
    expect(() => oranSiniri(ucAyari('u'.repeat(UC_ADI_UZUNLUK_USTSINIR + 1)), basliklar(IP_A))).toThrow(RangeError)
  })

  it('uç tavanı ve uç adı sınırı pozitif tam sayı olmalı', () => {
    expect(() => oranDeposuKur(3, () => 0, 0)).toThrow(RangeError)
    expect(() => oranDeposuKur(3, () => 0, 1.5)).toThrow(RangeError)
  })
})

describe('tavan uç başınadır; dolunca sınırı AŞMAMIŞ girdi atılır (önce süresi dolmuş), sınırdakiler korunur', () => {
  const ayarOlustur = (uc: string, azami = 2): OranSiniriAyari => ({ uc, pencereMs: 10_000, azami })
  const KURBAN = '203.0.113.50'

  it('tavanı dolduran saldırganın ardından gelen yeni meşru IP kendi kovasından izin alır (taşmaya itilmez)', () => {
    const kayit = stderrYakala()
    const { depo } = yalitilmisDepo(3)
    const ayar = ayarOlustur('mesru-gelen')
    const git = (ip: string): OranSiniriSonucu => depo.sinirla(ayar, basliklar(ip))
    git(KURBAN)
    git(KURBAN) // iki istek: azami 2, sınırda
    for (let i = 1; i <= 50; i += 1) git(`198.51.100.${i}`) // saldırgan tavanı sınırın ALTINDA kalan girdilerle doldurur ve taşırır
    expect(depo.boyut()).toBe(3)
    expect(git('192.0.2.77')).toEqual({ izin: true, kalan: 1, retryAfterSn: 0 })
    expect(git('192.0.2.77')).toEqual({ izin: true, kalan: 0, retryAfterSn: 0 }) // kendi kovasında ikinci hak
    expect(git('192.0.2.77').izin).toBe(false) // kendi sınırına takıldı, ortak havuza değil
    expect(tasmaUyarilari(kayit())).toEqual([]) // taşma yolu hiç kullanılmadı
  })

  it('sınırı aşmış IP\'nin sayacı, tavanı dolduran akışla sıfırlanamaz', () => {
    stderrYakala()
    const { depo, saat } = yalitilmisDepo(3)
    const ayar = ayarOlustur('sayac-korunur')
    const git = (ip: string): OranSiniriSonucu => depo.sinirla(ayar, basliklar(ip))
    git(KURBAN)
    git(KURBAN)
    expect(git(KURBAN)).toEqual({ izin: false, kalan: 0, retryAfterSn: 10 }) // sınırı aştı, sayaç aktif
    for (let i = 1; i <= 50; i += 1) git(`198.51.100.${i}`) // sınırın altındaki girdiler atılır, KURBAN değil
    expect(git(KURBAN).izin).toBe(false) // sayaç sıfırlanmadı
    saat.git(9_999)
    expect(git(KURBAN).izin).toBe(false) // pencere dolana dek sıfırlanmaz
    saat.git(10_000)
    expect(git(KURBAN).izin).toBe(true) // yalnız pencere kayınca yeniden hak
  })

  it('bütün girdiler sınıra getirilse de sayaç sıfırlanamaz; meşru yeni IP taşma kovasının payını alır', () => {
    const kayit = stderrYakala()
    const { depo } = yalitilmisDepo(3)
    const ayar = ayarOlustur('hepsi-sinirda')
    const git = (ip: string): OranSiniriSonucu => depo.sinirla(ayar, basliklar(ip))
    for (const ip of [KURBAN, '198.51.100.1', '198.51.100.2']) {
      git(ip)
      git(ip) // üç girdi de sınırda
    }
    for (let i = 3; i <= 40; i += 1) git(`198.51.100.${i}`) // yeni anahtarlar yer bulamaz: taşma kovası
    expect(git(KURBAN).izin).toBe(false) // atılmadı, sayaç sıfırlanmadı
    expect(depo.boyut()).toBe(3)
    expect(tasmaUyarilari(kayit())).toHaveLength(1)
  })

  it('taşma kovasına YALNIZ bütün girdiler sınırdayken düşülür; kova sıkıdır (azami kadar hak, hepsi için ortak) ve tek uyarı yazılır', () => {
    const kayit = stderrYakala()
    const { depo } = yalitilmisDepo(2)
    const ayar = ayarOlustur('tasma-sikilik')
    const git = (ip: string): OranSiniriSonucu => depo.sinirla(ayar, basliklar(ip))
    for (const ip of ['198.51.100.1', '198.51.100.2']) {
      git(ip)
      git(ip) // ikisi de sınırda
    }
    expect(tasmaUyarilari(kayit())).toEqual([]) // taşma yolu henüz kullanılmadı
    const tasanlar = ['203.0.113.1', '203.0.113.2', '203.0.113.3', '203.0.113.4'].map(git)
    expect(tasanlar.map((s) => s.izin)).toEqual([true, true, false, false]) // azami 2 hak, bütün bilinmeyenler için ortak
    expect(tasanlar[2]).toEqual({ izin: false, kalan: 0, retryAfterSn: 10 })
    expect(depo.boyut()).toBe(2)
    // dört taşma isteği, tek uyarı; uç adı yazılır, istemci adresi YAZILMAZ (kişisel veri)
    const uyarilar = tasmaUyarilari(kayit())
    expect(uyarilar).toHaveLength(1)
    expect(uyarilar[0]).toContain('"seviye":"uyari"')
    expect(uyarilar[0]).toContain('"uc":"tasma-sikilik"')
    expect(uyarilar[0]).not.toContain('203.0.113')
  })

  it('sınırın ALTINDA girdi varsa yeni IP taşmaya gitmez: o girdi atılır, yeni IP kendi kovasını alır', () => {
    const kayit = stderrYakala()
    const { depo } = yalitilmisDepo(2)
    const ayar = ayarOlustur('alttaki-atilir')
    const git = (ip: string): OranSiniriSonucu => depo.sinirla(ayar, basliklar(ip))
    git('198.51.100.1')
    git('198.51.100.1') // sınırda, korunur
    git('198.51.100.2') // sınırın altında (1/2)
    expect(git('203.0.113.1')).toEqual({ izin: true, kalan: 1, retryAfterSn: 0 }) // .2 atıldı, kendi kovası
    expect(git('203.0.113.2')).toEqual({ izin: true, kalan: 1, retryAfterSn: 0 }) // .1 (altında) atıldı, ortak kova DEĞİL
    expect(git('198.51.100.1').izin).toBe(false) // sınırdaki korunmuş kaldı
    expect(depo.boyut()).toBe(2)
    expect(tasmaUyarilari(kayit())).toEqual([])
  })

  it('atılacak girdi EN AZ KULLANILANDIR: erişilen girdi tavan baskısında korunur (sıra = son kullanım)', () => {
    stderrYakala()
    const { depo } = yalitilmisDepo(3)
    const ayar = ayarOlustur('son-kullanim', 3)
    const git = (ip: string): OranSiniriSonucu => depo.sinirla(ayar, basliklar(ip))
    git('198.51.100.1')
    git('198.51.100.2')
    git('198.51.100.3') // üçü de 1/3, sınırın altında; ilk görülme sırası 1, 2, 3
    git('198.51.100.1') // 2/3: sona taşınır, sıra 2, 3, 1
    git('198.51.100.4') // tavan doldu: sınırın altındaki en eski = .2 atılır
    expect(git('198.51.100.1')).toEqual({ izin: true, kalan: 0, retryAfterSn: 0 }) // .1 korundu: 3. isteği (ilk görülmeye göre atılsaydı taze başlardı)
    expect(git('198.51.100.2')).toEqual({ izin: true, kalan: 2, retryAfterSn: 0 }) // .2 atılmıştı: taze hak
  })

  it('tahliyede ÖNCE süresi dolmuş girdi aranır: sıradaki canlı, sınırın altındaki girdi atılmaz', () => {
    stderrYakala()
    const { depo, saat } = yalitilmisDepo(2)
    const ayar = ayarOlustur('dolan-once', 2)
    const git = (ip: string): OranSiniriSonucu => depo.sinirla(ayar, basliklar(ip))
    const DOLAN = '198.51.100.1'
    const CANLI = '198.51.100.2'
    git(DOLAN)
    git(DOLAN) // t=0: iki istek, sınırda; bitiş t=10.000 (sıra: DOLAN)
    saat.git(1)
    git(CANLI) // 1/2, sınırın altında, canlı; bitiş t=10.001 (sıra: DOLAN, CANLI)
    saat.git(9_500)
    expect(git(DOLAN).izin).toBe(false) // sınırda, reddedilir ve sona taşınır (sıra: CANLI, DOLAN); bu çağrıda tarama koşar
    saat.git(10_000) // DOLAN'ın bitişi geldi; CANLI hâlâ canlı; son taramadan 500 ms: tarama koşmaz
    // yeni anahtar: ilk sırada sınırın altında CANLI var, ama süresi dolmuş DOLAN da var; DOLAN atılmalı
    expect(git('203.0.113.1')).toEqual({ izin: true, kalan: 1, retryAfterSn: 0 })
    // CANLI atılsaydı sayacı sıfırlanır, bu istek 1/2 olurdu (kalan 1); korunduysa 2/2 (kalan 0)
    expect(git(CANLI)).toEqual({ izin: true, kalan: 0, retryAfterSn: 0 })
  })

  it('tahliyenin bedeli sınırlıdır: sınırın altından atılan anahtar bir pencerede en çok 2·azami−1 istek alır', () => {
    stderrYakala()
    const { depo } = yalitilmisDepo(2)
    const ayar = ayarOlustur('tahliye-bedeli', 3)
    const git = (ip: string): boolean => depo.sinirla(ayar, basliklar(ip)).izin
    const X = '198.51.100.1'
    const Y = '198.51.100.2'
    const Z = '198.51.100.3'
    let alinan = 0
    for (let i = 0; i < 2; i += 1) if (git(X)) alinan += 1 // 2/3: sınırın altında
    for (let i = 0; i < 3; i += 1) git(Y) // 3/3: sınırda, korunur
    git(Z) // tavan doldu: X (sınırın altındaki en eski) atılır
    for (let i = 0; i < 10; i += 1) if (git(X)) alinan += 1 // X döner: taze sayaç, Z atılır; yine en çok azami (3) hak
    expect(alinan).toBe(2 * 3 - 1) // 2 + 3 = 5; 2·azami = 6 değil
  })

  it('tavan uç başınadır: bir uç dolup taşsa da diğer uç etkilenmez', () => {
    stderrYakala()
    const { depo } = yalitilmisDepo(2)
    const ucA = ayarOlustur('uc-a')
    const ucB = ayarOlustur('uc-b')
    const gitA = (ip: string): OranSiniriSonucu => depo.sinirla(ucA, basliklar(ip))
    const gitB = (ip: string): OranSiniriSonucu => depo.sinirla(ucB, basliklar(ip))
    gitB(KURBAN)
    gitB(KURBAN) // B'nin kurbanı sınırda
    for (const ip of ['198.51.100.1', '198.51.100.2']) {
      gitA(ip)
      gitA(ip) // A'nın iki girdisi de sınırda: A dolu ve atılamaz
    }
    for (let i = 3; i <= 100; i += 1) gitA(`198.51.100.${i}`) // A taşar (taşma kovası da tükenir)
    expect(depo.boyut('uc-a')).toBe(2)
    expect(depo.boyut('uc-b')).toBe(1)
    // B'nin yeni gelen meşru istemcisi kendi ucunun boş yerini alır; A'nın taşması B'ye bulaşmaz
    expect(gitB('192.0.2.77')).toEqual({ izin: true, kalan: 1, retryAfterSn: 0 })
    expect(depo.boyut('uc-b')).toBe(2)
    expect(gitB(KURBAN).izin).toBe(false) // B'nin kurbanı korundu
    expect(depo.boyut()).toBe(4) // toplam: iki uç x tavan 2
  })

  it('süresi dolmuş girdi sınırda sayılmaz: süpürme gecikse de yeni IP kendi kovasını alır, taşmaya gitmez', () => {
    stderrYakala()
    const { depo, saat } = yalitilmisDepo(2)
    const ayar = ayarOlustur('dolan-atilir', 1)
    const git = (ip: string): boolean => depo.sinirla(ayar, basliklar(ip)).izin
    expect(git('198.51.100.1')).toBe(true)
    expect(git('198.51.100.2')).toBe(true) // azami 1: ikisi de sınırda, tavan doldu
    saat.git(9_999) // hâlâ pencere içinde: ikisi de korunur
    expect(git('203.0.113.1')).toBe(true) // hepsi sınırda: taşma kovasının tek hakkı
    expect(git('203.0.113.2')).toBe(false) // taşma kovası tükendi
    saat.git(10_000) // ilk ikisi bitti; son süpürmeden bu yana aralık dolmadı (süpürme koşmaz)
    expect(git('203.0.113.3')).toBe(true) // süresi dolan girdi atılır: taşma kovası (tükenmişti) olsaydı red alırdı
    expect(git('203.0.113.4')).toBe(true)
    expect(depo.boyut()).toBe(2)
    expect(git('203.0.113.5')).toBe(false) // iki girdi yine sınırda: taşma kovası, tükenmiş
  })

  it('taşma uyarısı aralık başına bir kez yazılır: taşma kovası süresi dolup süpürülünce yeniden uyarır', () => {
    const kayit = stderrYakala()
    const { depo, saat } = yalitilmisDepo(1)
    const ayar = ayarOlustur('uyari-yenilenir', 1)
    const git = (ip: string): boolean => depo.sinirla(ayar, basliklar(ip)).izin
    git('198.51.100.1') // tek girdi, sınırda
    git('203.0.113.1') // taşma, 1. uyarı
    git('203.0.113.2')
    expect(tasmaUyarilari(kayit())).toHaveLength(1)
    saat.git(20_000) // her şey süresi doldu; süpürme taşma kovasını da siler
    git('198.51.100.1')
    git('203.0.113.1') // yeniden taşma, 2. uyarı
    expect(tasmaUyarilari(kayit())).toHaveLength(2)
  })
})

describe('yapılandırma hatası açık hata olarak yükselir (kapı kapalı kalır, sessiz izin yok)', () => {
  const gecersizAyarlar: ReadonlyArray<readonly [string, OranSiniriAyari]> = [
    ['uc boş', { uc: '', pencereMs: 1_000, azami: 5 }],
    ['pencere 0', { uc: 'u', pencereMs: 0, azami: 5 }],
    ['pencere negatif', { uc: 'u', pencereMs: -1, azami: 5 }],
    ['pencere NaN', { uc: 'u', pencereMs: Number.NaN, azami: 5 }],
    ['pencere sonsuz', { uc: 'u', pencereMs: Number.POSITIVE_INFINITY, azami: 5 }],
    ['azami 0', { uc: 'u', pencereMs: 1_000, azami: 0 }],
    ['azami kesirli', { uc: 'u', pencereMs: 1_000, azami: 1.5 }],
    ['azami NaN', { uc: 'u', pencereMs: 1_000, azami: Number.NaN }],
    ['azami bellek üst sınırını aşar (201)', { uc: 'u', pencereMs: 1_000, azami: 201 }],
  ]

  it.each(gecersizAyarlar)('%s', (_ad, ayar) => {
    expect(() => oranSiniri(ayar, basliklar(IP_A))).toThrow(RangeError)
  })

  it('azami 200 kabul edilir (üst sınırın kendisi)', () => {
    expect(oranSiniri({ uc: benzersizUc(), pencereMs: 1_000, azami: 200 }, basliklar(IP_A)).izin).toBe(true)
  })

  it('depo tavanı pozitif tam sayı olmalı', () => {
    expect(() => oranDeposuKur(0)).toThrow(RangeError)
    expect(() => oranDeposuKur(2.5)).toThrow(RangeError)
  })
})

describe('cokFazlaIstek', () => {
  it('429, tam saniye Retry-After, önbelleksiz, JSON gövde', async () => {
    const yanit = cokFazlaIstek(7)
    expect(yanit.status).toBe(429)
    expect(yanit.headers.get('Retry-After')).toBe('7')
    expect(yanit.headers.get('Cache-Control')).toBe('no-store')
    expect(yanit.headers.get('Content-Type')).toMatch(/^application\/json/)
    expect(await yanit.json()).toEqual({ hata: 'cok-fazla-istek' })
  })

  it.each([
    [0, '1'],
    [-5, '1'],
    [0.2, '1'],
    [2.1, '3'],
    [Number.NaN, '1'],
    [Number.POSITIVE_INFINITY, '1'],
  ])('Retry-After en az 1 ve tam sayı: %s -> %s', (girdi, beklenen) => {
    expect(cokFazlaIstek(girdi).headers.get('Retry-After')).toBe(beklenen)
  })

  it('oranSiniri sonucuyla uçtan uca: reddedilen isteğin retryAfterSn değeri başlığa yazılır', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    sinirla(ayar, basliklar(IP_A), saat.simdi)
    const sonuc = sinirla(ayar, basliklar(IP_A), saat.simdi)
    expect(sonuc.izin).toBe(false)
    const yanit = cokFazlaIstek(sonuc.retryAfterSn)
    expect(yanit.status).toBe(429)
    expect(yanit.headers.get('Retry-After')).toBe('10')
  })
})

describe('üretim tavanı (ANAHTAR_TAVANI)', () => {
  const ipSirasi = (i: number): string => `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`

  it('genel depo gerçek saatle uç başına 10.000 anahtarda durur; sınırın altındakiler atılır', () => {
    const kayit = stderrYakala()
    expect(ANAHTAR_TAVANI).toBe(10_000)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 60_000, azami: 2 }
    const git = (i: number): boolean => oranSiniri(ayar, basliklar(ipSirasi(i))).izin
    for (let i = 0; i < ANAHTAR_TAVANI; i += 1) expect(git(i)).toBe(true) // her biri 1/2: sınırın altında
    expect(oranSiniriBoyutu(ayar.uc)).toBe(ANAHTAR_TAVANI)
    // tavan dolu ama girdiler sınırın altında: yeni IP en eskisini atar, kendi kovasını alır
    expect(git(ANAHTAR_TAVANI)).toBe(true)
    expect(oranSiniriBoyutu(ayar.uc)).toBe(ANAHTAR_TAVANI)
    expect(tasmaUyarilari(kayit())).toEqual([])
  })

  it('bütün 10.000 girdi sınırdaysa 10.001. IP taşma kovasına gider (azami 1: bir hak), sonraki red alır', () => {
    const kayit = stderrYakala()
    const { depo } = yalitilmisDepo(ANAHTAR_TAVANI, 5_000_000)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 60_000, azami: 1 }
    for (let i = 0; i < ANAHTAR_TAVANI; i += 1) {
      expect(depo.sinirla(ayar, basliklar(ipSirasi(i))).izin).toBe(true)
    }
    expect(depo.boyut(ayar.uc)).toBe(ANAHTAR_TAVANI)
    expect(depo.sinirla(ayar, basliklar(ipSirasi(ANAHTAR_TAVANI))).izin).toBe(true) // taşma kovasının ilk hakkı
    expect(depo.sinirla(ayar, basliklar(ipSirasi(ANAHTAR_TAVANI + 1))).izin).toBe(false)
    expect(depo.boyut(ayar.uc)).toBe(ANAHTAR_TAVANI)
    expect(tasmaUyarilari(kayit())).toHaveLength(1)
  })
})

/**
 * AÇIK ANAHTARLI HATA KİLİDİ (ALT-471; e-posta başına giriş denemesi, şartname §2c). Beklenen değerler elle çözülmüştür: azami 5, pencere 900 sn;
 * t=0..4 sn beş hata → 5. hatada kilit t=4 sn'den itibaren 900 sn sürer (t=904 sn'de açılır). Gerçek bekleme yok: sahte saat.
 */
describe('açık anahtarlı hata kilidi (anahtarliBak, anahtarliHataKaydet, anahtarliSifirla)', () => {
  const KILIT = { uc: 'test-hata-kilidi', pencereMs: 900_000, azami: 5 } as const
  const kur = (tavan = 1_000) => yalitilmisDepo(tavan, 0)

  it('beş hatadan önce izin var ve BAK tüketmez; kalan hak hatalarla azalır', () => {
    const { depo, saat } = kur()
    for (let i = 0; i < 20; i += 1) expect(depo.anahtarliBak(KILIT, 'a')).toEqual({ izin: true, kalan: 5, retryAfterSn: 0 })
    for (let i = 1; i <= 4; i += 1) {
      saat.git(i * 1_000)
      expect(depo.anahtarliHataKaydet(KILIT, 'a')).toEqual({ izin: true, kalan: 5 - i, retryAfterSn: 0 })
    }
    expect(depo.anahtarliBak(KILIT, 'a')).toEqual({ izin: true, kalan: 1, retryAfterSn: 0 })
  })

  it('5. hata kilitler: kilit SON hatadan itibaren 900 sn; Retry-After doğru; süre dolunca açılır', () => {
    const { depo, saat } = kur()
    for (let i = 0; i < 4; i += 1) {
      saat.git(i * 1_000)
      depo.anahtarliHataKaydet(KILIT, 'a')
    }
    saat.git(4_000)
    expect(depo.anahtarliHataKaydet(KILIT, 'a')).toEqual({ izin: false, kalan: 0, retryAfterSn: 900 })
    saat.git(4_000 + 300_000)
    expect(depo.anahtarliBak(KILIT, 'a')).toEqual({ izin: false, kalan: 0, retryAfterSn: 600 })
    saat.git(4_000 + 899_999)
    expect(depo.anahtarliBak(KILIT, 'a').izin).toBe(false)
    saat.git(4_000 + 900_000)
    expect(depo.anahtarliBak(KILIT, 'a')).toEqual({ izin: true, kalan: 5, retryAfterSn: 0 })
  })

  it('kilitliyken yeni hata kilidi UZATMAZ', () => {
    const { depo, saat } = kur()
    for (let i = 0; i < 5; i += 1) depo.anahtarliHataKaydet(KILIT, 'a')
    saat.git(600_000)
    expect(depo.anahtarliHataKaydet(KILIT, 'a')).toEqual({ izin: false, kalan: 0, retryAfterSn: 300 })
    saat.git(900_000)
    expect(depo.anahtarliBak(KILIT, 'a').izin).toBe(true)
  })

  it('pencere kayar: eski hatalar süresi dolunca düşer (4 hata, 901 sn sonra bir hata kilitlemez)', () => {
    const { depo, saat } = kur()
    for (let i = 0; i < 4; i += 1) depo.anahtarliHataKaydet(KILIT, 'a')
    saat.git(901_000)
    expect(depo.anahtarliHataKaydet(KILIT, 'a')).toEqual({ izin: true, kalan: 4, retryAfterSn: 0 })
  })

  it('anahtarlar birbirinden bağımsız; SIFIRLA yalnız kendi anahtarını siler', () => {
    const { depo } = kur()
    for (let i = 0; i < 5; i += 1) depo.anahtarliHataKaydet(KILIT, 'a')
    depo.anahtarliHataKaydet(KILIT, 'b')
    expect(depo.anahtarliBak(KILIT, 'a').izin).toBe(false)
    expect(depo.anahtarliBak(KILIT, 'b').kalan).toBe(4)
    depo.anahtarliSifirla(KILIT, 'a')
    expect(depo.anahtarliBak(KILIT, 'a')).toEqual({ izin: true, kalan: 5, retryAfterSn: 0 })
    expect(depo.anahtarliBak(KILIT, 'b').kalan).toBe(4)
  })

  it('sıfırlama sayacı baştan başlatır: 4 hata, sıfırla, 4 hata kilitlemez', () => {
    const { depo } = kur()
    for (let i = 0; i < 4; i += 1) depo.anahtarliHataKaydet(KILIT, 'a')
    depo.anahtarliSifirla(KILIT, 'a')
    for (let i = 0; i < 4; i += 1) expect(depo.anahtarliHataKaydet(KILIT, 'a').izin).toBe(true)
  })

  it('IP sayacıyla (`sinirla`) karışmaz: aynı uç adı bile olsa farklı anahtar uzayı; hata kilidi `sinirla` hakkı tüketmez', () => {
    const { depo } = kur()
    const ayar: OranSiniriAyari = { uc: 'test-karisik', pencereMs: 900_000, azami: 5 }
    for (let i = 0; i < 5; i += 1) depo.anahtarliHataKaydet(ayar, 'e1.ornek')
    expect(depo.sinirla(ayar, basliklar(IP_A)).izin).toBe(true)
    expect(depo.anahtarliBak(ayar, 'e1.ornek').izin).toBe(false)
  })

  it('kilitli (sınıra ulaşmış) girdi tavan baskısında TAHLİYE EDİLMEZ: kilit, yeni anahtarlarla doldurularak sıfırlanamaz', () => {
    const { depo } = kur(3)
    for (let i = 0; i < 5; i += 1) depo.anahtarliHataKaydet(KILIT, 'kilitli')
    for (let i = 0; i < 20; i += 1) depo.anahtarliHataKaydet(KILIT, `yeni-${i}`)
    expect(depo.anahtarliBak(KILIT, 'kilitli').izin).toBe(false)
    expect(depo.boyut(KILIT.uc)).toBe(3)
  })

  it('uçtaki bütün girdiler kilitliyse yeni anahtar KAYDEDİLEMEZ ve taşma kovası KULLANILMAZ (başkasının hatası herkesi kilitlemez); tek uyarı yazılır', () => {
    const kayit = stderrYakala()
    const { depo } = kur(2)
    for (let i = 0; i < 5; i += 1) {
      depo.anahtarliHataKaydet(KILIT, 'k1')
      depo.anahtarliHataKaydet(KILIT, 'k2')
    }
    for (let i = 0; i < 10; i += 1) {
      expect(depo.anahtarliHataKaydet(KILIT, 'yeni').izin).toBe(true)
      expect(depo.anahtarliBak(KILIT, 'yeni').izin).toBe(true)
    }
    expect(depo.anahtarliBak(KILIT, 'k1').izin).toBe(false)
    expect(kayit().filter((s) => s.includes('"olay":"oran-siniri-anahtarli-dolu"'))).toHaveLength(1)
  })

  it('anahtar doğrulaması: boş ya da 128 karakterden uzun anahtar RangeError (sessiz izin yok)', () => {
    const { depo } = kur()
    for (const anahtar of ['', 'x'.repeat(ANAHTAR_UZUNLUK_USTSINIR + 1)]) {
      expect(() => depo.anahtarliBak(KILIT, anahtar)).toThrow(RangeError)
      expect(() => depo.anahtarliHataKaydet(KILIT, anahtar)).toThrow(RangeError)
      expect(() => depo.anahtarliSifirla(KILIT, anahtar)).toThrow(RangeError)
    }
    expect(() => depo.anahtarliBak(KILIT, 'x'.repeat(ANAHTAR_UZUNLUK_USTSINIR))).not.toThrow()
  })

  it('ayar doğrulaması ortaktır: geçersiz azami RangeError', () => {
    const { depo } = kur()
    expect(() => depo.anahtarliHataKaydet({ uc: 'x', pencereMs: 1_000, azami: 0 }, 'a')).toThrow(RangeError)
  })

  it('rezervasyon: kayıtlı hata + bekleyen azami\'yi aşamaz (5 rezervasyon sonrası 6. reddedilir); bırakılan hak geri gelir', () => {
    const { depo } = kur()
    for (let i = 0; i < 5; i += 1) expect(depo.anahtarliRezerve(KILIT, 'a').izin).toBe(true)
    expect(depo.anahtarliRezerve(KILIT, 'a').izin).toBe(false)
    depo.anahtarliRezervasyonuBirak(KILIT, 'a')
    expect(depo.anahtarliRezerve(KILIT, 'a').izin).toBe(true)
  })

  it('rezervasyon + kayıtlı hata birlikte sayılır: 3 kayıtlı hata iken yalnız 2 rezervasyon verilir; başka anahtar etkilenmez', () => {
    const { depo } = kur()
    for (let i = 0; i < 3; i += 1) depo.anahtarliHataKaydet(KILIT, 'a')
    expect(depo.anahtarliRezerve(KILIT, 'a').izin).toBe(true)
    expect(depo.anahtarliRezerve(KILIT, 'a').izin).toBe(true)
    expect(depo.anahtarliRezerve(KILIT, 'a').izin).toBe(false)
    expect(depo.anahtarliRezerve(KILIT, 'b').izin).toBe(true)
  })

  it('rezervasyon kilitli anahtarda kilit süresini döner; fazladan bırakma sayacı eksiye düşürmez', () => {
    const { depo } = kur()
    for (let i = 0; i < 5; i += 1) depo.anahtarliHataKaydet(KILIT, 'k')
    expect(depo.anahtarliRezerve(KILIT, 'k')).toEqual({ izin: false, kalan: 0, retryAfterSn: 900 })
    depo.anahtarliRezervasyonuBirak(KILIT, 'bos')
    depo.anahtarliRezervasyonuBirak(KILIT, 'bos')
    for (let i = 0; i < 5; i += 1) expect(depo.anahtarliRezerve(KILIT, 'bos').izin).toBe(true)
    expect(depo.anahtarliRezerve(KILIT, 'bos').izin).toBe(false)
  })

  it('rezervasyon anahtar doğrulamasına tabidir (boş anahtar RangeError)', () => {
    const { depo } = kur()
    expect(() => depo.anahtarliRezerve(KILIT, '')).toThrow(RangeError)
    expect(() => depo.anahtarliRezervasyonuBirak(KILIT, '')).toThrow(RangeError)
  })

  it('genel depo sarmalayıcıları aynı davranışı verir', () => {
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 900_000, azami: 2 }
    expect(anahtarliHataKaydet(ayar, 'a').izin).toBe(true)
    expect(anahtarliHataKaydet(ayar, 'a').izin).toBe(false)
    expect(anahtarliBak(ayar, 'a').izin).toBe(false)
    anahtarliSifirla(ayar, 'a')
    expect(anahtarliBak(ayar, 'a').izin).toBe(true)
  })
})
