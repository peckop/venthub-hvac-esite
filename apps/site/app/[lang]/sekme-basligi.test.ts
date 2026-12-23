import { describe, expect, it, vi } from 'vitest'
import { anaSayfaMetni } from '@/lib/katalog/sayfa/anasayfa-metin'
import { generateMetadata } from './layout'

vi.mock('next/font/google', () => {
  const yazi = () => ({ variable: 'yazi-sinifi' })
  return { Archivo: yazi, Onest: yazi, Roboto_Condensed: yazi, Schibsted_Grotesk: yazi }
})

/** Sekme başlığı (URN-250, URN-252; prototip): ayraç "|" ve ana sayfa başlığı kapağın h1 metniyle aynı; "· VentHub" eski ayraç geri gelmesin. */
describe('sekme başlığı şablonu', () => {
  it.each(['tr', 'en'] as const)('%s: şablon "<sayfa> | VentHub" ve varsayılan "VentHub"', async (lang) => {
    const meta = await generateMetadata({ params: Promise.resolve({ lang }) })
    const baslik = meta.title as { default: string; template: string }
    expect(baslik.default).toBe('VentHub')
    expect(baslik.template).toBe('%s | VentHub')
    expect(baslik.template).not.toContain('·')
  })

  it('ana sayfa başlığı prototipteki gibi (TR ve EN)', () => {
    expect(anaSayfaMetni('tr').baslik).toBe('Havalandırmada doğru model, tek seferde teklif.')
    expect(anaSayfaMetni('en').baslik).toBe('The right ventilation model, one quote.')
  })
})
