import { beforeEach, describe, expect, it } from 'vitest'
import type { Depolama } from '@/lib/teklif/tarayici-deposu'
import type { UrunKartiVerisi } from './anasayfa'
import { SON_GEZ_ANAHTARI, SON_GEZ_EN_COK, sonGezilenDeposu, sonGezilenKarti, sonGezilenleriCoz, urunKartindanSonGezilen, type SonGezilenUrun } from './son-gezilen'

/**
 * URN-262 AN-38/39/81: "son baktıklarınız" tarayıcı kaydı. Gerçek depo sözleşmesi (sahte yalnız bellek deposu); kayıt güvenilmez girdidir.
 */

function bellekDeposu(): Depolama & { veri: Map<string, string> } {
  const veri = new Map<string, string>()
  return { veri, getItem: (k) => veri.get(k) ?? null, setItem: (k, v) => void veri.set(k, v), removeItem: (k) => void veri.delete(k) }
}

const urun = (sku: string, ek: Partial<SonGezilenUrun> = {}): SonGezilenUrun => ({
  sku,
  adlar: { tr: `Ürün ${sku}`, en: `Product ${sku}` },
  adresler: { tr: `/tr/urunler/u-p-${sku.toLowerCase()}`, en: `/en/products/u-p-${sku.toLowerCase()}` },
  ...ek,
})

describe('sonGezilenleriCoz (güvenilmez girdi)', () => {
  it('boş, bozuk ve dizi olmayan kayıt boş liste verir', () => {
    expect(sonGezilenleriCoz(null)).toEqual([])
    expect(sonGezilenleriCoz('')).toEqual([])
    expect(sonGezilenleriCoz('{bozuk')).toEqual([])
    expect(sonGezilenleriCoz('{"sku":"A"}')).toEqual([])
    expect(sonGezilenleriCoz('[]')).toEqual([])
  })

  it('SKU dizisi (yalnız dize) çizilemez: kart verisi yoktur, atılır; tekrarlanan SKU bir kez; sıra korunur', () => {
    const ham = JSON.stringify(['A-1', urun('B-1'), urun('B-1'), 3, null, urun('C-1')])
    expect(sonGezilenleriCoz(ham).map((u) => u.sku)).toEqual(['B-1', 'C-1'])
  })

  it('en çok SON_GEZ_EN_COK kayıt; adres yalnız site içi yol; görsel yalnız https ya da site içi; tehlikeli şema atılır', () => {
    const cok = Array.from({ length: SON_GEZ_EN_COK + 4 }, (_, i) => urun(`U-${i}`))
    expect(sonGezilenleriCoz(JSON.stringify(cok))).toHaveLength(SON_GEZ_EN_COK)
    const [kayit] = sonGezilenleriCoz(
      JSON.stringify([{ sku: 'A', adlar: { tr: 'Ad', en: '  ' }, adresler: { tr: 'javascript:alert(1)', en: '//kotu.example/x' }, gorsel: 'data:text/html,x', marka: 'Vortice' }]),
    )
    expect(kayit).toEqual({ sku: 'A', adlar: { tr: 'Ad', en: null }, adresler: { tr: null, en: null }, marka: 'Vortice' })
    expect(sonGezilenleriCoz(JSON.stringify([urun('A', { gorsel: 'https://medya.example/a.webp' })]))[0]?.gorsel).toBe('https://medya.example/a.webp')
    expect(sonGezilenleriCoz(JSON.stringify([urun('A', { gorsel: '/gorsel/a.webp' })]))[0]?.gorsel).toBe('/gorsel/a.webp')
  })
})

describe('sonGezilenDeposu', () => {
  let depo: ReturnType<typeof bellekDeposu>
  beforeEach(() => {
    depo = bellekDeposu()
  })

  it('ekle: en yeni BAŞTA; aynı ürüne yeniden bakınca eski yeri silinir; en çok SON_GEZ_EN_COK', () => {
    const d = sonGezilenDeposu(() => depo)
    d.ekle(urun('A'))
    d.ekle(urun('B'))
    d.ekle(urun('A'))
    expect(d.al().map((u) => u.sku)).toEqual(['A', 'B'])
    for (let i = 0; i < SON_GEZ_EN_COK + 3; i++) d.ekle(urun(`U-${i}`))
    expect(d.al()).toHaveLength(SON_GEZ_EN_COK)
    expect(d.al()[0]?.sku).toBe(`U-${SON_GEZ_EN_COK + 2}`)
  })

  it('temizle: kayıt "[]" olur (prototip anahtarı silmez, boşaltır) ve aboneler haberdar edilir', () => {
    const d = sonGezilenDeposu(() => depo)
    d.ekle(urun('A'))
    let bildirim = 0
    const birak = d.abone(() => {
      bildirim += 1
    })
    d.temizle()
    expect(depo.veri.get(SON_GEZ_ANAHTARI)).toBe('[]')
    expect(d.al()).toEqual([])
    expect(bildirim).toBe(1)
    birak()
    d.ekle(urun('B'))
    expect(bildirim).toBe(1)
  })

  it('depo kapalıysa (erişim engeli) sayfa bozulmaz: kayıt o sayfa boyunca bellekte yaşar', () => {
    const d = sonGezilenDeposu(() => null)
    expect(d.al()).toEqual([])
    d.ekle(urun('A'))
    expect(d.al().map((u) => u.sku)).toEqual(['A'])
  })
})

