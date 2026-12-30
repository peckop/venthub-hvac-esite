import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bolumeKaydir } from './SectionRail'

/* TSR-324: bölüme kaydırma tek yönlü olmalı. Hareket sürerken ikinci kaydırma çağrısı yok; düzeltme yalnız bitişten sonra, tek ve yalnız sapma varsa;
 * kullanıcı kaydırırsa iptal; scrollend vermeyen tarayıcıda konum durulunca bitiş. Sahte zamanlayıcı ve sahte kaydırma durumu (gerçek tarayıcı ölçümü değil). */

const SERIT_ALT = 48
const BASLIK = 136
const SERIT_PAY = SERIT_ALT + 16 /* şeritli sayfa, başlık gizli: 64 */
const TAM_PAY = BASLIK + SERIT_ALT + 16 /* şeritli sayfa, başlık görünür: 200 */

describe('bolumeKaydir hareket', () => {
  let st = 0
  let elUst = 1000
  let scrollBy: ReturnType<typeof vi.fn>
  let el: HTMLElement

  beforeEach(() => {
    vi.useFakeTimers()
    st = 0
    elUst = 1000
    scrollBy = vi.fn()
    Object.defineProperty(window, 'scrollBy', { configurable: true, value: scrollBy })
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => st })
    Object.defineProperty(document.documentElement, 'scrollTop', { configurable: true, get: () => st })
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, get: () => 6000 })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get() {
        const h = (this as HTMLElement).style.height
        if ((this as HTMLElement).hasAttribute('data-vh-serit')) return SERIT_ALT
        return h.includes('kabuk-tam') ? BASLIK : 0
      },
    })
    const sticky = document.createElement('div')
    sticky.setAttribute('data-vh-serit', '')
    sticky.style.position = 'sticky'
    sticky.getBoundingClientRect = () => ({ top: 0, bottom: SERIT_ALT, height: SERIT_ALT, left: 0, right: 0, width: 0, x: 0, y: 0, toJSON: () => '' })
    document.body.appendChild(sticky)
    document.elementsFromPoint = (_x: number, y: number) => (y < SERIT_ALT && sticky.isConnected ? [sticky] : [])
    el = document.createElement('section')
    el.id = 'bolum-x'
    el.getBoundingClientRect = () => ({ top: elUst, bottom: elUst + 300, height: 300, left: 0, right: 0, width: 0, x: 0, y: elUst, toJSON: () => '' })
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
    for (let i = 0; i < kare; i++) {
      vi.advanceTimersByTime(adim)
      st += toplam / kare
      elUst -= toplam / kare
    }
  }

  it('aşağı inerken tek kaydırma çağrısı, başlık gizlenir: yalnız şerit payı; hareket sürerken ve sonra ikinci çağrı yok', () => {
    expect(bolumeKaydir(el)).toBe(true)
    expect(scrollBy).toHaveBeenCalledTimes(1)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - SERIT_PAY, behavior: 'smooth' })
    // Eski 520/900 ms düzeltmeleri hareketin ortasına denk gelirdi: hareket sürerken (kare başına 16 ms, 320 ms) zaman ilerler.
    hareket(1000 - SERIT_PAY)
    vi.advanceTimersByTime(3000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('şeritli sayfa: pay 64 (şerit 48 + 16)', () => {
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - 64, behavior: 'smooth' })
  })

  it('şeritsiz sayfa (ana sayfa): pay yalnız 16, bitişte düzeltme çağrısı yok', () => {
    document.querySelector('[data-vh-serit]')?.remove()
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenCalledTimes(1)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - 16, behavior: 'smooth' })
    hareket(1000 - 16)
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('şeritsiz sayfada yukarı çıkarken pay başlık boyu + 16 (ölçülür)', () => {
    document.querySelector('[data-vh-serit]')?.remove()
    st = 3000
    elUst = -500
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: -500 - (BASLIK + 16), behavior: 'smooth' })
  })

  it('şerit yapışık değilse (static) pay eklenmez', () => {
    const s = document.querySelector<HTMLElement>('[data-vh-serit]')
    if (s) s.style.position = 'static'
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - 16, behavior: 'smooth' })
  })

  it('yukarı çıkarken başlık görünür: tam pay (başlık + şerit + 16)', () => {
    st = 3000
    elUst = -500
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: -500 - TAM_PAY, behavior: 'smooth' })
  })

  it('ilk 80 px içinde varış başlığı görünür bırakır: tam pay', () => {
    elUst = 100
    bolumeKaydir(el)
    // şerit payıyla hedef 100 - 64 = 36 < 80 → başlık görünür kalacak, tam pay
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 100 - TAM_PAY, behavior: 'smooth' })
  })

  it('bitişten sonra sapma varsa tek anlık düzeltme; scrollend yoksa yedek yoklama bitişi bulur', () => {
    bolumeKaydir(el)
    hareket(1000 - SERIT_PAY - 30) // 30 px eksik kaldı: bölüm varışta 94 px'te
    expect(scrollBy).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(3000)
    expect(scrollBy).toHaveBeenCalledTimes(2)
    const son = scrollBy.mock.lastCall?.[0] as { top: number; behavior: string }
    expect(son.behavior).toBe('auto')
    expect(son.top).toBeCloseTo(30, 3)
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(2)
  })

  it('scrollend gelirse düzeltme (yoklamayı beklemeden) oturma süresinden sonra tek sefer', () => {
    bolumeKaydir(el)
    hareket(1000 - SERIT_PAY - 30)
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
    hareket(1000 - SERIT_PAY - 30)
    document.dispatchEvent(new Event('wheel'))
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('dokunma ve gezinme tuşu da iptal eder; harf tuşu etmez', () => {
    bolumeKaydir(el)
    hareket(1000 - SERIT_PAY - 30)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown' }))
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(1)

    scrollBy.mockClear()
    elUst = 1000
    st = 0
    bolumeKaydir(el)
    hareket(1000 - SERIT_PAY - 30)
    document.dispatchEvent(new Event('touchstart'))
    vi.advanceTimersByTime(5000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('yeni kaydırma, öncekinin bekleyen düzeltmesini iptal eder', () => {
    bolumeKaydir(el)
    hareket(1000 - SERIT_PAY - 30)
    scrollBy.mockClear()
    const baska = document.createElement('section')
    baska.getBoundingClientRect = () => ({ top: 2000, bottom: 2300, height: 300, left: 0, right: 0, width: 0, x: 0, y: 2000, toJSON: () => '' })
    document.body.appendChild(baska)
    bolumeKaydir(baska)
    expect(scrollBy).toHaveBeenCalledTimes(1)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 2000 - SERIT_PAY, behavior: 'smooth' })
    vi.advanceTimersByTime(5000) // baska sabit kaldı → o bölüm için tek düzeltme olabilir, eskisi (el) için değil
    const cagrilar = scrollBy.mock.calls.filter((c) => (c[0] as { behavior: string }).behavior === 'auto')
    expect(cagrilar.length).toBeLessThanOrEqual(1)
  })

  it('ani: kaydırma anlıktır (auto), yine tek çağrı', () => {
    bolumeKaydir(el, { ani: true })
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - SERIT_PAY, behavior: 'auto' })
    hareket(1000 - SERIT_PAY)
    vi.advanceTimersByTime(3000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('verilen pay aynen kullanılır (imza değişmedi)', () => {
    bolumeKaydir(el, { pay: 10 })
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 990, behavior: 'smooth' })
  })
})
