import { beforeEach, describe, expect, it } from 'vitest'
import {
  CEREZ_DEGISTI_OLAYI,
  CEREZ_DEPO_ANAHTARI,
  CEREZ_SERIT_ANAHTARI,
  CEREZ_SURUMU,
  ISLEVSEL_ANAHTARLARI,
  islevselDepolamasi,
  islevselKaldir,
  islevselOku,
  islevselSil,
  islevselYaz,
  kayitCoz,
  secimYaz,
  seritKapali,
  seritKapat,
} from './cerez-kayit'

/**
 * ALT-488: İşlevsel çerez grubunun TEK geçidi. `vh-son-gez`, `vh-son-arama`, `vh-ipucu-kaydir` yalnız İşlevsel açıkken yazılır ve okunur;
 * şeridin kapanması (sessizlik) izin SAYILMAZ. Gerçek jsdom deposu kullanılır (taklit yok).
 */
const ham = (anahtar: string) => window.localStorage.getItem(anahtar)

beforeEach(() => window.localStorage.clear())

describe('kayitCoz', () => {
  it('yalnız güncel sürüm ve boolean islevsel kabul edilir; v1 "kabul" kaydı İşlevsel\'e sayılmaz', () => {
    expect(kayitCoz(JSON.stringify({ surum: CEREZ_SURUMU, zorunlu: true, islevsel: true }))).toEqual({ islevsel: true })
    expect(kayitCoz(JSON.stringify({ surum: CEREZ_SURUMU, islevsel: false }))).toEqual({ islevsel: false })
    expect(kayitCoz(JSON.stringify({ surum: 1, analitik: true, pazarlama: true }))).toBeNull()
    expect(kayitCoz(JSON.stringify({ surum: CEREZ_SURUMU, islevsel: 'evet' }))).toBeNull()
    expect(kayitCoz(JSON.stringify({ surum: CEREZ_SURUMU }))).toBeNull()
    expect(kayitCoz('{bozuk')).toBeNull()
    expect(kayitCoz(null)).toBeNull()
    expect(CEREZ_SURUMU).toBe(2)
  })
})

describe('şerit bayrağı', () => {
  it('seritKapat {t, kaynak} yazar, ilk nedeni korur ve İŞLEVSEL İZNİ VERMEZ', () => {
    expect(seritKapali()).toBe(false)
    seritKapat('sure')
    seritKapat('kapat')
    const bayrak = JSON.parse(ham(CEREZ_SERIT_ANAHTARI) ?? 'null') as { t: string; kaynak: string }
    expect(bayrak.kaynak).toBe('sure')
    expect(Number.isNaN(Date.parse(bayrak.t))).toBe(false)
    expect(seritKapali()).toBe(true)
    expect(ham(CEREZ_DEPO_ANAHTARI)).toBeNull()
    expect(islevselYaz('vh-son-gez', '[]')).toBe(false)
  })
})

