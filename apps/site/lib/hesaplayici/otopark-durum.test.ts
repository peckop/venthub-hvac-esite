// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { hatalar, hesapDurur, egzozKanali, otoparkAdresDurumu, otoparkIndirge, OTOPARK_BAS, toplamAlan, type OtoparkAlani, type OtoparkDurumu, type OtoparkEylemi } from './otopark-durum'

/** TSR-332 sayfa durumu: sınırlar (HS3-229), elle yerleşim ve geri alma (HS3-169), toplam alan (HS3-242), adres parametreleri (HS3-205, HS3-206). */
const uygula = (d: OtoparkDurumu, ...E: OtoparkEylemi[]): OtoparkDurumu => E.reduce(otoparkIndirge, d)
const yaz = (alan: OtoparkAlani, deger: string): OtoparkEylemi => ({ t: 'yaz', alan, deger })
const ELLE = [{ x: 10, y: 10, yon: 0 as const }]
const L = uygula(OTOPARK_BAS, { t: 'sekil', sekil: 'l' })

describe('kutu sınırları (HS3-229)', () => {
  const ust: ReadonlyArray<readonly [OtoparkAlani, number]> = [['w', 150], ['b', 100], ['h', 8], ['kolon', 20], ['c', 100000], ['pay', 100], ['kanalEn', 6], ['kanalBoy', 6], ['hat', 200], ['dirsek', 20], ['k1', 34], ['k2', 66]]
  it.each(ust)('%s: üst sınır %d geçerli, bir fazlası hata; boş, eksi ve harf alt sınır hatası', (alan, sinir) => {
    const d = (v: string) => hatalar(uygula(L, yaz(alan, v)))[alan]
    expect(d(String(sinir))).toBeUndefined()
    expect(d(String(sinir + 1))).toEqual({ tur: 'ust', sinir })
    for (const v of ['', '-5', 'abc', '12abc']) expect(d(v)?.tur, v).toBe('alt')
    if (!['c', 'hat', 'dirsek'].includes(alan)) expect(d('0')?.tur).toBe('alt')
  })
  it('virgül ve nokta aynı sayı; dikdörtgende kol kutuları denetlenmez', () => {
    expect(uygula(OTOPARK_BAS, yaz('h', '2,7')).kat.H).toBe(2.7)
    expect(hatalar(uygula(OTOPARK_BAS, yaz('k1', '999')))).toEqual({})
  })
  it('kol sınırı güncel kenara bağlı: B 24 olunca k1 en çok 18', () => {
    expect(hatalar(uygula(L, yaz('b', '20'))).k1).toEqual({ tur: 'ust', sinir: 14 })
  })
  it('hata hesabı durdurur, son geçerli kat ve elle yerleşim durur; düzelince geri gelir (HS3-120)', () => {
    const elle = uygula(OTOPARK_BAS, { t: 'fanlar', fanlar: ELLE }), bozuk = uygula(elle, yaz('w', ''))
    expect(hesapDurur(hatalar(bozuk))).toBe(true)
    expect([bozuk.kat.W, bozuk.elle]).toEqual([72, ELLE])
    const duzgun = uygula(bozuk, yaz('w', '72'))
    expect([hesapDurur(hatalar(duzgun)), duzgun.elle, duzgun.geri]).toEqual([false, ELLE, null])
  })
})

describe('ölçü değişimi ve geri alma (HS3-169)', () => {
  it('ölçü değişince elle yerleşim silinir, geri al bir adımda eskiye döner', () => {
    const elle = uygula(OTOPARK_BAS, { t: 'fanlar', fanlar: ELLE }), yeni = uygula(elle, yaz('w', '8'), yaz('w', '80'))
    expect([yeni.kat.W, yeni.elle, yeni.geri === null]).toEqual([80, null, false])
    const geri = uygula(yeni, { t: 'geri' })
    expect([geri.kat.W, geri.yazi.w, geri.elle, geri.geri]).toEqual([72, '72', ELLE, null])
  })
  it('otomatik yerleşimde ileti yok; rampa ve kolon aralığı yerleşimi bozmaz', () => {
    expect(uygula(OTOPARK_BAS, yaz('w', '80')).geri).toBeNull()
    const d = uygula(OTOPARK_BAS, { t: 'fanlar', fanlar: ELLE }, { t: 'rampa', rampa: 'gu' }, yaz('kolon', '6'))
    expect([d.elle, d.geri, d.kat.rampa, d.kat.kolon]).toEqual([ELLE, null, 'gu', 6])
  })
  it('şekil değişince şaftlar başlangıç yerine döner, kol eni sınıra sığar', () => {
    const d = uygula(OTOPARK_BAS, { t: 'saft', hangi: 'taze', x: 30, y: 30 }, yaz('b', '16'), { t: 'sekil', sekil: 'l' })
    expect(d.yazi.k1).toBe('10')
    expect(d.kat).toMatchObject({ sekil: 'l', k1: 10, B: 16 })
    expect(d.saft).toEqual({ taze: { x: 13, y: 2 }, egzoz: { x: 70, y: 11 } })
  })
  it('model seçimi ve kip elle yerleşimi korur (HS3-170)', () => {
    expect(uygula(OTOPARK_BAS, { t: 'fanlar', fanlar: ELLE }, { t: 'model', sku: 'x' }, { t: 'kip', kip: 'yangin' }).elle).toEqual(ELLE)
  })
})

