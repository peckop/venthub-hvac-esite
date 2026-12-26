// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { satirlariAyristir } from './satirlari-ayristir'
import { paketOkuyucu, xlsxDosyasiniOku } from './xlsx-baglayici'
import { testDosyasi, xlsxBayti } from './xlsx-test-destek'

/**
 * GERÇEK .xlsx baytı üstünde test: bayt dizisi `xlsx-test-destek.ts` ile (OOXML + sıkıştırmasız zip) kurulur, `read-excel-file/browser`
 * girişi (bağlayıcının kullandığı) Node'un yerleşik `Blob`u ile çalışır; node girişine ihtiyaç duyulmadı.
 */
const BASLIK = ['model_kodu', 'model_adi', 'fiyat', 'sitede']

describe('gerçek .xlsx: paketin hücre tipleri (ölçüm)', () => {
  it('sayı, ondalık, metin, tarih, mantıksal, formül sonucu, boş hücre', async () => {
    const dosya = testDosyasi(
      'a.xlsx',
      xlsxBayti([
        {
          ad: 'Urunler',
          satirlar: [
            ['model_kodu', 'deger'],
            ['SAYI', 1250],
            ['ONDALIK', 12.5],
            ['METIN', '1.250,00'],
            ['TARIH', { tarih: '2026-12-26' }],
            ['MANTIK', true],
            ['FORMUL', { formul: 'B2*2', deger: 2500 }],
            ['BOS', null],
          ],
        },
      ]),
    )
    const satirlar = await paketOkuyucu(dosya)
    const deger = (kod: string) => satirlar.find((s) => s[0] === kod)?.[1]
    expect(deger('SAYI')).toBe(1250)
    expect(deger('ONDALIK')).toBe(12.5)
    expect(deger('METIN')).toBe('1.250,00')
    expect(deger('TARIH')).toBeInstanceOf(Date)
    expect((deger('TARIH') as Date).toISOString().slice(0, 10)).toBe('2026-12-26')
    expect(deger('MANTIK')).toBe(true)
    expect(deger('FORMUL')).toBe(2500)
    expect(deger('BOS')).toBeNull()
  })

  it('iki sayfalı dosyada yalnız İLK sayfa okunur', async () => {
    const dosya = testDosyasi(
      'a.xlsx',
      xlsxBayti([
        { ad: 'Ilk', satirlar: [['model_kodu'], ['BIRINCI']] },
        { ad: 'Ikinci', satirlar: [['model_kodu'], ['IKINCI']] },
      ]),
    )
    const s = await xlsxDosyasiniOku(dosya)
    if (!s.ok) throw new Error(`ret: ${s.sebep}`)
    expect(s.giris.satirlar).toEqual([['BIRINCI']])
  })
})

describe('gerçek .xlsx: xlsxDosyasiniOku → IceAktarGirisi → satır ayrıştırma', () => {
  const dosya = () =>
    testDosyasi(
      'urunler.xlsx',
      xlsxBayti([
        {
          ad: 'Urunler',
          satirlar: [
            [],
            BASLIK,
            ['A-1', 'Fan', 1250, 'evet'],
            [],
            ['B-2', 'Fan 2', 12.5, null],
            ['C-3', 'Fan 3', '1.250,00', { tarih: '2026-12-26' }],
            ['D-4', 'Fan 4', { formul: 'C5*2', deger: 25 }, 'hayır'],
          ],
        },
      ]),
    )

  it('ilk dolu satır başlık, satır numaraları dosyadaki gerçek satır, hücreler dizeye döner', async () => {
    const s = await xlsxDosyasiniOku(dosya())
    if (!s.ok) throw new Error(`ret: ${s.sebep}`)
    expect(s.giris.baslik).toEqual(BASLIK)
    expect(s.giris.satirNolari).toEqual([3, 5, 6, 7])
    expect(s.giris.satirlar).toEqual([
      ['A-1', 'Fan', '1250', 'evet'],
      ['B-2', 'Fan 2', '12,5', ''],
      ['C-3', 'Fan 3', '1.250,00', '2026-12-26'],
      ['D-4', 'Fan 4', '25', 'hayır'],
    ])
  })

  it('ortak hat: ayrıştırma bu girişi okur; "1250" ve "12,5" doğru sayı olur', async () => {
    const s = await xlsxDosyasiniOku(dosya())
    if (!s.ok) throw new Error('ret')
    const a = satirlariAyristir(s.giris)
    if (!a.ok) throw new Error('ret')
    expect(a.satirlar.map((r) => r.satirNo)).toEqual([3, 5, 6, 7])
    expect(a.satirlar.map((r) => r.deger.fiyat)).toEqual(['1250', '12,5', '1.250,00', '25'])
  })
})

describe('gerçek bayt: okunamayan dosyalar → okunamadi', () => {
  it('parolalı (OLE/CFB başlıklı) dosya', async () => {
    const cfb = new Uint8Array(2048)
    cfb.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    expect(await xlsxDosyasiniOku(testDosyasi('sifreli.xlsx', cfb))).toEqual({ ok: false, sebep: 'okunamadi' })
  })

  it('kesik zip ve zip olmayan bayt', async () => {
    const tam = xlsxBayti([{ ad: 'A', satirlar: [['model_kodu'], ['X']] }])
    expect(await xlsxDosyasiniOku(testDosyasi('kesik.xlsx', tam.slice(0, Math.floor(tam.length / 2))))).toEqual({ ok: false, sebep: 'okunamadi' })
    expect(await xlsxDosyasiniOku(testDosyasi('metin.xlsx', new TextEncoder().encode('bu bir xlsx degil')))).toEqual({ ok: false, sebep: 'okunamadi' })
  })

  it('geçerli zip ama xlsx değil (kitap parçası yok)', async () => {
    const dosya = testDosyasi('bos.xlsx', xlsxBayti([]))
    const s = await xlsxDosyasiniOku(dosya)
    expect(s.ok).toBe(false)
  })

  it('yalnız başlığı olan dosya: bos', async () => {
    expect(await xlsxDosyasiniOku(testDosyasi('a.xlsx', xlsxBayti([{ ad: 'A', satirlar: [['model_kodu']] }])))).toEqual({ ok: false, sebep: 'bos' })
  })
})
