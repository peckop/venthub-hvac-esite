import { describe, expect, it } from 'vitest'
import { asamaAdimlari } from './asama'
import { TEKLIF_DURUMLARI, type TeklifDurumu } from './gorunum'

/** TO3-7: aşama şeridi adımları (prototip belge.js asamaAdim, müşteri filtresi). */
const ozet = (d: TeklifDurumu) => asamaAdimlari(d).map((a) => `${a.id}:${a.durum}`)

describe('asamaAdimlari', () => {
  it('gönderildi: üç adım, ilki aktif', () => {
    expect(ozet('gonderildi')).toEqual(['gonderildi:sirada', 'kabul:bos', 'siparise_dondu:bos'])
  })

  it('kabul ve siparişe döndü: önceki adımlar tamam, aktif adım durumun kendisi', () => {
    expect(ozet('kabul')).toEqual(['gonderildi:tamam', 'kabul:sirada', 'siparise_dondu:bos'])
    expect(ozet('siparise_dondu')).toEqual(['gonderildi:tamam', 'kabul:tamam', 'siparise_dondu:sirada'])
  })

  it('ret ve süresi doldu: "kabul" adımı o durumla değişir ve aktif olur', () => {
    expect(ozet('kayip')).toEqual(['gonderildi:tamam', 'kayip:sirada', 'siparise_dondu:bos'])
    expect(ozet('suresi_doldu')).toEqual(['gonderildi:tamam', 'suresi_doldu:sirada', 'siparise_dondu:bos'])
  })

  it('iptal: tek adım', () => {
    expect(ozet('iptal')).toEqual(['iptal:sirada'])
  })

  it('yolda olmayan durumlar (kısmi sipariş, iş emri, taslak, onay bekliyor, eski sürüm): aktif adım ilk adım', () => {
    for (const d of ['kismi_siparis', 'is_emrine_dondu', 'taslak', 'onay_bekliyor', 'eski_surum'] as const) {
      expect(ozet(d), d).toEqual(['gonderildi:sirada', 'kabul:bos', 'siparise_dondu:bos'])
    }
  })

  it('aktif adım belge durum kodunu taşır, diğerleri taşımaz; anahtar bl.d-<adım>', () => {
    const adimlar = asamaAdimlari('kayip')
    expect(adimlar.map((a) => a.durumKod)).toEqual([undefined, 'kayip', undefined])
    expect(adimlar.map((a) => a.anahtar)).toEqual(['bl.d-gonderildi', 'bl.d-kayip', 'bl.d-siparise_dondu'])
  })

  it('her bilinen durumda tam bir aktif adım vardır ve çökmez', () => {
    for (const d of TEKLIF_DURUMLARI) expect(asamaAdimlari(d).filter((a) => a.durum === 'sirada'), d).toHaveLength(1)
  })
})
