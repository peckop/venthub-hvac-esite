/**
 * INV-AILE-DETAY-ONBELLEK-1 — `get_family_detail` veri önbelleği (ALT-460 E2).
 *
 * `React.cache` yalnız istek içidir; ISR her sayfayı yeniden ürettiğinde RPC her seferinde gidiyordu. Aile detayı artık
 * `unstable_cache` ile saklanır. Burada ölçülen sözleşme: anahtar kiracı + dil taşır, etiket webhook'un düşürdüğü
 * `familyTag(slug)`'dır, HATA ve "aile yok" önbelleğe YAZILMAZ, saklanan değer JSON gidiş-dönüşünden sağ çıkar,
 * rota katmanı davranışı (hata fırlatır / null) değişmez.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { familyTag, kesifEtiketleri } from '@/lib/cache/tags'
import type { FamilyDetail } from '@/lib/services/family.service'
import { DEFAULT_TENANT_ID } from '@/utils/tenantConstants'

interface Girdi {
  anahtar: string
  etiketler: string[]
  revalidate: number | false | undefined
  govde: string
}

const { depo, rpc } = vi.hoisted(() => ({
  depo: new Map<string, { anahtar: string; etiketler: string[]; revalidate: number | false | undefined; govde: string }>(),
  rpc: { cagri: 0, sonuc: null as unknown, hata: null as Error | null },
}))

// Next'in veri önbelleğinin yeterli taklidi: anahtar parçalarından girdi, JSON gidiş-dönüşü (gerçek serileştirme
// sınırı), fırlatan okuma SAKLANMAZ.
vi.mock('next/cache', () => ({
  unstable_cache:
    (fn: () => Promise<unknown>, parcalar: string[], secenekler: { tags?: string[]; revalidate?: number | false }) =>
    async () => {
      const anahtar = JSON.stringify(parcalar)
      const var_ = depo.get(anahtar)
      if (var_) return JSON.parse(var_.govde) as unknown
      const deger = await fn()
      depo.set(anahtar, { anahtar, etiketler: secenekler.tags ?? [], revalidate: secenekler.revalidate, govde: JSON.stringify(deger) })
      return JSON.parse(JSON.stringify(deger)) as unknown
    },
}))

vi.mock('@/lib/services/family.service', () => ({
  getFamilyDetail: vi.fn(async () => {
    rpc.cagri += 1
    if (rpc.hata) throw rpc.hata
    return rpc.sonuc
  }),
  getSeriesLanding: vi.fn(),
}))
vi.mock('@/lib/services/product.service', () => ({ getProductBySlug: vi.fn() }))
vi.mock('@/lib/supabase/static', () => ({ supabaseStaticClient: {} }))

function detay(slug: string): FamilyDetail {
  return {
    family: {
      id: 'f-1',
      name: 'Aile',
      name_i18n: { tr: 'Aile', en: 'Family' },
      slug,
      series_code: null,
      description: { tr: 'açıklama', en: null },
      brand_name: 'Marka',
      category_id: 'c-1',
      subcategory_id: null,
      meta_title: null,
      meta_description: null,
      category: null,
      subcategory: null,
    },
    variants: [],
    price_tax_included: true,
  }
}

async function yukle() {
  return import('../preload')
}

beforeEach(() => {
  depo.clear()
  rpc.cagri = 0
  rpc.sonuc = detay('x')
  rpc.hata = null
})

describe('getAileDetayiOnbellekli (ALT-460 E2)', () => {
  it('aynı (kiracı, dil, slug) için ikinci çağrı RPC atmaz; değer JSON gidiş-dönüşünden aynen çıkar', async () => {
    const { getAileDetayiOnbellekli } = await yukle()
    const ilk = await getAileDetayiOnbellekli('x', 'tr')
    const ikinci = await getAileDetayiOnbellekli('x', 'tr')
    expect(rpc.cagri).toBe(1)
    expect(ikinci).toEqual(ilk)
    expect(ilk).toEqual(detay('x'))
  })

  it('ANAHTAR kiracı + dil + slug taşır: farklı kiracı, dil ve slug ayrı girdidir', async () => {
    const { getAileDetayiOnbellekli } = await yukle()
    rpc.sonuc = detay('x')
    await getAileDetayiOnbellekli('x', 'tr', 'kiraci-1')
    await getAileDetayiOnbellekli('x', 'en', 'kiraci-1')
    await getAileDetayiOnbellekli('x', 'tr', 'kiraci-2')
    await getAileDetayiOnbellekli('y', 'tr', 'kiraci-1')
    expect(rpc.cagri).toBe(4)
    expect(depo.size).toBe(4)
    const anahtarlar = [...depo.keys()].map((k) => JSON.parse(k) as string[])
    expect(anahtarlar).toContainEqual(['family-detail', 'tr', 'kiraci-1', 'x'])
    expect(anahtarlar).toContainEqual(['family-detail', 'en', 'kiraci-1', 'x'])
    expect(anahtarlar).toContainEqual(['family-detail', 'tr', 'kiraci-2', 'x'])
    // Kiracı verilmezse varsayılan kiracı kullanılır (eski sitenin tek kiracısı).
    await getAileDetayiOnbellekli('z', 'tr')
    expect([...depo.keys()].map((k) => JSON.parse(k) as string[])).toContainEqual(['family-detail', 'tr', DEFAULT_TENANT_ID, 'z'])
  })

  it('ETİKET familyTag(slug) + categories kaynak etiketi (global + kiracı); ömür 86400 (sayfa ömrü, daha kısası sayfayı sık ürettirir)', async () => {
    const { getAileDetayiOnbellekli } = await yukle()
    rpc.sonuc = detay('hava-perdesi')
    await getAileDetayiOnbellekli('hava-perdesi', 'tr')
    const girdi = [...depo.values()][0] as Girdi
    expect(girdi.etiketler).toEqual([familyTag('hava-perdesi'), ...kesifEtiketleri(DEFAULT_TENANT_ID, ['categories'])])
    expect(girdi.revalidate).toBe(86400)
  })

  it('HATA önbelleğe YAZILMAZ ve çağırana FIRLATILIR; sonraki çağrı yeniden okur', async () => {
    const { getAileDetayiOnbellekli } = await yukle()
    rpc.hata = new Error('57014 statement timeout')
    await expect(getAileDetayiOnbellekli('x', 'tr')).rejects.toThrow('57014')
    expect(depo.size).toBe(0)
    rpc.hata = null
    await expect(getAileDetayiOnbellekli('x', 'tr')).resolves.toEqual(detay('x'))
    expect(rpc.cagri).toBe(2)
    expect(depo.size).toBe(1)
  })

  it('"aile yok" (null) null döner ama önbelleğe YAZILMAZ (olmayan slug girdi üretmez, yeni aile "yok"a takılmaz)', async () => {
    const { getAileDetayiOnbellekli } = await yukle()
    rpc.sonuc = null
    await expect(getAileDetayiOnbellekli('yok', 'tr')).resolves.toBeNull()
    expect(depo.size).toBe(0)
    rpc.sonuc = detay('yok')
    await expect(getAileDetayiOnbellekli('yok', 'tr')).resolves.toEqual(detay('yok'))
    expect(rpc.cagri).toBe(2)
  })

  it('rota davranışı aynı: getFamilyDetailForRoute hatayı FIRLATIR, getCachedFamilyDetail hatayı null\'a çevirir, aile yoksa ikisi de null', async () => {
    const { getCachedFamilyDetail, getFamilyDetailForRoute } = await yukle()
    rpc.hata = new Error('ağ yok')
    await expect(getFamilyDetailForRoute('x', 'tr')).rejects.toThrow('ağ yok')
    await expect(getCachedFamilyDetail('x', 'tr')).resolves.toBeNull()
    rpc.hata = null
    rpc.sonuc = null
    await expect(getFamilyDetailForRoute('x', 'tr')).resolves.toBeNull()
    await expect(getCachedFamilyDetail('x', 'tr')).resolves.toBeNull()
  })
})
