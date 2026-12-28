import { describe, expect, it, vi } from 'vitest'
import type { KatalogModelGorsel } from '@/lib/services/katalog'
import { galerileriOku } from './galeri-oku'

const g = (id: string, model: string): KatalogModelGorsel => ({ id, model_id: model, yol: `https://medya.venthub.com.tr/${id}.jpg`, foto_turu: 'model', sira: 0, alt_tr: null, alt_en: null }) as KatalogModelGorsel

describe('galerileriOku (ALT-460 madde 5)', () => {
  it('toplu yükleyici tanımlıysa tek çağrı yapar, model başına çağırmaz; galerisi olmayan model [] alır; kimlikler tekilleşir', async () => {
    const modelGorselleri = vi.fn(async () => [] as KatalogModelGorsel[])
    const modelGalerileri = vi.fn(async (idler: readonly string[]) => new Map<string, readonly KatalogModelGorsel[]>(idler.includes('m-1') ? [['m-1', [g('g-1', 'm-1')]]] : []))
    const harita = await galerileriOku({ modelGorselleri, modelGalerileri }, [{ id: 'm-1' }, { id: 'm-2' }, { id: 'm-1' }])
    expect(modelGalerileri).toHaveBeenCalledTimes(1)
    expect(modelGalerileri).toHaveBeenCalledWith(['m-1', 'm-2'])
    expect(modelGorselleri).not.toHaveBeenCalled()
    expect([...harita.keys()]).toEqual(['m-1', 'm-2'])
    expect(harita.get('m-1')).toHaveLength(1)
    expect(harita.get('m-2')).toEqual([])
  })

  it('toplu yükleyici yoksa eski davranış: her model için modelGorselleri; sonuç aynı biçimde', async () => {
    const modelGorselleri = vi.fn(async (id: string) => (id === 'm-1' ? [g('g-1', 'm-1')] : []))
    const harita = await galerileriOku({ modelGorselleri }, [{ id: 'm-1' }, { id: 'm-2' }])
    expect(modelGorselleri).toHaveBeenCalledTimes(2)
    expect(harita.get('m-1')).toHaveLength(1)
    expect(harita.get('m-2')).toEqual([])
  })

  it('model yoksa okuma yapmaz; toplu okuma hatası yutulmaz', async () => {
    const modelGorselleri = vi.fn(async () => [] as KatalogModelGorsel[])
    const modelGalerileri = vi.fn(async () => new Map<string, readonly KatalogModelGorsel[]>())
    expect((await galerileriOku({ modelGorselleri, modelGalerileri }, [])).size).toBe(0)
    const hatali = vi.fn(async () => {
      throw new Error('koptu')
    })
    await expect(galerileriOku({ modelGorselleri, modelGalerileri: hatali }, [{ id: 'm-1' }])).rejects.toThrow('koptu')
  })
})
