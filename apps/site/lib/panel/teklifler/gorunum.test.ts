import { describe, expect, it } from 'vitest'

import type { UiDurum } from './durum'
import {
  acikSayisi,
  beklemeGunu,
  bugunGunu,
  CEVAP_GUN,
  enEskiGun,
  durumPayi,
  durumSayilari,
  gecikmeNedeni,
  gorunenDurum,
  gorunenTeklifler,
  gunFarki,
  gunuOku,
  HEP_SIFIR,
  HIZLI_KAPALI,
  hizliCoz,
  hizliSayilari,
  hizliUyar,
  kalemAdi,
  kazanmaOrani,
  ortalamaKar,
  panoSutunlari,
  paraToplami,
  revizyonEtiketi,
  siteKaynagiMi,
  suzgeceUyanlar,
  tutarYazisi,
} from './gorunum'
import type { TeklifKaydi } from './okuma'

const BUGUN = '2026-12-26'

const T = (durum: UiDurum, ek: Partial<TeklifKaydi> = {}): TeklifKaydi => ({
  id: `id-${Math.random()}`,
  no: 'TK-1',
  revizyon: 1,
  durum,
  kaynak: 'pdp',
  musteri: 'Örnek',
  para: 'TRY',
  vergisiz: 100,
  genel: 120,
  gecerlilik: null,
  gonderim: null,
  olusturma: '2026-12-20T10:00:00Z',
  siparisBagli: false,
  projeBagli: false,
  kalemler: [],
  maliyet: null,
  sorumlu: null,
  ...ek,
})

describe('beklemeGunu / enEskiGun (Pano sütun başlığı "en eski n gün", prototip teklifler-mantik.js bekle + 104)', () => {
  it('bugün − son güncelleme günü; güncelleme yoksa oluşturma gününe düşer; gelecek ve aynı gün 0 (negatif olmaz)', () => {
    expect(beklemeGunu(T('gonderildi', { guncelleme: '2026-12-21T08:00:00Z' }), BUGUN)).toBe(5)
    expect(beklemeGunu(T('gonderildi', { olusturma: '2026-12-16T08:00:00Z' }), BUGUN)).toBe(10)
    expect(beklemeGunu(T('gonderildi', { guncelleme: '2026-12-26T06:00:00Z' }), BUGUN)).toBe(0)
    expect(beklemeGunu(T('gonderildi', { guncelleme: '2026-12-30T06:00:00Z' }), BUGUN)).toBe(0)
  })

  it('tarih okunamıyorsa null (0 uydurulmaz)', () => {
    expect(beklemeGunu(T('gonderildi', { guncelleme: 'bozuk', olusturma: 'bozuk' }), BUGUN)).toBeNull()
  })

  it('sütundaki kayıtların EN BÜYÜĞÜ; boş sütunda null; okunamayan kayıt atlanır', () => {
    const liste = [T('gonderildi', { guncelleme: '2026-12-24T08:00:00Z' }), T('gonderildi', { guncelleme: '2026-12-11T08:00:00Z' }), T('gonderildi', { guncelleme: 'bozuk', olusturma: 'bozuk' })]
    expect(enEskiGun(liste, BUGUN)).toBe(15)
    expect(enEskiGun([], BUGUN)).toBeNull()
    expect(enEskiGun([T('gonderildi', { guncelleme: 'bozuk', olusturma: 'bozuk' })], BUGUN)).toBeNull()
  })
})

describe('gün hesapları', () => {
  it('işletme günü İstanbul saatine göredir (UTC gece yarısına yakın)', () => {
    expect(bugunGunu(new Date('2026-12-25T21:30:00Z'))).toBe('2026-12-26')
    expect(bugunGunu(new Date('2026-12-26T20:59:00Z'))).toBe('2026-12-26')
  })
  it('gunFarki: gelecek pozitif, geçmiş negatif, geçersiz null', () => {
    expect(gunFarki('2026-12-30', BUGUN)).toBe(4)
    expect(gunFarki('2026-12-20', BUGUN)).toBe(-6)
    expect(gunFarki('2026-12-26', BUGUN)).toBe(0)
    expect(gunFarki(null, BUGUN)).toBeNull()
    expect(gunFarki('yarın', BUGUN)).toBeNull()
  })
  it('gunuOku: zaman damgası işletme gününe çevrilir, bozuk null', () => {
    expect(gunuOku('2026-12-25T22:00:00Z')).toBe('2026-12-26')
    expect(gunuOku('x')).toBeNull()
    expect(gunuOku(null)).toBeNull()
  })
})

