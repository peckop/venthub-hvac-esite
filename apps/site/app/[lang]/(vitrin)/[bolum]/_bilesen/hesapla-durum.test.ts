import { describe, expect, it } from 'vitest'
import { ihtiyac } from '@/lib/hesaplayici/fan-secim'
import { secGirdisiOku, secSorguDizgisi } from '@/lib/hesaplayici/hesapla-sec'
import { alanYaz, adresDurumu, BAS, capBasla, dakikaOndalik, fanSinirAsimi, fanSorgusu, hatGuncelle, mekanDegistir, olcuBasla, zenginParcala } from './hesapla-durum'

/**
 * Hesapla durum modülü (TSR-311 dilim 2b; HS2-11, HS2-12, HS2-22, HS2-23). Beklenen değerler şartnameden ve elle hesaptan gelir:
 * varsayılan oda 20 m² × 2,7 m × saatte 6 değişim = 324 m³/h (fan-secim 5'in katına yuvarlar: 325).
 */
describe('mekanDegistir (HS2-22)', () => {
  it('banyo ve mutfak kaynaklı debiye geçer; seçili model, tür ve hat debisi sıfırlanır', () => {
    const x = { ...BAS, sec: 'SKU-1', tur: 'kanal-fani', hDebi: '400' }
    for (const m of ['banyo', 'mutfak'] as const) {
      const o = mekanDegistir(x, m)
      expect(o).toMatchObject({ mekan: m, yontem: 'kaynak', sec: null, tur: null, hDebi: '' })
    }
  })

  it('ev ve depoda alan boş kalır (hazır sayı yok), depoda tavan da; evde değişim 0,5', () => {
    expect(mekanDegistir(BAS, 'ev')).toMatchObject({ alan: '', yuk: '2.7', deg: '0.5', yontem: 'degisim' })
    expect(mekanDegistir(BAS, 'depo')).toMatchObject({ alan: '', yuk: '', yontem: 'degisim' })
  })

  it('elle girilen alan ve tavan mekân değişince korunur', () => {
    const x = { ...BAS, alan: '12', yuk: '3.1', elle: { alan: true, yuk: true } }
    expect(mekanDegistir(x, 'depo')).toMatchObject({ alan: '12', yuk: '3.1' })
    expect(mekanDegistir(x, 'banyo')).toMatchObject({ alan: '12', yuk: '3.1' })
  })

  it('evden çıkınca mekânın kendi değişim sayısı atılır, elle girilen değişim korunur', () => {
    const ev = mekanDegistir(BAS, 'ev')
    expect(mekanDegistir(ev, 'oda').deg).toBe('6')
    expect(mekanDegistir({ ...ev, deg: '4' }, 'oda').deg).toBe('4')
  })

  it('kanal çapı elle değişmediyse mekâna göre başlar, değiştiyse korunur', () => {
    const cap = (x: typeof BAS) => x.hatlar.kanal.find((r) => r.tip === 'yuvarlak')?.cap
    const elle = { ...BAS, elle: { cap: true } }
    expect(cap(mekanDegistir(elle, 'banyo'))).toBe(cap(elle))
    expect(cap(mekanDegistir(BAS, 'banyo'))).toBe(capBasla({ ...BAS, mekan: 'banyo' }).hatlar?.kanal.find((r) => r.tip === 'yuvarlak')?.cap)
  })

  it('girdiyi değiştirmez', () => {
    const once = JSON.stringify(BAS)
    mekanDegistir(BAS, 'mutfak')
    expect(JSON.stringify(BAS)).toBe(once)
  })
})

describe('olcuBasla ve capBasla', () => {
  it('elle işaretli alana dokunmaz', () => {
    expect(olcuBasla({ mekan: 'depo', elle: { alan: true, yuk: true } })).toEqual({})
    expect(capBasla({ ...BAS, elle: { cap: true } })).toEqual({})
  })
})

