// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  CARI_AYAR0,
  bicimHata,
  bosCari,
  cariAyar,
  cariKod,
  hizliHata,
  riskKarari,
  riskKullanimi,
  riskTL,
  vergiGecerli,
  yeniCari,
  yeniCariAlanlari,
  type BicimAlani,
  type BicimDenetimi,
  type BicimHatasi,
  type Cari,
  type CariAyarHam,
  type HizliCariGirdisi,
  type RiskGirdisi,
  type YeniCariGirdisi,
} from './cari'

/**
 * ADM-16 dilim 2 · cari alanı (saf işlevler: cari kodu, biçim denetimi, VKN/TCKN sağlaması, risk limiti ve kullanımı, yeni cari varsayılanları).
 * İki katman: A. elle çözülmüş sözleşme örnekleri; B. prototip eşliği.
 * B'nin bir kısmı `__eslik__/cari.json` dosyasındadır (üretici `__eslik__/uret.mjs`, elle koşar; karşılaştırma JSON eşdeğerliğiyle:
 * Infinity ve NaN JSON'da null olur). Kişisel alan adı taşıyan gruplar (e-posta, telefon, vergi no, ünvan) JSON'a GİREMEZ
 * (depoya-giremeyecek-veri-standard §5.1; kapı R1): onların prototip eşliği bu dosyadaki tablolardadır, değerleri bariz sentetiktir.
 * Risk kullanımının cari kartı, ekstre bakiyesi ve ayarı prototipte başka modüllerden okunur; burada girdi olarak verilir.
 */
interface Vaka<G, B> {
  girdi: G
  beklenen: B
}
interface EslikDosyasi {
  kaynak: string
  gruplar: {
    cariKod: Vaka<number, string>[]
    riskTL: Vaka<string | null, number>[]
    cariAyar: Vaka<CariAyarHam | null, unknown>[]
    riskKullanimi: Vaka<RiskGirdisi, unknown>[]
  }
}

const eslik: EslikDosyasi = JSON.parse(
  readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '__eslik__', 'cari.json'), 'utf8'),
)
const jsonEsdeger = (x: unknown): unknown => JSON.parse(JSON.stringify(x))

