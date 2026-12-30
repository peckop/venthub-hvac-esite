import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { secHesapla, type SecSorgu, type SecYaniti } from '@/lib/hesaplayici/hesapla-sec'
import { BAS, fanSorgusu } from './hesapla-durum'
import { HesaplaGovdesi, type HesaplaGovdesiProps } from './hesapla-govdesi'
import { ONERI_BEKLEME_MS, useFanOneri, type OneriYaniti } from './hesapla-oneri'
import { haMetinSuz } from './hesapla-ortak'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

/**
 * TSR-333: girdi ya da hat değişince eski fan önerisi yeni ihtiyacın yanında kalmaz. Üç sınav: (1) yavaş yanıt sırasında eski öneri görünmez, bekleme hâli görünür;
 * (2) iki yanıt ters sırada gelince son istek kazanır; (3) hatada eski sonuç kalmaz, "Yeniden dene" çıkar ve basınca yeniden ister.
 * Beklenen değerler bağımsızdır: sorgunun debisi ile yanıtın debisi aynı sorgudan fikstürle üretilir, karşılaştırma sorgunun `q` değeriyledir.
 */
const sorgu = (q: number, p = 130): SecSorgu => ({ dil: 'tr', q, p, kul: 'banyo', cikis: 'duvar', cap: null, tur: null, alt: [] })
const yanit = (s: SecSorgu): SecYaniti => {
  const y = secHesapla(FAN_FIKSTUR, s)
  if (y === null) throw new Error('fikstür yanıtı yok')
  return y
}
interface Bekleyen { adres: string; coz: (g: unknown) => void; red: () => void }
const bekleyenler: Bekleyen[] = []
function fetchBeklet(): void {
  vi.stubGlobal('fetch', vi.fn((adres: string) => new Promise((coz, red) => {
    bekleyenler.push({
      adres,
      coz: (g) => coz({ ok: true, status: 200, json: async () => g }),
      red: () => red(new Error('ag-yok')),
    })
  })))
}
const qDe = (b: Bekleyen): number => Number(new URL(b.adres, 'http://x').searchParams.get('q'))

beforeEach(() => {
  vi.useFakeTimers()
  bekleyenler.length = 0
  fetchBeklet()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useFanOneri: eski öneri yeni sorgunun yanında kalmaz (TSR-333)', () => {
  it('yeni sorgu bekleyince veri null ve durum yukleniyor; yanıt gelince yalnız yeni sorgunun yanıtı', async () => {
    const ilkS = sorgu(85)
    const ilk: OneriYaniti = { sorgu: ilkS, yanit: yanit(ilkS) }
    const { result, rerender } = renderHook(({ s }) => useFanOneri(s, ilk), { initialProps: { s: ilkS } })
    expect(result.current.durum).toBe('ok')
    expect(result.current.veri?.sorgu.q).toBe(85)
    const yeniS = sorgu(171)
    rerender({ s: yeniS })
    expect(result.current.durum).toBe('yukleniyor')
    expect(result.current.veri).toBeNull()
    await act(async () => { await vi.advanceTimersByTimeAsync(ONERI_BEKLEME_MS + 1) })
    expect(result.current.veri).toBeNull()
    expect(bekleyenler).toHaveLength(1)
    await act(async () => { bekleyenler[0]?.coz(yanit(yeniS)); await vi.advanceTimersByTimeAsync(1) })
    expect(result.current.durum).toBe('ok')
    expect(result.current.veri?.sorgu.q).toBe(171)
  })

  it('iki yanıt ters sırada gelince son istek kazanır; geç gelen eski yanıt yeni sonucun üstüne yazılmaz', async () => {
    const a = sorgu(85)
    const b = sorgu(171)
    const { result, rerender } = renderHook(({ s }) => useFanOneri(s, null), { initialProps: { s: a } })
    await act(async () => { await vi.advanceTimersByTimeAsync(ONERI_BEKLEME_MS + 1) })
    expect(bekleyenler.map(qDe)).toEqual([85])
    rerender({ s: b })
    await act(async () => { await vi.advanceTimersByTimeAsync(ONERI_BEKLEME_MS + 1) })
    expect(bekleyenler.map(qDe)).toEqual([85, 171])
    /* Önce son istek (171), sonra eski istek (85) yanıtlanır. */
    await act(async () => { bekleyenler[1]?.coz(yanit(b)); await vi.advanceTimersByTimeAsync(1) })
    expect(result.current.veri?.sorgu.q).toBe(171)
    await act(async () => { bekleyenler[0]?.coz(yanit(a)); await vi.advanceTimersByTimeAsync(1) })
    expect(result.current.durum).toBe('ok')
    expect(result.current.veri?.sorgu.q).toBe(171)
  })

  it('eski istek iptale rağmen hata ile dönse yeni sorgunun durumunu bozmaz', async () => {
    const a = sorgu(85)
    const b = sorgu(171)
    const { result, rerender } = renderHook(({ s }) => useFanOneri(s, null), { initialProps: { s: a } })
    await act(async () => { await vi.advanceTimersByTimeAsync(ONERI_BEKLEME_MS + 1) })
    rerender({ s: b })
    await act(async () => { await vi.advanceTimersByTimeAsync(ONERI_BEKLEME_MS + 1) })
    await act(async () => { bekleyenler[0]?.red(); await vi.advanceTimersByTimeAsync(1) })
    expect(result.current.durum).toBe('yukleniyor')
    await act(async () => { bekleyenler[1]?.coz(yanit(b)); await vi.advanceTimersByTimeAsync(1) })
    expect(result.current.veri?.sorgu.q).toBe(171)
  })

  it('ağ hatasında eski sonuç kalmaz (veri null, durum hata); tekrar yeniden ister ve yanıt gelince düzelir', async () => {
    const ilkS = sorgu(85)
    const ilk: OneriYaniti = { sorgu: ilkS, yanit: yanit(ilkS) }
    const { result, rerender } = renderHook(({ s }) => useFanOneri(s, ilk), { initialProps: { s: ilkS } })
    const yeniS = sorgu(171)
    rerender({ s: yeniS })
    await act(async () => { await vi.advanceTimersByTimeAsync(ONERI_BEKLEME_MS + 1) })
    await act(async () => { bekleyenler[0]?.red(); await vi.advanceTimersByTimeAsync(1) })
    expect(result.current.durum).toBe('hata')
    expect(result.current.veri).toBeNull()
    act(() => { result.current.tekrar() })
    await act(async () => { await vi.advanceTimersByTimeAsync(ONERI_BEKLEME_MS + 1) })
    expect(bekleyenler).toHaveLength(2)
    await act(async () => { bekleyenler[1]?.coz(yanit(yeniS)); await vi.advanceTimersByTimeAsync(1) })
    expect(result.current.durum).toBe('ok')
    expect(result.current.veri?.sorgu.q).toBe(171)
  })
})

