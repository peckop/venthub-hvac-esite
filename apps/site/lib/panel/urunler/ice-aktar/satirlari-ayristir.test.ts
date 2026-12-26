// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { csvAyristir } from './csv-ayristir'
import { baslikNormalle, satirlariAyristir } from './satirlari-ayristir'
import type { TeknikAlanlar } from './tipler'

const TEKNIK: TeknikAlanlar = {
  debi: { tip: 'sayi', birim: 'm³/h' },
  sesLw: { tip: 'sayi', birim: 'dB' },
  motor: { tip: 'metin' },
}

describe('başlık normalleştirme (F6)', () => {
  it.each([
    ['Model Kodu', 'model_kodu'],
    ['  MODEL-KODU ', 'model_kodu'],
    ['Para Birimi', 'para_birimi'],
    ['Teslim Gün', 'teslim_gun'],
    ['TÜR', 'tur'],
    ['İçerik Şeması', 'icerik_semasi'],
    ['Model  Adı', 'model_adi'],
    ['ÇAĞRI', 'cagri'],
    ['\uFEFFmodel_kodu', 'model_kodu'],
  ])('%s → %s', (ham, beklenen) => {
    expect(baslikNormalle(ham)).toBe(beklenen)
  })
})

describe('satır ayrıştırma (IA-5, IA-6)', () => {
  it('sütunlar başlık adıyla eşleşir; teknik kod büyük-küçük harf duyarsız', () => {
    const s = satirlariAyristir({ baslik: ['Model Kodu', 'Model Adı', 'SESLW', 'Debi'], satirlar: [['A-1', 'Fan', '45', '1.200']] }, TEKNIK)
    expect(s).toEqual({
      ok: true,
      satirlar: [{ satirNo: 2, deger: { model_kodu: 'A-1', model_adi: 'Fan', sesLw: '45', debi: '1.200' } }],
      uyarilar: [],
    })
  })

  it('tanınmayan sütun sessiz atlanmaz: uyarı verir; adsız sütun uyarı vermez', () => {
    const s = satirlariAyristir({ baslik: ['model_kodu', 'Renk', '', 'Garanti Süresi'], satirlar: [['A', 'kırmızı', 'x', '2']] }, TEKNIK)
    if (!s.ok) throw new Error('ret')
    expect(s.uyarilar).toEqual([
      { tur: 'taninmayan-sutun', ad: 'Renk' },
      { tur: 'taninmayan-sutun', ad: 'Garanti Süresi' },
    ])
    expect(s.satirlar[0]?.deger).toEqual({ model_kodu: 'A' })
  })

  it('hata dosyasının satir_no ve hata sütunları yeniden yüklemede uyarı vermez', () => {
    const s = satirlariAyristir({ baslik: ['model_kodu', 'satir_no', 'hata'], satirlar: [['A', '7', 'fiyat okunamadı']] })
    if (!s.ok) throw new Error('ret')
    expect(s.uyarilar).toEqual([])
    expect(s.satirlar[0]?.deger).toEqual({ model_kodu: 'A' })
  })

  it('model_kodu sütunu yoksa ve başlık tekrarında dosya reddedilir', () => {
    expect(satirlariAyristir({ baslik: ['model_adi'], satirlar: [['x']] })).toEqual({ ok: false, sebep: 'kodSutunuYok' })
    expect(satirlariAyristir({ baslik: ['model_kodu', 'Model-Kodu'], satirlar: [['a', 'b']] })).toEqual({ ok: false, sebep: 'tekrarBaslik', ayrinti: 'Model-Kodu' })
  })

  it('F2: boş satırlar atlanır, numara dosyadaki gerçek satırdır (xlsx yolu: indeks + 2)', () => {
    const s = satirlariAyristir({ baslik: ['model_kodu'], satirlar: [['A'], [''], ['  '], ['B']] })
    if (!s.ok) throw new Error('ret')
    expect(s.satirlar.map((r) => r.satirNo)).toEqual([2, 5])
  })

  it('F2: csv yolu verilen satir numaralarını kullanır', () => {
    const c = csvAyristir('model_kodu;fiyat\n\nA;1\n\nB;x\n')
    if (!c.ok) throw new Error('ret')
    const s = satirlariAyristir(c)
    if (!s.ok) throw new Error('ret')
    expect(s.satirlar.map((r) => r.satirNo)).toEqual([3, 5])
  })

  it('hücreler kırpılır; hata dosyasının formül koruma öneki geri alınır, elle yazılmış önek korunur', () => {
    const s = satirlariAyristir({ baslik: ['model_kodu', 'model_adi', 'marka'], satirlar: [[' A ', "'- Fan", "'abc"]] })
    if (!s.ok) throw new Error('ret')
    expect(s.satirlar[0]?.deger).toEqual({ model_kodu: 'A', model_adi: '- Fan', marka: "'abc" })
  })

  it('veri satırı yoksa bos; 5000 üstü TAMAMEN ret, sınır kabul', () => {
    expect(satirlariAyristir({ baslik: ['model_kodu'], satirlar: [[''], ['']] })).toEqual({ ok: false, sebep: 'bos' })
    const satirlar = (n: number) => Array.from({ length: n }, (_, i) => [`K${i}`])
    expect(satirlariAyristir({ baslik: ['model_kodu'], satirlar: satirlar(5000) }).ok).toBe(true)
    expect(satirlariAyristir({ baslik: ['model_kodu'], satirlar: satirlar(5001) })).toEqual({ ok: false, sebep: 'cokSatir' })
  })

  it('xlsx yolunda sonda binlerce boş satır sınırı tüketmez', () => {
    const satirlar = [['A'], ...Array.from({ length: 9000 }, () => [''])]
    expect(satirlariAyristir({ baslik: ['model_kodu'], satirlar }).ok).toBe(true)
  })
})