describe('hızlı görünümler (prototip kümeleri, canlı durumlarla)', () => {
  it('açık = taslak + gönderildi + kabul (özet satırı sayısı ile aynı)', () => {
    const liste = [T('taslak'), T('gonderildi'), T('kabul'), T('siparise_dondu'), T('kayip'), T('suresi_doldu'), T('iptal'), T('talep')]
    expect(liste.filter((t) => hizliUyar('acik', t, BUGUN))).toHaveLength(3)
    expect(acikSayisi(liste)).toBe(3)
  })

  it('süresi doldu: süresi_doldu durumu ya da geçerliliği geçmiş taslak/gönderildi; kabul geçerlilik geçse de değil', () => {
    expect(hizliUyar('suresi', T('suresi_doldu'), BUGUN)).toBe(true)
    expect(hizliUyar('suresi', T('gonderildi', { gecerlilik: '2026-12-25' }), BUGUN)).toBe(true)
    expect(hizliUyar('suresi', T('taslak', { gecerlilik: '2026-12-01' }), BUGUN)).toBe(true)
    expect(hizliUyar('suresi', T('gonderildi', { gecerlilik: '2026-12-26' }), BUGUN)).toBe(false)
    expect(hizliUyar('suresi', T('kabul', { gecerlilik: '2026-12-01' }), BUGUN)).toBe(false)
    expect(hizliUyar('suresi', T('gonderildi', { gecerlilik: null }), BUGUN)).toBe(false)
  })

  it('süresi dolacak: bugün dahil yedi gün; sekizinci gün ve geçmiş değil; yalnız taslak/gönderildi', () => {
    expect(hizliUyar('dolacak', T('gonderildi', { gecerlilik: '2026-12-26' }), BUGUN)).toBe(true)
    expect(hizliUyar('dolacak', T('gonderildi', { gecerlilik: '2027-01-02' }), BUGUN)).toBe(true)
    expect(hizliUyar('dolacak', T('gonderildi', { gecerlilik: '2027-01-03' }), BUGUN)).toBe(false)
    expect(hizliUyar('dolacak', T('gonderildi', { gecerlilik: '2026-12-25' }), BUGUN)).toBe(false)
    expect(hizliUyar('dolacak', T('kabul', { gecerlilik: '2026-12-28' }), BUGUN)).toBe(false)
  })

  it('cevapsız: gönderildi ve gönderimi yedi günden eski; tam yedi gün değil; gönderim yoksa oluşturma günü; başka durum değil', () => {
    expect(CEVAP_GUN).toBe(7)
    expect(hizliUyar('cevapsiz', T('gonderildi', { gonderim: '2026-12-18T09:00:00Z' }), BUGUN)).toBe(true)
    expect(hizliUyar('cevapsiz', T('gonderildi', { gonderim: '2026-12-19T09:00:00Z' }), BUGUN)).toBe(false)
    expect(hizliUyar('cevapsiz', T('gonderildi', { gonderim: null, olusturma: '2026-12-01T09:00:00Z' }), BUGUN)).toBe(true)
    expect(hizliUyar('cevapsiz', T('kabul', { gonderim: '2026-12-01T09:00:00Z' }), BUGUN)).toBe(false)
  })

  it('siparişe çevrilecek: kabul ve siparişe bağsız', () => {
    expect(hizliUyar('siparise', T('kabul'), BUGUN)).toBe(true)
    expect(hizliUyar('siparise', T('kabul', { siparisBagli: true }), BUGUN)).toBe(false)
    expect(hizliUyar('siparise', T('siparise_dondu'), BUGUN)).toBe(false)
  })

  it('kazanılan = kabul + siparişe döndü; kaybedilen = reddedildi + süresi doldu (iptal değil)', () => {
    const k = (d: UiDurum): boolean => hizliUyar('kazanilan', T(d), BUGUN)
    const y = (d: UiDurum): boolean => hizliUyar('kaybedilen', T(d), BUGUN)
    expect([k('kabul'), k('siparise_dondu'), k('gonderildi'), k('kayip')]).toEqual([true, true, false, false])
    expect([y('kayip'), y('suresi_doldu'), y('iptal'), y('kabul')]).toEqual([true, true, false, false])
  })

  it('onay bekleyen: canlıda yok, sayı 0 ve görünüm kapalı işaretli; tümü her kaydı alır', () => {
    const liste = [T('taslak'), T('gonderildi')]
    expect(hizliSayilari(liste, BUGUN).onay).toBe(0)
    expect(HIZLI_KAPALI).toEqual(['onay'])
    expect(hizliSayilari(liste, BUGUN)['']).toBe(2)
    expect(liste.every((t) => hizliUyar('', t, BUGUN))).toBe(true)
  })

  it('hizliCoz: tanınmayan, çift ve yok değer tümü; adres değeri aynen', () => {
    expect(hizliCoz('dolacak')).toBe('dolacak')
    expect(hizliCoz(['cevapsiz', 'acik'])).toBe('cevapsiz')
    expect(hizliCoz('*')).toBe('')
    expect(hizliCoz('benim')).toBe('benim')
    expect(hizliCoz('benimm')).toBe('')
    expect(hizliCoz(undefined)).toBe('')
  })
})

