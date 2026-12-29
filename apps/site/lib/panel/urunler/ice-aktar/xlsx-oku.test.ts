// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { satirlariAyristir } from './satirlari-ayristir'
import { hucreyiMetneCevir, ICE_AKTAR_MAKS_ACILMIS_BAYT, ICE_AKTAR_MAKS_HAM_SATIR, xlsxOku, type XlsxOkuyucu, type XlsxSatir } from './xlsx-oku'
import { testDosyasi, xlsxBayti } from './xlsx-test-destek'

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

  it('paketin döndürdüğü ham satır sayısı tavanı aşarsa dolu satır taranmadan cokSatir', async () => {
    const ham: XlsxSatir[] = [['model_kodu'], ...Array.from({ length: ICE_AKTAR_MAKS_HAM_SATIR }, () => [])]
    expect(await xlsxOku(dosya('a.xlsx'), okuyucu(ham))).toEqual({ ok: false, sebep: 'cokSatir' })
  })
})

/** Yalnız bildirilen boyutları taşıyan en küçük zip: tek merkez dizin kaydı + bitiş kaydı (yerel başlık ve veri yok). */
function zipBildirimi(girdiler: readonly { readonly boyut: number }[], { zip64 = false } = {}): Blob & { readonly name: string } {
  const kayitlar = girdiler.map(({ boyut }, i) => {
    const ad = new TextEncoder().encode(`xl/sayfa${i}.xml`)
    const k = new DataView(new ArrayBuffer(46 + ad.length))
    k.setUint32(0, 0x02014b50, true)
    k.setUint32(20, 10, true)
    k.setUint32(24, zip64 ? 0xffffffff : boyut, true)
    k.setUint16(28, ad.length, true)
    new Uint8Array(k.buffer).set(ad, 46)
    return new Uint8Array(k.buffer)
  })
  const cdBoyu = kayitlar.reduce((t, k) => t + k.length, 0)
  const bitis = new DataView(new ArrayBuffer(22))
  bitis.setUint32(0, 0x06054b50, true)
  bitis.setUint16(8, kayitlar.length, true)
  bitis.setUint16(10, kayitlar.length, true)
  bitis.setUint32(12, cdBoyu, true)
  bitis.setUint32(16, 0, true)
  const bayt = new Uint8Array(cdBoyu + 22)
  let yer = 0
  for (const k of kayitlar) {
    bayt.set(k, yer)
    yer += k.length
  }
  bayt.set(new Uint8Array(bitis.buffer), yer)
  return Object.assign(new Blob([bayt]), { name: 'a.xlsx' })
}

describe('xlsx açılmış boyut tavanı (paketten önce, merkez dizindeki bildirilen boyutlar)', () => {
  it('toplam açılmış boyut tavanı aşarsa okuyucu çağrılmadan okunamadi', async () => {
    const oku = vi.fn(okuyucu([['a']]))
    expect(await xlsxOku(zipBildirimi([{ boyut: ICE_AKTAR_MAKS_ACILMIS_BAYT }, { boyut: 1 }]), oku)).toEqual({ ok: false, sebep: 'okunamadi' })
    expect(await xlsxOku(zipBildirimi([{ boyut: 3_000_000_000 }]), oku)).toEqual({ ok: false, sebep: 'okunamadi' })
    expect(oku).not.toHaveBeenCalled()
  })

  it('zip64 işaretli boyut (4 GB üstü) tavan aşımı sayılır', async () => {
    const oku = vi.fn(okuyucu([['a']]))
    expect(await xlsxOku(zipBildirimi([{ boyut: 1 }], { zip64: true }), oku)).toEqual({ ok: false, sebep: 'okunamadi' })
    expect(oku).not.toHaveBeenCalled()
  })

  it('bitiş kaydı bulunduktan sonra tutarsız dizin reddedilir: girdi sayısı kayıttan fazla, bozuk girdi imzası, zip64 konumlayıcı', async () => {
    const oku = vi.fn(okuyucu([['a']]))
    const temel = new Uint8Array(await zipBildirimi([{ boyut: 1 }]).arrayBuffer())
    const bitisYeri = temel.length - 22
    const degistir = (bicim: (v: DataView, bayt: Uint8Array) => Uint8Array | void): Blob & { readonly name: string } => {
      const kopya = new Uint8Array(temel)
      const sonuc = bicim(new DataView(kopya.buffer), kopya)
      return Object.assign(new Blob([Uint8Array.from(sonuc ?? kopya)]), { name: 'a.xlsx' })
    }
    const fazlaGirdi = degistir((v) => {
      v.setUint16(bitisYeri + 8, 2, true)
      v.setUint16(bitisYeri + 10, 2, true)
    })
    const bozukImza = degistir((v) => v.setUint32(0, 0x12345678, true))
    const zip64Konumlayici = degistir((_v, bayt) => {
      const yeni = new Uint8Array(bayt.length + 20)
      yeni.set(bayt.subarray(0, bitisYeri), 0)
      new DataView(yeni.buffer).setUint32(bitisYeri, 0x07064b50, true)
      yeni.set(bayt.subarray(bitisYeri), bitisYeri + 20)
      return yeni
    })
    // en uzun açıklama (65535 bayt) bitiş kaydını pencerenin başına iter; konumlayıcı yine de görülür
    const uzunAciklamaKonumlayici = degistir((_v, bayt) => {
      const aciklama = 0xffff
      const yeni = new Uint8Array(bayt.length + 20 + aciklama)
      yeni.set(bayt.subarray(0, bitisYeri), 0)
      new DataView(yeni.buffer).setUint32(bitisYeri, 0x07064b50, true)
      yeni.set(bayt.subarray(bitisYeri), bitisYeri + 20)
      new DataView(yeni.buffer).setUint16(bitisYeri + 20 + 20, aciklama, true)
      return yeni
    })
    for (const dosyaBlob of [fazlaGirdi, bozukImza, zip64Konumlayici, uzunAciklamaKonumlayici]) {
      expect(await xlsxOku(dosyaBlob, oku)).toEqual({ ok: false, sebep: 'okunamadi' })
    }
    expect(oku).not.toHaveBeenCalled()
  })

  it('tavanın altındaki bildirim okuyucuya geçer; zip olmayan bayt da okuyucuya bırakılır (okunamadi kararı paketindir)', async () => {
    const oku = vi.fn(okuyucu([['model_kodu'], ['A-1']]))
    expect((await xlsxOku(zipBildirimi([{ boyut: ICE_AKTAR_MAKS_ACILMIS_BAYT - 1 }]), oku)).ok).toBe(true)
    expect((await xlsxOku(dosya('b.xlsx'), oku)).ok).toBe(true)
    expect(oku).toHaveBeenCalledTimes(2)
  })

  it('gerçek bir .xlsx tavanın çok altındadır ve geçer', async () => {
    const oku = vi.fn(okuyucu([['model_kodu'], ['A-1']]))
    const gercek = testDosyasi('c.xlsx', xlsxBayti([{ ad: 'U', satirlar: [['model_kodu'], ['A-1']] }]))
    expect((await xlsxOku(gercek, oku)).ok).toBe(true)
  })
})