describe('cari alanı: sözleşme (elle çözülmüş örnekler)', () => {
  it('cari kodu C- + en az 4 hane; sayaç 9999u aşınca taşar', () => {
    expect(cariKod(1)).toBe('C-0001')
    expect(cariKod(42)).toBe('C-0042')
    expect(cariKod(9999)).toBe('C-9999')
    expect(cariKod(10000)).toBe('C-10000')
  })

  it('TCKN sağlaması: 10000000146 geçerli, son hane değişince geçersiz', () => {
    expect(vergiGecerli('10000000146')).toBe(true)
    expect(vergiGecerli('10000000147')).toBe(false)
  })

  it('TCKN ilk hanesi sıfır olamaz', () => {
    expect(vergiGecerli('01234567890')).toBe(false)
  })

  it('VKN sağlaması: 0000000001 geçerli (kontrol hanesi 1), 0000000003 geçersiz', () => {
    // i=0..8 için t=(d+9-i)%10 ve r=(t·2^(9-i))%9 (t≠0, r=0 ise 9): 9+5+5+6+7+1+6+8+2 = 49; (10 - 49%10) % 10 = 1
    expect(vergiGecerli('0000000001')).toBe(true)
    expect(vergiGecerli('0000000003')).toBe(false)
  })

  it('vergi no boşsa null, hane sayısı 10/11 değilse false; rakam dışı karakterler atılır', () => {
    expect(vergiGecerli(null)).toBeNull()
    expect(vergiGecerli(undefined)).toBeNull()
    expect(vergiGecerli('')).toBeNull()
    expect(vergiGecerli('abc')).toBeNull()
    expect(vergiGecerli('12345')).toBe(false)
    expect(vergiGecerli('100-000-001-46')).toBe(true)
    expect(vergiGecerli('10 000 000 146')).toBe(true)
  })

  it('risk limiti TL: nokta binlik, virgül ondalık; geçersiz ya da sıfır altı 0', () => {
    expect(riskTL('250.000')).toBe(250000)
    expect(riskTL('1.500,50')).toBe(1500.5)
    expect(riskTL(' 1 000 ')).toBe(1000)
    expect(riskTL('')).toBe(0)
    expect(riskTL(null)).toBe(0)
    expect(riskTL(undefined)).toBe(0)
    expect(riskTL('abc')).toBe(0)
    expect(riskTL('-5')).toBe(0)
    expect(riskTL('0')).toBe(0)
  })

  it('biçim denetimi: hatasız kart boş liste döner', () => {
    expect(bicimHata({})).toEqual([])
    expect(
      bicimHata({
        vergiNo: '1234567890',
        vade: '30',
        risk: '250.000',
        yetkililer: [{ eposta: 'a@b.co', tel: '+90 (532) 123-45-67' }],
      }),
    ).toEqual([])
  })

  it('biçim denetimi: hata alanı, sekmesi ve yetkili sırası döner', () => {
    expect(bicimHata({ vergiNo: '123' })).toEqual([{ alan: 'vergiNo', sekme: 'bilgiler' }])
    expect(bicimHata({ vade: '3O' })).toEqual([{ alan: 'vade', sekme: 'bilgiler' }])
    expect(bicimHata({ risk: '5 TL' })).toEqual([{ alan: 'risk', sekme: 'bilgiler' }])
    expect(bicimHata({ yetkililer: [{ eposta: 'a@b' }] })).toEqual([{ alan: 'eposta', sekme: 'yetkililer', i: 0 }])
    expect(bicimHata({ yetkililer: [{ eposta: 'ok@ok.com' }, { tel: '12345' }] })).toEqual([{ alan: 'tel', sekme: 'yetkililer', i: 1 }])
  })

  it('telefon: yalnız rakam ve + ( ) - boşluk, en az 10 rakam', () => {
    expect(bicimHata({ yetkililer: [{ tel: '05321234567' }] })).toEqual([])
    expect(bicimHata({ yetkililer: [{ tel: '0532 123 45 67' }] })).toEqual([])
    expect(bicimHata({ yetkililer: [{ tel: '532.123.4567' }] })).toEqual([{ alan: 'tel', sekme: 'yetkililer', i: 0 }])
    expect(bicimHata({ yetkililer: [{ tel: '123456789' }] })).toEqual([{ alan: 'tel', sekme: 'yetkililer', i: 0 }])
    expect(bicimHata({ yetkililer: [{ tel: 'abc' }] })).toEqual([{ alan: 'tel', sekme: 'yetkililer', i: 0 }])
  })

  it('biçim denetimi: hatalar vergi no, vade, risk, sonra yetkili e-posta ve telefon sırasıyla', () => {
    expect(bicimHata({ vergiNo: '1', vade: 'x', risk: 'y', yetkililer: [{ eposta: 'x', tel: 'y' }] }).map((h) => h.alan)).toEqual([
      'vergiNo',
      'vade',
      'risk',
      'eposta',
      'tel',
    ])
  })

  it('hızlı ekleme: hatalı alan adları döner', () => {
    expect(hizliHata(null)).toEqual([])
    expect(hizliHata({})).toEqual([])
    expect(hizliHata({ vergiNo: '123', eposta: 'x', tel: '1' })).toEqual(['vergiNo', 'eposta', 'tel'])
    expect(hizliHata({ vergiNo: '12345678901', eposta: 'a@b.co', tel: '+90 532 123 45 67' })).toEqual([])
  })

  it('cari ayarı varsayılanları: vade 30, para TRY, ödeme havale, risk kuralı uyar', () => {
    expect(cariAyar(null)).toEqual({
      vade: '30',
      para: 'TRY',
      odeme: 'havale',
      risk: 'uyar',
      zVergi: false,
      zYetkili: false,
      zAdres: false,
      mutGun: '15',
    })
    expect(CARI_AYAR0.vade).toBe('30')
  })

  it('cari ayarı: boş vade varsayılana döner, sıfır vade (peşin) korunur, bilinmeyen alan geçer', () => {
    expect(cariAyar({ vade: '' }).vade).toBe('30')
    expect(cariAyar({ vade: '  ' }).vade).toBe('30')
    expect(cariAyar({ vade: null }).vade).toBe('30')
    expect(cariAyar({ vade: 0 }).vade).toBe(0)
    expect(cariAyar({ vade: '45', riskTeklif: true })).toMatchObject({ vade: '45', riskTeklif: true })
  })

  it('yeni cari: boş kart + ayardaki vade, ödeme, para; müşteri rolüyle başlar', () => {
    const c = yeniCari(cariAyar({ vade: '45', odeme: 'kart', para: 'USD' }))
    expect(c).toMatchObject({ id: null, kod: '', tur: 'tuzel', roller: ['musteri'], vade: '45', odeme: 'kart', para: 'USD' })
    expect(bosCari()).toMatchObject({ vade: '', odeme: '', para: 'TRY', pasif: false, yetkililer: [], adresler: [] })
  })

  it('yeni cari alanları: verilen değer korunur, boşsa ayardan gelir (sıfır vade korunur)', () => {
    const ayar = cariAyar({ vade: '45', odeme: 'kart', para: 'USD' })
    expect(yeniCariAlanlari({}, ayar)).toEqual({ vade: '45', odeme: 'kart', para: 'USD' })
    expect(yeniCariAlanlari({ vade: '60', odeme: 'cek', para: 'EUR' }, ayar)).toEqual({ vade: '60', odeme: 'cek', para: 'EUR' })
    expect(yeniCariAlanlari({ vade: 0 }, ayar).vade).toBe(0)
    expect(yeniCariAlanlari({ vade: '' }, ayar).vade).toBe('45')
    expect(yeniCariAlanlari({ vade: null }, ayar).vade).toBe('45')
  })

  const satir1000 = { fiyat: 1000, miktar: 1, kdv: 20 } // genel 1200 TL = 120000 kuruş
  const siparis5000 = { id: 's1', tur: 'siparis', cari: 'c1', durum: 'acik', satirlar: [{ fiyat: 5000, miktar: 1, kdv: 20 }] } // 600000 kuruş

  it('risk kullanımı: bakiye + açık sipariş + bu belge + evrak, limit kuruşa çevrilir', () => {
    // limit 100.000 TL = 10000000 kuruş; toplam 9000000 + 600000 + 120000 + 250000 = 9970000; oran %99,7 → 100
    expect(
      riskKullanimi({
        limit: '100.000',
        bakiye: 9000000,
        belge: { id: 'b0', tur: 'teklif', cari: 'c1', durum: 'taslak', satirlar: [satir1000] },
        belgeler: [siparis5000],
        evraklar: [{ cari: 'c1', yon: 'alinan', durum: 'portfoyde', tutar: 250000 }],
        ayar: {},
      }),
    ).toEqual({
      kural: 'uyar',
      limit: 10000000,
      bakiye: 9000000,
      siparis: 600000,
      bu: 120000,
      evrak: 250000,
      teklif: 0,
      toplam: 9970000,
      oran: 100,
      asar: false,
    })
  })

  it('risk kullanımı: limit tam eşitse aşmaz, bir kuruş fazlası aşar', () => {
    const girdi = (bakiye: number): RiskGirdisi => ({
      limit: '100.000',
      bakiye,
      belge: { id: 'b0', tur: 'teklif', cari: 'c1', durum: 'taslak', satirlar: [satir1000] },
      belgeler: [],
      evraklar: [],
      ayar: {},
    })
    expect(riskKullanimi(girdi(10000000 - 120000))?.asar).toBe(false)
    expect(riskKullanimi(girdi(10000000 - 120000 + 1))?.asar).toBe(true)
  })

  it('risk kullanımı: limit yoksa, kural yok ise (hep hariç), belgede cari yoksa kural işlemez (null)', () => {
    const temel: RiskGirdisi = {
      limit: '100.000',
      bakiye: 0,
      belge: { id: 'b0', tur: 'teklif', cari: 'c1', durum: 'taslak', satirlar: [satir1000] },
      belgeler: [],
      evraklar: [],
      ayar: {},
    }
    expect(riskKullanimi({ ...temel, limit: '' })).toBeNull()
    expect(riskKullanimi({ ...temel, limit: undefined })).toBeNull()
    expect(riskKullanimi({ ...temel, ayar: { risk: 'yok' } })).toBeNull()
    expect(riskKullanimi({ ...temel, ayar: { risk: 'yok' }, hep: true })?.kural).toBe('yok')
    expect(riskKullanimi({ ...temel, belge: { ...temel.belge, cari: '' } })).toBeNull()
  })

  it('risk kararı: aşım yoksa geçer; aşımda kural engelle ise engeller, değilse uyarır', () => {
    const sonuc = (kural: string, asar: boolean) => ({
      kural,
      limit: 1,
      bakiye: 0,
      siparis: 0,
      bu: 0,
      evrak: 0,
      teklif: 0,
      toplam: 0,
      oran: 0,
      asar,
    })
    expect(riskKarari(null)).toBe('gec')
    expect(riskKarari(sonuc('engelle', false))).toBe('gec')
    expect(riskKarari(sonuc('engelle', true))).toBe('engelle')
    expect(riskKarari(sonuc('uyar', true))).toBe('uyar')
    expect(riskKarari(sonuc('yok', true))).toBe('uyar')
  })
})

