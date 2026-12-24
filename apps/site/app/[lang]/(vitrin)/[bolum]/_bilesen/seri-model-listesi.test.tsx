import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SeriModeli } from '@/lib/katalog/sayfa/seri-sayfasi'
import { SeriModelListesi } from './seri-model-listesi'

let ADRES_B: string | null = null
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }), useSearchParams: () => new URLSearchParams(ADRES_B === null ? '' : `b=${ADRES_B}`) }))

afterEach(() => {
  cleanup()
  ADRES_B = null
})

const METIN: Record<string, string> = new Proxy({}, { get: (_h, ad) => (typeof ad === 'string' ? ad : undefined) })

const MODEL = (sku: string, suz: Record<string, string | number> = {}, bul: SeriModeli['bul'] = {}): SeriModeli => ({
  sku,
  ad: `Model ${sku}`,
  kod: sku,
  motor: 'AC',
  degerler: [{ v: '260', birim: 'm³/h' }],
  suz,
  gorseller: [],
  adlar: { tr: `Model ${sku}`, en: `Model ${sku}` },
  adresler: { tr: null, en: null },
  debi: 260,
  bul,
  egri: [],
})

describe('SR-39…50: model satırı alt satırında seri adı (prototip ModelRow)', () => {
  it('seri sayfasında serinin adı kodun ve motorun yanında yazılır', () => {
    const { container } = render(<SeriModelListesi dil="tr" baslik="Lineo Quiet modelleri" modeller={[MODEL('VRT-17160')]} sutunlar={['Debi']} suzgecler={[]} metin={METIN} seriAdi="Lineo Quiet" />)
    expect(container.textContent).toContain('VRT-17160')
    expect(container.textContent).toMatch(/VRT-17160\s*·\s*AC\s*·\s*Lineo Quiet/)
  })

  it('aile sayfasında her modelin kendi serisi (suz.seri) yazılır; seriAdi yedektir', () => {
    const { container } = render(
      <SeriModelListesi dil="tr" baslik="Lineo modelleri" modeller={[MODEL('VRT-1', { seri: 'Lineo ES' }), MODEL('VRT-2', { seri: 'Lineo Quiet' })]} sutunlar={['Debi']} suzgecler={[]} metin={METIN} seriAdi="Yedek" />,
    )
    expect(container.textContent).toContain('Lineo ES')
    expect(container.textContent).toContain('Lineo Quiet')
    expect(container.textContent).not.toContain('Yedek')
  })
})

describe('SR-102: seri sayfasında "Seçiminiz" çubuğu ve liste süzmesi (prototip Aile.dc.html:115-116, 200)', () => {
  const BUL_METIN: Record<string, string> = { 'ozet.is.banyo': 'Banyo', 'ds.bul-uygun': '{n} uygun model', 'ds.bul-kaldir': 'Seçimi kaldır', 'ds.bul-motor-EC': 'EC motor', 'ds.kosul-secim': 'Seçiminiz', 'ds.kosul-don': 'Seçiminize dön' }
  const MODELLER = [MODEL('VRT-AC', {}, { motor: 'AC' }), MODEL('VRT-EC1', {}, { motor: 'EC' }), MODEL('VRT-EC2', {}, { motor: 'EC' })]
  const ciz = (b: string | null) => {
    ADRES_B = b
    return render(<SeriModelListesi dil="tr" baslik="Lineo modelleri" modeller={MODELLER} sutunlar={['Debi']} suzgecler={[]} metin={METIN} bulucuMetin={BUL_METIN} donAdresi="/tr/urunler" />)
  }

  it('adreste b yokken tüm modeller ve çubuk YOK (sunucu HTML’i süzülmemiştir)', () => {
    const { container } = ciz(null)
    expect(container.textContent).toContain('VRT-AC')
    expect(container.textContent).toContain('VRT-EC1')
    expect(container.textContent).not.toContain('Seçimi kaldır')
  })

  it('iş ve koşul seçiliyken liste uyan modellere süzülür, çubuk özet + uygun sayı + kaldır düğmesini taşır', () => {
    const { container } = ciz('is.banyo~motor.EC')
    expect(container.textContent).not.toContain('VRT-AC')
    expect(container.textContent).toContain('VRT-EC1')
    expect(container.textContent).toContain('VRT-EC2')
    expect(container.textContent).toContain('Banyo · EC motor · 2 uygun model')
    expect(container.textContent).toContain('Seçimi kaldır')
  })

  it('uyan model yoksa liste SÜZÜLMEZ ve özet sayı taşımaz (prototip suL)', () => {
    const { container } = ciz('is.banyo~motor.AC~cap.999')
    expect(container.textContent).toContain('VRT-AC')
    expect(container.textContent).toContain('VRT-EC1')
    expect(container.textContent).not.toContain('uygun model')
    expect(container.textContent).toContain('Banyo')
  })

  it('sözlükte adı olmayan iş: çubuk çizilmez (uydurma yok); koşul yine süzer', () => {
    const { container } = ciz('is.bilinmeyen~motor.EC')
    expect(container.textContent).not.toContain('Seçimi kaldır')
    expect(container.textContent).not.toContain('VRT-AC')
  })

  it('"Seçimi kaldır" b parçasını adresten siler ve listeyi tamamlar', () => {
    const { container, getByText } = ciz('is.banyo~motor.EC')
    fireEvent.click(getByText(/Seçimi kaldır/))
    expect(container.textContent).toContain('VRT-AC')
    expect(container.textContent).not.toContain('Seçimi kaldır')
    expect(new URL(window.location.href).searchParams.get('b')).toBeNull()
  })
})
