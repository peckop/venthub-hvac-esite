import { describe, expect, it } from 'vitest'

import {
  bosBaslik,
  type EkranBasligi,
  type EkranKalemi,
  ekranHatalari,
  ekranHesabi,
  fiyatlariListedenYenile,
  gecerlilikGunu,
  hataVar,
  kalemleriParaylaCevir,
  kurBul,
  listeFiyatiBelgeParasinda,
  paraBicimle,
  sayiOku,
  taslakIstegi,
} from './belge-taslagi'
import { manuelTaslakAc, TASLAK_EN_COK_KALEM, taslakIsteginiDogrula } from './taslak-yazma'

const URUN = '22222222-2222-4222-8222-222222222222'
const CARI = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const SOR = 'abababab-abab-4bab-8bab-abababababab'
const BUGUN = '2026-12-31'
const KURLAR = { USD: 40, EUR: 50 } as const

const B = (o: Partial<EkranBasligi> = {}): EkranBasligi => ({ ...bosBaslik(BUGUN, SOR), cariId: CARI, ...o })
const K = (o: Partial<EkranKalemi> = {}): EkranKalemi => ({ id: 'k1', urunId: URUN, kod: 'LN-60', ad: 'Lineo 60', stok: 4, miktar: '2', fiyat: '100,50', isk: '0', kdv: '20', listeTL: 100.5, ...o })

describe('bosBaslik', () => {
  it('prototip boş hâli: satış, 30 gün sonrası geçerlilik, TL, sorumlu çağıran; cari ve bağlı seçiciler boş', () => {
    expect(bosBaslik(BUGUN, SOR)).toEqual({ cariId: '', yetkiliId: '', projeId: '', yerId: '', tur: 'satis', gecerlilik: '30.01.2027', para: 'TRY', sorumluId: SOR })
  })
})

describe('sayiOku', () => {
  it('nokta ve virgülü ondalık sayar; belirsiz yazıyı reddeder', () => {
    expect(sayiOku('1234,5')).toBe(1234.5)
    expect(sayiOku(' 7.25 ')).toBe(7.25)
    expect(sayiOku('')).toBeNull()
    expect(sayiOku('1.234,5')).toBeNull()
    expect(sayiOku('-3')).toBeNull()
    expect(sayiOku('abc')).toBeNull()
    expect(sayiOku('1e3')).toBeNull()
  })
})

describe('ekranHesabi (EK-3: hesap lib/alan/belge.ts’ten)', () => {
  it('satır net, KDV oranına göre kırılım ve genel toplam kuruş doğrulukla çıkar', () => {
    const h = ekranHesabi([K(), K({ id: 'k2', miktar: '1', fiyat: '10', kdv: '10' })])
    expect(h.satirlar).toEqual({ k1: 20100, k2: 1000 })
    expect(h.toplam.net).toBe(21100)
    expect(h.toplam.kdv).toBe(4020 + 100)
    expect(h.toplam.kdvOran).toEqual({ '20': 4020, '10': 100 })
    expect(h.toplam.genel).toBe(21100 + 4120)
    expect(h.toplam.iskonto).toBe(0)
  })
  it('iskonto sütunu hesaba girer (görüntü): %10 iskonto satır netini düşürür', () => {
    const h = ekranHesabi([K({ miktar: '1', fiyat: '200', isk: '10' })])
    expect(h.satirlar).toEqual({ k1: 18000 })
    expect(h.toplam.iskonto).toBe(2000)
  })
  it('geçersiz sayı 0 sayılır, çökmez', () => {
    expect(ekranHesabi([K({ miktar: 'x', fiyat: '' })]).toplam.genel).toBe(0)
    expect(ekranHesabi([]).toplam.genel).toBe(0)
  })
})

describe('paraBicimle', () => {
  it('kuruşu TL biçimine çevirir; bilinmeyen para kodunda düşer', () => {
    expect(paraBicimle(123450, 'TRY').replace(/\s/g, ' ')).toMatch(/1\.234,50/)
    expect(paraBicimle(100, 'ZZ')).toContain('1,00')
  })
})