describe('kaynak süzgeci (OPS kararı 4)', () => {
  it('site = pdp, cart, project; tanınmayan kaynak girmez', () => {
    expect(['pdp', 'cart', 'project'].every(siteKaynagiMi)).toBe(true)
    expect(['site', 'admin', '', 'PDP'].some(siteKaynagiMi)).toBe(false)
    const liste = [T('taslak', { kaynak: 'pdp' }), T('taslak', { kaynak: 'cart' }), T('taslak', { kaynak: 'project' }), T('taslak', { kaynak: 'bilinmeyen' })]
    expect(suzgeceUyanlar(liste, '', true, BUGUN)).toHaveLength(3)
    expect(suzgeceUyanlar(liste, '', false, BUGUN)).toHaveLength(4)
  })
})

describe('kazanma oranı (belge.js:282-291; elle hesaplanmış sabitler)', () => {
  it('2 kazanılan / (2 kazanılan + 1 kayıp + 1 süresi dolan) = %50,0', () => {
    expect(kazanmaOrani([T('kabul'), T('siparise_dondu'), T('kayip'), T('suresi_doldu'), T('taslak'), T('iptal')])).toBe(50)
  })
  it('tek ondalık: 1 / 3 = %33,3; 2 / 3 = %66,7', () => {
    expect(kazanmaOrani([T('kabul'), T('kayip'), T('kayip')])).toBe(33.3)
    expect(kazanmaOrani([T('kabul'), T('kabul'), T('kayip')])).toBe(66.7)
  })
  it('payda 0 ise null ("—"); açık ve iptal teklifler girmez', () => {
    expect(kazanmaOrani([T('taslak'), T('gonderildi'), T('iptal')])).toBeNull()
    expect(kazanmaOrani([])).toBeNull()
  })
})

describe('para toplamı', () => {
  it('tek para biriminde ve tüm tutarlar biliniyorsa toplanır', () => {
    expect(paraToplami([T('kabul', { genel: 120 }), T('kabul', { genel: 80.5 })])).toEqual({ para: 'TRY', toplam: 200.5 })
  })
  it('karışık para birimi, tutarı olmayan teklif ya da boş liste toplanmaz (null)', () => {
    expect(paraToplami([T('kabul', { para: 'TRY' }), T('kabul', { para: 'EUR' })])).toBeNull()
    expect(paraToplami([T('kabul', { genel: 120 }), T('kabul', { genel: null })])).toBeNull()
    expect(paraToplami([])).toBeNull()
    expect(paraToplami([T('kabul', { para: null })])).toBeNull()
  })
})

