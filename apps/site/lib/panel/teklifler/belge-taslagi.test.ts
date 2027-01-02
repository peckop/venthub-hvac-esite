import { describe, expect, it } from 'vitest'

import {
  acilanTaslaktanEkran,
  bolumGecerliMi,
  bosBaslik,
  type EkranBasligi,
  type EkranKalemi,
  ekranHatalari,
  ekranHesabi,
  gecerlilikGunu,
  hataVar,
  kalemleriParaylaCevir,
  kurBul,
  listeFiyatiBelgeParasinda,
  paraBicimle,
  sayiOku,
  taslakGuncelleGirdisi,
  taslakIstegi,
  teslimTarihiCoz,
} from './belge-taslagi'
import { taslakGuncelleGirdisiniDogrula } from './taslak-guncelle'
import type { AcilanTaslak } from './taslak-oku'
import { manuelTaslakAc, TASLAK_EN_COK_KALEM, taslakIsteginiDogrula } from './taslak-yazma'

const URUN = '22222222-2222-4222-8222-222222222222'
const CARI = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const SOR = 'abababab-abab-4bab-8bab-abababababab'
const BUGUN = '2026-12-31'
const KURLAR = { USD: 40, EUR: 50 } as const

const B = (o: Partial<EkranBasligi> = {}): EkranBasligi => ({ ...bosBaslik(BUGUN, SOR), cariId: CARI, ...o })
const K = (o: Partial<EkranKalemi> = {}): EkranKalemi => ({ id: 'k1', urunId: URUN, kod: 'LN-60', ad: 'Lineo 60', stok: 4, miktar: '2', fiyat: '100,50', isk: '0', kdv: '20', listeTL: 100.5, teslim: '', teslimYaz: null, bolum: '', ...o })