describe('kart dönüşümü', () => {
  it('urunKartindanSonGezilen: iki dilli ad ve adres, marka, seri kodu, ilk görsel; sonGezilenKarti geri verir', () => {
    const kart: UrunKartiVerisi = {
      urun: {
        sku: 'LIN-1', ad: 'Lineo', adlar: { tr: 'Lineo TR', en: 'Lineo EN' }, adresler: { tr: '/tr/urunler/lineo-p-lin-1', en: '/en/products/lineo-p-lin-1' },
        marka: 'Vortice', seriSlug: 'lineo', gorseller: ['https://medya.example/lin.webp', 'https://medya.example/lin2.webp'], seriGorseli: true,
      },
    }
    const kayit = urunKartindanSonGezilen(kart)
    expect(kayit).toEqual({
      sku: 'LIN-1', adlar: { tr: 'Lineo TR', en: 'Lineo EN' }, adresler: { tr: '/tr/urunler/lineo-p-lin-1', en: '/en/products/lineo-p-lin-1' },
      marka: 'Vortice', seriSlug: 'lineo', gorsel: 'https://medya.example/lin.webp', seriGorseli: true,
    })
    const tr = sonGezilenKarti(kayit, 'tr')
    expect(tr.urun.ad).toBe('Lineo TR')
    expect(tr.href).toBe('/tr/urunler/lineo-p-lin-1')
    expect(tr.urun.gorseller).toEqual(['https://medya.example/lin.webp'])
    expect(tr.urun.seriGorseli).toBe(true)
    expect(sonGezilenKarti(kayit, 'en').href).toBe('/en/products/lineo-p-lin-1')
  })

  it('o dilde ad yoksa ürün kodu yazılır (başka dilden ödünç alınmaz, kural 7); o dilde adres yoksa öbür dilin adresi', () => {
    const kayit = urun('X-9', { adlar: { tr: 'Yalnız Türkçe', en: null }, adresler: { tr: '/tr/urunler/x-p-x-9', en: null } })
    const en = sonGezilenKarti(kayit, 'en')
    expect(en.urun.ad).toBe('X-9')
    expect(en.href).toBe('/tr/urunler/x-p-x-9')
    expect(sonGezilenKarti(urun('Y', { adresler: { tr: null, en: null } }), 'tr').href).toBeUndefined()
  })
  it('seri adı ve özellik satırları kayda dil anahtarıyla yazılır; yazılan dilin kartında çıkar, öbür dilde ödünç alınmaz; öbür dilin eski kaydı korunur (URN-331)', () => {
    const depo = bellekDeposu()
    const d = sonGezilenDeposu(() => depo)
    d.ekle(urun('S-1', { seri: { tr: 'VORT In-Line Yuvarlak' }, degerler: { tr: [{ k: 'debi', v: '770', birim: 'm³/h' }, { k: 'basinc', v: '530', birim: 'Pa' }] } }))
    d.ekle(urun('S-1', { seri: { en: 'VORT In-Line Round' }, degerler: { en: [{ k: 'debi', v: '770', birim: 'm³/h' }] } }))
    const kayit = d.al()[0]
    expect(kayit?.seri).toEqual({ tr: 'VORT In-Line Yuvarlak', en: 'VORT In-Line Round' })
    expect(kayit?.degerler?.tr).toHaveLength(2)
    if (kayit === undefined) throw new Error('kayıt yok')
    const tr = sonGezilenKarti(kayit, 'tr').urun
    expect(tr.seri).toBe('VORT In-Line Yuvarlak')
    expect(tr.degerler?.map((x) => x.k)).toEqual(['debi', 'basinc'])
    expect(sonGezilenKarti(urun('S-2', { seri: { tr: 'Yalnız TR' } }), 'en').urun.seri).toBeUndefined()
    // Güvenilmez girdi: tanınmayan sütun kodu, boş değer ve dördüncü satır atılır.
    const ham = JSON.stringify([{ ...urun('S-3'), degerler: { tr: [{ k: 'debi', v: '1' }, { k: 'yok', v: '2' }, { k: 'basinc', v: ' ' }, { k: 'ses', v: '3' }, { k: 'guc', v: '4' }, { k: 'debi', v: '5' }] } }])
    expect(sonGezilenleriCoz(ham)[0]?.degerler?.tr?.map((x) => x.v)).toEqual(['1', '3', '4'])
  })
})
