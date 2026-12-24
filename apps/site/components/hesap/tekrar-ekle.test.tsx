import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import type { HesapSiparisi } from '@/lib/hesap/siparis'
import { listeDeposu } from '@/lib/teklif/liste-deposu'

import { hesapMetniDilden } from './dilden-metin'
import { tekrarEkleOgeleri } from './siparis-ortak'
import { Siparisler } from './siparisler'
import { TekrarEkle } from './tekrar-ekle'

/**
 * Siparişlerim "Tekrar sepete ekle" (ALT-400). Beklenen davranış prototipten (Hesap.dc `siparisler[].tekrar`, `sepetOldu`, `hf.tekrar-oldu`;
 * katalog.js `topluEkle`: var olan adede EKLER) elle yazılmıştır: "sepet" yeni sitede teklif listesidir (`vh-liste`).
 */

const depoBozuk = vi.hoisted(() => ({ deger: false }))
vi.mock('@/lib/teklif/liste-deposu', async (asil) => {
  const gercek = await asil<typeof import('@/lib/teklif/liste-deposu')>()
  return {
    ...gercek,
    listeDeposu: (...bagimsiz: Parameters<typeof gercek.listeDeposu>) => {
      if (depoBozuk.deger) throw new Error('boom')
      return gercek.listeDeposu(...bagimsiz)
    },
  }
})

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

const kalem = (id: string, sku: string | null, adet: number, ad = `Ürün ${id}`) => ({ id, order_id: 'o-1', product_name: ad, product_sku: sku, quantity: adet, unit_price: 100 })
const siparis = (kalemler: HesapSiparisi['kalemler']): HesapSiparisi => ({
  id: 'o-1',
  order_number: 'W-1001',
  status: 'confirmed',
  payment_status: 'paid',
  total_amount: 300,
  currency: 'TRY',
  tracking_number: null,
  tracking_url: null,
  kargo_firmasi: null,
  adres: null,
  created_at: '2026-12-20T10:00:00Z',
  kalemler,
})
const ciz = (kalemler: HesapSiparisi['kalemler'], dil: 'tr' | 'en' = 'tr') =>
  render(<Siparisler metin={hesapMetniDilden(dil)} dil={dil} siparisler={{ tur: 'tamam', siparisler: [siparis(kalemler)], toplam: 1 }} urunlerHref="/tr/urunler" />)
const ac = () => fireEvent.click(screen.getByRole('button', { name: /W-1001/ }))