describe('bosBaslik', () => {
  it('prototip boş hâli: satış, 30 gün sonrası geçerlilik, TL, sorumlu çağıran; cari ve bağlı seçiciler boş', () => {
    expect(bosBaslik(BUGUN, SOR)).toEqual({ cariId: '', yetkiliId: '', projeId: '', yerId: '', tur: 'satis', gecerlilik: '30.01.2027', para: 'TRY', sorumluId: SOR, teslim: '', resimleriGizle: null })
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

describe('taslakGuncelleGirdisi', () => {
  const TEKLIF = '44444444-4444-4444-8444-444444444444'
  const SURUM = '2027-01-01T12:00:00.123456+00:00'

  it('hatalı ekran durumunda null (cari yok, iskonto, kalem yok); RPC girdisi kurulmaz', () => {
    expect(taslakGuncelleGirdisi(TEKLIF, SURUM, B({ cariId: '' }), [K()], BUGUN)).toBeNull()
    expect(taslakGuncelleGirdisi(TEKLIF, SURUM, B(), [K({ isk: '5' })], BUGUN)).toBeNull()
    expect(taslakGuncelleGirdisi(TEKLIF, SURUM, B(), [], BUGUN)).toBeNull()
  })

  it('sürüm METİN olarak aynen gider; başlıkta yalnız açık liste (cari_id, sorumlu_id yok); boş yetkili/proje/yer null (temizle)', () => {
    const g = taslakGuncelleGirdisi(TEKLIF, SURUM, B({ para: 'USD', tur: 'servis' }), [K()], BUGUN)
    expect(g).toEqual({
      teklif_id: TEKLIF,
      beklenen_surum: SURUM,
      // Teslim tarihi ve resimleri gizle boşken de null gider (güncellemede null = temizle; yoksa eski değer kalırdı).
      baslik: { currency: 'USD', yetkili_id: null, proje_id: null, yer_id: null, teklif_turu: 'servis', gecerlilik_gun: 30, teslim_tarihi: null, resimleri_gizle: null },
      kalemler: [{ product_id: URUN, qty: 2, unit_price: 100.5, tax_rate: 20 }],
    })
    expect(Object.keys(g?.baslik ?? {})).not.toContain('cari_id')
    expect(Object.keys(g?.baslik ?? {})).not.toContain('sorumlu_id')
  })

  it('dolu yetkili/proje/yer kimlikleri gider; çıktı güncelleme çekirdeğinin doğrulayıcısından geçer; kalemler TAM liste', () => {
    const y = '55555555-5555-4555-8555-555555555555'
    const p = '66666666-6666-4666-8666-666666666666'
    const yer = '77777777-7777-4777-8777-777777777777'
    const g = taslakGuncelleGirdisi(TEKLIF, SURUM, B({ yetkiliId: y, projeId: p, yerId: yer }), [K({ id: 'a' }), K({ id: 'b', miktar: '7' })], BUGUN)
    expect(g?.baslik).toMatchObject({ yetkili_id: y, proje_id: p, yer_id: yer })
    expect(g?.kalemler).toHaveLength(2)
    expect(taslakGuncelleGirdisiniDogrula(g)).not.toBeNull()
  })
})

describe('teslim tarihi, resimleri gizle, kalem teslim tarihi ve bölüm (STS-174)', () => {
  const TEKLIF = '44444444-4444-4444-8444-444444444444'
  const SURUM = '2027-01-01T12:00:00.123456+00:00'

  it('teslimTarihiCoz: boş "" (belirtilmedi), GG.AA.YYYY ISO olur; bozuk, olmayan gün ve 2000 öncesi "gecersiz"', () => {
    expect(teslimTarihiCoz('')).toBe('')
    expect(teslimTarihiCoz('   ')).toBe('')
    expect(teslimTarihiCoz('15.02.2027')).toBe('2027-02-15')
    expect(teslimTarihiCoz('15/02/2027')).toBe('2027-02-15')
    expect(teslimTarihiCoz('01.01.2000')).toBe('2000-01-01')
    for (const kotu of ['abc', '31.02.2027', '2027-02-15', '31.12.1999', '1.1.99']) expect(teslimTarihiCoz(kotu), kotu).toBe('gecersiz')
  })

  it('bolumGecerliMi: boş ve 100 karaktere kadar serbest; 101 karakter, denetim karakteri ve yarım vekil geçersiz', () => {
    expect(bolumGecerliMi('')).toBe(true)
    expect(bolumGecerliMi('Mutfak egzozu')).toBe(true)
    expect(bolumGecerliMi('x'.repeat(100))).toBe(true)
    expect(bolumGecerliMi('x'.repeat(101))).toBe(false)
    expect(bolumGecerliMi('a\u0007b')).toBe(false)
    expect(bolumGecerliMi('a\ud800')).toBe(false)
  })

  it('ekranHatalari: geçersiz belge teslim tarihi başlıkta, yarım kalan kalem tarihi ve uzun bölüm kalemde hata verir; boş ve geçerli değerlerde hata yoktur', () => {
    expect(ekranHatalari(B({ teslim: '31.02.2027' }), [K()], BUGUN).baslik.teslim).toBe('gecersiz')
    expect(ekranHatalari(B({ teslim: '15.02.2027' }), [K()], BUGUN).baslik.teslim).toBeUndefined()
    expect(ekranHatalari(B({ teslim: '' }), [K()], BUGUN).baslik.teslim).toBeUndefined()
    expect(ekranHatalari(B(), [K({ teslimYaz: '15.02' })], BUGUN).kalemler.k1).toEqual({ teslim: 'gecersiz' })
    expect(ekranHatalari(B(), [K({ teslim: '1999-12-31' })], BUGUN).kalemler.k1).toEqual({ teslim: 'gecersiz' })
    expect(ekranHatalari(B(), [K({ bolum: 'x'.repeat(101) })], BUGUN).kalemler.k1).toEqual({ bolum: 'gecersiz' })
    expect(hataVar(ekranHatalari(B({ teslim: '15.02.2027' }), [K({ teslim: '2027-02-16', bolum: 'Mutfak' })], BUGUN))).toBe(false)
  })

  it('ilk kayıt isteği: belge teslim tarihi ISO, resimleri gizle, kalem teslim tarihi ve bölüm (kırpılmış) gider; boş değerler HİÇ yollanmaz; çekirdek kabul eder', () => {
    const istek = taslakIstegi(B({ teslim: '15.02.2027', resimleriGizle: true }), [K({ teslim: '2027-02-16', bolum: '  Mutfak egzozu ' }), K({ id: 'k2' })], BUGUN)
    expect(istek).toMatchObject({ teslim_tarihi: '2027-02-15', resimleri_gizle: true })
    expect(istek?.kalemler).toEqual([
      { product_id: URUN, qty: 2, unit_price: 100.5, tax_rate: 20, teslim_tarihi: '2027-02-16', group_label: 'Mutfak egzozu' },
      { product_id: URUN, qty: 2, unit_price: 100.5, tax_rate: 20 },
    ])
    expect(taslakIsteginiDogrula(istek)).not.toBeNull()
    const yalin = taslakIstegi(B(), [K()], BUGUN)
    expect(yalin).not.toHaveProperty('teslim_tarihi')
    expect(yalin).not.toHaveProperty('resimleri_gizle')
    // resimleri gizle = false açık seçimdir ve yollanır (null firma varsayılanıdır: yollanmaz).
    expect(taslakIstegi(B({ resimleriGizle: false }), [K()], BUGUN)).toMatchObject({ resimleri_gizle: false })
  })

  it('geçersiz teslim tarihi ya da kalem bölümü isteği kurdurmaz (RPC girdisi null)', () => {
    expect(taslakIstegi(B({ teslim: '31.02.2027' }), [K()], BUGUN)).toBeNull()
    expect(taslakIstegi(B(), [K({ teslimYaz: '15.0' })], BUGUN)).toBeNull()
    expect(taslakIstegi(B(), [K({ bolum: 'x'.repeat(101) })], BUGUN)).toBeNull()
  })

  it('güncelleme girdisi: dolu teslim tarihi ve resimleri gizle başlıkta gider, kalemde teslim tarihi ve group_label gider; boş kalemde yoktur (tam liste); doğrulayıcıdan geçer', () => {
    const g = taslakGuncelleGirdisi(TEKLIF, SURUM, B({ teslim: '15.02.2027', resimleriGizle: true }), [K({ teslim: '2027-02-16', bolum: 'Mutfak' }), K({ id: 'k2' })], BUGUN)
    expect(g?.baslik).toMatchObject({ teslim_tarihi: '2027-02-15', resimleri_gizle: true })
    expect(g?.kalemler).toEqual([
      { product_id: URUN, qty: 2, unit_price: 100.5, tax_rate: 20, teslim_tarihi: '2027-02-16', group_label: 'Mutfak' },
      { product_id: URUN, qty: 2, unit_price: 100.5, tax_rate: 20 },
    ])
    expect(taslakGuncelleGirdisiniDogrula(g)).not.toBeNull()
  })

  it('güncellemede temizleme: teslim tarihi boşaltılınca ve resim seçimi varsayılana dönünce başlıkta null gider (eski değer kalmaz)', () => {
    const g = taslakGuncelleGirdisi(TEKLIF, SURUM, B({ teslim: '', resimleriGizle: null }), [K()], BUGUN)
    expect(g?.baslik).toMatchObject({ teslim_tarihi: null, resimleri_gizle: null })
    expect(taslakGuncelleGirdisiniDogrula(g)).not.toBeNull()
  })

  it('açılan taslaktan ekran: belge teslim tarihi GG.AA.YYYY olur, resimleri gizle ve kalem teslim/bölüm dolar; yoksa boş', () => {
    const t: AcilanTaslak = {
      id: TEKLIF,
      surum: SURUM,
      cariId: CARI,
      yetkiliId: null,
      projeId: null,
      yerId: null,
      tur: 'satis',
      para: 'TRY',
      gecerlilikIso: '2027-01-30',
      sorumluId: SOR,
      teslimIso: '2027-02-15',
      resimleriGizle: true,
      kalemler: [
        { urunId: URUN, ad: 'Lineo 60', kod: 'LN-60', stok: 1, miktar: 2, fiyat: 100.5, iskonto: 0, kdv: 20, listeTL: 100.5, teslimIso: '2027-02-16', bolum: 'Mutfak' },
        { urunId: URUN, ad: 'Lineo 60', kod: 'LN-60', stok: 1, miktar: 1, fiyat: 100.5, iskonto: 0, kdv: 20, listeTL: 100.5, teslimIso: null, bolum: '' },
      ],
    }
    const e = acilanTaslaktanEkran(t)
    expect(e.baslik).toMatchObject({ teslim: '15.02.2027', resimleriGizle: true })
    expect(e.kalemler.map((k) => [k.teslim, k.teslimYaz, k.bolum])).toEqual([['2027-02-16', null, 'Mutfak'], ['', null, '']])
    const bos = acilanTaslaktanEkran({ ...t, teslimIso: null, resimleriGizle: null })
    expect(bos.baslik).toMatchObject({ teslim: '', resimleriGizle: null })
    // Açılan ekran hatasızdır ve aynı değerleri güncelleme isteğine geri verir (gidiş-dönüş).
    expect(taslakGuncelleGirdisi(TEKLIF, SURUM, { ...e.baslik, cariId: CARI }, e.kalemler, '2026-12-31')?.baslik).toMatchObject({ teslim_tarihi: '2027-02-15', resimleri_gizle: true })
  })
})
