import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DepoKapsamiBaglam } from '@/components/ds/listing/DepoKapsami'
import { sozluk } from '@/i18n'
import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import { olcumOkumasi, OLCUM_SIMDI } from '@/lib/panel/teklifler/olcum-ornek'

import { gorunumDeposuKur, TeklifAracSag } from './arac-sag'
import { baslikOzetiKur, BaslikOzetiSaglayici, TeklifBaslikOzeti, useBaslikOzetiYuvasi } from './baslik-ozeti'
import { onizlemeAcikMi, ONIZLEME_ANAHTARI, onizlemeTercihiEtkin, onizlemeTercihiOku, onizlemeTercihiYaz } from './onizleme-tercihi'
import { TeklifListesi } from './teklif-listesi'

/**
 * Teklifler yuvalarının küçük parçaları (STS-141, TSR-304c): tercih deposu (kapsam, bozuk değer, kapalı depo), genişlik kuralı, başlık özeti yuvası, görünüm deposu ve
 * kiracı kapsamlı anahtarla çalışan liste. Ağ yok. Ekran düzeyi davranışlar `app/[lang]/(panel)/panel/teklifler/yuvalar.test.tsx`'tedir.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

const T = sozluk('tr')

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1100 })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
  localStorage.clear()
  window.history.replaceState(null, '', window.location.pathname)
})

describe('önizleme tercihi ve genişlik kuralı', () => {
  it('genişlik kuralı: 1008 altı hiç açık değil; kayıtlı tercih varsayılanı ezer; kayıt yokken 1296 ve üstü açık', () => {
    expect(onizlemeAcikMi(1007, true)).toBe(false)
    expect(onizlemeAcikMi(1008, true)).toBe(true)
    expect(onizlemeAcikMi(1500, false)).toBe(false)
    expect(onizlemeAcikMi(1295, null)).toBe(false)
    expect(onizlemeAcikMi(1296, null)).toBe(true)
    expect(onizlemeAcikMi(0, null)).toBe(false)
    // Düğmenin basılı hâli yer olmasa da tercihi söyler.
    expect(onizlemeTercihiEtkin(900, true)).toBe(true)
    expect(onizlemeTercihiEtkin(900, null)).toBe(false)
  })

  it('tercih yalnız "1" ve "0" olarak, kapsamlı anahtarla yazılır; başka kapsamın değeri okunmaz', () => {
    onizlemeTercihiYaz('k1.u1', true)
    expect(localStorage.getItem(`${ONIZLEME_ANAHTARI}@k1.u1`)).toBe('1')
    expect(localStorage.getItem(ONIZLEME_ANAHTARI)).toBeNull()
    expect(onizlemeTercihiOku('k1.u1')).toBe(true)
    expect(onizlemeTercihiOku('k1.baskasi')).toBeNull()
    expect(onizlemeTercihiOku(null)).toBeNull()
    onizlemeTercihiYaz('k1.u1', false)
    expect(onizlemeTercihiOku('k1.u1')).toBe(false)
  })

  it('bozuk saklı değer ve kapalı depo hata vermez: tercih "yok" sayılır', () => {
    localStorage.setItem(ONIZLEME_ANAHTARI, 'evet-belki')
    expect(onizlemeTercihiOku(null)).toBeNull()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('depo kapalı')
    })
    expect(onizlemeTercihiOku(null)).toBeNull()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('depo dolu')
    })
    expect(() => onizlemeTercihiYaz(null, true)).not.toThrow()
  })
})

describe('başlık özeti yuvası', () => {
  it('yaz → oku → abone: aynı içerik yeniden yazılınca abone bilgilenir; boş yazım kararlı boş nesneyi verir', () => {
    const yuva = baslikOzetiKur()
    const bos = yuva.oku()
    const f = vi.fn()
    const kaldir = yuva.abone(f)
    yuva.yaz([{ ad: 'A', deger: '1' }])
    expect(yuva.oku()).toEqual([{ ad: 'A', deger: '1' }])
    yuva.yaz([])
    expect(yuva.oku()).toBe(bos)
    expect(f).toHaveBeenCalledTimes(2)
    kaldir()
    yuva.yaz([{ ad: 'B', deger: '2' }])
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('sağlayıcı yoksa ya da özet boşsa başlık parçası hiçbir şey çizmez; yazılınca çizer, silinince kaldırır', () => {
    const tek = render(<TeklifBaslikOzeti />)
    expect(tek.container.querySelector('[data-teklif-baslik-ozeti]')).toBeNull()
    cleanup()
    function Yazar({ n }: { n: number }) {
      const yuva = useBaslikOzetiYuvasi()
      return (
        <button type="button" onClick={() => yuva?.yaz(n === 0 ? [] : [{ ad: 'Açık', deger: String(n) }])}>
          yaz
        </button>
      )
    }
    const { container, rerender } = render(
      <BaslikOzetiSaglayici>
        <TeklifBaslikOzeti />
        <Yazar n={3} />
      </BaslikOzetiSaglayici>,
    )
    expect(container.querySelector('[data-teklif-baslik-ozeti]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'yaz' }))
    expect(container.querySelector('[data-teklif-baslik-ozeti]')?.textContent).toContain('Açık')
    rerender(
      <BaslikOzetiSaglayici>
        <TeklifBaslikOzeti />
        <Yazar n={0} />
      </BaslikOzetiSaglayici>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'yaz' }))
    expect(container.querySelector('[data-teklif-baslik-ozeti]')).toBeNull()
  })
})

describe('görünüm deposu ve araç satırı sağı tek başına', () => {
  it('depo yalnız değer değişince abone bilgilendirir; başlangıç tablo', () => {
    const depo = gorunumDeposuKur()
    const f = vi.fn()
    depo.abone(f)
    expect(depo.oku()).toBe('tablo')
    depo.yaz('tablo')
    expect(f).not.toHaveBeenCalled()
    depo.yaz('diger')
    depo.yaz('diger')
    expect(depo.oku()).toBe('diger')
    expect(f).toHaveBeenCalledTimes(1)
    depo.yaz('kart')
    expect(depo.oku()).toBe('kart')
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('araç satırı dışında (görünüm seçicisi bulunamazsa) tablo varsayılır: düğmeler görünür, basış işleyicileri çağrılır', () => {
    const depo = gorunumDeposuKur()
    const grup = vi.fn()
    const onizleme = vi.fn()
    const metin = teklifMetniDilden('tr')
    const M = (a: string): string => metin[a] ?? a
    const { container } = render(<TeklifAracSag M={M} depo={depo} grup onGrup={grup} onizleme={false} onOnizleme={onizleme} />)
    expect((container.querySelector('[data-teklif-arac-sag]') as HTMLElement).hidden).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: T['tk.tt-grup'] ?? '' }))
    fireEvent.click(screen.getByRole('button', { name: T['tk.tt-onizleme'] ?? '' }))
    expect(grup).toHaveBeenCalledTimes(1)
    expect(onizleme).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: T['tk.tt-grup'] ?? '' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: T['tk.tt-onizleme'] ?? '' }).getAttribute('aria-pressed')).toBe('false')
  })
})

describe('liste, kiracı kapsamlı tercihle', () => {
  const okuma = olcumOkumasi(false)
  const teklifler = okuma.durum === 'tamam' ? okuma.teklifler : []
  const goster = (kapsam: string | null) =>
    render(
      <DepoKapsamiBaglam.Provider value={kapsam}>
        <TeklifListesi teklifler={teklifler} bugun={bugunGunu(OLCUM_SIMDI)} dil="tr" metin={teklifMetniDilden('tr')} kesildi={false} sinir={200} ilk={{ hizli: '', tarih: '', site: false }} />
      </DepoKapsamiBaglam.Provider>,
    )
  const onizlemeDugmesi = (): HTMLElement => document.querySelector('[data-arac="onizleme"]') as HTMLElement
  const yenidenOlc = (): void => {
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
  }

  it('önizleme düğmesi tercihi KAPSAMLI anahtara yazar, kapsamsız anahtara yazmaz; panel açılır', () => {
    goster('k1.u1')
    yenidenOlc()
    expect(document.querySelectorAll('aside.vh-onz').length).toBe(0)
    fireEvent.click(onizlemeDugmesi())
    expect(localStorage.getItem(`${ONIZLEME_ANAHTARI}@k1.u1`)).toBe('1')
    expect(localStorage.getItem(ONIZLEME_ANAHTARI)).toBeNull()
    expect(document.querySelectorAll('aside.vh-onz').length).toBe(1)
  })

  it('başka kullanıcının kapsamındaki tercih bu kullanıcıda uygulanmaz', () => {
    localStorage.setItem(`${ONIZLEME_ANAHTARI}@k1.baskasi`, '1')
    goster('k1.u1')
    yenidenOlc()
    expect(document.querySelectorAll('aside.vh-onz').length).toBe(0)
    expect(onizlemeDugmesi().getAttribute('aria-pressed')).toBe('false')
  })

  it('kapsamsız sayfada (kapsam yok) tercih kapsamsız anahtarla çalışır; arama metni hiçbir depoya yazılmaz', () => {
    goster(null)
    yenidenOlc()
    fireEvent.click(onizlemeDugmesi())
    expect(localStorage.getItem(ONIZLEME_ANAHTARI)).toBe('1')
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'gizliarama' } })
    const tum = Object.keys(localStorage).map((k) => `${k}=${localStorage.getItem(k) ?? ''}`)
    expect(tum.filter((s) => s.includes('gizliarama'))).toEqual([])
    expect(window.location.search).not.toContain('gizliarama')
  })

  it('boş liste (veri yok) ve panel tercihi açıkken çökmez; tablo ve sağ panel yerine üç başlangıç kartı çizilir', () => {
    localStorage.setItem(ONIZLEME_ANAHTARI, '1')
    render(<TeklifListesi teklifler={[]} bugun={bugunGunu(OLCUM_SIMDI)} dil="tr" metin={teklifMetniDilden('tr')} kesildi={false} sinir={200} ilk={{ hizli: '', tarih: '', site: false }} />)
    yenidenOlc()
    expect(document.querySelector('[data-baslangic]')).toBeTruthy()
    expect([...document.querySelectorAll('[data-baslangic-kart]')].map((k) => k.getAttribute('data-baslangic-kart'))).toEqual(['teklif-yeni', 'talepten', 'firsattan'])
    expect(document.querySelectorAll('aside.vh-onz').length).toBe(0)
  })
})