describe('benim hızlı görünümü (STS-154)', () => {
  it('yalnız sorumlusu oturumdaki kullanıcı (ben) olan teklif uyar; başkasının ve sorumlusuz kayıt uymaz; durumdan bağımsızdır', () => {
    const benim = T('kabul', { sorumlu: { ad: 'Ben', ben: true } })
    const baskasi = T('kabul', { sorumlu: { ad: 'Başka', ben: false } })
    const sahipsiz = T('kabul')
    expect(hizliUyar('benim', benim, BUGUN)).toBe(true)
    expect(hizliUyar('benim', T('taslak', { sorumlu: { ad: 'Ben', ben: true } }), BUGUN)).toBe(true)
    expect(hizliUyar('benim', baskasi, BUGUN)).toBe(false)
    expect(hizliUyar('benim', sahipsiz, BUGUN)).toBe(false)
    expect(hizliSayilari([benim, baskasi, sahipsiz], BUGUN).benim).toBe(1)
  })
})

describe('müşterisiz hızlı görünümü (prototip: numarasız, müşterisiz, bağsız)', () => {
  it('yalnız numarası, müşterisi, siparişi ve projesi olmayan taslak uyar', () => {
    const bos = T('taslak', { no: null, musteri: '' })
    expect(hizliUyar('musterisiz', bos, BUGUN)).toBe(true)
    expect(hizliUyar('musterisiz', T('taslak', { no: null, musteri: 'Ali' }), BUGUN)).toBe(false)
    expect(hizliUyar('musterisiz', T('taslak', { no: 'TK-1', musteri: '' }), BUGUN)).toBe(false)
    expect(hizliUyar('musterisiz', T('taslak', { no: null, musteri: '', projeBagli: true }), BUGUN)).toBe(false)
    expect(hizliSayilari([bos, T('kabul')], BUGUN).musterisiz).toBe(1)
  })
})

describe('durum payı çubuğu (prototip anaT; elle hesaplanmış)', () => {
  const D = ['taslak', 'gonderildi', 'kabul'] as const
  it('açık durumların tutar payı: 100 / 300 / 600 → %10, %30, %60', () => {
    const pay = durumPayi([T('taslak', { genel: 100 }), T('gonderildi', { genel: 100 }), T('gonderildi', { genel: 200 }), T('kabul', { genel: 600 })], D)
    expect(pay.map((p) => [p.durum, p.oran])).toEqual([['taslak', 10], ['gonderildi', 30], ['kabul', 60]])
  })
  it('kapalı durumlar paya girmez; karışık para ya da kayıt yokluğu çubuğu çizdirmez (boş)', () => {
    expect(durumPayi([T('kayip', { genel: 900 }), T('kabul', { genel: 100 })], D).map((p) => p.oran)).toEqual([100])
    expect(durumPayi([T('kabul', { para: 'EUR' }), T('taslak', { para: 'TRY' })], D)).toEqual([])
    expect(durumPayi([], D)).toEqual([])
  })
  it('tutarı olmayan teklif toplama 0 gibi KATILMAZ: pay yalnız tutarı bilinenlerden hesaplanır (prototip toplamı bilinen tutarlardan alır)', () => {
    // Taslakta 100 ve tutarsız, gönderildide 300: bilinenler 100 + 300 = 400 → %25 / %75 (tutarsız kayıt paydayı da payı da değiştirmez).
    const liste = [T('taslak', { genel: 100 }), T('taslak', { genel: null }), T('gonderildi', { genel: 300 })]
    expect(durumPayi(liste, D).map((p) => [p.durum, p.oran])).toEqual([['taslak', 25], ['gonderildi', 75]])
    // Yalnız tutarsız kayıt olan durum çubukta hiç yoktur.
    expect(durumPayi([T('kabul', { genel: null }), T('taslak', { genel: 50 })], D).map((p) => [p.durum, p.oran])).toEqual([['taslak', 100]])
    // Hiç bilinen tutar yoksa çubuk çizilmez.
    expect(durumPayi([T('kabul', { genel: null })], D)).toEqual([])
  })
})

