// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  ANAHTAR_TAVANI,
  SUPURME_ARALIGI_MS,
  cokFazlaIstek,
  oranDeposuKur,
  oranSiniri,
  oranSiniriBoyutu,
  type OranSiniriAyari,
  type OranSiniriSonucu,
} from './oran-siniri'

/**
 * INV-YENI-SITE-ORAN-1 (ALT-329): anonim uçların oran sınırı. Beklenen değerler koddan değil, elle çözülmüş örneklerden
 * gelir (ör. azami 3, pencere 10 sn, ilk istek t=0: reddedilen istek 10 sn sonra yeniden izin alır). Saat enjekte edilir,
 * gerçek bekleme yoktur. Genel `oranSiniri` süreç başına tek depoyu paylaşır; testler birbirini etkilemesin diye her test
 * kendi `uc` adını üretir. Tavan ve süpürme davranışı küçük tavanlı yalıtılmış depoyla (`oranDeposuKur`) ölçülür.
 */

let sayac = 0
/** Her test kendi uç adıyla çalışır: genel depo testler arasında sızıntı yapmaz. */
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

function basliklar(ip?: string, ek: Record<string, string> = {}): Headers {
  const b = new Headers(ek)
  if (ip !== undefined) b.set('x-real-ip', ip)
  return b
}

const IP_A = '203.0.113.7'
const IP_B = '203.0.113.8'

describe('sınır içi izin', () => {
  it('ilk azami istek izinli, kalan azalır, retryAfterSn 0', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 3 }
    const sonuclar = [0, 1, 2].map(() => oranSiniri(ayar, basliklar(IP_A), saat.simdi))
    expect(sonuclar).toEqual([
      { izin: true, kalan: 2, retryAfterSn: 0 },
      { izin: true, kalan: 1, retryAfterSn: 0 },
      { izin: true, kalan: 0, retryAfterSn: 0 },
    ])
  })

  it('saat verilmezse varsayılan monoton saat kullanılır (azami 2: izin, izin, red)', () => {
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 60_000, azami: 2 }
    const izinler = [0, 1, 2].map(() => oranSiniri(ayar, basliklar(IP_A)).izin)
    expect(izinler).toEqual([true, true, false])
  })
})

describe('sınır aşımı', () => {
  it('azami+1. istek reddedilir: izin false, kalan 0, retryAfterSn en eski istek pencereden çıkana dek', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 3 }
    for (let i = 0; i < 3; i += 1) oranSiniri(ayar, basliklar(IP_A), saat.simdi)
    // en eski istek t=0, pencere 10 sn: t=0'da reddedilen 10 sn sonra izin alır
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: false, kalan: 0, retryAfterSn: 10 })
    saat.git(4_000)
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: false, kalan: 0, retryAfterSn: 6 })
  })

  it('reddedilen istek sayaca eklenmez: sürekli vuran istemci pencere kayınca yine tam hak alır', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 2 }
    oranSiniri(ayar, basliklar(IP_A), saat.simdi)
    oranSiniri(ayar, basliklar(IP_A), saat.simdi)
    for (let t = 100; t < 10_000; t += 100) {
      saat.git(t)
      expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi).izin).toBe(false)
    }
    saat.git(10_000)
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: true, kalan: 1, retryAfterSn: 0 })
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: true, kalan: 0, retryAfterSn: 0 })
  })
})

