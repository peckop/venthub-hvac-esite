import { act, cleanup, render } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

/**
 * SiteShell window 'message' dinleyicisi gönderen doğrulaması (TSR-105 güvenlik):
 * yabancı origin ya da kıyas çerçevesi dışındaki kaynak ne olay tetikler ne paneli kapatır.
 */
afterEach(cleanup)

// SiteShell'in içe aktarma zinciri ağırdır; paralel koşuda ilk testin 5 sn sınırını aşmasın diye önceden ısıtılır.
beforeAll(async () => {
  await import('./SiteShell')
}, 60_000)

const KIYAS_CERCEVE = 'iframe[name="vh-kiyas"]'

async function kabukAc() {
  const { SiteShell } = await import('./SiteShell')
  return render(<SiteShell metin={{}} yasalPanel={(id: string) => '/yasal/' + id} />)
}

function mesaj(data: unknown, origin: string, source: MessageEventSource | null) {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin, source }))
  })
}

function cerceveAc() {
  act(() => {
    window.dispatchEvent(new CustomEvent('vh-yasal-ac', { detail: { sayfa: 'kvkk' } }))
  })
  return document.querySelector<HTMLIFrameElement>(KIYAS_CERCEVE)
}

describe('SiteShell message dinleyicisi', () => {
  it('yabancı origin: vh-yasal-onay olayı tetiklenmez', async () => {
    await kabukAc()
    const onay = vi.fn()
    window.addEventListener('vh-yasal-onay', onay)
    mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, 'https://kotu.example', window)
    window.removeEventListener('vh-yasal-onay', onay)
    expect(onay).not.toHaveBeenCalled()
  })

  it('doğru origin, çerçeve yokken kaynak kabuğun kendi penceresi ya da başka bir pencere: vh-yasal-onay olayı tetiklenmez', async () => {
    await kabukAc()
    expect(document.querySelector(KIYAS_CERCEVE)).toBeNull()
    const onay = vi.fn()
    window.addEventListener('vh-yasal-onay', onay)
    mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, window.location.origin, window)
    mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, window.location.origin, null)
    const baska = document.createElement('iframe')
    document.body.appendChild(baska)
    mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, window.location.origin, baska.contentWindow)
    baska.remove()
    window.removeEventListener('vh-yasal-onay', onay)
    expect(onay).not.toHaveBeenCalled()
  })

  it('doğru origin, çerçeve yokken kaynak üst pencere (kabuk bir çerçevenin içinde): vh-yasal-onay olayı tetiklenir', async () => {
    const ust = document.createElement('iframe')
    document.body.appendChild(ust)
    const orijinal = Object.getOwnPropertyDescriptor(window, 'parent')
    Object.defineProperty(window, 'parent', { configurable: true, get: () => ust.contentWindow })
    try {
      await kabukAc()
      const onay = vi.fn()
      window.addEventListener('vh-yasal-onay', onay)
      mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, window.location.origin, ust.contentWindow)
      window.removeEventListener('vh-yasal-onay', onay)
      expect(onay).toHaveBeenCalledTimes(1)
    } finally {
      if (orijinal) Object.defineProperty(window, 'parent', orijinal)
      else Reflect.deleteProperty(window, 'parent')
      ust.remove()
    }
  })

  it('yabancı origin: vh-kiyas-kapat kıyas panelini kapatmaz', async () => {
    await kabukAc()
    const cerceve = cerceveAc()
    expect(cerceve).not.toBeNull()
    mesaj('vh-kiyas-kapat', 'https://kotu.example', cerceve!.contentWindow)
    expect(document.querySelector(KIYAS_CERCEVE)).not.toBeNull()
  })

  it('doğru origin ama kaynak kıyas çerçevesi değil: panel kapanmaz, olay tetiklenmez', async () => {
    await kabukAc()
    expect(cerceveAc()).not.toBeNull()
    const onay = vi.fn()
    window.addEventListener('vh-yasal-onay', onay)
    mesaj('vh-kiyas-kapat', window.location.origin, window)
    mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, window.location.origin, window)
    window.removeEventListener('vh-yasal-onay', onay)
    expect(document.querySelector(KIYAS_CERCEVE)).not.toBeNull()
    expect(onay).not.toHaveBeenCalled()
  })

  it('doğru origin + kaynak kıyas çerçevesi: vh-kiyas-kapat paneli kapatır, vh-yasal-onay olayı geçer', async () => {
    await kabukAc()
    const cerceve = cerceveAc()
    expect(cerceve).not.toBeNull()
    const onay = vi.fn()
    window.addEventListener('vh-yasal-onay', onay)
    mesaj({ tip: 'vh-yasal-onay', sayfa: 'kvkk' }, window.location.origin, cerceve!.contentWindow)
    window.removeEventListener('vh-yasal-onay', onay)
    expect(onay).toHaveBeenCalledTimes(1)
    mesaj('vh-kiyas-kapat', window.location.origin, cerceve!.contentWindow)
    expect(document.querySelector(KIYAS_CERCEVE)).toBeNull()
  })
})

/**
 * SiteShell eşleşme kanalı (?es=&tara=1) doğrulaması ve onayı (TSR-105 güvenlik):
 * biçimi geçersiz kimlik yok sayılır; geçerli kimlikte bile tarama onaydan önce başlamaz.
 */
