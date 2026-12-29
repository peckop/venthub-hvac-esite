// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { csvAyristir } from './csv-ayristir'
import { SINIRLAR } from '../yazma-tipleri'
import { onizlemeHesapla, type OnizlemeBaglami } from './onizleme'
import { satirlariAyristir } from './satirlari-ayristir'
import type { HamSatir, TeknikAlanlar } from './tipler'

const TEKNIK: TeknikAlanlar = {
  debi: { tip: 'sayi', birim: 'm³/h' },
  motor: { tip: 'metin' },
}

const DAMGA_VAR = '2026-12-24T22:15:03.123456+00:00'

const BAGLAM: OnizlemeBaglami = {
  // Anahtar = SKU (dosyadaki model_kodu sütunu SKU ile eşleşir); ürünün kendi model_kodu alanı bağlamda YOKTUR.
  mevcut: new Map([
    ['VAR-1', { kaynak: 'panel', guncelleme: DAMGA_VAR }],
    ['UNO-1', { kaynak: 'unopim', guncelleme: null }],
  ]),
  seriler: [{ id: 'seri-1', ad: 'Kanal Fanı', kod: 'kanal-fani' }],
  turler: [{ id: 'tur-1', adTr: 'Kanal Tipi Fanlar', adEn: 'Duct Fans', kod: 'kanal-fan' }],
  teknik: TEKNIK,
}

const satir = (satirNo: number, deger: Record<string, string>): HamSatir => ({ satirNo, deger })

describe('önizleme: satır başına İLK hata (F1), sıra', () => {
  const hata = (deger: Record<string, string>) => onizlemeHesapla([satir(2, deger)], BAGLAM).hatalar[0]?.hata

  it('kod yok önce gelir', () => {
    expect(hata({ para_birimi: 'GBP' })).toBe('kod-yok')
  })

  it('para > kdv > sitede > fiyat: birden çok hata olsa da yalnız İLK hata', () => {
    const hepsi = { model_kodu: 'X', para_birimi: 'GBP', kdv: 'belki', sitede: 'belki', fiyat: 'abc' }
    expect(hata(hepsi)).toBe('para')
    expect(hata({ ...hepsi, para_birimi: 'TL' })).toBe('kdv')
    expect(hata({ ...hepsi, para_birimi: 'TL', kdv: 'dahil' })).toBe('sitede')
    expect(hata({ ...hepsi, para_birimi: 'TL', kdv: 'dahil', sitede: 'evet' })).toBe('fiyat')
    expect(onizlemeHesapla([satir(2, hepsi)], BAGLAM).hatalar).toHaveLength(1)
  })

  it('eksi fiyat okunamayan sayılır', () => {
    expect(hata({ model_kodu: 'X', fiyat: '-5' })).toBe('fiyat')
  })

  it('yeni model: ad-yok, seri-yok, tur sırasıyla', () => {
    expect(hata({ model_kodu: 'YENI' })).toBe('ad-yok')
    expect(hata({ model_kodu: 'YENI', model_adi: 'A' })).toBe('seri-yok')
    expect(hata({ model_kodu: 'YENI', model_adi: 'A', seri: 'Yeni Seri' })).toBe('tur')
    expect(hata({ model_kodu: 'YENI', model_adi: 'A', seri: 'Yeni Seri', tur: 'Bilinmeyen' })).toBe('tur')
  })

  it('aynı ad ya da kod iki ayrı seriye düşerse satır sonuncuya bağlanmaz: seri-belirsiz', () => {
    const cift: OnizlemeBaglami = { ...BAGLAM, seriler: [{ id: 'seri-1', ad: 'Kanal Fanı', kod: 'kf' }, { id: 'seri-2', ad: 'KANAL FANI' }, { id: 'seri-3', ad: 'Başka', kod: 'KF' }] }
    const calis = (seri: string) => onizlemeHesapla([satir(2, { model_kodu: 'YENI', model_adi: 'A', seri, tur: 'Duct Fans' })], cift)
    for (const seri of ['Kanal Fanı', 'kf']) {
      const s = calis(seri)
      expect(s.hatalar).toEqual([{ satirNo: 2, kod: 'YENI', hata: 'seri-belirsiz' }])
      expect(s.yeni).toEqual([])
    }
    // belirsiz olmayan anahtar yine tek seriye bağlanır
    expect(calis('Başka').yeni[0]?.seriId).toBe('seri-3')
  })

  it('aynı serinin adı ile kodu aynı anahtara düşerse belirsiz sayılmaz', () => {
    const tek: OnizlemeBaglami = { ...BAGLAM, seriler: [{ id: 'seri-1', ad: 'Kanal Fanı', kod: 'KANAL FANI' }] }
    const s = onizlemeHesapla([satir(2, { model_kodu: 'YENI', model_adi: 'A', seri: 'kanal fanı', tur: 'Duct Fans' })], tek)
    expect(s.hatalar).toEqual([])
    expect(s.yeni[0]?.seriId).toBe('seri-1')
  })

  it('adres üretilemeyen seri adı seri yok sayılır', () => {
    expect(hata({ model_kodu: 'YENI', model_adi: 'A', seri: '###', tur: 'Duct Fans' })).toBe('seri-yok')
  })

  it('kod tekrarında ilk satır geçerli kalır, tekrar eden hata olur', () => {
    const s = onizlemeHesapla(
      [satir(2, { model_kodu: 'VAR-1' }), satir(3, { model_kodu: 'VAR-1' }), satir(4, { model_kodu: '' })],
      BAGLAM,
    )
    expect(s.guncel.map((g) => g.satirNo)).toEqual([2])
    expect(s.hatalar).toEqual([
      { satirNo: 3, kod: 'VAR-1', hata: 'kod-tekrar' },
      { satirNo: 4, kod: '', hata: 'kod-yok' },
    ])
  })

  it('hata satırın GERÇEK satır numarasını taşır (F2)', () => {
    const c = csvAyristir('model_kodu;fiyat\n\nVAR-1;1\n\nUNO-1;abc\n')
    if (!c.ok) throw new Error('ret')
    const a = satirlariAyristir(c)
    if (!a.ok) throw new Error('ret')
    const s = onizlemeHesapla(a.satirlar, BAGLAM)
    expect(s.hatalar).toEqual([{ satirNo: 5, kod: 'UNO-1', hata: 'fiyat' }])
  })
})