describe('kayan pencere', () => {
  it('pencere sınırında yeniden izin: t+pencere-1 red, t+pencere izin', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi).izin).toBe(true)
    saat.git(9_999)
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi).izin).toBe(false)
    saat.git(10_000)
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi).izin).toBe(true)
  })

  it('pencere kayar, sabit dilim değildir: istekler t=0, 4, 8 sn (azami 3, pencere 10 sn)', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 3 }
    const hesap = (t: number): OranSiniriSonucu => {
      saat.git(t)
      return oranSiniri(ayar, basliklar(IP_A), saat.simdi)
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
    oranSiniri(ayar, basliklar(IP_A), saat.simdi)
    oranSiniri(ayar, basliklar(IP_A), saat.simdi)
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi).izin).toBe(false)
    expect(oranSiniri(ayar, basliklar(IP_B), saat.simdi)).toEqual({ izin: true, kalan: 1, retryAfterSn: 0 })
  })

  it('farklı uçlar birbirini etkilemez (aynı IP)', () => {
    const saat = sahteSaat()
    const ucBir = benzersizUc()
    const ucIki = benzersizUc()
    const ayar = (uc: string): OranSiniriAyari => ({ uc, pencereMs: 10_000, azami: 1 })
    expect(oranSiniri(ayar(ucBir), basliklar(IP_A), saat.simdi).izin).toBe(true)
    expect(oranSiniri(ayar(ucBir), basliklar(IP_A), saat.simdi).izin).toBe(false)
    expect(oranSiniri(ayar(ucIki), basliklar(IP_A), saat.simdi)).toEqual({ izin: true, kalan: 0, retryAfterSn: 0 })
  })

  it('IPv6 adresi kendi kovasını alır; büyük ve küçük harf aynı kovadır', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    expect(oranSiniri(ayar, basliklar('2001:db8::1'), saat.simdi).izin).toBe(true)
    expect(oranSiniri(ayar, basliklar('2001:db8::1'), saat.simdi).izin).toBe(false)
    expect(oranSiniri(ayar, basliklar('2001:DB8::1'), saat.simdi).izin).toBe(false)
    // başka bir /64 bloğu (4. grup farklı): ayrı kova
    expect(oranSiniri(ayar, basliklar('2001:db8:0:1::1'), saat.simdi).izin).toBe(true)
  })
})

