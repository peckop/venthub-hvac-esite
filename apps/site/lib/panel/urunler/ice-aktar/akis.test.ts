// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { dosyayiOnizle, parcala, uyariListesi, yazimiYurut, type DosyaOkuyucular } from './akis'
import type { OnizlemeBaglami } from './onizleme'
import type { IceAktarGirisi, TeknikAlanlar, Uyari } from './tipler'
import { trMetin } from './test-destek'
import { YAZIM_PARCA_UST, type YazimRaporu, type YazimSatiri, type YazimSonucu } from './yaz-tipleri'

const TEKNIK: TeknikAlanlar = { debi: { tip: 'sayi', birim: 'm³/h' } }
const BAGLAM: OnizlemeBaglami = {
  mevcut: new Map([['VAR-1', { kaynak: 'panel', guncelleme: '2026-12-24T22:15:03.123456+00:00' }]]),
  seriler: [{ id: 'seri-1', ad: 'Kanal Fanı' }],
  turler: [{ id: 'tur-1', adTr: 'Kanal Tipi Fanlar' }],
  teknik: TEKNIK,
}

const dosya = (ad: string, icerik: string): File => new File([icerik], ad)
const CSV = 'model_kodu;model_adi;seri;tur\r\nVAR-1;Eski ad;;\r\nYENI-1;Yeni model;Kanal Fanı;Kanal Tipi Fanlar\r\n;adsız;;\r\n'

describe('dosyayiOnizle (dosya kapısı → okuma → eşleme → önizleme)', () => {
  it('geçerli CSV: giriş korunur (hata dosyası için), özet doğru, hatalı satır dosyadaki gerçek satırda', async () => {
    const s = await dosyayiOnizle(dosya('urunler.csv', CSV), BAGLAM)
    if (!s.ok) throw new Error('kabul beklenirdi')
    expect(s.giris.baslik).toEqual(['model_kodu', 'model_adi', 'seri', 'tur'])
    expect(s.onizleme.ozet).toMatchObject({ yeni: 1, guncel: 1, hatali: 1 })
    expect(s.onizleme.hatalar[0]).toMatchObject({ satirNo: 4, hata: 'kod-yok' })
  })

  it.each([
    ['uzantı', dosya('urunler.xls', CSV), 'uzanti'],
    ['boş dosya', dosya('urunler.csv', ''), 'bos'],
    ['yalnız başlık', dosya('urunler.csv', 'model_kodu;model_adi\r\n'), 'bos'],
    ['model_kodu sütunu yok', dosya('urunler.csv', 'ad;seri\r\nA;B\r\n'), 'kodSutunuYok'],
    ['kapanmamış tırnak', dosya('urunler.csv', 'model_kodu\r\n"A\r\n'), 'kapanmamisTirnak'],
    ['tekrar eden başlık', dosya('urunler.csv', 'model_kodu;model_kodu\r\nA;B\r\n'), 'tekrarBaslik'],
  ] as const)('%s: dosyanın TAMAMI reddedilir', async (_ad, d, sebep) => {
    const s = await dosyayiOnizle(d, BAGLAM)
    expect(s).toMatchObject({ ok: false, sebep })
  })

  it('5 MB üstü dosya okuyucuya hiç gitmez (paketten ÖNCE reddedilir)', async () => {
    const metinOku = vi.fn(async () => '')
    const okuyucu: DosyaOkuyucular = { metinOku, xlsxOku: vi.fn() }
    const buyuk = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'urunler.csv')
    expect(await dosyayiOnizle(buyuk, BAGLAM, okuyucu)).toMatchObject({ ok: false, sebep: 'boyut' })
    expect(metinOku).not.toHaveBeenCalled()
  })

  it('5000 satırı aşan CSV tamamen reddedilir, 5000 kabul edilir', async () => {
    const govde = (n: number) => `model_kodu\r\n${Array.from({ length: n }, (_, i) => `K-${i}`).join('\r\n')}\r\n`
    expect(await dosyayiOnizle(dosya('a.csv', govde(5001)), BAGLAM)).toMatchObject({ ok: false, sebep: 'cokSatir' })
    const kabul = await dosyayiOnizle(dosya('a.csv', govde(5000)), BAGLAM)
    expect(kabul.ok).toBe(true)
  })

  it('okuma hatası (CSV): okunamadi + tur csv; xlsx okuyucu fırlatırsa okunamadi + tur xlsx', async () => {
    const okuyucu: DosyaOkuyucular = {
      metinOku: async () => {
        throw new Error('okuma')
      },
      xlsxOku: async () => {
        throw new Error('zip')
      },
    }
    expect(await dosyayiOnizle(dosya('a.csv', 'x'), BAGLAM, okuyucu)).toEqual({ ok: false, sebep: 'okunamadi', tur: 'csv' })
    expect(await dosyayiOnizle(dosya('a.xlsx', 'x'), BAGLAM, okuyucu)).toEqual({ ok: false, sebep: 'okunamadi', tur: 'xlsx' })
  })

  it('xlsx yolu: okuyucunun verdiği giriş aynı hatta önizlenir; okuyucu red verirse sebebi taşınır', async () => {
    const giris: IceAktarGirisi = { baslik: ['model_kodu', 'model_adi', 'seri', 'tur'], satirlar: [['YENI-9', 'X', 'Kanal Fanı', 'Kanal Tipi Fanlar']], satirNolari: [2] }
    const tamam: DosyaOkuyucular = { metinOku: vi.fn(), xlsxOku: async () => ({ ok: true, giris }) }
    const s = await dosyayiOnizle(dosya('a.xlsx', 'x'), BAGLAM, tamam)
    expect(s.ok && s.onizleme.ozet.yeni).toBe(1)
    const red: DosyaOkuyucular = { metinOku: vi.fn(), xlsxOku: async () => ({ ok: false, sebep: 'cokSatir' }) }
    expect(await dosyayiOnizle(dosya('a.xlsx', 'x'), BAGLAM, red)).toEqual({ ok: false, sebep: 'cokSatir', tur: 'xlsx' })
  })
})

