import { describe, expect, it } from 'vitest'
import { alanSimgesi } from './alan-simge'

const TEKLIF_SEKTORLERI = [
  'konut-havalandirmasi',
  'otel',
  'restoran',
  'kafe',
  'ticari-alan-ofis',
  'magaza-girisi',
  'hastane-saglik',
  'okul-egitim',
  'fabrika-uretim',
  'depo-lojistik',
  'otopark',
  'kapali-havuz-spa',
  'kimya-laboratuvari',
  'tarim-hayvancilik',
  'genel-bina',
]

describe('alanSimgesi (prototip VHKatalog.alanSimge, 24 px tam renk)', () => {
  it('teklif formundaki 15 sektörün hepsi kendi simgesine sahip ve birbirinden farklı', () => {
    const adresler = TEKLIF_SEKTORLERI.map((k) => alanSimgesi(k))
    expect(adresler.every((a) => typeof a === 'string' && a.length > 0)).toBe(true)
    expect(new Set(adresler).size).toBe(15)
  })

  it('bilinmeyen kimlik fan simgesine düşer, boş kimlik null', () => {
    const fan = alanSimgesi('duman-egzoz')
    expect(fan).not.toBeNull()
    expect(alanSimgesi('endustriyel-havalandirma')).toBe(fan)
    expect(alanSimgesi(null)).toBeNull()
    expect(alanSimgesi('')).toBeNull()
  })
})
