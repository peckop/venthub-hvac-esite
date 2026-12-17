import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAHAL_ANAHTARI, gecerliMahal, mahalAbone, mahalAdresi, mahalOku, mahalSec } from './mahal-secimi'

/**
 * URN-212 D3: mahal seçiminin adres ve depo sözleşmesi (prototip `AnaSayfa.dc.html` satır 33, 38, 53). Yükleme önceliği: adresteki `?mekan=` >
 * `localStorage['vh-mahal']` > Genel. `?mekan=` ile AÇILIŞ depoyu YAZMAZ, tıklama yazar. Sekme ve çip tıklaması `pushState` (sayfa yeniden yüklenmez),
 * geri tuşu (`popstate`) önceki mahale döner. Gerçek tarayıcı (jsdom) geçmişi ve deposu kullanılır.
 */
beforeEach(() => {
  window.history.replaceState(null, '', '/tr')
  window.localStorage.clear()
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('mahalOku', () => {
  it('adres de depo da boşsa Genel (boş dize)', () => {
    expect(mahalOku()).toBe('')
  })

  it('adresteki ?mekan= okunur ve depoyu YAZMAZ (paylaşılan bağlantı ziyaretçinin son seçimini ezmez)', () => {
    window.history.replaceState(null, '', '/tr?mekan=konut')
    expect(mahalOku()).toBe('konut')
    expect(window.localStorage.getItem(MAHAL_ANAHTARI)).toBeNull()
  })

  it('adres yoksa deponun son seçimi; adres depodan önce gelir; boş ?mekan= açıkça Genel\'dir (depoyu yok sayar)', () => {
    window.localStorage.setItem(MAHAL_ANAHTARI, 'ofis-ticari')
    expect(mahalOku()).toBe('ofis-ticari')
    window.history.replaceState(null, '', '/tr?mekan=konut')
    expect(mahalOku()).toBe('konut')
    window.history.replaceState(null, '', '/tr?mekan=')
    expect(mahalOku()).toBe('')
  })

  it('depo okunamazsa (gizli mod) Genel; hata fırlatmaz', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('erişim yok')
    })
    expect(mahalOku()).toBe('')
  })
})

describe('mahalSec', () => {
  it('adrese ?mekan=<kod> iter (pushState), depoya yazar, abonelere haber verir; başka sorgu parametreleri korunur', () => {
    window.history.replaceState(null, '', '/tr?acilis=kapali')
    const bildir = vi.fn()
    const birak = mahalAbone(bildir)
    const uzunluk = window.history.length
    mahalSec('konut')
    expect(window.location.pathname + window.location.search).toBe('/tr?acilis=kapali&mekan=konut')
    expect(window.history.length).toBe(uzunluk + 1)
    expect(window.localStorage.getItem(MAHAL_ANAHTARI)).toBe('konut')
    expect(bildir).toHaveBeenCalledTimes(1)
    expect(mahalOku()).toBe('konut')
    birak()
  })

  it('aynı mahale ikinci tıklama geçmişe yeni kayıt eklemez', () => {
    mahalSec('konut')
    const uzunluk = window.history.length
    mahalSec('konut')
    expect(window.history.length).toBe(uzunluk)
  })

  it('Genel\'e dönüş ?mekan= parametresini kaldırır ve depoyu boşaltır; sorgu kalmazsa adres yalnız yol olur', () => {
    mahalSec('konut')
    mahalSec('')
    expect(window.location.pathname + window.location.search).toBe('/tr')
    expect(window.localStorage.getItem(MAHAL_ANAHTARI)).toBe('')
    expect(mahalOku()).toBe('')
  })

  it('depo yazılamazsa (dolu ya da gizli mod) adres yine güncellenir; hata fırlatmaz', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('kota')
    })
    expect(() => mahalSec('ofis-ticari')).not.toThrow()
    expect(window.location.search).toBe('?mekan=ofis-ticari')
  })
})

describe('mahalAbone', () => {
  it('geri tuşu (popstate) abonelere haber verir ve depoyu adresteki mahalle eşitler (prototip: popstate depoya yazar)', () => {
    const bildir = vi.fn()
    const birak = mahalAbone(bildir)
    window.history.replaceState(null, '', '/tr?mekan=spor-spa')
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(bildir).toHaveBeenCalledTimes(1)
    expect(window.localStorage.getItem(MAHAL_ANAHTARI)).toBe('spor-spa')
    birak()
  })

  it('bırakılan abonelik artık haber almaz (sızıntı yok)', () => {
    const bildir = vi.fn()
    mahalAbone(bildir)()
    window.dispatchEvent(new PopStateEvent('popstate'))
    mahalSec('konut')
    expect(bildir).not.toHaveBeenCalled()
  })
})

describe('mahalAdresi', () => {
  it('bina ya da mekân için ?mekan=<kod> (göreli, dil öneki yok); Genel için boş sorgu', () => {
    expect(mahalAdresi('konut')).toBe('?mekan=konut')
    expect(mahalAdresi('ofis-ticari')).toBe('?mekan=ofis-ticari')
    expect(mahalAdresi('')).toBe('?')
  })

  it('kod URL için kaçışlanır (güvenli adres: şema ya da yol yazılamaz)', () => {
    expect(mahalAdresi('a&b=c')).toBe('?mekan=a%26b%3Dc')
    expect(mahalAdresi('//kotu')).toBe('?mekan=%2F%2Fkotu')
  })
})

describe('gecerliMahal', () => {
  const bilinen = new Set(['konut', 'ofis-ticari'])
  it('bilinen kod aynen; bilinmeyen ya da boş kod Genel (boş dize)', () => {
    expect(gecerliMahal('konut', bilinen)).toBe('konut')
    expect(gecerliMahal('yok-boyle-mahal', bilinen)).toBe('')
    expect(gecerliMahal('', bilinen)).toBe('')
  })

  it('Object.prototype anahtarları mahal sayılmaz', () => {
    expect(gecerliMahal('constructor', bilinen)).toBe('')
    expect(gecerliMahal('__proto__', bilinen)).toBe('')
  })
})
