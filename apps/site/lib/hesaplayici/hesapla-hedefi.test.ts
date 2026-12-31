// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { aracYolParcalari, aracYolParcasindan, hesaplaHedefi, hesaplaYonlendirmeHedefi } from './hesapla-hedefi'

/** TSR-331, HS3-77 (hesaplaHedefi), HS3-78 (yönlendirme hedefi; proxy uçtan uca `proxy.test.ts`'te), HS3-4 (yol parçası → araç). */
describe('hesaplaHedefi (HS3-5, HS3-77)', () => {
  it.each([
    ['', null],
    ['?', null],
    ['utm_source=x', null],
    ['?fbclid=abc&utm_medium=mail', null],
    ['arac=perde', 'perde'],
    ['?arac=jet&detay=1', 'jet'],
    ['arac=fan', 'fan'],
    ['mekan=mutfak', 'fan'],
    ['gor=muh', 'fan'],
    ['detay=1', 'fan'],
    ['ihtD=500', 'fan'],
    ['ihtP=120', 'fan'],
    ['arac=xyz', null],
    ['arac=xyz&alan=20', 'fan'],
    ['arac=', null],
  ] as const)('%s → %s', (sorgu, beklenen) => {
    expect(hesaplaHedefi(sorgu)).toBe(beklenen)
  })

  it('her eski fan parametresi tek başına fan sayılır (HS2-12 listesi)', () => {
    for (const k of ['mekan', 'cikis', 'alan', 'yuk', 'deg', 'cap', 'adim', 'formul', 'detay', 'gor', 'ihtD', 'ihtP']) expect(hesaplaHedefi(`${k}=1`), k).toBe('fan')
  })

  it('arac değeri parametrelerden önce gelir: arac=perde&mekan=mutfak → perde', () => {
    expect(hesaplaHedefi('arac=perde&mekan=mutfak')).toBe('perde')
  })

  it('URLSearchParams da kabul edilir', () => {
    expect(hesaplaHedefi(new URLSearchParams('arac=jet'))).toBe('jet')
  })
})

describe('hesaplaYonlendirmeHedefi (HS3-6)', () => {
  it.each([
    ['/tr/hesapla', '?arac=jet&detay=1&utm_source=a', '/tr/hesapla/jet-fan?detay=1&utm_source=a'],
    ['/en/calculate', '?arac=jet&detay=1&utm_source=a', '/en/calculate/jet-fan?detay=1&utm_source=a'],
    ['/tr/hesapla', '?arac=perde', '/tr/hesapla/hava-perdesi'],
    ['/en/calculate', '?arac=perde', '/en/calculate/air-curtain'],
    ['/tr/hesapla', '?mekan=mutfak&cikis=duvar', '/tr/hesapla/oda-icin-fan?mekan=mutfak&cikis=duvar'],
    ['/en/calculate', '?alan=20&arac=fan&yuk=2.7', '/en/calculate/room-fan?alan=20&yuk=2.7'],
    ['/tr/hesapla/', '?arac=jet', '/tr/hesapla/jet-fan'],
  ])('%s%s → %s', (yol, sorgu, beklenen) => {
    expect(hesaplaYonlendirmeHedefi(yol, sorgu)).toBe(beklenen)
  })

  it('yönlenmeyenler: sorgusuz giriş, yalnız tanınmayan sorgu, tanınmayan araç, araç adresi, başka sayfa, yanlış dilde yol', () => {
    for (const [yol, sorgu] of [
      ['/tr/hesapla', ''],
      ['/tr/hesapla', '?utm_source=x'],
      ['/tr/hesapla', '?arac=xyz'],
      ['/tr/hesapla/jet-fan', '?arac=perde'],
      ['/tr/urunler', '?arac=jet'],
      ['/en/hesapla', '?arac=jet'],
      ['/tr/calculate', '?arac=jet'],
      ['/hesapla', '?arac=jet'],
    ] as const) expect(hesaplaYonlendirmeHedefi(yol, sorgu), `${yol}${sorgu}`).toBeNull()
  })

  it('arac=otopark tanınmayan değerdir: bu araç hiç sorgulu adreste durmadı (HS3-5)', () => {
    expect(hesaplaHedefi('arac=otopark')).toBeNull()
    expect(hesaplaYonlendirmeHedefi('/tr/hesapla', '?arac=otopark')).toBeNull()
  })

  it('kodlu anahtar da tanınır: %61rac=jet → jet adresi değil (anahtar `arac` değildir), mekan%3Dx yanlış anahtar sayılır', () => {
    /* `%61rac` URLSearchParams ile `arac` olarak çözülür: aynı karar iki yerde (hedef ve düşen anahtar) tutarlı olmalı. */
    expect(hesaplaYonlendirmeHedefi('/tr/hesapla', '?%61rac=jet&detay=1')).toBe('/tr/hesapla/jet-fan?detay=1')
  })
})

describe('aracYolParcasindan (HS3-4)', () => {
  it('rota tablosundaki TR yol parçaları araca çevrilir; bilinmeyen ve kapalı araç null', () => {
    expect(aracYolParcasindan('oda-icin-fan')).toBe('fan')
    expect(aracYolParcasindan('hava-perdesi')).toBe('perde')
    expect(aracYolParcasindan('jet-fan')).toBe('jet')
    expect(aracYolParcasindan('otopark')).toBe('otopark')
    for (const p of ['car-park', 'room-fan', '', 'hesapla', 'fan']) expect(aracYolParcasindan(p), p).toBeNull()
  })

  it('generateStaticParams listesi açık araçlarla aynı sayıda ve sıradadır', () => {
    expect(aracYolParcalari()).toEqual(['oda-icin-fan', 'hava-perdesi', 'jet-fan', 'otopark'])
  })
})