// Kişisel alan adı taşıyan cari vakaları (e-posta, telefon, vergi no, ünvan) JSON'a giremez; tabloları elle yazılmıştır.
// Beklenenler prototipin kendi çıktısıdır; yeniden ölçmek için: node __eslik__/uret.mjs <prototip _kart klasörü> --kisisel
type AyarHam = CariAyarHam & Record<string, unknown>
type YeniKart = YeniCariGirdisi & { unvan?: string }
type YeniAlanlar = { vade: string | number; odeme: string; para: string }

// prototip eşliği 12 Aralık 2026'da uret.mjs ile ölçüldü; kişisel alan adları JSON'a giremediği için (depoya-giremeyecek-veri-standard §5.1) tablo testte
const BICIM_HATASI: [BicimDenetimi, BicimHatasi[]][] = [
  [{}, []],
  [{ vergiNo: '' }, []],
  [{ vergiNo: null }, []],
  [{ vergiNo: '1234567890' }, []],
  [{ vergiNo: '12345678901' }, []],
  [{ vergiNo: '123456789' }, [{ alan: 'vergiNo', sekme: 'bilgiler' }]],
  [{ vergiNo: '123456789012' }, [{ alan: 'vergiNo', sekme: 'bilgiler' }]],
  [{ vergiNo: ' 123 456 7890 ' }, []],
  [{ vergiNo: '12345-67890' }, [{ alan: 'vergiNo', sekme: 'bilgiler' }]],
  [{ vergiNo: 'ABC1234567' }, [{ alan: 'vergiNo', sekme: 'bilgiler' }]],
  [{ vade: '30' }, []],
  [{ vade: 30 }, []],
  [{ vade: 0 }, []],
  [{ vade: '' }, []],
  [{ vade: ' ' }, []],
  [{ vade: null }, []],
  [{ vade: '3O' }, [{ alan: 'vade', sekme: 'bilgiler' }]],
  [{ vade: '-5' }, [{ alan: 'vade', sekme: 'bilgiler' }]],
  [{ vade: '30.5' }, [{ alan: 'vade', sekme: 'bilgiler' }]],
  [{ risk: '250.000' }, []],
  [{ risk: '1.500,50' }, []],
  [{ risk: '250000' }, []],
  [{ risk: 250000 }, []],
  [{ risk: '250 000' }, []],
  [{ risk: 'abc' }, [{ alan: 'risk', sekme: 'bilgiler' }]],
  [{ risk: '-5' }, [{ alan: 'risk', sekme: 'bilgiler' }]],
  [{ risk: '5 TL' }, [{ alan: 'risk', sekme: 'bilgiler' }]],
  [{ risk: '' }, []],
  [{ risk: null }, []],
  [{ yetkililer: [] }, []],
  [{ yetkililer: null }, []],
  [{ yetkililer: [{ eposta: 'a@b.co' }] }, []],
  [{ yetkililer: [{ eposta: ' a@b.co ' }] }, []],
  [{ yetkililer: [{ eposta: 'a@b' }] }, [{ alan: 'eposta', sekme: 'yetkililer', i: 0 }]],
  [{ yetkililer: [{ eposta: 'a b@c.d' }] }, [{ alan: 'eposta', sekme: 'yetkililer', i: 0 }]],
  [{ yetkililer: [{ eposta: 'a@@b.c' }] }, [{ alan: 'eposta', sekme: 'yetkililer', i: 0 }]],
  [{ yetkililer: [{ eposta: 'x' }] }, [{ alan: 'eposta', sekme: 'yetkililer', i: 0 }]],
  [{ yetkililer: [{ eposta: '' }] }, []],
  [{ yetkililer: [{ tel: '05321234567' }] }, []],
  [{ yetkililer: [{ tel: '0532 123 45 67' }] }, []],
  [{ yetkililer: [{ tel: '+90 (532) 123-45-67' }] }, []],
  [{ yetkililer: [{ tel: '532.123.4567' }] }, [{ alan: 'tel', sekme: 'yetkililer', i: 0 }]],
  [{ yetkililer: [{ tel: '12345' }] }, [{ alan: 'tel', sekme: 'yetkililer', i: 0 }]],
  [{ yetkililer: [{ tel: 'abc' }] }, [{ alan: 'tel', sekme: 'yetkililer', i: 0 }]],
  [{ yetkililer: [{ tel: '123456789' }] }, [{ alan: 'tel', sekme: 'yetkililer', i: 0 }]],
  [{ yetkililer: [{ tel: '1234567890' }] }, []],
  [{ yetkililer: [{ tel: '+90 532' }] }, [{ alan: 'tel', sekme: 'yetkililer', i: 0 }]],
  [{ yetkililer: [{ tel: '' }] }, []],
  [{ yetkililer: [{ tel: null }] }, []],
  [{ yetkililer: [{ tel: '5321234567 ext' }] }, [{ alan: 'tel', sekme: 'yetkililer', i: 0 }]],
  [
    {
      vergiNo: '123',
      vade: 'x',
      risk: 'y',
      yetkililer: [
        { eposta: 'x', tel: 'y' },
        { eposta: 'ok@ok.com', tel: '5321234567' },
        { eposta: '', tel: '12' },
      ],
    },
    [
      { alan: 'vergiNo', sekme: 'bilgiler' },
      { alan: 'vade', sekme: 'bilgiler' },
      { alan: 'risk', sekme: 'bilgiler' },
      { alan: 'eposta', sekme: 'yetkililer', i: 0 },
      { alan: 'tel', sekme: 'yetkililer', i: 0 },
      { alan: 'tel', sekme: 'yetkililer', i: 2 },
    ],
  ],
]

