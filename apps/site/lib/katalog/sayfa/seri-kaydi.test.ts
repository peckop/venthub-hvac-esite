import { describe, expect, it } from 'vitest'
import { ozetMetniniCapaGore, seriKaydiOku } from './seri-kaydi'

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

describe('seriKaydiOku: kısa ad', () => {
  it('kisaAd bu dilin metniyle okunur; yoksa null; tek başına da kayıt sayılır', () => {
    const kisa = { tr: 'Lineo Quiet', en: 'Lineo Quiet EN' }
    expect(seriKaydiOku({ kisaAd: kisa }, 'tr')?.kisaAd).toBe('Lineo Quiet')
    expect(seriKaydiOku({ kisaAd: kisa }, 'en')?.kisaAd).toBe('Lineo Quiet EN')
    expect(seriKaydiOku({ sss: [{ s: { tr: 'a', en: 'a' }, c: { tr: 'b', en: 'b' } }] }, 'tr')?.kisaAd).toBeNull()
  })
})

describe('seriKaydiOku: ozetMetin ve çap süzgeci', () => {
  const OZET = { metin: { tr: 'Gövdede ses emici kaplama vardır. Ø100’de Quiet ES 639 mm uzundur (Ø100). Ø150’de 31 W çeker (Ø150). Ø100–150 iki hızlıdır.', en: 'It has a lining.' }, sinir: { tr: 'Yer dar ve ses ikincilse Lineo yeterli.', en: '' } }

  it('ozetMetin bu dilin metniyle okunur; sinir dilde yoksa yok; bölüm yoksa null', () => {
    expect(seriKaydiOku({ ozetMetin: OZET }, 'tr')?.ozetMetin).toEqual({ metin: OZET.metin.tr, sinir: 'Yer dar ve ses ikincilse Lineo yeterli.' })
    expect(seriKaydiOku({ ozetMetin: OZET }, 'en')?.ozetMetin).toEqual({ metin: 'It has a lining.' })
    expect(seriKaydiOku({ ozetMetin: { metin: { tr: '', en: '' } } }, 'tr')).toBeNull()
    expect(seriKaydiOku({ sss: [{ s: { tr: 'a', en: 'a' }, c: { tr: 'b', en: 'b' } }] }, 'tr')?.ozetMetin).toBeNull()
  })

  it('başka çapın örneği bu sayfada çizilmez (prototip Urun.dc.html:142); aralık cümlesi ve çapsız cümle kalır', () => {
    const m = OZET.metin.tr
    expect(ozetMetniniCapaGore(m, 150)).toBe('Gövdede ses emici kaplama vardır. Ø150’de 31 W çeker (Ø150). Ø100–150 iki hızlıdır.')
    expect(ozetMetniniCapaGore(m, null)).toBe(m)
    expect(ozetMetniniCapaGore('Ø200 örneği.', 100)).toBeNull()
  })
})