describe('parcala', () => {
  it('sırayı korur, son parça kalanı alır, boş liste boş', () => {
    expect(parcala([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(parcala([], 2)).toEqual([])
    expect(YAZIM_PARCA_UST).toBe(100)
  })
})

const satirlar = (n: number): YazimSatiri[] => Array.from({ length: n }, (_, i) => ({ tur: 'yeni', satirNo: i + 2, kod: `K-${i}`, ad: 'a', seriId: 's', teknik: {}, sitede: null, teslim: null }))
const rapor = (ek: Partial<YazimRaporu> = {}): YazimRaporu => ({ eklenen: 0, guncellenen: 0, degismeyen: 0, hatalar: [], atlananTeknik: 0, yayinaAlinmayan: 0, arsivDurumuKorunan: 0, yazilanSatirlar: [], ...ek })

describe('yazimiYurut (parça parça, hiçbir satır sessiz kalmaz)', () => {
  it('250 satır 100+100+50 parça olarak SIRAYLA gider ve raporlar toplanır', async () => {
    const boyutlar: number[] = []
    const onUygula = async (p: readonly YazimSatiri[]): Promise<YazimSonucu> => {
      boyutlar.push(p.length)
      return { ok: true, rapor: rapor({ eklenen: p.length, yayinaAlinmayan: 1 }) }
    }
    const s = await yazimiYurut(satirlar(250), onUygula)
    expect(boyutlar).toEqual([100, 100, 50])
    expect(s.genel).toBeNull()
    expect(s.rapor).toMatchObject({ eklenen: 250, yayinaAlinmayan: 3, hatalar: [] })
  })

  it('satır bazlı red aktarımı durdurmaz: kalan parçalar yazılır, red hata listesine düşer', async () => {
    let n = 0
    const onUygula = async (p: readonly YazimSatiri[]): Promise<YazimSonucu> => {
      n += 1
      return { ok: true, rapor: rapor({ eklenen: p.length - 1, hatalar: n === 1 ? [{ satirNo: 2, kod: 'K-0', hata: 'var' }] : [] }) }
    }
    const s = await yazimiYurut(satirlar(150), onUygula)
    expect(n).toBe(2)
    expect(s.rapor.hatalar).toEqual([{ satirNo: 2, kod: 'K-0', hata: 'var' }])
  })

  it('ağ hatası (fırlatma): o parça "ag", kalanı "yazilmadi"; önceki parça sayıları KORUNUR', async () => {
    let n = 0
    const onUygula = async (p: readonly YazimSatiri[]): Promise<YazimSonucu> => {
      n += 1
      if (n === 2) throw new TypeError('fetch failed')
      return { ok: true, rapor: rapor({ eklenen: p.length }) }
    }
    const s = await yazimiYurut(satirlar(250), onUygula)
    expect(n).toBe(2)
    expect(s.genel).toBe('ag')
    expect(s.rapor.eklenen).toBe(100)
    expect(s.rapor.hatalar.filter((h) => h.hata === 'ag')).toHaveLength(100)
    expect(s.rapor.hatalar.filter((h) => h.hata === 'yazilmadi')).toHaveLength(50)
  })

  it('sunucu girdiyi reddeder: genel girdi, parça "dogrulama", kalan denenmez', async () => {
    const onUygula = vi.fn(async (): Promise<YazimSonucu> => ({ ok: false, hata: 'girdi' }))
    const s = await yazimiYurut(satirlar(120), onUygula)
    expect(onUygula).toHaveBeenCalledTimes(1)
    expect(s.genel).toBe('girdi')
    expect(s.rapor.hatalar.map((h) => h.hata).filter((h) => h === 'dogrulama')).toHaveLength(100)
    expect(s.rapor.hatalar.filter((h) => h.hata === 'yazilmadi')).toHaveLength(20)
  })

  it('yetkisiz: eylem ok:false döner ya da raporda yetkisiz görünür → genel yetkisiz ve sonraki parça denenmez', async () => {
    const yetkisizDon = vi.fn(async (): Promise<YazimSonucu> => ({ ok: false, hata: 'yetkisiz' }))
    const a = await yazimiYurut(satirlar(150), yetkisizDon)
    expect(a.genel).toBe('yetkisiz')
    expect(a.rapor.hatalar.filter((h) => h.hata === 'yetkisiz')).toHaveLength(100)
    const raporda = vi.fn(async (p: readonly YazimSatiri[]): Promise<YazimSonucu> => ({ ok: true, rapor: rapor({ hatalar: p.map((x) => ({ satirNo: x.satirNo, kod: x.kod, hata: 'yetkisiz' as const })) }) }))
    const b = await yazimiYurut(satirlar(150), raporda)
    expect(raporda).toHaveBeenCalledTimes(1)
    expect(b.genel).toBe('yetkisiz')
    expect(b.rapor.hatalar.filter((h) => h.hata === 'yazilmadi')).toHaveLength(50)
  })

  it('sunucu "yazilmadi" raporlarsa (bütçe, art arda ağ hatası) sonraki parça denenmez', async () => {
    const onUygula = vi.fn(async (p: readonly YazimSatiri[]): Promise<YazimSonucu> => ({ ok: true, rapor: rapor({ hatalar: p.slice(0, 5).map((x) => ({ satirNo: x.satirNo, kod: x.kod, hata: 'yazilmadi' as const })) }) }))
    const s = await yazimiYurut(satirlar(300), onUygula)
    expect(onUygula).toHaveBeenCalledTimes(1)
    expect(s.genel).toBeNull()
    expect(s.rapor.hatalar.filter((h) => h.hata === 'yazilmadi')).toHaveLength(5 + 200)
  })

  it('hiç satır yoksa hiçbir çağrı yapılmaz', async () => {
    const onUygula = vi.fn()
    expect((await yazimiYurut([], onUygula)).rapor.eklenen).toBe(0)
    expect(onUygula).not.toHaveBeenCalled()
  })
})

describe('uyariListesi', () => {
  const uyari = (i: number): Uyari => ({ tur: 'teknik-sayi', satirNo: i + 2, kod: `K-${i}`, alan: 'debi' })
  it('8 uyarı olduğu gibi, fazlası "… ve n uyarı daha"', () => {
    expect(uyariListesi(Array.from({ length: 8 }, (_, i) => uyari(i)), trMetin)).toMatchObject({ daha: null })
    const l = uyariListesi(Array.from({ length: 11 }, (_, i) => uyari(i)), trMetin)
    expect(l.satirlar).toHaveLength(8)
    expect(l.daha).toBe('… ve 3 uyarı daha')
  })
})