// prototip eşliği 12 Aralık 2026'da uret.mjs ile ölçüldü; kişisel alan adları JSON'a giremediği için (depoya-giremeyecek-veri-standard §5.1) tablo testte
const HIZLI_HATA: [HizliCariGirdisi | null, BicimAlani[]][] = [
  [null, []],
  [{}, []],
  [{ vergiNo: '1234567890' }, []],
  [{ vergiNo: '123' }, ['vergiNo']],
  [{ eposta: 'a@b.co' }, []],
  [{ eposta: 'a@b' }, ['eposta']],
  [{ tel: '05321234567' }, []],
  [{ tel: '12345' }, ['tel']],
  [{ vergiNo: '123', eposta: 'x', tel: '1' }, ['vergiNo', 'eposta', 'tel']],
  [{ vergiNo: '12345678901', eposta: 'a@b.co', tel: '+90 532 123 45 67' }, []],
]

// prototip eşliği 12 Aralık 2026'da uret.mjs ile ölçüldü; kişisel alan adları JSON'a giremediği için (depoya-giremeyecek-veri-standard §5.1) tablo testte
const VERGI_NO: [string | null, boolean | null][] = [
  [null, null],
  ['', null],
  [' ', null],
  ['abc', null],
  ['1', false],
  ['123456789', false],
  ['1234567890', true],
  ['12345678901', false],
  ['123456789012', false],
  ['0000000001', true],
  ['0000000002', false],
  ['0000000003', false],
  ['0000000004', false],
  ['10000000146', true],
  ['10000000147', false],
  ['01234567890', false],
  ['00000000000', false],
  ['10 000 000 146', true],
  ['100-000-001-46', true],
  ['TR10000000146', true],
  ['1234567912', true],
  ['2469135829', true],
  ['3703703735', true],
  ['4938271643', true],
  ['6172839550', true],
  ['7407407460', true],
  ['8641975373', true],
  ['9876543282', true],
  ['1234567913', false],
  ['2469135820', false],
  ['3703703736', false],
  ['4938271644', false],
  ['6172839551', false],
  ['7407407461', false],
  ['8641975374', false],
  ['9876543283', false],
  ['19876543238', true],
  ['19753086414', true],
  ['29629629768', true],
  ['39506172980', true],
  ['49382716178', true],
  ['59259259332', true],
  ['69135802644', true],
  ['79012345898', true],
  ['19876543239', false],
  ['19753086415', false],
  ['29629629769', false],
  ['39506172981', false],
  ['49382716179', false],
  ['59259259333', false],
  ['69135802645', false],
  ['79012345899', false],
]