describe('pano sütunları', () => {
  it('kayıt yokken: taslak, onay bekliyor (0), gönderildi, kabul, siparişe döndü; kapalı: kayıp, iptal, süresi doldu', () => {
    expect(panoSutunlari([])).toEqual({ acik: ['taslak', 'onay_bekliyor', 'gonderildi', 'kabul', 'siparise_dondu'], kapali: ['kayip', 'iptal', 'suresi_doldu'] })
  })
  it('talep, kısmen siparişte ve iş emrine döndü yalnız kayıt varsa çizilir', () => {
    expect(panoSutunlari([T('talep')]).acik[0]).toBe('talep')
    expect(panoSutunlari([T('kismi_siparis')]).acik).toContain('kismi_siparis')
    expect(panoSutunlari([T('is_emrine_dondu')]).acik).toContain('is_emrine_dondu')
  })
})

describe('gecikme', () => {
  it('geçerliliği dolan gönderildi: gecerlilik; kabul: süreç; taslak/siparişe dönen/kayıp/iptal gecikmez', () => {
    expect(gecikmeNedeni(T('gonderildi', { gecerlilik: '2026-12-20' }), BUGUN)).toBe('gecerlilik')
    expect(gecikmeNedeni(T('kabul', { gecerlilik: '2026-12-20' }), BUGUN)).toBe('surec')
    for (const d of ['taslak', 'siparise_dondu', 'kayip', 'iptal'] as const) expect(gecikmeNedeni(T(d, { gecerlilik: '2026-12-20' }), BUGUN)).toBeNull()
  })
  it('cevapsız gönderildi: cevapsiz', () => {
    expect(gecikmeNedeni(T('gonderildi', { gonderim: '2026-12-01T09:00:00Z', gecerlilik: '2027-02-01' }), BUGUN)).toBe('cevapsiz')
  })
})

describe('durum sayıları ve biçimler', () => {
  it('durum süzgecinde canlıda olmayan üç durum 0 sayılıdır, eski sürüm yoktur', () => {
    const sayilar = durumSayilari([T('taslak'), T('taslak'), T('kabul')])
    expect(sayilar.get('taslak')).toBe(2)
    expect(sayilar.get('kabul')).toBe(1)
    for (const d of HEP_SIFIR) expect(sayilar.get(d)).toBe(0)
    expect(sayilar.has('eski_surum')).toBe(false)
    expect(sayilar.size).toBe(11)
  })
  it('revizyon R{revision_no}', () => {
    expect(revizyonEtiketi(1)).toBe('R1')
    expect(revizyonEtiketi(12)).toBe('R12')
  })
  it('tutar yazısı: para birimli, tanınmayan kod ve yok durumu', () => {
    expect(tutarYazisi(1234.5, 'TRY', 'tr-TR').replace(/\s/g, ' ')).toMatch(/1\.234,50/)
    expect(tutarYazisi(null, 'TRY', 'tr-TR')).toBe('—')
    expect(tutarYazisi(Number.NaN, null, 'tr-TR')).toBe('—')
    expect(tutarYazisi(10, 'ZZZZ', 'en-GB')).toBe('10.00 ZZZZ')
    expect(tutarYazisi(10, null, 'en-GB')).toBe('10.00')
  })
})