describe('SiteShell eşleşme kanalı', () => {
  const METIN = { 'js.esles-onay': 'Telefondan tarama başlatılsın mı', 'js.esles-onayla': 'Taramayı başlat', 'ds.tara': 'Tara' }

  function esleKur() {
    const esle = { yeni: vi.fn(() => 'yeniKanal01'), dinle: vi.fn(() => undefined), gonder: vi.fn(), adres: vi.fn(() => null) }
    Object.assign(window, { VHKatalog: { esle } })
    return esle
  }

  async function adresleAc(sorgu: string) {
    window.history.replaceState(null, '', '/' + sorgu)
    const { SiteShell } = await import('./SiteShell')
    return render(<SiteShell metin={METIN} yasalPanel={(id: string) => '/yasal/' + id} />)
  }

  const taraSayfasi = () => Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => d.getAttribute('aria-label') === 'Tara' && !(d.textContent ?? '').includes('Taramayı başlat'))

  afterEach(() => {
    window.history.replaceState(null, '', '/')
    Reflect.deleteProperty(window, 'VHKatalog')
  })

  it.each([
    ['kısa', 'abc123'],
    ['boşluklu', 'abcd%20efgh1234'],
    ['script içeren', '%3Cscript%3Ealert(1)%3C/script%3E'],
    ['çok uzun', 'a'.repeat(65)],
  ])('geçersiz es (%s): kanal kurulmaz, onay açılmaz', async (_ad, es) => {
    esleKur()
    await adresleAc('?tara=1&es=' + es)
    await act(async () => { await Promise.resolve() })
    expect(document.body.textContent).not.toContain('Taramayı başlat')
    expect(taraSayfasi()).toHaveLength(0)
  })

  it('geçerli es: kanal kurulur ama onaydan önce tarama başlamaz', async () => {
    const esle = esleKur()
    await adresleAc('?tara=1&es=Kanal_ID-12345678')
    await act(async () => { await Promise.resolve() })
    expect(document.body.textContent).toContain('Taramayı başlat')
    expect(document.body.textContent).toContain('Telefondan tarama başlatılsın mı')
    expect(esle.gonder).not.toHaveBeenCalled()
    expect(taraSayfasi()).toHaveLength(0)
  })

  it('geçerli es, tara=1 yok: onay açılmaz', async () => {
    esleKur()
    await adresleAc('?es=Kanal_ID-12345678')
    await act(async () => { await Promise.resolve() })
    expect(document.body.textContent).not.toContain('Taramayı başlat')
  })

  it('onay düğmesine basınca onay kapanır', async () => {
    esleKur()
    await adresleAc('?tara=1&es=Kanal_ID-12345678')
    await act(async () => { await Promise.resolve() })
    const dugme = Array.from(document.querySelectorAll('button')).find((b) => b.textContent === 'Taramayı başlat')
    expect(dugme).toBeDefined()
    act(() => { dugme!.click() })
    expect(document.body.textContent).not.toContain('Taramayı başlat')
    expect(taraSayfasi()).toHaveLength(1)
  })
})

/**
 * SiteShell sunucu ve istemci ilk çıktısı (TSR-105 U1): tarayıcıdan okunan değerler (ses tanıma desteği, adres sorgusu,
 * pencere genişliği) çizimde doğrudan okunmaz; sunucu anlık görüntüsüyle istemcinin ilk çıktısı aynıdır.
 */
describe('SiteShell sunucu ve istemci ilk çıktısı', () => {
  const METIN = { 'ds.sesle': 'Sesle ara' }

  afterEach(() => {
    window.history.replaceState(null, '', '/')
    Reflect.deleteProperty(window, 'SpeechRecognition')
  })

  /** Sunucu çıktısını üretir, aynı çıktının üstüne hidrasyon yapar; çizim sırasında aramaKur'a giden sorguları ve hidrasyon hatalarını döner. */
  async function sunucudanBaglan() {
    const { SiteShell } = await import('./SiteShell')
    const { renderToString } = await import('react-dom/server')
    const { hydrateRoot } = await import('react-dom/client')
    const sorgular: string[] = []
    const eleman = <SiteShell metin={METIN} yasalPanel={(id: string) => '/yasal/' + id} aramaKur={(q: string) => { sorgular.push(q); return {} }} />
    const sunucuHtml = renderToString(eleman)
    const sunucuSorgulari = sorgular.splice(0)
    const kap = document.createElement('div')
    kap.innerHTML = sunucuHtml
    document.body.appendChild(kap)
    const hatalar: unknown[] = []
    let kok!: ReturnType<typeof hydrateRoot>
    await act(async () => {
      kok = hydrateRoot(kap, eleman, { onRecoverableError: (e) => { hatalar.push(e) } })
    })
    const kapat = () => { act(() => { kok.unmount() }); kap.remove() }
    return { sunucuHtml, sunucuSorgulari, sorgular, hatalar, kap, kapat }
  }

  it('tarayıcı ses tanımayı bildirse de sunucu çıktısında "Sesle ara" yok; bağlanınca görünür, hidrasyon uyuşmazlığı yok', async () => {
    Object.assign(window, { SpeechRecognition: function SpeechRecognition() {} })
    const s = await sunucudanBaglan()
    expect(s.sunucuHtml).not.toContain('Sesle ara')
    expect(s.hatalar).toEqual([])
    expect(s.kap.innerHTML).toContain('Sesle ara')
    s.kapat()
  })

  it('ses tanıma yoksa "Sesle ara" hiç görünmez', async () => {
    const s = await sunucudanBaglan()
    expect(s.kap.innerHTML).not.toContain('Sesle ara')
    s.kapat()
  })

  it('arama sayfasında adres sorgusu: sunucu ilk çıktısında boş, hidrasyon hatasız, bağlanınca sorgu kutuya gelir', async () => {
    window.history.replaceState(null, '', '/tr/arama/?q=menfez')
    const s = await sunucudanBaglan()
    expect(s.sunucuSorgulari).toEqual([''])
    expect(s.hatalar).toEqual([])
    expect(s.sorgular[0]).toBe('')
    expect(s.sorgular[s.sorgular.length - 1]).toBe('menfez')
    s.kapat()
  })
})
