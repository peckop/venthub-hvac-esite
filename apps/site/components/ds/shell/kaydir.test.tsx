import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bolumeKaydir } from './SectionRail'

/* TSR-324 / TSR-324b: bölüme kaydırma tek yönlü olmalı. Hareket sürerken ikinci kaydırma çağrısı yok; yapışık bantlar (işaretsiz de) tıklama anında ÖLÇÜLÜR;
 * bitişte yukarı doğru düzeltme yok; kullanıcı kaydırırsa iptal; scrollend vermeyen tarayıcıda konum durulunca bitiş. Sahte zamanlayıcı ve sahte kaydırma durumu. */

const BASLIK = 136 /* site başlığı (--kabuk-tam) */
const BANT = 45 /* mekân sekme şeridi */
const BANT_PAY = BANT + 16 /* başlık gizli varış: 61 */
const TAM_PAY = BASLIK + BANT + 16 /* başlık görünür varış: 197 */

const dikdortgen = (top: number, height: number, width = 1000) => ({ top, bottom: top + height, height, left: 0, right: width, width, x: 0, y: top, toJSON: () => '' })

describe('bolumeKaydir hareket', () => {
  let st = 0
  let elUst = 1000
  let baslikGorunur = true
  let scrollBy: ReturnType<typeof vi.fn>
  let el: HTMLElement
  let bant: HTMLElement

  /** Yapışık bant ekler: işaretsiz (`data-vh-serit` yok), yalnız position + top + ölçü. */
  const bantEkle = (top: string, boy: number): HTMLElement => {
    const b = document.createElement('div')
    b.style.position = 'sticky'
    b.style.top = top
    b.getBoundingClientRect = () => dikdortgen(parseFloat(top), boy) as DOMRect
    document.body.appendChild(b)
    return b
  }

  beforeEach(() => {
    vi.useFakeTimers()
    st = 0
    elUst = 1000
    baslikGorunur = true
    scrollBy = vi.fn()
    Object.defineProperty(window, 'scrollBy', { configurable: true, value: scrollBy })
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => st })
    Object.defineProperty(document.documentElement, 'scrollTop', { configurable: true, get: () => st })
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, get: () => 6000 })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get() {
        const h = (this as HTMLElement).style.height
        if (h.includes('kabuk-tam')) return BASLIK
        if (h.includes('kabuk-ust')) return baslikGorunur ? BASLIK : 0
        return 0
      },
    })
    // Site başlığı: yapışık ama pay hesabına girmez (kendi kuralıyla gizlenir).
    const baslik = document.createElement('header')
    baslik.setAttribute('data-kabuk-baslik', '')
    baslik.style.position = 'fixed'
    baslik.style.top = '0px'
    baslik.getBoundingClientRect = () => dikdortgen(0, BASLIK) as DOMRect
    document.body.appendChild(baslik)
    bant = bantEkle(`${BASLIK}px`, BANT)
    bant.getBoundingClientRect = () => dikdortgen(baslikGorunur ? BASLIK : 0, BANT) as DOMRect
    document.elementsFromPoint = (_x: number, y: number) => (bant.isConnected && y < (baslikGorunur ? BASLIK : 0) + BANT ? [bant] : [])
    el = document.createElement('section')
    el.id = 'bolum-x'
    el.getBoundingClientRect = () => dikdortgen(elUst, 300) as DOMRect
    document.body.appendChild(el)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
    Reflect.deleteProperty(HTMLElement.prototype, 'offsetHeight')
  })

  /** Yumuşak kaydırmayı simüle eder: konum her adımda değişir, bölüm o kadar yukarı çıkar. */
  const hareket = (toplam: number, adim = 16, kare = 40) => {
    baslikGorunur = toplam < 0 /* aşağı kayınca başlık gizlenir, yukarı kayınca görünür (baslik-gizleme.ts) */
    bant.style.top = baslikGorunur ? `${BASLIK}px` : '0px' /* şerit `top: var(--kabuk-ust)` ile başlığı izler */
    for (let i = 0; i < kare; i++) {
      vi.advanceTimersByTime(adim)
      st += toplam / kare
      elUst -= toplam / kare
    }
  }

  it('işaretsiz yapışık şerit ölçülür: aşağı inerken başlık gizlenir, pay yalnız şerit + 16 (61); tek çağrı, hareket sürerken ve sonra ikinci çağrı yok', () => {
    expect(bolumeKaydir(el)).toBe(true)
    expect(scrollBy).toHaveBeenCalledTimes(1)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - BANT_PAY, behavior: 'smooth' })
    hareket(1000 - BANT_PAY)
    vi.advanceTimersByTime(3000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('başlık şu an gizliyken (top 0) aynı pay', () => {
    baslikGorunur = false
    bant.style.top = '0px'
    bant.getBoundingClientRect = () => dikdortgen(0, BANT) as DOMRect
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - BANT_PAY, behavior: 'smooth' })
  })

  it('üst üste binen iki bant: pay ikisinin toplamı (45 + 48) + 16', () => {
    bantEkle(`${BASLIK + BANT}px`, 48)
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - (BANT + 48 + 16), behavior: 'smooth' })
  })

  it('şeritsiz sayfa (ana sayfa): pay yalnız 16, bitişte düzeltme çağrısı yok', () => {
    bant.remove()
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenCalledTimes(1)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - 16, behavior: 'smooth' })
    hareket(1000 - 16)
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('yapışık olmayan (static) ya da dar öğe pay eklemez', () => {
    bant.style.position = 'static'
    const dar = bantEkle('0px', 40)
    dar.getBoundingClientRect = () => dikdortgen(0, 40, 200) as DOMRect
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - 16, behavior: 'smooth' })
  })

  it('yukarı çıkarken başlık görünür: tam pay (başlık + şerit + 16)', () => {
    st = 3000
    elUst = -500
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: -500 - TAM_PAY, behavior: 'smooth' })
  })

  it('şeritsiz sayfada yukarı çıkarken pay başlık boyu + 16 (ölçülür)', () => {
    bant.remove()
    st = 3000
    elUst = -500
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: -500 - (BASLIK + 16), behavior: 'smooth' })
  })

  it('ilk 80 px içinde varış başlığı görünür bırakır: tam pay', () => {
    elUst = 100
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 100 - TAM_PAY, behavior: 'smooth' })
  })

  it('bitişte aşağı yönde kalan sapma: tek anlık düzeltme; scrollend yoksa yedek yoklama bitişi bulur', () => {
    bolumeKaydir(el)
    hareket(1000 - BANT_PAY - 30) // 30 px eksik kaldı: bölüm varışta 91 px'te
    expect(scrollBy).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(3000)
    expect(scrollBy).toHaveBeenCalledTimes(2)
    const son = scrollBy.mock.lastCall?.[0] as { top: number; behavior: string }
    expect(son.behavior).toBe('auto')
    expect(son.top).toBeCloseTo(30, 3)
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(2)
  })

  it('bitişte YUKARI doğru düzeltme yok: hedef fazla yukarıda kalsa bile (aşağı hareket)', () => {
    bolumeKaydir(el)
    hareket(1000 - BANT_PAY + 30) // 30 px fazla kaydı: bölüm 31 px'te (şeridin altında kısmen)
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('bitişte YUKARI doğru düzeltme yok: yukarı hareketin sapması da bırakılır', () => {
    st = 3000
    elUst = -500
    bolumeKaydir(el)
    hareket(-500 - TAM_PAY - 30)
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('scrollend gelirse düzeltme (yoklamayı beklemeden) oturma süresinden sonra tek sefer', () => {
    bolumeKaydir(el)
    hareket(1000 - BANT_PAY - 30)
    window.dispatchEvent(new Event('scrollend'))
    vi.advanceTimersByTime(299)
    expect(scrollBy).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(2)
    expect(scrollBy).toHaveBeenCalledTimes(2)
    window.dispatchEvent(new Event('scrollend'))
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(2)
  })

  it('kullanıcı tekerlekle kaydırırsa düzeltme iptal', () => {
    bolumeKaydir(el)
    hareket(1000 - BANT_PAY - 30)
    document.dispatchEvent(new Event('wheel'))
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('dokunma ve gezinme tuşu da iptal eder; harf tuşu etmez', () => {
    bolumeKaydir(el)
    hareket(1000 - BANT_PAY - 30)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown' }))
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(1)

    scrollBy.mockClear()
    elUst = 1000
    st = 0
    bolumeKaydir(el)
    hareket(1000 - BANT_PAY - 30)
    document.dispatchEvent(new Event('touchstart'))
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('yeni kaydırma, öncekinin bekleyen düzeltmesini iptal eder', () => {
    bolumeKaydir(el)
    hareket(1000 - BANT_PAY - 30)
    scrollBy.mockClear()
    const baska = document.createElement('section')
    baska.getBoundingClientRect = () => dikdortgen(2000, 300) as DOMRect
    document.body.appendChild(baska)
    bolumeKaydir(baska)
    expect(scrollBy).toHaveBeenCalledTimes(1)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 2000 - BANT_PAY, behavior: 'smooth' })
    vi.advanceTimersByTime(5000)
    const cagrilar = scrollBy.mock.calls.filter((c) => (c[0] as { behavior: string }).behavior === 'auto')
    expect(cagrilar.length).toBeLessThanOrEqual(1)
  })

  it('ani: kaydırma anlıktır (auto), yine tek çağrı', () => {
    bolumeKaydir(el, { ani: true })
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - BANT_PAY, behavior: 'auto' })
    hareket(1000 - BANT_PAY)
    vi.advanceTimersByTime(3000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('verilen pay aynen kullanılır (imza değişmedi)', () => {
    bolumeKaydir(el, { pay: 10 })
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 990, behavior: 'smooth' })
  })
})
