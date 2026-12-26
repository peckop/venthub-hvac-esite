// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { satirlariAyristir } from './satirlari-ayristir'
import { hucreyiMetneCevir, xlsxOku, type XlsxOkuyucu, type XlsxSatir } from './xlsx-oku'

/**
 * NOT: gerçek .xlsx baytıyla test BU DOSYADA YOKTUR (paket `read-excel-file` kurulmadı); burada okuyucu sahtedir ve yalnız
 * kapı sırası, sınırlar ve hücre dönüşümü ölçülür. Gerçek dosya testi paket kurulunca yazılır.
 */
const dosya = (ad: string, boyut = 100): Blob & { readonly name: string } => Object.assign(new Blob([new Uint8Array(Math.min(boyut, 100))]), { name: ad })
const okuyucu = (satirlar: readonly XlsxSatir[]): XlsxOkuyucu => async () => satirlar

describe('hücre → dize', () => {
  it('sayı, ondalık, boş, tarih, mantıksal', () => {
    expect(hucreyiMetneCevir(1250)).toBe('1250')
    expect(hucreyiMetneCevir(1.123)).toBe('1,123')
    expect(hucreyiMetneCevir(-0.5)).toBe('-0,5')
    expect(hucreyiMetneCevir(1e-7)).toBe('0,0000001')
    expect(hucreyiMetneCevir(Number.NaN)).toBe('')
    expect(hucreyiMetneCevir(null)).toBe('')
    expect(hucreyiMetneCevir(undefined)).toBe('')
    expect(hucreyiMetneCevir(new Date('2026-12-26T00:00:00Z'))).toBe('2026-12-26')
    expect(hucreyiMetneCevir(new Date('x'))).toBe('')
    expect(hucreyiMetneCevir(true)).toBe('true')
    expect(hucreyiMetneCevir('  a ')).toBe('  a ')
  })
})

describe('xlsx okuma', () => {
  it('kapı paketten ÖNCE çalışır: uzantı ya da boyut reddinde okuyucu çağrılmaz', async () => {
    const oku = vi.fn(okuyucu([['a']]))
    expect(await xlsxOku(dosya('a.xls'), oku)).toEqual({ ok: false, sebep: 'uzanti' })
    expect(await xlsxOku(dosya('a.csv'), oku)).toEqual({ ok: false, sebep: 'uzanti' })
    const buyuk = Object.defineProperty(dosya('a.xlsx'), 'size', { value: 5 * 1024 * 1024 + 1 })
    expect(await xlsxOku(buyuk, oku)).toEqual({ ok: false, sebep: 'boyut' })
    const bos = Object.defineProperty(dosya('a.xlsx'), 'size', { value: 0 })
    expect(await xlsxOku(bos, oku)).toEqual({ ok: false, sebep: 'bos' })
    expect(oku).not.toHaveBeenCalled()
  })

  it('okuyucu hata verirse okunamadi (bozuk ya da parolalı dosya)', async () => {
    const bozuk: XlsxOkuyucu = async () => {
      throw new Error('bozuk')
    }
    expect(await xlsxOku(dosya('a.xlsx'), bozuk)).toEqual({ ok: false, sebep: 'okunamadi' })
  })

  it('ilk dolu satır başlık; satır numarası dosyadaki gerçek satır; boş satırlar atlanır; hücreler dizeye döner', async () => {
    const s = await xlsxOku(
      dosya('a.xlsx'),
      okuyucu([[], ['model_kodu', 'fiyat', 'stok'], ['A-1', 1250, null], [null, '', ''], ['B-2', 12.5, 3]]),
    )
    if (!s.ok) throw new Error('ret')
    expect(s.giris.baslik).toEqual(['model_kodu', 'fiyat', 'stok'])
    expect(s.giris.satirlar).toEqual([['A-1', '1250', ''], ['B-2', '12,5', '3']])
    expect(s.giris.satirNolari).toEqual([3, 5])
    // ortak hat: ayrıştırma bu girişi aynen kabul eder ve gerçek satır numarasını korur
    const a = satirlariAyristir(s.giris)
    if (!a.ok) throw new Error('ret')
    expect(a.satirlar.map((r) => r.satirNo)).toEqual([3, 5])
    expect(a.satirlar[1]?.deger.fiyat).toBe('12,5')
  })

  it('veri yoksa bos', async () => {
    expect(await xlsxOku(dosya('a.xlsx'), okuyucu([]))).toEqual({ ok: false, sebep: 'bos' })
    expect(await xlsxOku(dosya('a.xlsx'), okuyucu([['model_kodu'], [null]]))).toEqual({ ok: false, sebep: 'bos' })
  })

  it('5000 satır okumadan sonra da denetlenir: sınır kabul, bir fazlası ret, sondaki boş satırlar sayılmaz', async () => {
    const baslik: XlsxSatir = ['model_kodu']
    const veri = (n: number): XlsxSatir[] => Array.from({ length: n }, (_, i) => [`K${i}`])
    expect((await xlsxOku(dosya('a.xlsx'), okuyucu([baslik, ...veri(5000), ...Array.from({ length: 3000 }, () => [])]))).ok).toBe(true)
    expect(await xlsxOku(dosya('a.xlsx'), okuyucu([baslik, ...veri(5001)]))).toEqual({ ok: false, sebep: 'cokSatir' })
  })
})
