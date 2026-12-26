// @vitest-environment node
/**
 * URN-246 — tek `next build` içinde katalog aile listesi BİR KEZ okunur (CI imaj derlemesi 57014 ile düşüyordu:
 * aynı liste her kategori sayfası, /products, site haritası ve ön üretim parametresi için ayrı ayrı okunuyordu).
 *
 * Gerçek `unstable_cache` koşar; yalnız depo (`globalThis.__incrementalCache`) ve Supabase HTTP'si sahtedir. Ölçülen:
 * tekrarlı çağrıda tek RPC, hata depoya YAZILMAZ, dil/kiracı ayrı girdi, keşif etiketleri, derleme içinde eşzamanlı
 * ilk okumaların birleşmesi ve bellekte süzmenin RPC süzgeciyle aynı sonucu vermesi.
 * ÖLÇMEDİĞİ: işçi süreçleri arası paylaşım (Next dosya önbelleği); o CI derleme günlüğünden ölçülür.
 */
import 'next/dist/server/node-environment-baseline'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { kesifEtiketleri } from '@/lib/cache/tags'
import type { FamilyListItem } from '@/types/ui-models'

const durum = vi.hoisted(() => ({
  aileler: [] as unknown[],
  rpcSayisi: 0,
  seriSayisi: 0,
  rpcHatasi: false,
}))

