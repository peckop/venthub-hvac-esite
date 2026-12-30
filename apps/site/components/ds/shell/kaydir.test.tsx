import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bolumeKaydir } from './SectionRail'

/* TSR-324b: bölüme kaydırma tahmin etmez, sonradan düzeltmez. Başlarken site başlığına "gizle ve tut" der; varış = hedef − yapışık şerit boyu − 16;
 * TEK scrollBy; hiçbir zamanlayıcı/düzeltme yok. İstisna (ilk 80 px, açık menü): başlık görünür kalır, pay başlığı da sayar. Sahte durum (gerçek tarayıcı değil). */

const BASLIK = 136 /* site başlığı (--kabuk-tam) */
const SERIT = 45 /* yapışık sekme şeridi */

const dikdortgen = (top: number, height: number, width = 1000) => ({ top, bottom: top + height, height, left: 0, right: width, width, x: 0, y: top, toJSON: () => '' }) as DOMRect

describe('bolumeKaydir', () => {
  let st = 0
  let elUst = 1000
  let scrollBy: ReturnType<typeof vi.fn>
  let olaylar: string[]
  let el: HTMLElement
  const tutDinle = () => olaylar.push('tut')

  const seritEkle = (konum: 'sticky' | 'fixed' = 'fixed', boy = SERIT, isaret = true): HTMLElement => {
    const s = document.createElement('div')
    if (isaret) s.setAttribute('data-vh-serit', '')
    s.style.position = konum
    s.getBoundingClientRect = () => dikdortgen(0, boy)
    document.body.appendChild(s)
    return s
  }

  beforeEach(() => {
    vi.useFakeTimers()
    st = 0
    elUst = 1000
    olaylar = []
    scrollBy = vi.fn(() => olaylar.push('scrollBy'))
    Object.defineProperty(window, 'scrollBy', { configurable: true, value: scrollBy })
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => st })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get() {
        return (this as HTMLElement).style.height.includes('kabuk-tam') ? BASLIK : 0
      },
    })
    window.addEventListener('vh-baslik-tut', tutDinle)
    el = document.createElement('section')
    el.id = 'bolum-x'
    el.getBoundingClientRect = () => dikdortgen(elUst, 300)
    document.body.appendChild(el)
  })

  afterEach(() => {
    window.removeEventListener('vh-baslik-tut', tutDinle)
    vi.useRealTimers()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
    Reflect.deleteProperty(HTMLElement.prototype, 'offsetHeight')
  })

  it('şeritli sayfa, aşağı: başlığa "tut" denir, sonra TEK scrollBy; varış = hedef − 45 − 16; hiç zamanlayıcı kalmaz', () => {
    seritEkle()
    expect(bolumeKaydir(el)).toBe(true)
    expect(olaylar).toEqual(['tut', 'scrollBy'])
    expect(scrollBy).toHaveBeenCalledTimes(1)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - (SERIT + 16), behavior: 'smooth' })
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(10000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('yukarı: başlık yine kapanır (yön ne olursa olsun), pay yine yalnız şerit + 16; tek çağrı', () => {
    seritEkle()
    st = 3000
    elUst = -500
    bolumeKaydir(el)
    expect(olaylar).toEqual(['tut', 'scrollBy'])
    expect(scrollBy).toHaveBeenLastCalledWith({ top: -500 - (SERIT + 16), behavior: 'smooth' })
    vi.advanceTimersByTime(10000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('şeritsiz sayfa (ana sayfa, panel): şerit payı 0, yalnız 16; tek çağrı, düzeltme yok', () => {
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenCalledTimes(1)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - 16, behavior: 'smooth' })
    vi.advanceTimersByTime(10000)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('başlıksız sayfada (panel) "tut" olayını dinleyen yoktur: sessizce hiçbir şey olmaz, kaydırma yine tek çağrı', () => {
    document.body.innerHTML = ''
    el = document.createElement('section')
    el.getBoundingClientRect = () => dikdortgen(elUst, 300)
    document.body.appendChild(el)
    expect(() => bolumeKaydir(el)).not.toThrow()
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('işaretsiz yapışık öğe sayılmaz (belge taranmaz); işaretli ama yapışık olmayan (static) da sayılmaz', () => {
    seritEkle('sticky', 80, false)
    const statik = seritEkle('fixed', 70)
    statik.style.position = 'static'
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - 16, behavior: 'smooth' })
  })

  it('görünmeyen (transform ile çekilmiş) sabit şerit de ölçülür: boyu aynı kalır', () => {
    const s = seritEkle('fixed')
    s.style.transform = 'translateY(-110%)'
    s.style.opacity = '0'
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - (SERIT + 16), behavior: 'smooth' })
  })

  it('iki işaretli şeritten büyüğü (üst üste değil, en alttaki kenar) alınır', () => {
    seritEkle('fixed', 45)
    seritEkle('sticky', 48)
    bolumeKaydir(el)
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - (48 + 16), behavior: 'smooth' })
  })

  it('varış ilk 80 px içindeyse başlık görünür kalır: "tut" denmez, pay başlığı da sayar', () => {
    seritEkle()
    elUst = 100
    bolumeKaydir(el)
    expect(olaylar).toEqual(['scrollBy'])
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 100 - (BASLIK + SERIT + 16), behavior: 'smooth' })
  })

  it('başlıkta açık menü varsa bugünkü davranış: "tut" denmez, pay başlığı da sayar', () => {
    seritEkle()
    const baslik = document.createElement('header')
    baslik.setAttribute('data-kabuk-baslik', '')
    const dugme = document.createElement('button')
    dugme.setAttribute('aria-expanded', 'true')
    baslik.appendChild(dugme)
    document.body.appendChild(baslik)
    bolumeKaydir(el)
    expect(olaylar).toEqual(['scrollBy'])
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - (BASLIK + SERIT + 16), behavior: 'smooth' })
  })

  it('hedefe zaten varılmışsa (|dy| ≤ 1): kaydırma da "tut" da yok', () => {
    seritEkle()
    st = 500
    elUst = SERIT + 16
    bolumeKaydir(el)
    expect(olaylar).toEqual([])
  })

  it('ani: kaydırma anlıktır (auto), yine tek çağrı', () => {
    bolumeKaydir(el, { ani: true })
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 1000 - 16, behavior: 'auto' })
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('verilen pay aynen kullanılır, "tut" denmez (imza değişmedi)', () => {
    bolumeKaydir(el, { pay: 10 })
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 990, behavior: 'smooth' })
    expect(olaylar).toEqual(['scrollBy'])
  })

  it('bölüm kimliği şeride bildirilir (vh-bolum-git)', () => {
    const git = vi.fn()
    window.addEventListener('vh-bolum-git', git)
    bolumeKaydir(el)
    expect(git).toHaveBeenCalledTimes(1)
    window.removeEventListener('vh-bolum-git', git)
  })
})