// prototip eşliği 12 Aralık 2026'da uret.mjs ile ölçüldü; kişisel alan adları JSON'a giremediği için (depoya-giremeyecek-veri-standard §5.1) tablo testte
// Yeni cari = boş kart + ayardan gelen üç alan (vade, para, ödeme); prototip çıktısı bu indirgemeyle bire bir örtüştü (17 ayar × tam kart).
const YENI_CARI_AYARLARI: [AyarHam | null, YeniAlanlar][] = [
  [null, { vade: '30', para: 'TRY', odeme: 'havale' }],
  [{}, { vade: '30', para: 'TRY', odeme: 'havale' }],
  [{ vade: '45' }, { vade: '45', para: 'TRY', odeme: 'havale' }],
  [{ vade: '' }, { vade: '30', para: 'TRY', odeme: 'havale' }],
  [{ vade: '  ' }, { vade: '30', para: 'TRY', odeme: 'havale' }],
  [{ vade: null }, { vade: '30', para: 'TRY', odeme: 'havale' }],
  [{ vade: 0 }, { vade: 0, para: 'TRY', odeme: 'havale' }],
  [{ vade: 15 }, { vade: 15, para: 'TRY', odeme: 'havale' }],
  [{ para: 'USD' }, { vade: '30', para: 'USD', odeme: 'havale' }],
  [{ para: '' }, { vade: '30', para: '', odeme: 'havale' }],
  [{ odeme: 'cek' }, { vade: '30', para: 'TRY', odeme: 'cek' }],
  [{ odeme: '' }, { vade: '30', para: 'TRY', odeme: '' }],
  [{ risk: 'engelle' }, { vade: '30', para: 'TRY', odeme: 'havale' }],
  [{ risk: 'yok' }, { vade: '30', para: 'TRY', odeme: 'havale' }],
  [{ riskTeklif: true }, { vade: '30', para: 'TRY', odeme: 'havale' }],
  [{ zVergi: true, zYetkili: true, zAdres: true, mutGun: '30' }, { vade: '30', para: 'TRY', odeme: 'havale' }],
  [{ ekAlan: 1 }, { vade: '30', para: 'TRY', odeme: 'havale' }],
]