describe('önizleme: eşleşme anahtarı SKU, damga satırla taşınır (URN-409 düzeltme)', () => {
  it('model_kodu alanı BOŞ olan ürün de eşleşir: bağlamda yalnız SKU anahtarı vardır, dosyadaki model_kodu sütunu SKU ile eşleşir', () => {
    const baglam: OnizlemeBaglami = { ...BAGLAM, mevcut: new Map([['SKU-9', { kaynak: 'panel', guncelleme: DAMGA_VAR }]]) }
    const s = onizlemeHesapla([satir(2, { model_kodu: 'SKU-9', model_adi: 'Ad' })], baglam)
    expect(s.guncel.map((g) => g.kod)).toEqual(['SKU-9'])
    expect(s.yeni).toEqual([])
    // SKU'su bağlamda olmayan kod (başka bir ürünün model_kodu olsa bile) eşleşmez: yeni satır adayıdır
    expect(onizlemeHesapla([satir(3, { model_kodu: 'MODEL-KODU-9', model_adi: 'Ad' })], baglam).hatalar).toEqual([{ satirNo: 3, kod: 'MODEL-KODU-9', hata: 'seri-yok' }])
  })

  it('güncel satır önizlemenin okuduğu updated_at ham metnini beklenen olarak taşır; damgasız ürün null taşır', () => {
    const s = onizlemeHesapla([satir(2, { model_kodu: 'VAR-1' }), satir(3, { model_kodu: 'UNO-1' })], BAGLAM)
    expect(s.guncel.map((g) => g.beklenen)).toEqual([DAMGA_VAR, null])
  })
})

