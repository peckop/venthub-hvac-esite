/**
 * URN-247 — rota zincirinin okumaları hatayı YUTMAZ. Yutulan hata "satır yok" görünür ve zincirin sonunda
 * 404 olarak 24 saat önbelleğe girer. Gerçek bağımlılıklar + gerçek çözücü; yalnız Supabase istemcisi sahte.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Yanit = { data: unknown; error: { message: string } | null }

const db = vi.hoisted(() => ({ tablo: new Map<string, Yanit>(), rpc: new Map<string, Yanit>() }))

// ALT-460 E2: aile detayı `unstable_cache` ile sarılı; Next çalışma zamanı yok → geçişli taklit (önbellek davranışı
// `aileDetayiOnbellek.test.ts`'te ölçülür, burada yalnız hata/null yolunun rota sınıfına çevrilmesi).
vi.mock('next/cache', () => ({ unstable_cache: (fn: () => Promise<unknown>) => fn }))

vi.mock('@/lib/supabase/static', () => {
  const sorgu = (yanit: Yanit) => {
    const q: Record<string, unknown> = {
      maybeSingle: () => q,
      then: (tamam: (y: Yanit) => unknown) => Promise.resolve(yanit).then(tamam),
    }
    for (const ad of ['select', 'eq', 'is', 'in', 'order', 'limit', 'returns']) q[ad] = () => q
    return q
  }
  const bos: Yanit = { data: null, error: null }
  return {
    supabaseStaticClient: {
      from: (ad: string) => sorgu(db.tablo.get(ad) ?? bos),
      rpc: (ad: string) => sorgu(db.rpc.get(ad) ?? bos),
    },
  }
})

import { resolveProductRoute } from '../productRoute'
import { urunRotasiBagimliliklari } from '../urunSegmenti'

const HATA: Yanit = { data: null, error: { message: 'canceling statement due to statement timeout' } }

beforeEach(() => {
  db.tablo.clear()
  db.rpc.clear()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('URN-247: rota okuması hata verirse 404 üretilmez', () => {
  it('varyant slug okuması hata verirse unavailable', async () => {
    db.tablo.set('products', HATA)
    const sonuc = await resolveProductRoute('eski-varyant', 'tr', urunRotasiBagimliliklari())
    expect(sonuc.kind).toBe('unavailable')
  })

  it('aile slug okuması hata verirse fırlatır (model rotası notFound() çizmesin)', async () => {
    db.tablo.set('product_families', HATA)
    await expect(urunRotasiBagimliliklari().familySlugById('fam-1')).rejects.toMatchObject(HATA.error as object)
  })

  it('hiçbir satır yoksa (hata da yoksa) 404 kalır', async () => {
    const sonuc = await resolveProductRoute('boyle-bir-sey-yok', 'tr', urunRotasiBagimliliklari())
    expect(sonuc.kind).toBe('not-found')
  })
})