// prototip eşliği 12 Aralık 2026'da uret.mjs ile ölçüldü; kişisel alan adları JSON'a giremediği için (depoya-giremeyecek-veri-standard §5.1) tablo testte
const BOS_KART: Cari = {
  id: null,
  kod: '',
  tur: 'tuzel',
  unvan: '',
  kisaAd: '',
  vergiDairesi: '',
  vergiNo: '',
  efatura: false,
  senaryo: 'ticari',
  eIrsaliye: false,
  sektor: '',
  web: '',
  anaCari: '',
  kanal: [],
  teslim: '',
  uyari: '',
  blokaj: false,
  blokajNeden: '',
  roller: ['musteri'],
  grup: '',
  bayi: false,
  vade: '',
  odeme: '',
  para: 'TRY',
  risk: '',
  sorumlu: '',
  etiket: '',
  not: '',
  pasif: false,
  yetkililer: [],
  adresler: [],
  fatura: { unvan: '', eposta: '', etiket: '', muhasebeKodu: '', tevkifat: '' },
  bankalar: [],
  teminatlar: [],
  dosyalar: [],
}

// prototip eşliği 12 Aralık 2026'da uret.mjs ile ölçüldü; kişisel alan adları JSON'a giremediği için (depoya-giremeyecek-veri-standard §5.1) tablo testte
const YENI_CARI_ALANLARI: [AyarHam | null, YeniKart, YeniAlanlar][] = [
  [null, {}, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [null, { unvan: 'A' }, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [null, { vade: '60' }, { vade: '60', odeme: 'havale', para: 'TRY' }],
  [null, { vade: 0 }, { vade: 0, odeme: 'havale', para: 'TRY' }],
  [null, { vade: '' }, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [null, { vade: null }, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [null, { odeme: 'cek' }, { vade: '30', odeme: 'cek', para: 'TRY' }],
  [null, { odeme: '' }, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [null, { para: 'EUR' }, { vade: '30', odeme: 'havale', para: 'EUR' }],
  [null, { para: '' }, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [null, { vade: '10', odeme: 'kart', para: 'USD' }, { vade: '10', odeme: 'kart', para: 'USD' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, {}, { vade: '45', odeme: 'kart', para: 'USD' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, { unvan: 'A' }, { vade: '45', odeme: 'kart', para: 'USD' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, { vade: '60' }, { vade: '60', odeme: 'kart', para: 'USD' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, { vade: 0 }, { vade: 0, odeme: 'kart', para: 'USD' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, { vade: '' }, { vade: '45', odeme: 'kart', para: 'USD' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, { vade: null }, { vade: '45', odeme: 'kart', para: 'USD' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, { odeme: 'cek' }, { vade: '45', odeme: 'cek', para: 'USD' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, { odeme: '' }, { vade: '45', odeme: 'kart', para: 'USD' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, { para: 'EUR' }, { vade: '45', odeme: 'kart', para: 'EUR' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, { para: '' }, { vade: '45', odeme: 'kart', para: 'USD' }],
  [{ vade: '45', odeme: 'kart', para: 'USD' }, { vade: '10', odeme: 'kart', para: 'USD' }, { vade: '10', odeme: 'kart', para: 'USD' }],
  [{ vade: '' }, {}, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [{ vade: '' }, { unvan: 'A' }, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [{ vade: '' }, { vade: '60' }, { vade: '60', odeme: 'havale', para: 'TRY' }],
  [{ vade: '' }, { vade: 0 }, { vade: 0, odeme: 'havale', para: 'TRY' }],
  [{ vade: '' }, { vade: '' }, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [{ vade: '' }, { vade: null }, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [{ vade: '' }, { odeme: 'cek' }, { vade: '30', odeme: 'cek', para: 'TRY' }],
  [{ vade: '' }, { odeme: '' }, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [{ vade: '' }, { para: 'EUR' }, { vade: '30', odeme: 'havale', para: 'EUR' }],
  [{ vade: '' }, { para: '' }, { vade: '30', odeme: 'havale', para: 'TRY' }],
  [{ vade: '' }, { vade: '10', odeme: 'kart', para: 'USD' }, { vade: '10', odeme: 'kart', para: 'USD' }],
  [{ vade: 0, para: 'EUR' }, {}, { vade: 0, odeme: 'havale', para: 'EUR' }],
  [{ vade: 0, para: 'EUR' }, { unvan: 'A' }, { vade: 0, odeme: 'havale', para: 'EUR' }],
  [{ vade: 0, para: 'EUR' }, { vade: '60' }, { vade: '60', odeme: 'havale', para: 'EUR' }],
  [{ vade: 0, para: 'EUR' }, { vade: 0 }, { vade: 0, odeme: 'havale', para: 'EUR' }],
  [{ vade: 0, para: 'EUR' }, { vade: '' }, { vade: 0, odeme: 'havale', para: 'EUR' }],
  [{ vade: 0, para: 'EUR' }, { vade: null }, { vade: 0, odeme: 'havale', para: 'EUR' }],
  [{ vade: 0, para: 'EUR' }, { odeme: 'cek' }, { vade: 0, odeme: 'cek', para: 'EUR' }],
  [{ vade: 0, para: 'EUR' }, { odeme: '' }, { vade: 0, odeme: 'havale', para: 'EUR' }],
  [{ vade: 0, para: 'EUR' }, { para: 'EUR' }, { vade: 0, odeme: 'havale', para: 'EUR' }],
  [{ vade: 0, para: 'EUR' }, { para: '' }, { vade: 0, odeme: 'havale', para: 'EUR' }],
  [{ vade: 0, para: 'EUR' }, { vade: '10', odeme: 'kart', para: 'USD' }, { vade: '10', odeme: 'kart', para: 'USD' }],
]

/** JSON'daki bütün nesne anahtarları (kapı R1'in baktığı şey): kişisel alan adı bu kümede olamaz. */
function butunAnahtarlar(x: unknown, cikti = new Set<string>()): Set<string> {
  if (Array.isArray(x)) x.forEach((e) => butunAnahtarlar(e, cikti))
  else if (x !== null && typeof x === 'object') {
    for (const [k, v] of Object.entries(x)) {
      cikti.add(k)
      butunAnahtarlar(v, cikti)
    }
  }
  return cikti
}

describe('cari alanı: prototiple eşlik (__eslik__/cari.json + testteki tablolar)', () => {
  it('eşlik dosyası ve tablolar beklenen boyuttadır (boş dosya yeşil sayılmaz)', () => {
    expect(eslik.kaynak).toBe('prototip _kart/cari.js (+ belge.js risk), ADM-16')
    expect(eslik.gruplar.cariKod.length).toBeGreaterThanOrEqual(10)
    expect(eslik.gruplar.riskTL.length).toBeGreaterThanOrEqual(19)
    expect(eslik.gruplar.cariAyar.length).toBeGreaterThanOrEqual(17)
    expect(eslik.gruplar.riskKullanimi.length).toBeGreaterThanOrEqual(45)
    expect(BICIM_HATASI.length).toBeGreaterThanOrEqual(51)
    expect(HIZLI_HATA.length).toBeGreaterThanOrEqual(10)
    expect(VERGI_NO.length).toBeGreaterThanOrEqual(52)
    expect(YENI_CARI_AYARLARI.length).toBeGreaterThanOrEqual(17)
    expect(YENI_CARI_ALANLARI.length).toBeGreaterThanOrEqual(44)
  })

  it('eşlik JSON dosyasında kişisel alan adı yok (depoya-giremeyecek-veri-standard §5.1)', () => {
    const adlar = butunAnahtarlar(eslik)
    const yasak = ['eposta', 'tel', 'vergiNo', 'unvan', 'kisaAd', 'ad', 'adres', 'adresler', 'yetkililer', 'email', 'phone']
    expect(yasak.filter((a) => adlar.has(a))).toEqual([])
  })

  it('cariKod', () => {
    eslik.gruplar.cariKod.forEach((v, i) => expect(cariKod(v.girdi), `vaka ${i}`).toBe(v.beklenen))
  })

  it('bicimHata (tablo)', () => {
    BICIM_HATASI.forEach(([girdi, beklenen], i) => {
      expect(bicimHata(girdi), `vaka ${i}: ${JSON.stringify(girdi)}`).toEqual(beklenen)
    })
  })

  it('hizliHata (tablo)', () => {
    HIZLI_HATA.forEach(([girdi, beklenen], i) => {
      expect(hizliHata(girdi), `vaka ${i}: ${JSON.stringify(girdi)}`).toEqual(beklenen)
    })
  })

  it('vergiGecerli (tablo)', () => {
    VERGI_NO.forEach(([girdi, beklenen], i) => {
      expect(vergiGecerli(girdi), `vaka ${i}: ${JSON.stringify(girdi)}`).toBe(beklenen)
    })
  })

  it('riskTL', () => {
    eslik.gruplar.riskTL.forEach((v, i) => {
      expect(riskTL(v.girdi), `vaka ${i}: ${JSON.stringify(v.girdi)}`).toBe(v.beklenen)
    })
  })

  it('cariAyar', () => {
    eslik.gruplar.cariAyar.forEach((v, i) => {
      expect(jsonEsdeger(cariAyar(v.girdi)), `vaka ${i}: ${JSON.stringify(v.girdi)}`).toEqual(v.beklenen)
    })
  })

  it('bosCari ve yeniCari (tablo)', () => {
    expect(jsonEsdeger(bosCari())).toEqual(BOS_KART)
    YENI_CARI_AYARLARI.forEach(([ham, ayardan], i) => {
      expect(jsonEsdeger(yeniCari(cariAyar(ham))), `vaka ${i}: ${JSON.stringify(ham)}`).toEqual({ ...BOS_KART, ...ayardan })
    })
  })

  it('yeniCariAlanlari (tablo)', () => {
    YENI_CARI_ALANLARI.forEach(([ham, kart, beklenen], i) => {
      expect(jsonEsdeger(yeniCariAlanlari(kart, cariAyar(ham))), `vaka ${i}: ${JSON.stringify([ham, kart])}`).toEqual(beklenen)
    })
  })

  it('riskKullanimi', () => {
    eslik.gruplar.riskKullanimi.forEach((v, i) => {
      expect(jsonEsdeger(riskKullanimi(v.girdi)), `vaka ${i}: ${JSON.stringify(v.girdi).slice(0, 240)}`).toEqual(v.beklenen)
    })
  })
})