describe('ortalamaKar (vergisiz ağırlıklı, kapalı durumlar hariç)', () => {
  const k = (kar: number | null): Pick<TeklifKaydi, 'maliyet'> => ({ maliyet: { tutar: null, kar } })
  it('elle: 1000 net %20 + 3000 net %40 -> (200 + 1200) / 4000 = %35', () => {
    expect(ortalamaKar([T('gonderildi', { vergisiz: 1000, ...k(20) }), T('kabul', { vergisiz: 3000, ...k(40) })])).toBe(35)
  })
  it('kayıp, iptal, süresi dolan, kârsız, maliyet nesnesiz (yetkisiz) ve vergisizi saymaz; hiç ölçülebilir yoksa null', () => {
    expect(ortalamaKar([T('kayip', { vergisiz: 1000, ...k(90) }), T('iptal', { vergisiz: 1000, ...k(90) }), T('suresi_doldu', { vergisiz: 1000, ...k(90) })])).toBeNull()
    expect(ortalamaKar([T('taslak', { vergisiz: 1000, ...k(null) }), T('taslak', { vergisiz: null, ...k(10) }), T('taslak', { vergisiz: 0, ...k(10) }), T('taslak', { vergisiz: 500, maliyet: null })])).toBeNull()
    expect(ortalamaKar([])).toBeNull()
    expect(ortalamaKar([T('taslak', { vergisiz: 1000, ...k(10) }), T('kayip', { vergisiz: 9000, ...k(80) })])).toBe(10)
  })
  it('negatif kâr (zarar) da ağırlıklanır: 1000 %-10 + 1000 %30 -> %10', () => {
    expect(ortalamaKar([T('taslak', { vergisiz: 1000, ...k(-10) }), T('taslak', { vergisiz: 1000, ...k(30) })])).toBe(10)
  })
  it('kapaliDahil: grup satırı kendi kayıtlarının ortalamasıdır (prototip `ort(L1)` kapalı sütunda da yazar); varsayılan hâlâ kapalıları saymaz', () => {
    const kayip = [T('kayip', { vergisiz: 1000, ...k(20) }), T('kayip', { vergisiz: 1000, ...k(40) })]
    expect(ortalamaKar(kayip, true)).toBe(30)
    expect(ortalamaKar(kayip)).toBeNull()
    expect(ortalamaKar([T('taslak', { vergisiz: 1000, ...k(10) }), T('kayip', { vergisiz: 1000, ...k(30) })], true)).toBe(20)
  })
})

describe('kalemAdi (önizleme ve hızlı bakış: "adet × ad", prototip `nf(miktar) × ad`)', () => {
  it('adet yerel biçimde başa gelir; Türkçe binlik ve ondalık ayracı', () => {
    expect(kalemAdi({ ad: 'Fan Kutusu', adet: 2 }, 'tr-TR')).toBe('2 × Fan Kutusu')
    expect(kalemAdi({ ad: 'Menfez', adet: 1234.5 }, 'tr-TR')).toBe('1.234,5 × Menfez')
    expect(kalemAdi({ ad: 'Menfez', adet: 1234.5 }, 'en-GB')).toBe('1,234.5 × Menfez')
  })
  it('adet sıfır ya da geçersizse yalnız ad (uydurma "0 ×" yazılmaz)', () => {
    expect(kalemAdi({ ad: 'Fan', adet: 0 }, 'tr-TR')).toBe('Fan')
    expect(kalemAdi({ ad: 'Fan', adet: Number.NaN }, 'tr-TR')).toBe('Fan')
  })
})