describe('IPv6: adres /64 önekine indirgenir (blok içinde adres değiştirerek sınır aşılamaz)', () => {
  const azamiBir = (): OranSiniriAyari => ({ uc: benzersizUc(), pencereMs: 10_000, azami: 1 })

  it('aynı /64 içindeki farklı adresler aynı kovaya düşer', () => {
    const saat = sahteSaat()
    const ayar = azamiBir()
    expect(oranSiniri(ayar, basliklar('2001:db8:1:2::1'), saat.simdi).izin).toBe(true)
    for (const ip of [
      '2001:db8:1:2::2',
      '2001:db8:1:2:ffff:ffff:ffff:ffff',
      '2001:0db8:0001:0002:0:0:0:9', // sıfır dolgulu açık yazım
      '2001:DB8:1:2:abcd:ef01:2345:6789',
    ]) {
      expect(oranSiniri(ayar, basliklar(ip), saat.simdi).izin, `aynı /64: ${ip}`).toBe(false)
    }
  })

  it('farklı /64 blokları ayrı kovalara düşer', () => {
    const saat = sahteSaat()
    const ayar = azamiBir()
    expect(oranSiniri(ayar, basliklar('2001:db8:1:2::1'), saat.simdi).izin).toBe(true)
    for (const ip of ['2001:db8:1:3::1', '2001:db8:2:2::1', '2001:db9:1:2::1', '2002:db8:1:2::1']) {
      expect(oranSiniri(ayar, basliklar(ip), saat.simdi).izin, `başka /64: ${ip}`).toBe(true)
    }
  })

  it('kısaltılmış biçimler doğru açılır (::, sıfır grupları)', () => {
    const saat = sahteSaat()
    const ayar = azamiBir()
    expect(oranSiniri(ayar, basliklar('2001:db8::1'), saat.simdi).izin).toBe(true)
    // hepsi 2001:db8:0:0 öneki: aynı /64
    for (const ip of ['2001:db8:0:0::2', '2001:db8:0:0:0:0:0:3', '2001:db8::ffff:ffff:ffff:ffff']) {
      expect(oranSiniri(ayar, basliklar(ip), saat.simdi).izin, `aynı /64: ${ip}`).toBe(false)
    }
    // :: kısaltması 4. grubu doldurur: 2001:db8:0:1 farklı /64
    expect(oranSiniri(ayar, basliklar('2001:db8:0:1::1'), saat.simdi).izin).toBe(true)
    // başta :: olan adresler (0:0:0:0 öneki)
    expect(oranSiniri(ayar, basliklar('::1'), saat.simdi).izin).toBe(true)
    expect(oranSiniri(ayar, basliklar('::2'), saat.simdi).izin).toBe(false)
    // sonda :: olan adres, ilk 4 grup 2001:db8:5:6
    expect(oranSiniri(ayar, basliklar('2001:db8:5:6::'), saat.simdi).izin).toBe(true)
    expect(oranSiniri(ayar, basliklar('2001:db8:5:6:0:0:0:1'), saat.simdi).izin).toBe(false)
  })

  it('IPv4-mapped adres IPv4 gibi ele alınır: ::ffff:1.2.3.4 ile 1.2.3.4 aynı kova', () => {
    const saat = sahteSaat()
    const ayar = azamiBir()
    expect(oranSiniri(ayar, basliklar('1.2.3.4'), saat.simdi).izin).toBe(true)
    for (const ip of ['::ffff:1.2.3.4', '::FFFF:1.2.3.4', '::ffff:102:304', '0:0:0:0:0:ffff:1.2.3.4']) {
      expect(oranSiniri(ayar, basliklar(ip), saat.simdi).izin, `IPv4-mapped: ${ip}`).toBe(false)
    }
    // başka bir IPv4'ün mapped biçimi ayrı kovadır
    expect(oranSiniri(ayar, basliklar('::ffff:1.2.3.5'), saat.simdi).izin).toBe(true)
  })

  it('IPv4-mapped adresler tek bir /64 kovasında TOPLANMAZ (her IPv4 kendi kovası)', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    // hepsi ::ffff:0:0/96 içinde; /64'e indirgenseydi ilk dördü tek kova olurdu
    for (const ip of ['::ffff:10.0.0.1', '::ffff:10.0.0.2', '::ffff:10.0.0.3']) {
      expect(oranSiniri(ayar, basliklar(ip), saat.simdi).izin, `ayrı IPv4: ${ip}`).toBe(true)
    }
  })

  it('gömülü IPv4 taşıyan diğer adresler (64:ff9b::a.b.c.d) çökmez, /64 olarak sayılır', () => {
    const saat = sahteSaat()
    const ayar = azamiBir()
    expect(oranSiniri(ayar, basliklar('64:ff9b::1.2.3.4'), saat.simdi).izin).toBe(true)
    expect(oranSiniri(ayar, basliklar('64:ff9b::5.6.7.8'), saat.simdi).izin).toBe(false)
  })

  it('/64 kovası ortak kovadan ayrıdır; geçersiz IPv6 yine ortak kovaya düşer', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    expect(oranSiniri(ayar, basliklar('2001:db8:1:2::1'), saat.simdi).izin).toBe(true)
    expect(oranSiniri(ayar, basliklar(), saat.simdi).izin).toBe(true) // ortak kova hâlâ boş
    expect(oranSiniri(ayar, basliklar('2001:db8:1:2:::1'), saat.simdi).izin).toBe(false) // ":::" geçersiz: ortak kova doldu
  })
})