describe('Hesapla gövdesi: öneri yenilenirken bekleme hâli (TSR-333)', () => {
  const metinOku = (dil: 'tr' | 'en'): Record<string, string> => haMetinSuz(sozluk(dil), dil)
  const ilkSorgu = fanSorgusu(BAS, 'tr')
  const ilkY = ilkSorgu ? secHesapla(FAN_FIKSTUR, ilkSorgu) : null
  const ILK: OneriYaniti | null = ilkSorgu && ilkY ? { sorgu: ilkSorgu, yanit: ilkY } : null
  const taban: HesaplaGovdesiProps = {
    dil: 'TR', mobil: false, anasayfaHref: '/tr', metin: metinOku('tr'),
    serit: { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli seviyeler', 'ds.bolumler': 'Bölümler', 'ds.diger-n': 'Diğer ({n})' },
    urunler: {}, veri: HESAP_VERISI, teklifHref: '/tr/teklif-iste', ilkOneri: ILK,
  }
  const aside = (): HTMLElement => {
    const e = document.querySelector<HTMLElement>('aside.ha-sonuc')
    if (!e) throw new Error('sonuç kartı yok')
    return e
  }
  const alanDegistir = (): void => {
    fireEvent.change(screen.getByLabelText(/^Oda alanı/, { selector: 'input:not([type="range"])' }), { target: { value: '25' } })
  }

  beforeEach(() => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
  })

  it('ihtiyaç değişince yanıt gelene dek eski model, yargı cümlesi, model sayısı ve "Teklif listesine ekle" yok; "Uygun fan aranıyor" var; yanıtla geri gelir', async () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(aside().textContent).toContain('Önerilen model')
    expect(screen.getAllByRole('button', { name: /Teklif listesine ekle/ }).length).toBeGreaterThan(0)
    const eskiModeller = document.querySelectorAll('.ha-model').length
    expect(eskiModeller).toBeGreaterThan(0)
    alanDegistir()
    await act(async () => { await vi.advanceTimersByTimeAsync(ONERI_BEKLEME_MS + 1) })
    expect(document.querySelectorAll('.ha-model')).toHaveLength(0)
    expect(aside().textContent).not.toContain('Önerilen model')
    expect(aside().textContent).not.toContain('fazla')
    expect(screen.queryAllByRole('button', { name: /Teklif listesine ekle/ })).toHaveLength(0)
    expect(document.querySelector('.ha-mod-bas p')?.textContent).toBe('Uygun fan aranıyor')
    expect(screen.getAllByText('Uygun fan aranıyor').length).toBeGreaterThanOrEqual(2)
    const b = bekleyenler[0]
    if (!b) throw new Error('istek yok')
    await act(async () => {
      const yeniS: SecSorgu = { ...(ilkSorgu as SecSorgu), q: qDe(b), p: Number(new URL(b.adres, 'http://x').searchParams.get('p')) }
      b.coz(yanit(yeniS)); await vi.advanceTimersByTimeAsync(1)
    })
    expect(screen.queryByText('Uygun fan aranıyor')).toBeNull()
    expect(document.querySelectorAll('.ha-model').length).toBeGreaterThan(0)
  })

  it('ağ hatasında eski model kalmaz; "Yeniden dene" çıkar ve basınca yeniden ister', async () => {
    render(<HesaplaGovdesi {...taban} />)
    alanDegistir()
    await act(async () => { await vi.advanceTimersByTimeAsync(ONERI_BEKLEME_MS + 1) })
    await act(async () => { bekleyenler[0]?.red(); await vi.advanceTimersByTimeAsync(1) })
    expect(document.querySelectorAll('.ha-model')).toHaveLength(0)
    expect(aside().textContent).not.toContain('Önerilen model')
    expect(screen.queryAllByRole('button', { name: /Teklif listesine ekle/ })).toHaveLength(0)
    const dene = screen.getByRole('button', { name: 'Yeniden dene' })
    fireEvent.click(dene)
    await act(async () => { await vi.advanceTimersByTimeAsync(ONERI_BEKLEME_MS + 1) })
    expect(bekleyenler.length).toBe(2)
  })
})