describe('işlevsel geçit', () => {
  it.each(ISLEVSEL_ANAHTARLARI)('izin yokken %s yazılmaz ve okunamaz (varsayılan döner)', (anahtar) => {
    expect(islevselYaz(anahtar, '"x"')).toBe(false)
    expect(ham(anahtar)).toBeNull()
    window.localStorage.setItem(anahtar, '"eski"') // izinsiz kalmış kayıt okunmaz
    expect(islevselOku(anahtar, 'varsayilan')).toBe('varsayilan')
  })

  it('İşlevsel kapalı kayıt (islevsel:false) de izin vermez', () => {
    secimYaz({ islevsel: false })
    expect(islevselYaz('vh-son-arama', '[]')).toBe(false)
    expect(ham('vh-son-arama')).toBeNull()
  })

  it.each(ISLEVSEL_ANAHTARLARI)('izin varken %s yazılır ve okunur', (anahtar) => {
    secimYaz({ islevsel: true })
    expect(islevselYaz(anahtar, '"x"')).toBe(true)
    expect(ham(anahtar)).toBe('"x"')
    expect(islevselOku(anahtar, null)).toBe('"x"')
  })

  it('üç anahtar dışında hiçbir anahtar geçitten geçmez', () => {
    secimYaz({ islevsel: true })
    // Tip düzeyinde de yalnız üç anahtar vardır; çalışma anında da reddedilir (dışarıdan gelen metin tipe uymayabilir).
    const yabanci: string = 'vh-baska'
    expect(islevselYaz(yabanci as (typeof ISLEVSEL_ANAHTARLARI)[number], 'x')).toBe(false)
    expect(ham('vh-baska')).toBeNull()
    const depo = islevselDepolamasi()
    depo?.setItem('vh-liste', 'x')
    expect(ham('vh-liste')).toBeNull()
    expect(depo?.getItem('vh-cerez')).toBeNull()
  })

  it('islevselSil üç anahtarı siler, ötekilere dokunmaz; izin aramaz', () => {
    secimYaz({ islevsel: true })
    for (const anahtar of ISLEVSEL_ANAHTARLARI) islevselYaz(anahtar, '1')
    window.localStorage.setItem('vh-liste', 'korunur')
    islevselSil()
    for (const anahtar of ISLEVSEL_ANAHTARLARI) expect(ham(anahtar), anahtar).toBeNull()
    expect(ham('vh-liste')).toBe('korunur')
  })

  it('secimYaz({islevsel:false}) üç kaydı siler ve {zorunlu:true, islevsel:false} yazar; true silmez', () => {
    secimYaz({ islevsel: true })
    for (const anahtar of ISLEVSEL_ANAHTARLARI) islevselYaz(anahtar, '1')
    secimYaz({ islevsel: true })
    for (const anahtar of ISLEVSEL_ANAHTARLARI) expect(ham(anahtar), anahtar).toBe('1')
    secimYaz({ islevsel: false })
    expect(JSON.parse(ham(CEREZ_DEPO_ANAHTARI) ?? 'null')).toEqual({ surum: CEREZ_SURUMU, zorunlu: true, islevsel: false })
    for (const anahtar of ISLEVSEL_ANAHTARLARI) expect(ham(anahtar), anahtar).toBeNull()
  })

  it('rıza geri çekme: setItem patlasa da üç anahtar ve eski islevsel:true kaydı silinir, olay yayılır; izin kapanır', () => {
    secimYaz({ islevsel: true })
    for (const anahtar of ISLEVSEL_ANAHTARLARI) islevselYaz(anahtar, '1')
    let olay = 0
    const dinle = () => void (olay += 1)
    window.addEventListener(CEREZ_DEGISTI_OLAYI, dinle)
    const asil = Storage.prototype.setItem
    Storage.prototype.setItem = () => {
      throw new Error('kota')
    }
    try {
      secimYaz({ islevsel: false })
    } finally {
      Storage.prototype.setItem = asil
      window.removeEventListener(CEREZ_DEGISTI_OLAYI, dinle)
    }
    for (const anahtar of ISLEVSEL_ANAHTARLARI) expect(ham(anahtar), anahtar).toBeNull()
    expect(ham(CEREZ_DEPO_ANAHTARI)).toBeNull()
    expect(olay).toBe(1)
    expect(islevselYaz('vh-son-gez', '[]')).toBe(false)
  })

  it('islevselKaldir tek anahtarı siler (izin aranmaz)', () => {
    window.localStorage.setItem('vh-son-gez', '[]')
    window.localStorage.setItem('vh-son-arama', '[]')
    islevselKaldir('vh-son-gez')
    expect(ham('vh-son-gez')).toBeNull()
    expect(ham('vh-son-arama')).toBe('[]')
  })

  it('depo yazılamıyorsa yazma false döner, çökmez', () => {
    secimYaz({ islevsel: true })
    const asil = Storage.prototype.setItem
    Storage.prototype.setItem = () => {
      throw new Error('kota')
    }
    try {
      expect(islevselYaz('vh-son-gez', '[]')).toBe(false)
    } finally {
      Storage.prototype.setItem = asil
    }
  })
})
