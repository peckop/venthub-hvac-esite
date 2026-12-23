import { describe, expect, it } from 'vitest'
import { seciciKur, type SeciciKomsu } from './model-secici'
import { bulucuDegerleri } from './tur-bulucu'

const ETIKET = { cap: 'Çap (mm)', motor: 'Motor' }
const k = (sku: string, cap: number, motor?: string, debi?: string): SeciciKomsu => ({ sku, cap, ...(motor === undefined ? {} : { motor }), ...(debi === undefined ? {} : { debi }) })

// Altı çap × AC/EC (MD-16: 12 model, seçici 6 çap + 2 motor; prototip aynı).
const SERI: SeciciKomsu[] = [100, 125, 150, 200, 250, 315].flatMap((c) => [k(`AC-${c}`, c, 'AC', String(c * 3)), k(`EC-${c}`, c, 'EC', String(c * 4))])

describe('seciciKur (MD-16, MD-25)', () => {
  it('12 model: çap ekseninde 6 benzersiz çap, motor ekseninde AC ve EC; seçim o modelin çapı ve motoru; çip özeti "Ø125 · EC"', () => {
    const s = seciciKur(SERI, 'EC-125', ETIKET)
    expect(s?.eksenler.map((e) => e.id)).toEqual(['cap', 'motor'])
    expect(s?.eksenler[0]?.secenekler.map((o) => o.ad)).toEqual(['Ø100', 'Ø125', 'Ø150', 'Ø200', 'Ø250', 'Ø315'])
    expect(s?.eksenler[0]?.secenekler.find((o) => o.deger === '125')).toMatchObject({ liste: 'Ø125 mm', ek: '500 m³/h' })
    expect(s?.eksenler[1]?.secenekler.map((o) => o.deger)).toEqual(['AC', 'EC'])
    expect(s?.secim).toEqual({ cap: '125', motor: 'EC' })
    expect(s?.etiket).toBe('Ø125 · EC')
  })

  it('hedef: çap değişince aynı motorlu model, motor değişince aynı çaplı model', () => {
    const s = seciciKur(SERI, 'EC-125', ETIKET)
    expect(s?.hedef({ cap: '200', motor: 'EC' }, 'cap')).toBe('EC-200')
    expect(s?.hedef({ cap: '125', motor: 'AC' }, 'motor')).toBe('AC-125')
  })

  it('bileşimi olmayan seçenek pasif; o çapa basılırsa değişen eksen korunur, öteki eksende en yakın model seçilir', () => {
    const eksik = SERI.filter((m) => m.sku !== 'EC-200')
    const s = seciciKur(eksik, 'EC-150', ETIKET)
    expect(s?.eksenler[0]?.secenekler.find((o) => o.deger === '200')?.pasif).toBe(true)
    expect(s?.eksenler[0]?.secenekler.find((o) => o.deger === '250')?.pasif).toBeUndefined()
    expect(s?.hedef({ cap: '200', motor: 'EC' }, 'cap')).toBe('AC-200')
    const ac = seciciKur(eksik, 'AC-200', ETIKET)
    expect(ac?.eksenler[1]?.secenekler.find((o) => o.deger === 'EC')?.pasif).toBe(true)
    expect(ac?.hedef({ cap: '200', motor: 'EC' }, 'motor')).toBe('EC-150')
  })

  it('motor bilgisi hiç yoksa eski tek eksen: seçenek başına bir model, aynı çap "Ø100 mm · KOD"', () => {
    const motorsuz = [k('A', 100), k('B', 100), k('C', 125)]
    const s = seciciKur(motorsuz, 'B', ETIKET)
    expect(s?.eksenler).toHaveLength(1)
    expect(s?.eksenler[0]?.secenekler.map((o) => o.liste)).toEqual(['Ø100 mm · A', 'Ø100 mm · B', 'Ø125 mm'])
    expect(s?.etiket).toBe('Ø100 · B')
    expect(s?.secim).toEqual({ cap: 'B' })
    expect(s?.hedef({ cap: 'C' }, 'cap')).toBe('C')
  })

  it('tek motorlu seri de prototipteki gibi iki eksen çizer: çap + motor (tek seçenek seçili, "AC")', () => {
    const tekMotor = [k('A', 100, 'AC'), k('B', 125, 'AC')]
    const s = seciciKur(tekMotor, 'A', ETIKET)
    expect(s?.eksenler.map((e) => e.id)).toEqual(['cap', 'motor'])
    expect(s?.eksenler[1]?.secenekler).toEqual([{ deger: 'AC', ad: 'AC' }])
    expect(s?.secim).toEqual({ cap: '100', motor: 'AC' })
    expect(s?.etiket).toBe('Ø100 · AC')
    expect(s?.hedef({ cap: '125', motor: 'AC' }, 'cap')).toBe('B')
  })

  it('URN-352: canlıdaki gibi 18 kardeş teknik.motor_type="AC" ile (motor alanı elle verilmez): iki eksen, tek "AC" seçeneği, satır etiketi "Çap · Motor"', () => {
    const caplar = [100, 125, 150, 160, 200, 250]
    const kardesler: SeciciKomsu[] = Array.from({ length: 18 }, (_, i) => {
      const cap = caplar[i % caplar.length] ?? 100
      const b = bulucuDegerleri({ motor_type: 'AC', diameter_mm: cap })
      return { sku: `VRT-${17144 + i}`, cap: Number(b.cap), ...(b.motor === undefined ? {} : { motor: b.motor }) }
    })
    const s = seciciKur(kardesler, 'VRT-17144', { ...ETIKET, capMotor: 'Çap · Motor' })
    expect(s?.eksenler.map((e) => e.id)).toEqual(['cap', 'motor'])
    expect(s?.eksenler[1]?.secenekler).toEqual([{ deger: 'AC', ad: 'AC' }])
    expect(s?.satirEtiketi).toBe('Çap · Motor')
    expect(s?.secim).toEqual({ cap: '100', motor: 'AC' })
  })

  it('satır etiketi yalnız çağıran verdiyse ve iki eksenliyse dolar; motor hiç yoksa tek eksen, etiket yok', () => {
    expect(seciciKur([k('A', 100, 'AC'), k('B', 125, 'AC')], 'A', ETIKET)?.satirEtiketi).toBeUndefined()
    expect(seciciKur([k('A', 100), k('B', 125)], 'A', { ...ETIKET, capMotor: 'Çap · Motor' })?.satirEtiketi).toBeUndefined()
  })

  it('çaplı model ikiden azsa seçici yok', () => {
    expect(seciciKur([k('A', 100, 'AC')], 'A', ETIKET)).toBeNull()
    expect(seciciKur([{ sku: 'A' }, { sku: 'B' }, k('C', 100)], 'C', ETIKET)).toBeNull()
  })
})
