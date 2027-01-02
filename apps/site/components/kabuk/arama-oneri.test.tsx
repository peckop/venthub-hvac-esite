import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { oneriGruplari, sonAramaKaydet, sonAramalariOku, sonAramalariTemizle, useAramaOneri, yerTutucuDoldur } from './arama-oneri'

const METIN = { 'tx.e_urunler': 'Ürünler', 't.modeller': 'Modeller', 'ds.n-model': '{n} model' }
const YANIT = {
  tur: { ad: 'Kanal Tipi Fanlar', adres: '/tr/urunler/kanal-tipi-fanlar', modelSayisi: 126 },
  urunler: [{ ad: 'Lineo Quiet', modelSayisi: 12, foto: '/x.webp', adres: '/tr/urunler/lineo-quiet' }],
  modeller: [{ ad: 'Lineo 125 Quiet', kod: 'VRT-17161', seriAd: 'Lineo Quiet', adres: null }],
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const TURSUZ = { ...YANIT, tur: null, q: 'lineo' }

describe('oneriGruplari', () => {
  it('ürünler ve modeller DS gruplarına eşlenir (seri en çok 3, model en çok 4); adresi olmayan satır bağlantısız kalır', () => {
    const { gruplar, dogrudan } = oneriGruplari(TURSUZ, METIN)
    expect(gruplar?.map((g) => g.seviye)).toEqual(['seri', 'model'])
    expect(gruplar?.map((g) => g.sinir)).toEqual([3, 4])
    expect(gruplar?.[0]?.sonuclar[0]).toMatchObject({ ad: 'Lineo Quiet', alt: '12 model', href: '/tr/urunler/lineo-quiet' })
    expect(gruplar?.[1]?.sonuclar[0]).toEqual({ ad: 'Lineo 125 Quiet', alt: 'VRT-17161 · Lineo Quiet' })
    expect(dogrudan).toBeUndefined()
  })

  it('URN-372 (prototip satS): seri satırı alt yazısı tür adını taşır; tür yoksa yalnız sayı', () => {
    const { gruplar } = oneriGruplari({ ...TURSUZ, urunler: [{ ad: 'Lineo Quiet', modelSayisi: 12, foto: '/x.webp', adres: '/a', tur: 'Kanal Tipi Fanlar' }, { ad: 'Tek', modelSayisi: 1, foto: null, adres: null }] }, METIN)
    expect(gruplar?.[0]?.sonuclar.map((r) => r.alt)).toEqual(['Kanal Tipi Fanlar · 12 model', '1 model'])
  })

  it('doğrudan git (tür eşleşti): ÖTEKİ GRUPLAR YOK (prototip katalog.js B-2), türün serileri doğrudan satırın altında', () => {
    const { gruplar, dogrudan } = oneriGruplari({ ...YANIT, q: 'jet', belgeler: [{ ad: 'Jet', marka: 'Seat', kapak: null, adres: '/tr/belgeler?q=Jet' }] }, METIN)
    expect(gruplar).toEqual([])
    expect(dogrudan).toMatchObject({ ad: 'Kanal Tipi Fanlar', alt: '126 model', href: '/tr/urunler/kanal-tipi-fanlar' })
    expect(dogrudan?.seriler).toEqual([{ ad: 'Lineo Quiet', alt: 'Kanal Tipi Fanlar · 12 model', foto: '/x.webp', href: '/tr/urunler/lineo-quiet' }])
  })

  it('sorguda rakam varsa (model kodu): model grubu önde ve ilk model vurgulu, belgeler yok; rakamsızda seri önde', () => {
    const rakamli = oneriGruplari({ ...TURSUZ, q: 'vrt 17161', belgeler: [{ ad: 'X', marka: 'Y', kapak: null, adres: '/a' }] }, METIN)
    expect(rakamli.gruplar?.map((g) => g.seviye)).toEqual(['model', 'seri'])
    expect(rakamli.gruplar?.[0]?.sonuclar[0]).toMatchObject({ vurgu: true })
    expect(oneriGruplari(TURSUZ, METIN).gruplar?.map((g) => g.seviye)).toEqual(['seri', 'model'])
  })

  it('AR-39: belgeler "Belgeler" grubu olur (en çok 3 satır, ad "<katalog> · katalog", alt satır marka, kapak, belgeler?q= adresi); belgesiz yanıtta grup yok', () => {
    const metin = { ...METIN, 't.belgeler': 'Belgeler', 'ds.belge-katalog': 'katalog' }
    const belge = { ad: 'Air Door', marka: 'Vortice', kapak: 'https://m.test/k.jpg', adres: '/tr/belgeler?q=Air%20Door' }
    const { gruplar } = oneriGruplari({ ...TURSUZ, belgeler: [belge] }, metin)
    const g = gruplar?.find((x) => x.ad === 'Belgeler')
    expect(g?.sinir).toBe(3)
    expect(g?.sonuclar).toEqual([{ ad: 'Air Door · katalog', alt: 'Vortice', foto: 'https://m.test/k.jpg', href: '/tr/belgeler?q=Air%20Door' }])
    expect(oneriGruplari({ ...TURSUZ, belgeler: [] }, metin).gruplar?.some((x) => x.ad === 'Belgeler')).toBe(false)
    expect(oneriGruplari(TURSUZ, metin).gruplar?.some((x) => x.ad === 'Belgeler')).toBe(false)
  })

  it('AR-P2: grup sırası markalar · ürün grupları · ürün türleri · seriler (ilki vurgulu) · modeller · sayfalar · belgeler; rakamda model önde', () => {
    const metin = { ...METIN, 't.markalar': 'Markalar', 't.urun-gruplari-2': 'Ürün grupları', 'ds.urun-turleri': 'Ürün türleri', 't.seriler': 'Seriler', 'ds.arama-sayfalar': 'Sayfalar', 't.sss': 'SSS', 't.belgeler': 'Belgeler', 'ds.belge-katalog': 'katalog', 'f.iletisim': 'İletişim' }
    const tam = {
      ...TURSUZ,
      markalar: [{ ad: 'Vortice', logo: 'https://m.test/v.svg', href: '/tr/markalar/vortice' }],
      gruplar: [{ ad: 'Konut', modelSayisi: 3 }],
      turler: [{ ad: 'Kanal Fanları', modelSayisi: 5, href: '/tr/urunler/kanal' }],
      sayfalar: [{ anahtar: 'f.iletisim', href: '/tr/iletisim' }],
      sss: [{ ad: 'Bakım nasıl yapılır?', alt: 'Kanal Fanları', href: '/tr/urunler/kanal' }],
      belgeler: [{ ad: 'Lineo', marka: 'Vortice', kapak: null, adres: '/tr/belgeler?q=Lineo' }],
    }
    const g = oneriGruplari(tam, metin).gruplar ?? []
    expect(g.map((x) => x.ad)).toEqual(['Markalar', 'Ürün grupları', 'Ürün türleri', 'Seriler', 'Modeller', 'Sayfalar', 'SSS', 'Belgeler'])
    expect(g[6]?.sonuclar).toEqual([{ ad: 'Bakım nasıl yapılır?', alt: 'Kanal Fanları', href: '/tr/urunler/kanal' }])
    expect(g[0]?.sonuclar[0]).toEqual({ ad: 'Vortice', foto: 'https://m.test/v.svg', href: '/tr/markalar/vortice' })
    expect(g[3]?.sonuclar[0]).toMatchObject({ vurgu: true })
    expect(g[5]?.sonuclar).toEqual([{ ad: 'İletişim', href: '/tr/iletisim' }])
    const rakamli = oneriGruplari({ ...tam, q: 'vrt 17161' }, metin).gruplar ?? []
    expect(rakamli.map((x) => x.ad)).toEqual(['Markalar', 'Ürün grupları', 'Ürün türleri', 'Modeller', 'Seriler', 'Sayfalar', 'SSS'])
  })

  it('AR-P5: sonuçsuz sorguda "bunu mu demek istediniz" ve gevşetme notu yanıttan taşınır', () => {
    const o = oneriGruplari({ ...TURSUZ, urunler: [], modeller: [], bunuMu: { ad: 'Kanal Tipi Fanlar', q: 'kanal fan' }, gevsek: { q: 'a', q2: 'b' } }, METIN)
    expect(o.bunuMu).toEqual({ ad: 'Kanal Tipi Fanlar', q: 'kanal fan' })
    expect(o.uyari).toEqual({ q: 'a', q2: 'b' })
  })

  it('AR-P6: son aramalar bu cihazda tutulur (en çok 8, yeni başta, tekrar yok), temizlenir', () => {
    const depo = new Map<string, string>()
    const sahte = { getItem: (k: string) => depo.get(k) ?? null, setItem: (k: string, v: string) => void depo.set(k, v) }
    for (let i = 0; i < 10; i++) sonAramaKaydet('sorgu ' + i, sahte)
    sonAramaKaydet('SORGU 5', sahte)
    expect(sonAramalariOku(sahte)).toHaveLength(8)
    expect(sonAramalariOku(sahte)[0]).toBe('SORGU 5')
    expect(sonAramalariOku(sahte).filter((x) => x.toLowerCase() === 'sorgu 5')).toHaveLength(1)
    sonAramalariTemizle(sahte)
    expect(sonAramalariOku(sahte)).toEqual([])
    expect(yerTutucuDoldur('Tüm sonuçlar: {q}', { q: 'jet' })).toBe('Tüm sonuçlar: jet')
  })

  it('boş yanıt: grup yok, doğrudan satır yok', () => {
    const { gruplar, dogrudan } = oneriGruplari({ tur: null, urunler: [], modeller: [] }, METIN)
    expect(gruplar).toEqual([])
    expect(dogrudan).toBeUndefined()
  })
})

function Deneme({ q }: { q: string }) {
  const { gruplar } = useAramaOneri(q, 'TR', METIN, true)
  return <output data-testid="n">{gruplar === null ? 'yok' : String(gruplar.length)}</output>
}

describe('useAramaOneri', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  it('tek harfte uç çağrılmaz; 2 harfte gecikmeyle çağrılır ve sonuç gelir', async () => {
    const fetchSahte = vi.fn(async (adres: string) => ({ ok: adres.length > 0, json: async () => TURSUZ }))
    vi.stubGlobal('fetch', fetchSahte)
    const { rerender } = render(<Deneme q="j" />)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(fetchSahte).not.toHaveBeenCalled()
    rerender(<Deneme q="jet" />)
    expect(fetchSahte).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })
    expect(fetchSahte).toHaveBeenCalledTimes(1)
    expect(String(fetchSahte.mock.calls[0]?.[0])).toBe('/api/arama/oneri?q=jet&lang=tr')
    expect(screen.getByTestId('n').textContent).toBe('2')
  })

  it('429 ve ağ hatası sessiz: öneri yok, hata fırlatılmaz', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })))
    render(<Deneme q="jet" />)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(screen.getByTestId('n').textContent).toBe('yok')
    cleanup()
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('ağ yok'))))
    render(<Deneme q="jet" />)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(screen.getByTestId('n').textContent).toBe('yok')
  })

  it('sorgu değişince eski yanıt gösterilmez ve eski istek iptal edilir', async () => {
    const iptaller: boolean[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((_: unknown, secenek?: { signal?: AbortSignal }) => {
        secenek?.signal?.addEventListener('abort', () => iptaller.push(true))
        return new Promise(() => {})
      }),
    )
    const { rerender } = render(<Deneme q="jet" />)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })
    rerender(<Deneme q="jetfan" />)
    expect(iptaller).toEqual([true])
    expect(screen.getByTestId('n').textContent).toBe('yok')
  })
})