describe('kur ve para çevirimi', () => {
  it('kurBul: TRY 1, USD/EUR tablodan, kuru olmayan ya da bilinmeyen null', () => {
    expect(kurBul('TRY', KURLAR)).toBe(1)
    expect(kurBul('USD', KURLAR)).toBe(40)
    expect(kurBul('USD', { USD: null, EUR: 50 })).toBeNull()
    expect(kurBul('GBP', KURLAR)).toBeNull()
  })
  it('liste fiyatı TL → belge parası: 2 ondalık; fiyat ya da kur yoksa null', () => {
    expect(listeFiyatiBelgeParasinda(1000, 'TRY', KURLAR)).toBe(1000)
    expect(listeFiyatiBelgeParasinda(1000, 'USD', KURLAR)).toBe(25)
    expect(listeFiyatiBelgeParasinda(100, 'EUR', KURLAR)).toBe(2)
    expect(listeFiyatiBelgeParasinda(100, 'USD', { USD: 43.33, EUR: 50 })).toBe(2.31)
    expect(listeFiyatiBelgeParasinda(null, 'USD', KURLAR)).toBeNull()
    expect(listeFiyatiBelgeParasinda(100, 'USD', { USD: null, EUR: null })).toBeNull()
  })
  it('para değişince fiyatlar TL değeri korunarak çevrilir; boş ve bozuk fiyat dokunulmaz; kuru olmayan paraya geçilmez', () => {
    const k = [K({ fiyat: '1000' }), K({ id: 'k2', fiyat: '' }), K({ id: 'k3', fiyat: 'abc' })]
    const usd = kalemleriParaylaCevir(k, 'TRY', 'USD', KURLAR)
    expect(usd.map((x) => x.fiyat)).toEqual(['25', '', 'abc'])
    expect(kalemleriParaylaCevir(usd, 'USD', 'EUR', KURLAR)[0]?.fiyat).toBe('20')
    expect(kalemleriParaylaCevir(usd, 'USD', 'TRY', KURLAR)[0]?.fiyat).toBe('1000')
    expect(kalemleriParaylaCevir(k, 'TRY', 'GBP', KURLAR)).toBe(k)
  })
})

describe('gecerlilikGunu', () => {
  it('yazıyı ISO ve teklif tarihinden gün sayısına çevirir; bozuk yazı null', () => {
    expect(gecerlilikGunu('30.01.2027', BUGUN)).toEqual({ iso: '2027-01-30', gun: 30 })
    expect(gecerlilikGunu('31.12.2026', BUGUN)).toEqual({ iso: '2026-12-31', gun: 0 })
    expect(gecerlilikGunu('abc', BUGUN)).toEqual({ iso: null, gun: null })
  })
})

