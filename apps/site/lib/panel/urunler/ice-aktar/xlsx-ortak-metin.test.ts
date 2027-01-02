// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { paketOkuyucu, xlsxDosyasiniOku } from './xlsx-baglayici'
import { testDosyasi, xlsxBayti, type TestSayfasi } from './xlsx-test-destek'

/**
 * Excel'in yazdığı biçim: metinler `xl/sharedStrings.xml`'de, hücre `t="s"` + indeks; zengin metin `<r>` parçalarıdır;
 * tarih yerleşik `numFmtId` (14, 15, 22) ile biçimli seri sayısıdır. Hepsi gerçek bayt, bağlayıcı üzerinden okunur.
 */
const metinOlarak = (bayt: Uint8Array): string => new TextDecoder('latin1').decode(bayt)
const say = (metin: string, parca: string): number => metin.split(parca).length - 1

describe('sharedStrings (ortak metin tablosu)', () => {
  const sayfa: TestSayfasi = {
    ad: 'Urunler',
    satirlar: [
      ['model_kodu', 'model_adi', 'seri'],
      ['A-1', 'Fan', 'Kanal Fanı'],
      ['B-2', 'Fan', 'Kanal Fanı'],
      ['C-3', 'Fan', 'Kanal Fanı'],
    ],
  }

  it('aynı metin birden çok hücrede AYNI indeksi alır (bayt düzeyinde ölçüldü)', () => {
    const bayt = xlsxBayti([sayfa], { ortakMetin: true })
    const ham = metinOlarak(bayt)
    expect(ham).toContain('xl/sharedStrings.xml')
    // benzersiz metin: 3 başlık + 3 kod + 'Fan' + 'Kanal Fanı' = 8 girdi; 4 satır x 3 sütun = 12 hücre, hepsi t="s"
    expect(say(ham, '<si>')).toBe(8)
    expect(say(ham, 't="s"')).toBe(12)
    expect(say(ham, 'inlineStr')).toBe(0)
  })

  it('bağlayıcı başlık ve değer hücrelerini sharedStrings\'ten doğru okur', async () => {
    const s = await xlsxDosyasiniOku(testDosyasi('a.xlsx', xlsxBayti([sayfa], { ortakMetin: true })))
    if (!s.ok) throw new Error(`ret: ${s.sebep}`)
    expect(s.giris.baslik).toEqual(['model_kodu', 'model_adi', 'seri'])
    expect(s.giris.satirlar).toEqual([
      ['A-1', 'Fan', 'Kanal Fanı'],
      ['B-2', 'Fan', 'Kanal Fanı'],
      ['C-3', 'Fan', 'Kanal Fanı'],
    ])
    expect(s.giris.satirNolari).toEqual([2, 3, 4])
  })
})

describe('zengin metin (<si><r>… parçaları)', () => {
  it('birden çok <r> parçası (<rPr> taşıyan) tek birleşik dize olur', async () => {
    const bayt = xlsxBayti([{ ad: 'A', satirlar: [['model_kodu', 'model_adi'], ['K-1', { zengin: ['Kanal', ' Fanı', ' 160'] }]] }], { ortakMetin: true })
    const ham = metinOlarak(bayt)
    expect(say(ham, '<r>')).toBe(3)
    expect(say(ham, '<rPr>')).toBe(3)
    const satirlar = await paketOkuyucu(testDosyasi('a.xlsx', bayt))
    expect(satirlar[1]?.[1]).toBe('Kanal Fanı 160')
  })

  it('xml:space="preserve" iç boşluğu korunur; dış boşluk paketin kırpmasıyla gider', async () => {
    const bayt = xlsxBayti([{ ad: 'A', satirlar: [['model_kodu', 'model_adi'], ['K-1', { zengin: ['A ', ' B'] }], ['K-2', { zengin: ['  baş', 'son  '] }]] }])
    const satirlar = await paketOkuyucu(testDosyasi('a.xlsx', bayt))
    expect(satirlar[1]?.[1]).toBe('A  B')
    expect(satirlar[2]?.[1]).toBe('başson')
  })

  it('bağlayıcı hattında zengin metin hücresi düz metinle aynı biçimde gelir', async () => {
    const s = await xlsxDosyasiniOku(testDosyasi('a.xlsx', xlsxBayti([{ ad: 'A', satirlar: [['model_kodu', 'model_adi'], ['K-1', { zengin: ['Kanal', ' Fanı'] }]] }])))
    if (!s.ok) throw new Error(`ret: ${s.sebep}`)
    expect(s.giris.satirlar).toEqual([['K-1', 'Kanal Fanı']])
  })
})

describe('tarih: yerleşik biçim kimlikleri', () => {
  const SERI = 46382 // 2026-12-26 (1900 sistemi; 46017 = 2025-12-26)

  it.each([
    [14, 1 as const],
    [15, 2 as const],
    [22, 3 as const],
  ])('numFmtId %i: seri sayısı Date döner ve bağlayıcı "2026-12-26" yazar', async (_id, stil) => {
    const bayt = xlsxBayti([{ ad: 'A', satirlar: [['model_kodu', 'tarih'], ['K-1', { seri: SERI, stil }]] }])
    const satirlar = await paketOkuyucu(testDosyasi('a.xlsx', bayt))
    const d = satirlar[1]?.[1]
    expect(d).toBeInstanceOf(Date)
    expect((d as Date).toISOString().slice(0, 10)).toBe('2026-12-26')
    const s = await xlsxDosyasiniOku(testDosyasi('a.xlsx', bayt))
    if (!s.ok) throw new Error('ret')
    expect(s.giris.satirlar).toEqual([['K-1', '2026-12-26']])
  })

  it('stilsiz (genel) seri sayısı Date DEĞİL, sayıdır', async () => {
    const satirlar = await paketOkuyucu(testDosyasi('a.xlsx', xlsxBayti([{ ad: 'A', satirlar: [['k', 'v'], ['K-1', SERI]] }])))
    expect(satirlar[1]?.[1]).toBe(SERI)
  })

  it('1904 tarih sistemi: aynı gün için seri 1462 eksik; paket bunu tanır mı (ölçüm)', async () => {
    const bayt = xlsxBayti([{ ad: 'A', satirlar: [['k', 'v'], ['K-1', { seri: SERI - 1462 }]] }], { tarih1904: true })
    const satirlar = await paketOkuyucu(testDosyasi('a.xlsx', bayt))
    const d = satirlar[1]?.[1]
    expect(d).toBeInstanceOf(Date)
    expect((d as Date).toISOString().slice(0, 10)).toBe('2026-12-26')
  })

  it('saatli değer (seri + kesir) saat bilgisini taşır; bağlayıcı yalnız günü yazar', async () => {
    const bayt = xlsxBayti([{ ad: 'A', satirlar: [['model_kodu', 'tarih'], ['K-1', { seri: SERI + 0.5, stil: 3 }]] }])
    const satirlar = await paketOkuyucu(testDosyasi('a.xlsx', bayt))
    expect((satirlar[1]?.[1] as Date).toISOString()).toBe('2026-12-26T12:00:00.000Z')
    const s = await xlsxDosyasiniOku(testDosyasi('a.xlsx', bayt))
    if (!s.ok) throw new Error('ret')
    expect(s.giris.satirlar).toEqual([['K-1', '2026-12-26']])
  })
})