describe('gorunenDurum / gorunenTeklifler (STS-156: "Süresi doldu" GÖSTERİMDE türetilir, kayıtlı durum değişmez; prototip belge.js sureKontrol)', () => {
  it('gönderilmiş (canlı quoted) ve geçerlilik günü bugünden ÖNCE: suresi_doldu; geçerlilik günü bugünse ya da sonrasıysa gönderildi kalır (gün dahil)', () => {
    expect(gorunenDurum(T('gonderildi', { gecerlilik: '2026-12-25' }), BUGUN)).toBe('suresi_doldu')
    expect(gorunenDurum(T('gonderildi', { gecerlilik: '2026-12-26' }), BUGUN)).toBe('gonderildi')
    expect(gorunenDurum(T('gonderildi', { gecerlilik: '2026-12-27' }), BUGUN)).toBe('gonderildi')
  })
  it('geçerlilik yoksa ya da okunamıyorsa türetilmez (uydurma yok)', () => {
    expect(gorunenDurum(T('gonderildi', { gecerlilik: null }), BUGUN)).toBe('gonderildi')
  })
  it('yalnız gönderildi türetilir: taslak, talep, kabul, siparişe döndü, kayıp, iptal, eski sürüm, gerçek suresi_doldu olduğu gibi kalır', () => {
    for (const d of ['taslak', 'talep', 'onay_bekliyor', 'kabul', 'kismi_siparis', 'siparise_dondu', 'is_emrine_dondu', 'kayip', 'iptal', 'eski_surum'] as const) {
      expect(gorunenDurum(T(d, { gecerlilik: '2026-01-01' }), BUGUN), d).toBe(d)
    }
    expect(gorunenDurum(T('suresi_doldu', { gecerlilik: '2026-12-30' }), BUGUN)).toBe('suresi_doldu')
  })
  it('gün sınırı Europe/Istanbul: UTC 25 Ara 21:30 = İstanbul 26 Ara 00:30, geçerlilik 25 Ara o anda dolmuştur; UTC 25 Ara 20:30 (İstanbul 23:30) henüz dolmamıştır', () => {
    const t = T('gonderildi', { gecerlilik: '2026-12-25' })
    expect(gorunenDurum(t, bugunGunu(new Date('2026-12-24T20:30:00Z')))).toBe('gonderildi')
    expect(gorunenDurum(t, bugunGunu(new Date('2026-12-25T20:30:00Z')))).toBe('gonderildi')
    expect(gorunenDurum(t, bugunGunu(new Date('2026-12-25T21:30:00Z')))).toBe('suresi_doldu')
  })
  it('gorunenTeklifler: yalnız durumu değişen kaydın kopyası yeni durumla döner, sıra ve öteki alanlar aynı, girdi dizisi ve kayıtlar DEĞİŞMEZ (kayıtlı durum yazılmaz)', () => {
    const a = T('gonderildi', { id: 'a', gecerlilik: '2026-12-01' })
    const b = T('gonderildi', { id: 'b', gecerlilik: '2027-01-01' })
    const c = T('taslak', { id: 'c', gecerlilik: '2026-12-01' })
    const girdi = [a, b, c]
    const cikti = gorunenTeklifler(girdi, BUGUN)
    expect(cikti.map((t) => [t.id, t.durum])).toEqual([['a', 'suresi_doldu'], ['b', 'gonderildi'], ['c', 'taslak']])
    expect(a.durum).toBe('gonderildi')
    expect(girdi.map((t) => t.durum)).toEqual(['gonderildi', 'gonderildi', 'taslak'])
    expect(cikti[0]).toEqual({ ...a, durum: 'suresi_doldu' })
    expect(cikti[1]).toBe(b)
    expect(cikti[2]).toBe(c)
  })
  it('türetilmiş durumla yüzeyler birlikte kayar: tekil sayım (iki küme birleşimi, çift sayım yok), kaybedilen, açık değil, cevapsız değil; geçerlilik gecikmesi prototipteki gibi sürer', () => {
    const liste = gorunenTeklifler(
      [T('gonderildi', { gecerlilik: '2026-12-20', gonderim: '2026-12-01T09:00:00Z' }), T('suresi_doldu', { gecerlilik: '2026-12-10' }), T('taslak', { gecerlilik: '2026-12-10' }), T('gonderildi', { gecerlilik: '2027-02-01' })],
      BUGUN,
    )
    const s = hizliSayilari(liste, BUGUN)
    expect([s.suresi, s.kaybedilen, s.acik, s.cevapsiz]).toEqual([3, 2, 2, 0])
    expect(durumSayilari(liste).get('suresi_doldu')).toBe(2)
    expect(durumSayilari(liste).get('gonderildi')).toBe(1)
    // Prototip B.gecikti suresi_doldu'yu dışlamaz (belge.js:115): geçerliliği geçmiş süresi dolan teklif "gecerlilik" gecikmesi taşır, gerçek 'expired' kayıt gibi.
    expect(gecikmeNedeni(liste[0] as TeklifKaydi, BUGUN)).toBe('gecerlilik')
  })
})
