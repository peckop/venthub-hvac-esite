import { cleanup, configure, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { HesapAdresi } from '@/lib/hesap/adres'
import { hata } from '@/lib/hesap/ortak'
import { hesapMetniDilden } from './dilden-metin'
import { HesapSayfasi, type HesapSayfasiProps } from './hesap-sayfasi'
import type { IadeServisProps } from './iade-servis'

/**
 * Güvenlik incelemesi (düşük): IadeServis bir istemci bileşenidir; sunucudan ona verilen her alan tarayıcıya serileşir. Servis adresi
 * seçimi yalnız id, etiket, ilçe ve ili gösterir; ad, telefon, adres satırı ve posta kodu tarayıcıya GİTMEMELİ.
 */

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.setConfig({ testTimeout: 30_000 })
configure({ asyncUtilTimeout: 30_000 })

const yakalanan: IadeServisProps[] = []
vi.mock('./iade-servis', () => ({
  IadeServis: (props: IadeServisProps) => {
    yakalanan.push(props)
    return null
  },
}))

afterEach(() => {
  cleanup()
  yakalanan.length = 0
})

const ADRES: HesapAdresi = {
  id: 'a-1',
  label: 'Ev',
  full_name: 'Ayşe Kaya',
  phone: '05320000000',
  address_line: 'Gül Sk. 1',
  city: 'İstanbul',
  district: 'Kadıköy',
  postal_code: '34000',
  country: 'TR',
  is_default_shipping: true,
  is_default_billing: false,
}

const eylem = vi.fn(async () => ({ tur: 'tamam' as const }))

const props: HesapSayfasiProps = {
  metin: hesapMetniDilden('tr'),
  sekme: 'iade-servis',
  kullanici: { ad: null, eposta: 'ayse@example.com' },
  adresler: { tur: 'tamam', adresler: [ADRES] },
  profiller: { tur: 'tamam', profiller: [] },
  iadeler: { tur: 'tamam', iadeler: [] },
  siparisler: { tur: 'tamam', siparisler: [], toplam: 0 },
  talepler: { tur: 'tamam', talepler: [], toplam: 0 },
  girisHref: null,
  hesapHref: null,
  cikisHref: null,
  anasayfaHref: null,
  dil: 'tr',
  urunlerHref: null,
  teklifIsteHref: null,
  destekHref: null,
  adresEylemleri: { kaydet: eylem, sil: eylem },
  faturaEylemleri: { kaydet: eylem, sil: eylem, varsayilanYap: eylem },
}

describe('HesapSayfasi · IadeServis tarayıcıya yalnız gerekli adres alanlarını verir', () => {
  it('id, etiket, ilçe, il; ad, telefon, adres satırı ve posta kodu YOK', () => {
    render(<HesapSayfasi {...props} />)
    expect(yakalanan).toHaveLength(1)
    expect(yakalanan[0]?.adresler).toEqual([{ id: 'a-1', label: 'Ev', district: 'Kadıköy', city: 'İstanbul' }])
  })

  it('ALT-409: IadeServis iade kayıtlarını aynen alır; iade okunamadıysa null ("kayıt yok" değil)', () => {
    const iade = (status: string) => ({ id: status, order_id: 'o-1', reason: 'hasarli', description: null, status, created_at: '2026-12-01T00:00:00Z' })
    render(<HesapSayfasi {...props} iadeler={{ tur: 'tamam', iadeler: [iade('requested'), iade('refunded')] }} />)
    expect(yakalanan[0]?.iadeler).toEqual([iade('requested'), iade('refunded')])
    yakalanan.length = 0
    render(<HesapSayfasi {...props} iadeler={hata('ag_hatasi')} />)
    expect(yakalanan[0]?.iadeler).toBeNull()
  })

  it('ALT-409: sipariş seçici tarayıcıya yalnız id, no, tarih ve kalem (id, ad, adet) verir; adres, tutar, kargo, ödeme ve SKU gitmez; okunamadıysa null', () => {
    const kalem = { id: 'k-1', order_id: 'o-1', product_name: 'Fan', product_sku: 'SKU-1', quantity: 2, unit_price: 99 }
    const siparis = {
      id: 'o-1',
      order_number: 'VH-1',
      status: 'confirmed',
      payment_status: 'paid',
      total_amount: 198,
      currency: 'TRY',
      tracking_number: 'T1',
      tracking_url: null,
      kargo_firmasi: 'Yurtiçi',
      adres: { adres: 'Gül Sk. 1', ilce: 'Kadıköy', il: 'İstanbul' },
      created_at: '2026-12-01T00:00:00Z',
      kalemler: [kalem],
    }
    render(<HesapSayfasi {...props} siparisler={{ tur: 'tamam', siparisler: [siparis], toplam: 1 }} />)
    expect(yakalanan[0]?.siparisler).toEqual([{ id: 'o-1', no: 'VH-1', tarih: '2026-12-01T00:00:00Z', kalemler: [{ id: 'k-1', ad: 'Fan', adet: 2 }] }])
    yakalanan.length = 0
    render(<HesapSayfasi {...props} siparisler={hata('ag_hatasi')} />)
    expect(yakalanan[0]?.siparisler).toBeNull()
  })

  it('ALT-409: iade eylemi verilirse ekrana aynen geçer; verilmezse undefined', () => {
    const talepAc = vi.fn()
    render(<HesapSayfasi {...props} iadeEylemleri={{ talepAc }} />)
    expect(yakalanan[0]?.iadeEylemi).toBe(talepAc)
    yakalanan.length = 0
    render(<HesapSayfasi {...props} />)
    expect(yakalanan[0]?.iadeEylemi).toBeUndefined()
  })

  it('adresler okunamadıysa boş liste', () => {
    render(<HesapSayfasi {...props} adresler={hata('ag_hatasi')} />)
    expect(yakalanan[0]?.adresler).toEqual([])
  })
})
