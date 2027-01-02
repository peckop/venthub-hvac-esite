import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { ToastBaglam, type TostIstek } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import { listeDeposu, type UzerineSonuc } from '@/lib/teklif/liste-deposu'
import { haMetinSuz, metinKur } from './hesapla-ortak'
import { useOtoparkListeEylemi, type OtoparkOge } from './hesapla-otopark-eylem'

/**
 * STS-168 (HS3-185…188): otopark eylemi. Gerçek depo (`listeDeposu`) ile uçtan uca: ürün başına eklendi/güncellendi, 999 aşımında hata ve
 * değişmeyen liste, tost yalnız "güncellendi" olunca ve yalnız bu eylemde, TR ve EN ileti, kabuk/depo yokken hata.
 */
const jet: OtoparkOge['urun'] = { sku: 'JET-1', ad: 'Jet Fan', href: '/tr/urunler/jet-1' }
const egzoz: OtoparkOge['urun'] = { sku: 'EGZ-1', ad: 'Ana Egzoz' }
const adlar = { tr: null, en: null }

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

function kabukListesi(uzerineYaz?: KabukListesi['uzerineYaz']): KabukListesi {
  return { urunler: [], ekle: vi.fn(), ...(uzerineYaz ? { uzerineYaz } : {}), onAdet: vi.fn(), onSil: vi.fn(), onGeriKoy: vi.fn(), onTemizle: vi.fn(), onAc: vi.fn(), iller: [] }
}

/** Eylemi kabuk ve tost bağlamlarıyla kurar; `tost: null` bağlamı hiç kurmaz. Dönüş: ürünleri yazan işlev. */
function kur(dil: 'tr' | 'en', kabuk: KabukListesi | null, goster: ((t: TostIstek) => void) | null) {
  const A = metinKur(haMetinSuz(sozluk(dil), dil))
  const sar = ({ children }: { children: ReactNode }) => (
    <KabukListeBaglam.Provider value={kabuk}>{goster ? <ToastBaglam.Provider value={{ goster }}>{children}</ToastBaglam.Provider> : children}</KabukListeBaglam.Provider>
  )
  const { result } = renderHook(() => useOtoparkListeEylemi(A), { wrapper: sar })
  return (ogeler: readonly OtoparkOge[]): UzerineSonuc => {
    let s: UzerineSonuc | undefined
    act(() => {
      s = result.current(ogeler)
    })
    if (s === undefined) throw new Error('eylem çağrılamadı')
    return s
  }
}

describe('otopark liste eylemi (STS-168)', () => {
  it('iki ürün TEK depo yazımıyla girer; ikisi de "eklendi"; tost yok (ilk ekleme sessiz)', () => {
    const depo = listeDeposu()
    const goster = vi.fn()
    const yaz = kur('tr', kabukListesi(depo.uzerineYaz), goster)
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const s = yaz([{ urun: jet, adet: 4 }, { urun: egzoz, adet: 2 }])
    expect(setItem).toHaveBeenCalledTimes(1)
    setItem.mockRestore()
    expect(s).toEqual({ tamam: true, satirlar: [{ sku: 'JET-1', sonuc: 'eklendi', adet: 4 }, { sku: 'EGZ-1', sonuc: 'eklendi', adet: 2 }] })
    expect(depo.al().map((k) => [k.sku, k.adet, k.ad_tr, k.adres_tr])).toEqual([['JET-1', 4, 'Jet Fan', '/tr/urunler/jet-1'], ['EGZ-1', 2, 'Ana Egzoz', undefined]])
    expect(goster).not.toHaveBeenCalled()
  })

  it('ürün listedeyse "güncellendi": adet toplanmaz, üzerine yazılır; tost TR "Listedeki adet 3 olarak güncellendi."', () => {
    const depo = listeDeposu()
    depo.uzerineYaz([{ sku: 'JET-1', adlar: { tr: 'Jet Fan', en: 'Jet Fan' }, adet: 9 }])
    const goster = vi.fn()
    const s = kur('tr', kabukListesi(depo.uzerineYaz), goster)([{ urun: jet, adet: 3 }, { urun: egzoz, adet: 2 }])
    expect(s).toEqual({ tamam: true, satirlar: [{ sku: 'JET-1', sonuc: 'guncellendi', adet: 3 }, { sku: 'EGZ-1', sonuc: 'eklendi', adet: 2 }] })
    expect(depo.adet('JET-1')).toBe(3)
    expect(goster).toHaveBeenCalledTimes(1)
    expect(goster.mock.calls[0]?.[0]).toMatchObject({ metin: 'Listedeki adet 3 olarak güncellendi.' })
  })

  it('tost metni EN: "Quantity in the list updated to 3."', () => {
    const depo = listeDeposu()
    depo.uzerineYaz([{ sku: 'JET-1', adlar, adet: 9 }])
    const goster = vi.fn()
    kur('en', kabukListesi(depo.uzerineYaz), goster)([{ urun: jet, adet: 3 }])
    expect(goster.mock.calls[0]?.[0]).toMatchObject({ metin: 'Quantity in the list updated to 3.' })
  })

  it('999 aşılırsa KIRPILMAZ: hata döner, liste aynı kalır (geçerli satır da yazılmaz), tost yok', () => {
    const depo = listeDeposu()
    depo.uzerineYaz([{ sku: 'JET-1', adlar: { tr: 'Jet Fan', en: 'Jet Fan' }, adet: 5 }])
    const once = window.localStorage.getItem('vh-liste')
    const goster = vi.fn()
    const s = kur('tr', kabukListesi(depo.uzerineYaz), goster)([{ urun: jet, adet: 7 }, { urun: egzoz, adet: 1000 }])
    expect(s).toEqual({ tamam: false, hata: 'adet-siniri', sku: 'EGZ-1' })
    expect(window.localStorage.getItem('vh-liste')).toBe(once)
    expect(depo.adet('JET-1')).toBe(5)
    expect(goster).not.toHaveBeenCalled()
  })

  it('depo kapalıyken hata döner; kabuk ya da uzerineYaz yoksa da hata, tost yok, çökmez', () => {
    const goster = vi.fn()
    const kapali = listeDeposu(() => ({ getItem: () => null, setItem: () => { throw new Error('kota') }, removeItem: () => undefined }))
    expect(kur('tr', kabukListesi(kapali.uzerineYaz), goster)([{ urun: jet, adet: 2 }])).toEqual({ tamam: false, hata: 'depo-kapali' })
    cleanup()
    expect(kur('tr', kabukListesi(), goster)([{ urun: jet, adet: 2 }])).toEqual({ tamam: false, hata: 'depo-kapali' })
    cleanup()
    expect(kur('tr', null, goster)([{ urun: jet, adet: 2 }])).toEqual({ tamam: false, hata: 'depo-kapali' })
    expect(goster).not.toHaveBeenCalled()
  })

  it('tost bağlamı yoksa (kabuk dışı) güncelleme yine yazılır, çökmez', () => {
    const depo = listeDeposu()
    depo.uzerineYaz([{ sku: 'JET-1', adlar, adet: 9 }])
    const s = kur('tr', kabukListesi(depo.uzerineYaz), null)([{ urun: jet, adet: 2 }])
    expect(s).toMatchObject({ tamam: true })
    expect(depo.adet('JET-1')).toBe(2)
  })
})
