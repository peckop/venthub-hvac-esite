import { describe, expect, it, vi } from 'vitest'

/**
 * Ölçüm yolu `?olcum=yok` (STS-141): gövdeye `olcum` ayarı verilmez (sol ray "Onay bekliyor" ve "Benim" gerçek rota gibi "–"); varsayılan ayarı verir. Gövde ve kapı taklit edilir, ağ yok.
 */
const govde = vi.fn((a: unknown) => a)
vi.mock('../../../(panel)/panel/teklifler/govde', () => ({ TekliflerGovdesi: (a: unknown) => govde(a) }))
vi.mock('@/lib/panel-olcum/ortam', () => ({ panelOlcumKapisi: () => Promise.resolve() }))

const sayfa = async (sorgu: Record<string, string>): Promise<unknown> => {
  const { default: Sayfa } = await import('./page')
  await Sayfa({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve(sorgu) })
  return govde.mock.calls.at(-1)?.[0]
}

describe('ölçüm yolu teklifler: ?olcum=yok', () => {
  it('varsayılan: olcum ayarı verilir (Benim 12)', async () => {
    expect(await sayfa({})).toMatchObject({ olcum: { benim: 12 } })
  })

  it('?olcum=yok: olcum anahtarı hiç yoktur', async () => {
    const a = await sayfa({ olcum: 'yok' })
    expect(a !== null && typeof a === 'object' && 'olcum' in a).toBe(false)
  })
})