describe('adresDurumu (HS2-12)', () => {
  it('boş adres başlangıç durumunu verir', () => {
    expect(adresDurumu('')).toEqual(BAS)
  })

  it('bilinen parametreleri okur; okunan ölçüler "elle girildi" sayılır', () => {
    const o = adresDurumu('?detay=1&mekan=banyo&cikis=duvar&alan=8&yuk=2.5&deg=10&adim=2&formul=1')
    expect(o).toMatchObject({ arac: 'fan', detay: true, mekan: 'banyo', cikis: 'duvar', alan: '8', yuk: '2.5', deg: '10', adim: 2, formul: true, yontem: 'kaynak' })
    expect(o.elle).toMatchObject({ alan: true, yuk: true, deg: true })
  })

  it('araç adresten OKUNMAZ (TSR-331, HS3-3): ?arac=jet durumu değiştirmez, araç yoldan gelir', () => {
    expect(adresDurumu('?arac=jet&detay=1')).toMatchObject({ arac: 'fan', detay: true })
  })

  it('TSR-330: sınırdaki adres değeri (100.000 m²) geçerli; aşan değer KIRPILMAZ, durumda aynen kalır ve ihtiyaç hesabına girmez', () => {
    const tam = adresDurumu('?alan=100000&yuk=100&deg=1000')
    expect(tam).toMatchObject({ alan: '100000', yuk: '100', deg: '1000' })
    expect(ihtiyac(tam).HQ).toBe(100000 * 100 * 1000)
    const asan = adresDurumu('?alan=100001&yuk=2,7&deg=6')
    expect(asan.alan).toBe('100001')
    expect(asan.elle.alan).toBe(true)
    expect(ihtiyac(asan).HQ).toBeNull()
    expect(fanSorgusu(asan, 'tr')).toBeNull()
    const e9 = adresDurumu('?alan=1e9')
    expect(e9.alan).toBe('1e9')
    expect(ihtiyac(e9).Qo).toBeNull()
    expect(ihtiyac(adresDurumu('?yuk=100.01')).HQ).toBeNull()
    expect(ihtiyac(adresDurumu('?deg=1001')).HQ).toBeNull()
  })

  it('detay=1 ve eski gor=muh "Detaylı seçim"i açık getirir; detay=0, gor=sade ve bozuk değer açmaz (TSR-325)', () => {
    expect(adresDurumu('?detay=1').detay).toBe(true)
    expect(adresDurumu('?gor=muh').detay).toBe(true)
    expect(adresDurumu('?detay=0').detay).toBe(false)
    expect(adresDurumu('?gor=sade').detay).toBe(false)
    expect(adresDurumu('?detay=evet').detay).toBe(false)
    expect(BAS.detay).toBe(false)
  })

  it('bilinmeyen ya da bozuk değer yok sayılır (adres çubuğundan gelir)', () => {
    const o = adresDurumu('?arac=kazan&gor=x&detay=2&mekan=uzay&cikis=tavan&adim=7&cap=abc')
    expect(o).toEqual(BAS)
    expect(adresDurumu('?adim=1.5')).toEqual(BAS)
    expect(adresDurumu('?adim=-1')).toEqual(BAS)
    expect(adresDurumu('?adim=3')).toEqual(BAS)
  })

  it('adim=0 geçerlidir (hiçbir adım açık değil)', () => {
    expect(adresDurumu('?adim=0').adim).toBe(0)
  })

  it('cap yalnız katalog çaplarını kabul eder ve seçili çıkışın yuvarlak satırına yazılır', () => {
    const o = adresDurumu('?cap=160')
    expect(o.hatlar.kanal.find((r) => r.tip === 'yuvarlak')?.cap).toBe('160')
    expect(o.elle.cap).toBe(true)
    const dar = adresDurumu('?cap=161')
    expect(dar.hatlar.kanal.find((r) => r.tip === 'yuvarlak')?.cap).toBe('200')
    expect(dar.elle.cap).toBeUndefined()
  })

  it('verilen tabanı değiştirmez', () => {
    const once = JSON.stringify(BAS)
    adresDurumu('?cap=160&alan=9&mekan=mutfak')
    expect(JSON.stringify(BAS)).toBe(once)
  })
})

describe('fanSorgusu (HS2-5, HS2-33)', () => {
  it('varsayılan oda: 325 m³/h, kanal Ø200, daha dar çaplar büyükten küçüğe ve basınç artarak', () => {
    const s = fanSorgusu(BAS, 'tr')
    expect(s).not.toBeNull()
    if (!s) return
    expect(s).toMatchObject({ dil: 'tr', q: 325, cikis: 'kanal', cap: 200, tur: null, kul: 'yasam-calisma-alani' })
    expect(s.p).toBeGreaterThan(0)
    expect(s.alt.length).toBeGreaterThan(0)
    let onceki = { cap: 200, p: s.p }
    for (const a of s.alt) {
      expect(a.cap).toBeLessThan(onceki.cap)
      expect(a.p).toBeGreaterThan(onceki.p)
      onceki = a
    }
  })

  it('fan olmayan araçta ve debi çıkmayan durumda null', () => {
    expect(fanSorgusu({ ...BAS, arac: 'perde' }, 'tr')).toBeNull()
    expect(fanSorgusu({ ...BAS, arac: 'jet' }, 'tr')).toBeNull()
    expect(fanSorgusu({ ...BAS, alan: '' }, 'tr')).toBeNull()
    expect(fanSorgusu({ ...BAS, alan: 'abc' }, 'tr')).toBeNull()
  })

  it('dil ve tür süzgeci anahtara girer; duvar çıkışında dar çap önerilmez', () => {
    expect(fanSorgusu({ ...BAS, tur: 'kanal-fani' }, 'en')).toMatchObject({ dil: 'en', tur: 'kanal-fani' })
    expect(fanSorgusu({ ...BAS, cikis: 'duvar' }, 'tr')?.alt).toEqual([])
  })

  it('aynı durum aynı anahtarı üretir (uç ve istemci ortak anahtarı)', () => {
    expect(JSON.stringify(fanSorgusu(BAS, 'tr'))).toBe(JSON.stringify(fanSorgusu({ ...BAS }, 'tr')))
  })
})