describe('x-forwarded-for güvenilmez (istemci sahteleyebilir)', () => {
  it('x-real-ip sabitken XFF değişse de aynı kovaya düşer', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 3 }
    const sonuclar = ['198.51.100.1', '198.51.100.2', '198.51.100.3', '198.51.100.4', '10.0.0.1, 198.51.100.5'].map(
      (xff) => oranSiniri(ayar, basliklar(IP_A, { 'x-forwarded-for': xff }), saat.simdi).izin,
    )
    expect(sonuclar).toEqual([true, true, true, false, false])
  })

  it('XFF anahtarın parçası değildir: aynı XFF ile farklı x-real-ip ayrı kova alır', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 1 }
    const xff = { 'x-forwarded-for': '198.51.100.1' }
    expect(oranSiniri(ayar, basliklar(IP_A, xff), saat.simdi).izin).toBe(true)
    expect(oranSiniri(ayar, basliklar(IP_A, xff), saat.simdi).izin).toBe(false)
    expect(oranSiniri(ayar, basliklar(IP_B, xff), saat.simdi).izin).toBe(true)
  })

  it('x-real-ip yokken XFF yedek kaynak OLMAZ: farklı XFF değerleri ortak kovada toplanır', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 2 }
    const sonuclar = ['198.51.100.1', '198.51.100.2', '198.51.100.3'].map(
      (xff) => oranSiniri(ayar, basliklar(undefined, { 'x-forwarded-for': xff }), saat.simdi).izin,
    )
    expect(sonuclar).toEqual([true, true, false])
  })
})

describe('IP yok ya da geçersiz: ortak kova', () => {
  it('başlık yokken herkes aynı kovayı paylaşır, geçerli IP\'li istemci etkilenmez', () => {
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 10_000, azami: 3 }
    const sonuclar = [0, 1, 2, 3, 4].map(() => oranSiniri(ayar, basliklar(), saat.simdi))
    expect(sonuclar.map((s) => s.izin)).toEqual([true, true, true, false, false])
    expect(sonuclar[3]).toEqual({ izin: false, kalan: 0, retryAfterSn: 10 })
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: true, kalan: 2, retryAfterSn: 0 })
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
      expect(oranSiniri(ayar, basliklar(deger), saat.simdi).izin, `geçersiz değer: "${deger}"`).toBe(true)
    }
    // hepsi aynı kovadaydı: ortak kova doldu, başlıksız istek de reddedilir
    expect(oranSiniri(ayar, basliklar(), saat.simdi)).toEqual({ izin: false, kalan: 0, retryAfterSn: 10 })
    // geçerli IP kendi kovasında
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi).izin).toBe(true)
  })
})

describe('Retry-After en az 1', () => {
  it('azami 1, pencere 1,5 sn: reddedilen her anda retryAfterSn en az 1 ve elle hesapla uyumlu', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 1_500, azami: 1 }
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi).izin).toBe(true)
    // kalan süre (ms) -> beklenen saniye: 1500 -> 2, 1000 -> 1, 501 -> 1, 1 -> 1
    const beklenen: ReadonlyArray<readonly [number, number]> = [
      [0, 2],
      [500, 1],
      [999, 1],
      [1_499, 1],
    ]
    for (const [t, sn] of beklenen) {
      saat.git(t)
      const s = oranSiniri(ayar, basliklar(IP_A), saat.simdi)
      expect(s.izin).toBe(false)
      expect(s.retryAfterSn).toBe(sn)
    }
  })

  it('pencere 1 sn altında da en az 1 döner (400 ms pencere, azami 1)', () => {
    const saat = sahteSaat(0)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 400, azami: 1 }
    oranSiniri(ayar, basliklar(IP_A), saat.simdi)
    saat.git(100)
    expect(oranSiniri(ayar, basliklar(IP_A), saat.simdi)).toEqual({ izin: false, kalan: 0, retryAfterSn: 1 })
  })
})

