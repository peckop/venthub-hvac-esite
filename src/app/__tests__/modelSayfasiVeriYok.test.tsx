// URN-38 + URN-247 — model ve aile sayfasında "veriye ulaşılamadı" 200 ile çizilmez.
//
// `resolveProductRoute` ağ/RPC hatasında `unavailable` döner (404 DEĞİL: geçici arıza kalıcı yokluk
// beyanı olmasın). Her iki rota da canonical'ı kendi adresi olan bir sayfadır; içi boş 200 çizilirse
// önbelleğe girer ve indekslenebilir. Bu yüzden hata fırlatılır: sayfa önbelleğe alınmaz, ISR son
// iyi sayfayı korur. Gerçekten olmayan aile 404 kalır; 'generic' prerender tohumu muaftır.
//
// Pasif/arşivli/silinmiş SKU zaten 404'tür (RPC yalnız aktif varyantı döndürür, model satırı yoksa
// `notFound()`); o yol bu dosyada değil `productRoute`/`aileSayfasi` yol testlerindedir.
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/data/preload', () => ({
  preloadFamily: vi.fn(),
  getCachedFamilyDetail: vi.fn(),
}))
vi.mock('@/lib/data/urunSegmenti', () => ({ urunRotasiBagimliliklari: vi.fn(() => ({})) }))
vi.mock('@/lib/data/productRoute', () => ({
  resolveProductRoute: vi.fn(async () => ({ kind: 'unavailable' })),
}))

import { resolveProductRoute } from '@/lib/data/productRoute'

import { AileSayfasi } from '../_components/aileSayfasi'

describe('URN-38: veri yokken sayfa sınıfı', () => {
  it('model rotasında (sunucuSku verilmiş) hata fırlatır, 200 çizmez', async () => {
    await expect(AileSayfasi({ lang: 'tr', slug: 'storm-serisi', sunucuSku: 'SEA-61143003' })).rejects.toThrow(
      /model sayfası/i,
    )
  })

  it('aile rotasında da hata fırlatır: 200 "bulunamadı" görünümü önbelleğe girmez (URN-247)', async () => {
    await expect(AileSayfasi({ lang: 'tr', slug: 'storm-serisi' })).rejects.toThrow(/aile sayfası/i)
  })

  it('gerçekten olmayan aile 404 kalır (veri hatasına çevrilmez)', async () => {
    vi.mocked(resolveProductRoute).mockResolvedValueOnce({ kind: 'not-found' })
    await expect(AileSayfasi({ lang: 'tr', slug: 'boyle-bir-aile-yok' })).rejects.toMatchObject({
      digest: expect.stringContaining('404'),
    })
  })

  it('generic prerender tohumu etkilenmez', async () => {
    await expect(AileSayfasi({ lang: 'tr', slug: 'generic' })).resolves.toBeTruthy()
  })
})
