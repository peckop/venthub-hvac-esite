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
  it('varsayılan: olcum ayarı verilir (Benim kayıtlardan sayılır: ayar benim içermez, STS-159 F5)', async () => {
    const a = await sayfa({})
    expect(a).toMatchObject({ olcum: {} })
    expect(a !== null && typeof a === 'object' && 'olcum' in a && typeof a.olcum === 'object' && a.olcum !== null && 'benim' in a.olcum).toBe(false)
  })

  it('?olcum=yok: olcum anahtarı hiç yoktur', async () => {
    const a = await sayfa({ olcum: 'yok' })
    expect(a !== null && typeof a === 'object' && 'olcum' in a).toBe(false)
  })
})

describe('ölçüm yolu teklifler: ?sorumlu=yok (Sorumlu değiştir yetkisi, STS-154)', () => {
  it('varsayılan: yetkili ve örnek eylemlerle verilir (yazmaz)', async () => {
    const a = await sayfa({})
    expect(a).toMatchObject({ sorumlu: { adaylariGetir: expect.any(Function), ata: expect.any(Function) } })
    const s = a !== null && typeof a === 'object' && 'sorumlu' in a ? (a.sorumlu as { degistirebilir: Promise<boolean> }) : null
    expect(await s?.degistirebilir).toBe(true)
  })

  it('?sorumlu=yok: yetki kapalı verilir (toplu işlem çizilmez hâli)', async () => {
    const a = await sayfa({ sorumlu: 'yok' })
    const s = a !== null && typeof a === 'object' && 'sorumlu' in a ? (a.sorumlu as { degistirebilir: Promise<boolean> }) : null
    expect(await s?.degistirebilir).toBe(false)
  })
})