describe('ekranHatalari', () => {
  it('geçerli ekranda hata yoktur', () => {
    expect(hataVar(ekranHatalari(B(), [K()], BUGUN))).toBe(false)
  })
  it('cari seçilmemişse zorunlu; sorumlu boşsa zorunlu', () => {
    expect(ekranHatalari(B({ cariId: '', sorumluId: '' }), [K()], BUGUN).baslik).toEqual({ cari: 'zorunlu', sorumlu: 'zorunlu' })
  })
  it('geçerlilik: boş zorunlu; bozuk, geçmiş (0 ve eksi gün) ve 365 üstü geçersiz; sınır günler (1 ve 365) geçerli', () => {
    expect(ekranHatalari(B({ gecerlilik: '' }), [K()], BUGUN).baslik.gecerlilik).toBe('zorunlu')
    for (const kotu of ['abc', '31.12.2026', '30.12.2026', '01.01.2028']) expect(ekranHatalari(B({ gecerlilik: kotu }), [K()], BUGUN).baslik.gecerlilik, kotu).toBe('gecersiz')
    for (const iyi of ['01.01.2027', '31.12.2027']) expect(ekranHatalari(B({ gecerlilik: iyi }), [K()], BUGUN).baslik.gecerlilik, iyi).toBeUndefined()
  })
  it('para kapalı kümede', () => {
    expect(ekranHatalari(B({ para: 'GBP' }), [K()], BUGUN).baslik.para).toBe('gecersiz')
  })
  it('kalem sınırları işlevle aynı: adet tamsayı 1..9999, fiyat ≤2 ondalık, KDV 0..100', () => {
    const h = (o: Partial<EkranKalemi>) => ekranHatalari(B(), [K(o)], BUGUN).kalemler.k1
    expect(h({ miktar: '0' })).toEqual({ miktar: 'gecersiz' })
    expect(h({ miktar: '1,5' })).toEqual({ miktar: 'gecersiz' })
    expect(h({ miktar: '10000' })).toEqual({ miktar: 'gecersiz' })
    expect(h({ fiyat: '1,005' })).toEqual({ fiyat: 'gecersiz' })
    expect(h({ fiyat: '' })).toEqual({ fiyat: 'zorunlu' })
    expect(h({ kdv: '101' })).toEqual({ kdv: 'gecersiz' })
  })
  it('iskonto: 0 ve boş geçerli; 0\'dan büyük "iskonto" (taslağa yazılamaz); 100 üstü ve bozuk "gecersiz"', () => {
    const h = (isk: string) => ekranHatalari(B(), [K({ isk })], BUGUN).kalemler.k1
    expect(h('0')).toBeUndefined()
    expect(h('')).toBeUndefined()
    expect(h('10')).toEqual({ isk: 'iskonto' })
    expect(h('0,5')).toEqual({ isk: 'iskonto' })
    expect(h('101')).toEqual({ isk: 'gecersiz' })
    expect(h('abc')).toEqual({ isk: 'gecersiz' })
  })
  it('kalemsiz ve çok kalemli ekran ayrı işaretlenir', () => {
    expect(ekranHatalari(B(), [], BUGUN).kalemSayisi).toBe('bos')
    const cok = Array.from({ length: TASLAK_EN_COK_KALEM + 1 }, (_, i) => K({ id: `k${i}` }))
    expect(ekranHatalari(B(), cok, BUGUN).kalemSayisi).toBe('cok')
  })
})

