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

  it('üst anahtar yoksa "Aksesuarlar" bloğu aksesuar bölümü olur ve Ayrıntılar da kalır (prototip, her iki dilde)', () => {
    const ham = {
      bloklar: [
        { baslik: { tr: 'Aksesuarlar', en: 'Accessories' }, kaynak: { tr: 'Katalog s.9', en: 'Catalogue p.9' }, ogeler: [{ b: { tr: 'a', en: 'a1' }, t: { tr: 'b', en: 'b1' } }] },
        { baslik: { tr: 'Ses', en: 'Noise' }, ogeler: [{ b: { tr: 'x', en: 'x' }, t: { tr: 'y', en: 'y' } }] },
      ],
    }
    const tr = seriKaydiOku(ham, 'tr')
    expect(tr?.aksesuar).toEqual({ ogeler: [{ b: 'a', t: 'b' }], kaynak: 'Katalog s.9' })
    expect(tr?.bloklar.map((x) => x.baslik)).toEqual(['Aksesuarlar', 'Ses'])
    const en = seriKaydiOku(ham, 'en')
    expect(en?.aksesuar?.ogeler).toEqual([{ b: 'a1', t: 'b1' }])
    expect(en?.bloklar.map((x) => x.baslik)).toEqual(['Accessories', 'Noise'])
  })

  it('başlıkta "aksesuar" geçen blok da aksesuar bölümü olur (prototip /aksesuar|accessor/i; Nordik HVLS "Kumanda ve aksesuarlar")', () => {
    const k = seriKaydiOku({ bloklar: [{ baslik: { tr: 'Kumanda ve aksesuarlar', en: 'Controls and accessories' }, ogeler: [{ b: { tr: 'VORT T', en: 'VORT T' }, t: { tr: 'b', en: 'b1' } }] }] }, 'tr')
    expect(k?.aksesuar?.ogeler).toHaveLength(1)
    expect(k?.bloklar).toHaveLength(1)
  })

  it('başlıkta "aksesuar" geçen blok da aksesuar bölümü olur (prototip /aksesuar|accessor/i; Nordik HVLS "Kumanda ve aksesuarlar")', () => {
    const k = seriKaydiOku({ bloklar: [{ baslik: { tr: 'Kumanda ve aksesuarlar', en: 'Controls and accessories' }, ogeler: [{ b: { tr: 'VORT T', en: 'VORT T' }, t: { tr: 'b', en: 'b1' } }] }] }, 'tr')
    expect(k?.aksesuar?.ogeler).toHaveLength(1)
    expect(k?.bloklar).toHaveLength(1)
  })

  it('URN-354: TR başlığı "Yapı" ile başlayan blok yapi bayrağı taşır (prototip /^Yapı/), EN okumada da', () => {
    const ham = {
      bloklar: [
        { baslik: { tr: 'Yapı ve bileşenler', en: 'Structure and components' }, ogeler: [{ b: { tr: 'Motor', en: 'Motor' }, t: { tr: 'x', en: 'x' } }] },
        { baslik: { tr: 'Montaj ve bakım', en: 'Installation' }, ogeler: [{ b: { tr: 'a', en: 'a' }, t: { tr: 'b', en: 'b' } }] },
      ],
    }
    for (const dil of ['tr', 'en'] as const) {
      const k = seriKaydiOku(ham, dil)
      expect(k?.bloklar.map((b) => b.yapi === true)).toEqual([true, false])
    }
  })

  it('üst anahtar doluysa o kazanır, Aksesuarlar bloğu blok olarak kalır; hiçbiri yoksa ve blok boşsa aksesuar null', () => {
    const blok = { baslik: { tr: 'Aksesuarlar', en: 'Accessories' }, ogeler: [{ b: { tr: 'a', en: 'a' }, t: { tr: 'b', en: 'b' } }] }
    const k = seriKaydiOku({ bloklar: [blok], aksesuar: { ogeler: [{ b: { tr: 'Üst', en: 'Top' }, t: { tr: 'u', en: 'u' } }] } }, 'tr')
    expect(k?.aksesuar?.ogeler[0]?.b).toBe('Üst')
    expect(k?.bloklar).toHaveLength(1)
    const bos = seriKaydiOku({ bloklar: [{ baslik: { tr: 'Aksesuarlar', en: 'Accessories' }, ogeler: [] }, { baslik: { tr: 'Ses', en: 'Noise' }, ogeler: [{ b: { tr: 'x', en: 'x' }, t: { tr: 'y', en: 'y' } }] }] }, 'tr')
    expect(bos?.aksesuar).toBeNull()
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

describe('seriKaydiOku: kısa ad', () => {
  it('kisaAd bu dilin metniyle okunur; yoksa null; tek başına da kayıt sayılır', () => {
    const kisa = { tr: 'Lineo Quiet', en: 'Lineo Quiet EN' }
    expect(seriKaydiOku({ kisaAd: kisa }, 'tr')?.kisaAd).toBe('Lineo Quiet')
    expect(seriKaydiOku({ kisaAd: kisa }, 'en')?.kisaAd).toBe('Lineo Quiet EN')
    expect(seriKaydiOku({ sss: [{ s: { tr: 'a', en: 'a' }, c: { tr: 'b', en: 'b' } }] }, 'tr')?.kisaAd).toBeNull()
  })
})

describe('seriKaydiOku: alt başlık (SR-21)', () => {
  it('altBaslik bu dilin metniyle okunur; boş ya da yoksa null; tek başına kayıt sayılır', () => {
    const alt = { tr: 'Sessiz karma akışlı kanal fanı', en: 'Quiet mixed-flow duct fan' }
    expect(seriKaydiOku({ altBaslik: alt }, 'tr')?.altBaslik).toBe('Sessiz karma akışlı kanal fanı')
    expect(seriKaydiOku({ altBaslik: alt }, 'en')?.altBaslik).toBe('Quiet mixed-flow duct fan')
    expect(seriKaydiOku({ altBaslik: { tr: '  ', en: '' } }, 'tr')).toBeNull()
    expect(seriKaydiOku({ kisaAd: { tr: 'A', en: 'A' } }, 'tr')?.altBaslik).toBeNull()
  })
})

describe('seriKaydiOku: katalog kaynağı (URN-426, KTL-393)', () => {
  const KAYNAK = { tr: 'Kaynak: Vortice LINEO kataloğu, Mayıs 2026 (193047)', en: 'Source: Vortice LINEO catalogue, May 2026 (193047)' }
  it('katalogKaynak bu dilin kırpılmış metniyle okunur; tek başına da kayıt sayılır', () => {
    expect(seriKaydiOku({ katalogKaynak: KAYNAK }, 'tr')?.katalogKaynak).toBe('Kaynak: Vortice LINEO kataloğu, Mayıs 2026 (193047)')
    expect(seriKaydiOku({ katalogKaynak: KAYNAK }, 'en')?.katalogKaynak).toBe('Source: Vortice LINEO catalogue, May 2026 (193047)')
  })
  it('anahtar yok, boş, dil yok ya da biçim bozuk: null (başka dile düşülmez, uydurma yok)', () => {
    const baska = { kisaAd: { tr: 'A', en: 'A' } }
    expect(seriKaydiOku(baska, 'tr')?.katalogKaynak).toBeNull()
    expect(seriKaydiOku({ ...baska, katalogKaynak: { tr: '  ', en: '' } }, 'tr')?.katalogKaynak).toBeNull()
    expect(seriKaydiOku({ ...baska, katalogKaynak: { tr: 'Kaynak: X' } }, 'en')?.katalogKaynak).toBeNull()
    expect(seriKaydiOku({ ...baska, katalogKaynak: 'Kaynak: X' }, 'tr')?.katalogKaynak).toBeNull()
    expect(seriKaydiOku({ ...baska, katalogKaynak: { tr: 7, en: null } }, 'tr')?.katalogKaynak).toBeNull()
    expect(seriKaydiOku({ katalogKaynak: { tr: '', en: '' } }, 'tr')).toBeNull()
  })
  it('mevcut seri_kaydi.kaynak (sayfa numaralı, aksesuar ve blok) ayrı alandır: katalogKaynak onu okumaz', () => {
    const k = seriKaydiOku({ aksesuar: { kaynak: { tr: 'Katalog s.15', en: 'p.15' }, ogeler: [{ b: { tr: 'A', en: 'A' }, t: { tr: 'b', en: 'b' } }] } }, 'tr')
    expect(k?.aksesuar?.kaynak).toBe('Katalog s.15')
    expect(k?.katalogKaynak).toBeNull()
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