describe('toplam otopark alanı (HS3-242)', () => {
  const oku = (d: OtoparkDurumu) => toplamAlan(d, hatalar(d))
  it('yazılana dek katı izler; yazılınca yalnız kendisi değişir', () => {
    expect(oku(OTOPARK_BAS)).toBe(2880)
    expect(oku(uygula(OTOPARK_BAS, yaz('w', '50')))).toBe(2000)
    const d = uygula(OTOPARK_BAS, { t: 'toplam', deger: '9000' })
    expect([oku(d), d.kat, d.trafik]).toEqual([9000, OTOPARK_BAS.kat, OTOPARK_BAS.trafik])
  })
  it('kat alanından küçük, boş, harf ya da 1.000.000 üstü: alan yok, hesap sürer', () => {
    for (const deger of ['2879', '', 'abc', '1000001']) {
      const d = uygula(OTOPARK_BAS, { t: 'toplam', deger })
      expect(oku(d), deger).toBeNull()
      expect(hesapDurur(hatalar(d))).toBe(false)
    }
  })
})

describe('adres parametreleri (HS3-205, HS3-206)', () => {
  it('geçerli değerler kata işlenir', () => {
    const d = otoparkAdresDurumu('?sekil=l&w=80&b=50&k1=20&k2=30&h=2.8&kolon=7.5&rampa=gu&toplam=9000&kap=250&pay=15&mevsim=kis&kip=yangin&model=ABC&detay=1&utm_source=x')
    expect(d.kat).toEqual({ sekil: 'l', W: 80, B: 50, k1: 20, k2: 30, H: 2.8, kolon: 7.5, rampa: 'gu' })
    expect([d.trafik, d.toplam, d.kip, d.sku, d.detay, d.trafikElle]).toEqual([{ kapasite: 250, pay: 15, mevsim: 'kis' }, '9000', 'yangin', 'ABC', true, true])
  })
  it('sınır dışı değer kutuya yazılır ve hata verir, kat başlangıçta kalır; tanınmayan yok sayılır', () => {
    const d = otoparkAdresDurumu('?w=900&rampa=xx&kip=zz&sekil=daire')
    expect([d.yazi.w, d.kat.W, d.rampa, d.kip, d.sekil]).toEqual(['900', 72, 'sa', 'gunluk', 'dik'])
    expect(hatalar(d).w).toEqual({ tur: 'ust', sinir: 150 })
    expect(otoparkAdresDurumu('')).toEqual(OTOPARK_BAS)
    expect(otoparkAdresDurumu('?mevsim=bahar&trafik=300').trafik).toEqual(OTOPARK_BAS.trafik)
  })
})

describe('hareket payı ve mevsim (TSR-340)', () => {
  it('hazır değer kapasitenin %20’si, yaz; pay %3 altında, boş ya da %100 üstünde hesabı durdurur, son geçerli değer kalır', () => {
    expect(OTOPARK_BAS.trafik).toEqual({ kapasite: 100, pay: 20, mevsim: 'yaz' })
    for (const v of ['', '0', '2,9', '101']) {
      const d = uygula(OTOPARK_BAS, yaz('pay', v))
      expect([hesapDurur(hatalar(d)), d.trafik.pay], v).toEqual([true, 20])
    }
    expect(uygula(OTOPARK_BAS, yaz('pay', '')).yazi.pay).toBe('')
  })
  it('mevsim değişimi kapasiteyi, payı ve elle yerleşimi korur; kapasite örnek notu yalnız kapasite yazılınca kalkar', () => {
    const d = uygula(OTOPARK_BAS, { t: 'fanlar', fanlar: ELLE }, yaz('pay', '12'), { t: 'mevsim', mevsim: 'kis' })
    expect([d.trafik, d.elle, d.trafikElle]).toEqual([{ kapasite: 100, pay: 12, mevsim: 'kis' }, ELLE, false])
    expect(uygula(d, yaz('c', '80'))).toMatchObject({ trafik: { kapasite: 80, pay: 12, mevsim: 'kis' }, trafikElle: true })
  })
})

it('egzoz kanalı: kutulardan biri hatalıysa null, hesap sürer', () => {
  expect(egzozKanali(OTOPARK_BAS, {})).toEqual({ en: 2, boy: 1.5, hat: 20, dirsek: 2 })
  const d = uygula(OTOPARK_BAS, yaz('kanalEn', '7'))
  expect(egzozKanali(d, hatalar(d))).toBeNull()
  expect(hesapDurur(hatalar(d))).toBe(false)
})
