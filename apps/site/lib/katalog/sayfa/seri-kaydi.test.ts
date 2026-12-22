import { describe, expect, it } from 'vitest'
import { seriKaydiOku } from './seri-kaydi'

const HAM = {
  bloklar: [
    { baslik: { tr: 'Sessizlik verisi', en: 'Noise data' }, kaynak: { tr: 'Katalog s.12', en: 'Catalogue p.12' }, ogeler: [{ b: { tr: 'Ses', en: 'Sound' }, t: { tr: 'Üç noktada ölçülür.', en: 'Measured at three points.' } }] },
    { baslik: { tr: 'Yalnız Türkçe', en: '' }, ogeler: [{ b: { tr: 'x', en: 'x' }, t: { tr: 'y', en: 'y' } }] },
    { baslik: { tr: 'Boş', en: 'Empty' }, ogeler: [] },
  ],
  aksesuar: { kaynak: { tr: 'Katalog s.15', en: 'Catalogue p.15' }, ogeler: [{ b: { tr: 'Esnek bağlantı', en: 'Flexible joint' }, t: { tr: 'Titreşimi keser.', en: 'Cuts vibration.' } }] },
  sss: [{ s: { tr: 'Sessiz mi?', en: 'Quiet?' }, c: { tr: 'Evet.', en: 'Yes.' }, k: { tr: 'Katalog', en: 'Catalogue' } }, { s: { tr: 'Eksik cevap', en: 'No answer' }, c: { tr: '', en: '' } }],
  kullanimNot: { tr: 'editör notu', en: 'editor note' },
}

describe('seriKaydiOku', () => {
  it('bloklar, aksesuar ve sss bu dilin metniyle gelir; editör notu okunmaz', () => {
    const k = seriKaydiOku(HAM, 'tr')
    expect(k?.bloklar.map((b) => b.baslik)).toEqual(['Sessizlik verisi', 'Yalnız Türkçe'])
    expect(k?.bloklar[0]?.kaynak).toBe('Katalog s.12')
    expect(k?.aksesuar?.ogeler[0]).toEqual({ b: 'Esnek bağlantı', t: 'Titreşimi keser.' })
    expect(k?.aksesuar?.kaynak).toBe('Katalog s.15')
    expect(k?.sss).toEqual([{ soru: 'Sessiz mi?', cevap: 'Evet.' }])
    expect(JSON.stringify(k)).not.toContain('editör')
  })

  it('başka dilden ödünç alınmaz: dili boş blok ve öğe düşer', () => {
    const k = seriKaydiOku(HAM, 'en')
    expect(k?.bloklar.map((b) => b.baslik)).toEqual(['Noise data'])
    expect(k?.sss.map((q) => q.soru)).toEqual(['Quiet?'])
  })

  it('aksesuar bölümü yoksa aksesuar null (bloktan üretilmez)', () => {
    const k = seriKaydiOku({ bloklar: [{ baslik: { tr: 'Aksesuarlar', en: 'Accessories' }, ogeler: [{ b: { tr: 'a', en: 'a' }, t: { tr: 'b', en: 'b' } }] }] }, 'tr')
    expect(k?.aksesuar).toBeNull()
    expect(k?.bloklar).toHaveLength(1)
  })

  it('bozuk ya da boş kayıt null', () => {
    expect(seriKaydiOku(null, 'tr')).toBeNull()
    expect(seriKaydiOku('x', 'tr')).toBeNull()
    expect(seriKaydiOku({}, 'tr')).toBeNull()
    expect(seriKaydiOku({ bloklar: 3, sss: 'x' }, 'tr')).toBeNull()
  })
})

describe('seriKaydiOku: hangisi ve kesit', () => {
  const KESIT = {
    baslik: { tr: 'Yapı', en: 'Design' },
    gorsel: 'https://medya.example/seri/yapi-kesit.png',
    alt: { tr: 'Kesit', en: 'Cutaway' },
    isaretler: [
      { x: 62, y: 50, ad: { tr: 'Motor yuvası', en: 'Motor housing' }, aciklama: { tr: 'Motoru çevreler (s.5).', en: 'Surrounds the motor.' } },
      { x: 120, y: 10, ad: { tr: 'Taşan konum', en: 'Out of range' } },
      { x: 9, y: 46, ad: { tr: 'Yalnız Türkçe adı', en: '' } },
    ],
  }
  const HANGISI = [
    { ad: { tr: 'EC motor', en: 'EC motor' }, ne: { tr: 'İki hızlı EC.', en: 'Two-speed EC.' }, seri: 'vortice-lineo-quiet-es' },
    { ad: { tr: 'AC motor', en: 'AC motor' }, ne: { tr: 'İki ya da üç hızlı AC.', en: '' } },
  ]

  it('hangisi kartları bu dilin metniyle; seri kodu taşınır, dili boş kart düşer', () => {
    expect(seriKaydiOku({ hangisi: HANGISI }, 'tr')?.hangisi).toEqual([
      { ad: 'EC motor', ne: 'İki hızlı EC.', seri: 'vortice-lineo-quiet-es' },
      { ad: 'AC motor', ne: 'İki ya da üç hızlı AC.' },
    ])
    expect(seriKaydiOku({ hangisi: HANGISI }, 'en')?.hangisi.map((h) => h.ad)).toEqual(['EC motor'])
  })

  it('kesit: yalnız https görsel ve geçerli işaretler (0–100 konum, bu dilde ad); aralık dışı ya da adsız işaret düşer', () => {
    const k = seriKaydiOku({ kesit: KESIT }, 'tr')?.kesit
    expect(k?.gorsel).toBe('https://medya.example/seri/yapi-kesit.png')
    expect(k?.baslik).toBe('Yapı')
    expect(k?.isaretler.map((i) => [i.x, i.y, i.ad])).toEqual([[62, 50, 'Motor yuvası'], [9, 46, 'Yalnız Türkçe adı']])
    expect(k?.isaretler[0]?.aciklama).toBe('Motoru çevreler (s.5).')
    expect(seriKaydiOku({ kesit: KESIT }, 'en')?.kesit?.isaretler.map((i) => i.ad)).toEqual(['Motor housing'])
  })

  it('görseli https olmayan, işaretsiz ya da bozuk kesit null; kesit tek başına kaydı boş yapmaz', () => {
    expect(seriKaydiOku({ kesit: { ...KESIT, gorsel: 'gorsel/yerel.png' } }, 'tr')).toBeNull()
    expect(seriKaydiOku({ kesit: { ...KESIT, isaretler: [] } }, 'tr')).toBeNull()
    expect(seriKaydiOku({ kesit: 'x' }, 'tr')).toBeNull()
    expect(seriKaydiOku({ kesit: KESIT }, 'tr')?.kesit).not.toBeNull()
  })
})