describe('önizleme: uzunluk sınırı satır hatasıdır (URN-409 düzeltme)', () => {
  const hata = (deger: Record<string, string>) => onizlemeHesapla([satir(2, deger)], BAGLAM).hatalar[0]?.hata
  const uzun = (n: number): string => 'x'.repeat(n + 1)
  const TEKNIK_UZUN: OnizlemeBaglami = { ...BAGLAM, teknik: { ...TEKNIK, serbest: { tip: 'metin' } } }

  it('kod, ad ve teknik metin sınırın bir fazlasında "uzun"; sınırın kendisinde geçerli', () => {
    expect(hata({ model_kodu: uzun(SINIRLAR.sku) })).toBe('uzun')
    expect(hata({ model_kodu: 'VAR-1', model_adi: uzun(SINIRLAR.ad) })).toBe('uzun')
    expect(hata({ model_kodu: 'YENI', model_adi: uzun(SINIRLAR.ad), seri: 'Kanal Fanı' })).toBe('uzun')
    expect(onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', model_adi: 'a'.repeat(SINIRLAR.ad), motor: 'm'.repeat(SINIRLAR.teknikMetin) })], TEKNIK_UZUN).hatalar).toEqual([])
    expect(onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', motor: uzun(SINIRLAR.teknikMetin) })], TEKNIK_UZUN).hatalar[0]?.hata).toBe('uzun')
    const sinirdaKod = onizlemeHesapla([satir(2, { model_kodu: 'K'.repeat(SINIRLAR.sku), model_adi: 'A', seri: 'Kanal Fanı' })], BAGLAM)
    expect(sinirdaKod.hatalar).toEqual([])
    expect(sinirdaKod.yeni).toHaveLength(1)
  })

  it('sıra: fiyat hatası "uzun"dan önce, "uzun" ad-yok/seri-yok/tur\'dan önce gelir', () => {
    expect(hata({ model_kodu: 'YENI', model_adi: uzun(SINIRLAR.ad), fiyat: 'abc' })).toBe('fiyat')
    expect(hata({ model_kodu: 'YENI', model_adi: uzun(SINIRLAR.ad) })).toBe('uzun')
  })

  it('UnoPIM satırında ad ve teknik YAZILMAZ: uzun olsalar da satır geçerli kalır (yalnız kod sınırlanır)', () => {
    const s = onizlemeHesapla([satir(2, { model_kodu: 'UNO-1', model_adi: uzun(SINIRLAR.ad), motor: uzun(SINIRLAR.teknikMetin), sitede: 'hayır' })], TEKNIK_UZUN)
    expect(s.hatalar).toEqual([])
    expect(s.guncel).toHaveLength(1)
  })

  it('uzun satır parçayı değil yalnız kendini düşürür: diğer satırlar önizlemede geçerli', () => {
    const s = onizlemeHesapla([satir(2, { model_kodu: 'VAR-1' }), satir(3, { model_kodu: 'VAR-1x', model_adi: uzun(SINIRLAR.ad) })], BAGLAM)
    expect(s.guncel).toHaveLength(1)
    expect(s.hatalar).toEqual([{ satirNo: 3, kod: 'VAR-1x', hata: 'uzun' }])
  })
})

describe('önizleme: yeni, güncel, yeni seri sayıları (IA-8)', () => {
  const dosya = [
    satir(2, { model_kodu: 'VAR-1', model_adi: 'Yeni Ad', fiyat: '1.250,00' }),
    satir(3, { model_kodu: 'N-1', model_adi: 'A', seri: 'KANAL FANI', fiyat: '1.250', para_birimi: 'usd', kdv: 'dahil', sitede: 'hayır' }),
    satir(4, { model_kodu: 'N-2', model_adi: 'B', seri: 'Yeni Seri', tur: 'duct fans', marka: 'Vortice' }),
    satir(5, { model_kodu: 'N-3', model_adi: 'C', seri: 'yeni seri' }),
    satir(6, { model_kodu: 'N-4', model_adi: 'D', seri: 'Kanal-Fani', tur: 'Kanal Tipi Fanlar' }),
    satir(7, { model_kodu: 'N-5', model_adi: 'E', seri: 'kanal-fani' }),
    satir(8, { model_kodu: 'X', fiyat: 'abc' }),
  ]

  it('sayılar ve eşleşmeler', () => {
    const s = onizlemeHesapla(dosya, BAGLAM)
    expect(s.ozet).toMatchObject({ toplam: 7, yeni: 5, guncel: 1, yeniSeri: 1, hatali: 1, sinirliGuncel: 0, uyari: 3 })
    expect(s.uygulanacakVar).toBe(true)
    // seri adı büyük-küçük harf duyarsız; kodla da eşleşir
    expect(s.yeni.find((y) => y.kod === 'N-1')).toMatchObject({ seriId: 'seri-1', yeniSeriAnahtari: null })
    expect(s.yeni.find((y) => y.kod === 'N-5')).toMatchObject({ seriId: 'seri-1' })
    // yeni seri tek taslak; ikinci satır aynı taslağı paylaşır
    expect(s.yeniSeriler).toEqual([{ anahtar: 'k-yeni-seri', ad: 'Yeni Seri', turId: 'tur-1', marka: 'Vortice' }])
    expect(s.yeni.find((y) => y.kod === 'N-2')?.yeniSeriAnahtari).toBe('k-yeni-seri')
    expect(s.yeni.find((y) => y.kod === 'N-3')?.yeniSeriAnahtari).toBe('k-yeni-seri')
  })

  it('fiyat: para ve KDV varsayılanı (TRY, hariç); "1.250" 1250 olur (F9)', () => {
    const s = onizlemeHesapla(dosya, BAGLAM)
    expect(s.yeni.find((y) => y.kod === 'N-1')?.fiyat).toEqual({ tutar: 1250, para: 'USD', kdv: 'dahil' })
    expect(s.yeni.find((y) => y.kod === 'N-1')?.sitede).toBe(false)
    expect(s.guncel[0]?.fiyat).toEqual({ tutar: 1250, para: 'TRY', kdv: 'haric' })
    expect(s.yeni.find((y) => y.kod === 'N-2')?.fiyat).toBeNull()
    expect(s.yeni.find((y) => y.kod === 'N-2')?.sitede).toBeNull()
  })

  it('güncel satırda ad boşsa ad değişmez (null)', () => {
    const s = onizlemeHesapla([satir(2, { model_kodu: 'VAR-1' })], BAGLAM)
    expect(s.guncel[0]).toMatchObject({ ad: null, sinirli: false, yoksayilan: [] })
  })

  it('hepsi hatalıysa uygulanacak yok', () => {
    const s = onizlemeHesapla([satir(2, { model_kodu: '' })], BAGLAM)
    expect(s.uygulanacakVar).toBe(false)
    expect(s.ozet).toMatchObject({ yeni: 0, guncel: 0, hatali: 1 })
  })
})

describe('önizleme: UnoPIM satırında yalnız durum, teklif modu, KDV (D-3, F8)', () => {
  it('fiyat, stok, ad, teknik yazılmaz (dolu geldikleri görünür); teslim günü UnoPIM satırında da yazılır (URN-409)', () => {
    const s = onizlemeHesapla(
      [satir(2, { model_kodu: 'UNO-1', model_adi: 'Ad', fiyat: '100', para_birimi: 'TL', stok: '5', teslim_gun: '3', debi: '100', motor: 'x', kdv: 'dahil', sitede: 'hayır' })],
      BAGLAM,
    )
    expect(s.guncel[0]).toEqual({
      satirNo: 2,
      kod: 'UNO-1',
      sinirli: true,
      ad: null,
      fiyat: null,
      kdv: 'dahil',
      sitede: false,
      teknik: {},
      satis: { teslim: 3 },
      yoksayilan: ['model_adi', 'fiyat', 'para_birimi', 'stok', 'debi', 'motor'],
      beklenen: null,
    })
    expect(s.ozet.sinirliGuncel).toBe(1)
  })

  it('sınırlı satırda da sitede/kdv/para hatası aynen yakalanır', () => {
    expect(onizlemeHesapla([satir(2, { model_kodu: 'UNO-1', sitede: 'belki' })], BAGLAM).hatalar[0]?.hata).toBe('sitede')
  })

  it('kiracı ürününde (panel) hepsi güncellenir', () => {
    const s = onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', model_adi: 'Ad', stok: 'yok', teslim_gun: '3', debi: '1.200', motor: 'EC' })], BAGLAM)
    expect(s.guncel[0]).toMatchObject({
      sinirli: false,
      ad: 'Ad',
      teknik: { debi: 1200, motor: 'EC' },
      satis: { stok: 'yok', teslim: 3 },
    })
  })
})

describe('önizleme: sessiz atlama yok, görünür uyarı (D2)', () => {
  it('sayıya çevrilemeyen teknik değer atlanır ve uyarı olur; satır yine geçerlidir', () => {
    const s = onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', debi: '12-15', motor: 'EC' })], BAGLAM)
    expect(s.guncel).toHaveLength(1)
    expect(s.guncel[0]?.teknik).toEqual({ motor: 'EC' })
    expect(s.uyarilar).toEqual([{ tur: 'teknik-sayi', satirNo: 2, kod: 'VAR-1', alan: 'debi' }])
    expect(s.ozet.uyari).toBe(1)
  })

  it('hatalı satırın uyarısı listeye girmez; dosya uyarıları (tanınmayan sütun) başa eklenir', () => {
    const s = onizlemeHesapla(
      [satir(2, { model_kodu: 'X', fiyat: 'abc', debi: 'x' })],
      BAGLAM,
      [{ tur: 'taninmayan-sutun', ad: 'Renk' }],
    )
    expect(s.uyarilar).toEqual([
      { tur: 'taninmayan-sutun', ad: 'Renk' },
      { tur: 'yazilmayan-sutun', ad: 'fiyat' },
    ])
  })

  it('fiyat ve stok sütunu dolu ise "henüz yazılmıyor" uyarısı: sütun başına bir kez, satır geçerliliğini etkilemez', () => {
    const s = onizlemeHesapla(
      [satir(2, { model_kodu: 'VAR-1', fiyat: '10', stok: '5' }), satir(3, { model_kodu: 'VAR-2', fiyat: '20' })],
      BAGLAM,
    )
    expect(s.uyarilar).toEqual([
      { tur: 'yazilmayan-sutun', ad: 'fiyat' },
      { tur: 'yazilmayan-sutun', ad: 'stok' },
    ])
    expect(s.ozet).toMatchObject({ guncel: 1, yeni: 0, hatali: 1 }) // VAR-2 mevcut değil: ad-yok
    expect(s.uygulanacakVar).toBe(true)
    expect(onizlemeHesapla([satir(2, { model_kodu: 'VAR-1' })], BAGLAM).uyarilar).toEqual([])
  })

  it('para_birimi ve kdv "henüz yazılmıyor" uyarısı verir; teslim_gun artık yazılan sütundur (yazılmayan uyarısı yok)', () => {
    const s = onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', teslim_gun: '7', para_birimi: 'TL', kdv: 'dahil' })], BAGLAM)
    expect(s.uyarilar).toEqual([
      { tur: 'yazilmayan-sutun', ad: 'para_birimi' },
      { tur: 'yazilmayan-sutun', ad: 'kdv' },
    ])
    expect(s.guncel[0]?.satis).toEqual({ teslim: 7 })
    expect(s.ozet).toMatchObject({ guncel: 1, hatali: 0 })
    expect(s.uygulanacakVar).toBe(true)
  })

  it('teslim günü sınırları (URN-409): 0 ve 365 yazılır; -1, 366, ondalık, harf, birimli metin yazılmaz ve satır UYARISI verir (sessiz boş yok); satır yine yazılabilir', () => {
    for (const iyi of ['0', '365', ' 14 ']) {
      const s = onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', teslim_gun: iyi })], BAGLAM)
      expect(s.uyarilar, iyi).toEqual([])
      expect(s.guncel[0]?.satis.teslim, iyi).toBe(Number(iyi))
    }
    for (const kotu of ['-1', '366', '2,5', '2.5', 'yakında', '7 gün', '1e2']) {
      const s = onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', teslim_gun: kotu })], BAGLAM)
      expect(s.uyarilar, kotu).toEqual([{ tur: 'teslim-gun', satirNo: 2, kod: 'VAR-1', deger: kotu }])
      expect(s.guncel[0]?.satis.teslim, kotu).toBeUndefined()
      expect(s.ozet, kotu).toMatchObject({ guncel: 1, hatali: 0 })
    }
    // Boş hücre uyarı vermez, değer yazmaz.
    expect(onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', teslim_gun: '' })], BAGLAM).uyarilar).toEqual([])
  })

  it('UnoPIM (sınırlı) satırda da teslim uyarısı görünür; teknik uyarıları yine bastırılır', () => {
    const s = onizlemeHesapla([satir(2, { model_kodu: 'UNO-1', teslim_gun: '400', debi: 'abc' })], BAGLAM)
    expect(s.uyarilar).toEqual([{ tur: 'teslim-gun', satirNo: 2, kod: 'UNO-1', deger: '400' }])
  })

  it('seçim tipli alanda listede olmayan değer atlanır ve uyarı olur; satırın kalanı kalır; eşleşen değer kanonik yazılır', () => {
    const baglam: OnizlemeBaglami = { ...BAGLAM, teknik: { ...TEKNIK, kutu: { tip: 'secim', secenek: ['EC', 'AC'] }, serbest: { tip: 'secim' } } }
    const s = onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', kutu: 'dc', serbest: 'her şey', motor: 'M' }), satir(3, { model_kodu: 'UNO-1', kutu: 'ec' })], baglam)
    expect(s.guncel[0]?.teknik).toEqual({ motor: 'M', serbest: 'her şey' })
    expect(s.uyarilar).toEqual([{ tur: 'teknik-secim', satirNo: 2, kod: 'VAR-1', alan: 'kutu', deger: 'dc' }])
    expect(s.ozet).toMatchObject({ guncel: 2, hatali: 0 })
    const iyi = onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', kutu: 'ec' })], baglam)
    expect(iyi.guncel[0]?.teknik).toEqual({ kutu: 'EC' })
    expect(iyi.uyarilar).toEqual([])
  })

  it('stok: yok / sayı / diğer = var', () => {
    const al = (stok: string) => onizlemeHesapla([satir(2, { model_kodu: 'VAR-1', stok })], BAGLAM).guncel[0]?.satis
    expect(al('Yok')).toEqual({ stok: 'yok' })
    expect(al('1.250')).toEqual({ stok: 'adet', adet: 1250 })
    expect(al('mevcut')).toEqual({ stok: 'var' })
  })
})

describe('uçtan uca: csv metni → önizleme', () => {
  it('şablon örneği yeni model olarak okunur (tür adı sözlükle eşleşir)', () => {
    const c = csvAyristir(
      '\uFEFFmodel_kodu;model_adi;seri;tur;marka;fiyat;para_birimi;kdv;sitede;stok;teslim_gun\r\nORNEK-001;Örnek Model 160;Örnek Seri;Kanal Tipi Fanlar;Mağaza;1.250,00;TL;hariç;evet;;\r\n',
    )
    if (!c.ok) throw new Error('ret')
    const a = satirlariAyristir(c, TEKNIK)
    if (!a.ok) throw new Error('ret')
    const s = onizlemeHesapla(a.satirlar, BAGLAM, a.uyarilar)
    expect(s.ozet).toMatchObject({ yeni: 1, guncel: 0, yeniSeri: 1, hatali: 0 })
    expect(s.yeni[0]?.fiyat).toEqual({ tutar: 1250, para: 'TRY', kdv: 'haric' })
  })
})
