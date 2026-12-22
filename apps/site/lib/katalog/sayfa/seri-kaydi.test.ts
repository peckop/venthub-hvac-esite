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
    expect(k?.sss).toEqual([{ soru: 'Sessiz mi?', cevap: 'Evet.', kaynak: 'Katalog' }])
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
