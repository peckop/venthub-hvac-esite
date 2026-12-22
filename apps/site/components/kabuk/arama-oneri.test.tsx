import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { oneriGruplari, useAramaOneri } from './arama-oneri'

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

describe('oneriGruplari', () => {
  it('ürünler ve modeller DS gruplarına, tür doğrudan satıra eşlenir; adresi olmayan satır bağlantısız kalır', () => {
    const { gruplar, dogrudan } = oneriGruplari(YANIT, METIN)
    expect(gruplar?.map((g) => g.seviye)).toEqual(['seri', 'model'])
    expect(gruplar?.[0]?.ad).toBe('Ürünler')
    expect(gruplar?.[0]?.sonuclar[0]).toMatchObject({ ad: 'Lineo Quiet', alt: '12 model', href: '/tr/urunler/lineo-quiet' })
    expect(gruplar?.[1]?.sonuclar[0]).toEqual({ ad: 'Lineo 125 Quiet', alt: 'VRT-17161 · Lineo Quiet' })
    expect(dogrudan).toMatchObject({ ad: 'Kanal Tipi Fanlar', alt: '126 model', href: '/tr/urunler/kanal-tipi-fanlar' })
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
    const fetchSahte = vi.fn(async (adres: string) => ({ ok: adres.length > 0, json: async () => YANIT }))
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
