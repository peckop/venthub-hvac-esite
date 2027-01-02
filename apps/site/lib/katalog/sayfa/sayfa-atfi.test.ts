import { describe, expect, it } from 'vitest'
import { sayfaAtfiniAyikla } from './sayfa-atfi'

describe('sayfaAtfiniAyikla (URN-290)', () => {
  it.each([
    ['Koruma Ø100–150 IP44 (s.28)', 'Koruma Ø100–150 IP44'],
    ['Seçici ile ayarlanır (s.28, 37)', 'Seçici ile ayarlanır'],
    ['Aralık verilir (s.10–12) ve devam eder', 'Aralık verilir ve devam eder'],
    ['Aralık verilir (s.10-12).', 'Aralık verilir.'],
    ['Boşluklu (s. 10)', 'Boşluklu'],
    ['English range (p.10)', 'English range'],
    ['English list (p.10, 14–16)', 'English list'],
    ['İki atıf (s.3) ve (s.9, 12) birlikte', 'İki atıf ve birlikte'],
  ])('%s', (girdi, beklenen) => {
    expect(sayfaAtfiniAyikla(girdi)).toBe(beklenen)
  })

  it('atıf olmayan parantezlere dokunmaz', () => {
    for (const m of ['100 mm (s.10 ve ekler)', 'Gücü (100 s.)', 'Ses (3 m)', 'Sınıf (IPX4)', 'sayfa 10', '']) expect(sayfaAtfiniAyikla(m)).toBe(m)
  })

  it('metin yalnız atıfsa boş döner (çizen taraf boş metni çizmez)', () => {
    expect(sayfaAtfiniAyikla('(s.10)')).toBe('')
  })
})
