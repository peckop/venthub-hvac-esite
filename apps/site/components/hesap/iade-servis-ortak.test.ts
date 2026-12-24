import { describe, expect, it } from 'vitest'
import type { HesapIade } from '@/lib/hesap/iade'
import type { HesapSiparisi } from '@/lib/hesap/siparis'
import { IADE_NEDENLERI, iadeOzeti, iadeSatiri, iadeSecilebilirSiparisler, iadeSiparisleri, nedenAnahtari } from './iade-servis-ortak'

/**
 * İade özeti (IS-4, IM-7): Bekleyen İade = Açık gruptaki iade (karar E0: refunded Çözüldü, rejected ve cancelled Kapandı, kalanı Açık); Açık Servis kaynak
 * olmadığı için null ("–"); Toplam Talep yalnız iade. Kodlar `venthub_returns_status_check`'tir.
 */

const satir = (status: string) => ({ status })

describe('iadeOzeti', () => {
  it('kayıt yoksa iade sayıları sıfır, servis kaynağı yok (null, 0 DEĞİL)', () => {
    expect(iadeOzeti([])).toEqual({ acikServis: null, bekleyenIade: 0, iade: 0, toplam: 0 })
  })

  it.each(['requested', 'approved', 'in_transit', 'received'])('%s bekleyen iadedir', (durum) => {
    expect(iadeOzeti([satir(durum)])).toEqual({ acikServis: null, bekleyenIade: 1, iade: 1, toplam: 1 })
  })

  it.each(['refunded', 'rejected', 'cancelled'])('%s kapanmıştır: toplamda sayılır, bekleyen değildir', (durum) => {
    expect(iadeOzeti([satir(durum)])).toEqual({ acikServis: null, bekleyenIade: 0, iade: 1, toplam: 1 })
  })

  it('bilinmeyen durum "kalanı Açık" kuralıyla bekleyen sayılır (kapanış varsayılmaz)', () => {
    expect(iadeOzeti([satir('yeni_durum')])).toMatchObject({ bekleyenIade: 1, toplam: 1 })
  })

  it('karışık liste', () => {
    expect(iadeOzeti([satir('requested'), satir('approved'), satir('refunded'), satir('cancelled')])).toEqual({ acikServis: null, bekleyenIade: 2, iade: 4, toplam: 4 })
  })
})

const IADE: HesapIade = { id: '0b8f3c2a-4d1e-4f6a-9c3b-7e5a1d2c9f0a', order_id: 'o-1', reason: 'arizali', description: 'Ürün: Fan × 2\n\nÇalışmıyor', status: 'approved', created_at: '2026-12-24T09:30:00Z' }

describe('iadeSatiri: kayıt satırı görünümü', () => {
  it('numara, ürün, miktar, not, sipariş no, neden anahtarı, adım, grup ve durum anahtarı', () => {
    expect(iadeSatiri(IADE, [{ id: 'o-1', no: 'VH-9', tarih: '2026-12-01T00:00:00Z', kalemler: [] }])).toEqual({
      id: IADE.id,
      no: 'TL20262C9F0A',
      urun: 'Fan',
      miktar: 2,
      not: 'Çalışmıyor',
      siparisNo: 'VH-9',
      nedenAnahtari: 'isv.n-arizali',
      nedenMetni: 'arizali',
      tarih: IADE.created_at,
      adim: 2,
      grup: 'acik',
      durumAnahtari: 'isv.a-inceleniyor',
    })
  })

  it('eski kayıt: serbest metin neden anahtarsız, ürün satırı yok, sipariş listede yok', () => {
    const s = iadeSatiri({ ...IADE, reason: 'Hasarlı geldi', description: 'Kanat kırık', status: 'yeni_durum' }, [])
    expect(s).toMatchObject({ urun: null, miktar: null, not: 'Kanat kırık', siparisNo: null, nedenAnahtari: null, nedenMetni: 'Hasarlı geldi', adim: null, grup: 'acik', durumAnahtari: null })
  })
})

describe('neden listesi ve sipariş görünümü', () => {
  it('altı sabit kod; sözlük anahtarlarıyla eşlenir; bilinmeyen metin anahtarsız', () => {
    expect(IADE_NEDENLERI.map((n) => n.deger)).toEqual(['hasarli', 'yanlis-urun', 'eksik-parca', 'arizali', 'vazgectim', 'diger'])
    expect(nedenAnahtari('yanlis-urun')).toBe('isv.n-yanlis')
    expect(nedenAnahtari('Hasarlı geldi')).toBeNull()
    expect(nedenAnahtari('constructor')).toBeNull()
  })

  it('iadeSiparisleri yalnız id, no, tarih ve kalem (id, ad, adet) taşır; kalemsiz sipariş seçenek olmaz', () => {
    const kalem = { id: 'k-1', order_id: 'o-1', product_name: 'Fan', product_sku: 'S', quantity: 3, unit_price: 5 }
    const tam = { id: 'o-1', order_number: 'VH-1', created_at: '2026-12-01T00:00:00Z', total_amount: 15, kalemler: [kalem] } as unknown as HesapSiparisi
    const bos = { ...tam, id: 'o-2', kalemler: [] } as unknown as HesapSiparisi
    const gorunum = iadeSiparisleri([tam, bos])
    expect(gorunum).toEqual([
      { id: 'o-1', no: 'VH-1', tarih: '2026-12-01T00:00:00Z', kalemler: [{ id: 'k-1', ad: 'Fan', adet: 3 }] },
      { id: 'o-2', no: 'VH-1', tarih: '2026-12-01T00:00:00Z', kalemler: [] },
    ])
    expect(iadeSecilebilirSiparisler(gorunum).map((s) => s.id)).toEqual(['o-1'])
  })
})