describe('bellek: tavan, süpürme, en az kullanılan atılır', () => {
  it('tavan aşılınca depo büyümez (tavan 3, 10 farklı IP)', () => {
    const depo = oranDeposuKur(3)
    const saat = sahteSaat()
    const ayar: OranSiniriAyari = { uc: 'tavan-testi', pencereMs: 60_000, azami: 1 }
    for (let i = 1; i <= 10; i += 1) depo.sinirla(ayar, basliklar(`198.51.100.${i}`), saat.simdi)
    expect(depo.boyut()).toBe(3)
  })

  it('süresi geçmiş anahtarlar erişilmeden de süpürülür (setInterval yok, erişimde, saniyede en çok bir tarama)', () => {
    const depo = oranDeposuKur(100)
    const saat = sahteSaat(0)
    const pencereMs = SUPURME_ARALIGI_MS * 1.5
    const ayar: OranSiniriAyari = { uc: 'supurme-testi', pencereMs, azami: 1 }
    const git = (ip: string): void => {
      depo.sinirla(ayar, basliklar(ip), saat.simdi)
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

describe('tavan dolunca sayaç sıfırlanamaz: yalnız süresi dolanlar atılır, yeni anahtar taşma kovasına gider', () => {
  const ayarOlustur = (uc: string, azami = 1): OranSiniriAyari => ({ uc, pencereMs: 10_000, azami })

  it('tavanı yeni anahtarlarla dolduran saldırgan, sınırı aşmış IP\'nin sayacını sıfırlayamaz', () => {
    const depo = oranDeposuKur(3)
    const saat = sahteSaat(0)
    const ayar = ayarOlustur('tahliye-testi')
    const git = (ip: string): boolean => depo.sinirla(ayar, basliklar(ip), saat.simdi).izin
    const KURBAN = '203.0.113.50'
    expect(git(KURBAN)).toBe(true)
    expect(git(KURBAN)).toBe(false) // sınırı aştı, sayaç aktif
    for (let i = 1; i <= 50; i += 1) git(`198.51.100.${i}`) // saldırgan tavanı yeni anahtarlarla doldurur ve taşırır
    expect(depo.boyut()).toBe(3) // tavan korunur
    expect(git(KURBAN)).toBe(false) // sayaç sıfırlanmadı
    saat.git(9_999)
    expect(git(KURBAN)).toBe(false) // pencere dolana dek sıfırlanmaz
    saat.git(10_000)
    expect(git(KURBAN)).toBe(true) // yalnız pencere kayınca yeniden hak
  })

  it('tavan doluyken bilinmeyen anahtarlar uç başına TEK taşma kovasını paylaşır (azami kadar hak, sonra red)', () => {
    const depo = oranDeposuKur(2)
    const saat = sahteSaat(0)
    const ayar = ayarOlustur('tasma-testi', 2)
    const git = (ip: string): OranSiniriSonucu => depo.sinirla(ayar, basliklar(ip), saat.simdi)
    expect(git('198.51.100.1').izin).toBe(true)
    expect(git('198.51.100.2').izin).toBe(true) // tavan doldu (2 anahtar)
    const tasanlar = ['203.0.113.1', '203.0.113.2', '203.0.113.3', '203.0.113.4'].map(git)
    expect(tasanlar.map((s) => s.izin)).toEqual([true, true, false, false]) // taşma kovası: azami 2 hak, bütün bilinmeyenler için ortak
    expect(tasanlar[2]).toEqual({ izin: false, kalan: 0, retryAfterSn: 10 })
    // tavandaki anahtarlar kendi kovalarında kalır (taşmadan etkilenmez) ve damgalarını tazeler
    saat.git(5_000)
    expect(git('198.51.100.1')).toEqual({ izin: true, kalan: 0, retryAfterSn: 0 })
    expect(git('198.51.100.2').izin).toBe(true)
    // taşma kovası da pencere kayınca yeniden hak verir (tavandakiler canlı kalır: son damgaları 5.000)
    saat.git(10_000)
    expect([git('203.0.113.9').izin, git('203.0.113.10').izin, git('203.0.113.11').izin]).toEqual([true, true, false])
  })

  it('taşma kovası uç başınadır: bir ucun taşması başka ucun taşma hakkını tüketmez', () => {
    const depo = oranDeposuKur(1)
    const saat = sahteSaat(0)
    const ucBir = ayarOlustur('tasma-uc-bir')
    const ucIki = ayarOlustur('tasma-uc-iki')
    expect(depo.sinirla(ucBir, basliklar('198.51.100.1'), saat.simdi).izin).toBe(true) // tavanı doldurur
    expect(depo.sinirla(ucBir, basliklar('203.0.113.1'), saat.simdi).izin).toBe(true) // uc-bir taşma: ilk hak
    expect(depo.sinirla(ucBir, basliklar('203.0.113.2'), saat.simdi).izin).toBe(false) // uc-bir taşma doldu
    expect(depo.sinirla(ucIki, basliklar('203.0.113.3'), saat.simdi).izin).toBe(true) // uc-iki taşması ayrı
  })

  it('önce yalnız süresi dolmuşlar atılır: yer açılabiliyorsa yeni anahtar taşmaya gitmez', () => {
    const depo = oranDeposuKur(2)
    const saat = sahteSaat(0)
    const ayar = ayarOlustur('onceki-dolanlar')
    const git = (ip: string): boolean => depo.sinirla(ayar, basliklar(ip), saat.simdi).izin
    expect(git('198.51.100.1')).toBe(true)
    expect(git('198.51.100.2')).toBe(true) // tavan doldu
    saat.git(9_999) // ikisi de hâlâ pencere içinde (bitiş 10.000)
    expect(git('203.0.113.1')).toBe(true) // taşma kovasının ilk hakkı
    expect(git('203.0.113.2')).toBe(false) // taşma doldu: canlı girdi atılmadı
    saat.git(11_000) // ilk ikisi bitti, son taramadan bu yana aralık doldu
    // taşma kovası (203.0.113.1 ile tüketilmişti, azami 1) olsaydı bu istekler red alırdı: yeni anahtarlar KENDİ kovasını alır
    expect(git('203.0.113.3')).toBe(true)
    expect(git('203.0.113.4')).toBe(true)
    expect(depo.boyut()).toBe(2)
    expect(git('203.0.113.3')).toBe(false) // kendi kovası dolu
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
    expect(() => oranSiniri(ayar, basliklar(IP_A), () => 0)).toThrow(RangeError)
  })

  it('azami 200 kabul edilir (üst sınırın kendisi)', () => {
    expect(oranSiniri({ uc: benzersizUc(), pencereMs: 1_000, azami: 200 }, basliklar(IP_A), () => 0).izin).toBe(true)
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
    oranSiniri(ayar, basliklar(IP_A), saat.simdi)
    const sonuc = oranSiniri(ayar, basliklar(IP_A), saat.simdi)
    expect(sonuc.izin).toBe(false)
    const yanit = cokFazlaIstek(sonuc.retryAfterSn)
    expect(yanit.status).toBe(429)
    expect(yanit.headers.get('Retry-After')).toBe('10')
  })
})

// DOSYADAKİ SON TEST OLMALI: genel depoyu 10.000 anahtarla doldurur; sonrasında genel depoyu kullanan test, yeni anahtarını
// taşma kovasında bulurdu (süpürme yalnız süresi geçmişleri atar). Sıra bağımlılığı bilinçli ve burada yazılıdır.
describe('genel depo (üretim tavanı)', () => {
  it('10.000 anahtarda durur; 10.001. farklı IP taşma kovasına gider, sonraki taşan red alır', () => {
    expect(ANAHTAR_TAVANI).toBe(10_000)
    const saat = sahteSaat(5_000_000)
    const ayar: OranSiniriAyari = { uc: benzersizUc(), pencereMs: 60_000, azami: 1 }
    const ipSirasi = (i: number): string => `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`
    for (let i = 0; i < ANAHTAR_TAVANI; i += 1) {
      expect(oranSiniri(ayar, basliklar(ipSirasi(i)), saat.simdi).izin).toBe(true)
    }
    expect(oranSiniriBoyutu()).toBe(ANAHTAR_TAVANI)
    expect(oranSiniri(ayar, basliklar(ipSirasi(ANAHTAR_TAVANI)), saat.simdi).izin).toBe(true) // taşma kovasının ilk hakkı
    expect(oranSiniri(ayar, basliklar(ipSirasi(ANAHTAR_TAVANI + 1)), saat.simdi).izin).toBe(false)
    expect(oranSiniriBoyutu()).toBe(ANAHTAR_TAVANI)
  })
})