beforeEach(() => {
  depoBozuk.deger = false
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('tekrarEkleOgeleri · kodsuz kalem düşer, adetler korunur', () => {
  it('kodu olmayan (null, boş, boşluk) kalem alınmaz; kodlular adetle alınır; ad yalnız sayfanın dilindeki alana yazılır', () => {
    const oge = tekrarEkleOgeleri([kalem('1', 'VRT-1', 3, 'Fan'), kalem('2', null, 1), kalem('3', '', 1), kalem('4', '  ', 1), kalem('5', 'VRT-5', 2, '  ')], 'tr')
    expect(oge).toEqual([
      { sku: 'VRT-1', adlar: { tr: 'Fan', en: null }, adet: 3 },
      { sku: 'VRT-5', adlar: { tr: null, en: null }, adet: 2 },
    ])
    expect(tekrarEkleOgeleri([kalem('1', 'VRT-1', 3, 'Fan')], 'en')[0]?.adlar).toEqual({ tr: null, en: 'Fan' })
    expect(tekrarEkleOgeleri([], 'tr')).toEqual([])
  })
})

describe('Siparişlerim · Tekrar sepete ekle', () => {
  it('kodlu kalemler listeye adetle eklenir, var olanın adedine EKLENİR, kodsuz kalem düşer; ardından "Ürünler sepete eklendi." görünür', () => {
    listeDeposu().ekle({ sku: 'VRT-1', adlar: { tr: 'Eski ad', en: 'Old name' }, foto: '/f.webp' }) // listede 1 adet var
    ciz([kalem('1', 'VRT-1', 3, 'Fan'), kalem('2', null, 5, 'Kodsuz'), kalem('3', 'VRT-3', 2, 'Menfez')])
    ac()
    const kart = screen.getByRole('region', { name: 'Siparişlerim' })
    expect(within(kart).queryByText(T('hf.tekrar-oldu'))).toBeNull()
    fireEvent.click(within(kart).getByRole('button', { name: T('hf.tekrar') }))
    const al = listeDeposu().al()
    expect(al.map((k) => [k.sku, k.adet])).toEqual([
      ['VRT-1', 4],
      ['VRT-3', 2],
    ])
    expect(al[0]?.foto).toBe('/f.webp') // var olan satırın kaydı silinmez
    expect(al[1]).toMatchObject({ ad_tr: 'Menfez', ad_en: null })
    expect(al[1]?.adres_tr).toBeUndefined() // adres uydurulmaz
    expect(within(kart).getByRole('status').textContent).toBe(T('hf.tekrar-oldu'))
  })

  it('ikinci tıklama adetleri bir kez daha ekler (prototip: topluEkle her seferinde toplar)', () => {
    ciz([kalem('1', 'VRT-1', 2)])
    ac()
    const dugme = screen.getByRole('button', { name: T('hf.tekrar') })
    fireEvent.click(dugme)
    fireEvent.click(dugme)
    expect(listeDeposu().adet('VRT-1')).toBe(4)
  })

  it('aynı kod iki kalemde geçerse adetler toplanıp tek satır olur', () => {
    ciz([kalem('1', 'VRT-1', 2), kalem('2', 'VRT-1', 3)])
    ac()
    fireEvent.click(screen.getByRole('button', { name: T('hf.tekrar') }))
    expect(listeDeposu().al().map((k) => [k.sku, k.adet])).toEqual([['VRT-1', 5]])
  })

  it('HİÇ eklenebilir kalem yoksa (hepsi kodsuz ya da kalem yok) düğme ve "eklendi" metni ÇİZİLMEZ, liste değişmez', () => {
    ciz([kalem('1', null, 2), kalem('2', '', 1)])
    ac()
    expect(screen.queryByRole('button', { name: T('hf.tekrar') })).toBeNull()
    expect(document.body.textContent).not.toContain(T('hf.tekrar-oldu'))
    expect(localStorage.getItem('vh-liste')).toBeNull()
    cleanup()
    ciz([])
    ac()
    expect(screen.queryByRole('button', { name: T('hf.tekrar') })).toBeNull()
  })

  it('depo yazımı başarısız olsa da (kota) liste bellekte tutulur ve ekleme sayılır; boş öğe listesinde bileşen hiçbir şey çizmez', () => {
    const { container, unmount } = render(<TekrarEkle metin={metin} ogeler={[]} />)
    expect(container.textContent).toBe('')
    unmount()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    render(<TekrarEkle metin={metin} ogeler={[{ sku: 'VRT-1', adlar: { tr: 'Fan', en: null }, adet: 1 }]} />)
    fireEvent.click(screen.getByRole('button', { name: T('hf.tekrar') }))
    expect(screen.getByRole('status').textContent).toBe(T('hf.tekrar-oldu'))
  })

  it('depo hiçbir satır yazmazsa (kodsuz öğe doğrudan verilirse) "eklendi" DENMEZ ve liste değişmez', () => {
    render(<TekrarEkle metin={metin} ogeler={[{ sku: '', adlar: { tr: 'Kodsuz', en: null }, adet: 2 }]} />)
    fireEvent.click(screen.getByRole('button', { name: T('hf.tekrar') }))
    expect(screen.getByRole('status').textContent).toBe('')
    expect(document.body.textContent).not.toContain(T('hf.tekrar-oldu'))
    expect(localStorage.getItem('vh-liste')).toBeNull()
  })

  it('beklenmedik istisnada "eklendi" yerine genel hata metni görünür', () => {
    depoBozuk.deger = true
    render(<TekrarEkle metin={metin} ogeler={[{ sku: 'VRT-1', adlar: { tr: 'Fan', en: null }, adet: 1 }]} />)
    fireEvent.click(screen.getByRole('button', { name: T('hf.tekrar') }))
    expect(screen.getByRole('status').textContent).toBe(T('hesap.hata.genel'))
    expect(document.body.textContent).not.toContain(T('hf.tekrar-oldu'))
  })

  it('EN: düğme ve sonuç metni İngilizce prototip metni; ad EN alanına yazılır', () => {
    const en = hesapMetniDilden('en')
    ciz([kalem('1', 'VRT-1', 1, 'Fan')], 'en')
    ac()
    fireEvent.click(screen.getByRole('button', { name: en['hf.tekrar'] }))
    expect(listeDeposu().al()[0]).toMatchObject({ ad_tr: null, ad_en: 'Fan' })
    expect(screen.getByRole('status').textContent).toBe(en['hf.tekrar-oldu'])
  })

  it('axe: ihlal yok (öncesi ve sonrası)', async () => {
    const { container } = ciz([kalem('1', 'VRT-1', 1)])
    ac()
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: T('hf.tekrar') }))
    expect((await axe(container)).violations).toEqual([])
  })
})