describe('taslakIstegi', () => {
  it('hatalı ekranda null verir; iskontolu ekranda da null (0\'dan büyük iskonto kaydedilmeye çalışılmaz)', () => {
    expect(taslakIstegi(B({ cariId: '' }), [K()], BUGUN)).toBeNull()
    expect(taslakIstegi(B(), [K({ isk: '5' })], BUGUN)).toBeNull()
  })
  it('geçerli ekranda çekirdeğin doğruladığı istek çıkar (bağlı seçiciler yalnız doluysa; contact_* yok)', () => {
    const istek = taslakIstegi(B({ tur: 'bakim', para: 'USD', gecerlilik: '07.01.2027', yetkiliId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', projeId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }), [K()], BUGUN)
    expect(istek).toEqual({
      cari_id: CARI, yetkili_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', proje_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', teklif_turu: 'bakim', gecerlilik_gun: 7, currency: 'USD', sorumlu_id: SOR,
      kalemler: [{ product_id: URUN, qty: 2, unit_price: 100.5, tax_rate: 20 }],
    })
    expect(taslakIsteginiDogrula(istek)).not.toBeNull()
    const yalin = taslakIstegi(B(), [K()], BUGUN)
    expect(yalin).not.toHaveProperty('yetkili_id')
    expect(yalin).not.toHaveProperty('yer_id')
    expect(JSON.stringify(yalin)).not.toMatch(/contact_/)
  })
  it('ekranın kabul ettiği her girdiyi çekirdek de kabul eder (iki taraf sınırda ayrışmaz)', () => {
    for (const k of [K({ miktar: '9999' }), K({ fiyat: '0' }), K({ fiyat: '9999999999,99' }), K({ kdv: '0' }), K({ kdv: '100' }), K({ isk: '0' }), K({ isk: '' })]) {
      const istek = taslakIstegi(B(), [k], BUGUN)
      expect(istek).not.toBeNull()
      expect(taslakIsteginiDogrula(istek)).not.toBeNull()
    }
    for (const g of ['01.01.2027', '31.12.2027']) {
      const istek = taslakIstegi(B({ gecerlilik: g }), [K()], BUGUN)
      expect(taslakIsteginiDogrula(istek), g).not.toBeNull()
    }
  })
  it('ekranın reddettiği geçerlilik sınırları çekirdekte de reddedilir (aynı sabit)', () => {
    expect(taslakIsteginiDogrula({ ...taslakIstegi(B(), [K()], BUGUN), gecerlilik_gun: 366 })).toBeNull()
    expect(taslakIsteginiDogrula({ ...taslakIstegi(B(), [K()], BUGUN), gecerlilik_gun: 0 })).toBeNull()
  })
  it('çekirdek RPC’yi çağırır ve kimliği döner', async () => {
    const istek = taslakIstegi(B(), [K()], BUGUN)
    const rpc = async () => ({ data: '33333333-3333-4333-8333-333333333333', error: null })
    expect(await manuelTaslakAc({ rpc }, istek)).toEqual({ ok: true, id: '33333333-3333-4333-8333-333333333333' })
  })
})

describe('fiyatlariListedenYenile (STS-172)', () => {
  const U2 = '99999999-9999-4999-8999-999999999999'
  it('TRY belgede kalem güncel liste fiyatıyla yenilenir; miktar, KDV, iskonto korunur; listeTL güncellenir', () => {
    const r = fiyatlariListedenYenile([K({ id: 'a', fiyat: '1', listeTL: 1, miktar: '3', kdv: '10' })], { [URUN]: 250 }, 'TRY', KURLAR)
    expect(r.yenilenen).toBe(1)
    expect(r.fiyatsiz).toBe(0)
    expect(r.kalemler[0]).toMatchObject({ id: 'a', fiyat: '250', listeTL: 250, miktar: '3', kdv: '10', isk: '0' })
  })

  it('belge parası USD ise TL fiyat kurla çevrilir (2 ondalık, tek yuvarlama)', () => {
    const r = fiyatlariListedenYenile([K()], { [URUN]: 1000 }, 'USD', { USD: 40, EUR: null })
    expect(r.kalemler[0]?.fiyat).toBe('25')
    const r2 = fiyatlariListedenYenile([K()], { [URUN]: 100 }, 'USD', { USD: 33, EUR: null })
    expect(r2.kalemler[0]?.fiyat).toBe('3.03')
  })

  it('liste fiyatı olmayan ürünün mevcut (elle yazılmış) fiyatı KORUNUR, 0 yazılmaz ve fiyatsız sayılır; fiyatı olan yanındaki satır yenilenir', () => {
    const girdi = [K({ id: 'a', fiyat: '77,5', listeTL: null }), K({ id: 'b', urunId: U2, fiyat: '5', listeTL: 5 }), K({ id: 'c', fiyat: '9' })]
    const r = fiyatlariListedenYenile(girdi, { [URUN]: 120 }, 'TRY', KURLAR)
    expect(r.yenilenen).toBe(2)
    expect(r.fiyatsiz).toBe(1)
    expect(r.kalemler.map((k) => k.fiyat)).toEqual(['120', '5', '120'])
    expect(r.kalemler[1]).toBe(girdi[1])
  })

  it('belge parasının kuru yoksa kalem aynen kalır (fiyatsız sayılır); girdi dizisi değişmez', () => {
    const girdi = [K()]
    const r = fiyatlariListedenYenile(girdi, { [URUN]: 100 }, 'EUR', { USD: 40, EUR: null })
    expect(r.yenilenen).toBe(0)
    expect(r.fiyatsiz).toBe(1)
    expect(r.kalemler[0]).toBe(girdi[0])
  })

  it('boş harita ve boş kalem listesi güvenli', () => {
    expect(fiyatlariListedenYenile([], { [URUN]: 1 }, 'TRY', KURLAR)).toEqual({ kalemler: [], yenilenen: 0, fiyatsiz: 0 })
    expect(fiyatlariListedenYenile([K()], {}, 'TRY', KURLAR)).toMatchObject({ yenilenen: 0, fiyatsiz: 1 })
  })
})
