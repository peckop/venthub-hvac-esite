import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SeriModeli } from '@/lib/katalog/sayfa/seri-sayfasi'
import { SeriModelListesi } from './seri-model-listesi'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

afterEach(cleanup)

const METIN: Record<string, string> = new Proxy({}, { get: (_h, ad) => (typeof ad === 'string' ? ad : undefined) })

const MODEL = (sku: string, suz: Record<string, string | number> = {}): SeriModeli => ({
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