describe('alanYaz, hatGuncelle, küçük yardımcılar', () => {
  it('ölçü alanı yazılınca model seçimi sıfırlanır ve alan "elle" olur; öteki alan olmaz', () => {
    expect(alanYaz({ elle: {} }, 'alan', '14')).toEqual({ sec: null, alan: '14', elle: { alan: true } })
    expect(alanYaz({ elle: { alan: true } }, 'deg', '8')).toEqual({ sec: null, deg: '8', elle: { alan: true, deg: true } })
    expect(alanYaz({ elle: {} }, 'hDebi', '300')).toEqual({ sec: null, hDebi: '300' })
  })

  it('hatGuncelle yalnız geçerli çıkışın hattını değiştirir', () => {
    const o = hatGuncelle(BAS, (L) => L.slice(0, 1))
    expect(o.kanal).toHaveLength(1)
    expect(o.duvar).toBe(BAS.hatlar.duvar)
    const d = hatGuncelle({ ...BAS, cikis: 'duvar' }, () => [])
    expect(d.duvar).toEqual([])
    expect(d.kanal).toBe(BAS.hatlar.kanal)
  })

  it('dakikaOndalik: 10 dakikadan küçük ve tam değilse 1 ondalık', () => {
    expect(dakikaOndalik(7.5)).toBe(1)
    expect(dakikaOndalik(6)).toBe(0)
    expect(dakikaOndalik(12.5)).toBe(0)
  })

  it('zenginParcala: tek sayılı parçalar kalın', () => {
    expect(zenginParcala('a **b** c')).toEqual(['a ', 'b', ' c'])
    expect(zenginParcala('düz')).toEqual(['düz'])
  })
})

describe('fanSorgusu: ucun kabul sınırları (OPS incelemesi)', () => {
  /* Yalnız menfez: basınç debiden bağımsız sabit, bu yüzden debi sınırı tek başına sınanır (kanallı hatta basınç sınırı önce aşılır). */
  const SADE_HAT = { ...BAS, hatlar: { ...BAS.hatlar, kanal: [{ id: 1, tip: 'menfez' as const }] } }
  const debi = (hDebi: string) => ({ ...SADE_HAT, hDebi })
  it('hat debisi üç ondalıktan uzunsa istemci üç ondalığa yuvarlar; uç sorguyu geçerli sayar', () => {
    const s = fanSorgusu({ ...BAS, hDebi: '123.4567' }, 'tr')
    expect(s?.q).toBe(123.457)
    expect(s && secGirdisiOku(new URLSearchParams(secSorguDizgisi(s))).tamam).toBe(true)
    expect(fanSorgusu({ ...BAS, hDebi: '123.4564' }, 'tr')?.q).toBe(123.456)
  })

  it('basınç ve dar çap basınçları da en çok üç ondalıktır (uç hepsini doğrular)', () => {
    const s = fanSorgusu({ ...BAS, hDebi: '123.4567' }, 'tr')
    if (!s) throw new Error('sorgu yok')
    for (const x of [s.p, ...s.alt.map((a) => a.p)]) expect(Math.round(x * 1000) / 1000).toBe(x)
    expect(secGirdisiOku(new URLSearchParams(secSorguDizgisi(s))).tamam).toBe(true)
  })

  it('1.000.000 m³/h tam sınırda sorulur; bir fazlası sorulmaz ve uyarı bayrağı açılır', () => {
    expect(fanSorgusu(debi('1000000'), 'tr')).not.toBeNull()
    expect(fanSinirAsimi(debi('1000000'))).toBe(false)
    expect(fanSorgusu(debi('1000001'), 'tr')).toBeNull()
    expect(fanSinirAsimi(debi('1000001'))).toBe(true)
  })

  it('yuvarlama sınırı aşırtmaz: 1.000.000,0004 yuvarlanınca sınırdadır', () => {
    expect(fanSorgusu(debi('1000000.0004'), 'tr')?.q).toBe(1000000)
    expect(fanSinirAsimi(debi('1000000.0004'))).toBe(false)
  })

  it('uyarı yalnız fan aracında ve debi varken', () => {
    expect(fanSinirAsimi(BAS)).toBe(false)
    expect(fanSinirAsimi({ ...BAS, arac: 'perde', hDebi: '2000000' })).toBe(false)
    expect(fanSinirAsimi({ ...BAS, alan: '' })).toBe(false)
  })
})