vi.mock('@/lib/supabase/static', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  const yanit = (govde: unknown, status = 200) =>
    new Response(JSON.stringify(govde), { status, headers: { 'Content-Type': 'application/json' } })
  const sahteFetch: typeof fetch = async (girdi, secenek) => {
    const url = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.toString() : girdi.url
    if (url.includes('/rpc/')) {
      durum.rpcSayisi++
      await new Promise((r) => setTimeout(r, 5))
      if (durum.rpcHatasi) return yanit({ code: '57014', message: 'canceling statement due to statement timeout' }, 500)
      const govde: { p_limit?: number; p_offset?: number } = JSON.parse(
        typeof secenek?.body === 'string' ? secenek.body : '{}',
      )
      const bas = govde.p_offset ?? 0
      return yanit(durum.aileler.slice(bas, bas + (govde.p_limit ?? 24)))
    }
    if (url.includes('select=parent_family_id')) {
      durum.seriSayisi++
      return yanit([{ parent_family_id: 'ust-1' }])
    }
    if (url.includes('select=slug')) return yanit([{ slug: 'seri-slug' }])
    return yanit([])
  }
  return {
    supabaseStaticClient: createClient('http://stub.local', 'stub-key', {
      global: { fetch: sahteFetch },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  }
})

import { getCachedAileListesi, getCachedAileSlugListesi, listeSayfasi } from '../aileListesi'

type Girdi = { govde: string; etiketler: string[]; revalidate: number }
const depo = new Map<string, Girdi>()

function depoyuKur() {
  Object.assign(globalThis, {
    __incrementalCache: {
      isOnDemandRevalidate: false,
      generateCacheKey: async (anahtar: string) => anahtar,
      generateSimpleCacheKey: (parcalar: unknown) => JSON.stringify(parcalar),
      get: async (anahtar: string) => {
        const g = depo.get(anahtar)
        return g ? { value: { kind: 'FETCH', data: { body: g.govde } }, isStale: false } : null
      },
      set: async (
        anahtar: string,
        veri: { data: { body: string }; revalidate: number },
        baglam: { tags: string[] },
      ) => {
        depo.set(anahtar, { govde: veri.data.body, etiketler: baglam.tags, revalidate: veri.revalidate })
      },
    },
  })
}

const aile = (id: string, category_id: string | null, subcategory_id: string | null = null): FamilyListItem => ({
  id,
  name: id,
  slug: id,
  series_code: null,
  description: { tr: 't', en: 'e' },
  brand_name: 'B',
  category_id,
  subcategory_id,
  cover_image_path: null,
  variant_count: 1,
  min_price: 10,
  total_count: 3,
})

beforeEach(() => {
  depo.clear()
  durum.rpcSayisi = 0
  durum.seriSayisi = 0
  durum.rpcHatasi = false
  durum.aileler = [aile('a1', 'k1'), aile('a2', 'k2', 'k1'), aile('a3', 'k2')].map((a) => ({
    ...a,
    description: { ...a.description, bloklar_tr: ['gizli'] },
  }))
  depoyuKur()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('URN-246: aile listesi tek okuma', () => {
  it('tekrarlanan çağrılarda tek RPC; sonuç aynı ve açıklama vitrin sözleşmesine inmiş', async () => {
    const ilk = await getCachedAileListesi('tr', 't1')
    const ikinci = await getCachedAileListesi('tr', 't1')
    expect(durum.rpcSayisi).toBe(1)
    expect(ikinci).toEqual(ilk)
    expect(ilk.map((a) => a.slug)).toEqual(['a1', 'a2', 'a3'])
    expect(ilk[0].description).toEqual({ tr: 't', en: 'e' })
  })

  it('hata fırlatılır ve depoya YAZILMAZ; sonraki çağrı yeniden okur', async () => {
    durum.rpcHatasi = true
    await expect(getCachedAileListesi('tr', 't1')).rejects.toThrow()
    expect(depo.size).toBe(0)
    durum.rpcHatasi = false
    const sayac = durum.rpcSayisi
    await expect(getCachedAileListesi('tr', 't1')).resolves.toHaveLength(3)
    expect(durum.rpcSayisi).toBe(sayac + 1)
  })

  it('dil ve kiracı ayrı girdidir; etiketler keşif etiketleri, ömür 24 saat', async () => {
    await getCachedAileListesi('tr', 't1')
    await getCachedAileListesi('en', 't1')
    await getCachedAileListesi('tr', 't2')
    expect(durum.rpcSayisi).toBe(3)
    expect(depo.size).toBe(3)
    const girdiler = [...depo.values()]
    const aileTablolari = ['product_families', 'brands', 'products', 'product_images'] as const
    expect(girdiler[0].etiketler).toEqual(kesifEtiketleri('t1', aileTablolari))
    expect(girdiler[2].etiketler).toEqual(kesifEtiketleri('t2', aileTablolari))
    expect(girdiler.every((g) => g.revalidate === 86400)).toBe(true)
  })

  it('derleme sırasında eşzamanlı ilk çağrılar tek okumada birleşir; çalışma anında birleştirme yok', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    const sonuclar = await Promise.all(Array.from({ length: 6 }, () => getCachedAileListesi('tr', 't1')))
    expect(durum.rpcSayisi).toBe(1)
    expect(new Set(sonuclar.map((s) => s.length))).toEqual(new Set([3]))

    vi.unstubAllEnvs()
    depo.clear()
    durum.rpcSayisi = 0
    await Promise.all([getCachedAileListesi('tr', 't1'), getCachedAileListesi('tr', 't1')])
    expect(durum.rpcSayisi).toBe(2)
  })

  it('derlemede düşen birleşik okuma sonraki çağrıyı kilitlemez', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    durum.rpcHatasi = true
    await expect(getCachedAileListesi('tr', 't1')).rejects.toThrow()
    durum.rpcHatasi = false
    await expect(getCachedAileListesi('tr', 't1')).resolves.toHaveLength(3)
  })

  it('slug listesi aynı aile girdisini kullanır, seri slug eklenir, tekrar okuma yok', async () => {
    await getCachedAileListesi('tr', 't1')
    const slugs = await getCachedAileSlugListesi('tr', 't1')
    await getCachedAileSlugListesi('tr', 't1')
    expect(slugs.map((s) => s.slug)).toEqual(['a1', 'a2', 'a3', 'seri-slug'])
    expect(durum.rpcSayisi).toBe(1)
    expect(durum.seriSayisi).toBe(1)
  })
})

describe('URN-246: listeSayfasi (RPC süzgecinin bellek eşi)', () => {
  const liste = [aile('a1', 'k1'), aile('a2', 'k2', 'k1'), aile('a3', 'k2'), aile('a4', null)].map((a) => ({
    ...a,
    total_count: 4,
  }))

  it('category_id VEYA subcategory_id kümedeyse girer; sıra korunur, total süzülen sayıdır', () => {
    const { items, total } = listeSayfasi(liste, 48, ['k1'])
    expect(items.map((i) => i.id)).toEqual(['a1', 'a2'])
    expect(total).toBe(2)
    expect(items.every((i) => i.total_count === 2)).toBe(true)
  })

  it('küme yoksa hepsi; limit keser ama total tam sayıdır', () => {
    const { items, total } = listeSayfasi(liste, 2)
    expect(items.map((i) => i.id)).toEqual(['a1', 'a2'])
    expect(total).toBe(4)
  })

  it('eşleşme yoksa boş ve total 0; girdi değişmez', () => {
    const once = JSON.stringify(liste)
    expect(listeSayfasi(liste, 48, ['yok'])).toEqual({ items: [], total: 0 })
    expect(JSON.stringify(liste)).toBe(once)
  })
})
